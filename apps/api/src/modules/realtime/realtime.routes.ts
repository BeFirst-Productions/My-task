import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import { authenticate, type RequestUser } from "../../middleware/auth.middleware.js";
import { verifyToken } from "../auth/auth.utils.js";
import { prisma } from "../../database/index.js";
import {
  getOrgScopeKey,
  getScopeVersionsSnapshot,
  PLATFORM_SCOPE,
  subscribeToRealtimeStream,
} from "./realtime.service.js";

function resolveUserScope(user: RequestUser): string | null {
  if (user.role === "PLATFORM_OWNER") {
    return PLATFORM_SCOPE;
  }
  if (user.organisationId) {
    return getOrgScopeKey(user.organisationId);
  }
  return null;
}

async function authenticateStreamRequest(
  request: FastifyRequest<{ Querystring: { token?: string } }>,
  reply: FastifyReply
) {
  const authHeader = request.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authenticate(request, reply);
  }

  const queryToken = request.query?.token;
  if (!queryToken) {
    return reply.status(401).send({
      success: false,
      error: "Unauthorized",
      message: "Authentication token is required for realtime stream.",
    });
  }

  const payload = verifyToken(queryToken);
  if (!payload || !payload.userId) {
    return reply.status(401).send({
      success: false,
      error: "Unauthorized",
      message: "Invalid or expired realtime token.",
    });
  }

  const userRecord = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: { status: true },
  });

  if (!userRecord || userRecord.status === "SUSPENDED") {
    return reply.status(403).send({
      success: false,
      error: "AccountSuspended",
      message: "Your account has been suspended.",
    });
  }

  request.user = {
    userId: payload.userId,
    role: payload.role,
    organisationId: payload.organisationId ?? null,
    subdomain: payload.subdomain ?? null,
  };
}

export const realtimeRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get<{ Querystring: { token?: string } }>(
    "/stream",
    { preHandler: [authenticateStreamRequest] },
    async (request, reply) => {
      if (!request.user) {
        return reply.status(401).send({ success: false, message: "Unauthorized" });
      }
      const scopeKey = resolveUserScope(request.user);
      if (!scopeKey) {
        return reply.status(403).send({
          success: false,
          message: "No organization or platform scope associated with this session.",
        });
      }
      subscribeToRealtimeStream(scopeKey, request.user.userId, reply);
    }
  );

  fastify.get(
    "/versions",
    { preHandler: [authenticate] },
    async (request, reply) => {
      if (!request.user) {
        return reply.status(401).send({ success: false, message: "Unauthorized" });
      }
      const scopeKey = resolveUserScope(request.user);
      if (!scopeKey) {
        return reply.status(403).send({
          success: false,
          message: "No organization or platform scope associated with this session.",
        });
      }
      return reply.status(200).send({
        success: true,
        data: getScopeVersionsSnapshot(scopeKey),
      });
    }
  );
};
