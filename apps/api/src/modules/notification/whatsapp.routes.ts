import type { FastifyPluginAsync } from "fastify";
import { authenticate, requirePermission } from "../../middleware/auth.middleware.js";
import {
  getWhatsAppConfigHandler,
  saveWhatsAppConfigHandler,
  sendWhatsAppTestPingHandler,
  checkWhatsAppHealthHandler,
  verifyMetaWebhookHandler,
  handleMetaWebhookHandler,
} from "./whatsapp.controller.js";

export const whatsappRoutes: FastifyPluginAsync = async (fastify) => {
  // Webhook routes (Public for Meta Graph API)
  fastify.get("/webhook", verifyMetaWebhookHandler);
  fastify.post("/webhook", handleMetaWebhookHandler);

  // Authenticated endpoints for organization settings
  fastify.get(
    "/config",
    { preHandler: [authenticate, requirePermission("settings", "view")] },
    getWhatsAppConfigHandler
  );
  fastify.post(
    "/config",
    { preHandler: [authenticate, requirePermission("settings", "edit")] },
    saveWhatsAppConfigHandler
  );
  fastify.post(
    "/test-ping",
    { preHandler: [authenticate, requirePermission("settings", "edit")] },
    sendWhatsAppTestPingHandler
  );
  fastify.get(
    "/health",
    { preHandler: [authenticate, requirePermission("settings", "view")] },
    checkWhatsAppHealthHandler
  );
};
