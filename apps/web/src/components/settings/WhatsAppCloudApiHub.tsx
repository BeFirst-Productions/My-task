"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  fetchWhatsAppConfig,
  saveWhatsAppConfig,
  sendWhatsAppTestPing,
  checkWhatsAppHealth,
  triggerManualExpiryScan,
  type WhatsAppConfigData,
} from "@/services/whatsapp.service";
import {
  MessageSquare,
  ShieldCheck,
  Smartphone,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Send,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Check,
  Zap,
  HelpCircle,
  Phone,
  Plus,
  X,
  Sliders,
  Users,
  Download,
  FileText,
} from "lucide-react";

/**
 * Interactive Help Tooltip with "What it is", "Where to get it", and "Step-by-step instructions"
 */
interface FieldTooltipProps {
  title: string;
  whatItDoes: string;
  whereToFind?: string;
  steps?: string[];
  link?: { url: string; label: string };
}

function FieldTooltip({ title, whatItDoes, whereToFind, steps, link }: FieldTooltipProps) {
  const [isOpen, setIsOpen] = useState(false);
  const tooltipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (tooltipRef.current && !tooltipRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  return (
    <div className="relative inline-block" ref={tooltipRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        onMouseEnter={() => setIsOpen(true)}
        className="p-0.5 rounded-full text-slate-500 dark:text-slate-400 hover:text-emerald-500 dark:hover:text-emerald-400 transition-colors focus:outline-none"
        title="Click for instructions & location"
        aria-label={`Help for ${title}`}
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>

      {isOpen && (
        <div
          onMouseLeave={() => setIsOpen(false)}
          className="absolute z-50 bottom-full left-1/2 -translate-x-1/2 mb-2 w-80 sm:w-96 p-4 rounded-2xl bg-white dark:bg-[#13151f] border border-slate-200 dark:border-slate-700/80 shadow-2xl text-xs lg:text-sm text-slate-700 dark:text-slate-300 animate-in fade-in zoom-in-95 duration-150"
        >
          {/* Arrow */}
          <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-px w-2.5 h-2.5 rotate-45 bg-white dark:bg-[#13151f] border-r border-b border-slate-200 dark:border-slate-700/80" />

          {/* Header */}
          <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-slate-100 dark:border-slate-800">
            <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 text-xs lg:text-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {title}
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-slate-500 dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* What it does */}
          <div className="mb-2.5">
            <span className="text-[11px] lg:text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block mb-0.5">
              What it does
            </span>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed text-xs lg:text-[13px]">{whatItDoes}</p>
          </div>

          {/* Where to get it */}
          {whereToFind && (
            <div className="mb-2.5 p-2 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/40">
              <span className="text-[11px] lg:text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block mb-0.5">
                Where to get it
              </span>
              <p className="font-mono text-xs lg:text-[13px] text-emerald-800 dark:text-emerald-300 font-semibold">{whereToFind}</p>
            </div>
          )}

          {/* Step by step */}
          {steps && steps.length > 0 && (
            <div>
              <span className="text-[11px] lg:text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block mb-1">
                Steps to obtain
              </span>
              <ol className="list-decimal pl-4 space-y-1 text-xs lg:text-[13px] text-slate-600 dark:text-slate-300 leading-normal">
                {steps.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
            </div>
          )}

          {/* External link */}
          {link && (
            <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-right">
              <a
                href={link.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs lg:text-[13px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                <span>{link.label}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export interface WhatsAppCloudApiHubProps {
  organisationId?: string;
  orgSubdomain?: string;
  enableWhatsAppAlerts: boolean;
  onToggleWhatsAppAlerts: () => void;
  primaryPhone?: string | null;
  onUpdatePrimaryPhone?: (phone: string) => void;
  secondaryWhatsAppNumbers?: string[] | null;
  onAddSecondaryPhone?: (phone: string) => void;
  onRemoveSecondaryPhone?: (phone: string) => void;
  documentGroupingMode?: string;
  onUpdateGroupingMode?: (mode: "PER_DOCUMENT" | "CONSOLIDATED") => void;
}

export function WhatsAppCloudApiHub({
  organisationId,
  orgSubdomain,
  enableWhatsAppAlerts,
  onToggleWhatsAppAlerts,
  primaryPhone,
  onUpdatePrimaryPhone,
  secondaryWhatsAppNumbers = [],
  onAddSecondaryPhone,
  onRemoveSecondaryPhone,
  documentGroupingMode = "PER_DOCUMENT",
  onUpdateGroupingMode,
}: WhatsAppCloudApiHubProps) {
  const [config, setConfig] = useState<WhatsAppConfigData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);
  const [isPinging, setIsPinging] = useState(false);
  const [isScanning, setIsScanning] = useState(false);

  // Form states
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [wabaId, setWabaId] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [displayPhoneNumber, setDisplayPhoneNumber] = useState("");
  const [showTokenInput, setShowTokenInput] = useState(false);

  // Secondary phone draft input
  const [newSecondaryPhone, setNewSecondaryPhone] = useState("");

  // Test Ping state
  const [testRecipient, setTestRecipient] = useState(primaryPhone || "");
  const [testTemplate, setTestTemplate] = useState<string>("hello_world");
  const [pingResult, setPingResult] = useState<{ success: boolean; message: string } | null>(null);

  // Scan state
  const [scanResult, setScanResult] = useState<{ success: boolean; message: string } | null>(null);

  // Accordion guide
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const targetOrg = organisationId || orgSubdomain;

  useEffect(() => {
    loadConfig();
  }, [targetOrg]);

  useEffect(() => {
    if (primaryPhone && !testRecipient) {
      setTestRecipient(primaryPhone);
    }
  }, [primaryPhone]);

  const loadConfig = async () => {
    try {
      setIsLoading(true);
      const data = await fetchWhatsAppConfig(targetOrg);
      if (data.config) {
        setConfig(data.config);
        setPhoneNumberId(data.config.phoneNumberId || "");
        setWabaId(data.config.wabaId || "");
        setDisplayPhoneNumber(data.config.displayPhoneNumber || "");
        setShowTokenInput(!data.config.tokenLast4);
      } else {
        setShowTokenInput(true);
      }
    } catch {
      setShowTokenInput(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneNumberId.trim() || !wabaId.trim()) {
      setStatusMessage({ type: "error", text: "Phone Number ID and WABA ID are required." });
      return;
    }

    try {
      setIsSaving(true);
      setStatusMessage(null);
      const res = await saveWhatsAppConfig(
        {
          phoneNumberId: phoneNumberId.trim(),
          wabaId: wabaId.trim(),
          accessToken: accessToken.trim() || undefined,
          displayPhoneNumber: displayPhoneNumber.trim() || undefined,
        },
        targetOrg
      );

      setConfig(res.account);
      setAccessToken("");
      setShowTokenInput(false);
      setStatusMessage({ type: "success", text: "WhatsApp Cloud API credentials securely saved & encrypted at rest." });

      handleRunHealthCheck();
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err.message || "Failed to save configuration." });
    } finally {
      setIsSaving(false);
    }
  };

  const handleRunHealthCheck = async () => {
    try {
      setIsCheckingHealth(true);
      const health = await checkWhatsAppHealth(targetOrg);
      if (health.success) {
        loadConfig();
        setStatusMessage({
          type: "success",
          text: `Connection Verified! Quality: ${health.qualityRating || "GREEN"}. Mobile coexistence is active.`,
        });
      } else {
        setStatusMessage({ type: "error", text: health.error || "Meta connection check failed." });
      }
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err.message || "Failed to check health." });
    } finally {
      setIsCheckingHealth(false);
    }
  };

  const handleSendTestPing = async () => {
    if (!testRecipient.trim()) {
      setPingResult({ success: false, message: "Please enter a recipient WhatsApp number." });
      return;
    }

    try {
      setIsPinging(true);
      setPingResult(null);
      const res = await sendWhatsAppTestPing(testRecipient.trim(), testTemplate, targetOrg);
      if (res.success) {
        setPingResult({
          success: true,
          message: `Test template '${res.templateUsed || testTemplate}' delivered successfully! (Meta ID: ${res.wamid?.slice(0, 16)}...)`,
        });
      } else {
        setPingResult({ success: false, message: res.error || "Failed to send test message." });
      }
    } catch (err: any) {
      setPingResult({ success: false, message: err.message || "Network error sending test ping." });
    } finally {
      setIsPinging(false);
    }
  };

  const handleTriggerScan = async () => {
    try {
      setIsScanning(true);
      setScanResult(null);
      const res = await triggerManualExpiryScan(targetOrg);
      setScanResult({
        success: true,
        message: `Scan finished: Evaluated ${res.data.scannedDocuments} documents, generated ${res.data.alertsGenerated} alerts.`,
      });
    } catch (err: any) {
      setScanResult({ success: false, message: err.message || "Failed to execute scan." });
    } finally {
      setIsScanning(false);
    }
  };

  const handleAddSecondary = () => {
    if (!newSecondaryPhone.trim()) return;
    onAddSecondaryPhone?.(newSecondaryPhone.trim());
    setNewSecondaryPhone("");
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-[#1e2330] bg-white dark:bg-[#10121a] p-5 sm:p-6 shadow-sm space-y-6">
      {/* 1. Header Banner & Master Toggle */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#141620] p-4 sm:p-5 relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0 mt-0.5">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base lg:text-lg font-bold text-slate-900 dark:text-white">
                  WhatsApp Business Cloud API
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[11px] lg:text-xs lg:text-xs font-bold bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Meta Cloud API
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] lg:text-xs lg:text-xs font-bold bg-blue-500/10 dark:bg-blue-500/20 text-blue-600 dark:text-blue-300 border border-blue-500/30 flex items-center gap-1">
                  <Smartphone className="w-3 h-3 text-blue-500 dark:text-blue-400" />
                  Mobile Coexistence Active
                </span>
              </div>
              <p className="text-xs lg:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
                Connect your official Meta WhatsApp Business account. With <strong>Mobile Coexistence</strong>, your staff
                uses the same phone number in the WhatsApp Business mobile app while Bfdesk CRM dispatches automated
                document expiry notifications.
              </p>
            </div>
          </div>

          {/* Master Toggle & Verify Button */}
          <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
            <button
              type="button"
              onClick={handleRunHealthCheck}
              disabled={isCheckingHealth || !config}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#181b28] hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs lg:text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 shadow-2xs transition-all disabled:opacity-40"
              title="Ping Meta Graph API to verify connection & token"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isCheckingHealth ? "animate-spin text-emerald-500" : ""}`} />
              <span>Verify Health</span>
            </button>

            <button
              type="button"
              onClick={onToggleWhatsAppAlerts}
              className={`h-6 w-11 rounded-full p-1 transition-colors ${
                enableWhatsAppAlerts ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-700"
              }`}
              title={enableWhatsAppAlerts ? "Disable WhatsApp Alerts" : "Enable WhatsApp Alerts"}
            >
              <div
                className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                  enableWhatsAppAlerts ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        </div>

        {/* Status Indicators Pill Row */}
        {config && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4 pt-3.5 border-t border-slate-200/80 dark:border-slate-800/80">
            <div className="px-3 py-2 rounded-lg bg-white dark:bg-[#10121a] border border-slate-200/80 dark:border-slate-800">
              <span className="text-[11px] lg:text-xs text-slate-500 dark:text-slate-400 font-semibold block uppercase tracking-wider">Health</span>
              <div className="flex items-center gap-1 mt-0.5 text-xs lg:text-sm font-bold">
                {config.healthStatus === "HEALTHY" ? (
                  <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Healthy
                  </span>
                ) : (
                  <span className="text-amber-600 dark:text-amber-400 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> {config.healthStatus}
                  </span>
                )}
              </div>
            </div>

            <div className="px-3 py-2 rounded-lg bg-white dark:bg-[#10121a] border border-slate-200/80 dark:border-slate-800">
              <span className="text-[11px] lg:text-xs text-slate-500 dark:text-slate-400 font-semibold block uppercase tracking-wider">Quality</span>
              <div className="text-xs lg:text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                {config.qualityRating || "GREEN"}
              </div>
            </div>

            <div className="px-3 py-2 rounded-lg bg-white dark:bg-[#10121a] border border-slate-200/80 dark:border-slate-800">
              <span className="text-[11px] lg:text-xs text-slate-500 dark:text-slate-400 font-semibold block uppercase tracking-wider">Sender SIM</span>
              <div className="text-xs lg:text-sm font-bold text-slate-700 dark:text-slate-200 mt-0.5 font-mono truncate">
                {config.displayPhoneNumber || "Not set"}
              </div>
            </div>

            <div className="px-3 py-2 rounded-lg bg-white dark:bg-[#10121a] border border-slate-200/80 dark:border-slate-800">
              <span className="text-[11px] lg:text-xs text-slate-500 dark:text-slate-400 font-semibold block uppercase tracking-wider">Token</span>
              <div className="text-xs lg:text-sm font-bold text-slate-700 dark:text-slate-200 mt-0.5 font-mono flex items-center gap-1">
                <KeyRound className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                ••••{config.tokenLast4}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Alert Banner for Status Messages */}
      {statusMessage && (
        <div
          className={`p-3.5 rounded-xl border text-xs lg:text-sm flex items-center gap-2.5 transition-all ${
            statusMessage.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300"
              : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-500/40 text-rose-800 dark:text-rose-300"
          }`}
        >
          {statusMessage.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* 2. Main Setup Grid (2 Columns: Left = Sender Credentials, Right = Escalation Contacts & Live Actions) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (7 cols): Meta Cloud API Credentials Form */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-[#141620] p-5 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs lg:text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  Meta API Credentials (Sender WABA)
                </h4>
                <p className="text-xs lg:text-[13px] text-slate-500 dark:text-slate-400">Encrypted AES-256-GCM at rest; never exposed in responses.</p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveConfig} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="text-xs lg:text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between mb-1">
                  <span className="flex items-center gap-1">
                    Phone Number ID <span className="text-rose-500">*</span>
                  </span>
                  <FieldTooltip
                    title="Phone Number ID"
                    whatItDoes="Identifies your official WhatsApp phone number on Meta's Cloud API to dispatch outbound expiry messages."
                    whereToFind="Meta for Developers > My Apps > WhatsApp > API Setup"
                    steps={[
                      "Log into developers.facebook.com and open your Business App",
                      "In the left menu, click WhatsApp > API Setup",
                      "Under 'Step 1: Select phone numbers', copy the 15-digit Phone number ID",
                    ]}
                    link={{ url: "https://developers.facebook.com/apps", label: "Open Meta Developer Apps" }}
                  />
                </label>
                <input
                  type="text"
                  value={phoneNumberId}
                  onChange={(e) => setPhoneNumberId(e.target.value)}
                  placeholder="e.g. 109827364512345"
                  className="w-full px-3 py-2 lg:py-2.5 text-xs lg:text-sm font-mono font-medium rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10121a] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>

              <div>
                <label className="text-xs lg:text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between mb-1">
                  <span className="flex items-center gap-1">
                    WhatsApp Business Account ID <span className="text-rose-500">*</span>
                  </span>
                  <FieldTooltip
                    title="WABA ID (WhatsApp Business Account ID)"
                    whatItDoes="The parent business account ID on Meta that owns your phone numbers and approved message templates."
                    whereToFind="Meta Business Settings > Accounts > WhatsApp Accounts"
                    steps={[
                      "Log into business.facebook.com/settings",
                      "In the left navigation under Accounts, click WhatsApp Accounts",
                      "Select your WhatsApp account name and copy the ID displayed directly under its title",
                    ]}
                    link={{ url: "https://business.facebook.com/settings", label: "Open Meta Business Settings" }}
                  />
                </label>
                <input
                  type="text"
                  value={wabaId}
                  onChange={(e) => setWabaId(e.target.value)}
                  placeholder="e.g. 198273645012345"
                  className="w-full px-3 py-2 lg:py-2.5 text-xs lg:text-sm font-mono font-medium rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10121a] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>
            </div>

            <div>
              <label className="text-xs lg:text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between mb-1">
                <span>Sender Display Phone Number</span>
                <FieldTooltip
                  title="Sender Display Phone Number"
                  whatItDoes="The official WhatsApp Business phone number verified with Meta and active on your staff's physical smartphone."
                  whereToFind="From your company's phone SIM/eSIM active in the WhatsApp Business mobile app"
                  steps={[
                    "Ensure the WhatsApp Business mobile app (v2.24.17+) is active on your smartphone",
                    "Enter the phone number in full international format (e.g. +971 50 123 4567)",
                  ]}
                />
              </label>
              <input
                type="text"
                value={displayPhoneNumber}
                onChange={(e) => setDisplayPhoneNumber(e.target.value)}
                placeholder="+971 50 123 4567"
                className="w-full px-3 py-2 lg:py-2.5 text-xs lg:text-sm font-mono font-medium rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10121a] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs lg:text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                  <span>Permanent System User Access Token</span>
                  {!config?.tokenLast4 && <span className="text-rose-500">*</span>}
                </label>
                <div className="flex items-center gap-2">
                  <FieldTooltip
                    title="Permanent System User Access Token"
                    whatItDoes="Authorizes Bfdesk CRM to authenticate against Meta Cloud API to send automated expiry notices without expiring every 60 days."
                    whereToFind="Meta Business Settings > Users > System Users"
                    steps={[
                      "Go to business.facebook.com/settings > Users > System Users",
                      "Click 'Add' to create a System User (Role: Admin)",
                      "Click 'Generate New Token' and select your WhatsApp App",
                      "Select permissions: whatsapp_business_messaging and whatsapp_business_management",
                      "Set Token Expiration to 'Never' and click 'Generate Token'",
                    ]}
                    link={{ url: "https://business.facebook.com/settings/system-users", label: "Open System Users in Meta" }}
                  />
                  {config?.tokenLast4 && !showTokenInput && (
                    <button
                      type="button"
                      onClick={() => setShowTokenInput(true)}
                      className="text-xs lg:text-[13px] text-emerald-600 dark:text-emerald-400 hover:underline font-semibold"
                    >
                      Change Token
                    </button>
                  )}
                </div>
              </div>

              {showTokenInput ? (
                <div className="space-y-1">
                  <input
                    type="password"
                    value={accessToken}
                    onChange={(e) => setAccessToken(e.target.value)}
                    placeholder="EAAGm0PX4ZBZAZC..."
                    className="w-full px-3 py-2 lg:py-2.5 text-xs lg:text-sm font-mono font-medium rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10121a] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    required={!config?.tokenLast4}
                  />
                  <span className="text-[11px] lg:text-xs text-slate-500 dark:text-slate-400 block">
                    Requires permissions: <code className="text-emerald-600 dark:text-emerald-400">whatsapp_business_messaging</code>,{" "}
                    <code className="text-emerald-600 dark:text-emerald-400">whatsapp_business_management</code>
                  </span>
                </div>
              ) : (
                <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#161822] border border-slate-200 dark:border-slate-800 text-xs lg:text-sm text-slate-600 dark:text-slate-300 font-mono">
                  <span>••••••••••••••••••••••••••••••••{config?.tokenLast4}</span>
                  <span className="text-[11px] lg:text-xs text-emerald-600 dark:text-emerald-400 font-sans font-medium flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" /> Encrypted AES-256
                  </span>
                </div>
              )}
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isSaving}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs lg:text-sm font-bold text-white shadow-sm flex items-center gap-1.5 transition-all disabled:opacity-50"
              >
                {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                Save &amp; Verify Credentials
              </button>
            </div>
          </form>
        </div>

        {/* Right Column (5 cols): Internal Escalation Numbers & Live Test Actions */}
        <div className="lg:col-span-5 space-y-4">
          {/* Internal Escalation Contacts (Unifies the old card) */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-[#141620] p-5 space-y-3.5">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-800">
              <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs lg:text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  Internal Escalation Recipients
                </h4>
                <p className="text-xs lg:text-[13px] text-slate-500 dark:text-slate-400">Admin phones that receive urgent expiry alerts.</p>
              </div>
            </div>

            {/* Primary Super Admin WhatsApp */}
            <div className="space-y-1">
              <label className="text-xs lg:text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                <span>Primary Admin Recipient</span>
                <FieldTooltip
                  title="Primary Admin Recipient"
                  whatItDoes="The Super Admin or compliance officer who receives instant escalation alerts when a client's document reaches critical expiry stages (1-day & on expiry day)."
                  whereToFind="The personal or corporate WhatsApp number of the Super Admin"
                  steps={[
                    "Enter the mobile number with country code (e.g. +971 50 123 4567)",
                    "This number is also the default destination for live test pings",
                  ]}
                />
              </label>
              <input
                type="text"
                value={primaryPhone || ""}
                onChange={(e) => onUpdatePrimaryPhone?.(e.target.value)}
                placeholder="+971501234567"
                className="w-full px-3 py-2 lg:py-2.5 text-xs lg:text-sm font-mono font-medium rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10121a] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {/* Secondary Staff Numbers */}
            <div className="space-y-1.5">
              <label className="text-xs lg:text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                <span>Secondary Staff Numbers</span>
                <FieldTooltip
                  title="Secondary Staff Numbers"
                  whatItDoes="Additional staff numbers (PRO, Operations Team, or Account Managers) that receive backup escalation alerts when a document is overdue."
                  whereToFind="Internal staff members' WhatsApp mobile numbers"
                  steps={[
                    "Type the staff number with country code (e.g. +971509876543)",
                    "Click '+' to add it to the team escalation list",
                    "Click 'x' to remove any number anytime",
                  ]}
                />
              </label>

              <div className="flex flex-wrap gap-1.5 items-center">
                {(secondaryWhatsAppNumbers || []).map((phone) => (
                  <span
                    key={phone}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs lg:text-sm font-mono font-bold bg-white dark:bg-[#161822] text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800"
                  >
                    <span>{phone}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveSecondaryPhone?.(phone)}
                      className="text-slate-500 dark:text-slate-400 hover:text-rose-500 transition-colors p-0.5"
                      title="Remove"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}

                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    value={newSecondaryPhone}
                    onChange={(e) => setNewSecondaryPhone(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddSecondary();
                      }
                    }}
                    placeholder="+971509876543"
                    className="px-2.5 py-1 text-xs lg:text-sm font-mono rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-transparent text-slate-800 dark:text-slate-200 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddSecondary}
                    className="p-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors"
                    title="Add number"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Live Test Ping & Expiry Scan Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3.5">
            {/* Test Ping */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-[#141620] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs lg:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Send className="w-3.5 h-3.5 text-emerald-500" />
                  Live Test Ping
                </span>
                <FieldTooltip
                  title="Live Test Ping"
                  whatItDoes="Sends an instant verification message from your connected Cloud API number directly to your phone to confirm real delivery."
                  whereToFind="Type any phone number you have physical access to right now"
                  steps={[
                    "For Meta Sandbox: ensure this number is added to 'To' recipient list in Meta Developer Portal",
                    "Select template ('hello_world' for zero-setup instant sandbox verification)",
                    "Click 'Ping' and verify the message arrives on your phone within 3 seconds",
                  ]}
                />
              </div>

              {/* Template Choice for Meta Sandbox vs Custom */}
              <div className="space-y-1">
                <label className="text-xs lg:text-[13px] font-semibold text-slate-500 dark:text-slate-400 block">
                  Message Template
                </label>
                <select
                  value={testTemplate}
                  onChange={(e) => setTestTemplate(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs lg:text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10121a] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="hello_world">hello_world (Meta Sandbox Default)</option>
                  <option value="jaspers_market_plain_text_v1">jaspers_market_plain_text_v1 (Meta Sandbox Plain Text)</option>
                  <option value="document_expiry_alert_v1">document_expiry_alert_v1 (Full Compliance Reminder)</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={testRecipient}
                  onChange={(e) => setTestRecipient(e.target.value)}
                  placeholder="+971501234567 or +919847634709"
                  className="flex-1 px-3 py-1.5 text-xs lg:text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10121a] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleSendTestPing}
                  disabled={isPinging || !config}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white text-xs lg:text-sm font-semibold flex items-center gap-1.5 shrink-0 transition-colors disabled:opacity-40"
                >
                  {isPinging ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                  <span>Ping</span>
                </button>
              </div>

              {testRecipient.trim() && !testRecipient.trim().startsWith("+") && (
                <p className="text-[11px] lg:text-xs text-amber-600 dark:text-amber-400 leading-tight font-medium">
                  ⚠️ Include your country code (e.g. <span className="font-mono">+919847634709</span> or <span className="font-mono">+971501234567</span>). Meta rejects numbers missing country codes.
                </p>
              )}

              <p className="text-[11px] lg:text-xs text-slate-500 dark:text-slate-400 leading-tight">
                💡 <span className="font-semibold text-emerald-600 dark:text-emerald-400">Sandbox Note:</span> When using a Meta Developer test number, Meta only delivers to up to 5 verified recipient numbers registered in your Meta Developer Portal.
              </p>

              {pingResult && (
                <div
                  className={`p-2 rounded-lg text-xs lg:text-[13px] flex items-start gap-1.5 ${
                    pingResult.success
                      ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30"
                      : "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30"
                  }`}
                >
                  {pingResult.success ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                  )}
                  <span>{pingResult.message}</span>
                </div>
              )}
            </div>

            {/* Manual Expiry Scan */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-[#141620] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs lg:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  Document Expiry Scanner
                </span>
                <FieldTooltip
                  title="Document Expiry Scanner"
                  whatItDoes="Evaluates all active documents in this organization against your 7, 3, and 1-day alert schedules right now."
                  whereToFind="Click 'Run Scan Now' to evaluate immediate triggers"
                  steps={[
                    "Compares current dates against all client document expiry dates",
                    "Simultaneously creates in-app system notifications and queues WhatsApp outbox alerts",
                  ]}
                />
              </div>

              <button
                type="button"
                onClick={handleTriggerScan}
                disabled={isScanning}
                className="w-full py-1.5 px-3 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-xs lg:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40"
              >
                {isScanning ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Zap className="w-3 h-3" />}
                <span>Run Expiry Scan Now</span>
              </button>

              {scanResult && (
                <div
                  className={`p-2 rounded-lg text-xs lg:text-[13px] flex items-start gap-1.5 ${
                    scanResult.success
                      ? "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30"
                      : "bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30"
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                  <span>{scanResult.message}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Delivery Strategy & Multi-Document Grouping Card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-[#141620] p-5 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs lg:text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Client Multi-Document Delivery Strategy
              </h4>
              <p className="text-xs lg:text-[13px] text-slate-500 dark:text-slate-400">
                Choose how clients with multiple expiring documents receive their automated WhatsApp notices.
              </p>
            </div>
          </div>

          <FieldTooltip
            title="Document Grouping Strategy"
            whatItDoes="Controls how alerts are structured when a client has 2 or more documents expiring around the same date."
            steps={[
              "Individual Notices (Default): Dispatches a distinct message for each document (e.g. Trade License vs. Residence Visa). Highly recommended to prevent confusion.",
              "Consolidated Single Notice: Combines all documents expiring on the same day for a client into one combined message.",
            ]}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
          <label
            onClick={() => onUpdateGroupingMode?.("PER_DOCUMENT")}
            className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
              documentGroupingMode === "PER_DOCUMENT"
                ? "bg-emerald-500/5 dark:bg-emerald-950/20 border-emerald-500 shadow-2xs"
                : "bg-white dark:bg-[#10121a] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs lg:text-sm font-bold text-slate-900 dark:text-white">Individual Notices (Recommended)</span>
              <input
                type="radio"
                name="groupingMode"
                checked={documentGroupingMode === "PER_DOCUMENT"}
                onChange={() => {}}
                className="text-emerald-600 focus:ring-emerald-500"
              />
            </div>
            <p className="text-xs lg:text-[13px] text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
              Sends a distinct, separate alert for each document (e.g. Trade License vs. Residence Visa). Prevents any
              confusion about specific reference numbers and requirements.
            </p>
          </label>

          <label
            onClick={() => onUpdateGroupingMode?.("CONSOLIDATED")}
            className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
              documentGroupingMode === "CONSOLIDATED"
                ? "bg-emerald-500/5 dark:bg-emerald-950/20 border-emerald-500 shadow-2xs"
                : "bg-white dark:bg-[#10121a] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs lg:text-sm font-bold text-slate-900 dark:text-white">Consolidated Single Notice</span>
              <input
                type="radio"
                name="groupingMode"
                checked={documentGroupingMode === "CONSOLIDATED"}
                onChange={() => {}}
                className="text-emerald-600 focus:ring-emerald-500"
              />
            </div>
            <p className="text-xs lg:text-[13px] text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
              Groups multiple documents expiring on the same day for a single client into a single combined message.
            </p>
          </label>
        </div>
      </div>

      {/* 4. Outside-the-Code Verification Guide Accordion */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50/30 dark:bg-[#12141c]">
        <button
          type="button"
          onClick={() => setIsGuideOpen(!isGuideOpen)}
          className="w-full p-4 text-left flex items-center justify-between hover:bg-slate-100/60 dark:hover:bg-slate-800/40 transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-xs lg:text-sm font-bold text-slate-900 dark:text-white">
              Prerequisites &amp; Outside-the-Code Verification Guide
            </span>
            <span className="text-[11px] lg:text-xs text-slate-500 dark:text-slate-400 font-medium">Meta Cloud API Setup Checklist</span>
          </div>
          {isGuideOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-500 dark:text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500 dark:text-slate-400" />
          )}
        </button>

        {isGuideOpen && (
          <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 text-xs lg:text-sm text-slate-600 dark:text-slate-300 space-y-3 bg-white dark:bg-[#10121a]">
            <p className="font-semibold text-slate-900 dark:text-white text-xs lg:text-sm">
              Complete these steps on Meta before inputting credentials:
            </p>
            <ol className="list-decimal pl-5 space-y-2 leading-relaxed text-xs lg:text-[13px]">
              <li>
                <strong className="text-slate-900 dark:text-white">Install WhatsApp Business App on Phone:</strong> Ensure
                the official business number is registered inside the WhatsApp Business mobile app (v2.24.17+) on your
                smartphone so Coexistence functions.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-white">Meta Business Legal Verification:</strong> Go to{" "}
                <a
                  href="https://business.facebook.com/settings/info"
                  target="_blank"
                  rel="noreferrer"
                  className="text-emerald-600 dark:text-emerald-400 underline inline-flex items-center gap-1 font-semibold"
                >
                  Meta Business Info <ExternalLink className="w-3 h-3" />
                </a>{" "}
                and upload your trade license or corporate documents for business verification.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-white">Create Admin System User:</strong> In Meta Business
                Settings &gt; System Users, create an admin system user, click &quot;Generate New Token&quot;, select permissions{" "}
                <code className="text-emerald-600 dark:text-emerald-400 font-mono">whatsapp_business_messaging</code> and{" "}
                <code className="text-emerald-600 dark:text-emerald-400 font-mono">whatsapp_business_management</code>, and set expiration to &quot;Never&quot;.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-white">Pre-approved Message Template:</strong> In Meta WhatsApp
                Manager, submit template <code className="text-emerald-600 dark:text-emerald-400 font-mono">document_expiry_alert_v1</code> under category{" "}
                <strong className="text-slate-900 dark:text-white">UTILITY</strong> (rapid approval).
              </li>
            </ol>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs lg:text-[13px] text-slate-500">Need to share this checklist with your client or technical team?</span>
              <a
                href="/WhatsApp_Integration_Client_Readiness_Guide.md"
                download="WhatsApp_Integration_Client_Readiness_Guide.md"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs lg:text-sm font-semibold shadow-xs transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Client Readiness Checklist (.md)</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
