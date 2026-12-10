import type { FastifyPluginAsync } from "fastify";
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
  fastify.get("/config", getWhatsAppConfigHandler);
  fastify.post("/config", saveWhatsAppConfigHandler);
  fastify.post("/test-ping", sendWhatsAppTestPingHandler);
  fastify.get("/health", checkWhatsAppHealthHandler);
};
