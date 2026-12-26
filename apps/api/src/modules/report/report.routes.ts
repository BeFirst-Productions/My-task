import type { FastifyInstance } from "fastify";
import { authenticate, requirePermission } from "../../middleware/auth.middleware.js";
import { getOrganisationAnalyticsHandler } from "./report.controller.js";

export async function reportRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);

  fastify.get(
    "/analytics",
    {
      preHandler: [
        requirePermission([
          { module: "reports", action: "list" },
          { module: "dashboard", action: "list" },
        ]),
      ],
    },
    getOrganisationAnalyticsHandler
  );
}

