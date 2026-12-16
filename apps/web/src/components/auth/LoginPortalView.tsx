"use client";

import React, { useState, useEffect, Suspense } from "react";
import {
  Lock,
  User,
  ArrowRight,
  Eye,
  EyeOff,
  AlertCircle,
  Building2,
  Sparkles,
  ExternalLink,
  ShieldCheck,
  ArrowLeft,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { getStoredToken } from "@/services/auth.service";
import {
  extractSubdomainFromHost,
  getRootDomain,
  getTenantLoginUrl,
  getUniversalLoginUrl,
  isSubdomainReachable,
  shouldUseWildcardSubdomains,
} from "@/lib/tenant-routing";

interface TenantInfo {
  companyName: string;
  subdomain: string;
  logo: string | null;
  primaryLocation?: string;
  primaryColor?: string;
}

interface LoginPortalViewProps {
  /**
   * When rendered on a path-based organization login route (/org/[slug]/login),
   * forces portal enforcement & branding to that organization slug.
   */
  forcedSubdomain?: string;
}

function LoginFormContent({ forcedSubdomain }: LoginPortalViewProps) {
  const { login } = useAuth();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [suggestedPortal, setSuggestedPortal] = useState<{ name: string; subdomain: string } | null>(null);
  const [isMounted, setIsMounted] = useState(false);

  // Tenant Branding State
  const [detectedSubdomain, setDetectedSubdomain] = useState<string | null>(
    forcedSubdomain ? forcedSubdomain.trim().toLowerCase() : null
  );
  const [tenantInfo, setTenantInfo] = useState<TenantInfo | null>(null);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Detect Subdomain (from path prop or host) and Fetch White-Label Branding
  useEffect(() => {
    if (typeof window === "undefined") return;

    let sub: string | null = forcedSubdomain ? forcedSubdomain.trim().toLowerCase() : null;
    if (!sub) {
      const hostSub = extractSubdomainFromHost(window.location.hostname);
      if (hostSub && hostSub !== "admin" && hostSub !== "platform") {
        sub = hostSub;
      }
    }

    if (sub && sub !== "admin" && sub !== "platform") {
      setDetectedSubdomain(sub);

      // Use same-origin Next.js /api rewrite so VPS HTTPS domains & subdomains work without CORS/localhost errors
      fetch(`/api/organisations/by-subdomain/${encodeURIComponent(sub)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.success && data?.data) {
            setTenantInfo({
              companyName: data.data.companyName,
              subdomain: data.data.subdomain,
              logo: data.data.logo || null,
              primaryLocation: data.data.primaryLocation,
              primaryColor: data.data.setting?.primaryColor || undefined,
            });
          }
        })
        .catch((err) => {
          console.warn("[Login] Could not retrieve tenant branding:", err);
        });
    } else {
      setDetectedSubdomain(null);
      setTenantInfo(null);
    }
  }, [forcedSubdomain]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!identifier.trim() || !password) {
      setErrorMessage("Please enter your username/email and password.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setSuggestedPortal(null);
    setStatusMessage("Verifying credentials...");

    try {
      const user = await login({
        identifier: identifier.trim(),
        password,
        tenantSubdomain: detectedSubdomain || undefined,
      });

      setStatusMessage("Opening workspace...");
      const token = getStoredToken();

      if (typeof window !== "undefined") {
        const hostname = window.location.hostname.toLowerCase();
        const port = window.location.port ? `:${window.location.port}` : "";
        const protocol = window.location.protocol;
        const hostSubdomain = extractSubdomainFromHost(hostname);
        const useWildcard = shouldUseWildcardSubdomains(hostname);

        // Clear stale tab state so the session starts cleanly on the primary Dashboard
        try {
          sessionStorage.clear();
        } catch {}

        const tokenParam = token ? `?auth_token=${encodeURIComponent(token)}` : "";

        // Case A: Platform Owner Login (only permitted from Universal Portal; API blocks org portals)
        if (user.role === "PLATFORM_OWNER") {
          if (hostSubdomain) {
            const devBase = hostname.endsWith(".lvh.me") ? "lvh.me" : "localhost";
            const targetHost =
              hostname.endsWith(".localhost") || hostname.endsWith(".lvh.me")
                ? `${devBase}${port}`
                : `${getRootDomain(hostname)}${port}`;
            window.location.href = `${protocol}//${targetHost}/platform-owner${tokenParam}`;
            return;
          }
          window.location.href = `/platform-owner`;
          return;
        }

        // Case B: Organization Tenant User Login
        if (user.organisation?.subdomain) {
          const tenantSlug = user.organisation.subdomain.toLowerCase();

          // Subcase 1: Already on that organization's live subdomain (e.g. ibh.bfdesk.com or ibh.localhost)
          if (hostSubdomain === tenantSlug) {
            window.location.href = "/dashboard";
            return;
          }

          // Subcase 2: Wildcard subdomain routing is enabled — verify target subdomain resolves live before redirecting
          if (useWildcard) {
            const devBase = hostname.endsWith(".lvh.me") ? "lvh.me" : "localhost";
            const targetHost =
              hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".lvh.me")
                ? `${tenantSlug}.${devBase}${port}`
                : `${tenantSlug}.${getRootDomain(hostname)}${port}`;

            const canReachSubdomain = await isSubdomainReachable(protocol, targetHost);
            if (canReachSubdomain) {
              window.location.href = `${protocol}//${targetHost}/dashboard${tokenParam}`;
              return;
            }
          }

          // Subcase 3: Safe same-origin path-based tenant workspace (VPS single-domain, bare IP, *.vercel.app, or unconfigured wildcard DNS)
          window.location.href = `/org/${tenantSlug}/dashboard`;
          return;
        }

        window.location.href = "/dashboard";
        return;
      }
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : "Failed to sign in. Please verify your credentials.";
      setErrorMessage(msg);
      setStatusMessage(null);

      // Extract cross-tenant redirect suggestion when login is restricted to another portal
      const portalMatch = msg.match(/portal:\s*([a-zA-Z0-9_-]+)/i);
      const nameMatch = msg.match(/registered under ["']([^"']+)["']/i);
      if (portalMatch && portalMatch[1]) {
        setSuggestedPortal({
          subdomain: portalMatch[1],
          name: nameMatch ? nameMatch[1] : portalMatch[1].toUpperCase(),
        });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const displayName = tenantInfo?.companyName || (detectedSubdomain ? detectedSubdomain.toUpperCase() : "Bfdesk");
  const tenantBrandColor = tenantInfo?.primaryColor || "#3b82f6";

  return (
    <div className="min-h-screen bg-[#07090e] text-slate-100 flex flex-col justify-between selection:bg-amber-500 selection:text-slate-950 font-sans relative overflow-hidden">
      {/* ── Background Subtle Glow & Pattern ── */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(245,158,11,0.07),rgba(255,255,255,0))]" />
      <div className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 h-[500px] w-[700px] rounded-full bg-amber-500/10 blur-[130px]" />
      <div className="pointer-events-none absolute -bottom-40 right-1/4 h-[400px] w-[500px] rounded-full bg-indigo-600/10 blur-[130px]" />

      {/* ── Main Form Area: Centered, Focused, High-End Card ── */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-10 sm:py-14">
        <div className="w-full max-w-[420px]">
          {detectedSubdomain && (
            <div className="mb-4 flex justify-center">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-indigo-500/10 border border-indigo-500/20 text-indigo-300">
                <Building2 className="h-3.5 w-3.5 text-indigo-400" />
                <span className="capitalize">{detectedSubdomain} Portal</span>
              </span>
            </div>
          )}

          <div className="rounded-2xl border border-white/[0.08] bg-[#0c101d]/90 backdrop-blur-2xl p-7 sm:p-9 shadow-2xl shadow-black/80">
            {/* Header: Organization or Bfdesk Brand Logo */}
            <div className="text-center mb-7">
              <div className="inline-flex items-center justify-center mb-4">
                {tenantInfo?.logo ? (
                  <div className="h-16 w-16 rounded-2xl bg-[#141828] border border-white/10 p-2.5 shadow-xl flex items-center justify-center">
                    <img
                      src={tenantInfo.logo}
                      alt={displayName}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                ) : detectedSubdomain ? (
                  <div
                    className="h-14 w-14 rounded-2xl flex items-center justify-center text-white shadow-xl shadow-black/40"
                    style={{ backgroundColor: tenantBrandColor }}
                  >
                    <span className="text-2xl font-black tracking-wider">
                      {displayName.charAt(0).toUpperCase()}
                    </span>
                  </div>
                ) : (
                  <div className="bg-[#e4e2e3] px-4 py-2 rounded-2xl shadow-xl shadow-black/40 border border-white/25 flex items-center justify-center">
                    <img
                      src="/bfdesk-logo.png"
                      alt="BFDESK - CRM by BeFirst Media"
                      className="h-12 sm:h-14 w-auto object-contain select-none"
                    />
                  </div>
                )}
              </div>

              <h1 className="text-2xl font-black text-white tracking-tight">
                {detectedSubdomain ? `Sign In to ${displayName}` : "Sign In to Bfdesk"}
              </h1>
              <p className="mt-1.5 text-xs text-slate-400">
                {detectedSubdomain
                  ? "Enter your credentials to access your organization workspace"
                  : "Enter your credentials to access your dashboard"}
              </p>
            </div>

            {/* Error Notification with Cross-Tenant Guidance */}
            {errorMessage && (
              <div className="mb-5 flex flex-col gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 animate-in fade-in duration-200">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                  <span className="leading-relaxed">{errorMessage}</span>
                </div>
                {suggestedPortal && (
                  <div className="mt-1 pt-2 border-t border-rose-500/20 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-300">
                      Redirect to {suggestedPortal.name}:
                    </span>
                    <a
                      href={isMounted ? getTenantLoginUrl(suggestedPortal.subdomain) : `/org/${suggestedPortal.subdomain}/login`}
                      onClick={async (e) => {
                        if (typeof window === "undefined") return;
                        const host = window.location.hostname.toLowerCase();
                        if (shouldUseWildcardSubdomains(host) && !host.endsWith(".localhost") && host !== "localhost" && !host.endsWith(".lvh.me")) {
                          e.preventDefault();
                          const port = window.location.port ? `:${window.location.port}` : "";
                          const targetHost = `${suggestedPortal.subdomain.toLowerCase()}.${getRootDomain(host)}${port}`;
                          const ok = await isSubdomainReachable(window.location.protocol, targetHost);
                          window.location.href = ok
                            ? `${window.location.protocol}//${targetHost}/login`
                            : `/org/${suggestedPortal.subdomain.toLowerCase()}/login`;
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold text-[11px] hover:bg-amber-400 transition-colors shrink-0"
                    >
                      <span>Open {suggestedPortal.name} Portal</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}
                {errorMessage.includes("Universal SaaS Login Portal") && (
                  <div className="mt-1 pt-2 border-t border-rose-500/20 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-300">
                      Platform Owner Gateway:
                    </span>
                    <a
                      href={isMounted ? getUniversalLoginUrl() : "/login"}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold text-[11px] hover:bg-amber-400 transition-colors shrink-0"
                    >
                      <span>Open Universal Login</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}
              </div>
            )}

            {/* Login Form */}
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleSubmit(e);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Username or Work Email
                </label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-500">
                    <User className="h-4 w-4" />
                  </div>
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={
                      tenantInfo
                        ? `e.g. admin@${tenantInfo.subdomain}.ae or username`
                        : "e.g. user@example.com or username"
                    }
                    className="w-full rounded-xl border border-[#222739] bg-[#111422] pl-10 pr-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:bg-[#141829] focus:outline-none focus:ring-1 focus:ring-amber-500/30 transition-all"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-300">
                    Password
                  </label>
                </div>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-500">
                    <Lock className="h-4 w-4" />
                  </div>
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-xl border border-[#222739] bg-[#111422] pl-10 pr-10 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:bg-[#141829] focus:outline-none focus:ring-1 focus:ring-amber-500/30 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-500 hover:text-slate-300 transition-colors cursor-pointer"
                    tabIndex={-1}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Options Row */}
              <div className="flex items-center justify-between pt-0.5">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-400 select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-0 focus:ring-offset-0"
                  />
                  <span>Remember this device</span>
                </label>
              </div>

              {/* Submit Action Button */}
              <button
                type="submit"
                disabled={isLoading}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handleSubmit();
                }}
                style={{
                  backgroundColor: detectedSubdomain ? tenantBrandColor : "#f59e0b",
                  color: detectedSubdomain ? "#ffffff" : "#020617",
                }}
                className="w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold shadow-lg hover:brightness-110 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed transition-all mt-6 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <div className="h-4 w-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    <span>{statusMessage || "Signing in..."}</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              <a
                href="/"
                className="group w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-slate-200 hover:text-amber-300 bg-white/[0.04] hover:bg-amber-500/10 border border-white/10 hover:border-amber-500/40 transition-all mt-3 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4 text-amber-400 group-hover:-translate-x-0.5 transition-transform" />
                <span>Back to Home</span>
              </a>
            </form>

            {/* Portal Switcher & Co-Branding */}
            <div className="mt-6 pt-5 border-t border-white/[0.08] flex flex-col items-center gap-3.5 text-xs sm:text-[13px] text-slate-300">
              {detectedSubdomain ? (
                <div className="flex items-center gap-1.5 text-xs sm:text-[13px] text-slate-300">
                  <span>Not your organization?</span>
                  <a
                    href={isMounted ? getUniversalLoginUrl() : "/login"}
                    className="font-semibold text-amber-400 hover:text-amber-300 hover:underline transition-colors inline-flex items-center gap-1"
                  >
                    <span>Switch Portal</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              ) : (
                <p className="text-xs sm:text-[13px] text-slate-300 text-center leading-relaxed">
                  Single Sign-On automatically routes you to your registered organization.
                </p>
              )}

              {/* SaaS Platform Co-branding Pill */}
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs text-slate-300 font-medium">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                <span>Powered by <strong className="text-white font-semibold">Bfdesk</strong> SaaS Platform</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* ── Footer Bar ── */}
      <footer className="relative z-20 w-full border-t border-white/[0.06] bg-[#090c14]/80 py-3.5 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>© {new Date().getFullYear()} Bfdesk</span>
            <span className="text-slate-600">•</span>
            <span className="text-slate-400">Corporate Services &amp; CRM Cloud</span>
          </div>

          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3 w-3 text-emerald-500" /> 256-Bit SSL Encrypted
            </span>
            <span className="text-slate-600">•</span>
            <span>Single Sign-On</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function LoginPortalView({ forcedSubdomain }: LoginPortalViewProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#07090e] flex items-center justify-center">
          <div className="h-8 w-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <LoginFormContent forcedSubdomain={forcedSubdomain} />
    </Suspense>
  );
}
