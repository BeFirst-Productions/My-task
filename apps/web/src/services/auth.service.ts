import { getRootDomain, isIpHostname, isLocalHostname, shouldUseWildcardSubdomains } from "@/lib/tenant-routing";
import type { ModuleAction } from "./user.service";

/**
 * Authentication Service for Next.js Web Application
 * Handles authentication, token persistence, and role-based redirects.
 */

export interface AuthUser {
  id: string;
  fullName: string | null;
  email: string;
  username: string;
  phoneNumber: string;
  role: "PLATFORM_OWNER" | "SUPER_ADMIN" | "ADMIN" | "STAFF" | "SALES_STAFF" | "ACCOUNTANT";
  status: "ACTIVE" | "INACTIVE" | "SUSPENDED" | "INVITED";
  isAvailable?: boolean;
  seatNumber?: string | null;
  isOnBreak?: boolean;
  breakStartedAt?: string | null;
  totalBreakSeconds?: number;
  isOnVacation?: boolean;
  vacationStartedAt?: string | null;
  organisationId: string | null;
  organisation: {
    id: string;
    companyName: string;
    subdomain: string;
    logo: string | null;
    primaryLocation: string;
    status: string;
  } | null;
  customPermissions?: Record<string, any> | null;
  permissions?: Record<string, ModuleAction[]>;
  permittedModules?: string[];
  dashboardRedirect: string;
}

export interface LoginCredentials {
  identifier: string;
  password: string;
  tenantSubdomain?: string;
  seatNumber?: string;
}

export interface LoginResponse {
  success: boolean;
  message?: string;
  data: {
    token: string;
    user: AuthUser;
  };
}

export const TOKEN_KEY = "saas_auth_token";
export const USER_KEY = "saas_auth_user";

function getApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    return ""; // Browser uses Next.js rewrites
  }
  return (
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ||
    "http://localhost:4000"
  );
}

/**
 * Safely persists user session without exceeding browser storage quota (e.g. from large base64 logos)
 */
export function safelyStoreUser(user: AuthUser): void {
  if (typeof window === "undefined") return;
  try {
    const safeUser: AuthUser = {
      ...user,
      organisation: user.organisation
        ? {
            ...user.organisation,
            // Prune huge base64 logos (> 20KB) from localStorage to protect storage quota
            logo:
              user.organisation.logo && user.organisation.logo.length > 20000
                ? null
                : user.organisation.logo,
          }
        : null,
    };
    localStorage.setItem(USER_KEY, JSON.stringify(safeUser));
  } catch (storageErr) {
    console.warn("[Auth] localStorage access failed or restricted:", storageErr);
  }
}

/**
 * Perform login request
 */
export async function loginUser(credentials: LoginCredentials): Promise<{ token: string; user: AuthUser }> {
  const url = `${getApiBaseUrl()}/api/auth/login`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(credentials),
    });
  } catch (networkErr: any) {
    // If Next.js proxy route fails, fallback to direct API endpoint
    const directApiUrl =
      process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:4000";
    try {
      response = await fetch(`${directApiUrl}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(credentials),
      });
    } catch {
      throw new Error("Unable to connect to the backend server. Please verify the API service is running on port 4000.");
    }
  }

  let data: any;
  try {
    data = await response.json();
  } catch {
    if (!response.ok) {
      throw new Error(`Server returned error ${response.status}. Please make sure the backend API service is running.`);
    }
    throw new Error("Invalid response received from the authentication server.");
  }

  if (!response.ok || !data.success) {
    throw new Error(data.message || data.error || "Authentication failed. Please verify your credentials.");
  }

  const { token, user } = data.data;

  // Persist session in localStorage and cookie
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(TOKEN_KEY, token);
      safelyStoreUser(user);
    } catch (storageErr) {
      console.warn("[Auth] localStorage access failed or restricted:", storageErr);
    }

    // Share session cookie across wildcard subdomains only when wildcard subdomains are enabled on a real domain
    const hostname = window.location.hostname.toLowerCase();
    let domainClause = "";

    if (
      !isLocalHostname(hostname) &&
      !isIpHostname(hostname) &&
      !hostname.endsWith(".vercel.app") &&
      shouldUseWildcardSubdomains(hostname) &&
      hostname.includes(".")
    ) {
      domainClause = `; domain=.${getRootDomain(hostname)}`;
    }

    const secureClause = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${TOKEN_KEY}=${token}; path=/${domainClause}; max-age=604800; SameSite=Lax${secureClause}`;
  }

  return { token, user };
}

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * Retrieves the stored session user
 */
export function getStoredUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Retrieves the stored JWT token from localStorage or cross-domain cookie
 */
export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  let token = localStorage.getItem(TOKEN_KEY);
  if (!token) {
    token = getCookie(TOKEN_KEY);
    if (token) {
      try {
        localStorage.setItem(TOKEN_KEY, token);
      } catch {}
    }
  }
  return token;
}

