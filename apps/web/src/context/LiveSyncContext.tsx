"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "./AuthContext";
import { getAuthHeaders } from "@/services/auth.service";

export type RealtimeDomain =
  | "clients"
  | "work_orders"
  | "tasks"
  | "documents"
  | "proformas"
  | "invoices"
  | "services"
  | "users"
  | "staff_management"
  | "notifications"
  | "tokens"
  | "settings"
  | "dashboard"
  | "reports"
  | "organisations"
  | "enquiries"
  | "platform_users"
  | "platform_tokens"
  | "platform_notifications";

interface VersionSnapshot {
  scope: string;
  bootId: string;
  seq: number;
  versions: Record<string, number>;
  ts: number;
}

interface SyncListener {
  id: string;
  domains: Set<RealtimeDomain>;
  callback: (changedDomains: RealtimeDomain[]) => void;
}

interface LiveSyncContextValue {
  isConnected: boolean;
  lastSyncedAt: number | null;
  notifyDomains: (domains: RealtimeDomain | RealtimeDomain[]) => void;
  subscribe: (
    domains: RealtimeDomain[],
    callback: (changedDomains: RealtimeDomain[]) => void
  ) => () => void;
}

const LiveSyncContext = createContext<LiveSyncContextValue | undefined>(undefined);

const BROADCAST_CHANNEL_NAME = "bfdesk_live_sync_v1";
const LOCAL_STORAGE_PING_KEY = "bfdesk_live_sync_ping";
const SSE_HEARTBEAT_TIMEOUT_MS = 28000;
const FALLBACK_POLL_MS = 2500;
const SSE_SANITY_POLL_MS = 25000;
const FOCUS_THROTTLE_MS = 1200;

