import type { FastifyInstance } from "fastify";
import { authenticate, requirePermission } from "../../middleware/auth.middleware.js";
import {
  getStaffManagementHandler,
  updateStaffStatusHandler,
} from "./staff-management.controller.js";

export async function staffManagementRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get<any>(
    "/",
    {
      preHandler: [
        requirePermission([
          { module: "staff", action: "list" },
          { module: "work_orders", action: "create" },
          { module: "dashboard", action: "list" },
        ]),
      ],
    },
    getStaffManagementHandler
  );
  app.patch<any>("/:id/status", { preHandler: [requirePermission("staff", "edit")] }, updateStaffStatusHandler);
}
