"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Bell,
  Inbox,
  MessageSquare,
  Globe,
  Search,
  RefreshCw,
  CheckCheck,
  Trash2,
  ArrowUpRight,
  Check,
  Clock,
  Filter,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  X,
  AlertCircle,
} from "lucide-react";
import {
  fetchSystemNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  clearAllSystemNotifications,
  deleteSystemNotification,
  type SystemNotificationItem,
} from "@/services/token.service";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";
import { useLiveSync } from "@/context/LiveSyncContext";

type CategoryFilter = "ALL" | "ENQUIRY" | "SUPPORT" | "DOMAIN";
type ReadFilter = "ALL" | "UNREAD" | "READ";

interface PlatformNotificationsViewProps {
  onNavigateTab?: (tab: string, referenceId?: string) => void;
}

function getNotificationCategory(n: SystemNotificationItem): "ENQUIRY" | "DOMAIN" | "SUPPORT" {
  const type = (n.type || "").toUpperCase();
  if (type === "ENQUIRY") return "ENQUIRY";
  if (type === "DOMAIN" || type === "DOMAIN_APPROVAL") return "DOMAIN";
  return "SUPPORT";
}

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function formatExactDateTime(iso: string): string {
  const date = new Date(iso);
  return `${date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })} • ${date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

export function PlatformNotificationsView({ onNavigateTab }: PlatformNotificationsViewProps) {
  const [notifications, setNotifications] = useState<SystemNotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters & Search
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("ALL");
  const [readFilter, setReadFilter] = useState<ReadFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  // Details & Confirmation Modals
  const [selectedNotif, setSelectedNotif] = useState<SystemNotificationItem | null>(null);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SystemNotificationItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [markingAllRead, setMarkingAllRead] = useState(false);

  const loadNotifications = useCallback(async (isInitial = false) => {
    try {
      if (isInitial) setLoading(true);
      setErrorMsg(null);
      const data = await fetchSystemNotifications("PLATFORM_OWNER", undefined, undefined, 500);
      const list = data.notifications || [];
      setNotifications(list);

      // Keep selected notification synced if it still exists
      setSelectedNotif((prev) => {
        if (!prev) return null;
        return list.find((item) => item.id === prev.id) || null;
      });
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load platform notifications.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications(true);
    const interval = setInterval(() => loadNotifications(false), 30000);

    const handleRefresh = () => loadNotifications(false);
    const handleStorage = (e: StorageEvent) => {
      if (e.key === "bfdesk_token_ping") {
        loadNotifications(false);
      }
    };

    window.addEventListener("token-notification-refresh", handleRefresh);
    window.addEventListener("storage", handleStorage);

    return () => {
      clearInterval(interval);
      window.removeEventListener("token-notification-refresh", handleRefresh);
      window.removeEventListener("storage", handleStorage);
    };
  }, [loadNotifications]);

  useLiveSync(["platform_notifications", "enquiries", "platform_tokens"], () => {
    void loadNotifications(false);
  });

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [categoryFilter, readFilter, searchQuery]);

  // Computed counts
  const counts = useMemo(() => {
    const total = notifications.length;
    const unread = notifications.filter((n) => !n.isRead).length;
    const enquiries = notifications.filter((n) => getNotificationCategory(n) === "ENQUIRY");
    const support = notifications.filter((n) => getNotificationCategory(n) !== "ENQUIRY");
    const domains = notifications.filter((n) => getNotificationCategory(n) === "DOMAIN");

    return {
      total,
      unread,
      enquiryTotal: enquiries.length,
      enquiryUnread: enquiries.filter((n) => !n.isRead).length,
      supportTotal: support.length,
      supportUnread: support.filter((n) => !n.isRead).length,
      domainTotal: domains.length,
      domainUnread: domains.filter((n) => !n.isRead).length,
    };
  }, [notifications]);

  // Filtered notifications
  const filteredNotifications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notifications.filter((n) => {
      const cat = getNotificationCategory(n);
      if (categoryFilter === "ENQUIRY" && cat !== "ENQUIRY") return false;
      if (categoryFilter === "SUPPORT" && cat === "ENQUIRY") return false;
      if (categoryFilter === "DOMAIN" && cat !== "DOMAIN") return false;

      if (readFilter === "UNREAD" && n.isRead) return false;
      if (readFilter === "READ" && !n.isRead) return false;

      if (q) {
        const matchTitle = (n.title || "").toLowerCase().includes(q);
        const matchMsg = (n.message || "").toLowerCase().includes(q);
        const matchType = (n.type || "").toLowerCase().includes(q);
        const matchRef = (n.referenceId || "").toLowerCase().includes(q);
        if (!matchTitle && !matchMsg && !matchType && !matchRef) return false;
      }

      return true;
    });
  }, [notifications, categoryFilter, readFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredNotifications.length / pageSize));
  const paginatedNotifications = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredNotifications.slice(start, start + pageSize);
  }, [filteredNotifications, currentPage]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadNotifications(false);
  };

  const handleMarkRead = async (n: SystemNotificationItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (n.isRead) return;
    setNotifications((prev) => prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item)));
    setSelectedNotif((prev) => (prev?.id === n.id ? { ...prev, isRead: true } : prev));
    await markNotificationAsRead(n.id);
  };

  const handleMarkAllRead = async () => {
    if (counts.unread === 0) return;
    setMarkingAllRead(true);
    try {
      setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
      setSelectedNotif((prev) => (prev ? { ...prev, isRead: true } : null));
      await markAllNotificationsAsRead("PLATFORM_OWNER");
    } finally {
      setMarkingAllRead(false);
    }
  };

  const handleNavigateSource = async (n: SystemNotificationItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!n.isRead) {
      await handleMarkRead(n);
    }
    const cat = getNotificationCategory(n);
    if (cat === "ENQUIRY") {
      onNavigateTab?.("enquiries", n.referenceId || undefined);
      if (n.referenceId) {
        window.dispatchEvent(
          new CustomEvent("open-enquiry-modal", { detail: { enquiryId: n.referenceId } })
        );
      }
    } else {
      onNavigateTab?.("tokens", n.referenceId || undefined);
      if (n.referenceId) {
        window.dispatchEvent(
          new CustomEvent("open-token-modal", { detail: { tokenId: n.referenceId } })
        );
      }
    }
  };

  const confirmDeleteSingle = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const targetId = deleteTarget.id;
      await deleteSystemNotification(targetId);
      setNotifications((prev) => prev.filter((item) => item.id !== targetId));
      if (selectedNotif?.id === targetId) setSelectedNotif(null);
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const confirmClearAll = async () => {
    setIsClearing(true);
    try {
      await clearAllSystemNotifications("PLATFORM_OWNER");
      setNotifications([]);
      setSelectedNotif(null);
      setClearModalOpen(false);
    } finally {
      setIsClearing(false);
    }
  };

  const renderCategoryBadge = (n: SystemNotificationItem) => {
    const cat = getNotificationCategory(n);
    if (cat === "ENQUIRY") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
          <Inbox className="h-3 w-3" />
          <span>Enquiry</span>
        </span>
      );
    }
    if (cat === "DOMAIN") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-400 border border-sky-500/30">
          <Globe className="h-3 w-3" />
          <span>Domain Request</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
        <MessageSquare className="h-3 w-3" />
        <span>Support Center</span>
      </span>
    );
  };

  const renderCategoryIcon = (n: SystemNotificationItem) => {
    const cat = getNotificationCategory(n);
    if (cat === "ENQUIRY") {
      return (
        <div className="h-9 w-9 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-400 flex items-center justify-center shrink-0">
          <Inbox className="h-4 w-4" />
        </div>
      );
    }
    if (cat === "DOMAIN") {
      return (
        <div className="h-9 w-9 rounded-xl bg-sky-500/10 border border-sky-500/25 text-sky-400 flex items-center justify-center shrink-0">
          <Globe className="h-4 w-4" />
        </div>
      );
    }
    return (
      <div className="h-9 w-9 rounded-xl bg-indigo-500/10 border border-indigo-500/25 text-indigo-400 flex items-center justify-center shrink-0">
        <MessageSquare className="h-4 w-4" />
      </div>
    );
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans">
      {/* Top Header & Action Bar */}
      <div className="rounded-3xl border border-slate-200 dark:border-[#1e2330] bg-white dark:bg-[#10121a] p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-2xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
              <Bell className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  Alerts &amp; Notifications
                </h1>
                {counts.unread > 0 ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500 text-slate-950 animate-pulse">
                    {counts.unread} Unread
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                    All Caught Up
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Centralized feed of all incoming Platform Owner alerts from Business Enquiries and Support Center tickets.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing || loading}
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-600 dark:text-slate-300 hover:text-amber-500 transition-colors cursor-pointer"
              title="Refresh notifications"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing || loading ? "animate-spin text-amber-500" : ""}`} />
            </button>

            {counts.unread > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={markingAllRead}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-500 border border-amber-500/30 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Mark All Read</span>
              </button>
            )}

            {notifications.length > 0 && (
              <button
                type="button"
                onClick={() => setClearModalOpen(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/30 text-xs font-bold transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear All</span>
              </button>
            )}
          </div>
        </div>

        {/* 4 Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 mt-6 pt-6 border-t border-slate-100 dark:border-[#1c1f2d]">
          <div
            onClick={() => {
              setCategoryFilter("ALL");
              setReadFilter("ALL");
            }}
            className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
              categoryFilter === "ALL" && readFilter === "ALL"
                ? "bg-amber-500/10 border-amber-500/40 ring-1 ring-amber-500/20"
                : "bg-slate-50 dark:bg-[#141724] border-slate-200 dark:border-[#222638] hover:border-amber-500/30"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Total Notifications</span>
              <Bell className="h-3.5 w-3.5 text-amber-500" />
            </div>
            <span className="text-2xl font-black text-slate-900 dark:text-white mt-1 block">{counts.total}</span>
          </div>

          <div
            onClick={() => {
              setCategoryFilter("ALL");
              setReadFilter("UNREAD");
            }}
            className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
              readFilter === "UNREAD"
                ? "bg-rose-500/15 border-rose-500/50 ring-1 ring-rose-500/20"
                : "bg-rose-500/10 border-rose-500/30 hover:bg-rose-500/15"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-rose-500 dark:text-rose-400">Unread Alerts</span>
              {counts.unread > 0 && <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />}
            </div>
            <span className="text-2xl font-black text-rose-500 dark:text-rose-400 mt-1 block">{counts.unread}</span>
          </div>

          <div
            onClick={() => {
              setCategoryFilter("ENQUIRY");
              setReadFilter("ALL");
            }}
            className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
              categoryFilter === "ENQUIRY"
                ? "bg-amber-500/15 border-amber-500/50 ring-1 ring-amber-500/20"
                : "bg-amber-500/10 border-amber-500/30 hover:bg-amber-500/15"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">Enquiry Alerts</span>
              <Inbox className="h-3.5 w-3.5 text-amber-500" />
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-black text-amber-600 dark:text-amber-400">{counts.enquiryTotal}</span>
              {counts.enquiryUnread > 0 && (
                <span className="text-[10px] font-bold text-amber-500">({counts.enquiryUnread} new)</span>
              )}
            </div>
          </div>

          <div
            onClick={() => {
              setCategoryFilter("SUPPORT");
              setReadFilter("ALL");
            }}
            className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
              categoryFilter === "SUPPORT"
                ? "bg-indigo-500/15 border-indigo-500/50 ring-1 ring-indigo-500/20"
                : "bg-indigo-500/10 border-indigo-500/30 hover:bg-indigo-500/15"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">Support Center</span>
              <MessageSquare className="h-3.5 w-3.5 text-indigo-400" />
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-black text-indigo-600 dark:text-indigo-400">{counts.supportTotal}</span>
              {counts.supportUnread > 0 && (
                <span className="text-[10px] font-bold text-indigo-400">({counts.supportUnread} new)</span>
              )}
            </div>
          </div>
        </div>

        {/* Filter Tabs & Search */}
        <div className="mt-5 pt-5 border-t border-slate-100 dark:border-[#1c1f2d] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: "ALL", label: "All Notifications", count: counts.total },
                { key: "ENQUIRY", label: "Enquiries", count: counts.enquiryTotal },
                { key: "SUPPORT", label: "Support Center", count: counts.supportTotal },
                { key: "DOMAIN", label: "Domain Requests", count: counts.domainTotal },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setCategoryFilter(tab.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  categoryFilter === tab.key
                    ? "bg-amber-500 text-slate-950 shadow-sm"
                    : "bg-slate-100 dark:bg-[#161822] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    categoryFilter === tab.key
                      ? "bg-slate-950/20 text-slate-950"
                      : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}

            <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 mx-1 hidden sm:block" />

            <select
              value={readFilter}
              onChange={(e) => setReadFilter(e.target.value as ReadFilter)}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-[#161822] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer"
            >
              <option value="ALL">All Status</option>
              <option value="UNREAD">Unread Only ({counts.unread})</option>
              <option value="READ">Read Only ({counts.total - counts.unread})</option>
            </select>
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, company, ticket #..."
              className="w-full pl-9 pr-8 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-amber-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-400 flex items-center gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main Content Grid: Notifications List + Optional Detail Drawer */}
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        <div className={`w-full ${selectedNotif ? "lg:w-[64%]" : "w-full"} rounded-3xl border border-slate-200 dark:border-[#1e2330] bg-white dark:bg-[#10121a] overflow-hidden shadow-sm`}>
          {loading && notifications.length === 0 ? (
            <div className="py-16 text-center">
              <div className="flex flex-col items-center gap-3">
                <div className="h-8 w-8 animate-spin rounded-full border-3 border-amber-500 border-t-transparent" />
                <span className="text-xs text-slate-400">Loading platform notifications...</span>
              </div>
            </div>
          ) : paginatedNotifications.length === 0 ? (
            <div className="py-16 px-4 text-center space-y-3">
              <div className="h-12 w-12 rounded-2xl bg-slate-100 dark:bg-[#151722] border border-slate-200 dark:border-[#222636] flex items-center justify-center mx-auto text-slate-400">
                <Bell className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {notifications.length === 0 ? "No Platform Notifications Yet" : "No Matching Notifications"}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                {notifications.length === 0
                  ? "Incoming business enquiries, support center tickets, and domain change requests will appear here in real time."
                  : "Try adjusting your category filter, read status, or search keywords."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#1a1d28]">
              {paginatedNotifications.map((n) => {
                const cat = getNotificationCategory(n);
                const isSelected = selectedNotif?.id === n.id;

                return (
                  <div
                    key={n.id}
                    onClick={() => {
                      setSelectedNotif(n);
                      if (!n.isRead) {
                        handleMarkRead(n);
                      }
                    }}
                    className={`p-4 sm:p-5 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      isSelected
                        ? "bg-amber-500/10 dark:bg-amber-500/10"
                        : !n.isRead
                        ? "bg-amber-500/[0.03] hover:bg-slate-50 dark:hover:bg-[#151824]"
                        : "hover:bg-slate-50 dark:hover:bg-[#151824]"
                    }`}
                  >
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      {renderCategoryIcon(n)}

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          {!n.isRead && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-slate-950">
                              New
                            </span>
                          )}
                          {renderCategoryBadge(n)}
                          <span className="text-[11px] text-slate-400 flex items-center gap-1 ml-auto sm:ml-0">
                            <Clock className="h-3 w-3" />
                            <span>{formatRelativeTime(n.createdAt)}</span>
                          </span>
                        </div>

                        <h4
                          className={`text-sm leading-snug ${
                            !n.isRead
                              ? "font-bold text-slate-900 dark:text-white"
                              : "font-semibold text-slate-700 dark:text-slate-200"
                          }`}
                        >
                          {n.title}
                        </h4>

                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                          {n.message}
                        </p>

                        <div className="text-[10px] text-slate-400 font-mono">
                          {formatExactDateTime(n.createdAt)}
                        </div>
                      </div>
                    </div>

                    {/* Row Actions */}
                    <div
                      className="flex items-center gap-2 shrink-0 self-end sm:self-center"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={(e) => handleNavigateSource(n, e)}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#161822] hover:bg-amber-500 hover:text-slate-950 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:border-amber-500 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                      >
                        <span>{cat === "ENQUIRY" ? "Open Enquiry" : "Open Ticket"}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>

                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={(e) => handleMarkRead(n, e)}
                          className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#161822] text-slate-500 dark:text-slate-400 hover:text-emerald-500 hover:border-emerald-500/40 transition-colors cursor-pointer"
                          title="Mark as read"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(n)}
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#161822] text-slate-400 hover:text-rose-500 hover:border-rose-500/40 transition-colors cursor-pointer"
                        title="Delete notification"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-100 dark:border-[#1e2330] bg-slate-50/50 dark:bg-[#161822]/40 text-xs text-slate-500 dark:text-slate-400">
              <span>
                Showing {(currentPage - 1) * pageSize + 1}–
                {Math.min(currentPage * pageSize, filteredNotifications.length)} of{" "}
                {filteredNotifications.length} notifications
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-[#1e2029] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-2 font-semibold text-slate-800 dark:text-white">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-[#1e2029] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Detail Panel */}
        {selectedNotif && (
          <div className="w-full lg:w-[36%] shrink-0 rounded-3xl border border-slate-200 dark:border-[#1e2330] bg-white dark:bg-[#10121a] p-5 shadow-sm space-y-4 sticky top-20 animate-in slide-in-from-right-3 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#1c1f2d]">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-500" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Notification Details
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNotif(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Close details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              {renderCategoryBadge(selectedNotif)}
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  selectedNotif.isRead
                    ? "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                    : "bg-amber-500 text-slate-950"
                }`}
              >
                {selectedNotif.isRead ? "Read" : "Unread"}
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#151722] border border-slate-200/80 dark:border-[#222638] space-y-2">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                {selectedNotif.title}
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {selectedNotif.message}
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-[#1c1f2d]">
                <span className="text-slate-400">Received</span>
                <span className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                  {formatExactDateTime(selectedNotif.createdAt)}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-[#1c1f2d]">
                <span className="text-slate-400">Source Module</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {getNotificationCategory(selectedNotif) === "ENQUIRY"
                    ? "Business Enquiries"
                    : "Support Center"}
                </span>
              </div>
              {selectedNotif.referenceId && (
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-[#1c1f2d]">
                  <span className="text-slate-400">Reference ID</span>
                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                    {selectedNotif.referenceId}
                  </span>
                </div>
              )}
            </div>

            <div className="pt-2 flex items-center gap-2.5">
              <button
                type="button"
                onClick={(e) => handleNavigateSource(selectedNotif, e)}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-xs shadow-lg shadow-amber-500/20 transition-all cursor-pointer"
              >
                <span>
                  {getNotificationCategory(selectedNotif) === "ENQUIRY"
                    ? "View Business Enquiry"
                    : "Open Ticket & Chat"}
                </span>
                <ArrowUpRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setDeleteTarget(selectedNotif)}
                className="p-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 transition-colors cursor-pointer"
                title="Delete notification"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Delete Single Confirmation */}
      <ConfirmationModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDeleteSingle}
        title="Delete Notification"
        subtitle={`Remove "${deleteTarget?.title || "this notification"}" from your Platform Owner alerts feed?`}
        confirmText="Delete"
        cancelText="Cancel"
        isLoading={isDeleting}
        variant="danger"
      />

      {/* Clear All Confirmation */}
      <ConfirmationModal
        isOpen={clearModalOpen}
        onClose={() => setClearModalOpen(false)}
        onConfirm={confirmClearAll}
        title="Clear All Notifications"
        subtitle={`Are you sure you want to permanently clear all ${notifications.length} Platform Owner notification(s)?`}
        confirmText="Clear All"
        cancelText="Cancel"
        isLoading={isClearing}
        variant="danger"
      />
    </div>
  );
}
