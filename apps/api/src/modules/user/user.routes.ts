import type { FastifyPluginAsync } from "fastify";
import {
  authenticate,
  requirePermission,
  requireRole,
  requireTenantUser,
} from "../../middleware/auth.middleware.js";
import {
  getTenantUsersHandler,
  createTenantUserHandler,
  getTenantUserByIdHandler,
  updateTenantUserHandler,
  deleteTenantUserHandler,
  getPlatformUsersHandler,
  updatePlatformUserStatusHandler,
  getAvailableRolesHandler,
} from "./user.controller.js";

/**
 * Organization Tenant User Routes:
 * Scoped strictly to the logged-in user's organization.
 * Granular permissions enforced via `requirePermission("users", action)` so
 * Super Admins retain full access and authorized users can perform only permitted actions.
 */
export const tenantUserRoutes: FastifyPluginAsync = async (fastify) => {
  // List all available organization roles & permitted module definitions
  fastify.get("/roles", { preHandler: [authenticate, requireTenantUser] }, getAvailableRolesHandler);

  // List all users in organization (also permitted for tasks assignment lookups)
  fastify.get(
    "/",
    {
      preHandler: [
        authenticate,
        requireTenantUser,
        requirePermission([
          { module: "users", action: "list" },
          { module: "tasks", action: "create" },
          { module: "tasks", action: "edit" },
        ]),
      ],
    },
    getTenantUsersHandler
  );

  // Add a new user to the organization
  fastify.post(
    "/",
    { preHandler: [authenticate, requireTenantUser, requirePermission("users", "create")] },
    createTenantUserHandler
  );

  // Get single user details
  fastify.get<{ Params: { id: string } }>(
    "/:id",
    { preHandler: [authenticate, requireTenantUser, requirePermission("users", "list")] },
    getTenantUserByIdHandler
  );

  // Update user in organization
  fastify.patch<{ Params: { id: string } }>(
    "/:id",
    { preHandler: [authenticate, requireTenantUser, requirePermission("users", "edit")] },
    updateTenantUserHandler
  );

  // Delete user from organization
  fastify.delete<{ Params: { id: string } }>(
    "/:id",
    { preHandler: [authenticate, requireTenantUser, requirePermission("users", "delete")] },
    deleteTenantUserHandler
  );
};

/**
 * Platform Owner User Routes:
 * Accessible only by PLATFORM_OWNER to manage users globally.
 */
export const platformUserRoutes: FastifyPluginAsync = async (fastify) => {
  const platformGuards = [authenticate, requireRole(["PLATFORM_OWNER"])];

  // List all users globally across all organizations
  fastify.get("/", { preHandler: platformGuards }, getPlatformUsersHandler);

  // Update account status globally (ACTIVE, INACTIVE, SUSPENDED)
  fastify.patch<{ Params: { id: string } }>("/:id/status", { preHandler: platformGuards }, updatePlatformUserStatusHandler);
};
