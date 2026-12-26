import { getAuthHeaders } from "./auth.service";

function getApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    return ""; // Browser uses Next.js rewrites on port 3000 -> Fastify port 4000
  }
  return process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
}

export interface WhatsAppConfigData {
  id?: string;
  organisationId: string;
  phoneNumberId: string;
  wabaId: string;
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  qualityRating: "GREEN" | "YELLOW" | "RED" | "UNKNOWN";
  tokenLast4: string;
  isActive: boolean;
  isCoexistenceActive: boolean;
  healthStatus: "HEALTHY" | "WARNING" | "DISCONNECTED" | "TOKEN_EXPIRED" | "RATE_LIMITED";
  lastHealthCheck: string | null;
  errorMessage: string | null;
  webhookVerifyToken: string | null;
}

export interface SaveWhatsAppConfigPayload {
  phoneNumberId: string;
  wabaId: string;
  accessToken?: string;
  displayPhoneNumber?: string;
  webhookVerifyToken?: string;
}

/**
 * Fetches WhatsApp Cloud API configuration for an organisation
 */
export async function fetchWhatsAppConfig(orgId?: string): Promise<{
  isConfigured: boolean;
  config: WhatsAppConfigData | null;
}> {
  const base = getApiBaseUrl();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...getAuthHeaders(),
  };
  if (orgId) headers["x-organisation-id"] = orgId;

  const res = await fetch(`${base}/api/whatsapp/config`, { headers });
  if (!res.ok) {
    throw new Error(`Failed to fetch WhatsApp configuration (${res.status})`);
  }
  return res.json();
}

/**
 * Saves or updates WhatsApp Cloud API configuration
 */
export async function saveWhatsAppConfig(
  payload: SaveWhatsAppConfigPayload,
  orgId?: string
): Promise<{ success: boolean; account: WhatsAppConfigData }> {
  const base = getApiBaseUrl();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...getAuthHeaders(),
  };
  if (orgId) headers["x-organisation-id"] = orgId;

  const res = await fetch(`${base}/api/whatsapp/config`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json.error || "Failed to save WhatsApp configuration");
  }
  return json;
}

/**
 * Sends a live Test Ping message to a recipient phone number
 */
export async function sendWhatsAppTestPing(
  recipientPhone: string,
  templateName?: string,
  orgId?: string
): Promise<{ success: boolean; wamid?: string; templateUsed?: string; error?: string }> {
  const base = getApiBaseUrl();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...getAuthHeaders(),
  };
  if (orgId) headers["x-organisation-id"] = orgId;

  const res = await fetch(`${base}/api/whatsapp/test-ping`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      recipientPhone,
      templateName: templateName || "hello_world",
      useTemplate: true,
    }),
  });

  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || "Failed to send WhatsApp test ping");
  }
  return json;
}

/**
 * Checks connection health against Meta Graph API
 */
export async function checkWhatsAppHealth(orgId?: string): Promise<{
  success: boolean;
  qualityRating?: string;
  verifiedName?: string;
  displayPhoneNumber?: string;
  error?: string;
}> {
  const base = getApiBaseUrl();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...getAuthHeaders(),
  };
  if (orgId) headers["x-organisation-id"] = orgId;

  const res = await fetch(`${base}/api/whatsapp/health`, { headers });
  return res.json();
}

/**
 * Manually triggers the document expiry scan & outbox processing
 */
export async function triggerManualExpiryScan(orgId?: string): Promise<{
  success: boolean;
  message: string;
  data: { scannedDocuments: number; alertsGenerated: number };
}> {
  const base = getApiBaseUrl();
  const url = orgId
    ? `${base}/api/notifications/run-expiry-check?organisationId=${encodeURIComponent(orgId)}`
    : `${base}/api/notifications/run-expiry-check`;

  const res = await fetch(url, { method: "POST", headers: getAuthHeaders() });
  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json.message || "Failed to execute expiry check");
  }
  return json;
}
