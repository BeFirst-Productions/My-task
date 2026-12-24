"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Building2,
  Search,
  PlusCircle,
  ExternalLink,
  RefreshCw,
  FileText,
  MapPin,
  Mail,
  Phone,
  MessageSquare,
  Globe,
  Trash2,
  Edit3,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  X,
  Upload,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { getTenantLoginUrl, getRootDomain, isSubdomainReachable, shouldUseWildcardSubdomains } from "@/lib/tenant-routing";
import {
  getOrganisations,
  deleteOrganisation,
  updateOrganisationStatus,
  type OrganisationListItem,
} from "@/services/organization.service";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";
import { EditOrganisationView } from "./EditOrganisationView";
import { useLiveSync } from "@/context/LiveSyncContext";
import { ResponsiveTableWrapper } from "@/components/ui/ResponsiveTableWrapper";

const EMIRATES = [
  "Abu Dhabi",
  "Dubai",
  "Sharjah",
  "Ajman",
  "Umm Al Quwain",
  "Ras Al Khaimah",
  "Fujairah",
];

interface OrganisationListingViewProps {
  onCreateClick: () => void;
}

function OrganisationLogo({ logo, name }: { logo?: string | null; name: string }) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [logo]);

  if (logo && !hasError) {
    return (
      <div className="h-10 w-10 rounded-xl bg-[#161924] border border-[#282d3e] flex items-center justify-center p-1 shrink-0 overflow-hidden shadow-inner">
        <img
          src={logo}
          alt={name}
          className="h-full w-full object-contain"
          onError={() => setHasError(true)}
        />
      </div>
    );
  }

  return (
    <div
      className="h-10 w-10 rounded-xl bg-gradient-to-br from-amber-500/20 to-[#800020]/25 border border-amber-500/30 flex items-center justify-center text-amber-400 font-black text-sm shrink-0 shadow-inner"
      aria-hidden="true"
    >
      {name ? name.charAt(0).toUpperCase() : <Building2 className="h-4 w-4 text-amber-400" />}
    </div>
  );
}

function getPageNumbers(currentPage: number, totalPages: number): (number | "...")[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, "...", totalPages];
  }
  if (currentPage >= totalPages - 3) {
    return [1, "...", totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  }
  return [1, "...", currentPage - 1, currentPage, currentPage + 1, "...", totalPages];
}

