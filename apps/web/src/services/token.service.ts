/**
 * Support Token and Platform Request Service
 * Provides complete 2-sided communication between Organisation SuperAdmin and Platform Owner.
 */

import { getAuthHeaders } from "./auth.service";

function notifyTokenSystemUpdated() {
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new CustomEvent("token-notification-refresh"));
      localStorage.setItem("bfdesk_token_ping", Date.now().toString());
    } catch {}
  }
}

export type TokenCategory =
  | "DOMAIN_CHANGE"
  | "TECHNICAL_SUPPORT"
  | "BILLING_PLAN"
  | "FEATURE_REQUEST"
  | "ACCESS_PERMISSION"
  | "CUSTOM";

export type TokenPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export type TokenStatus =
  | "OPEN"
  | "IN_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "RESOLVED"
  | "CLOSED";

export interface TokenMessage {
  id: string;
  tokenId: string;
  senderId?: string | null;
  senderName: string;
  senderRole: "PLATFORM_OWNER" | "SUPER_ADMIN" | "ADMIN" | "STAFF";
  message: string;
  createdAt: string;
}

export interface SupportToken {
  id: string;
  tokenNumber: string;
  organisationId: string;
  createdById?: string | null;
  category: TokenCategory;
  customCategory?: string | null;
  priority: TokenPriority;
  status: TokenStatus;
  subject: string;
  description: string;
  currentDomain?: string | null;
  requestedDomain?: string | null;
  resolutionNotes?: string | null;
  createdAt: string;
  updatedAt: string;
  messages?: TokenMessage[];
  organisation?: {
    id: string;
    companyName: string;
    subdomain: string;
    logo?: string | null;
    setting?: {
      websiteUrl?: string | null;
      domainEditUnlocked?: boolean;
    };
  };
  createdBy?: {
    id: string;
    fullName?: string;
    email: string;
    role: string;
  } | null;
}

export interface CreateTokenPayload {
  category: TokenCategory;
  customCategory?: string;
  priority: TokenPriority;
  subject: string;
  description: string;
  currentDomain?: string;
  requestedDomain?: string;
}

export interface DomainEditStatus {
  canEditDomain: boolean;
  settingUnlocked: boolean;
  currentWebsiteUrl: string;
  latestDomainToken?: SupportToken | null;
  isPending: boolean;
  isApproved: boolean;
  isRejected?: boolean;
}

export interface SystemNotificationItem {
  id: string;
  recipientRole?: string | null;
  recipientUserId?: string | null;
  organisationId?: string | null;
  title: string;
  message: string;
  type: string;
  referenceId?: string | null;
  link?: string | null;
  isRead: boolean;
  createdAt: string;
}

/**
 * Fetch all tokens raised by a specific organisation.
 */
