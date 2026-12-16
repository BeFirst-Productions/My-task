/**
 * Multi-Tenant Portal Routing Helpers
 *
 * Supports both:
 * 1. Wildcard Subdomain Portals (e.g. ibh.bfdesk.com/login, ibh.localhost:3000/login)
 * 2. Path-Based Organization Portals (e.g. bfdesk.com/org/ibh/login, app.vercel.app/org/ibh/login)
 *
 * Path-based routing acts as an automatic safe fallback on custom VPS domains
 * until wildcard DNS (*.yourdomain.com) + SSL is explicitly enabled via
 * NEXT_PUBLIC_ENABLE_WILDCARD_SUBDOMAINS=true.
 */

export function extractSubdomainFromHost(host: string): string | null {
  if (!host) return null;
  const cleanHost = host.split(":")[0].toLowerCase();

  if (cleanHost.endsWith(".localhost")) {
    return cleanHost.replace(".localhost", "");
  }
  if (cleanHost.endsWith(".lvh.me")) {
    return cleanHost.replace(".lvh.me", "");
  }

  if (
    cleanHost === "localhost" ||
    cleanHost === "127.0.0.1" ||
    /^\d+\.\d+\.\d+\.\d+$/.test(cleanHost)
  ) {
    return null;
  }

  if (cleanHost.endsWith(".vercel.app")) {
    return null;
  }

  const configuredRoot = process.env.NEXT_PUBLIC_ROOT_DOMAIN?.trim().toLowerCase();
  if (configuredRoot && cleanHost.endsWith(`.${configuredRoot}`)) {
    const prefix = cleanHost.slice(0, -(configuredRoot.length + 1));
    if (prefix && prefix !== "www" && !prefix.includes(".")) {
      return prefix;
    }
    return null;
  }

  const parts = cleanHost.split(".");
  if (parts.length >= 3 && parts[0] !== "www") {
    return parts[0];
  }

  return null;
}

export function isLocalHostname(hostname: string): boolean {
  const clean = hostname.split(":")[0].toLowerCase();
  return (
    clean === "localhost" ||
    clean === "127.0.0.1" ||
    clean.endsWith(".localhost") ||
    clean.endsWith(".lvh.me")
  );
}

export function isIpHostname(hostname: string): boolean {
  const clean = hostname.split(":")[0].toLowerCase();
  return /^\d+\.\d+\.\d+\.\d+$/.test(clean);
}

export function getRootDomain(hostname: string): string {
  const clean = hostname.split(":")[0].toLowerCase();
  const configuredRoot = process.env.NEXT_PUBLIC_ROOT_DOMAIN?.trim().toLowerCase();
  if (configuredRoot) {
    return configuredRoot;
  }

  const stripped = clean.replace(/^(www|admin|platform)\./, "");
  const parts = stripped.split(".");
  if (parts.length >= 3) {
    return parts.slice(-2).join(".");
  }
  return stripped || "bfdesk.com";
}

/**
 * Determines whether wildcard tenant subdomains (e.g. ibh.bfdesk.com) should be
 * used for navigation on the current host.
 * Always enabled on *.localhost / *.lvh.me; enabled on custom production domains
 * only when NEXT_PUBLIC_ENABLE_WILDCARD_SUBDOMAINS=true or already visiting a subdomain.
 */
export function shouldUseWildcardSubdomains(hostname: string): boolean {
  const clean = hostname.split(":")[0].toLowerCase();

  if (clean === "localhost" || clean.endsWith(".localhost") || clean.endsWith(".lvh.me")) {
    return true;
  }

  if (clean === "127.0.0.1" || isIpHostname(clean) || clean.endsWith(".vercel.app")) {
    return false;
  }

  if (process.env.NEXT_PUBLIC_ENABLE_WILDCARD_SUBDOMAINS === "true") {
    return true;
  }

  // If the visitor is already browsing via a live tenant subdomain, keep subdomain navigation active
  return extractSubdomainFromHost(clean) !== null;
}

/**
 * Verifies in real time whether a production tenant subdomain resolves via DNS,
 * terminates TLS, and routes to our live application before navigating cross-origin.
 * Prevents dead-end DNS_PROBE_FINISHED_NXDOMAIN errors if wildcard DNS/SSL is not active yet.
 */
export async function isSubdomainReachable(
  protocol: string,
  targetHost: string,
  timeoutMs: number = 1500
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const cleanHost = targetHost.split(":")[0].toLowerCase();

  // Local wildcard loopback (.localhost / .lvh.me) resolves natively
  if (cleanHost === "localhost" || cleanHost.endsWith(".localhost") || cleanHost.endsWith(".lvh.me")) {
    return true;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${protocol}//${targetHost}/api/health?t=${Date.now()}`, {
      method: "GET",
      mode: "cors",
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) return false;
    const json = await res.json().catch(() => null);
    return json?.status === "ok";
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Returns the browser URL for an organization's individual login portal.
 */
export function getTenantLoginUrl(subdomain: string): string {
  const slug = subdomain.trim().toLowerCase();
  if (typeof window === "undefined") {
    return `/org/${slug}/login`;
  }

  const { hostname, protocol, port } = window.location;
  const portSuffix = port ? `:${port}` : "";

  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".lvh.me")) {
    const devBase = hostname.endsWith(".lvh.me") ? "lvh.me" : "localhost";
    return `${protocol}//${slug}.${devBase}${portSuffix}/login`;
  }

  if (shouldUseWildcardSubdomains(hostname)) {
    const rootDomain = getRootDomain(hostname);
    return `${protocol}//${slug}.${rootDomain}${portSuffix}/login`;
  }

  return `/org/${slug}/login`;
}

/**
 * Returns the browser URL for the Universal SaaS Login Portal.
 */
export function getUniversalLoginUrl(): string {
  if (typeof window === "undefined") {
    return "/login";
  }

  const { hostname, protocol, port } = window.location;
  const portSuffix = port ? `:${port}` : "";

  if (hostname.endsWith(".localhost") || hostname.endsWith(".lvh.me")) {
    const devBase = hostname.endsWith(".lvh.me") ? "lvh.me" : "localhost";
    return `${protocol}//${devBase}${portSuffix}/login`;
  }

  const currentSub = extractSubdomainFromHost(hostname);
  if (currentSub) {
    const rootDomain = getRootDomain(hostname);
    return `${protocol}//${rootDomain}${portSuffix}/login`;
  }

  return "/login";
}
