import type { FastifyReply, FastifyRequest } from "fastify";
import { prisma } from "../database/index.js";
import { verifyToken } from "../modules/auth/auth.utils.js";
import { resolveUserPermissions, type ModuleAction } from "../modules/user/user.constants.js";

export interface RequestUser {
  userId: string;
  role: string;
  organisationId: string | null;
  subdomain?: string | null;
  hasCustomPermissions?: boolean;
}

declare module "fastify" {
  interface FastifyRequest {
    user?: RequestUser;
  }
}

/**
 * Middleware: Verifies the Bearer JWT token in the Authorization header.
 * Attaches the decoded user to `request.user`.
 */
export async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return reply.status(401).send({
      success: false,
      error: "Unauthorized",
      message: "Authentication token is missing or malformed.",
    });
  }

  const token = authHeader.substring(7);
  const payload = verifyToken(token);

  if (!payload || !payload.userId) {
    return reply.status(401).send({
      success: false,
      error: "Unauthorized",
      message: "Authentication token is invalid or has expired.",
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
      message: "Your account has been suspended by your administrator.",
    });
  }

  request.user = {
    userId: payload.userId,
    role: payload.role,
    organisationId: payload.organisationId ?? null,
    subdomain: payload.subdomain ?? null,
  };
}

/**
 * Middleware Factory: Enforces that the authenticated user has one of the specified roles.
 * Returns 403 Forbidden if the user's role is not allowed.
 */
export function requireRole(allowedRoles: string[]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.user) {
      return reply.status(401).send({
        success: false,
        error: "Unauthorized",
        message: "Authentication required.",
      });
    }

    if (!allowedRoles.includes(request.user.role)) {
      return reply.status(403).send({
        success: false,
        error: "Forbidden",
        message: `Access denied. Requires one of roles: [${allowedRoles.join(", ")}]. Current role: ${request.user.role}`,
      });
    }
  };
}

/**
 * Middleware: Ensures the user belongs to an organization (Tenant Super Admin, Admin, or Staff).
 * Blocks users with no organization associated (or Platform Owners using tenant-scoped endpoints).
 */
export async function requireTenantUser(request: FastifyRequest, reply: FastifyReply) {
  if (!request.user) {
    return reply.status(401).send({
      success: false,
      error: "Unauthorized",
      message: "Authentication required.",
    });
  }

  if (!request.user.organisationId) {
    return reply.status(403).send({
      success: false,
      error: "TenantContextRequired",
      message: "This operation requires an active organization context.",
    });
  }
}

export interface PermissionCheck {
  module: string;
  action?: ModuleAction;
}

/**
 * Middleware factory: Verifies that the authenticated tenant user has real-time
 * database permission for the required module (and optional action).
 * Passing an array checks if ANY of the listed { module, action } pairs is allowed
 * (useful for shared dropdown/lookup endpoints across modules).
 */
export function requirePermission(
  moduleOrChecks: string | PermissionCheck[],
  action?: ModuleAction
) {
  const checks: PermissionCheck[] =
    typeof moduleOrChecks === "string"
      ? [{ module: moduleOrChecks, action }]
      : moduleOrChecks;

  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.user) {
      return reply.status(401).send({
        success: false,
        error: "Unauthorized",
        message: "Authentication required.",
      });
    }

    if (request.user.role === "PLATFORM_OWNER") {
      return;
    }

    if (!request.user.organisationId) {
      return reply.status(403).send({
        success: false,
        error: "TenantContextRequired",
        message: "This operation requires an active organization context.",
      });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: request.user.userId },
      select: {
        role: true,
        status: true,
        organisationId: true,
        customPermissions: true,
        organisation: { select: { enabledModules: true } },
      },
    });

    if (!dbUser || dbUser.organisationId !== request.user.organisationId) {
      return reply.status(401).send({
        success: false,
        error: "Unauthorized",
        message: "User account no longer exists in this organization.",
      });
    }

    if (dbUser.status === "SUSPENDED" || dbUser.status === "INACTIVE") {
      return reply.status(403).send({
        success: false,
        error: "AccountDisabled",
        message: "Your account has been disabled or suspended.",
      });
    }

    const hasCustom =
      dbUser.customPermissions !== null &&
      dbUser.customPermissions !== undefined &&
      typeof dbUser.customPermissions === "object" &&
      !Array.isArray(dbUser.customPermissions) &&
      Object.keys(dbUser.customPermissions as Record<string, unknown>).length > 0;
    request.user.hasCustomPermissions = hasCustom;

    if (dbUser.role === "SUPER_ADMIN") {
      return;
    }

    const effective = resolveUserPermissions(
      dbUser.role,
      dbUser.customPermissions,
      dbUser.organisation?.enabledModules
    );

    const allowed = checks.some((chk) => {
      const modActions = effective[chk.module];
      if (!Array.isArray(modActions) || modActions.length === 0) return false;
      if (!chk.action) return true;
      return modActions.includes(chk.action);
    });

    if (!allowed) {
      const requiredDesc = checks
        .map((c) => (c.action ? `${c.module}:${c.action}` : c.module))
        .join(" or ");
      return reply.status(403).send({
        success: false,
        error: "PermissionDenied",
        message: `You do not have permission to perform this action (${requiredDesc}).`,
      });
    }
  };
}