export function LiveSyncProvider({ children }: { children: React.ReactNode }) {
  const { user, token, isAuthenticated, refreshUser } = useAuth();
  const [isConnected, setIsConnected] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  const listenersRef = useRef<Map<string, SyncListener>>(new Map());
  const baselineRef = useRef<{ bootId: string | null; versions: Record<string, number> }>({
    bootId: null,
    versions: {},
  });
  const sseHealthyRef = useRef<boolean>(false);
  const lastStreamActivityRef = useRef<number>(0);
  const lastVersionCheckRef = useRef<number>(0);
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const instanceIdRef = useRef<string>(
    `tab_${Math.random().toString(36).slice(2)}_${Date.now()}`
  );

  // Dispatch changed domains to all subscribed components
  const dispatchToListeners = useCallback((domains: RealtimeDomain[]) => {
    if (!domains.length) return;
    setLastSyncedAt(Date.now());
    const domainSet = new Set(domains);

    listenersRef.current.forEach((listener) => {
      const matched = domains.filter((d) => listener.domains.has(d));
      if (matched.length > 0 && domainSet.size > 0) {
        try {
          listener.callback(matched);
        } catch (err) {
          console.warn("[LiveSync] Listener callback error:", err);
        }
      }
    });
  }, []);

  // Reconcile server snapshot with local baseline and emit only genuinely updated domains
  const reconcileSnapshot = useCallback(
    (snapshot: VersionSnapshot, explicitDomains?: RealtimeDomain[]) => {
      const prev = baselineRef.current;
      const changed: RealtimeDomain[] = [];

      if (!prev.bootId) {
        baselineRef.current = {
          bootId: snapshot.bootId,
          versions: { ...(snapshot.versions || {}) },
        };
        return;
      }

      if (prev.bootId !== snapshot.bootId) {
        // Server restarted; update baseline and emit any explicit/known domains cleanly
        const allKeys = new Set([
          ...Object.keys(prev.versions),
          ...Object.keys(snapshot.versions || {}),
        ]) as Set<RealtimeDomain>;
        if (explicitDomains) {
          explicitDomains.forEach((d) => allKeys.add(d));
        }
        baselineRef.current = {
          bootId: snapshot.bootId,
          versions: { ...(snapshot.versions || {}) },
        };
        dispatchToListeners(Array.from(allKeys));
        return;
      }

      const incoming = snapshot.versions || {};
      for (const [domain, ver] of Object.entries(incoming)) {
        if ((ver || 0) > (prev.versions[domain] || 0)) {
          changed.push(domain as RealtimeDomain);
        }
      }

      if (explicitDomains) {
        for (const d of explicitDomains) {
          if (!changed.includes(d)) {
            const incomingVer = incoming[d] || 0;
            const prevVer = prev.versions[d] || 0;
            if (incomingVer >= prevVer && incomingVer > 0) {
              changed.push(d);
            }
          }
        }
      }

      baselineRef.current = {
        bootId: snapshot.bootId,
        versions: { ...prev.versions, ...incoming },
      };

      if (changed.length > 0) {
        dispatchToListeners(changed);
      }
    },
    [dispatchToListeners]
  );

  // Manual/local notification + cross-tab same-browser broadcast
  const notifyDomains = useCallback(
    (domainsInput: RealtimeDomain | RealtimeDomain[]) => {
      const domains = Array.isArray(domainsInput) ? domainsInput : [domainsInput];
      if (!domains.length) return;

      dispatchToListeners(domains);

      const message = {
        sender: instanceIdRef.current,
        domains,
        ts: Date.now(),
      };

      try {
        broadcastChannelRef.current?.postMessage(message);
      } catch {
        // BroadcastChannel unsupported fallback
      }

      try {
        localStorage.setItem(LOCAL_STORAGE_PING_KEY, JSON.stringify(message));
      } catch {
        // Ignore storage quota errors
      }
    },
    [dispatchToListeners]
  );

  const subscribe = useCallback(
    (
      domains: RealtimeDomain[],
      callback: (changedDomains: RealtimeDomain[]) => void
    ) => {
      const id = `sub_${Math.random().toString(36).slice(2)}_${Date.now()}`;
      listenersRef.current.set(id, {
        id,
        domains: new Set(domains),
        callback,
      });

      return () => {
        listenersRef.current.delete(id);
      };
    },
    []
  );

  // Lightweight O(1) server version check
  const checkVersionsOnce = useCallback(
    async (force = false) => {
      if (!isAuthenticated || !token) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;

      const now = Date.now();
      if (!force && now - lastVersionCheckRef.current < FOCUS_THROTTLE_MS) {
        return;
      }
      lastVersionCheckRef.current = now;

      try {
        const res = await fetch("/api/realtime/versions", {
          headers: getAuthHeaders(),
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = await res.json();
        if (json?.success && json?.data) {
          reconcileSnapshot(json.data as VersionSnapshot);
        }
      } catch {
        // Non-fatal network interruption
      }
    },
    [isAuthenticated, token, reconcileSnapshot]
  );

  // Cross-tab BroadcastChannel + storage listener
  useEffect(() => {
    if (typeof window === "undefined") return;

    let channel: BroadcastChannel | null = null;
    if ("BroadcastChannel" in window) {
      try {
        channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        broadcastChannelRef.current = channel;
        channel.onmessage = (event) => {
          const data = event?.data;
          if (!data || data.sender === instanceIdRef.current) return;
          if (Array.isArray(data.domains) && data.domains.length > 0) {
            dispatchToListeners(data.domains);
          }
        };
      } catch {
        channel = null;
      }
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === LOCAL_STORAGE_PING_KEY && e.newValue) {
        try {
          const data = JSON.parse(e.newValue);
          if (data?.sender !== instanceIdRef.current && Array.isArray(data?.domains)) {
            dispatchToListeners(data.domains);
          }
        } catch {
          // Ignore parse error
        }
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
      if (channel) {
        channel.close();
        broadcastChannelRef.current = null;
      }
    };
  }, [dispatchToListeners]);

  // Persistent SSE stream + resilient adaptive version check + visibility/focus sync
  useEffect(() => {
    if (!isAuthenticated || !token || !user?.id) {
      baselineRef.current = { bootId: null, versions: {} };
      sseHealthyRef.current = false;
      setIsConnected(false);
      return;
    }

    let cancelled = false;
    let abortController: AbortController | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let retryDelayMs = 1000;

    const connectSse = async () => {
      if (cancelled) return;
      abortController = new AbortController();

      try {
        const response = await fetch("/api/realtime/stream", {
          method: "GET",
          headers: {
            ...getAuthHeaders(),
            Accept: "text/event-stream",
          },
          cache: "no-store",
          signal: abortController.signal,
        });

        if (!response.ok || !response.body) {
          throw new Error(`SSE stream failed with status ${response.status}`);
        }

        sseHealthyRef.current = true;
        lastStreamActivityRef.current = Date.now();
        setIsConnected(true);
        retryDelayMs = 1000;

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) break;

          lastStreamActivityRef.current = Date.now();
          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");

          let boundaryIdx = buffer.indexOf("\n\n");
          while (boundaryIdx !== -1) {
            const rawBlock = buffer.slice(0, boundaryIdx);
            buffer = buffer.slice(boundaryIdx + 2);
            boundaryIdx = buffer.indexOf("\n\n");

            if (!rawBlock.trim()) continue;

            let eventType = "message";
            const dataLines: string[] = [];

            for (const line of rawBlock.split("\n")) {
              if (!line || line.startsWith(":")) {
                // Comment/ping line; keeps connection alive
                continue;
              }
              if (line.startsWith("event:")) {
                eventType = line.slice(6).trim();
              } else if (line.startsWith("data:")) {
                dataLines.push(line.slice(5).trim());
              }
            }

            if (dataLines.length === 0) continue;

            try {
              const payload = JSON.parse(dataLines.join("\n"));
              if (eventType === "init") {
                reconcileSnapshot(payload as VersionSnapshot);
              } else if (eventType === "sync") {
                reconcileSnapshot(
                  payload as VersionSnapshot,
                  Array.isArray(payload.domains) ? payload.domains : undefined
                );
              }
            } catch {
              // Ignore malformed JSON packet
            }
          }
        }
      } catch (err: any) {
        if (cancelled || err?.name === "AbortError") return;
      } finally {
        sseHealthyRef.current = false;
        setIsConnected(false);
        if (!cancelled) {
          const wait = retryDelayMs;
          retryDelayMs = Math.min(12000, Math.round(retryDelayMs * 1.8));
          reconnectTimer = setTimeout(() => {
            void connectSse();
          }, wait);
        }
      }
    };

    void connectSse();

    // Adaptive fallback / sanity poll (runs frequently only if SSE is unavailable/buffered)
    const versionTimer = setInterval(() => {
      if (cancelled || document.visibilityState === "hidden") return;
      const streamStale =
        !sseHealthyRef.current ||
        Date.now() - lastStreamActivityRef.current > SSE_HEARTBEAT_TIMEOUT_MS;
      const elapsedSinceCheck = Date.now() - lastVersionCheckRef.current;

      if (streamStale) {
        void checkVersionsOnce(true);
      } else if (elapsedSinceCheck >= SSE_SANITY_POLL_MS) {
        void checkVersionsOnce(true);
      }
    }, FALLBACK_POLL_MS);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        void checkVersionsOnce(false);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("focus", handleVisibilityOrFocus);

    return () => {
      cancelled = true;
      sseHealthyRef.current = false;
      setIsConnected(false);
      if (abortController) abortController.abort();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearInterval(versionTimer);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("focus", handleVisibilityOrFocus);
    };
  }, [isAuthenticated, token, user?.id, reconcileSnapshot, checkVersionsOnce]);

  // Live session sync: keep logged-in user's permissions, seat, status & role synced
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsub = subscribe(["users", "staff_management"], () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void refreshUser();
      }, 250);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsub();
    };
  }, [isAuthenticated, user?.id, subscribe, refreshUser]);

  const value = useMemo<LiveSyncContextValue>(
    () => ({
      isConnected,
      lastSyncedAt,
      notifyDomains,
      subscribe,
    }),
    [isConnected, lastSyncedAt, notifyDomains, subscribe]
  );

  return <LiveSyncContext.Provider value={value}>{children}</LiveSyncContext.Provider>;
}

