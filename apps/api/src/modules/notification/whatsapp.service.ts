import { prisma } from "../../database/index.js";
import { encryptToken, decryptToken, maskToken } from "../auth/crypto.utils.js";
import crypto from "node:crypto";

const GRAPH_API_VERSION = process.env.WHATSAPP_GRAPH_VERSION || "v22.0";
const GRAPH_BASE_URL = `https://graph.facebook.com/${GRAPH_API_VERSION}`;

/**
 * Normalizes any phone number into E.164 pure digits format without leading '+'
 * which is strictly required by Meta Cloud API.
 * e.g. "+971 50 123 4567" -> "971501234567"
 * "0501234567" -> "971501234567" (UAE standard)
 */
export function normalizeWhatsAppNumber(rawNumber: string): string {
  if (!rawNumber) return "";
  let digits = rawNumber.replace(/\D/g, "");

  // UAE local number transformation: 05X XXXXXXX (10 digits) -> 9715X XXXXXXX
  if (digits.startsWith("05") && digits.length === 10) {
    digits = "971" + digits.slice(1);
  } else if (digits.startsWith("5") && digits.length === 9) {
    digits = "971" + digits;
  }

  return digits;
}

/**
 * Retrieves the WhatsApp account for an organization with decrypted token.
 */
export async function getWhatsAppAccount(organisationId: string) {
  const account = await prisma.whatsAppAccount.findUnique({
    where: { organisationId },
    include: { templates: true },
  });

  if (!account) return null;

  return {
    ...account,
    accessToken: decryptToken(account.encryptedAccessToken),
  };
}

/**
 * Saves or updates WhatsApp account credentials for an organization.
 */
export async function saveWhatsAppAccount(
  organisationId: string,
  input: {
    phoneNumberId: string;
    wabaId: string;
    accessToken?: string;
    displayPhoneNumber?: string;
    webhookVerifyToken?: string;
  }
) {
  const existing = await prisma.whatsAppAccount.findUnique({
    where: { organisationId },
  });

  let encryptedAccessToken = existing?.encryptedAccessToken || "";
  let tokenLast4 = existing?.tokenLast4 || "";

  if (input.accessToken && input.accessToken.trim() !== "") {
    encryptedAccessToken = encryptToken(input.accessToken.trim());
    tokenLast4 = maskToken(input.accessToken.trim());
  }

  const verifyToken =
    input.webhookVerifyToken ||
    existing?.webhookVerifyToken ||
    `waba_${organisationId.slice(0, 8)}_${crypto.randomBytes(4).toString("hex")}`;

  const account = await prisma.whatsAppAccount.upsert({
    where: { organisationId },
    create: {
      organisationId,
      phoneNumberId: input.phoneNumberId.trim(),
      wabaId: input.wabaId.trim(),
      displayPhoneNumber: input.displayPhoneNumber?.trim() || null,
      encryptedAccessToken,
      tokenLast4,
      webhookVerifyToken: verifyToken,
      healthStatus: "HEALTHY",
      qualityRating: "GREEN",
    },
    update: {
      phoneNumberId: input.phoneNumberId.trim(),
      wabaId: input.wabaId.trim(),
      ...(input.displayPhoneNumber !== undefined ? { displayPhoneNumber: input.displayPhoneNumber.trim() } : {}),
      ...(input.accessToken && input.accessToken.trim() !== "" ? { encryptedAccessToken, tokenLast4 } : {}),
      webhookVerifyToken: verifyToken,
    },
  });

  return {
    id: account.id,
    organisationId: account.organisationId,
    phoneNumberId: account.phoneNumberId,
    wabaId: account.wabaId,
    displayPhoneNumber: account.displayPhoneNumber,
    tokenLast4: account.tokenLast4,
    healthStatus: account.healthStatus,
    qualityRating: account.qualityRating,
    isActive: account.isActive,
    webhookVerifyToken: account.webhookVerifyToken,
  };
}

/**
 * Checks connection health directly against Meta Graph API.
 */
