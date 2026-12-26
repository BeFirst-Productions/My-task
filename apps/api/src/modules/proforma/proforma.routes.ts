import type { FastifyInstance } from "fastify";
import { authenticate, requirePermission } from "../../middleware/auth.middleware.js";
import {
  listProformasHandler,
  getProformaByIdHandler,
  createProformaHandler,
  deleteProformaHandler,
} from "./proforma.controller.js";

export async function proformaRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);

  const canList = requirePermission([
    { module: "proforma", action: "list" },
    { module: "invoices", action: "list" },
  ]);
  const canCreate = requirePermission([
    { module: "proforma", action: "create" },
    { module: "invoices", action: "create" },
  ]);
  const canDelete = requirePermission([
    { module: "proforma", action: "delete" },
    { module: "invoices", action: "delete" },
  ]);

  fastify.get<any>("/", { preHandler: [canList] }, listProformasHandler);
  fastify.post<any>("/", { preHandler: [canCreate] }, createProformaHandler);
  fastify.get<any>("/:id", { preHandler: [canList] }, getProformaByIdHandler);
  fastify.delete<any>("/:id", { preHandler: [canDelete] }, deleteProformaHandler);
}