export function useLiveSyncContext(): LiveSyncContextValue | null {
  return useContext(LiveSyncContext) ?? null;
}

/**
 * Automatically invokes `onSync` whenever any of the specified backend domains
 * receives a live change from another user, role, browser tab, or background job.
 */
export function useLiveSync(
  domains: RealtimeDomain | RealtimeDomain[],
  onSync: () => void,
  options?: { enabled?: boolean; debounceMs?: number }
): void {
  const ctx = useContext(LiveSyncContext);
  const callbackRef = useRef(onSync);
  callbackRef.current = onSync;

  const enabled = options?.enabled ?? true;
  const debounceMs = options?.debounceMs ?? 150;
  const domainsKey = Array.isArray(domains) ? domains.slice().sort().join(",") : domains;

  useEffect(() => {
    if (!ctx || !enabled) return;

    const domainList = domainsKey
      .split(",")
      .filter(Boolean) as RealtimeDomain[];
    if (domainList.length === 0) return;

    let timer: ReturnType<typeof setTimeout> | null = null;

    const unsubscribe = ctx.subscribe(domainList, () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        try {
          callbackRef.current();
        } catch (err) {
          console.warn("[useLiveSync] Callback error:", err);
        }
      }, debounceMs);
    });

    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [ctx, enabled, debounceMs, domainsKey]);
}
