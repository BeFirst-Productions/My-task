import type { FastifyInstance } from "fastify";
import { authenticate, requirePermission } from "../../middleware/auth.middleware.js";
import {
  getCategoriesHandler,
  getCategoryHandler,
  createCategoryHandler,
  updateCategoryHandler,
  deleteCategoryHandler,
  createSubcategoryHandler,
  updateSubcategoryHandler,
  deleteSubcategoryHandler,
  clearAllCategoriesHandler,
} from "./service.controller.js";

export async function serviceRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);

  fastify.get("/", getCategoriesHandler);
  fastify.get("/:id", getCategoryHandler);
  fastify.post("/", { preHandler: [requirePermission("services", "create")] }, createCategoryHandler);
  fastify.patch("/:id", { preHandler: [requirePermission("services", "edit")] }, updateCategoryHandler);
  fastify.delete("/all", { preHandler: [requirePermission("services", "delete")] }, clearAllCategoriesHandler);
  fastify.delete("/:id", { preHandler: [requirePermission("services", "delete")] }, deleteCategoryHandler);

  // Subcategory endpoints
  fastify.post("/:categoryId/subcategories", { preHandler: [requirePermission("services", "create")] }, createSubcategoryHandler);
  fastify.patch("/subcategories/:id", { preHandler: [requirePermission("services", "edit")] }, updateSubcategoryHandler);
  fastify.delete("/subcategories/:id", { preHandler: [requirePermission("services", "delete")] }, deleteSubcategoryHandler);
}