export async function checkWhatsAppHealth(organisationId: string): Promise<{
  success: boolean;
  qualityRating?: string;
  verifiedName?: string;
  displayPhoneNumber?: string;
  error?: string;
}> {
  const account = await getWhatsAppAccount(organisationId);
  if (!account || !account.accessToken || !account.phoneNumberId) {
    return {
      success: false,
      error: "WhatsApp Cloud API credentials not configured for this organization.",
    };
  }

  try {
    const url = `${GRAPH_BASE_URL}/${account.phoneNumberId}?fields=verified_name,display_phone_number,quality_rating,status`;
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${account.accessToken}`,
      },
    });

    const data = (await response.json()) as any;

    if (!response.ok) {
      const metaError = data?.error?.message || `HTTP ${response.status}: Failed to reach Meta Graph API`;
      const errorCode = data?.error?.code;

      let status = "DISCONNECTED";
      if (errorCode === 190) status = "TOKEN_EXPIRED";
      if (errorCode === 130429) status = "RATE_LIMITED";

      await prisma.whatsAppAccount.update({
        where: { organisationId },
        data: {
          healthStatus: status,
          errorMessage: metaError,
          lastHealthCheck: new Date(),
        },
      });

      return { success: false, error: metaError };
    }

    const qualityRating = data.quality_rating || "GREEN";
    const verifiedName = data.verified_name || null;
    const displayPhoneNumber = data.display_phone_number || account.displayPhoneNumber;

    await prisma.whatsAppAccount.update({
      where: { organisationId },
      data: {
        healthStatus: "HEALTHY",
        qualityRating,
        verifiedName,
        displayPhoneNumber,
        errorMessage: null,
        lastHealthCheck: new Date(),
      },
    });

    return {
      success: true,
      qualityRating,
      verifiedName,
      displayPhoneNumber,
    };
  } catch (err: any) {
    const errorMsg = err?.message || "Network error connecting to Meta WhatsApp API";
    await prisma.whatsAppAccount.update({
      where: { organisationId },
      data: {
        healthStatus: "WARNING",
        errorMessage: errorMsg,
        lastHealthCheck: new Date(),
      },
    });
    return { success: false, error: errorMsg };
  }
}

/**
 * Sends a pre-approved Meta WhatsApp Template message (Category: UTILITY).
 */
export async function sendWhatsAppTemplateMessage(params: {
  organisationId: string;
  recipientPhone: string;
  templateName: string;
  languageCode?: string;
  parameters: string[]; // Ordered list of {{1}}, {{2}}, etc.
  documentNotificationId?: string;
}): Promise<{
  success: boolean;
  wamid?: string;
  error?: string;
}> {
  const account = await getWhatsAppAccount(params.organisationId);
  if (!account || !account.accessToken || !account.phoneNumberId) {
    return {
      success: false,
      error: "WhatsApp Cloud API credentials are not configured.",
    };
  }

  const cleanPhone = normalizeWhatsAppNumber(params.recipientPhone);
  if (!cleanPhone || cleanPhone.length < 8) {
    return {
      success: false,
      error: `Invalid recipient phone number: ${params.recipientPhone}`,
    };
  }

  const isSandboxNoParamTemplate =
    params.templateName === "hello_world" || params.templateName === "jaspers_market_plain_text_v1";
  const language = params.languageCode || (isSandboxNoParamTemplate ? "en_US" : "en");
  const bodyParams = (params.parameters || []).map((text) => ({
    type: "text",
    text: String(text || "-"),
  }));

  const templateObj: any = {
    name: params.templateName,
    language: {
      code: language,
    },
  };

  if (bodyParams.length > 0) {
    templateObj.components = [
      {
        type: "body",
        parameters: bodyParams,
      },
    ];
  }

  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: cleanPhone,
    type: "template",
    template: templateObj,
  };

  try {
    const url = `${GRAPH_BASE_URL}/${account.phoneNumberId}/messages`;
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${account.accessToken}`,
      },
      body: JSON.stringify(payload),
    });

    const data = (await response.json()) as any;

    if (!response.ok) {
      const errDetails = data?.error?.message || `Meta API Error (${response.status})`;
      const errCode = data?.error?.code;

      if (params.documentNotificationId) {
        await prisma.documentNotification.update({
          where: { id: params.documentNotificationId },
          data: {
            status: "FAILED",
            errorDetails: `Meta Error ${errCode}: ${errDetails}`,
            lastAttemptAt: new Date(),
            attemptCount: { increment: 1 },
          },
        });
      }

      return {
        success: false,
        error: `Meta Error ${errCode || response.status}: ${errDetails}`,
      };
    }

    const wamid = data?.messages?.[0]?.id;

    if (params.documentNotificationId) {
      await prisma.documentNotification.update({
        where: { id: params.documentNotificationId },
        data: {
          status: "SENT",
          sentAt: new Date(),
          wamid: wamid || null,
          templateName: params.templateName,
          errorDetails: null,
          lastAttemptAt: new Date(),
          attemptCount: { increment: 1 },
        },
      });
    }

    return {
      success: true,
      wamid,
    };
  } catch (err: any) {
    const errorMsg = err?.message || "Network exception sending WhatsApp message";

    if (params.documentNotificationId) {
      await prisma.documentNotification.update({
        where: { id: params.documentNotificationId },
        data: {
          status: "FAILED",
          errorDetails: errorMsg,
          lastAttemptAt: new Date(),
          attemptCount: { increment: 1 },
        },
      });
    }

    return {
      success: false,
      error: errorMsg,
    };
  }
}

