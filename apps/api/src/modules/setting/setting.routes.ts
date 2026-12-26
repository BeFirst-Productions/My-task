import type { FastifyPluginAsync } from "fastify";
import { authenticate, requirePermission, requireRole } from "../../middleware/auth.middleware.js";
import {
  getPlatformSettingHandler,
  updatePlatformSettingHandler,
  getOrganisationSettingHandler,
  updateOrganisationSettingHandler,
} from "./setting.controller.js";

export const settingRoutes: FastifyPluginAsync = async (fastify) => {
  // Platform settings routes (GET stays readable for universal login branding)
  fastify.get("/platform", getPlatformSettingHandler);
  fastify.patch(
    "/platform",
    { preHandler: [authenticate, requireRole(["PLATFORM_OWNER"])] },
    updatePlatformSettingHandler
  );

  // Organisation settings routes (GET stays readable for tenant login branding; PATCH enforces settings:edit)
  fastify.get("/organisation/:idOrSubdomain", getOrganisationSettingHandler);
  fastify.patch<any>(
    "/organisation/:idOrSubdomain",
    { preHandler: [authenticate, requirePermission("settings", "edit")] },
    updateOrganisationSettingHandler
  );
};
