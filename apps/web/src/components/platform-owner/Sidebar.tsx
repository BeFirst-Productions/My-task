"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import {
  LayoutDashboard,
  Building2,
  ShieldAlert,
  Users,
  BarChart3,
  Bell,
  ScrollText,
  Settings,
  ChevronDown,
  ChevronRight,
  PlusCircle,
  ListFilter,
  CheckCircle2,
  MessageSquare,
  Inbox,
} from "lucide-react";
import { fetchEnquiryStats } from "@/services/enquiry.service";
import { fetchSystemNotifications } from "@/services/token.service";
import { useLiveSync } from "@/context/LiveSyncContext";

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  platformLogo?: string | null;
  platformName?: string;
}

export function Sidebar({ activeTab, setActiveTab, platformLogo, platformName }: SidebarProps) {
  const [orgMenuOpen, setOrgMenuOpen] = useState(true);
  const [pendingEnquiriesCount, setPendingEnquiriesCount] = useState<number>(0);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState<number>(0);

  const loadSidebarStats = React.useCallback(async () => {
    try {
      const [enqRes, notifRes] = await Promise.all([
        fetchEnquiryStats().catch(() => null),
        fetchSystemNotifications("PLATFORM_OWNER").catch(() => null),
      ]);
      if (enqRes?.success && enqRes.data) {
        setPendingEnquiriesCount(enqRes.data.pending || 0);
      }
      if (notifRes) {
        setUnreadNotificationsCount(notifRes.unreadCount || 0);
      }
    } catch {}
  }, []);

  useEffect(() => {
    void loadSidebarStats();
    const interval = setInterval(loadSidebarStats, 30000);
    const handleRefresh = () => void loadSidebarStats();
    const handleStorage = (e: StorageEvent) => {
      if (e.key === "bfdesk_token_ping") {
        void loadSidebarStats();
      }
    };
    window.addEventListener("token-notification-refresh", handleRefresh);
    window.addEventListener("storage", handleStorage);
    return () => {
      clearInterval(interval);
      window.removeEventListener("token-notification-refresh", handleRefresh);
      window.removeEventListener("storage", handleStorage);
    };
  }, [loadSidebarStats]);

  useLiveSync(["enquiries", "platform_notifications", "platform_tokens", "organisations"], () => {
    void loadSidebarStats();
  });

  return (
    <aside className="w-64 bg-[#0d0e13] border-r border-[#1e2029] flex flex-col justify-between shrink-0 h-screen overflow-y-auto text-slate-300 select-none">
      <div>
        {/* Brand Logo Header */}
        <div className="py-4 flex items-center justify-center px-5 border-b border-[#1e2029]/80 shrink-0">
          <div className="bg-[#e4e2e3] px-5 py-2 rounded-2xl shadow-sm border border-white/20 inline-flex items-center justify-center">
            <img
              src={platformLogo || "/bfdesk-logo.png"}
              alt={platformName || "BFDESK - CRM by BeFirst Media"}
              className="h-14 w-auto max-w-[160px] object-contain select-none"
            />
          </div>
        </div>

        {/* Navigation Items */}
        <div className="p-3 space-y-1 text-[13px] font-medium">
          {/* Dashboard */}
          <button
            onClick={() => setActiveTab("dashboard")}
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-all text-left cursor-pointer ${
              activeTab === "dashboard"
                ? "bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-semibold shadow-lg shadow-amber-500/20"
                : "text-slate-400 hover:text-white hover:bg-[#161822]"
            }`}
          >
            <LayoutDashboard
              className={`h-4 w-4 shrink-0 ${
                activeTab === "dashboard" ? "text-white" : "text-amber-500"
              }`}
            />
            <span>Dashboard</span>
          </button>

          {/* Organisation Management Dropdown */}
          <div>
            <button
              onClick={() => setOrgMenuOpen(!orgMenuOpen)}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg transition-all text-left cursor-pointer ${
                activeTab.startsWith("org-")
                  ? "bg-[#181a24] text-amber-400 border border-amber-500/20"
                  : "text-slate-400 hover:text-white hover:bg-[#161822]"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Building2 className="h-4 w-4 shrink-0 text-amber-500" />
                <span className="whitespace-nowrap">Organisation Management</span>
              </div>
              {orgMenuOpen ? (
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
              ) : (
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              )}
            </button>

            {orgMenuOpen && (
              <div className="pl-8 pr-2 py-1.5 space-y-1 text-xs">
                <button
                  onClick={() => setActiveTab("org-create")}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg transition-colors text-left cursor-pointer ${
                    activeTab === "org-create"
                      ? "text-amber-400 bg-amber-500/15 font-semibold border border-amber-500/30"
                      : "text-slate-400 hover:text-white hover:bg-[#161822]"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      activeTab === "org-create"
                        ? "bg-amber-400 ring-2 ring-amber-400/40"
                        : "border border-slate-500"
                    }`}
                  />
                  <span>Create</span>
                </button>
                <button
                  onClick={() => setActiveTab("org-listing")}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg transition-colors text-left cursor-pointer ${
                    activeTab === "org-listing"
                      ? "text-amber-400 bg-amber-500/15 font-semibold border border-amber-500/30"
                      : "text-slate-400 hover:text-white hover:bg-[#161822]"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      activeTab === "org-listing"
                        ? "bg-amber-400 ring-2 ring-amber-400/40"
                        : "border border-slate-500"
                    }`}
                  />
                  <span>Listing</span>
                </button>
                <button
                  onClick={() => setActiveTab("org-status")}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg transition-colors text-left cursor-pointer ${
                    activeTab === "org-status"
                      ? "text-amber-300 bg-gradient-to-r from-amber-500/25 to-amber-500/10 font-bold border border-amber-500/40 shadow-sm"
                      : "text-slate-400 hover:text-white hover:bg-[#161822]"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      activeTab === "org-status"
                        ? "bg-amber-400 ring-4 ring-amber-400/30 shadow-sm shadow-amber-400"
                        : "border border-slate-500"
                    }`}
                  />
                  <span>Status</span>
                </button>
              </div>
            )}
          </div>

          {/* Enquiries Module */}
          <button
            onClick={() => setActiveTab("enquiries")}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg transition-all text-left cursor-pointer ${
              activeTab === "enquiries"
                ? "bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold shadow-md shadow-amber-500/20"
                : "text-slate-400 hover:text-white hover:bg-[#161822]"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Inbox
                className={`h-4 w-4 shrink-0 ${
                  activeTab === "enquiries" ? "text-white" : "text-amber-500"
                }`}
              />
              <span>Enquiries</span>
            </div>
            {pendingEnquiriesCount > 0 ? (
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold shrink-0 ${
                  activeTab === "enquiries"
                    ? "bg-slate-950/25 text-slate-950"
                    : "bg-amber-500 text-slate-950 animate-pulse"
                }`}
              >
                {pendingEnquiriesCount} New
              </span>
            ) : (
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold shrink-0 ${
                  activeTab === "enquiries"
                    ? "bg-slate-950/30 text-slate-950"
                    : "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                }`}
              >
                Live
              </span>
            )}
          </button>

          {/* Super Admins */}
          {/* <button
            onClick={() => setActiveTab("super-admins")}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg transition-all ${
              activeTab === "super-admins"
                ? "bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold shadow-md shadow-amber-500/20"
                : "text-slate-400 hover:text-white hover:bg-[#161822]"
            }`}
          >
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-500" />
            <span>Super Admins</span>
          </button> */}

          {/* User Management */}
          <button
            onClick={() => setActiveTab("user-management")}
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-all text-left cursor-pointer ${
              activeTab === "user-management"
                ? "bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold shadow-md shadow-amber-500/20"
                : "text-slate-400 hover:text-white hover:bg-[#161822]"
            }`}
          >
            <Users
              className={`h-4 w-4 shrink-0 ${
                activeTab === "user-management" ? "text-white" : "text-amber-500"
              }`}
            />
            <span>User Management</span>
          </button>

          {/* Reports & Analytics */}
          {/* <button
            onClick={() => setActiveTab("reports")}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg transition-all ${
              activeTab === "reports"
                ? "bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold shadow-md shadow-amber-500/20"
                : "text-slate-400 hover:text-white hover:bg-[#161822]"
            }`}
          >
            <BarChart3 className="h-4 w-4 shrink-0 text-amber-500" />
            <span>Reports & Analytics</span>
          </button> */}

          {/* Support Center */}
          <button
            onClick={() => setActiveTab("tokens")}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg transition-all text-left cursor-pointer ${
              activeTab === "tokens"
                ? "bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold shadow-md shadow-amber-500/20"
                : "text-slate-400 hover:text-white hover:bg-[#161822]"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <MessageSquare
                className={`h-4 w-4 shrink-0 ${
                  activeTab === "tokens" ? "text-white" : "text-amber-500"
                }`}
              />
              <span>Support Center</span>
            </div>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-bold shrink-0 ${
                activeTab === "tokens"
                  ? "bg-slate-950/25 text-slate-950"
                  : "bg-amber-500/20 text-amber-400"
              }`}
            >
              New
            </span>
          </button>

          {/* Alerts & Notifications */}
          <button
            onClick={() => setActiveTab("notifications")}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg transition-all text-left cursor-pointer ${
              activeTab === "notifications"
                ? "bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold shadow-md shadow-amber-500/20"
                : "text-slate-400 hover:text-white hover:bg-[#161822]"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Bell
                className={`h-4 w-4 shrink-0 ${
                  activeTab === "notifications" ? "text-white" : "text-amber-500"
                }`}
              />
              <span>Alerts & Notifications</span>
            </div>
            {unreadNotificationsCount > 0 ? (
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold shrink-0 ${
                  activeTab === "notifications"
                    ? "bg-slate-950/25 text-slate-950"
                    : "bg-amber-500 text-slate-950"
                }`}
              >
                {unreadNotificationsCount > 99 ? "99+" : unreadNotificationsCount}
              </span>
            ) : (
              <span
                className={`h-2 w-2 rounded-full shrink-0 ${
                  activeTab === "notifications" ? "bg-white" : "bg-amber-500/40"
                }`}
              />
            )}
          </button>

          {/* Audit Logs */}
          {/* <button
            onClick={() => setActiveTab("audit-logs")}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg transition-all ${
              activeTab === "audit-logs"
                ? "bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold shadow-md shadow-amber-500/20"
                : "text-slate-400 hover:text-white hover:bg-[#161822]"
            }`}
          >
            <ScrollText className="h-4 w-4 shrink-0 text-amber-500" />
            <span>Audit Logs</span>
          </button> */}

          {/* Platform Settings */}
          <button
            onClick={() => setActiveTab("settings")}
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-all text-left cursor-pointer ${
              activeTab === "settings"
                ? "bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold shadow-md shadow-amber-500/20"
                : "text-slate-400 hover:text-white hover:bg-[#161822]"
            }`}
          >
            <Settings
              className={`h-4 w-4 shrink-0 ${
                activeTab === "settings" ? "text-white" : "text-amber-500"
              }`}
            />
            <span>Platform Settings</span>
          </button>
        </div>
      </div>

      {/* Sidebar Footer Graphic Banner */}
      <div className="p-4 border-t border-[#1e2029]/80 shrink-0">
        <div className="relative rounded-xl overflow-hidden border border-amber-500/20 bg-gradient-to-t from-black via-slate-950 to-amber-950/20 p-3 flex flex-col justify-end min-h-[160px]">
          {/* Dubai Skyline Background */}
          <div className="absolute inset-0 z-0 opacity-40 mix-blend-screen pointer-events-none">
            <Image
              src="/dubai_skyline.jpg"
              alt="Dubai Skyline"
              fill
              className="object-cover object-center"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-[#0d0e13] via-[#0d0e13]/60 to-transparent z-0" />

          {/* Bottom text */}
          <div className="relative z-10 space-y-1">
            <div className="text-[11px] font-bold tracking-tight text-white leading-tight">
              One Platform
            </div>
            <div className="text-[11px] font-medium text-slate-400 leading-tight">
              Multiple Businesses
            </div>
            <div className="text-[11px] font-semibold text-amber-400 leading-tight">
              Greater Possibilities
            </div>
            <div className="w-8 h-0.5 bg-amber-500 rounded-full mt-1.5" />
          </div>
        </div>
      </div>
    </aside>
  );
}
