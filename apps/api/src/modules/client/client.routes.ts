import type { FastifyInstance } from "fastify";
import { authenticate, requirePermission } from "../../middleware/auth.middleware.js";
import {
  createClientHandler,
  generateProformaHandler,
  listClientsHandler,
  getClientDetailsHandler,
  convertToWorkHandler,
  topUpWalletHandler,
  getSalesStaffHandler,
  updateClientHandler,
  deleteClientHandler,
} from "./client.controller.js";

export async function clientRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);

  fastify.get<any>(
    "/",
    {
      preHandler: [
        requirePermission([
          { module: "clients", action: "list" },
          { module: "proforma", action: "create" },
          { module: "proforma", action: "list" },
          { module: "invoices", action: "create" },
          { module: "invoices", action: "list" },
          { module: "documents", action: "create" },
          { module: "work_orders", action: "list" },
        ]),
      ],
    },
    listClientsHandler
  );
  fastify.get<any>(
    "/sales-staff",
    {
      preHandler: [
        requirePermission([
          { module: "clients", action: "list" },
          { module: "clients", action: "create" },
          { module: "clients", action: "edit" },
          { module: "proforma", action: "create" },
          { module: "invoices", action: "create" },
        ]),
      ],
    },
    getSalesStaffHandler
  );
  fastify.post<any>("/", { preHandler: [requirePermission("clients", "create")] }, createClientHandler);
  fastify.get<any>(
    "/:id",
    {
      preHandler: [
        requirePermission([
          { module: "clients", action: "list" },
          { module: "work_orders", action: "list" },
          { module: "proforma", action: "list" },
          { module: "invoices", action: "list" },
        ]),
      ],
    },
    getClientDetailsHandler
  );
  fastify.post<any>(
    "/:id/generate-proforma",
    {
      preHandler: [
        requirePermission([
          { module: "proforma", action: "create" },
          { module: "clients", action: "edit" },
        ]),
      ],
    },
    generateProformaHandler
  );
  fastify.post<any>("/:id/convert-to-work", { preHandler: [requirePermission("clients", "edit")] }, convertToWorkHandler);
  fastify.post<any>("/:id/top-up-wallet", { preHandler: [requirePermission("clients", "edit")] }, topUpWalletHandler);
  fastify.put<any>("/:id", { preHandler: [requirePermission("clients", "edit")] }, updateClientHandler);
  fastify.delete<any>("/:id", { preHandler: [requirePermission("clients", "delete")] }, deleteClientHandler);
}