/**
 * Clears the user session and logs out across all subdomains
 */
export function logoutUser(): void {
  if (typeof window !== "undefined") {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    try {
      sessionStorage.clear();
    } catch (e) {}

    // Clear local host cookie
    document.cookie = `${TOKEN_KEY}=; path=/; max-age=0; SameSite=Lax`;

    // Clear wildcard root domain cookie (if set)
    const hostname = window.location.hostname.toLowerCase();

    if (
      !isLocalHostname(hostname) &&
      !isIpHostname(hostname) &&
      !hostname.endsWith(".vercel.app") &&
      hostname.includes(".")
    ) {
      document.cookie = `${TOKEN_KEY}=; path=/; domain=.${getRootDomain(hostname)}; max-age=0; SameSite=Lax`;
    }

    const orgPathMatch = window.location.pathname.match(/^\/org\/([^/]+)(?:\/|$)/i);
    if (orgPathMatch && orgPathMatch[1] && orgPathMatch[1].toLowerCase() !== "dashboard") {
      window.location.href = `/org/${orgPathMatch[1].toLowerCase()}/login`;
      return;
    }

    window.location.href = "/login";
  }
}

/**
 * Refreshes user details from the backend
 */
export async function fetchCurrentUser(): Promise<AuthUser | null> {
  const token = getStoredToken();
  if (!token) return null;

  try {
    let response: Response;
    try {
      response = await fetch(`${getApiBaseUrl()}/api/auth/me`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });
    } catch {
      const directApiUrl =
        process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:4000";
      response = await fetch(`${directApiUrl}/api/auth/me`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });
    }

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        logoutUser();
      }
      return null;
    }

    const data = await response.json();
    if (data.success && data.data) {
      safelyStoreUser(data.data);
      return data.data;
    }
    return null;
  } catch {
    return null;
  }
}


export type StaffAvailabilityMode = "ONLINE" | "OFFLINE" | "VACATION";

/**
 * Updates operational Online / Offline / Vacation availability for logged-in staff
 */
export async function updateStaffAvailability(
  input: boolean | StaffAvailabilityMode
): Promise<{ success: boolean; data?: any; message?: string }> {
  try {
    const token = getStoredToken();
    if (!token) return { success: false, message: "No active session found" };

    const mode: StaffAvailabilityMode =
      typeof input === "boolean" ? (input ? "ONLINE" : "OFFLINE") : input;
    const isAvailable = mode === "ONLINE";

    const response = await fetch(`${getApiBaseUrl()}/api/auth/availability`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ isAvailable, mode }),
    });

    const data = await response.json();
    if (response.ok && data.success) {
      // Update stored user object with new availability / vacation state
      const currentUser = getStoredUser();
      if (currentUser) {
        currentUser.isAvailable = isAvailable;
        currentUser.isOnVacation = mode === "VACATION";
        currentUser.vacationStartedAt =
          mode === "VACATION" ? data.data?.vacationStartedAt || new Date().toISOString() : null;
        currentUser.isOnBreak = false;
        currentUser.breakStartedAt = null;
        if (typeof window !== "undefined") {
          localStorage.setItem(USER_KEY, JSON.stringify(currentUser));
        }
      }
      return { success: true, data: data.data, message: data.message };
    }
    return { success: false, message: data.message || "Failed to update status" };
  } catch (err: any) {
    return { success: false, message: err?.message || "Network error updating status" };
  }
}

