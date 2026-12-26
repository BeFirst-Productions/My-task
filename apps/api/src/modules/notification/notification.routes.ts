import type { FastifyPluginAsync } from "fastify";
import { authenticate, requirePermission } from "../../middleware/auth.middleware.js";
import {
  getNotificationsHandler,
  getNotificationByIdHandler,
  updateNotificationStatusHandler,
  resendNotificationHandler,
  clearAllClientNotificationsHandler,
  deleteClientNotificationHandler,
  runExpiryCheckHandler,
} from "./notification.controller.js";

export const notificationRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("preHandler", authenticate);

  const canListAlerts = requirePermission([
    { module: "alerts", action: "list" },
    { module: "documents", action: "list" },
  ]);
  const canEditAlerts = requirePermission([
    { module: "alerts", action: "edit" },
    { module: "documents", action: "edit" },
    { module: "settings", action: "edit" },
  ]);
  const canDismissAlerts = requirePermission("alerts", "dismiss");

  // GET /api/notifications - List notifications with search, filters, and dynamic metrics
  fastify.get<any>("/", { preHandler: [canListAlerts] }, getNotificationsHandler);

  // POST /api/notifications/run-expiry-check - Manually trigger daily document expiry check & outbox processing
  fastify.post<any>("/run-expiry-check", { preHandler: [canEditAlerts] }, runExpiryCheckHandler);

  // POST /api/notifications/clear-all - Clear all notifications
  fastify.post<any>("/clear-all", { preHandler: [canDismissAlerts] }, clearAllClientNotificationsHandler);

  // GET /api/notifications/:id - Single notification
  fastify.get<any>("/:id", { preHandler: [canListAlerts] }, getNotificationByIdHandler);

  // DELETE /api/notifications/:id - Delete single notification
  fastify.delete<any>("/:id", { preHandler: [canDismissAlerts] }, deleteClientNotificationHandler);

  // PATCH /api/notifications/:id/status - Update status
  fastify.patch<any>("/:id/status", { preHandler: [canEditAlerts] }, updateNotificationStatusHandler);

  // POST /api/notifications/:id/resend - Resend notification
  fastify.post<any>("/:id/resend", { preHandler: [canEditAlerts] }, resendNotificationHandler);
};

