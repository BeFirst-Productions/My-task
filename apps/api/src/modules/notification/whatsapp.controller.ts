import type { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../../database/index.js";
import {
  getWhatsAppAccount,
  saveWhatsAppAccount,
  checkWhatsAppHealth,
  sendWhatsAppTextMessage,
  sendWhatsAppTemplateMessage,
  processMetaWebhookEvent,
} from "./whatsapp.service.js";

/**
 * Resolves the target organisation ID from headers or user token.
 * Supports resolution by CUID ID or subdomain (e.g. "ibh").
 */
async function resolveOrgId(req: FastifyRequest): Promise<string | null> {
  const headerOrgId = req.headers["x-organisation-id"] as string | undefined;
  let target = headerOrgId;
  if (!target) {
    const user = (req as any).user;
    if (user?.organisationId) target = user.organisationId;
  }
  if (!target) return null;

  try {
    const org = await prisma.organisation.findFirst({
      where: {
        OR: [
          { id: target },
          { subdomain: target },
        ],
      },
      select: { id: true },
    });
    return org ? org.id : target;
  } catch {
    return target;
  }
}

/**
 * GET /api/whatsapp/config
 */
export async function getWhatsAppConfigHandler(req: FastifyRequest, reply: FastifyReply) {
  const orgId = await resolveOrgId(req);
  if (!orgId) {
    return reply.status(400).send({ error: "Organisation ID is required" });
  }

  const account = await getWhatsAppAccount(orgId);
  if (!account) {
    return reply.send({
      isConfigured: false,
      config: null,
    });
  }

  return reply.send({
    isConfigured: true,
    config: {
      id: account.id,
      organisationId: account.organisationId,
      phoneNumberId: account.phoneNumberId,
      wabaId: account.wabaId,
      displayPhoneNumber: account.displayPhoneNumber,
      verifiedName: account.verifiedName,
      qualityRating: account.qualityRating,
      tokenLast4: account.tokenLast4,
      isActive: account.isActive,
      isCoexistenceActive: account.isCoexistenceActive,
      healthStatus: account.healthStatus,
      lastHealthCheck: account.lastHealthCheck,
      errorMessage: account.errorMessage,
      webhookVerifyToken: account.webhookVerifyToken,
    },
  });
}

/**
 * POST /api/whatsapp/config
 */
export async function saveWhatsAppConfigHandler(req: FastifyRequest, reply: FastifyReply) {
  const orgId = await resolveOrgId(req);
  if (!orgId) {
    return reply.status(400).send({ error: "Organisation ID is required" });
  }

  const body = req.body as {
    phoneNumberId?: string;
    wabaId?: string;
    accessToken?: string;
    displayPhoneNumber?: string;
    webhookVerifyToken?: string;
  };

  if (!body.phoneNumberId || !body.wabaId) {
    return reply.status(400).send({ error: "Phone Number ID and WABA ID are required" });
  }

  const saved = await saveWhatsAppAccount(orgId, {
    phoneNumberId: body.phoneNumberId,
    wabaId: body.wabaId,
    accessToken: body.accessToken,
    displayPhoneNumber: body.displayPhoneNumber,
    webhookVerifyToken: body.webhookVerifyToken,
  });

  // Run immediate background health check if token is provided
  if (body.accessToken) {
    checkWhatsAppHealth(orgId).catch(() => {});
  }

  return reply.send({
    success: true,
    account: saved,
  });
}

/**
 * POST /api/whatsapp/test-ping
 */
export async function sendWhatsAppTestPingHandler(req: FastifyRequest, reply: FastifyReply) {
  const orgId = await resolveOrgId(req);
  if (!orgId) {
    return reply.status(400).send({ error: "Organisation ID is required" });
  }

  const body = req.body as {
    recipientPhone?: string;
    templateName?: string;
    useTemplate?: boolean;
    parameters?: string[];
  };

  if (!body.recipientPhone) {
    return reply.status(400).send({ error: "Recipient phone number is required" });
  }

  // Outside an active 24-hour customer conversation window or in Meta Sandbox,
  // Meta Cloud API strictly requires an approved message template (e.g. 'hello_world' or 'jaspers_market_plain_text_v1').
  const useTemplate = body.useTemplate !== false;
  const templateName = body.templateName || "hello_world";
  const isZeroParamSandboxTemplate =
    templateName === "hello_world" || templateName === "jaspers_market_plain_text_v1";

  let result;
  if (useTemplate) {
    result = await sendWhatsAppTemplateMessage({
      organisationId: orgId,
      recipientPhone: body.recipientPhone,
      templateName,
      languageCode: isZeroParamSandboxTemplate ? "en_US" : "en",
      parameters:
        body.parameters ||
        (isZeroParamSandboxTemplate
          ? []
          : [
              "Valued Client",
              "MyTask CRM Organization",
              "Trade License",
              "TL-2026-001",
              "Dec 15, 2026",
              "7",
              "+971 50 123 4567",
            ]),
    });
  } else {
    const messageText = `✅ [MyTask CRM] WhatsApp Cloud API integration test is successful!\n\nYour WhatsApp Business connection and automated expiry notification service are active.\nSent: ${new Date().toLocaleString()}`;
    result = await sendWhatsAppTextMessage({
      organisationId: orgId,
      recipientPhone: body.recipientPhone,
      messageText,
    });
  }

  if (!result.success) {
    return reply.status(400).send({
      success: false,
      error: result.error,
    });
  }

  return reply.send({
    success: true,
    wamid: result.wamid,
    templateUsed: useTemplate ? templateName : null,
  });
}

/**
 * GET /api/whatsapp/health
 */
export async function checkWhatsAppHealthHandler(req: FastifyRequest, reply: FastifyReply) {
  const orgId = await resolveOrgId(req);
  if (!orgId) {
    return reply.status(400).send({ error: "Organisation ID is required" });
  }

  const result = await checkWhatsAppHealth(orgId);
  return reply.send(result);
}

/**
 * GET /api/whatsapp/webhook
 * Meta Webhook verification handshake
 */
export async function verifyMetaWebhookHandler(req: FastifyRequest, reply: FastifyReply) {
  const query = req.query as {
    "hub.mode"?: string;
    "hub.verify_token"?: string;
    "hub.challenge"?: string;
  };

  const mode = query["hub.mode"];
  const token = query["hub.verify_token"];
  const challenge = query["hub.challenge"];

  if (mode && token) {
    if (mode === "subscribe") {
      // In production, token matches the organisation's or platform verify token
      return reply.status(200).send(challenge);
    }
  }

  return reply.status(403).send("Forbidden");
}

/**
 * POST /api/whatsapp/webhook
 * Inbound webhook receiver for message statuses and replies
 */
export async function handleMetaWebhookHandler(req: FastifyRequest, reply: FastifyReply) {
  const result = await processMetaWebhookEvent(req.body);
  return reply.status(200).send({ success: result.handled });
}
