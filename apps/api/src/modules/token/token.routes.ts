import type { FastifyInstance } from "fastify";
import { authenticate, requirePermission, requireRole } from "../../middleware/auth.middleware.js";
import {
  createTokenHandler,
  getOrganisationTokensHandler,
  getPlatformTokensHandler,
  getTokenDetailsHandler,
  updateTokenStatusHandler,
  addTokenMessageHandler,
  getDomainStatusHandler,
  getSystemNotificationsHandler,
  markNotificationReadHandler,
  markAllNotificationsReadHandler,
  clearAllSystemNotificationsHandler,
  deleteSystemNotificationHandler,
} from "./token.controller.js";

export async function tokenRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);

  // Token creation
  fastify.post<any>("/", { preHandler: [requirePermission("tokens", "create")] }, createTokenHandler);

  // Organisation token list
  fastify.get<any>(
    "/organisation/:idOrSubdomain",
    { preHandler: [requirePermission("tokens", "list")] },
    getOrganisationTokensHandler
  );

  // Platform all tokens list
  fastify.get<any>(
    "/platform",
    { preHandler: [requireRole(["PLATFORM_OWNER"])] },
    getPlatformTokensHandler
  );

  // Domain edit authorization status
  fastify.get("/domain-status/:idOrSubdomain", getDomainStatusHandler);

  // System Notifications (shared top-bar notification bell & feed across roles)
  fastify.get("/notifications/system", getSystemNotificationsHandler);
  fastify.patch("/notifications/system/:id/read", markNotificationReadHandler);
  fastify.post("/notifications/system/read-all", markAllNotificationsReadHandler);
  fastify.post("/notifications/system/clear-all", clearAllSystemNotificationsHandler);
  fastify.delete("/notifications/system/:id", deleteSystemNotificationHandler);

  // Single token details & message thread
  fastify.get<any>("/:id", { preHandler: [requirePermission("tokens", "list")] }, getTokenDetailsHandler);

  // Update token status (Approve, Reject, Resolve, etc.)
  fastify.patch<any>("/:id/status", { preHandler: [requirePermission("tokens", "edit")] }, updateTokenStatusHandler);

  // Append message to token
  fastify.post<any>("/:id/messages", { preHandler: [requirePermission("tokens", "edit")] }, addTokenMessageHandler);
}