export async function fetchOrgTokens(
  orgSubdomain: string,
  filter?: { status?: string; category?: string }
): Promise<SupportToken[]> {
  const params = new URLSearchParams();
  if (filter?.status && filter.status !== "ALL") params.set("status", filter.status);
  if (filter?.category && filter.category !== "ALL") params.set("category", filter.category);

  const query = params.toString() ? `?${params.toString()}` : "";
  const res = await fetch(`/api/tokens/organisation/${encodeURIComponent(orgSubdomain)}${query}`, {
    headers: getAuthHeaders(),
    cache: "no-store",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to fetch organisation tokens");
  }
  const json = await res.json();
  return json.data || [];
}

/**
 * Fetch all tokens across organisations for Platform Owner.
 */
export async function fetchPlatformTokens(filter?: {
  status?: string;
  category?: string;
  organisationId?: string;
}): Promise<SupportToken[]> {
  const params = new URLSearchParams();
  if (filter?.status && filter.status !== "ALL") params.set("status", filter.status);
  if (filter?.category && filter.category !== "ALL") params.set("category", filter.category);
  if (filter?.organisationId) params.set("organisationId", filter.organisationId);

  const query = params.toString() ? `?${params.toString()}` : "";
  const res = await fetch(`/api/tokens/platform${query}`, {
    headers: getAuthHeaders(),
    cache: "no-store",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to fetch platform tokens");
  }
  const json = await res.json();
  return json.data || [];
}

/**
 * Fetch single token with full message thread.
 */
export async function fetchTokenDetails(tokenId: string): Promise<SupportToken> {
  const res = await fetch(`/api/tokens/${encodeURIComponent(tokenId)}`, {
    headers: getAuthHeaders(),
    cache: "no-store",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to fetch token details");
  }
  const json = await res.json();
  return json.data;
}

/**
 * Raise a new support token.
 */
export async function createSupportToken(
  orgSubdomain: string,
  payload: CreateTokenPayload
): Promise<SupportToken> {
  const res = await fetch(`/api/tokens`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
    },
    body: JSON.stringify({
      ...payload,
      orgSubdomain,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to create support token");
  }
  const json = await res.json();
  notifyTokenSystemUpdated();
  return json.data;
}

/**
 * Update token status (e.g. APPROVED, IN_REVIEW, REJECTED, RESOLVED).
 */
export async function updateTokenStatus(
  tokenId: string,
  status: TokenStatus,
  resolutionNotes?: string,
  approveDomainChange?: boolean
): Promise<SupportToken> {
  const res = await fetch(`/api/tokens/${encodeURIComponent(tokenId)}/status`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
    },
    body: JSON.stringify({
      status,
      resolutionNotes,
      approveDomainChange,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to update token status");
  }
  const json = await res.json();
  notifyTokenSystemUpdated();
  return json.data;
}

/**
 * Append message to token thread.
 */
export async function sendTokenMessage(
  tokenId: string,
  message: string,
  sender?: { role?: string; fullName?: string }
): Promise<TokenMessage> {
  const res = await fetch(`/api/tokens/${encodeURIComponent(tokenId)}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
    },
    body: JSON.stringify({
      message,
      senderRole: sender?.role,
      senderName: sender?.fullName,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to send message");
  }
  const json = await res.json();
  notifyTokenSystemUpdated();
  return json.data;
}

/**
 * Query current domain edit permission status.
 */
export async function fetchDomainEditStatus(
  orgSubdomain: string
): Promise<DomainEditStatus> {
  const res = await fetch(`/api/tokens/domain-status/${encodeURIComponent(orgSubdomain)}`, {
    headers: getAuthHeaders(),
    cache: "no-store",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to check domain status");
  }
  const json = await res.json();
  return json.data;
}

/**
 * Fetch system notifications.
 */
export async function fetchSystemNotifications(
  role?: string,
  organisationId?: string,
  userId?: string,
  limit?: number
): Promise<{ notifications: SystemNotificationItem[]; unreadCount: number; totalCount?: number }> {
  const params = new URLSearchParams();
  if (role) params.set("role", role);
  if (organisationId) params.set("organisationId", organisationId);
  if (userId) params.set("userId", userId);
  if (limit) params.set("limit", String(limit));

  const query = params.toString() ? `?${params.toString()}` : "";
  const res = await fetch(`/api/tokens/notifications/system${query}`, {
    headers: getAuthHeaders(),
    cache: "no-store",
  });
  if (!res.ok) {
    return { notifications: [], unreadCount: 0, totalCount: 0 };
  }
  const json = await res.json();
  return json.data || { notifications: [], unreadCount: 0, totalCount: 0 };
}

/**
 * Mark notification as read.
 */
export async function markNotificationAsRead(id: string): Promise<void> {
  await fetch(`/api/tokens/notifications/system/${encodeURIComponent(id)}/read`, {
    method: "PATCH",
    headers: getAuthHeaders(),
  }).catch(() => {});
  notifyTokenSystemUpdated();
}

/**
 * Mark all notifications as read.
 */
export async function markAllNotificationsAsRead(
  role?: string,
  organisationId?: string,
  userId?: string
): Promise<void> {
  await fetch(`/api/tokens/notifications/system/read-all`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ role, organisationId, userId }),
  }).catch(() => {});
  notifyTokenSystemUpdated();
}

/**
 * Clear/delete all system notifications.
 */
export async function clearAllSystemNotifications(
  role?: string,
  organisationId?: string,
  userId?: string
): Promise<void> {
  await fetch(`/api/tokens/notifications/system/clear-all`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ role, organisationId, userId }),
  }).catch(() => {});
  notifyTokenSystemUpdated();
}

/**
 * Delete a single system notification.
 */
export async function deleteSystemNotification(id: string): Promise<void> {
  await fetch(`/api/tokens/notifications/system/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: getAuthHeaders(),
  }).catch(() => {});
  notifyTokenSystemUpdated();
}
