import type { FastifyPluginAsync } from "fastify";
import { authenticate, requirePermission } from "../../middleware/auth.middleware.js";
import {
  createDocumentHandler,
  createBatchDocumentsHandler,
  deleteDocumentHandler,
  getClientsHandler,
  getDocumentByIdHandler,
  getDocumentStatsHandler,
  getDocumentsHandler,
  updateDocumentHandler,
  getDocumentExpiryNotificationsHandler,
  markNotificationReadHandler,
  clearAllDocumentNotificationsHandler,
  deleteDocumentNotificationHandler,
  uploadDocumentToBunnyHandler,
} from "./document.controller.js";

export const documentRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("preHandler", authenticate);

  const canListDocs = requirePermission([
    { module: "documents", action: "list" },
    { module: "dashboard", action: "list" },
    { module: "clients", action: "list" },
  ]);
  const canCreateDocs = requirePermission("documents", "create");
  const canReadAlerts = requirePermission([
    { module: "alerts", action: "list" },
    { module: "documents", action: "list" },
    { module: "dashboard", action: "list" },
  ]);
  const canDismissAlerts = requirePermission([
    { module: "alerts", action: "dismiss" },
    { module: "documents", action: "edit" },
  ]);

  // 1. Direct document upload to Bunny.net CDN Storage
  fastify.post<any>(
    "/upload",
    {
      preHandler: [
        requirePermission([
          { module: "documents", action: "create" },
          { module: "documents", action: "edit" },
          { module: "work_orders", action: "edit" },
        ]),
      ],
    },
    uploadDocumentToBunnyHandler
  );

  // 2. Create a new document for an organisation (stores Bunny CDN URL, schedules reminders)
  fastify.post<any>("/", { preHandler: [canCreateDocs] }, createDocumentHandler);
  fastify.post<any>("/batch", { preHandler: [canCreateDocs] }, createBatchDocumentsHandler);

  // 2. List documents with pagination, filters (documentType, status, expiringInDays), and text search
  fastify.get<any>("/", { preHandler: [canListDocs] }, getDocumentsHandler);

  // 3. Organisation document metrics (total, active, expiring in 30/7/3/1 days, expired)
  fastify.get<any>("/stats", { preHandler: [canListDocs] }, getDocumentStatsHandler);

  // 4. Client / Assigned person list for the organisation (to populate the "Select client" dropdown)
  fastify.get<any>(
    "/clients",
    {
      preHandler: [
        requirePermission([
          { module: "documents", action: "create" },
          { module: "documents", action: "list" },
        ]),
      ],
    },
    getClientsHandler
  );

  // 5. Expiry Check & System Notifications
  fastify.get<any>("/notifications", { preHandler: [canReadAlerts] }, getDocumentExpiryNotificationsHandler);
  fastify.get<any>("/expiry-check", { preHandler: [canReadAlerts] }, getDocumentExpiryNotificationsHandler);
  fastify.patch<any>("/notifications/:id/read", { preHandler: [canDismissAlerts] }, markNotificationReadHandler);
  fastify.post<any>("/notifications/clear-all", { preHandler: [canDismissAlerts] }, clearAllDocumentNotificationsHandler);
  fastify.delete<any>("/notifications/:id", { preHandler: [canDismissAlerts] }, deleteDocumentNotificationHandler);

  // 6. Nested organisation convenience routes
  fastify.get<any>("/organisation/:organisationId", { preHandler: [canListDocs] }, async (request, reply) => {
    const { organisationId } = request.params as { organisationId: string };
    (request.query as any).organisationId = organisationId;
    return getDocumentsHandler(request, reply);
  });

  fastify.get<any>("/organisation/:organisationId/stats", { preHandler: [canListDocs] }, async (request, reply) => {
    const { organisationId } = request.params as { organisationId: string };
    (request.query as any).organisationId = organisationId;
    return getDocumentStatsHandler(request as any, reply);
  });

  fastify.get<any>(
    "/organisation/:organisationId/clients",
    {
      preHandler: [
        requirePermission([
          { module: "documents", action: "create" },
          { module: "documents", action: "list" },
        ]),
      ],
    },
    async (request, reply) => {
      const { organisationId } = request.params as { organisationId: string };
      (request.query as any).organisationId = organisationId;
      return getClientsHandler(request as any, reply);
    }
  );

  fastify.get<any>(
    "/organisation/:organisationId/notifications",
    { preHandler: [canReadAlerts] },
    async (request, reply) => {
      const { organisationId } = request.params as { organisationId: string };
      (request.query as any).organisationId = organisationId;
      return getDocumentExpiryNotificationsHandler(request as any, reply);
    }
  );

  // 7. Single document operations
  fastify.get<any>("/:id", { preHandler: [canListDocs] }, getDocumentByIdHandler);
  fastify.patch<any>("/:id", { preHandler: [requirePermission("documents", "edit")] }, updateDocumentHandler);
  fastify.delete<any>("/:id", { preHandler: [requirePermission("documents", "delete")] }, deleteDocumentHandler);
};
