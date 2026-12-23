import { randomUUID } from "node:crypto";
import type { FastifyReply } from "fastify";
import { prisma } from "../../database/index.js";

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

export const PLATFORM_SCOPE = "platform";
const ORG_SCOPE_PREFIX = "org:";
const SERVER_BOOT_ID = randomUUID();
const HEARTBEAT_INTERVAL_MS = 15000;

interface ScopeState {
  seq: number;
  versions: Record<string, number>;
}

interface SseSubscriber {
  id: string;
  userId: string;
  scopeKey: string;
  reply: FastifyReply;
  heartbeatTimer: NodeJS.Timeout;
}

const scopeStates = new Map<string, ScopeState>();
const scopeSubscribers = new Map<string, Set<SseSubscriber>>();
const subdomainToIdCache = new Map<string, { id: string; expiresAt: number }>();

function getOrCreateScopeState(scopeKey: string): ScopeState {
  let state = scopeStates.get(scopeKey);
  if (!state) {
    state = { seq: 0, versions: {} };
    scopeStates.set(scopeKey, state);
  }
  return state;
}

export function getOrgScopeKey(organisationId: string): string {
  return `${ORG_SCOPE_PREFIX}${organisationId}`;
}

export async function resolveOrgUuid(idOrSubdomain?: string | null): Promise<string | null> {
  if (!idOrSubdomain) return null;
  const raw = String(idOrSubdomain).trim();
  if (!raw) return null;

  const lower = raw.toLowerCase();
  const cached = subdomainToIdCache.get(lower);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.id;
  }

  try {
    const org = await prisma.organisation.findFirst({
      where: {
        OR: [{ id: raw }, { subdomain: { equals: raw, mode: "insensitive" } }],
      },
      select: { id: true, subdomain: true },
    });

    if (org) {
      const expiresAt = Date.now() + 5 * 60 * 1000;
      subdomainToIdCache.set(org.id.toLowerCase(), { id: org.id, expiresAt });
      if (org.subdomain) {
        subdomainToIdCache.set(org.subdomain.toLowerCase(), { id: org.id, expiresAt });
      }
      return org.id;
    }
  } catch {
    // Non-fatal fallback
  }

  return null;
}

function writeSseFrame(reply: FastifyReply, eventName: string, data: unknown): boolean {
  try {
    const raw = reply.raw;
    if (raw.destroyed || raw.writableEnded) {
      return false;
    }
    raw.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
    return true;
  } catch {
    return false;
  }
}

function pushScopeEvent(
  scopeKey: string,
  domains: RealtimeDomain[],
  actorUserId?: string
): void {
  if (!domains.length) return;

  const state = getOrCreateScopeState(scopeKey);
  state.seq += 1;
  const uniqueDomains = Array.from(new Set(domains));
  for (const domain of uniqueDomains) {
    state.versions[domain] = (state.versions[domain] || 0) + 1;
  }

  const subs = scopeSubscribers.get(scopeKey);
  if (!subs || subs.size === 0) return;

  const payload = {
    scope: scopeKey,
    bootId: SERVER_BOOT_ID,
    seq: state.seq,
    domains: uniqueDomains,
    versions: { ...state.versions },
    actorUserId: actorUserId || null,
    ts: Date.now(),
  };

  for (const sub of Array.from(subs)) {
    const ok = writeSseFrame(sub.reply, "sync", payload);
    if (!ok) {
      cleanupSubscriber(sub);
    }
  }
}

function cleanupSubscriber(sub: SseSubscriber): void {
  clearInterval(sub.heartbeatTimer);
  const subs = scopeSubscribers.get(sub.scopeKey);
  if (subs) {
    subs.delete(sub);
    if (subs.size === 0) {
      scopeSubscribers.delete(sub.scopeKey);
    }
  }
  try {
    if (!sub.reply.raw.destroyed && !sub.reply.raw.writableEnded) {
      sub.reply.raw.end();
    }
  } catch {
    // Ignore close errors
  }
}

/**
 * Emits a live sync event for a specific organisation scope.
 */
export async function emitOrgSync(
  orgIdOrSubdomain: string | null | undefined,
  domains: RealtimeDomain[],
  actorUserId?: string
): Promise<void> {
  if (!domains.length) return;

  const orgUuid = await resolveOrgUuid(orgIdOrSubdomain);
  if (orgUuid) {
    pushScopeEvent(getOrgScopeKey(orgUuid), domains, actorUserId);
    return;
  }

  // Fallback: if org couldn't be resolved (e.g. unauthenticated delete), notify active org scopes
  for (const scopeKey of Array.from(scopeStates.keys())) {
    if (scopeKey.startsWith(ORG_SCOPE_PREFIX)) {
      pushScopeEvent(scopeKey, domains, actorUserId);
    }
  }
}

/**
 * Emits a live sync event for the Platform Owner scope.
 */
export function emitPlatformSync(
  domains: RealtimeDomain[],
  actorUserId?: string
): void {
  if (!domains.length) return;
  pushScopeEvent(PLATFORM_SCOPE, domains, actorUserId);
}

/**
 * Returns the latest O(1) in-memory domain version snapshot for a scope.
 */
export function getScopeVersionsSnapshot(scopeKey: string) {
  const state = getOrCreateScopeState(scopeKey);
  return {
    scope: scopeKey,
    bootId: SERVER_BOOT_ID,
    seq: state.seq,
    versions: { ...state.versions },
    ts: Date.now(),
  };
}

/**
 * Registers an SSE response stream for a user within a tenant or platform scope.
 */
export function subscribeToRealtimeStream(
  scopeKey: string,
  userId: string,
  reply: FastifyReply
): void {
  reply.hijack();

  const raw = reply.raw;
  raw.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });

  if (typeof raw.flushHeaders === "function") {
    raw.flushHeaders();
  }

  const state = getOrCreateScopeState(scopeKey);
  const subId = randomUUID();

  const heartbeatTimer = setInterval(() => {
    try {
      if (raw.destroyed || raw.writableEnded) {
        cleanupSubscriber(sub);
        return;
      }
      raw.write(`: ping ${Date.now()}\n\n`);
    } catch {
      cleanupSubscriber(sub);
    }
  }, HEARTBEAT_INTERVAL_MS);

  const sub: SseSubscriber = {
    id: subId,
    userId,
    scopeKey,
    reply,
    heartbeatTimer,
  };

  let subs = scopeSubscribers.get(scopeKey);
  if (!subs) {
    subs = new Set();
    scopeSubscribers.set(scopeKey, subs);
  }
  subs.add(sub);

  writeSseFrame(reply, "init", {
    scope: scopeKey,
    bootId: SERVER_BOOT_ID,
    seq: state.seq,
    versions: { ...state.versions },
    ts: Date.now(),
  });

  raw.on("close", () => cleanupSubscriber(sub));
  raw.on("error", () => cleanupSubscriber(sub));
}