export interface OccupiedSeatItem {
  seatNumber: string;
  staffId: string;
  staffName: string;
  role?: string;
  isSelf: boolean;
  isOnBreak?: boolean;
}

export interface OrgSeatsResponse {
  currentSeat: string | null;
  occupiedSeats: OccupiedSeatItem[];
  defaultPresets: string[];
}

/**
 * Fetches organization seats status (occupied vs available)
 */
export async function fetchOrgSeats(): Promise<{ success: boolean; data?: OrgSeatsResponse; message?: string }> {
  try {
    const token = getStoredToken();
    if (!token) return { success: false, message: "No active session found" };

    const response = await fetch(`${getApiBaseUrl()}/api/auth/seats`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();
    if (response.ok && data.success) {
      return { success: true, data: data.data };
    }
    return { success: false, message: data.message || "Failed to load seats" };
  } catch (err: any) {
    return { success: false, message: err?.message || "Network error loading seats" };
  }
}

/**
 * Releases currently occupied workstation seat
 */
export async function releaseStaffSeat(): Promise<{ success: boolean; data?: any; message?: string }> {
  try {
    const token = getStoredToken();
    if (!token) return { success: false, message: "No active session found" };

    const response = await fetch(`${getApiBaseUrl()}/api/auth/release-seat`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();
    if (response.ok && data.success) {
      const stored = getStoredUser();
      if (stored) {
        stored.seatNumber = null;
        safelyStoreUser(stored);
      }
      return { success: true, data: data.data };
    }
    return { success: false, message: data.message || "Failed to release seat" };
  } catch (err: any) {
    return { success: false, message: err?.message || "Network error" };
  }
}

/**
 * Updates operational seat number for logged-in staff
 */
export async function updateStaffSeatNumber(seatNumber: string): Promise<{ success: boolean; data?: any; message?: string }> {
  try {
    const token = getStoredToken();
    if (!token) return { success: false, message: "No active session found" };

    const trimmed = seatNumber ? seatNumber.trim().toUpperCase() : "";
    const response = await fetch(`${getApiBaseUrl()}/api/auth/seat-number`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ seatNumber: trimmed }),
    });

    const data = await response.json();
    if (response.ok && data.success) {
      const stored = getStoredUser();
      if (stored) {
        stored.seatNumber = trimmed;
        safelyStoreUser(stored);
      }
      return { success: true, data: data.data };
    }
    return { success: false, message: data.message || "Failed to update seat number" };
  } catch (err: any) {
    return { success: false, message: err?.message || "Network error" };
  }
}

/**
 * Starts or ends break for logged-in staff
 */
export async function toggleStaffBreak(action: "start" | "end"): Promise<{ success: boolean; data?: any; message?: string }> {
  try {
    const token = getStoredToken();
    if (!token) return { success: false, message: "No active session found" };

    const response = await fetch(`${getApiBaseUrl()}/api/auth/break`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action }),
    });

    const data = await response.json();
    if (response.ok && data.success) {
      const stored = getStoredUser();
      if (stored) {
        stored.isOnBreak = action === "start";
        stored.breakStartedAt = action === "start" ? new Date().toISOString() : null;
        if (action === "start") {
          stored.isAvailable = true;
          stored.isOnVacation = false;
          stored.vacationStartedAt = null;
        }
        if (data.data?.totalBreakSeconds !== undefined) {
          stored.totalBreakSeconds = data.data.totalBreakSeconds;
        }
        safelyStoreUser(stored);
      }
      return { success: true, data: data.data };
    }
    return { success: false, message: data.message || "Failed to update break status" };
  } catch (err: any) {
    return { success: false, message: err?.message || "Network error" };
  }
}

/**
 * Convenience helper returning Authorization Bearer headers for API requests
 */
export function getAuthHeaders(): Record<string, string> {
  const token = getStoredToken();
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}