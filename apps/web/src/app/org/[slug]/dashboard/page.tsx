"use client";

import React, { useState, useEffect, Suspense, useCallback } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { OrgSidebar } from "@/components/organization/OrgSidebar";
import { OrgTopHeader } from "@/components/organization/OrgTopHeader";
import { OrgDashboardView } from "@/components/organization/OrgDashboardView";
import { OrgNotificationsView } from "@/components/organization/OrgNotificationsView";
import { OrgUserManagementView } from "@/components/organization/OrgUserManagementView";
import { OrgCreateUserView } from "@/components/organization/OrgCreateUserView";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { useLiveSync } from "@/context/LiveSyncContext";
import { DocumentCreateView } from "@/components/organization/DocumentCreateView";
import { DocumentListView } from "@/components/organization/DocumentListView";
import { SettingsModule } from "@/components/settings/SettingsModule";
import { TaskListView } from "@/components/organization/TaskListView";
import { TaskCreateView } from "@/components/organization/TaskCreateView";
import { OrgTokensView } from "@/components/tokens/OrgTokensView";
import { ShieldAlert, Armchair } from "lucide-react";
import { getAuthHeaders } from "@/services/auth.service";
import { extractSubdomainFromHost } from "@/lib/tenant-routing";

// New Workflow Components
import { ClientCreateView } from "@/components/clients/ClientCreateView";
import { ClientListView } from "@/components/clients/ClientListView";
import { ClientDetailDashboardView } from "@/components/clients/ClientDetailDashboardView";
import { AdminWorkOrderView } from "@/components/work-orders/AdminWorkOrderView";
import { StaffWorkOrderView } from "@/components/work-orders/StaffWorkOrderView";
import { ProformaListView } from "@/components/proforma/ProformaListView";
import { ProformaCreateView } from "@/components/proforma/ProformaCreateView";
import { InvoiceListView } from "@/components/invoices/InvoiceListView";
import { InvoiceCreateView } from "@/components/invoices/InvoiceCreateView";
import { ServiceManageView } from "@/components/organization/services/ServiceManageView";
import { OrgReportsAnalyticsView } from "@/components/organization/OrgReportsAnalyticsView";
import { StaffManagementView } from "@/components/staff-management/StaffManagementView";
import { StaffFloatingBreakWidget } from "@/components/staff/StaffFloatingBreakWidget";
import { StaffDailySeatModal } from "@/components/staff/StaffDailySeatModal";

interface OrgData {
  id: string;
  companyName: string;
  subdomain: string;
  primaryLocation: string;
  logo: string | null;
  status: string;
  superAdmin?: {
    fullName?: string;
    username?: string;
    email?: string;
  };
}

function DynamicOrgDashboardContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isAuthenticated, isLoading: authLoading, logout, refreshUser } = useAuth();
  const { applyTenantTheme, setCurrentTenant } = useTheme();

  const slug = (params?.slug as string) || "ibh";

  // 1. Strict Multi-Tenant Route & Role Protection Guard:
  useEffect(() => {
    if (!authLoading) {
      if (!isAuthenticated || !user) {
        const hostSub = typeof window !== "undefined" ? extractSubdomainFromHost(window.location.hostname) : null;
        if (hostSub) {
          const returnUrl = window.location.pathname + window.location.search;
          router.replace(`/login?redirect=${encodeURIComponent(returnUrl)}`);
        } else {
          router.replace(`/org/${slug.toLowerCase()}/login`);
        }
        return;
      }

      // Prohibit Platform Owner from directly residing inside an organization workspace.
      // Platform Owner is strictly managed through the dedicated Platform Owner Portal.
      if (user.role === "PLATFORM_OWNER") {
        router.replace("/platform-owner");
        return;
      }

      // Prohibit cross-tenant breach: tenant users can ONLY access their own organization workspace.
      const userSubdomain = user.organisation?.subdomain?.toLowerCase();
      const targetSlug = slug.toLowerCase();
      if (userSubdomain && userSubdomain !== targetSlug) {
        console.warn(`[Security] Blocked unauthorized cross-tenant attempt: user is registered under "${userSubdomain}", attempted to access "${targetSlug}".`);
        router.replace(`/org/${userSubdomain}/dashboard`);
        return;
      }
    }
  }, [authLoading, isAuthenticated, user, slug, router]);

  // Derive initial tab and client ID from search params or session storage
  const tabFromQuery = searchParams.get("tab");
  const clientIdFromQuery = searchParams.get("clientId");

  // Selected client detail view state
  const [selectedClientId, setSelectedClientId] = useState<string | null>(() => {
    return clientIdFromQuery || null;
  });
  const [activeTokenId, setActiveTokenId] = useState<string | null>(null);

  const [activeTab, setActiveTabState] = useState<string>(() => {
    if (tabFromQuery) return tabFromQuery;
    return "dashboard";
  });

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [orgData, setOrgData] = useState<OrgData | null>(null);
  const [showDailySeatModal, setShowDailySeatModal] = useState(false);

  // Operational staff desk check-in applies strictly to STAFF role only
  const requiresSeatCheckIn = user?.role === "STAFF";
  const canUseBreakWidget = user?.role === "STAFF" || user?.role === "SALES_STAFF";
  const isStaffWithoutSeat = Boolean(requiresSeatCheckIn && !user?.seatNumber);

  // Automatically prompt STAFF users for daily desk seat check-in on shift entry
  useEffect(() => {
    if (!authLoading && user && requiresSeatCheckIn && !user.seatNumber) {
      setShowDailySeatModal(true);
    } else if (user && !requiresSeatCheckIn && showDailySeatModal) {
      setShowDailySeatModal(false);
    }
  }, [authLoading, user, requiresSeatCheckIn, showDailySeatModal]);

  // Restore sidebar collapsed preference from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem("bfdesk_sidebar_collapsed");
      if (saved !== null) {
        setSidebarCollapsed(saved === "true");
      }
    } catch (e) { }
  }, []);

  // Handler for 3 lines navbar button (toggles mobile drawer on mobile, collapse/enlarge on desktop)
  const toggleSidebar = () => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setMobileMenuOpen((prev) => !prev);
    } else {
      setSidebarCollapsed((prev) => {
        const next = !prev;
        try {
          localStorage.setItem("bfdesk_sidebar_collapsed", String(next));
        } catch (e) { }
        return next;
      });
    }
  };
  const [isLoading, setIsLoading] = useState(true);

  // Sync tab and clientId with URL search params changes
  useEffect(() => {
    if (tabFromQuery) {
      setActiveTabState(tabFromQuery);
      try {
        sessionStorage.setItem(`org_${slug}_active_tab`, tabFromQuery);
      } catch (e) { }
    } else {
      // When URL has no tab parameter, always open the primary Dashboard overview module
      setActiveTabState("dashboard");
      try {
        sessionStorage.setItem(`org_${slug}_active_tab`, "dashboard");
      } catch (e) { }
    }

    if (clientIdFromQuery) {
      setSelectedClientId(clientIdFromQuery);
    } else {
      setSelectedClientId(null);
    }
  }, [tabFromQuery, clientIdFromQuery, slug]);

  // Listen to popstate event for instant browser back/forward sync
  useEffect(() => {
    const handlePopState = () => {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const tab = urlParams.get("tab") || "dashboard";
        const cId = urlParams.get("clientId") || null;
        setActiveTabState(tab);
        setSelectedClientId(cId);
        sessionStorage.setItem(`org_${slug}_active_tab`, tab);
      } catch (e) { }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [slug]);

  const setActiveTab = useCallback((tab: string) => {
    setActiveTabState(tab);
    setMobileMenuOpen(false);
    // When clicking a tab from sidebar/header, reset selected client to return to list view
    setSelectedClientId(null);
    try {
      sessionStorage.setItem(`org_${slug}_active_tab`, tab);
      const url = new URL(window.location.href);
      url.searchParams.delete("clientId");
      if (tab === "notifications") {
        url.searchParams.set("tab", "notifications");
        url.searchParams.delete("editUserId");
      } else if (tab === "dashboard") {
        url.searchParams.delete("tab");
        url.searchParams.delete("editUserId");
      } else {
        url.searchParams.set("tab", tab);
        if (tab !== "user-list" && tab !== "user-management") {
          url.searchParams.delete("editUserId");
        }
      }
      window.history.pushState({ tab }, "", url.toString());
    } catch (err) {
      console.error("Failed to sync tab to url:", err);
    }
  }, [slug]);

  // Dedicated handler to select a client and open their dashboard (with URL sync)
  const handleSelectClient = useCallback((clientId: string | null) => {
    // Sales staff cannot access client dashboard; Accountant has full dashboard access
    if (clientId && user?.role === "SALES_STAFF") {
      return;
    }
    setSelectedClientId(clientId);
    try {
      const url = new URL(window.location.href);
      if (clientId) {
        url.searchParams.set("clientId", clientId);
      } else {
        url.searchParams.delete("clientId");
      }
      window.history.pushState({ tab: activeTab, clientId }, "", url.toString());
    } catch (err) {
      console.error("Failed to sync client to url:", err);
    }
  }, [activeTab, user?.role]);

  // Immediately apply tenant theme from local cache upon slug change (0ms latency)
  useEffect(() => {
    if (slug) {
      setCurrentTenant(slug);
    }
  }, [slug, setCurrentTenant]);

  const loadOrgProfile = useCallback(async () => {
    try {
      const res = await fetch(`/api/organisations/by-subdomain/${slug}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) {
          setOrgData(data.data);
          if (data.data.setting) {
            applyTenantTheme(data.data.setting, slug);
          }
        }
      }
    } catch (err) {
      console.error("Failed to load organization profile:", err);
    } finally {
      setIsLoading(false);
    }
  }, [slug, applyTenantTheme]);

  useEffect(() => {
    void loadOrgProfile();

    // Immediately reflect any saved settings (name, logo, tagline, theme, etc.) without page refresh
    const handleOrgSettingsUpdated = (e: any) => {
      const updated = e?.detail;
      if (!updated || updated.__scope === "PLATFORM") return;
      setOrgData((prev: any) => {
        if (!prev) return prev;
        return {
          ...prev,
          companyName: updated.displayName || prev.companyName,
          logo: updated.logo !== undefined ? updated.logo : prev.logo,
          setting: {
            ...(prev.setting || {}),
            ...updated,
          },
        };
      });
      applyTenantTheme(updated, slug);
    };

    window.addEventListener("org-settings-updated", handleOrgSettingsUpdated);
    return () => {
      window.removeEventListener("org-settings-updated", handleOrgSettingsUpdated);
    };
  }, [slug, applyTenantTheme, loadOrgProfile]);

  useLiveSync(["settings", "tokens"], () => {
    void loadOrgProfile();
  });

  // Show secure verification screen while verifying session
  if (authLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#07090e]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-3 border-amber-500 border-t-transparent" />
          <span className="text-xs font-bold text-slate-400">Verifying secure workspace session...</span>
        </div>
      </div>
    );
  }

  // Prevent flash of private dashboard content if unauthenticated
  if (!isAuthenticated || !user) {
    return null;
  }

  // Multi-Tenant Authorization Guard:
  // Ensure user belongs to this organization (or is platform owner)
  const isAuthorizedForTenant =
    user.role === "PLATFORM_OWNER" ||
    user.organisation?.subdomain === slug ||
    (user.organisationId && orgData?.id && user.organisationId === orgData.id);

  if (!isLoading && orgData && !isAuthorizedForTenant) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#07090e] p-4 text-center">
        <div className="max-w-md rounded-2xl border border-rose-500/30 bg-[#12141c] p-8 text-slate-200 shadow-2xl">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-400">
            <ShieldAlert className="h-6 w-6 text-rose-500" />
          </div>
          <h2 className="text-lg font-bold text-white">Cross-Tenant Access Restricted</h2>
          <p className="mt-2 text-xs text-slate-400">
            You do not have authorization to view this organization workspace.
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <button
              onClick={() => router.replace(user.organisation?.subdomain ? `/org/${user.organisation.subdomain}/dashboard` : "/login")}
              className="w-full rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
            >
              Go to Your Workspace
            </button>
            <button
              onClick={() => logout()}
              className="w-full rounded-xl border border-slate-800 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-400 transition hover:bg-slate-800 hover:text-white"
            >
              Sign In with Different Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Check permission for Support Center (tokens module):
  // Super Admin / Platform Owner always has access; other roles only if explicitly granted by Super Admin
  const canAccessSupport =
    user?.role === "SUPER_ADMIN" ||
    user?.role === "PLATFORM_OWNER" ||
    Boolean(user?.permittedModules && user.permittedModules.includes("tokens"));

  const resolvedOrgName = orgData?.companyName || (slug === "ibh" ? "International Business Hub" : `${slug.toUpperCase()} Hub`);
  const resolvedUserName = user?.fullName || orgData?.superAdmin?.fullName || "Super Admin";
  const resolvedRole = user?.role || "Super Admin";

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#f4f6fa] dark:bg-[#07090e] text-slate-900 dark:text-slate-100 font-sans selection:bg-amber-500 selection:text-black transition-colors">
      {/* Desktop & Mobile Fixed Sidebar */}
      <div
        className={`fixed inset-y-0 left-0 z-40 md:relative md:flex md:h-screen md:shrink-0 transition-all duration-300 ease-in-out ${
          sidebarCollapsed
            ? "md:w-[72px] md:min-w-[72px] md:max-w-[72px]"
            : "md:w-[260px] md:min-w-[260px] md:max-w-[260px]"
        } ${mobileMenuOpen ? "block w-[260px] min-w-[260px]" : "hidden md:block"}`}
      >
        <OrgSidebar
          activeTab={activeTab}
          setActiveTab={(tab) => {
            setActiveTab(tab);
            setMobileMenuOpen(false);
          }}
          orgName={resolvedOrgName}
          orgSubdomain={slug}
          orgLogo={orgData?.logo}
          isCollapsed={sidebarCollapsed}
          setIsCollapsed={setSidebarCollapsed}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />
      </div>

      {/* Backdrop overlay for mobile menu */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs md:hidden"
        />
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-screen min-w-0 overflow-hidden bg-[#f4f6fa] dark:bg-[#07090e] transition-colors">
        <OrgTopHeader
          onToggleMobileMenu={toggleSidebar}
          isSidebarCollapsed={sidebarCollapsed}
          orgName={resolvedOrgName}
          orgSubdomain={slug}
          orgId={orgData?.id}
          userName={resolvedUserName}
          userRole={resolvedRole}
          activeTab={activeTab}
          onNavigateTab={(tab, clientIdOrTokenId) => {
            if (tab === "tokens" && clientIdOrTokenId) {
              setActiveTokenId(clientIdOrTokenId);
              setActiveTab("tokens");
            } else {
              if (clientIdOrTokenId !== undefined) {
                handleSelectClient(clientIdOrTokenId);
              }
              setActiveTab(tab);
            }
            setMobileMenuOpen(false);
          }}
        />

        <main className={`flex-1 ${
          activeTab === "settings"
            ? "min-h-0 overflow-hidden flex flex-col pb-0"
            : "overflow-y-auto"
        } overflow-x-hidden p-4 sm:p-5 lg:p-6 max-w-[1600px] mx-auto w-full scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-800 transition-colors`}>
          {isStaffWithoutSeat ? (
            <div className="flex flex-col items-center justify-center min-h-[65vh] text-center p-6 select-none animate-in fade-in duration-300">
              <div className="h-20 w-20 rounded-3xl bg-amber-500/15 border-2 border-amber-500/30 flex items-center justify-center text-amber-500 mb-5 shadow-xl shadow-amber-500/10">
                <Armchair className="h-10 w-10 text-amber-500" />
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                Workstation Seat Check-in Required
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
                Please check in to your desk from the 8 available workstation seats to start your shift and access your workspace dashboard.
              </p>
              <button
                type="button"
                onClick={() => setShowDailySeatModal(true)}
                className="mt-6 px-6 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm transition-all shadow-lg shadow-amber-500/25 flex items-center gap-2 cursor-pointer hover:scale-105 active:scale-95"
              >
                <Armchair className="h-4 w-4" />
                <span>Select Workstation Seat</span>
              </button>
            </div>
          ) : activeTab === "notifications" ? (
            <OrgNotificationsView
              orgName={resolvedOrgName}
              orgSubdomain={slug}
              userRole={resolvedRole}
              userId={user?.id}
              onNavigateTab={(tab) => setActiveTab(tab)}
            />
          ) : activeTab === "dashboard" ? (
            <OrgDashboardView
              orgName={resolvedOrgName}
              orgSubdomain={slug}
              orgId={orgData?.id}
              userRole={resolvedRole}
              onNavigateTab={(tab) => setActiveTab(tab)}
            />
          ) : activeTab === "client-create" ? (
            <ClientCreateView
              orgId={orgData?.id}
              orgSubdomain={slug}
              onBackToList={() => setActiveTab("client-list")}
              onClientCreated={() => setActiveTab("client-list")}
            />
          ) : activeTab === "client-list" || activeTab === "clients" ? (
            selectedClientId ? (
              <ClientDetailDashboardView
                clientId={selectedClientId}
                onBack={() => handleSelectClient(null)}
              />
            ) : (
              <ClientListView
                orgId={orgData?.id}
                userRole={user?.role}
                orgSubdomain={slug}
                onAddNewClient={() => setActiveTab("client-create")}
                onSelectClient={(c) => handleSelectClient(c.id)}
              />
            )
          ) : activeTab === "work-orders" ? (
            user?.role === "STAFF" ? (
              <StaffWorkOrderView
                orgId={orgData?.id}
                orgSubdomain={slug}
              />
            ) : selectedClientId ? (
              <ClientDetailDashboardView
                clientId={selectedClientId}
                onBack={() => handleSelectClient(null)}
                backLabel="Back to Work Orders"
                isWorkOrder={true}
              />
            ) : (
              <AdminWorkOrderView
                orgId={orgData?.id}
                orgSubdomain={slug}
                onSelectClient={(cId) => handleSelectClient(cId)}
              />
            )
          ) : activeTab === "proforma-create" ? (
            user?.role === "SUPER_ADMIN" ||
            user?.role === "PLATFORM_OWNER" ||
            user?.role === "ADMIN" ||
            user?.role === "ACCOUNTANT" ||
            user?.role === "SALES_STAFF" ||
            user?.permittedModules?.includes("proforma") ||
            user?.permittedModules?.includes("invoices") ? (
              <ProformaCreateView
                orgId={orgData?.id}
                orgSubdomain={slug}
                onBack={() => setActiveTab("proforma")}
                onCreated={() => setActiveTab("proforma")}
              />
            ) : (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12141c] p-8 text-center max-w-xl mx-auto my-12 shadow-sm">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Restricted Access
                </h3>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  You do not have permission to create Proforma Invoices.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("dashboard")}
                  className="mt-4 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950 transition-colors shadow-sm cursor-pointer"
                >
                  Return to Dashboard
                </button>
              </div>
            )
          ) : activeTab === "proforma" ? (
            user?.role === "SUPER_ADMIN" ||
            user?.role === "PLATFORM_OWNER" ||
            user?.role === "ADMIN" ||
            user?.role === "ACCOUNTANT" ||
            user?.role === "SALES_STAFF" ||
            user?.permittedModules?.includes("proforma") ||
            user?.permittedModules?.includes("invoices") ? (
              <ProformaListView
                orgId={orgData?.id}
                orgSubdomain={slug}
                onCreateProforma={() => setActiveTab("proforma-create")}
              />
            ) : (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12141c] p-8 text-center max-w-xl mx-auto my-12 shadow-sm">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Restricted Access
                </h3>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  You do not have permission to access Proforma Invoices.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("dashboard")}
                  className="mt-4 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950 transition-colors shadow-sm cursor-pointer"
                >
                  Return to Dashboard
                </button>
              </div>
            )
          ) : activeTab === "invoice-create" || activeTab === "invoices" ? (
            user?.role === "SALES_STAFF" ||
            !(
              user?.role === "SUPER_ADMIN" ||
              user?.role === "PLATFORM_OWNER" ||
              user?.role === "ADMIN" ||
              user?.permittedModules?.includes("invoices")
            ) ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12141c] p-8 text-center max-w-xl mx-auto my-12 shadow-sm">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Restricted Access
                </h3>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {user?.role === "SALES_STAFF"
                    ? "Tax Invoices are restricted for Sales Staff. Only Proforma Invoices are permitted for your role."
                    : "You do not have permission to access Tax Invoices."}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setActiveTab(user?.role === "SALES_STAFF" ? "proforma" : "dashboard")
                  }
                  className="mt-4 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950 transition-colors shadow-sm cursor-pointer"
                >
                  {user?.role === "SALES_STAFF" ? "Open Proforma Invoices" : "Return to Dashboard"}
                </button>
              </div>
            ) : activeTab === "invoice-create" ? (
              <InvoiceCreateView
                orgId={orgData?.id}
                orgSubdomain={slug}
                onBack={() => setActiveTab("invoices")}
                onCreated={() => setActiveTab("invoices")}
              />
            ) : (
              <InvoiceListView
                orgId={orgData?.id}
                orgSubdomain={slug}
                userRole={user?.role}
                onCreateInvoice={() => setActiveTab("invoice-create")}
              />
            )
          ) : activeTab === "doc-create" ? (
            <DocumentCreateView
              orgId={orgData?.id}
              orgName={resolvedOrgName}
              orgSubdomain={slug}
              onBackToList={() => setActiveTab("doc-list")}
              onSuccess={() => setActiveTab("doc-list")}
            />
          ) : activeTab === "doc-list" ? (
            <DocumentListView
              orgId={orgData?.id}
              orgName={resolvedOrgName}
              orgSubdomain={slug}
              onAddNewDocument={() => setActiveTab("doc-create")}
            />
          ) : activeTab === "task-create" && user?.role === "STAFF" ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12141c] p-8 text-center max-w-xl mx-auto my-12 shadow-sm">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Restricted Access
              </h3>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Task creation and team assignment are restricted to administrators.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("task-list")}
                className="mt-4 px-4 py-2 rounded-xl bg-[#b85817] hover:bg-[#a14b12] text-xs font-bold text-white transition-colors shadow-sm"
              >
                Return to My Tasks
              </button>
            </div>
          ) : activeTab === "task-create" ? (
            <>
              <TaskListView
                orgId={orgData?.id}
                orgName={resolvedOrgName}
                orgSubdomain={slug}
                onAddNewTask={() => setActiveTab("task-create")}
              />
              <TaskCreateView
                orgId={orgData?.id}
                orgSubdomain={slug}
                orgName={resolvedOrgName}
                onBackToList={() => setActiveTab("task-list")}
                onTaskCreated={() => setActiveTab("task-list")}
              />
            </>
          ) : activeTab === "task-list" || activeTab === "tasks" ? (
            user?.role === "STAFF" ? (
              <StaffWorkOrderView
                orgId={orgData?.id}
                orgSubdomain={slug}
              />
            ) : (
              <TaskListView
                orgId={orgData?.id}
                orgName={resolvedOrgName}
                orgSubdomain={slug}
                onAddNewTask={() => setActiveTab("task-create")}
              />
            )
          ) : activeTab === "staff-management" || activeTab === "staff" ? (
            user?.role === "SUPER_ADMIN" || user?.role === "ADMIN" || user?.role === "PLATFORM_OWNER" ? (
              <StaffManagementView
                orgId={orgData?.id}
                orgSubdomain={slug}
                userRole={resolvedRole}
                onNavigateTab={(tab) => setActiveTab(tab)}
              />
            ) : (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12141c] p-8 text-center max-w-xl mx-auto my-12 shadow-sm">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Restricted Access
                </h3>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Staff Management is restricted to administrators and super administrators.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("dashboard")}
                  className="mt-4 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950 transition-colors shadow-sm cursor-pointer"
                >
                  Return to Dashboard
                </button>
              </div>
            )
          ) : activeTab === "services" || activeTab === "service-management" ? (
            <ServiceManageView
              orgId={orgData?.id}
              orgSubdomain={slug}
              orgName={resolvedOrgName}
            />
          ) : activeTab === "user-create" ? (
            <OrgCreateUserView
              orgName={resolvedOrgName}
              orgSubdomain={slug}
              onBack={() => setActiveTab("user-list")}
              onSuccess={() => setActiveTab("user-list")}
            />
          ) : activeTab === "user-list" || activeTab === "user-management" ? (
            <OrgUserManagementView
              orgName={resolvedOrgName}
              orgSubdomain={slug}
              onNavigateToCreateUser={() => setActiveTab("user-create")}
            />
          ) : activeTab === "tokens" ? (
            canAccessSupport ? (
              <OrgTokensView
                orgSubdomain={slug}
                orgName={resolvedOrgName}
                onNavigateToSettings={() => setActiveTab("settings")}
                initialTokenId={activeTokenId}
              />
            ) : (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12141c] p-8 text-center max-w-xl mx-auto my-12 shadow-sm">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Access Restricted
                </h3>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  The Support Center module is restricted to Super Admin or users granted permission by Super Admin.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("dashboard")}
                  className="mt-4 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950 transition-colors shadow-sm cursor-pointer"
                >
                  Return to Dashboard
                </button>
              </div>
            )
          ) : activeTab === "reports" || activeTab === "analytics" ? (
            <OrgReportsAnalyticsView
              orgId={orgData?.id}
              orgSubdomain={slug}
              orgName={resolvedOrgName}
              onNavigateTab={(tab) => setActiveTab(tab)}
            />
          ) : activeTab === "settings" ? (
            <SettingsModule
              scope="ORGANISATION"
              orgSubdomain={slug}
              orgId={orgData?.id}
              initialOrgName={resolvedOrgName}
              onBackToDashboard={() => setActiveTab("dashboard")}
            />
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12141c] p-8 text-center max-w-xl mx-auto my-12 shadow-sm">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white capitalize">
                {activeTab.replace("-", " ")} Module
              </h3>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                This module is configured for {resolvedOrgName}. Select Notifications or Dashboard to view overview and analytics.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("notifications")}
                className="mt-4 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950 transition-colors shadow-sm"
              >
                Return to Notifications
              </button>
            </div>
          )}
        </main>

        {/* Floating Break & Shift Hub for Staff & Sales Staff (Bottom-Right Corner) */}
        {canUseBreakWidget && !isStaffWithoutSeat && (
          <StaffFloatingBreakWidget
            onStatusChange={() => {
              refreshUser();
            }}
          />
        )}

        {/* Daily Workstation Check-in Modal for STAFF role only */}
        {requiresSeatCheckIn && showDailySeatModal && (
          <StaffDailySeatModal
            isOpen={showDailySeatModal}
            onClose={() => setShowDailySeatModal(false)}
            onConfirmed={() => {
              setShowDailySeatModal(false);
              refreshUser();
            }}
            canDismiss={Boolean(user?.seatNumber)}
          />
        )}
      </div>
    </div>
  );
}

export default function DynamicOrgDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen w-screen items-center justify-center bg-[#f4f6fa] dark:bg-[#07090e]">
          <div className="flex flex-col items-center gap-3">
            <div className="h-9 w-9 animate-spin rounded-full border-3 border-amber-500 border-t-transparent" />
            <span className="text-xs font-bold text-slate-400">Loading workspace...</span>
          </div>
        </div>
      }
    >
      <DynamicOrgDashboardContent />
    </Suspense>
  );
}
