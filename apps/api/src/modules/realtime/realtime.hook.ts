import type { FastifyInstance, FastifyRequest } from "fastify";
import { prisma } from "../../database/index.js";
import { verifyToken } from "../auth/auth.utils.js";
import { emitOrgSync, emitPlatformSync, type RealtimeDomain } from "./realtime.service.js";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

interface RealtimeContext {
  actorUserId?: string;
  actorRole?: string;
  orgTarget?: string | null;
}

declare module "fastify" {
  interface FastifyRequest {
    __realtimeCtx?: RealtimeContext;
  }
}

function getCleanPath(url: string): string {
  const qIdx = url.indexOf("?");
  return qIdx >= 0 ? url.slice(0, qIdx) : url;
}

function extractActorAndOrgFromRequest(request: FastifyRequest): RealtimeContext {
  let actorUserId = request.user?.userId;
  let actorRole = request.user?.role;
  let orgTarget: string | null = request.user?.organisationId ?? null;

  if (!actorUserId || !orgTarget) {
    const authHeader = request.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      try {
        const decoded = verifyToken(authHeader.substring(7));
        if (decoded) {
          actorUserId = actorUserId || decoded.userId;
          actorRole = actorRole || decoded.role;
          orgTarget = orgTarget || decoded.organisationId || decoded.subdomain || null;
        }
      } catch {
        // Ignore invalid token here; auth middleware enforces route auth
      }
    }
  }

  if (!orgTarget) {
    const headerOrg =
      (request.headers["x-organisation-id"] as string | undefined) ||
      (request.headers["x-tenant-id"] as string | undefined);
    const query = (request.query || {}) as Record<string, any>;
    const body = (request.body || {}) as Record<string, any>;
    const params = (request.params || {}) as Record<string, any>;

    orgTarget =
      headerOrg ||
      body.organisationId ||
      body.orgSubdomain ||
      body.subdomain ||
      query.organisationId ||
      query.orgSubdomain ||
      params.organisationId ||
      params.subdomain ||
      params.idOrSubdomain ||
      null;
  }

  return { actorUserId, actorRole, orgTarget };
}

async function resolveMissingOrgFromSingleResource(
  path: string,
  method: string
): Promise<string | null> {
  try {
    // /api/documents/:id (DELETE / PATCH)
    const docMatch = path.match(/^\/api\/documents\/([^/]+)$/);
    if (docMatch && docMatch[1] && !["upload", "batch", "notifications", "stats", "clients"].includes(docMatch[1])) {
      const doc = await prisma.document.findUnique({
        where: { id: docMatch[1] },
        select: { organisationId: true },
      });
      return doc?.organisationId ?? null;
    }

    // /api/tokens/:id/status or /api/tokens/:id/messages
    const tokenMatch = path.match(/^\/api\/tokens\/([^/]+)\/(status|messages)$/);
    if (tokenMatch && tokenMatch[1]) {
      const token = await prisma.supportToken.findUnique({
        where: { id: tokenMatch[1] },
        select: { organisationId: true },
      });
      return token?.organisationId ?? null;
    }

    // /api/organisations/:id or /api/organisations/:id/status
    const orgMatch = path.match(/^\/api\/organisations\/([^/]+)(?:\/status)?$/);
    if (orgMatch && orgMatch[1] && method !== "POST") {
      return orgMatch[1];
    }

    // /api/platform/users/:id/status or /api/staff-management/:id/status
    const userStatusMatch = path.match(/^\/api\/(?:platform\/users|staff-management)\/([^/]+)\/status$/);
    if (userStatusMatch && userStatusMatch[1]) {
      const u = await prisma.user.findUnique({
        where: { id: userStatusMatch[1] },
        select: { organisationId: true },
      });
      return u?.organisationId ?? null;
    }

    // /api/proforma/:id
    const proformaMatch = path.match(/^\/api\/proforma\/([^/]+)$/);
    if (proformaMatch && proformaMatch[1]) {
      const pf = await prisma.proformaInvoice.findUnique({
        where: { id: proformaMatch[1] },
        select: { organisationId: true },
      });
      return pf?.organisationId ?? null;
    }
  } catch {
    // Non-fatal fallback
  }
  return null;
}

