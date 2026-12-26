import type { FastifyInstance } from "fastify";
import { authenticate, requirePermission, requireTenantUser } from "../../middleware/auth.middleware.js";
import {
  getTasksHandler,
  getCompanyStaffHandler,
  createTaskHandler,
  updateTaskHandler,
  deleteTaskHandler,
} from "./task.controller.js";

export async function taskRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);

  fastify.get(
    "/",
    {
      preHandler: [
        requirePermission([
          { module: "tasks", action: "list" },
          { module: "dashboard", action: "list" },
        ]),
      ],
    },
    getTasksHandler
  );
  fastify.get("/staff", { preHandler: [requireTenantUser] }, getCompanyStaffHandler);
  fastify.post("/", { preHandler: [requirePermission("tasks", "create")] }, createTaskHandler);
  fastify.patch("/:id", { preHandler: [requirePermission("tasks", "edit")] }, updateTaskHandler);
  fastify.delete("/:id", { preHandler: [requirePermission("tasks", "delete")] }, deleteTaskHandler);
}
