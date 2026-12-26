import type { FastifyInstance } from "fastify";
import { authenticate, requirePermission } from "../../middleware/auth.middleware.js";
import {
  listWorkOrdersHandler,
  assignServicesHandler,
  updateWorkOrderStatusHandler,
} from "./work-order.controller.js";

export async function workOrderRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);

  fastify.get<any>(
    "/",
    {
      preHandler: [
        requirePermission([
          { module: "work_orders", action: "list" },
          { module: "dashboard", action: "list" },
          { module: "clients", action: "list" },
        ]),
      ],
    },
    listWorkOrdersHandler
  );
  fastify.post<any>("/assign", { preHandler: [requirePermission("work_orders", "create")] }, assignServicesHandler);
  fastify.patch<any>("/:id/status", { preHandler: [requirePermission("work_orders", "edit")] }, updateWorkOrderStatusHandler);
}
