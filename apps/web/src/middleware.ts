import { NextResponse, type NextRequest } from "next/server";
import { extractSubdomainFromHost } from "@/lib/tenant-routing";

/**
 * Enterprise Multi-Tenant SaaS Edge Authentication & Subdomain Routing Middleware
 *
 * Runs at the network edge BEFORE any page is rendered.
 * Automatically handles:
 * 1. Wildcard Subdomain dynamic rewrites (e.g. ibh.domain.com/dashboard -> /org/ibh/dashboard)
 * 2. Platform Owner portal routing (e.g. admin.domain.com -> /platform-owner)
 * 3. Path-based organization portals (e.g. domain.com/org/ibh/login & /org/ibh/dashboard)
 * 4. Protected route authentication verification & security headers
 */
export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const host = request.headers.get("host") || "";
  const token = request.cookies.get("saas_auth_token")?.value;
  const subdomain = extractSubdomainFromHost(host);

  // ── 0. Cross-Origin Subdomain Session Handoff Bridge ──────────────────────────
  // When redirecting across isolated subdomains (e.g. localhost -> ibh.localhost or bfdesk.com -> ibh.bfdesk.com),
  // a short-lived auth_token parameter is passed so middleware can set the subdomain cookie.
  const queryAuthToken = request.nextUrl.searchParams.get("auth_token");
  if (queryAuthToken) {
    const cleanUrl = new URL(request.url);
    cleanUrl.searchParams.delete("auth_token");
    const isHttps =
      request.nextUrl.protocol === "https:" ||
      request.headers.get("x-forwarded-proto") === "https";
    const redirectRes = NextResponse.redirect(cleanUrl);
    redirectRes.cookies.set("saas_auth_token", queryAuthToken, {
      path: "/",
      maxAge: 604800,
      sameSite: "lax",
      secure: isHttps,
    });
    return redirectRes;
  }

  // ── 1. Tenant & Role Subdomain Rewrites ─────────────────────────────────────────

  // Case A: Platform Admin Subdomain (e.g. admin.yourdomain.com or platform.yourdomain.com)
  if (subdomain === "admin" || subdomain === "platform") {
    if (!token && pathname !== "/login") {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirect", "/platform-owner");
      return NextResponse.redirect(loginUrl);
    }
    if (pathname === "/" || pathname === "/dashboard") {
      const rewriteUrl = new URL(`/platform-owner${search}`, request.url);
      const res = NextResponse.rewrite(rewriteUrl);
      applySecurityHeaders(res);
      return res;
    }
  }

  // Case B: Organization Tenant Subdomain (e.g. ibh.yourdomain.com, ibh.localhost:3000)
  if (subdomain && subdomain !== "admin" && subdomain !== "platform") {
    // Prevent Platform Owner portal paths from being served under a tenant subdomain
    if (pathname.startsWith("/platform-owner") || pathname.startsWith("/platform-admin")) {
      return NextResponse.redirect(new URL("/login", request.url));
    }

    // Unauthenticated tenant visitors trying to access dashboard -> redirect cleanly to login
    if (!token && pathname !== "/login") {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirect", "/dashboard");
      return NextResponse.redirect(loginUrl);
    }

    // Rewrite root or /dashboard on tenant subdomain to that organization's workspace
    if (pathname === "/" || pathname === "/dashboard") {
      const rewriteUrl = new URL(`/org/${subdomain}/dashboard${search}`, request.url);
      const res = NextResponse.rewrite(rewriteUrl);
      res.headers.set("x-tenant-subdomain", subdomain);
      applySecurityHeaders(res);
      return res;
    }

    // Rewrite other clean sub-paths on tenant domain (e.g. /settings, /clients) to /org/subdomain/...
    if (
      !pathname.startsWith("/org") &&
      !pathname.startsWith("/api") &&
      !pathname.startsWith("/_next") &&
      pathname !== "/login"
    ) {
      const rewriteUrl = new URL(`/org/${subdomain}${pathname}${search}`, request.url);
      const res = NextResponse.rewrite(rewriteUrl);
      res.headers.set("x-tenant-subdomain", subdomain);
      applySecurityHeaders(res);
      return res;
    }
  }

  // ── 2. Standard Root Domain Route Protection ──────────────────────────────────
  const orgLoginMatch = pathname.match(/^\/org\/([^/]+)\/login\/?$/i);
  const isOrgLoginRoute = Boolean(orgLoginMatch);

  const isProtectedRoute =
    (!isOrgLoginRoute && pathname.startsWith("/org")) ||
    pathname.startsWith("/platform-owner") ||
    pathname.startsWith("/platform-admin") ||
    pathname.startsWith("/dashboard");

  // Guard protected routes against unauthenticated access
  if (isProtectedRoute && !token) {
    let loginUrl: URL;
    const orgPathMatch = pathname.match(/^\/org\/([^/]+)(?:\/|$)/i);
    if (orgPathMatch && orgPathMatch[1] && orgPathMatch[1].toLowerCase() !== "dashboard") {
      loginUrl = new URL(`/org/${orgPathMatch[1].toLowerCase()}/login`, request.url);
    } else {
      loginUrl = new URL("/login", request.url);
      if (pathname.startsWith("/platform-owner") || pathname.startsWith("/platform-admin")) {
        loginUrl.searchParams.set("redirect", "/platform-owner");
      } else {
        loginUrl.searchParams.set("redirect", "/dashboard");
      }
    }
    const response = NextResponse.redirect(loginUrl);
    response.headers.set("Cache-Control", "no-store, max-age=0");
    return response;
  }

  // If user already has an active session and visits /login with a safe relative redirect
  if (token && pathname === "/login") {
    const redirectParam = request.nextUrl.searchParams.get("redirect");
    if (redirectParam && redirectParam.startsWith("/") && !redirectParam.startsWith("//")) {
      return NextResponse.redirect(new URL(redirectParam, request.url));
    }
  }

  // ── 3. Attach Security Headers ────────────────────────────────────────────────
  const response = NextResponse.next();
  applySecurityHeaders(response);
  return response;
}

function applySecurityHeaders(res: NextResponse) {
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("X-XSS-Protection", "1; mode=block");
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - api routes (Fastify proxy)
     * - _next/static (static build assets)
     * - _next/image (image optimization files)
     * - Static asset extensions (.png, .jpg, .jpeg, .svg, .ico, .webp)
     */
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};