export function OrganisationListingView({
  onCreateClick,
}: OrganisationListingViewProps) {
  const [organisations, setOrganisations] = useState<OrganisationListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Status Confirmation Modal State
  const [statusConfirmTarget, setStatusConfirmTarget] = useState<{
    org: OrganisationListItem;
    nextStatus: "ACTIVE" | "INACTIVE" | "PENDING" | "SUSPENDED";
  } | null>(null);
  const [statusConfirmError, setStatusConfirmError] = useState<string | null>(null);

  // Edit State
  const [editingOrg, setEditingOrg] = useState<OrganisationListItem | null>(null);
  // Delete Modal State
  const [deletingOrg, setDeletingOrg] = useState<OrganisationListItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const fetchOrganisations = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await getOrganisations({
        limit: 50,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
      });
      if (data.success && data.data) {
        setOrganisations(data.data);
      }
    } catch (err) {
      console.error("Failed to fetch organisations:", err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    void fetchOrganisations(false);
  }, [fetchOrganisations]);

  useLiveSync(["organisations", "platform_users", "platform_tokens"], () => {
    void fetchOrganisations(true);
  });

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchOrganisations();
  };

  // Pagination states
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Reset page when filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, pageSize]);

  // Total pages and auto-clamp
  const totalPages = Math.max(1, Math.ceil(organisations.length / pageSize));

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [totalPages, currentPage]);

  // Paginated slice
  const paginatedOrganisations = organisations.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  // Request status change - triggers confirmation modal
  const handleRequestToggleStatus = (org: OrganisationListItem) => {
    const nextStatus = org.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    setStatusConfirmTarget({ org, nextStatus });
    setStatusConfirmError(null);
  };

  // Execute confirmed status change
  const handleConfirmStatusChange = async () => {
    if (!statusConfirmTarget) return;
    const { org, nextStatus } = statusConfirmTarget;
    const previousStatus = org.status;

    setTogglingId(org.id);
    setStatusConfirmError(null);
    setFeedbackMessage(null);

    // Optimistic update in table
    setOrganisations((prev) =>
      prev.map((item) => (item.id === org.id ? { ...item, status: nextStatus } : item))
    );

    try {
      await updateOrganisationStatus(org.id, nextStatus);
      setFeedbackMessage({
        type: "success",
        text: `Status for "${org.companyName || org.name}" updated to ${nextStatus}.`,
      });
      setStatusConfirmTarget(null);
    } catch (err) {
      // Rollback on error
      setOrganisations((prev) =>
        prev.map((item) => (item.id === org.id ? { ...item, status: previousStatus } : item))
      );
      const msg = err instanceof Error ? err.message : "Failed to update status";
      setStatusConfirmError(msg);
      setFeedbackMessage({ type: "error", text: msg });
    } finally {
      setTogglingId(null);
    }
  };

  // Edit Organisation
  const openEditModal = (org: OrganisationListItem) => {
    setEditingOrg(org);
  };

  const handleSendWhatsAppRenewal = (org: OrganisationListItem) => {
    const rawPhone =
      org.notificationConfig?.primaryWhatsAppNumber ||
      (org.users as any[])?.find((u: any) => u.role === "SUPER_ADMIN")?.phoneNumber ||
      (org.users as any[])?.[0]?.phoneNumber;

    if (!rawPhone) {
      alert(`No WhatsApp number registered for ${org.companyName}. Please add a contact number in Edit Organisation.`);
      return;
    }

    let clean = rawPhone.replace(/\D/g, "");
    if (clean.startsWith("05") && clean.length === 10) {
      clean = "971" + clean.slice(1);
    } else if (clean.startsWith("5") && clean.length === 9) {
      clean = "971" + clean;
    }

    const adminUser = (org.users as any[])?.find((u: any) => u.role === "SUPER_ADMIN") || (org.users as any[])?.[0];
    const adminName = adminUser?.fullName || adminUser?.username || org.companyName;

    const message = `Hello ${adminName},\n\nThis is an official notice regarding your Befirst SaaS Subscription for "${org.companyName}".\nYour platform plan is due for renewal.\n\nPlease visit your billing portal or contact platform management to ensure uninterrupted access.\n\nThank you,\nPlatform Administration`;

    const url = `https://wa.me/${clean}?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank");
  };

  const handleDelete = (org: OrganisationListItem) => {
    setDeletingOrg(org);
    setDeleteError(null);
  };

  const handleConfirmDelete = async () => {
    if (!deletingOrg) return;

    setDeletingId(deletingOrg.id);
    setDeleteError(null);
    setFeedbackMessage(null);
    try {
      const result = await deleteOrganisation(deletingOrg.id);
      setFeedbackMessage({
        type: "success",
        text: result.message || `Organisation "${deletingOrg.companyName || deletingOrg.name}" deleted successfully.`,
      });
      setOrganisations((prev) => prev.filter((o) => o.id !== deletingOrg.id));
      setDeletingOrg(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to delete organisation";
      setDeleteError(msg);
    } finally {
      setDeletingId(null);
    }
  };

  if (editingOrg) {
    return (
      <EditOrganisationView
        organisation={editingOrg}
        onBack={() => setEditingOrg(null)}
        onSuccess={() => {
          const orgName = editingOrg.companyName || editingOrg.name;
          setEditingOrg(null);
          fetchOrganisations();
          setFeedbackMessage({
            type: "success",
            text: `Organisation "${orgName}" updated successfully.`,
          });
        }}
      />
    );
  }

  return (
    <div className="w-full max-w-[1750px] mx-auto pb-16 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#1f232e] pb-5">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <span>Registered Organisations</span>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
              {organisations.length} Total
            </span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Manage tenant organisations, verification documents, super admin credentials, and live account statuses.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => void fetchOrganisations(false)}
            disabled={loading}
            className="p-2 rounded-lg bg-[#151720] border border-[#232733] text-slate-400 hover:text-white hover:border-slate-600 transition-colors disabled:opacity-50"
            title="Refresh list"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-amber-400" : ""}`} />
          </button>
          <button
            onClick={onCreateClick}
            className="px-4 py-2 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-xs shadow-md shadow-amber-500/20 hover:brightness-110 transition-all flex items-center gap-2"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Create Organisation</span>
          </button>
        </div>
      </div>

      {/* Feedback banner */}
      {feedbackMessage && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs animate-in fade-in duration-150 ${
            feedbackMessage.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              : "bg-rose-500/10 border-rose-500/30 text-rose-300"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackMessage.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            )}
            <span className="font-semibold">{feedbackMessage.text}</span>
          </div>
          <button
            onClick={() => setFeedbackMessage(null)}
            className="underline hover:text-white font-medium ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-[#12141a] p-3 rounded-xl border border-[#1f232e]">
        <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-96">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            placeholder="Search by company name, subdomain, or location..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-[#181a24] border border-[#262a38] rounded-lg pl-9 pr-4 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
          />
        </form>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-[#181a24] border border-[#262a38] rounded-lg px-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-amber-500"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="PENDING">Pending</option>
            <option value="SUSPENDED">Suspended</option>
          </select>
        </div>
      </div>

      {/* Organisations Table */}
      <div className="bg-[#12141a] rounded-xl border border-[#1f232e] overflow-hidden shadow-2xl">
        {/* Table Directory Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3 border-b border-[#1f232e] bg-[#161822]/60">
          <div className="flex items-center gap-2.5">
            <span className="font-bold text-white text-xs">
              Registered Organisations
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/20">
              <Building2 className="h-3 w-3" />
              <span>{organisations.length} {organisations.length === 1 ? "organisation" : "organisations"}</span>
            </span>
          </div>
          {organisations.length > 0 && (
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <span>Page</span>
              <span className="font-bold text-white px-1.5 py-0.5 rounded bg-[#1c1f2b] border border-[#282d3e]">
                {currentPage}
              </span>
              <span>of</span>
              <span className="font-bold text-white">
                {totalPages}
              </span>
            </div>
          )}
        </div>

        <ResponsiveTableWrapper variant="dark">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-[#161822] text-[10px] uppercase font-bold tracking-wider text-slate-400 border-b border-[#1f232e]">
              <tr>
                <th className="px-3 py-3.5 text-center w-12 font-bold text-slate-500">
                  #
                </th>
                <th className="px-5 py-3.5">Organisation &amp; Subdomain</th>
                <th className="px-4 py-3.5">Location</th>
                <th className="px-4 py-3.5">Verification Document</th>
                <th className="px-4 py-3.5">Super Admin</th>
                <th className="px-4 py-3.5">Notifications</th>
                <th className="px-4 py-3.5">Status (Toggle)</th>
                <th className="px-4 py-3.5">Created Date</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f232e]/80">
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center py-12 text-slate-500">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-amber-500" />
                    <span>Loading registered organisations...</span>
                  </td>
                </tr>
              ) : organisations.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-12 text-slate-500">
                    <div className="max-w-xs mx-auto space-y-2">
                      <Building2 className="h-8 w-8 mx-auto text-slate-600 mb-1" />
                      <p className="text-slate-300 font-semibold text-sm">No organisations found</p>
                      <p className="text-xs text-slate-500">
                        {search || statusFilter
                          ? "Try adjusting your search query or filter."
                          : "Get started by creating your first organisation."}
                      </p>
                      <button
                        onClick={onCreateClick}
                        className="mt-3 px-4 py-1.5 rounded-lg bg-[#800020] hover:bg-[#991b1b] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow"
                      >
                        <PlusCircle className="h-3.5 w-3.5" />
                        <span>Create Organisation</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedOrganisations.map((org, index) => {
                  const itemNumber = (currentPage - 1) * pageSize + index + 1;
                  const resolvedName = org.companyName || org.name || "Unnamed Organisation";
                  const isDeleting = deletingId === org.id;
                  const isToggling = togglingId === org.id;
                  const isActive = org.status === "ACTIVE";

                  return (
                    <tr
                      key={org.id}
                      className="hover:bg-[#161822]/70 transition-colors group"
                    >
                      {/* Number Count (#) */}
                      <td className="px-3 py-4 text-center">
                        <span className="inline-flex items-center justify-center h-6 min-w-6 px-1.5 rounded-md bg-[#1a1d28] text-slate-400 font-mono text-[11px] font-semibold border border-[#282d3e]">
                          {itemNumber}
                        </span>
                      </td>
                      {/* Organisation Name & Subdomain */}
                      <td className="px-5 py-4 min-w-[240px]">
                        <div className="flex items-center gap-3">
                          <OrganisationLogo logo={org.logo} name={resolvedName} />
                          <div className="min-w-0 flex-1">
                            <span
                              className="font-bold text-white text-sm block truncate group-hover:text-amber-400 transition-colors"
                              title={resolvedName}
                            >
                              {resolvedName}
                            </span>
                            {(() => {
                              const hostname = typeof window !== "undefined" ? window.location.hostname : "";
                              const targetHref = getTenantLoginUrl(org.subdomain);
                              const displayDomain =
                                typeof window !== "undefined" && shouldUseWildcardSubdomains(hostname)
                                  ? `${org.subdomain}.${hostname.endsWith(".localhost") || hostname === "localhost" ? "localhost" : getRootDomain(hostname)}`
                                  : `/org/${org.subdomain}/login`;

                              return (
                                <a
                                  href={targetHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={async (e) => {
                                    if (typeof window === "undefined") return;
                                    const host = window.location.hostname.toLowerCase();
                                    if (shouldUseWildcardSubdomains(host) && !host.endsWith(".localhost") && host !== "localhost" && !host.endsWith(".lvh.me")) {
                                      e.preventDefault();
                                      const port = window.location.port ? `:${window.location.port}` : "";
                                      const targetHost = `${org.subdomain.toLowerCase()}.${getRootDomain(host)}${port}`;
                                      const ok = await isSubdomainReachable(window.location.protocol, targetHost);
                                      const dest = ok
                                        ? `${window.location.protocol}//${targetHost}/login`
                                        : `/org/${org.subdomain.toLowerCase()}/login`;
                                      window.open(dest, "_blank", "noopener,noreferrer");
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 text-[11px] font-mono text-sky-400 hover:text-sky-300 hover:underline truncate mt-0.5"
                                  title={targetHref}
                                >
                                  <Globe className="h-3 w-3 shrink-0 text-slate-500" />
                                  <span>{displayDomain}</span>
                                </a>
                              );
                            })()}
                          </div>
                        </div>
                      </td>

                      {/* Primary Location */}
                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-slate-200 font-medium">
                          <MapPin className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                          <span>{org.primaryLocation || "—"}</span>
                        </div>
                      </td>

                      {/* Verification Document */}
                      <td className="px-4 py-4 whitespace-nowrap">
                        {org.document || org.tradeLicenceDocument ? (
                          <a
                            href={(org.document || org.tradeLicenceDocument) as string}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/25 text-amber-300 hover:text-white text-xs font-semibold transition-all shadow-sm"
                            title="Open verification document in Bunny CDN"
                          >
                            <FileText className="h-3.5 w-3.5 text-amber-400" />
                            <span>View PDF</span>
                            <ExternalLink className="h-3 w-3 opacity-60 group-hover:opacity-100" />
                          </a>
                        ) : (
                          <span className="text-slate-500 text-xs italic">No document</span>
                        )}
                      </td>

                      {/* Super Admin */}
                      <td className="px-4 py-4 min-w-[220px]">
                        {org.superAdmin ? (
                          <div className="space-y-0.5">
                            <div className="font-semibold text-slate-100 text-xs flex items-center gap-1.5">
                              <span>{org.superAdmin.fullName || org.superAdmin.username}</span>
                              <span className="text-[10px] font-mono text-sky-400">
                                @{org.superAdmin.username}
                              </span>
                            </div>
                            <div
                              className="text-[11px] text-slate-400 flex items-center gap-1 truncate max-w-[200px]"
                              title={org.superAdmin.email}
                            >
                              <Mail className="h-3 w-3 text-slate-500 shrink-0" />
                              <span className="truncate">{org.superAdmin.email}</span>
                            </div>
                            {org.superAdmin.phoneNumber && (
                              <div className="text-[11px] text-slate-400 flex items-center gap-1 font-mono">
                                <Phone className="h-3 w-3 text-slate-500 shrink-0" />
                                <span>{org.superAdmin.phoneNumber}</span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-500 text-xs">No admin configured</span>
                        )}
                      </td>

                      {/* Notifications */}
                      <td className="px-4 py-4 min-w-[190px]">
                        {org.notificationConfig ? (
                          <div className="space-y-0.5">
                            {org.notificationConfig.primaryWhatsAppNumber && (
                              <div
                                className="text-[11px] text-emerald-400 flex items-center gap-1 font-mono font-medium"
                                title="Primary WhatsApp"
                              >
                                <MessageSquare className="h-3 w-3 shrink-0" />
                                <span>{org.notificationConfig.primaryWhatsAppNumber}</span>
                              </div>
                            )}
                            {org.notificationConfig.notificationEmail && (
                              <div
                                className="text-[11px] text-slate-400 flex items-center gap-1 truncate max-w-[180px]"
                                title={`Notification email: ${org.notificationConfig.notificationEmail}`}
                              >
                                <Mail className="h-3 w-3 text-slate-500 shrink-0" />
                                <span className="truncate">{org.notificationConfig.notificationEmail}</span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-500 text-xs">—</span>
                        )}
                      </td>

                      {/* Status Toggle Button */}
                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            role="switch"
                            id={`toggle-status-btn-${org.id}`}
                            data-testid="status-toggle-button"
                            aria-checked={isActive}
                            disabled={isToggling}
                            onClick={() => handleRequestToggleStatus(org)}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-amber-500/30 disabled:opacity-50 ${
                              isActive ? "bg-emerald-500" : "bg-[#282d3e]"
                            }`}
                            title={`Click to set status to ${isActive ? "INACTIVE" : "ACTIVE"}`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out flex items-center justify-center ${
                                isActive ? "translate-x-5" : "translate-x-0"
                              }`}
                            >
                              {isToggling && (
                                <Loader2 className="h-3 w-3 text-slate-700 animate-spin" />
                              )}
                            </span>
                          </button>
                          <span
                            className={`text-[11px] font-bold ${
                              isActive ? "text-emerald-400" : "text-slate-400"
                            }`}
                          >
                            {org.status}
                          </span>
                        </div>
                      </td>

                      {/* Created Date */}
                      <td className="px-4 py-4 whitespace-nowrap text-slate-400 text-[11px] font-mono">
                        {org.createdAt
                          ? new Date(org.createdAt).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })
                          : "—"}
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {/* View Dashboard Button */}
                          <Link
                            href={`/org/${org.subdomain}/dashboard`}
                            target="_blank"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 hover:text-white text-xs font-semibold transition-all shadow-sm"
                            title="Open organisation dashboard"
                          >
                            <ExternalLink className="h-3 w-3 text-indigo-400" />
                            <span>Dashboard</span>
                          </Link>

                          {/* WhatsApp Renewal Button */}
                          <button
                            type="button"
                            onClick={() => handleSendWhatsAppRenewal(org)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 hover:text-white text-xs font-semibold transition-all shadow-sm"
                            title="Send 1-Click WhatsApp plan renewal notice"
                          >
                            <MessageSquare className="h-3 w-3 text-emerald-400" />
                            <span>WhatsApp</span>
                          </button>

                          {/* Edit Button */}
                          <button
                            type="button"
                            id={`edit-org-btn-${org.id}`}
                            data-testid="edit-organisation-button"
                            onClick={() => openEditModal(org)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#32394d] bg-[#1a1e2c] hover:bg-[#252b3e] text-slate-200 hover:text-white text-xs font-semibold transition-all shadow-sm"
                            title="Edit organisation details"
                          >
                            <Edit3 className="h-3 w-3 text-amber-400" />
                            <span>Edit</span>
                          </button>

                          {/* Delete Button */}
                          <button
                            type="button"
                            onClick={() => handleDelete(org)}
                            disabled={isDeleting}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/20 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 hover:text-rose-200 text-xs font-semibold transition-all disabled:opacity-50"
                            title="Delete organisation and drop dedicated database"
                          >
                            {isDeleting ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Trash2 className="h-3 w-3" />
                            )}
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </ResponsiveTableWrapper>

        {/* Pagination Controls Bar */}
        {organisations.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3.5 border-t border-[#1f232e] bg-[#161822]/60 text-xs">
            {/* Left: Summary & Rows per page */}
            <div className="flex flex-wrap items-center gap-3 text-slate-400">
              <div>
                Showing{" "}
                <span className="font-semibold text-white">
                  {(currentPage - 1) * pageSize + 1}
                </span>{" "}
                to{" "}
                <span className="font-semibold text-white">
                  {Math.min(currentPage * pageSize, organisations.length)}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-white">
                  {organisations.length}
                </span>{" "}
                organisations
              </div>

              <div className="flex items-center gap-1.5 pl-3 border-l border-[#262a38]">
                <span className="text-[11px] font-medium text-slate-400">Rows per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="px-2 py-1 rounded-lg bg-[#0b0c10] border border-[#262a38] text-slate-200 text-xs focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>

            {/* Right: Page Navigation Buttons */}
            <div className="flex items-center gap-1">
              {/* First Page */}
              <button
                type="button"
                onClick={() => setCurrentPage(1)}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg border border-[#262a38] text-slate-400 hover:text-white hover:bg-[#1f232e] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                title="First Page"
              >
                <ChevronsLeft className="h-3.5 w-3.5" />
              </button>

              {/* Previous Page */}
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#262a38] text-slate-300 hover:text-white hover:bg-[#1f232e] disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-xs font-medium"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Prev</span>
              </button>

              {/* Numeric Page Buttons */}
              <div className="flex items-center gap-1 px-1">
                {getPageNumbers(currentPage, totalPages).map((p, idx) => {
                  if (p === "...") {
                    return (
                      <span
                        key={`ellipsis-${idx}`}
                        className="px-1.5 py-1 text-slate-500 text-xs select-none"
                      >
                        ...
                      </span>
                    );
                  }
                  const pageNum = Number(p);
                  const isActive = pageNum === currentPage;
                  return (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => setCurrentPage(pageNum)}
                      className={`min-w-7 h-7 px-1.5 rounded-lg text-xs font-semibold transition-all ${
                        isActive
                          ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-bold shadow-sm shadow-amber-500/20"
                          : "text-slate-400 hover:bg-[#1f232e] hover:text-white"
                      }`}
                    >
                      {pageNum}
                    </button>
                  );
                })}
              </div>

              {/* Next Page */}
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#262a38] text-slate-300 hover:text-white hover:bg-[#1f232e] disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-xs font-medium"
              >
                <span className="hidden sm:inline">Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>

              {/* Last Page */}
              <button
                type="button"
                onClick={() => setCurrentPage(totalPages)}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg border border-[#262a38] text-slate-400 hover:text-white hover:bg-[#1f232e] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                title="Last Page"
              >
                <ChevronsRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Status Change Confirmation Modal */}
      {statusConfirmTarget && (
        <ConfirmationModal
          isOpen={!!statusConfirmTarget}
          onClose={() => {
            if (!togglingId) {
              setStatusConfirmTarget(null);
              setStatusConfirmError(null);
            }
          }}
          onConfirm={handleConfirmStatusChange}
          title={
            statusConfirmTarget.nextStatus === "ACTIVE"
              ? "Activate Organisation?"
              : "Deactivate Organisation?"
          }
          subtitle={
            statusConfirmTarget.nextStatus === "ACTIVE"
              ? "This will restore active login privileges and live system services for this organisation."
              : "This will temporarily suspend portal login and public access for users of this organisation."
          }
          variant={statusConfirmTarget.nextStatus === "ACTIVE" ? "success" : "warning"}
          icon={
            statusConfirmTarget.nextStatus === "ACTIVE" ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-amber-400" />
            )
          }
          confirmText={
            statusConfirmTarget.nextStatus === "ACTIVE"
              ? "Yes, Activate Organisation"
              : "Yes, Deactivate Organisation"
          }
          cancelText="Cancel"
          isLoading={!!togglingId}
          error={statusConfirmError}
          entityPreview={{
            avatarText: (
              statusConfirmTarget.org.companyName ||
              statusConfirmTarget.org.name ||
              "O"
            )
              .charAt(0)
              .toUpperCase(),
            avatarBg:
              statusConfirmTarget.nextStatus === "ACTIVE"
                ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                : "bg-amber-500/15 text-amber-400 border border-amber-500/30",
            title:
              statusConfirmTarget.org.companyName ||
              statusConfirmTarget.org.name ||
              "Organisation",
            subtitle: `${statusConfirmTarget.org.subdomain}.bfdesk.com • ${
              statusConfirmTarget.org.primaryLocation || "UAE"
            }`,
            badges: [
              {
                text: `Current: ${statusConfirmTarget.org.status}`,
                variant: statusConfirmTarget.org.status === "ACTIVE" ? "success" : "default",
              },
              {
                text: `New: ${statusConfirmTarget.nextStatus}`,
                variant: statusConfirmTarget.nextStatus === "ACTIVE" ? "success" : "warning",
              },
            ],
          }}
          consequences={
            statusConfirmTarget.nextStatus === "ACTIVE"
              ? [
                  {
                    text: `Super admins and staff will immediately regain login access to the portal.`,
                    type: "positive",
                  },
                  {
                    text: `Tenant database connections and operational workflows will become active.`,
                    type: "positive",
                  },
                ]
              : [
                  {
                    text: `Users belonging to "${
                      statusConfirmTarget.org.companyName || statusConfirmTarget.org.name
                    }" will be prevented from logging in.`,
                    type: "warning",
                  },
                  {
                    text: `Subdomain and public-facing portal endpoints will be temporarily halted.`,
                    type: "warning",
                  },
                  {
                    text: `All tenant database records, users, and documents remain securely preserved. You can re-activate at any time.`,
                    type: "neutral",
                  },
                ]
          }
        />
      )}

      {/* Delete Organisation Confirmation Modal */}
      {deletingOrg && (
        <ConfirmationModal
          isOpen={!!deletingOrg}
          onClose={() => {
            setDeletingOrg(null);
            setDeleteError(null);
          }}
          onConfirm={handleConfirmDelete}
          title="Delete Organisation?"
          subtitle="This is a permanent, destructive action. Please review carefully."
          variant="danger"
          icon={<Trash2 className="h-5 w-5" />}
          confirmText="Yes, Delete Organisation"
          cancelText="Cancel"
          isLoading={!!deletingId}
          error={deleteError}
          entityPreview={{
            avatarText: (deletingOrg.companyName || deletingOrg.name || "O").charAt(0).toUpperCase(),
            avatarBg: "bg-gradient-to-br from-amber-500/20 to-[#800020]/25 text-amber-400 border border-amber-500/30",
            title: deletingOrg.companyName || deletingOrg.name || "Unnamed Organisation",
            subtitle: `${deletingOrg.subdomain}.bfdesk.com • ${deletingOrg.primaryLocation || "UAE"}`,
            badges: [
              {
                text: deletingOrg.status,
                variant: deletingOrg.status === "ACTIVE" ? "success" : "default",
              },
            ],
          }}
          consequences={[
            {
              text: `The dedicated PostgreSQL tenant database will be permanently dropped and unlinked.`,
              type: "danger",
            },
            {
              text: `All users, staff logins, and client data associated with this organisation will be wiped.`,
              type: "danger",
            },
            {
              text: `The subdomain "${deletingOrg.subdomain}" will be released immediately.`,
              type: "warning",
            },
          ]}
        />
      )}
    </div>
  );
}
