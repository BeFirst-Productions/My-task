import type { FastifyPluginAsync } from "fastify";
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
  // GET /api/notifications - List notifications with search, filters, and dynamic metrics
  fastify.get("/", getNotificationsHandler);

  // POST /api/notifications/run-expiry-check - Manually trigger daily document expiry check & outbox processing
  fastify.post("/run-expiry-check", runExpiryCheckHandler);

  // POST /api/notifications/clear-all - Clear all notifications
  fastify.post("/clear-all", clearAllClientNotificationsHandler);

  // GET /api/notifications/:id - Single notification
  fastify.get("/:id", getNotificationByIdHandler);

  // DELETE /api/notifications/:id - Delete single notification
  fastify.delete("/:id", deleteClientNotificationHandler);

  // PATCH /api/notifications/:id/status - Update status
  fastify.patch("/:id/status", updateNotificationStatusHandler);

  // POST /api/notifications/:id/resend - Resend notification
  fastify.post("/:id/resend", resendNotificationHandler);
};