/**
 * Sends a direct text message (e.g. for Test Ping to admin number).
 */
export async function sendWhatsAppTextMessage(params: {
  organisationId: string;
  recipientPhone: string;
  messageText: string;
}): Promise<{
  success: boolean;
  wamid?: string;
  error?: string;
}> {
  const account = await getWhatsAppAccount(params.organisationId);
  if (!account || !account.accessToken || !account.phoneNumberId) {
    return {
      success: false,
      error: "WhatsApp Cloud API credentials are not configured.",
    };
  }

  const cleanPhone = normalizeWhatsAppNumber(params.recipientPhone);
  if (!cleanPhone || cleanPhone.length < 8) {
    return {
      success: false,
      error: `Invalid recipient phone number: ${params.recipientPhone}`,
    };
  }

  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: cleanPhone,
    type: "text",
    text: {
      body: params.messageText,
      preview_url: false,
    },
  };

  try {
    const url = `${GRAPH_BASE_URL}/${account.phoneNumberId}/messages`;
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${account.accessToken}`,
      },
      body: JSON.stringify(payload),
    });

    const data = (await response.json()) as any;

    if (!response.ok) {
      const errDetails = data?.error?.message || `Meta API Error (${response.status})`;
      const errCode = data?.error?.code;
      return {
        success: false,
        error: `Meta Error ${errCode || response.status}: ${errDetails}`,
      };
    }

    const wamid = data?.messages?.[0]?.id;
    return {
      success: true,
      wamid,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Network exception sending WhatsApp message",
    };
  }
}

/**
 * Processes incoming Meta WhatsApp Webhook events (delivery receipts & inbound messages).
 */
export async function processMetaWebhookEvent(body: any): Promise<{ handled: boolean }> {
  try {
    if (body.object !== "whatsapp_business_account") {
      return { handled: false };
    }

    const entries = body.entry || [];
    for (const entry of entries) {
      const changes = entry.changes || [];
      for (const change of changes) {
        if (change.field !== "messages") continue;

        const value = change.value;
        const statuses = value?.statuses || [];

        // Handle delivery status updates
        for (const statusItem of statuses) {
          const wamid = statusItem.id;
          const status = statusItem.status; // "sent", "delivered", "read", "failed"
          const timestamp = statusItem.timestamp ? new Date(parseInt(statusItem.timestamp, 10) * 1000) : new Date();

          if (!wamid) continue;

          if (status === "delivered") {
            await prisma.documentNotification.updateMany({
              where: { wamid },
              data: {
                status: "DELIVERED",
                deliveredAt: timestamp,
              },
            });
          } else if (status === "read") {
            await prisma.documentNotification.updateMany({
              where: { wamid },
              data: {
                readAt: timestamp,
              },
            });
          } else if (status === "failed") {
            const err = statusItem.errors?.[0];
            const errStr = err ? `${err.code}: ${err.message}` : "Message delivery failed";
            await prisma.documentNotification.updateMany({
              where: { wamid },
              data: {
                status: "FAILED",
                errorDetails: errStr,
              },
            });
          }
        }
      }
    }

    return { handled: true };
  } catch (error) {
    console.error("❌ Error processing WhatsApp webhook event:", error);
    return { handled: false };
  }
}