function dispatchRealtimeForRoute(
  path: string,
  method: string,
  ctx: RealtimeContext
): void {
  const { orgTarget, actorUserId } = ctx;

  // Skip login & seed
  if (path === "/api/auth/login" || path === "/api/auth/seed") {
    return;
  }

  // Staff availability / break / seat actions
  if (path.startsWith("/api/auth/")) {
    void emitOrgSync(
      orgTarget,
      ["staff_management", "users", "work_orders", "notifications", "dashboard"],
      actorUserId
    );
    return;
  }

  // Clients & Wallet / Convert-to-Work / Proforma generation
  if (path.startsWith("/api/clients")) {
    const domains: RealtimeDomain[] = ["clients", "dashboard", "reports"];
    if (path.includes("generate-proforma")) {
      domains.push("proformas", "invoices");
    } else if (path.includes("convert-to-work")) {
      domains.push("work_orders", "proformas", "invoices", "notifications", "staff_management");
    } else {
      domains.push("work_orders", "proformas", "documents");
    }
    void emitOrgSync(orgTarget, domains, actorUserId);
    return;
  }

  // Work Orders
  if (path.startsWith("/api/work-orders")) {
    void emitOrgSync(
      orgTarget,
      ["work_orders", "clients", "tasks", "staff_management", "notifications", "dashboard", "reports"],
      actorUserId
    );
    return;
  }

  // Tasks
  if (path.startsWith("/api/tasks")) {
    void emitOrgSync(
      orgTarget,
      ["tasks", "staff_management", "notifications", "dashboard", "reports"],
      actorUserId
    );
    return;
  }

  // Documents & Document Expiry Notifications
  if (path.startsWith("/api/documents")) {
    if (path === "/api/documents/upload") return; // file upload before record save
    void emitOrgSync(
      orgTarget,
      ["documents", "clients", "notifications", "dashboard", "reports"],
      actorUserId
    );
    return;
  }

  // Proforma & Tax Invoices
  if (path.startsWith("/api/proforma")) {
    void emitOrgSync(
      orgTarget,
      ["proformas", "invoices", "clients", "dashboard", "reports"],
      actorUserId
    );
    return;
  }

  // Service Management / Catalog
  if (path.startsWith("/api/services") || path.startsWith("/api/service-catalog")) {
    void emitOrgSync(orgTarget, ["services", "dashboard"], actorUserId);
    return;
  }

  // Tenant Users
  if (path.startsWith("/api/org/users")) {
    void emitOrgSync(
      orgTarget,
      ["users", "staff_management", "tasks", "work_orders", "dashboard", "reports"],
      actorUserId
    );
    emitPlatformSync(["platform_users", "organisations", "dashboard"], actorUserId);
    return;
  }

  // Staff Management
  if (path.startsWith("/api/staff-management")) {
    void emitOrgSync(
      orgTarget,
      ["staff_management", "users", "tasks", "work_orders", "notifications", "dashboard"],
      actorUserId
    );
    return;
  }

  // Settings
  if (path.startsWith("/api/settings")) {
    if (path.includes("/platform")) {
      emitPlatformSync(["settings"], actorUserId);
    } else {
      void emitOrgSync(
        orgTarget,
        ["settings", "dashboard", "documents", "notifications"],
        actorUserId
      );
    }
    return;
  }

  // Notifications
  if (path.startsWith("/api/notifications")) {
    void emitOrgSync(orgTarget, ["notifications", "dashboard"], actorUserId);
    return;
  }

  // WhatsApp config / webhook
  if (path.startsWith("/api/whatsapp")) {
    void emitOrgSync(orgTarget, ["settings", "notifications", "documents"], actorUserId);
    return;
  }

  // Support Tokens & System Notifications (cross-tenant: Platform Owner <-> Org SuperAdmin)
  if (path.startsWith("/api/tokens")) {
    if (path.startsWith("/api/tokens/notifications/system")) {
      if (ctx.actorRole === "PLATFORM_OWNER" && !orgTarget) {
        emitPlatformSync(["platform_notifications"], actorUserId);
      } else {
        void emitOrgSync(orgTarget, ["notifications"], actorUserId);
      }
      return;
    }

    // Token created, status changed, or chat message added: sync BOTH org & platform
    emitPlatformSync(
      ["platform_tokens", "platform_notifications", "organisations"],
      actorUserId
    );
    void emitOrgSync(
      orgTarget,
      ["tokens", "notifications", "settings"],
      actorUserId
    );
    return;
  }

  // Platform Organisations
  if (path.startsWith("/api/organisations")) {
    emitPlatformSync(
      ["organisations", "platform_users", "platform_notifications", "dashboard"],
      actorUserId
    );
    if (method !== "POST" && orgTarget) {
      void emitOrgSync(orgTarget, ["settings", "users", "dashboard"], actorUserId);
    }
    return;
  }

  // Enquiries (landing page or Platform Owner)
  if (path.startsWith("/api/enquiries")) {
    emitPlatformSync(
      ["enquiries", "platform_notifications", "dashboard"],
      actorUserId
    );
    return;
  }

  // Platform Owner global user management
  if (path.startsWith("/api/platform/users")) {
    emitPlatformSync(["platform_users", "organisations", "dashboard"], actorUserId);
    if (orgTarget) {
      void emitOrgSync(orgTarget, ["users", "staff_management"], actorUserId);
    }
  }
}

export function registerRealtimeHook(fastify: FastifyInstance): void {
  fastify.addHook("onSend", (request, reply, payload, done) => {
    if (
      request.method === "GET" &&
      !request.url.startsWith("/api/realtime/stream") &&
      !reply.hasHeader("Cache-Control")
    ) {
      reply.header("Cache-Control", "no-store, no-cache, must-revalidate");
      reply.header("Pragma", "no-cache");
    }
    done(null, payload);
  });

  fastify.addHook("preHandler", async (request) => {
    if (!MUTATING_METHODS.has(request.method)) return;

    const path = getCleanPath(request.url);
    if (path === "/api/auth/login" || path === "/api/auth/seed" || path === "/api/documents/upload") {
      return;
    }

    const ctx = extractActorAndOrgFromRequest(request);
    if (!ctx.orgTarget) {
      ctx.orgTarget = await resolveMissingOrgFromSingleResource(path, request.method);
    }
    request.__realtimeCtx = ctx;
  });

  fastify.addHook("onResponse", (request, reply, done) => {
    try {
      if (!MUTATING_METHODS.has(request.method) || reply.statusCode < 200 || reply.statusCode >= 400) {
        done();
        return;
      }

      const path = getCleanPath(request.url);
      const ctx = request.__realtimeCtx || extractActorAndOrgFromRequest(request);
      dispatchRealtimeForRoute(path, request.method, ctx);
    } catch {
      // Never impact response lifecycle
    }
    done();
  });
}
