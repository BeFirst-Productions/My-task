"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Settings,
  Palette,
  Bell,
  Users,
  Sliders,
  Database,
  Shield,
  Share2,
  FileText,
  CheckCircle2,
  Save,
  Upload,
  Volume2,
  Play,
  VolumeX,
  Sparkles,
  Plus,
  X,
  Globe,
  Building2,
  Receipt,
  Calendar,
  CheckSquare,
  RefreshCw,
  AlertCircle,
  Eye,
  Check,
  Phone,
  Mail,
  ChevronDown,
  Clock,
  AlertTriangle,
  Timer,
  ArrowRight,
  Lock,
  Unlock,
  ExternalLink,
  HelpCircle,
  Info,
  Moon,
  Landmark,
} from "lucide-react";
import { Tooltip } from "@/components/ui/Tooltip";
import { InvoiceTermsEditor } from "./InvoiceTermsEditor";
import {
  SettingData,
  UpdateSettingPayload,
  fetchPlatformSetting,
  updatePlatformSetting,
  fetchOrganisationSetting,
  updateOrganisationSetting,
  playNotificationSoundPreview,
} from "@/services/setting.service";
import {
  fetchDomainEditStatus,
  DomainEditStatus,
} from "@/services/token.service";
import { RaiseTokenModal } from "@/components/tokens/RaiseTokenModal";
import { TokenDetailModal } from "@/components/tokens/TokenDetailModal";
import { WhatsAppCloudApiHub } from "./WhatsAppCloudApiHub";
import { useTheme, ThemeMode } from "@/context/ThemeContext";

interface SettingsModuleProps {
  scope: "PLATFORM" | "ORGANISATION";
  orgSubdomain?: string;
  orgId?: string;
  initialOrgName?: string;
  onBackToDashboard?: () => void;
}

const THEME_PALETTES = [
  {
    name: "Classic Gold",
    primaryColor: "#F59E0B",
    secondaryColor: "#6D2DCD",
    themeMode: "dark" as ThemeMode,
    primaryFont: "Inter",
    headingFont: "DM Sans",
    badge: "Default",
    previewClass: "from-amber-400 to-amber-600",
  },
  {
    name: "Executive Burgundy",
    primaryColor: "#800020",
    secondaryColor: "#D97706",
    themeMode: "dark" as ThemeMode,
    primaryFont: "Inter",
    headingFont: "Outfit",
    badge: "IBH Signature",
    previewClass: "from-[#800020] to-[#500014]",
  },
  {
    name: "Corporate Sapphire",
    primaryColor: "#2563EB",
    secondaryColor: "#06B6D4",
    themeMode: "light" as ThemeMode,
    primaryFont: "Plus Jakarta Sans",
    headingFont: "Plus Jakarta Sans",
    badge: "Clean Light",
    previewClass: "from-blue-600 to-indigo-600",
  },
  {
    name: "Emerald Growth",
    primaryColor: "#059669",
    secondaryColor: "#10B981",
    themeMode: "light" as ThemeMode,
    primaryFont: "Poppins",
    headingFont: "Poppins",
    badge: "Fintech",
    previewClass: "from-emerald-600 to-teal-500",
  },
  {
    name: "Crimson Luxury",
    primaryColor: "#E11D48",
    secondaryColor: "#4F46E5",
    themeMode: "dark" as ThemeMode,
    primaryFont: "Inter",
    headingFont: "Outfit",
    badge: "Bold Dark",
    previewClass: "from-rose-600 to-pink-700",
  },
  {
    name: "Obsidian Tech",
    primaryColor: "#06B6D4",
    secondaryColor: "#3B82F6",
    themeMode: "dark" as ThemeMode,
    primaryFont: "Inter",
    headingFont: "DM Sans",
    badge: "Cyberpunk",
    previewClass: "from-cyan-500 to-blue-600",
  },
];

const PRIMARY_COLOR_PRESETS = [
  { name: "Blue", hex: "#3B82F6" },
  { name: "Violet", hex: "#8B5CF6" },
  { name: "Amber", hex: "#F59E0B" },
  { name: "Red", hex: "#EF4444" },
  { name: "Emerald", hex: "#10B981" },
  { name: "Cyan", hex: "#06B6D4" },
  { name: "Pink", hex: "#EC4899" },
];

const SECONDARY_COLOR_PRESETS = [
  { name: "Deep Navy", hex: "#1E3A8A" },
  { name: "Royal Purple", hex: "#6D2DCD" },
  { name: "Magenta", hex: "#D946EF" },
  { name: "Crimson", hex: "#DC2626" },
  { name: "Green", hex: "#059669" },
  { name: "Teal", hex: "#0D9488" },
  { name: "Slate", hex: "#475569" },
];

const FONT_OPTIONS = [
  { label: "Inter (Default)", value: "Inter", sample: "The quick brown fox jumps over the lazy dog." },
  { label: "Poppins", value: "Poppins", sample: "The quick brown fox jumps over the lazy dog." },
  { label: "DM Sans", value: "DM Sans", sample: "The quick brown fox jumps over the lazy dog." },
  { label: "Roboto", value: "Roboto", sample: "The quick brown fox jumps over the lazy dog." },
  { label: "Outfit", value: "Outfit", sample: "The quick brown fox jumps over the lazy dog." },
  { label: "Plus Jakarta Sans", value: "Plus Jakarta Sans", sample: "The quick brown fox jumps over the lazy dog." },
];

const SOUND_PRESETS = [
  { id: "subtle-bell", label: "Subtle Bell (Crisp Chime)" },
  { id: "modern-ping", label: "Modern Ping (Warm Digital)" },
  { id: "soft-ripple", label: "Soft Ripple (Mellow Drop)" },
  { id: "crystal-pop", label: "Crystal Pop (High Pitch)" },
  { id: "success-chime", label: "Success Chime (Ascending Triad)" },
  { id: "gentle-alert", label: "Gentle Alert (Double Marimba)" },
  { id: "mute", label: "Mute / Silent" },
];

export function SettingsModule({
  scope,
  orgSubdomain = "ibh",
  orgId,
  initialOrgName,
  onBackToDashboard,
}: SettingsModuleProps) {
  const [activeCategory, setActiveCategory] = useState<"general" | "customization" | "notifications" | "security">("general");
  const { updateAppearance, applyTenantTheme, resetToDefaults: resetThemeContext } = useTheme();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form State
  const [settings, setSettings] = useState<SettingData | null>(null);
  const [newDocType, setNewDocType] = useState("");
  const [newSecondaryPhone, setNewSecondaryPhone] = useState("");
  const [showLogoModal, setShowLogoModal] = useState(false);
  const [logoInputUrl, setLogoInputUrl] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Domain Edit Authorization & Token Request State
  const [domainStatus, setDomainStatus] = useState<DomainEditStatus | null>(null);
  const [showDomainTokenModal, setShowDomainTokenModal] = useState(false);
  const [activeTokenModalId, setActiveTokenModalId] = useState<string | null>(null);

  const refreshDomainStatus = async () => {
    if (scope === "ORGANISATION" && orgSubdomain) {
      try {
        const dStatus = await fetchDomainEditStatus(orgSubdomain);
        setDomainStatus(dStatus);
      } catch (err) {
        console.warn("Could not check domain status:", err);
      }
    }
  };

  // Load Settings
  useEffect(() => {
    async function loadData() {
      setLoading(true);
      setErrorMsg(null);
      try {
        let data: SettingData;
        if (scope === "PLATFORM") {
          data = await fetchPlatformSetting();
        } else {
          data = await fetchOrganisationSetting(orgSubdomain);
          refreshDomainStatus();
        }
        setSettings(data);
        if (data.logo) {
          setLogoInputUrl(data.logo);
        }
        // Initialize theme engine with loaded settings
        applyTenantTheme(data, scope === "ORGANISATION" ? orgSubdomain : undefined);
      } catch (err: any) {
        console.error("Failed to load settings:", err);
        setErrorMsg(err.message || "Failed to load settings from server");
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [scope, orgSubdomain, applyTenantTheme]);

  // Update setting field helper with immediate reactive theme application
  const updateField = <K extends keyof SettingData>(key: K, value: SettingData[K]) => {
    setSettings((prev) => {
      const updated = prev ? { ...prev, [key]: value } : null;
      if (
        updated &&
        ["themeMode", "primaryColor", "secondaryColor", "primaryFont", "secondaryFont", "headingFont", "customCss"].includes(
          key as string
        )
      ) {
        updateAppearance(
          {
            themeMode: updated.themeMode as ThemeMode,
            primaryColor: updated.primaryColor,
            secondaryColor: updated.secondaryColor,
            primaryFont: updated.primaryFont,
            secondaryFont: updated.secondaryFont,
            headingFont: updated.headingFont,
            customCss: updated.customCss,
          },
          scope === "ORGANISATION" ? orgSubdomain : undefined
        );
      }
      return updated;
    });
    setSaveSuccess(false);
  };

  // One-click palette applicator
  const handleApplyPalette = (palette: (typeof THEME_PALETTES)[0]) => {
    if (!settings) return;
    setSettings((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        primaryColor: palette.primaryColor,
        secondaryColor: palette.secondaryColor,
        themeMode: palette.themeMode,
        primaryFont: palette.primaryFont,
        headingFont: palette.headingFont,
      };
    });
    updateAppearance(
      {
        themeMode: palette.themeMode,
        primaryColor: palette.primaryColor,
        secondaryColor: palette.secondaryColor,
        primaryFont: palette.primaryFont,
        headingFont: palette.headingFont,
      },
      scope === "ORGANISATION" ? orgSubdomain : undefined
    );
    setSaveSuccess(false);
  };

  // Ticking time for live dashboard preview
  const [previewTime, setPreviewTime] = useState<Date>(new Date());
  useEffect(() => {
    const timer = setInterval(() => setPreviewTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Formatted preview of Live Clock & Date according to currently selected timezone/format
  const liveClockPreview = useMemo(() => {
    if (!settings) return { dateStr: "", timeStr: "", tzStr: "", fullTz: "" };
    try {
      const tz = settings.timezone || "Asia/Dubai";
      const is24h = settings.timeFormat === "24h";

      const dateParts = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        year: "numeric",
        month: "short",
        day: "2-digit",
      } as any).formatToParts(previewTime);

      const partsMap: Record<string, string> = {};
      dateParts.forEach((p) => {
        partsMap[p.type] = p.value;
      });

      const rawMonth = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        month: "2-digit",
      }).format(previewTime);

      let dateStr = "";
      const year = partsMap["year"] || "";
      const monthShort = partsMap["month"] || "";
      const monthNum = rawMonth;
      const day = partsMap["day"] || "";

      switch (settings.dateFormat) {
        case "DD/MM/YYYY":
          dateStr = `${day}/${monthNum}/${year}`;
          break;
        case "MM/DD/YYYY":
          dateStr = `${monthNum}/${day}/${year}`;
          break;
        case "YYYY-MM-DD":
          dateStr = `${year}-${monthNum}-${day}`;
          break;
        case "DD MMM YYYY":
          dateStr = `${day} ${monthShort} ${year}`;
          break;
        case "MMM DD, YYYY":
        default:
          dateStr = `${monthShort} ${day}, ${year}`;
          break;
      }

      const timeStr = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: !is24h,
      }).format(previewTime);

      const tzParts = tz.split("/");
      const tzStr = tzParts.length > 1 ? tzParts[tzParts.length - 1].replace(/_/g, " ") : tz;

      return { dateStr, timeStr, tzStr, fullTz: tz };
    } catch {
      return {
        dateStr: previewTime.toLocaleDateString(),
        timeStr: previewTime.toLocaleTimeString(),
        tzStr: settings.timezone,
        fullTz: settings.timezone,
      };
    }
  }, [previewTime, settings?.timezone, settings?.dateFormat, settings?.timeFormat]);

  // Secondary WhatsApp Phone Management
  const handleAddSecondaryPhone = () => {
    if (!newSecondaryPhone.trim()) return;
    const currentList = Array.isArray(settings?.secondaryWhatsAppNumbers)
      ? (settings!.secondaryWhatsAppNumbers as string[])
      : [];
    if (!currentList.includes(newSecondaryPhone.trim())) {
      updateField("secondaryWhatsAppNumbers", [...currentList, newSecondaryPhone.trim()]);
    }
    setNewSecondaryPhone("");
  };

  const handleRemoveSecondaryPhone = (phoneToRemove: string) => {
    const currentList = Array.isArray(settings?.secondaryWhatsAppNumbers)
      ? (settings!.secondaryWhatsAppNumbers as string[])
      : [];
    updateField(
      "secondaryWhatsAppNumbers",
      currentList.filter((p) => p !== phoneToRemove)
    );
  };

  // Save handler
  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    setErrorMsg(null);
    setSaveSuccess(false);

    try {
      const payload: UpdateSettingPayload = {
        displayName: settings.displayName,
        tagline: settings.tagline,
        websiteUrl: settings.websiteUrl,
        companyAddress: settings.companyAddress,
        logo: settings.logo,
        supportEmail: settings.supportEmail?.trim() || null,
        supportPhone: settings.supportPhone?.trim() || null,
        defaultLanguage: settings.defaultLanguage,
        timezone: settings.timezone,
        dateFormat: settings.dateFormat,
        timeFormat: settings.timeFormat || "12h",
        defaultCurrency: settings.defaultCurrency,
        weekStart: settings.weekStart,

        // Document Expiry Alert Settings (3 Pre-Alerts & 3 Post-Alerts)
        preAlert1Days: settings.preAlert1Days ?? 7,
        preAlert1Enabled: settings.preAlert1Enabled ?? true,
        preAlert2Days: settings.preAlert2Days ?? 3,
        preAlert2Enabled: settings.preAlert2Enabled ?? true,
        preAlert3Days: settings.preAlert3Days ?? 1,
        preAlert3Enabled: settings.preAlert3Enabled ?? true,

        postAlert1Days: settings.postAlert1Days ?? 1,
        postAlert1Enabled: settings.postAlert1Enabled ?? true,
        postAlert2Days: settings.postAlert2Days ?? 3,
        postAlert2Enabled: settings.postAlert2Enabled ?? true,
        postAlert3Days: settings.postAlert3Days ?? 7,
        postAlert3Enabled: settings.postAlert3Enabled ?? true,

        defaultExpiryReminderDays: settings.defaultExpiryReminderDays,
        documentTypes: settings.documentTypes,
        defaultDocumentStatus: settings.defaultDocumentStatus,
        allowDocumentUploads: settings.allowDocumentUploads,
        enableDocAutoNumbering: settings.enableDocAutoNumbering,
        invoicePrefix: settings.invoicePrefix,
        startingInvoiceNumber: settings.startingInvoiceNumber,
        defaultDueDays: settings.defaultDueDays,
        invoiceCurrency: settings.invoiceCurrency,
        taxVatRate: settings.taxVatRate,
        enableVat: settings.enableVat,
        autoGenerateInvoiceNumber: settings.autoGenerateInvoiceNumber,
        invoiceBankAccountName: settings.invoiceBankAccountName?.trim() || null,
        invoiceBankName: settings.invoiceBankName?.trim() || null,
        invoiceBankAccountNumber: settings.invoiceBankAccountNumber?.trim() || null,
        invoiceBankIban: settings.invoiceBankIban?.trim() || null,
        invoiceBankSwiftCode: settings.invoiceBankSwiftCode?.trim() || null,
        invoiceTermsAndConditions: settings.invoiceTermsAndConditions?.trim() || null,
        defaultTaskPriority: settings.defaultTaskPriority,
        defaultTaskDueDays: settings.defaultTaskDueDays,
        autoAssignTasks: settings.autoAssignTasks,
        enableTaskEmailNotifications: settings.enableTaskEmailNotifications,
        showOverdueTasksOnDashboard: settings.showOverdueTasksOnDashboard,
        themeMode: settings.themeMode,
        primaryColor: settings.primaryColor,
        secondaryColor: settings.secondaryColor,
        primaryFont: settings.primaryFont,
        secondaryFont: settings.secondaryFont,
        headingFont: settings.headingFont,
        customCss: settings.customCss,
        notificationSound: settings.notificationSound,
        soundVolume: settings.soundVolume,
        deliveryMode: settings.deliveryMode,
        enableSystemPush: settings.enableSystemPush,
        enableDashboardToast: settings.enableDashboardToast,
        enableSound: settings.enableSound,
        remind7DaysBefore: settings.remind7DaysBefore,
        remind3DaysBefore: settings.remind3DaysBefore,
        remind1DayBefore: settings.remind1DayBefore,
        remindExpiredToday: settings.remindExpiredToday,
        enableWhatsAppAlerts: settings.enableWhatsAppAlerts,
        primaryWhatsAppNumber: settings.primaryWhatsAppNumber?.trim() || null,
        secondaryWhatsAppNumbers: settings.secondaryWhatsAppNumbers,
        enableEmailAlerts: settings.enableEmailAlerts,
        notificationEmail: settings.notificationEmail?.trim() || null,
        quietHoursEnabled: settings.quietHoursEnabled,
        quietHoursStart: settings.quietHoursStart,
        quietHoursEnd: settings.quietHoursEnd,
        autoDismissSeconds: settings.autoDismissSeconds,
      };

      let updated: SettingData;
      if (scope === "PLATFORM") {
        updated = await updatePlatformSetting(payload);
      } else {
        updated = await updateOrganisationSetting(orgSubdomain, payload);
      }

      setSettings(updated);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 4000);

      // Instantly notify navbar and other components across organization
      if (typeof window !== "undefined") {
        applyTenantTheme(updated, scope === "ORGANISATION" ? orgSubdomain : undefined);
        window.dispatchEvent(new CustomEvent("org-settings-updated", { detail: updated }));
      }
    } catch (err: any) {
      console.error("Save error:", err);
      setErrorMsg(err.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  // Add document type tag
  const handleAddDocType = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newDocType.trim() || !settings) return;
    const currentTypes = settings.documentTypes || [];
    if (!currentTypes.includes(newDocType.trim())) {
      updateField("documentTypes", [...currentTypes, newDocType.trim()]);
    }
    setNewDocType("");
  };

  // Remove document type tag
  const handleRemoveDocType = (typeToRemove: string) => {
    if (!settings) return;
    const currentTypes = settings.documentTypes || [];
    updateField(
      "documentTypes",
      currentTypes.filter((t) => t !== typeToRemove)
    );
  };

  // Handle local file upload for logo
  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (uploadEvent) => {
        const base64 = uploadEvent.target?.result as string;
        updateField("logo", base64);
        setLogoInputUrl(base64);
        setShowLogoModal(false);
      };
      reader.readAsDataURL(file);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[600px] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-3 border-amber-500 border-t-transparent" />
          <span className="text-xs font-semibold text-slate-400">Loading settings suite...</span>
        </div>
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="p-8 text-center text-red-400">
        <AlertCircle className="mx-auto h-8 w-8 mb-2" />
        <p>Unable to load configuration. {errorMsg}</p>
      </div>
    );
  }

  const isPlatform = scope === "PLATFORM";

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 font-sans select-none overflow-hidden">
      {/* Top Main Heading & Floating Action Bar (Fixed at top) */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#1e2330]">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              {activeCategory === "general" && (isPlatform ? "Platform General Settings" : "Organisation Settings")}
              {activeCategory === "customization" && "Theme & Appearance Customization"}
              {activeCategory === "notifications" && "Notification & Alert Settings"}
              {activeCategory === "security" && "Security & Access Controls"}
            </h1>
            <span
              className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full border ${
                isPlatform
                  ? "bg-amber-500/10 text-amber-500 border-amber-500/30"
                  : "bg-blue-500/10 text-blue-500 border-blue-500/30"
              }`}
            >
              {isPlatform ? "Platform Owner Scope" : `Tenant: ${orgSubdomain.toUpperCase()}`}
            </span>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {activeCategory === "general" &&
              "Configure your platform information, default regional values, document rules and invoice preferences."}
            {activeCategory === "customization" &&
              "Personalize the dashboard appearance with themes, brand colors, typography pairings and live preview."}
            {activeCategory === "notifications" &&
              "Tune interactive notification sounds, delivery channels, WhatsApp alerts and expiry reminders."}
            {activeCategory === "security" &&
              "Configure multi-tenant isolation, role-based controls, session timeouts and authentication policies."}
          </p>
        </div>

        {/* Save button & status */}
        <div className="flex items-center gap-3 shrink-0">
          {saveSuccess && (
            <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-500 bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20 animate-fade-in">
              <Check className="h-4 w-4" />
              Saved successfully!
            </span>
          )}
          {errorMsg && (
            <span className="flex items-center gap-1.5 text-xs font-bold text-rose-500 bg-rose-500/10 px-3 py-1.5 rounded-lg border border-rose-500/20">
              <AlertCircle className="h-4 w-4" />
              {errorMsg}
            </span>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-sm bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 shadow-lg shadow-amber-500/20 hover:shadow-amber-500/35 transition-all disabled:opacity-50"
          >
            {saving ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                <span>Save Changes</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main 2-Column Layout: Fixed Category Sidebar + Scrollable Content */}
      <div className="flex-1 flex flex-col lg:flex-row gap-6 items-start min-h-0 overflow-hidden pt-4">
        {/* Left Sidebar Category Tabs (Fixed on Desktop, does not scroll with right section) */}
        <div className="w-full lg:w-72 shrink-0 space-y-1 rounded-2xl border border-slate-200 dark:border-[#1e2330] bg-white dark:bg-[#10121a] p-3 shadow-sm lg:sticky lg:top-0 lg:max-h-full lg:overflow-y-auto">
          {/* 1. General Settings */}
          <button
            type="button"
            onClick={() => setActiveCategory("general")}
            className={`w-full flex items-start gap-3 p-3 rounded-xl transition-all text-left ${
              activeCategory === "general"
                ? "bg-amber-500/15 text-amber-500 dark:text-amber-400 border border-amber-500/30 font-bold shadow-sm"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#181b26]"
            }`}
          >
            <div
              className={`p-1.5 rounded-lg shrink-0 ${
                activeCategory === "general" ? "bg-amber-500 text-slate-950" : "bg-slate-200 dark:bg-slate-800 text-slate-500"
              }`}
            >
              <Settings className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs sm:text-sm font-bold">General Settings</div>
              <div className="text-[11px] opacity-75">Basic {isPlatform ? "platform" : "organisation"} configuration</div>
            </div>
          </button>

          {/* 2. Customization (Theme, Colors & Fonts) */}
          <button
            type="button"
            onClick={() => setActiveCategory("customization")}
            className={`w-full flex items-start gap-3 p-3 rounded-xl transition-all text-left ${
              activeCategory === "customization"
                ? "bg-amber-500/15 text-amber-500 dark:text-amber-400 border border-amber-500/30 font-bold shadow-sm"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#181b26]"
            }`}
          >
            <div
              className={`p-1.5 rounded-lg shrink-0 ${
                activeCategory === "customization" ? "bg-amber-500 text-slate-950" : "bg-slate-200 dark:bg-slate-800 text-slate-500"
              }`}
            >
              <Palette className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs sm:text-sm font-bold">Customization</div>
              <div className="text-[11px] opacity-75">Theme, colours and fonts</div>
            </div>
          </button>

          {/* 3. Notification Settings */}
          <button
            type="button"
            onClick={() => setActiveCategory("notifications")}
            className={`w-full flex items-start gap-3 p-3 rounded-xl transition-all text-left ${
              activeCategory === "notifications"
                ? "bg-amber-500/15 text-amber-500 dark:text-amber-400 border border-amber-500/30 font-bold shadow-sm"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#181b26]"
            }`}
          >
            <div
              className={`p-1.5 rounded-lg shrink-0 ${
                activeCategory === "notifications" ? "bg-amber-500 text-slate-950" : "bg-slate-200 dark:bg-slate-800 text-slate-500"
              }`}
            >
              <Bell className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs sm:text-sm font-bold">Notification Settings</div>
              <div className="text-[11px] opacity-75">Sounds, WhatsApp and templates</div>
            </div>
          </button>

          {/* Nav Links from reference screenshot */}
          <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setActiveCategory("general");
                setTimeout(() => {
                  const el = document.getElementById("time-date-settings");
                  if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
                }, 50);
              }}
              className="w-full flex items-start gap-3 p-2.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#181b26] text-left text-xs transition-colors"
            >
              <Clock className="h-4 w-4 shrink-0 text-slate-500" />
              <div>
                <div className="font-semibold text-slate-700 dark:text-slate-300">Time & Date Settings</div>
                <div className="text-[10px] text-slate-400">Dashboard timezone and format</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveCategory("notifications");
                setTimeout(() => {
                  const el = document.getElementById("expiry-cadence-section");
                  if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
                }, 50);
              }}
              className="w-full flex items-start gap-3 p-2.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#181b26] text-left text-xs transition-colors"
            >
              <Timer className="h-4 w-4 shrink-0 text-slate-500" />
              <div>
                <div className="font-semibold text-slate-700 dark:text-slate-300">Expiry Alert Cadence</div>
                <div className="text-[10px] text-slate-400">Pre & post expiry warning engine</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveCategory("general");
                setTimeout(() => {
                  const el = document.getElementById("invoice-settings");
                  if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
                }, 50);
              }}
              className="w-full flex items-start gap-3 p-2.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#181b26] text-left text-xs transition-colors"
            >
              <Sliders className="h-4 w-4 shrink-0 text-slate-500" />
              <div>
                <div className="font-semibold text-slate-700 dark:text-slate-300">System Configuration</div>
                <div className="text-[10px] text-slate-400">Billing, tax and invoicing defaults</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setActiveCategory("security")}
              className="w-full flex items-start gap-3 p-2.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#181b26] text-left text-xs transition-colors"
            >
              <Shield className="h-4 w-4 shrink-0 text-slate-500" />
              <div>
                <div className="font-semibold text-slate-700 dark:text-slate-300">Security</div>
                <div className="text-[10px] text-slate-400">Login and access control</div>
              </div>
            </button>
          </div>
        </div>

        {/* Right Content Area: Independently scrollable */}
        <div className="flex-1 min-w-0 h-full overflow-y-auto pr-3 pb-24 space-y-6 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-800">
          {/* ========================================================================= */}
          {/* TAB 1: GENERAL SETTINGS (Matching Reference Image 1)                      */}
          {/* ========================================================================= */}
          {activeCategory === "general" && (
            <div className="space-y-6">
              {/* Row 1: Organisation Information + Time & Date and Invoice Settings Stack */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* Card 1: Platform / Organisation Information */}
                <div className="xl:col-span-7 rounded-2xl border border-slate-200 dark:border-[#1e2330] bg-white dark:bg-[#10121a] p-5 shadow-sm space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#1c1f2b]">
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-500">
                        <Building2 className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {isPlatform ? "Platform Information" : "Organisation Information"}
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Basic details about your {isPlatform ? "platform and system identity" : "organisation workspace"}.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Platform / Organisation Name */}
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <span>{isPlatform ? "Platform Name" : "Organisation Name"}</span>
                        <span className="text-red-500">*</span>
                        <Tooltip content="Official name of your organisation used across client portals, invoices, and navigation headers.">
                          <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                            <HelpCircle className="h-3 w-3" />
                          </span>
                        </Tooltip>
                      </label>
                      <input
                        type="text"
                        value={settings.displayName}
                        onChange={(e) => updateField("displayName", e.target.value)}
                        placeholder="e.g. Invest First Business Platform"
                        className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    {/* Tagline */}
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <span>Tagline</span>
                        <Tooltip content="A short motto or secondary branding phrase displayed beneath your organisation name.">
                          <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                            <HelpCircle className="h-3 w-3" />
                          </span>
                        </Tooltip>
                      </label>
                      <input
                        type="text"
                        value={settings.tagline || ""}
                        onChange={(e) => updateField("tagline", e.target.value)}
                        placeholder="e.g. Grow Manage Succeed Together"
                        className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    {/* Website URL (Postfix .bfdesk.com, prefix only editable, Platform approval required) */}
                    <div className="space-y-1.5 sm:col-span-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                          <Globe className="h-3.5 w-3.5 text-amber-500" />
                          <span>Website URL / Domain Prefix</span>
                          <Tooltip content="Custom subdomain on bfdesk.com. Only Platform Owners can approve prefix modifications to maintain route security.">
                            <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                              <HelpCircle className="h-3 w-3" />
                            </span>
                          </Tooltip>
                        </label>
                        <span className="text-[10px] text-slate-400">
                          {isPlatform
                            ? "Platform domain format"
                            : settings.domainEditUnlocked
                            ? "✓ Edit permission approved"
                            : "🔒 Locked by Platform Owner"}
                        </span>
                      </div>

                      <div className="flex rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] overflow-hidden focus-within:ring-2 focus-within:ring-amber-500 transition-all">
                        <span className="flex items-center px-3 text-xs font-mono text-slate-400 bg-slate-100 dark:bg-[#10121a] border-r border-slate-200 dark:border-slate-800 shrink-0 select-none">
                          https://
                        </span>
                        <input
                          type="text"
                          disabled={!isPlatform && !settings.domainEditUnlocked}
                          value={
                            settings.websiteUrl
                              ? settings.websiteUrl
                                  .replace(/^https?:\/\//i, "")
                                  .replace(/\.(?:bfdesk|mytask)\.com.*$/i, "")
                                  .replace(/\..*$/, "")
                              : orgSubdomain
                          }
                          onChange={(e) => {
                            const cleanPrefix = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "");
                            updateField("websiteUrl", `https://${cleanPrefix}.bfdesk.com`);
                          }}
                          placeholder={orgSubdomain || "company"}
                          className={`w-full px-3 py-2 text-xs font-mono font-bold bg-transparent text-slate-900 dark:text-white focus:outline-none ${
                            !isPlatform && !settings.domainEditUnlocked ? "cursor-not-allowed opacity-80" : ""
                          }`}
                        />
                        <span className="flex items-center px-3 text-xs font-mono font-bold text-amber-500 bg-amber-500/10 border-l border-slate-200 dark:border-slate-800 shrink-0 select-none">
                          .bfdesk.com
                        </span>
                      </div>

                      {/* Domain Edit Approval & Token Request Status Banner */}
                      {!isPlatform && (
                        <div className="pt-1">
                          {settings.domainEditUnlocked ? (
                            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-3 text-xs text-emerald-600 dark:text-emerald-400 animate-in fade-in">
                              <div className="flex items-center gap-2">
                                <Unlock className="h-4 w-4 shrink-0 text-emerald-500" />
                                <div>
                                  <span className="font-bold">Edit Permission Approved!</span>
                                  <span className="text-[11px] block text-emerald-700/80 dark:text-emerald-300/80">
                                    You can now edit your domain prefix above. When you click &quot;Save Changes&quot;, it will save and lock automatically.
                                  </span>
                                </div>
                              </div>
                            </div>
                          ) : domainStatus?.isPending ? (
                            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-3 text-xs text-amber-800 dark:text-amber-300 animate-in fade-in">
                              <div className="flex items-center gap-2">
                                <div className="h-2 w-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
                                <div>
                                  <span className="font-bold">
                                    Domain Change Request Pending Review ({domainStatus.latestDomainToken?.tokenNumber || "TK-1001"})
                                  </span>
                                  <span className="text-[11px] block opacity-85">
                                    Requested: <span className="font-mono font-semibold">{domainStatus.latestDomainToken?.requestedDomain}</span>. Awaiting Platform Owner review.
                                  </span>
                                </div>
                              </div>
                              {domainStatus.latestDomainToken?.id && (
                                <button
                                  type="button"
                                  onClick={() => setActiveTokenModalId(domainStatus.latestDomainToken!.id)}
                                  className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold text-[11px] shrink-0 hover:bg-amber-400 transition-colors"
                                >
                                  View Thread
                                </button>
                              )}
                            </div>
                          ) : domainStatus?.isRejected || domainStatus?.latestDomainToken?.status === "REJECTED" ? (
                            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-3 text-xs text-rose-800 dark:text-rose-300 animate-in fade-in">
                              <div className="flex items-center gap-2">
                                <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold">
                                      Domain Request Declined ({domainStatus.latestDomainToken?.tokenNumber || "Ticket"})
                                    </span>
                                    <span className="text-[10px] px-2 py-0.2 rounded-full bg-rose-500/20 text-rose-500 border border-rose-500/30 font-bold uppercase">
                                      DECLINED
                                    </span>
                                  </div>
                                  <span className="text-[11px] block text-rose-700/90 dark:text-rose-300/90">
                                    {domainStatus.latestDomainToken?.resolutionNotes
                                      ? `Decline reason: "${domainStatus.latestDomainToken.resolutionNotes}"`
                                      : "Your requested domain change was not approved by Platform Administration."}
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {domainStatus.latestDomainToken?.id && (
                                  <button
                                    type="button"
                                    onClick={() => setActiveTokenModalId(domainStatus.latestDomainToken!.id)}
                                    className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-[#1a1d28] text-slate-800 dark:text-slate-200 font-bold text-[11px] hover:bg-slate-300 dark:hover:bg-[#252a3a] transition-colors"
                                  >
                                    View Thread
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setShowDomainTokenModal(true)}
                                  className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] shadow-sm transition-all"
                                >
                                  Submit New Request
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-[#151722] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs">
                              <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                                <Lock className="h-4 w-4 shrink-0 text-slate-400" />
                                <div>
                                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                                    Domain Locked by Platform Owner
                                  </span>
                                  <span className="text-[10px] block text-slate-400">
                                    SuperAdmins cannot directly edit the domain. Submit a request token to edit.
                                  </span>
                                </div>
                              </div>
                              <Tooltip content="Raise a formal Support Center token to request a subdomain change from the Platform Owner.">
                                <button
                                  type="button"
                                  onClick={() => setShowDomainTokenModal(true)}
                                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shrink-0 flex items-center gap-1.5 shadow-sm transition-all"
                                >
                                  <Sparkles className="h-3.5 w-3.5" />
                                  <span>Request Domain Edit</span>
                                </button>
                              </Tooltip>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Company Address */}
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <span>Company Address</span>
                        <Tooltip content="Physical or registered corporate address printed on customer invoices and official reports.">
                          <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                            <HelpCircle className="h-3 w-3" />
                          </span>
                        </Tooltip>
                      </label>
                      <input
                        type="text"
                        value={settings.companyAddress || ""}
                        onChange={(e) => updateField("companyAddress", e.target.value)}
                        placeholder="Office 102, Business Tower, Dubai, UAE"
                        className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    {/* Logo Section */}
                    <div className="sm:col-span-2 p-3.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-800 bg-slate-50/50 dark:bg-[#13151f] flex flex-col sm:flex-row items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <div className="h-14 w-28 rounded-lg bg-white/90 dark:bg-black/40 border border-slate-200 dark:border-slate-800 flex items-center justify-center p-1.5 overflow-hidden shadow-inner">
                          {settings.logo ? (
                            <img src={settings.logo} alt="Logo" className="max-h-full max-w-full object-contain" />
                          ) : (
                            <div className="flex items-center gap-1 text-amber-500 font-black text-xl">
                              <span className="p-1 rounded bg-amber-500/10">b</span>
                              <span className="text-xs font-bold text-slate-400">ibh</span>
                            </div>
                          )}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                              {isPlatform ? "Platform Logo" : "Organisation Logo"}
                            </span>
                            <Tooltip content="Custom brand logo displayed in navigation bar, headers, and exported PDFs. Recommended 200 × 50 px.">
                              <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                                <HelpCircle className="h-3 w-3" />
                              </span>
                            </Tooltip>
                          </div>
                          <span className="text-[10px] text-slate-400 block">Recommended size: 200 × 50 px (PNG, JPG, SVG)</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowLogoModal(true)}
                          className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white dark:bg-[#1b1e2b] border border-slate-200 dark:border-slate-700 hover:border-amber-500 text-slate-700 dark:text-slate-200 flex items-center gap-1.5 shadow-sm transition-all"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          Change Logo
                        </button>
                        {settings.logo && (
                          <button
                            type="button"
                            onClick={() => updateField("logo", null)}
                            className="p-2 rounded-xl text-xs text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title="Remove logo"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Support Contact Email */}
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <span>Support Contact Email</span>
                        <span className="text-red-500">*</span>
                        <Tooltip content="Primary email address displayed for client inquiries and urgent escalation notices.">
                          <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                            <HelpCircle className="h-3 w-3" />
                          </span>
                        </Tooltip>
                      </label>
                      <input
                        type="email"
                        value={settings.supportEmail || ""}
                        onChange={(e) => updateField("supportEmail", e.target.value)}
                        placeholder="support@investfirst.ae"
                        className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    {/* Support Contact Phone */}
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <span>Support Phone</span>
                        <span className="text-red-500">*</span>
                        <Tooltip content="Primary telephone or WhatsApp helpline for direct client contact and support.">
                          <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                            <HelpCircle className="h-3 w-3" />
                          </span>
                        </Tooltip>
                      </label>
                      <div className="flex rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] overflow-hidden focus-within:ring-2 focus-within:ring-amber-500">
                        <span className="flex items-center gap-1 px-2.5 text-xs font-bold text-slate-500 border-r border-slate-200 dark:border-slate-800 shrink-0">
                          🇦🇪 +971
                        </span>
                        <input
                          type="text"
                          value={settings.supportPhone || ""}
                          onChange={(e) => updateField("supportPhone", e.target.value)}
                          placeholder="50 123 4567"
                          className="w-full px-3 py-2 text-xs bg-transparent text-slate-900 dark:text-white focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Stack: Card 2 (Time & Date) + Card 3 (Invoice Settings) */}
                <div className="xl:col-span-5 space-y-6">
                  {/* Card 2: Time & Date Settings (for Dashboard) */}
                  <div id="time-date-settings" className="rounded-2xl border border-slate-200 dark:border-[#1e2330] bg-white dark:bg-[#10121a] p-5 shadow-sm space-y-4">
                    <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-[#1c1f2b]">
                      <div className="p-1.5 rounded-lg bg-blue-500/10 text-blue-500">
                        <Clock className="h-4 w-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Time & Date Settings</h3>
                          <Tooltip content="Manages the timezone and formatting used on dashboard navbar clocks, logs, and activity feeds.">
                            <span className="text-slate-400 hover:text-blue-500 cursor-help transition-colors inline-flex">
                              <HelpCircle className="h-3 w-3" />
                            </span>
                          </Tooltip>
                        </div>
                        <p className="text-[11px] text-slate-400">Configure timezone and live time/date display on dashboard navbar.</p>
                      </div>
                    </div>

                    {/* Live Navbar Clock Preview Card */}
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#151722] border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                        <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-bold">
                          <Clock className="h-3 w-3 text-amber-500" />
                          <span>Live Dashboard Navbar Preview</span>
                          <Tooltip content="Interactive preview reflecting real-time rendering of your chosen timezone and date format.">
                            <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                              <HelpCircle className="h-3 w-3" />
                            </span>
                          </Tooltip>
                        </span>
                        <span className="text-[10px] text-emerald-500 font-mono font-bold flex items-center gap-1">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          Ticking Live
                        </span>
                      </div>

                      <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#222636] bg-white dark:bg-[#10121a] text-xs shadow-sm">
                        <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-semibold">
                          <Calendar className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                          <span>{liveClockPreview.dateStr || "Oct 26, 2026"}</span>
                        </div>
                        <span className="h-3 w-px bg-slate-300 dark:bg-slate-700" />
                        <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-slate-900 dark:text-white">
                          <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                          </span>
                          <Clock className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          <span>{liveClockPreview.timeStr || "12:00:00 PM"}</span>
                        </div>
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-[#1a1d2b] text-slate-600 dark:text-slate-400">
                          {liveClockPreview.tzStr || "DUBAI"}
                        </span>
                      </div>

                      <p className="text-[10px] text-slate-400">
                        Syncs automatically across the organization navbar when saved by SuperAdmin.
                      </p>
                    </div>

                    <div className="space-y-3.5">
                      {/* Timezone (Choose any region time) */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <span>Organization Timezone</span>
                            <Tooltip content="Regional timezone used to compute exact midnight expirations, schedule cadences, and timestamps.">
                              <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                                <HelpCircle className="h-3 w-3" />
                              </span>
                            </Tooltip>
                          </span>
                          <span className="text-[10px] font-normal text-slate-400">Affects navbar clock & reports</span>
                        </label>
                        <select
                          value={settings.timezone}
                          onChange={(e) => updateField("timezone", e.target.value)}
                          className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
                        >
                          <option value="Asia/Dubai">Asia/Dubai (UAE - GST, GMT +4)</option>
                          <option value="Asia/Riyadh">Asia/Riyadh (Saudi Arabia - AST, GMT +3)</option>
                          <option value="Asia/Qatar">Asia/Qatar (Doha - AST, GMT +3)</option>
                          <option value="UTC">UTC (Coordinated Universal Time)</option>
                          <option value="Europe/London">Europe/London (UK - GMT / BST, GMT +1)</option>
                          <option value="Europe/Paris">Europe/Paris (France - CET, GMT +1)</option>
                          <option value="Europe/Berlin">Europe/Berlin (Germany - CET, GMT +1)</option>
                          <option value="America/New_York">America/New York (US East - EST/EDT, GMT -4)</option>
                          <option value="America/Chicago">America/Chicago (US Central - CST/CDT, GMT -5)</option>
                          <option value="America/Los_Angeles">America/Los Angeles (US West - PST/PDT, GMT -7)</option>
                          <option value="Asia/Kolkata">Asia/Kolkata (India - IST, GMT +5:30)</option>
                          <option value="Asia/Singapore">Asia/Singapore (Singapore - SGT, GMT +8)</option>
                          <option value="Asia/Tokyo">Asia/Tokyo (Japan - JST, GMT +9)</option>
                          <option value="Asia/Hong_Kong">Asia/Hong Kong (Hong Kong - HKT, GMT +8)</option>
                          <option value="Australia/Sydney">Australia/Sydney (Australia - AEST, GMT +10)</option>
                          <option value="Africa/Cairo">Africa/Cairo (Egypt - EET, GMT +2)</option>
                        </select>
                      </div>

                      {/* Date Format & Time Format */}
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                            <span>Date Format</span>
                            <Tooltip content="Preferred date format displayed across documents, audits, and tasks.">
                              <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                                <HelpCircle className="h-3 w-3" />
                              </span>
                            </Tooltip>
                          </label>
                          <select
                            value={settings.dateFormat}
                            onChange={(e) => updateField("dateFormat", e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                          >
                            <option value="MMM DD, YYYY">Oct 26, 2026 (Default)</option>
                            <option value="DD/MM/YYYY">26/10/2026 (DD/MM/YYYY)</option>
                            <option value="MM/DD/YYYY">10/26/2026 (MM/DD/YYYY)</option>
                            <option value="YYYY-MM-DD">2026-10-26 (ISO Standard)</option>
                            <option value="DD MMM YYYY">26 Oct 2026 (DD MMM YYYY)</option>
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                            <span>Time Format</span>
                            <Tooltip content="Select between 12-hour AM/PM format or 24-hour military clock representation.">
                              <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                                <HelpCircle className="h-3 w-3" />
                              </span>
                            </Tooltip>
                          </label>
                          <select
                            value={settings.timeFormat || "12h"}
                            onChange={(e) => updateField("timeFormat" as any, e.target.value as any)}
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                          >
                            <option value="12h">12-Hour (12:45:00 PM)</option>
                            <option value="24h">24-Hour (14:45:00)</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Card 3: Invoice Settings */}
                  <div id="invoice-settings" className="rounded-2xl border border-slate-200 dark:border-[#1e2330] bg-white dark:bg-[#10121a] p-5 shadow-sm space-y-4">
                    <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-[#1c1f2b]">
                      <div className="p-1.5 rounded-lg bg-purple-500/10 text-purple-500">
                        <Receipt className="h-4 w-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Invoice Settings</h3>
                          <Tooltip content="Standard billing currency and Value Added Tax preferences applied to invoices.">
                            <span className="text-slate-400 hover:text-purple-500 cursor-help transition-colors inline-flex">
                              <HelpCircle className="h-3 w-3" />
                            </span>
                          </Tooltip>
                        </div>
                        <p className="text-[11px] text-slate-400">Configure default currency, tax rates and VAT preferences.</p>
                      </div>
                    </div>

                    <div className="space-y-4">
                      {/* Default Currency */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                          <span>Default Currency</span>
                          <Tooltip content="Primary currency code and symbol used when creating invoices and quotes.">
                            <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                              <HelpCircle className="h-3 w-3" />
                            </span>
                          </Tooltip>
                        </label>
                        <select
                          value={settings.invoiceCurrency || settings.defaultCurrency}
                          onChange={(e) => {
                            updateField("invoiceCurrency", e.target.value);
                            updateField("defaultCurrency", e.target.value);
                          }}
                          className="w-full px-3.5 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                        >
                          <option value="AED">AED (د.إ) - UAE Dirham</option>
                          <option value="USD">USD ($) - US Dollar</option>
                          <option value="EUR">EUR (€) - Euro</option>
                          <option value="GBP">GBP (£) - British Pound</option>
                          <option value="SAR">SAR (﷼) - Saudi Riyal</option>
                          <option value="QAR">QAR (ر.ق) - Qatari Riyal</option>
                          <option value="INR">INR (₹) - Indian Rupee</option>
                        </select>
                      </div>

                      {/* Tax (VAT) rate */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                          <span>Tax (VAT)</span>
                          <Tooltip content="Standard VAT percentage calculated automatically on invoice service items.">
                            <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                              <HelpCircle className="h-3 w-3" />
                            </span>
                          </Tooltip>
                        </label>
                        <select
                          value={settings.taxVatRate}
                          onChange={(e) => updateField("taxVatRate", Number(e.target.value))}
                          className="w-full px-3.5 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                        >
                          <option value={0}>0% (Zero Rated)</option>
                          <option value={5}>5% (UAE Standard VAT)</option>
                          <option value={10}>10%</option>
                          <option value={15}>15% (KSA Standard VAT)</option>
                          <option value={20}>20%</option>
                        </select>
                      </div>

                      {/* Enable VAT toggle */}
                      <div className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-[#151722]">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Enable VAT</span>
                            <Tooltip content="When enabled, VAT is automatically added to line items and totaled on generated invoices.">
                              <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                                <HelpCircle className="h-3 w-3" />
                              </span>
                            </Tooltip>
                          </div>
                          <div className="text-[10px] text-slate-400">Apply VAT to all invoices by default</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => updateField("enableVat", !settings.enableVat)}
                          className={`h-6 w-11 rounded-full p-1 transition-colors ${
                            settings.enableVat ? "bg-amber-500" : "bg-slate-300 dark:bg-slate-700"
                          }`}
                        >
                          <div
                            className={`h-4 w-4 rounded-full bg-white transition-transform ${
                              settings.enableVat ? "translate-x-5" : "translate-x-0"
                            }`}
                          />
                        </button>
                      </div>

                      {/* Bank Remittance Details (Only Account Name, Bank, A/C Number, IBAN, SWIFT Code) */}
                      <div className="pt-3 border-t border-slate-100 dark:border-[#1c1f2b] space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <Landmark className="h-3.5 w-3.5 text-amber-500" />
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              Bank Remittance Details
                            </span>
                            <Tooltip content="Official bank details printed on client invoices and proforma quotations.">
                              <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                                <HelpCircle className="h-3 w-3" />
                              </span>
                            </Tooltip>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const el = document.getElementById("invoice-terms-settings");
                              if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
                            }}
                            className="text-[10px] font-bold text-purple-600 dark:text-purple-400 hover:underline cursor-pointer"
                          >
                            Terms &amp; Conditions ↓
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {/* Account Name */}
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                              Account Name
                            </label>
                            <input
                              type="text"
                              value={settings.invoiceBankAccountName || ""}
                              onChange={(e) => updateField("invoiceBankAccountName", e.target.value)}
                              placeholder="e.g. International Business Hub LLC"
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                            />
                          </div>

                          {/* Bank */}
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                              Bank
                            </label>
                            <input
                              type="text"
                              value={settings.invoiceBankName || ""}
                              onChange={(e) => updateField("invoiceBankName", e.target.value)}
                              placeholder="e.g. Emirates NBD Bank PJSC"
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                            />
                          </div>

                          {/* A/C Number */}
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                              A/C Number
                            </label>
                            <input
                              type="text"
                              value={settings.invoiceBankAccountNumber || ""}
                              onChange={(e) => updateField("invoiceBankAccountNumber", e.target.value)}
                              placeholder="e.g. 1015489203101"
                              className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                            />
                          </div>

                          {/* SWIFT Code */}
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                              SWIFT Code
                            </label>
                            <input
                              type="text"
                              value={settings.invoiceBankSwiftCode || ""}
                              onChange={(e) =>
                                updateField("invoiceBankSwiftCode", e.target.value.toUpperCase())
                              }
                              placeholder="e.g. EBILAEAD"
                              className="w-full px-3 py-2 text-xs font-mono uppercase rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                            />
                          </div>

                          {/* IBAN */}
                          <div className="space-y-1 sm:col-span-2">
                            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                              IBAN
                            </label>
                            <input
                              type="text"
                              value={settings.invoiceBankIban || ""}
                              onChange={(e) =>
                                updateField("invoiceBankIban", e.target.value.toUpperCase())
                              }
                              placeholder="e.g. AE28026000010294820192"
                              className="w-full px-3 py-2 text-xs font-mono uppercase rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 1.5: Invoice Terms & Conditions Studio */}
              <InvoiceTermsEditor
                value={settings.invoiceTermsAndConditions || ""}
                onChange={(nextVal) => updateField("invoiceTermsAndConditions", nextVal)}
                bankDetails={{
                  accountName: settings.invoiceBankAccountName,
                  bankName: settings.invoiceBankName,
                  accountNumber: settings.invoiceBankAccountNumber,
                  iban: settings.invoiceBankIban,
                  swiftCode: settings.invoiceBankSwiftCode,
                }}
              />

              {/* Row 2: Document Expiry Alert Cadence & Notifications Quick-Link Hub */}
              <div className="rounded-2xl border border-amber-500/20 bg-gradient-to-r from-amber-500/5 via-amber-500/10 to-transparent dark:from-amber-500/10 dark:via-amber-500/5 dark:to-transparent p-5 shadow-sm space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold">
                        <Timer className="h-4 w-4" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Document Expiry Alert Cadence & Schedules
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold font-mono tracking-wider bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                        CENTRALIZED IN NOTIFICATION SETTINGS
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                      To prevent fragmented configurations, all 6-tier document expiry warning schedules (3 pre-alerts & 3 post-alerts), audible sound chimes, WhatsApp triggers, and email digests are centrally configured under the <strong className="text-amber-500 font-semibold">Notification & Alert Settings</strong> tab.
                    </p>

                    {/* Quick status preview badge */}
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-semibold text-slate-500">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-black/30 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800">
                        Active Pre: -{settings.preAlert1Days}d, -{settings.preAlert2Days}d, -{settings.preAlert3Days}d
                      </span>
                      <span className="text-slate-400">➔</span>
                      <span className="px-2 py-0.5 rounded-md bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/30 font-bold">
                        EXPIRY
                      </span>
                      <span className="text-slate-400">➔</span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-black/30 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800">
                        Active Post: +{settings.postAlert1Days}d, +{settings.postAlert2Days}d, +{settings.postAlert3Days}d
                      </span>
                      <span className="ml-2 text-slate-400">|</span>
                      <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3" />
                        {settings.enableSound ? "Sounds Enabled" : "Sounds Muted"}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveCategory("notifications");
                      setTimeout(() => {
                        const el = document.getElementById("expiry-cadence-section");
                        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
                      }, 50);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-2 shadow-sm shadow-amber-500/20 transition-all shrink-0 self-start md:self-center"
                  >
                    <span>Configure Expiry Cadence & Alerts</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 2: CUSTOMIZATION (Matching Reference Image 2)                         */}
          {/* ========================================================================= */}
          {activeCategory === "customization" && (
            <div className="rounded-2xl border border-slate-200 dark:border-[#1e2330] bg-white dark:bg-[#10121a] p-6 shadow-sm space-y-8 animate-fade-in">
              {/* Tenant Isolation & Scope Banner */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 dark:bg-[#151722] border border-slate-200 dark:border-[#222636]">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl tenant-brand-active flex items-center justify-center font-bold text-sm shadow-md shrink-0">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {isPlatform ? "Platform Appearance Engine" : `${settings.displayName || "Organisation"} Brand Customization`}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold tracking-wider tenant-brand-pill">
                        {scope === "ORGANISATION" ? `TENANT: ${orgSubdomain.toUpperCase()}` : "PLATFORM GLOBAL"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {scope === "ORGANISATION"
                        ? `Styles and branding apply strictly to ${settings.displayName || orgSubdomain} and will not affect any other organization.`
                        : "Platform owner default visual baseline for new workspaces."}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    resetThemeContext(scope === "ORGANISATION" ? orgSubdomain : undefined);
                    updateField("primaryColor", "#F59E0B");
                    updateField("secondaryColor", "#6D2DCD");
                    updateField("themeMode", "dark");
                    updateField("primaryFont", "Inter");
                    updateField("headingFont", "DM Sans");
                  }}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-slate-400 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 self-start sm:self-auto transition-colors"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Reset Defaults
                </button>
              </div>

              {/* Curated Theme Palettes */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-sm font-black text-slate-900 dark:text-white">Curated Brand Palettes</span>
                    <p className="text-xs text-slate-400">One-click enterprise color & typography combinations.</p>
                  </div>
                  <span className="text-[11px] font-medium text-slate-400">Click to apply instantly</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {THEME_PALETTES.map((pal) => {
                    const isSelected =
                      settings.primaryColor.toLowerCase() === pal.primaryColor.toLowerCase() &&
                      settings.secondaryColor.toLowerCase() === pal.secondaryColor.toLowerCase();

                    return (
                      <button
                        key={pal.name}
                        type="button"
                        onClick={() => handleApplyPalette(pal)}
                        className={`p-3 rounded-xl border text-left transition-all relative overflow-hidden group flex flex-col justify-between ${
                          isSelected
                            ? "border-[var(--primary)] ring-2 ring-[var(--primary)]/20 bg-slate-50 dark:bg-[#181b28] shadow-md"
                            : "border-slate-200 dark:border-[#222636] hover:border-slate-400 dark:hover:border-slate-600 bg-white dark:bg-[#13151f]"
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5">
                            <span className="h-4 w-4 rounded-full shadow-xs shrink-0" style={{ backgroundColor: pal.primaryColor }} />
                            <span className="h-4 w-4 rounded-full shadow-xs shrink-0" style={{ backgroundColor: pal.secondaryColor }} />
                          </div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{pal.name}</div>
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                          <span className="font-mono uppercase">{pal.themeMode}</span>
                          {pal.badge && (
                            <span className="px-1.5 py-0.2 rounded font-semibold text-[9px] bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300">
                              {pal.badge}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 1. Theme Selection */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black text-slate-900 dark:text-white">1. Theme Selection</span>
                  <span className="text-xs text-slate-400">Choose a theme style for the platform.</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Light Theme Card */}
                  <div
                    onClick={() => updateField("themeMode", "light")}
                    className={`relative cursor-pointer rounded-2xl border p-4 transition-all flex flex-col justify-between ${
                      settings.themeMode === "light"
                        ? "border-[var(--primary)] ring-2 ring-[var(--primary)]/20 bg-[var(--primary)]/5 shadow-md"
                        : "border-slate-200 dark:border-[#222636] hover:border-slate-400 dark:hover:border-slate-600 bg-slate-50/50 dark:bg-[#141724]"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">Light Theme</div>
                        <div className="text-[11px] text-slate-400">Clean, bright workspace design</div>
                      </div>
                      <div
                        className={`h-5 w-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                          settings.themeMode === "light" ? "border-[var(--primary)] bg-[var(--primary)]" : "border-slate-400"
                        }`}
                      >
                        {settings.themeMode === "light" && <div className="h-2 w-2 rounded-full bg-[var(--tenant-active-text)]" />}
                      </div>
                    </div>
                    {/* Visual mini card mockup */}
                    <div className="h-20 rounded-xl bg-white border border-slate-200 p-2 flex gap-2 overflow-hidden shadow-sm">
                      <div className="w-6 rounded bg-slate-100 flex flex-col gap-1 p-1">
                        <div className="h-2 w-full rounded" style={{ backgroundColor: settings.primaryColor }} />
                        <div className="h-1.5 w-full rounded bg-slate-300" />
                        <div className="h-1.5 w-full rounded bg-slate-300" />
                      </div>
                      <div className="flex-1 space-y-1.5">
                        <div className="h-3 w-1/2 rounded bg-slate-200" />
                        <div className="grid grid-cols-2 gap-1">
                          <div className="h-8 rounded bg-slate-100" />
                          <div className="h-8 rounded bg-slate-100" />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Dark Theme Card */}
                  <div
                    onClick={() => updateField("themeMode", "dark")}
                    className={`relative cursor-pointer rounded-2xl border p-4 transition-all flex flex-col justify-between ${
                      settings.themeMode === "dark"
                        ? "border-[var(--primary)] ring-2 ring-[var(--primary)]/20 bg-[var(--primary)]/5 shadow-md"
                        : "border-slate-200 dark:border-[#222636] hover:border-slate-400 dark:hover:border-slate-600 bg-slate-50/50 dark:bg-[#141724]"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">Dark Theme</div>
                        <div className="text-[11px] text-slate-400">High contrast modern dark appearance</div>
                      </div>
                      <div
                        className={`h-5 w-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                          settings.themeMode === "dark" ? "border-[var(--primary)] bg-[var(--primary)]" : "border-slate-400"
                        }`}
                      >
                        {settings.themeMode === "dark" && <div className="h-2 w-2 rounded-full bg-[var(--tenant-active-text)]" />}
                      </div>
                    </div>
                    {/* Visual mini card mockup */}
                    <div className="h-20 rounded-xl bg-[#0d0e13] border border-[#222636] p-2 flex gap-2 overflow-hidden shadow-sm">
                      <div className="w-6 rounded bg-[#161822] flex flex-col gap-1 p-1">
                        <div className="h-2 w-full rounded" style={{ backgroundColor: settings.primaryColor }} />
                        <div className="h-1.5 w-full rounded bg-slate-700" />
                        <div className="h-1.5 w-full rounded bg-slate-700" />
                      </div>
                      <div className="flex-1 space-y-1.5">
                        <div className="h-3 w-1/2 rounded bg-slate-700" />
                        <div className="grid grid-cols-2 gap-1">
                          <div className="h-8 rounded bg-[#161822]" />
                          <div className="h-8 rounded bg-[#161822]" />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Custom Theme Card */}
                  <div
                    onClick={() => updateField("themeMode", "custom")}
                    className={`relative cursor-pointer rounded-2xl border p-4 transition-all flex flex-col justify-between ${
                      settings.themeMode === "custom"
                        ? "border-[var(--primary)] ring-2 ring-[var(--primary)]/20 bg-[var(--primary)]/5 shadow-md"
                        : "border-slate-200 dark:border-[#222636] hover:border-slate-400 dark:hover:border-slate-600 bg-slate-50/50 dark:bg-[#141724]"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">Custom Brand Palette</div>
                        <div className="text-[11px] text-slate-400">Fully tailored hex colors & accents</div>
                      </div>
                      <div
                        className={`h-5 w-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                          settings.themeMode === "custom" ? "border-[var(--primary)] bg-[var(--primary)]" : "border-slate-400"
                        }`}
                      >
                        {settings.themeMode === "custom" && <div className="h-2 w-2 rounded-full bg-[var(--tenant-active-text)]" />}
                      </div>
                    </div>
                    {/* Visual mini card mockup with custom colors */}
                    <div className="h-20 rounded-xl bg-slate-950 border border-slate-800 p-2 flex gap-2 overflow-hidden shadow-sm">
                      <div
                        className="w-6 rounded flex flex-col gap-1 p-1"
                        style={{ backgroundColor: settings.primaryColor }}
                      >
                        <div className="h-2 w-full rounded bg-white/70" />
                        <div className="h-1.5 w-full rounded bg-white/40" />
                      </div>
                      <div className="flex-1 space-y-1.5">
                        <div className="h-3 w-1/2 rounded bg-slate-800" />
                        <div className="grid grid-cols-2 gap-1">
                          <div className="h-8 rounded border border-white/10" style={{ backgroundColor: `${settings.secondaryColor}25` }} />
                          <div className="h-8 rounded border border-white/10" style={{ backgroundColor: `${settings.primaryColor}25` }} />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Primary Color */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-sm font-black text-slate-900 dark:text-white">2. Primary Brand Color</span>
                    <p className="text-xs text-slate-400">Controls active navigation items, primary buttons, badges and key accents.</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={settings.primaryColor}
                      onChange={(e) => updateField("primaryColor", e.target.value)}
                      className="w-24 px-2.5 py-1 text-xs font-mono font-bold rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white text-center focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                    />
                    <input
                      type="color"
                      value={settings.primaryColor}
                      onChange={(e) => updateField("primaryColor", e.target.value)}
                      className="h-8 w-8 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer overflow-hidden p-0"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {PRIMARY_COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() => updateField("primaryColor", preset.hex)}
                      className={`h-9 w-9 rounded-full transition-transform flex items-center justify-center shadow-sm ${
                        settings.primaryColor.toLowerCase() === preset.hex.toLowerCase()
                          ? "ring-4 ring-offset-2 ring-offset-white dark:ring-offset-[#10121a] ring-[var(--primary)] scale-110"
                          : "hover:scale-105"
                      }`}
                      style={{ backgroundColor: preset.hex }}
                      title={preset.name}
                    >
                      {settings.primaryColor.toLowerCase() === preset.hex.toLowerCase() && (
                        <Check className="h-4 w-4 text-white drop-shadow" />
                      )}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      const input = prompt("Enter custom primary hex color (e.g. #800020 or #F59E0B):", settings.primaryColor);
                      if (input && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(input)) {
                        updateField("primaryColor", input);
                      }
                    }}
                    className="px-3 py-1.5 rounded-full text-xs font-bold border border-dashed border-slate-300 dark:border-slate-700 hover:border-[var(--primary)] text-slate-600 dark:text-slate-300 flex items-center gap-1 transition-colors"
                  >
                    <Plus className="h-3 w-3" />
                    Custom
                  </button>
                </div>
              </div>

              {/* 3. Secondary Color */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-sm font-black text-slate-900 dark:text-white">3. Secondary Accent Color</span>
                    <p className="text-xs text-slate-400">Used for secondary highlights, subtle tags, metrics and indicators.</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={settings.secondaryColor}
                      onChange={(e) => updateField("secondaryColor", e.target.value)}
                      className="w-24 px-2.5 py-1 text-xs font-mono font-bold rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white text-center focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                    />
                    <input
                      type="color"
                      value={settings.secondaryColor}
                      onChange={(e) => updateField("secondaryColor", e.target.value)}
                      className="h-8 w-8 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer overflow-hidden p-0"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {SECONDARY_COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() => updateField("secondaryColor", preset.hex)}
                      className={`h-9 w-9 rounded-full transition-transform flex items-center justify-center shadow-sm ${
                        settings.secondaryColor.toLowerCase() === preset.hex.toLowerCase()
                          ? "ring-4 ring-offset-2 ring-offset-white dark:ring-offset-[#10121a] ring-[var(--secondary)] scale-110"
                          : "hover:scale-105"
                      }`}
                      style={{ backgroundColor: preset.hex }}
                      title={preset.name}
                    >
                      {settings.secondaryColor.toLowerCase() === preset.hex.toLowerCase() && (
                        <Check className="h-4 w-4 text-white drop-shadow" />
                      )}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      const input = prompt("Enter custom secondary hex color (e.g. #6D2DCD):", settings.secondaryColor);
                      if (input && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(input)) {
                        updateField("secondaryColor", input);
                      }
                    }}
                    className="px-3 py-1.5 rounded-full text-xs font-bold border border-dashed border-slate-300 dark:border-slate-700 hover:border-[var(--secondary)] text-slate-600 dark:text-slate-300 flex items-center gap-1 transition-colors"
                  >
                    <Plus className="h-3 w-3" />
                    Custom
                  </button>
                </div>
              </div>

              {/* 4. Font Settings */}
              <div className="space-y-4">
                <div>
                  <span className="text-sm font-black text-slate-900 dark:text-white">4. Typography & Font Settings</span>
                  <p className="text-xs text-slate-400">Choose Google Fonts pairings for content, UI elements, and headings.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Primary Font */}
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Primary Font (Body & UI)</label>
                    <select
                      value={settings.primaryFont}
                      onChange={(e) => updateField("primaryFont", e.target.value)}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                    >
                      {FONT_OPTIONS.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>

                    {/* Live Font Specimen Card */}
                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#222636] bg-slate-50/50 dark:bg-[#13151f] flex items-center gap-3">
                      <span className="text-2xl font-black text-slate-900 dark:text-white shrink-0" style={{ fontFamily: settings.primaryFont }}>
                        Aa
                      </span>
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white" style={{ fontFamily: settings.primaryFont }}>
                          {settings.primaryFont}
                        </div>
                        <div className="text-[10px] text-slate-400 line-clamp-1" style={{ fontFamily: settings.primaryFont }}>
                          The quick brown fox jumps over the lazy dog.
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Secondary Font */}
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Secondary Font (Accents & Badges)</label>
                    <select
                      value={settings.secondaryFont}
                      onChange={(e) => updateField("secondaryFont", e.target.value)}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                    >
                      {FONT_OPTIONS.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>

                    {/* Live Font Specimen Card */}
                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#222636] bg-slate-50/50 dark:bg-[#13151f] flex items-center gap-3">
                      <span className="text-2xl font-black text-slate-900 dark:text-white shrink-0" style={{ fontFamily: settings.secondaryFont }}>
                        Aa
                      </span>
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white" style={{ fontFamily: settings.secondaryFont }}>
                          {settings.secondaryFont}
                        </div>
                        <div className="text-[10px] text-slate-400 line-clamp-1" style={{ fontFamily: settings.secondaryFont }}>
                          The quick brown fox jumps over the lazy dog.
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Heading Font */}
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Heading Font (Titles & Headers)</label>
                    <select
                      value={settings.headingFont}
                      onChange={(e) => updateField("headingFont", e.target.value)}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                    >
                      {FONT_OPTIONS.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>

                    {/* Live Font Specimen Card */}
                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#222636] bg-slate-50/50 dark:bg-[#13151f] flex items-center gap-3">
                      <span className="text-2xl font-black text-slate-900 dark:text-white shrink-0" style={{ fontFamily: settings.headingFont }}>
                        Aa
                      </span>
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white" style={{ fontFamily: settings.headingFont }}>
                          {settings.headingFont}
                        </div>
                        <div className="text-[10px] text-slate-400 line-clamp-1" style={{ fontFamily: settings.headingFont }}>
                          The quick brown fox jumps over the lazy dog.
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 5. Live Interactive Preview Container */}
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-[#1e2330]">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-sm font-black text-slate-900 dark:text-white">5. Live Interactive Preview</span>
                    <p className="text-xs text-slate-400">See how your customization looks across the organization in real time.</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2.5 py-1 rounded-md bg-[var(--primary)]/10 text-[var(--primary)]">
                      Instant Rendering
                    </span>
                  </div>
                </div>

                {/* Mini Dashboard Preview Container */}
                <div className="rounded-2xl border border-slate-300 dark:border-[#242838] bg-slate-100 dark:bg-[#090a0f] p-3 overflow-hidden shadow-inner">
                  <div className={`flex rounded-xl overflow-hidden border transition-colors min-h-[240px] ${
                    settings.themeMode === "light"
                      ? "border-slate-200 bg-white text-slate-900"
                      : "border-[#1e2230] bg-[#0e1017] text-slate-100"
                  }`}>
                    {/* Mini Sidebar */}
                    <div className={`w-52 p-3 flex flex-col justify-between shrink-0 border-r transition-colors ${
                      settings.themeMode === "light"
                        ? "bg-slate-50 border-slate-200 text-slate-800"
                        : "bg-[#0b0c10] border-[#1e2230] text-slate-300"
                    }`}>
                      <div className="space-y-3">
                        {/* Logo header */}
                        <div className="flex items-center gap-2">
                          {settings.logo ? (
                            <img src={settings.logo} alt="Logo" className="h-6 w-auto object-contain" />
                          ) : (
                            <div
                              className="h-7 w-7 rounded-lg flex items-center justify-center font-black text-xs tenant-brand-active shrink-0 shadow-sm"
                            >
                              {(settings.displayName || "B").charAt(0).toUpperCase()}
                            </div>
                          )}
                          <span className="text-xs font-bold truncate">
                            {settings.displayName || (scope === "ORGANISATION" ? orgSubdomain.toUpperCase() : "Bfdesk")}
                          </span>
                        </div>

                        {/* Navigation pill with active primary color */}
                        <div className="space-y-1 text-[11px]">
                          <div
                            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg font-bold tenant-brand-active cursor-pointer"
                          >
                            <Building2 className="h-3.5 w-3.5 shrink-0" />
                            <span>Dashboard</span>
                          </div>
                          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-400 hover:text-white transition-colors">
                            <Users className="h-3.5 w-3.5 shrink-0" />
                            <span>Clients</span>
                          </div>
                          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-400 hover:text-white transition-colors">
                            <FileText className="h-3.5 w-3.5 shrink-0" />
                            <span>Documents</span>
                          </div>
                          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-400 hover:text-white transition-colors">
                            <Receipt className="h-3.5 w-3.5 shrink-0" />
                            <span>Invoices</span>
                          </div>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-200/50 dark:border-white/5 text-[9px] text-slate-400 truncate font-mono">
                        TENANT: {orgSubdomain.toUpperCase()}
                      </div>
                    </div>

                    {/* Mini Dashboard Content */}
                    <div className={`flex-1 p-4 space-y-3.5 transition-colors ${
                      settings.themeMode === "light" ? "bg-[#f8fafc]" : "bg-[#0e1017]"
                    }`}>
                      {/* Mini top bar */}
                      <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-[#1e2230]">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black tracking-tight" style={{ fontFamily: settings.headingFont }}>
                            {settings.displayName || "Workspace"} Overview
                          </span>
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold tenant-brand-pill">
                            ACTIVE
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          {/* Live interactive sample button */}
                          <button
                            type="button"
                            className="px-2.5 py-1 rounded-lg text-[10px] font-bold tenant-brand-btn flex items-center gap-1"
                          >
                            <Plus className="h-3 w-3" />
                            New Client
                          </button>
                        </div>
                      </div>

                      {/* 4 Mini KPI Cards */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {/* Total Clients */}
                        <div className="p-3 rounded-xl border border-slate-200 dark:border-[#1e2230] bg-white dark:bg-[#141622] shadow-xs">
                          <span className="text-[10px] text-slate-400 block font-medium">Total Clients</span>
                          <span className="text-base font-black text-slate-900 dark:text-white block mt-0.5" style={{ fontFamily: settings.headingFont }}>
                            248
                          </span>
                        </div>

                        {/* Active Services */}
                        <div className="p-3 rounded-xl border border-slate-200 dark:border-[#1e2230] bg-white dark:bg-[#141622] shadow-xs">
                          <span className="text-[10px] text-slate-400 block font-medium">Active Services</span>
                          <span className="text-base font-black text-slate-900 dark:text-white block mt-0.5" style={{ fontFamily: settings.headingFont }}>
                            542
                          </span>
                        </div>

                        {/* Pending Tasks */}
                        <div className="p-3 rounded-xl border border-slate-200 dark:border-[#1e2230] bg-white dark:bg-[#141622] shadow-xs">
                          <span className="text-[10px] text-slate-400 block font-medium">Pending Tasks</span>
                          <span className="text-base font-black tenant-brand-text block mt-0.5" style={{ fontFamily: settings.headingFont }}>
                            26
                          </span>
                        </div>

                        {/* Revenue */}
                        <div className="p-3 rounded-xl border border-slate-200 dark:border-[#1e2230] bg-white dark:bg-[#141622] shadow-xs">
                          <span className="text-[10px] text-slate-400 block font-medium">Total Invoices</span>
                          <span className="text-base font-black block mt-0.5" style={{ color: settings.secondaryColor, fontFamily: settings.headingFont }}>
                            AED 18,450
                          </span>
                        </div>
                      </div>

                      {/* Mini Data Row Table Preview */}
                      <div className="p-2.5 rounded-xl border border-slate-200 dark:border-[#1e2230] bg-white dark:bg-[#12141e] flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: settings.primaryColor }} />
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            Trade License Renewal
                          </span>
                        </div>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold tenant-brand-pill">
                          Compliance Ready
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 3: NOTIFICATION SETTINGS                                              */}
          {/* ========================================================================= */}
          {activeCategory === "notifications" && (
            <div className="space-y-6 animate-fade-in">
              {/* Tenant Isolation & Notification Engine Status Banner */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 dark:bg-[#151722] border border-slate-200 dark:border-[#222636]">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl tenant-brand-active flex items-center justify-center font-bold text-sm shadow-md shrink-0">
                    <Bell className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {isPlatform ? "Platform Notification Engine" : `${settings.displayName || "Organisation"} Alert Hub`}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold tracking-wider tenant-brand-pill">
                        {scope === "ORGANISATION" ? `TENANT: ${orgSubdomain.toUpperCase()}` : "PLATFORM GLOBAL"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Configure multi-channel alert delivery, synthesized Web Audio chimes, quiet hours, and the 6-tier document expiry cadence.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                    ENGINE ACTIVE
                  </span>
                </div>
              </div>

              {/* Row 1: Audio Sounds & Delivery Modes (2 Columns) */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                {/* 1. Audible Notification Sounds */}
                <div className="xl:col-span-7 rounded-2xl border border-slate-200 dark:border-[#1e2330] bg-white dark:bg-[#10121a] p-5 shadow-sm space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#1c1f2b]">
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-500">
                        <Volume2 className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Audible Notification Sounds</h3>
                          <Tooltip content="Plays custom synthesized Web Audio chimes when document expiry alerts or task updates trigger.">
                            <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                              <HelpCircle className="h-3 w-3" />
                            </span>
                          </Tooltip>
                        </div>
                        <p className="text-[11px] text-slate-400">Choose custom audio chimes and test synthesized sound effects live.</p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    {/* Master sound toggle */}
                    <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#141622] border border-slate-200 dark:border-slate-800">
                      <div className="flex items-center gap-3">
                        {settings.enableSound ? (
                          <div className="p-2 rounded-lg bg-amber-500/10 text-amber-500">
                            <Volume2 className="h-5 w-5" />
                          </div>
                        ) : (
                          <div className="p-2 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-400">
                            <VolumeX className="h-5 w-5" />
                          </div>
                        )}
                        <div>
                          <div className="text-xs font-bold text-slate-800 dark:text-slate-200">Enable Alert Sounds</div>
                          <div className="text-[10px] text-slate-400">Play pleasant audio chimes on incoming alerts and notifications</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateField("enableSound", !settings.enableSound)}
                        className={`h-6 w-11 rounded-full p-1 transition-colors ${
                          settings.enableSound ? "bg-amber-500" : "bg-slate-300 dark:bg-slate-700"
                        }`}
                      >
                        <div
                          className={`h-4 w-4 rounded-full bg-white transition-transform ${
                            settings.enableSound ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>

                    {/* Sound Presets Dropdown & Live Playback Button */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                        <span>Select Notification Sound</span>
                        <span className="text-[10px] text-slate-400">Zero-latency Web Audio API</span>
                      </label>
                      <div className="flex gap-2.5">
                        <select
                          disabled={!settings.enableSound}
                          value={settings.notificationSound}
                          onChange={(e) => {
                            updateField("notificationSound", e.target.value);
                            playNotificationSoundPreview(e.target.value, settings.soundVolume);
                          }}
                          className="flex-1 px-3.5 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:opacity-50"
                        >
                          {SOUND_PRESETS.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.label}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          disabled={!settings.enableSound}
                          onClick={() => playNotificationSoundPreview(settings.notificationSound, settings.soundVolume)}
                          className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-sm shadow-amber-500/20 transition-all shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          Test Sound
                        </button>
                      </div>
                    </div>

                    {/* Volume Slider */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Sound Volume</label>
                        <span className="text-xs font-bold text-amber-500">{settings.soundVolume}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        disabled={!settings.enableSound}
                        value={settings.soundVolume}
                        onChange={(e) => updateField("soundVolume", Number(e.target.value))}
                        className="w-full accent-amber-500 cursor-pointer disabled:opacity-50"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Delivery Channels & Quiet Hours */}
                <div className="xl:col-span-5 rounded-2xl border border-slate-200 dark:border-[#1e2330] bg-white dark:bg-[#10121a] p-5 shadow-sm space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#1c1f2b]">
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 rounded-lg bg-blue-500/10 text-blue-500">
                        <Bell className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Delivery Mode & Focus</h3>
                          <Tooltip content="Configures whether alerts pop up inside CRM dashboards, as OS browser pushes, or during quiet hours.">
                            <span className="text-slate-400 hover:text-blue-500 cursor-help transition-colors inline-flex">
                              <HelpCircle className="h-3 w-3" />
                            </span>
                          </Tooltip>
                        </div>
                        <p className="text-[11px] text-slate-400">Desktop push, in-app alerts, and quiet hours.</p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {/* Delivery Mode options */}
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Alert Dispatch Scope</label>
                      <select
                        value={settings.deliveryMode}
                        onChange={(e) => updateField("deliveryMode", e.target.value as any)}
                        className="w-full px-3.5 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      >
                        <option value="BOTH">Both Dashboard & System Notifications (Recommended)</option>
                        <option value="DASHBOARD_ONLY">Dashboard In-App Toasts Only</option>
                        <option value="SYSTEM_ONLY">System / Browser Push Only</option>
                      </select>
                    </div>

                    {/* System Push toggle */}
                    <div className="flex items-center justify-between pt-1">
                      <div>
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200">Browser Push Alerts</div>
                        <div className="text-[10px] text-slate-400">Receive alerts even when browser tab is minimized</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (!settings.enableSystemPush && typeof window !== "undefined" && "Notification" in window) {
                            Notification.requestPermission();
                          }
                          updateField("enableSystemPush", !settings.enableSystemPush);
                        }}
                        className={`h-6 w-11 rounded-full p-1 transition-colors ${
                          settings.enableSystemPush ? "bg-amber-500" : "bg-slate-300 dark:bg-slate-700"
                        }`}
                      >
                        <div
                          className={`h-4 w-4 rounded-full bg-white transition-transform ${
                            settings.enableSystemPush ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>

                    {/* In-app Dashboard Toast toggle */}
                    <div className="flex items-center justify-between pt-1">
                      <div>
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200">Dashboard In-App Toast</div>
                        <div className="text-[10px] text-slate-400">Show floating animated alert pill inside CRM</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateField("enableDashboardToast", !settings.enableDashboardToast)}
                        className={`h-6 w-11 rounded-full p-1 transition-colors ${
                          settings.enableDashboardToast ? "bg-amber-500" : "bg-slate-300 dark:bg-slate-700"
                        }`}
                      >
                        <div
                          className={`h-4 w-4 rounded-full bg-white transition-transform ${
                            settings.enableDashboardToast ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>

                    {/* Auto Dismiss Seconds */}
                    <div className="space-y-1 pt-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Toast Auto-Dismiss Time
                      </label>
                      <select
                        value={settings.autoDismissSeconds}
                        onChange={(e) => updateField("autoDismissSeconds", Number(e.target.value))}
                        className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
                      >
                        <option value={3}>3 Seconds</option>
                        <option value={5}>5 Seconds (Default)</option>
                        <option value={10}>10 Seconds</option>
                        <option value={0}>Persistent (Manual Dismiss Only)</option>
                      </select>
                    </div>

                    {/* Quiet Hours (Do Not Disturb) */}
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#13151f] space-y-2 mt-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Moon className="h-4 w-4 text-indigo-500" />
                          <div>
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">Quiet Hours (DND)</span>
                            <span className="text-[10px] text-slate-400 block">Mutes audible sounds & pushes during night</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => updateField("quietHoursEnabled", !settings.quietHoursEnabled)}
                          className={`h-5 w-9 rounded-full p-0.5 transition-colors ${
                            settings.quietHoursEnabled ? "bg-indigo-500" : "bg-slate-300 dark:bg-slate-700"
                          }`}
                        >
                          <div
                            className={`h-4 w-4 rounded-full bg-white transition-transform ${
                              settings.quietHoursEnabled ? "translate-x-4" : "translate-x-0"
                            }`}
                          />
                        </button>
                      </div>

                      {settings.quietHoursEnabled && (
                        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/50 dark:border-slate-800/50 animate-in fade-in">
                          <div className="space-y-0.5">
                            <label className="text-[10px] font-semibold text-slate-500">Starts At</label>
                            <input
                              type="time"
                              value={settings.quietHoursStart || "22:00"}
                              onChange={(e) => updateField("quietHoursStart", e.target.value)}
                              className="w-full px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1a1d2b] text-slate-900 dark:text-white"
                            />
                          </div>
                          <div className="space-y-0.5">
                            <label className="text-[10px] font-semibold text-slate-500">Ends At</label>
                            <input
                              type="time"
                              value={settings.quietHoursEnd || "07:00"}
                              onChange={(e) => updateField("quietHoursEnd", e.target.value)}
                              className="w-full px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1a1d2b] text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 2: Document Expiry Alert Cadence (Centralized 6-Tier Engine) */}
              <div id="expiry-cadence-section" className="rounded-2xl border border-slate-200 dark:border-[#1e2330] bg-white dark:bg-[#10121a] p-6 shadow-sm space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 dark:border-[#1c1f2b] gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-500">
                      <Timer className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                          Document Expiry & Compliance Alert Cadence
                        </h3>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                          6-TIER SCHEDULE
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Configure automated multi-tier alert checkpoints triggered prior to and after document expiration dates.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Top Row: Dynamic Rules Notice + Cadence Timeline Preview */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                  {/* Informational Notice Box on Document Creation Schedule */}
                  <div className="lg:col-span-7 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-3">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-[11px]">Dynamic Expiry Notification Rules</span>
                        <Tooltip content="Preserves consistency: changing alert days will only affect newly saved documents, preventing unexpected alerts on legacy records.">
                          <span className="text-amber-600 dark:text-amber-400 hover:text-amber-700 cursor-help transition-colors inline-flex">
                            <HelpCircle className="h-3 w-3" />
                          </span>
                        </Tooltip>
                      </div>
                      <p className="text-[10px] opacity-90 leading-relaxed">
                        When a document is added and saved with an expiry date, it automatically locks in the organization’s active pre/post alert schedule. Subsequent changes to this configuration strictly apply to newly created documents; older documents safely retain their original notification timeline.
                      </p>
                    </div>
                  </div>

                  {/* Alert Cadence Timeline Preview */}
                  <div className="lg:col-span-5 p-3.5 rounded-xl bg-slate-50 dark:bg-[#151722] border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      <span className="flex items-center gap-1.5">
                        <span>Timeline Cadence Preview</span>
                        <Tooltip content="Live visualization of active warning checkpoints before and after document expiry.">
                          <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                            <HelpCircle className="h-3 w-3" />
                          </span>
                        </Tooltip>
                      </span>
                      <span className="text-[10px] text-indigo-500 font-semibold lowercase">
                        {((settings.preAlert1Enabled ? 1 : 0) + (settings.preAlert2Enabled ? 1 : 0) + (settings.preAlert3Enabled ? 1 : 0))} pre / {((settings.postAlert1Enabled ? 1 : 0) + (settings.postAlert2Enabled ? 1 : 0) + (settings.postAlert3Enabled ? 1 : 0))} post active
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1 text-xs font-semibold py-1">
                      {settings.preAlert1Enabled && (
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 border border-blue-200 dark:border-blue-900/40 text-[11px]">
                          -{settings.preAlert1Days ?? 7}d
                        </span>
                      )}
                      {settings.preAlert1Enabled && (settings.preAlert2Enabled || settings.preAlert3Enabled) && (
                        <ArrowRight className="h-3 w-3 text-slate-400" />
                      )}
                      {settings.preAlert2Enabled && (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900/40 text-[11px]">
                          -{settings.preAlert2Days ?? 3}d
                        </span>
                      )}
                      {settings.preAlert2Enabled && settings.preAlert3Enabled && (
                        <ArrowRight className="h-3 w-3 text-slate-400" />
                      )}
                      {settings.preAlert3Enabled && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-300 border border-amber-200 dark:border-amber-900/40 text-[11px]">
                          -{settings.preAlert3Days ?? 1}d
                        </span>
                      )}
                      <ArrowRight className="h-3 w-3 text-red-500" />
                      <span className="px-2 py-0.5 rounded-md bg-red-600 text-white font-bold text-[11px] shadow-sm">
                        EXPIRY
                      </span>
                      <ArrowRight className="h-3 w-3 text-red-500" />
                      {settings.postAlert1Enabled && (
                        <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-900/40 text-[11px]">
                          +{settings.postAlert1Days ?? 1}d
                        </span>
                      )}
                      {settings.postAlert1Enabled && (settings.postAlert2Enabled || settings.postAlert3Enabled) && (
                        <ArrowRight className="h-3 w-3 text-slate-400" />
                      )}
                      {settings.postAlert2Enabled && (
                        <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-900/40 text-[11px]">
                          +{settings.postAlert2Days ?? 3}d
                        </span>
                      )}
                      {settings.postAlert2Enabled && settings.postAlert3Enabled && (
                        <ArrowRight className="h-3 w-3 text-slate-400" />
                      )}
                      {settings.postAlert3Enabled && (
                        <span className="px-2 py-0.5 rounded-md bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/40 text-[11px]">
                          +{settings.postAlert3Days ?? 7}d
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Bottom Section: Side-by-Side 2 Columns (Pre-Alerts Left, Post-Alerts Right) */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {/* SECTION A: PRE-ALERT NOTIFICATIONS (3 Pre-Alerts) */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-blue-500" />
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          Pre-Alert Notifications (Before Expiry Date)
                        </span>
                        <Tooltip content="Early warning reminders dispatched prior to document expiration to ensure renewal in advance.">
                          <span className="text-slate-400 hover:text-blue-500 cursor-help transition-colors inline-flex">
                            <HelpCircle className="h-3 w-3" />
                          </span>
                        </Tooltip>
                      </div>
                      <span className="text-[10px] text-slate-400 font-medium">Early Warning Cadence</span>
                    </div>

                    {/* Pre-Alert 1 */}
                    <div className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#13151f]">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            Pre-Alert 1 (Advance Notice)
                          </span>
                          <Tooltip content="Primary advance notification sent days or weeks ahead to start the document renewal process.">
                            <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                              <HelpCircle className="h-3 w-3" />
                            </span>
                          </Tooltip>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Trigger early notification before expiry date
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <select
                          disabled={!settings.preAlert1Enabled}
                          value={settings.preAlert1Days ?? 7}
                          onChange={(e) => updateField("preAlert1Days", Number(e.target.value))}
                          className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1a1d2b] text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500 disabled:opacity-50"
                        >
                          {[1, 2, 3, 5, 7, 10, 14, 15, 21, 30, 45, 60, 90].map((days) => (
                            <option key={days} value={days}>
                              {days} {days === 1 ? "day" : "days"} before
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => updateField("preAlert1Enabled", !settings.preAlert1Enabled)}
                          className={`h-5 w-9 rounded-full p-0.5 transition-colors ${
                            settings.preAlert1Enabled ? "bg-amber-500" : "bg-slate-300 dark:bg-slate-700"
                          }`}
                        >
                          <div
                            className={`h-4 w-4 rounded-full bg-white transition-transform ${
                              settings.preAlert1Enabled ? "translate-x-4" : "translate-x-0"
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Pre-Alert 2 */}
                    <div className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#13151f]">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            Pre-Alert 2 (Reminder Notice)
                          </span>
                          <Tooltip content="Follow-up reminder sent closer to the expiration date to confirm renewal submission.">
                            <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                              <HelpCircle className="h-3 w-3" />
                            </span>
                          </Tooltip>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Mid-term reminder to confirm renewal status
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <select
                          disabled={!settings.preAlert2Enabled}
                          value={settings.preAlert2Days ?? 3}
                          onChange={(e) => updateField("preAlert2Days", Number(e.target.value))}
                          className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1a1d2b] text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500 disabled:opacity-50"
                        >
                          {[1, 2, 3, 5, 7, 10, 14, 15, 21, 30, 45, 60, 90].map((days) => (
                            <option key={days} value={days}>
                              {days} {days === 1 ? "day" : "days"} before
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => updateField("preAlert2Enabled", !settings.preAlert2Enabled)}
                          className={`h-5 w-9 rounded-full p-0.5 transition-colors ${
                            settings.preAlert2Enabled ? "bg-amber-500" : "bg-slate-300 dark:bg-slate-700"
                          }`}
                        >
                          <div
                            className={`h-4 w-4 rounded-full bg-white transition-transform ${
                              settings.preAlert2Enabled ? "translate-x-4" : "translate-x-0"
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Pre-Alert 3 */}
                    <div className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#13151f]">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            Pre-Alert 3 (Final Urgent Notice)
                          </span>
                          <Tooltip content="Urgent 24-48h warning before the document officially lapses to avoid legal non-compliance.">
                            <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                              <HelpCircle className="h-3 w-3" />
                            </span>
                          </Tooltip>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Urgent final alert 24-48 hours before expiration
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <select
                          disabled={!settings.preAlert3Enabled}
                          value={settings.preAlert3Days ?? 1}
                          onChange={(e) => updateField("preAlert3Days", Number(e.target.value))}
                          className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1a1d2b] text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500 disabled:opacity-50"
                        >
                          {[1, 2, 3, 5, 7, 10, 14, 15, 21, 30, 45, 60, 90].map((days) => (
                            <option key={days} value={days}>
                              {days} {days === 1 ? "day" : "days"} before
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => updateField("preAlert3Enabled", !settings.preAlert3Enabled)}
                          className={`h-5 w-9 rounded-full p-0.5 transition-colors ${
                            settings.preAlert3Enabled ? "bg-amber-500" : "bg-slate-300 dark:bg-slate-700"
                          }`}
                        >
                          <div
                            className={`h-4 w-4 rounded-full bg-white transition-transform ${
                              settings.preAlert3Enabled ? "translate-x-4" : "translate-x-0"
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* SECTION B: POST-ALERT NOTIFICATIONS (3 Post-Alerts) */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-red-500" />
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          Post-Alert Notifications (After Expiry Date / Overdue)
                        </span>
                        <Tooltip content="Escalated overdue alerts sent subsequent to expiry date until resolved or replaced with renewed document.">
                          <span className="text-slate-400 hover:text-red-500 cursor-help transition-colors inline-flex">
                            <HelpCircle className="h-3 w-3" />
                          </span>
                        </Tooltip>
                      </div>
                      <span className="text-[10px] text-slate-400 font-medium">Overdue Recovery Cadence</span>
                    </div>

                    {/* Post-Alert 1 */}
                    <div className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#13151f]">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            Post-Alert 1 (Immediate Overdue - Next Day)
                          </span>
                          <Tooltip content="Triggers on the very next morning following document expiration.">
                            <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                              <HelpCircle className="h-3 w-3" />
                            </span>
                          </Tooltip>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Alerts immediately the day after expiry has occurred
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <select
                          disabled={!settings.postAlert1Enabled}
                          value={settings.postAlert1Days ?? 1}
                          onChange={(e) => updateField("postAlert1Days", Number(e.target.value))}
                          className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1a1d2b] text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500 disabled:opacity-50"
                        >
                          {[1, 2, 3, 5, 7, 10, 14, 15, 21, 30].map((days) => (
                            <option key={days} value={days}>
                              {days} {days === 1 ? "day" : "days"} after
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => updateField("postAlert1Enabled", !settings.postAlert1Enabled)}
                          className={`h-5 w-9 rounded-full p-0.5 transition-colors ${
                            settings.postAlert1Enabled ? "bg-amber-500" : "bg-slate-300 dark:bg-slate-700"
                          }`}
                        >
                          <div
                            className={`h-4 w-4 rounded-full bg-white transition-transform ${
                              settings.postAlert1Enabled ? "translate-x-4" : "translate-x-0"
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Post-Alert 2 */}
                    <div className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#13151f]">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            Post-Alert 2 (Escalated Overdue Notice)
                          </span>
                          <Tooltip content="Second overdue escalation for documents that have remained expired without renewal.">
                            <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                              <HelpCircle className="h-3 w-3" />
                            </span>
                          </Tooltip>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Second overdue notice for ongoing expiration
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <select
                          disabled={!settings.postAlert2Enabled}
                          value={settings.postAlert2Days ?? 3}
                          onChange={(e) => updateField("postAlert2Days", Number(e.target.value))}
                          className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1a1d2b] text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500 disabled:opacity-50"
                        >
                          {[1, 2, 3, 5, 7, 10, 14, 15, 21, 30].map((days) => (
                            <option key={days} value={days}>
                              {days} {days === 1 ? "day" : "days"} after
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => updateField("postAlert2Enabled", !settings.postAlert2Enabled)}
                          className={`h-5 w-9 rounded-full p-0.5 transition-colors ${
                            settings.postAlert2Enabled ? "bg-amber-500" : "bg-slate-300 dark:bg-slate-700"
                          }`}
                        >
                          <div
                            className={`h-4 w-4 rounded-full bg-white transition-transform ${
                              settings.postAlert2Enabled ? "translate-x-4" : "translate-x-0"
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Post-Alert 3 */}
                    <div className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#13151f]">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            Post-Alert 3 (Critical Compliance Breach)
                          </span>
                          <Tooltip content="Critical escalation alert sent to SuperAdmins for severe expiration breaches.">
                            <span className="text-slate-400 hover:text-amber-500 cursor-help transition-colors inline-flex">
                              <HelpCircle className="h-3 w-3" />
                            </span>
                          </Tooltip>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Critical alert for high-risk non-compliant documents
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <select
                          disabled={!settings.postAlert3Enabled}
                          value={settings.postAlert3Days ?? 7}
                          onChange={(e) => updateField("postAlert3Days", Number(e.target.value))}
                          className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1a1d2b] text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500 disabled:opacity-50"
                        >
                          {[1, 2, 3, 5, 7, 10, 14, 15, 21, 30].map((days) => (
                            <option key={days} value={days}>
                              {days} {days === 1 ? "day" : "days"} after
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => updateField("postAlert3Enabled", !settings.postAlert3Enabled)}
                          className={`h-5 w-9 rounded-full p-0.5 transition-colors ${
                            settings.postAlert3Enabled ? "bg-amber-500" : "bg-slate-300 dark:bg-slate-700"
                          }`}
                        >
                          <div
                            className={`h-4 w-4 rounded-full bg-white transition-transform ${
                              settings.postAlert3Enabled ? "translate-x-4" : "translate-x-0"
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Unified WhatsApp Business Cloud API & Compliance Engine */}
              {scope === "ORGANISATION" && (
                <div className="pt-2">
                  <WhatsAppCloudApiHub
                    organisationId={orgId}
                    orgSubdomain={orgSubdomain}
                    enableWhatsAppAlerts={settings.enableWhatsAppAlerts}
                    onToggleWhatsAppAlerts={() => updateField("enableWhatsAppAlerts", !settings.enableWhatsAppAlerts)}
                    primaryPhone={settings.primaryWhatsAppNumber}
                    onUpdatePrimaryPhone={(phone) => updateField("primaryWhatsAppNumber", phone)}
                    secondaryWhatsAppNumbers={settings.secondaryWhatsAppNumbers as string[]}
                    onAddSecondaryPhone={(phone) => {
                      const current = Array.isArray(settings.secondaryWhatsAppNumbers)
                        ? (settings.secondaryWhatsAppNumbers as string[])
                        : [];
                      if (!current.includes(phone)) {
                        updateField("secondaryWhatsAppNumbers", [...current, phone]);
                      }
                    }}
                    onRemoveSecondaryPhone={handleRemoveSecondaryPhone}
                    documentGroupingMode={settings.documentGroupingMode || "PER_DOCUMENT"}
                    onUpdateGroupingMode={(mode) => updateField("documentGroupingMode", mode)}
                  />
                </div>
              )}

              {/* Row 3: Email Notifications & Task Operations (2 Columns) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* 1. Email Notifications Hub */}
                <div className="rounded-2xl border border-slate-200 dark:border-[#1e2330] bg-white dark:bg-[#10121a] p-5 shadow-sm space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#1c1f2b]">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded-lg bg-sky-500/10 text-sky-500">
                        <Mail className="h-4 w-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                          Email Notifications Hub
                        </h4>
                        <p className="text-[11px] text-slate-400">Automated daily renewal digests & compliance breaches.</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateField("enableEmailAlerts", !settings.enableEmailAlerts)}
                      className={`h-6 w-11 rounded-full p-1 transition-colors ${
                        settings.enableEmailAlerts ? "bg-sky-500" : "bg-slate-300 dark:bg-slate-700"
                      }`}
                    >
                      <div
                        className={`h-4 w-4 rounded-full bg-white transition-transform ${
                          settings.enableEmailAlerts ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                        <span>Notification Recipient & Sender Email</span>
                        <span className="text-[10px] text-slate-400">SMTP / Resend integration</span>
                      </label>
                      <input
                        type="email"
                        disabled={!settings.enableEmailAlerts}
                        value={settings.notificationEmail || ""}
                        onChange={(e) => updateField("notificationEmail", e.target.value)}
                        placeholder="alerts@investfirst.ae"
                        className="w-full px-3.5 py-2 text-xs font-mono font-bold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:opacity-50"
                      />
                      <p className="text-[10px] text-slate-400">
                        Automated compliance digests, overdue notices, and system alerts are routed through this mailbox.
                      </p>
                    </div>

                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#13151f] space-y-1">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">Automated Daily Compliance Digest</span>
                      <p className="text-[10px] text-slate-400 leading-relaxed">
                        Summarizes all documents expiring within 7, 3, and 1 days, delivered at 08:00 AM in the organization’s timezone ({settings.timezone || "Asia/Dubai"}).
                      </p>
                    </div>
                  </div>
                </div>

                {/* 2. Task & Operational Events */}
                <div className="rounded-2xl border border-slate-200 dark:border-[#1e2330] bg-white dark:bg-[#10121a] p-5 shadow-sm space-y-4">
                  <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-[#1c1f2b]">
                    <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-500">
                      <CheckSquare className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">Task & Operational Notifications</h3>
                      <p className="text-[11px] text-slate-400">Configure email and dashboard alerts for tasks and workflow events.</p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {/* Task Auto-Assignment Alerts */}
                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#13151f] flex items-center justify-between">
                      <div>
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200">Task Assignment Alerts</div>
                        <div className="text-[10px] text-slate-400">Notify assigned team members via email when a task is created or re-assigned</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateField("enableTaskEmailNotifications", !settings.enableTaskEmailNotifications)}
                        className={`h-6 w-11 rounded-full p-1 transition-colors ${
                          settings.enableTaskEmailNotifications ? "bg-indigo-500" : "bg-slate-300 dark:bg-slate-700"
                        }`}
                      >
                        <div
                          className={`h-4 w-4 rounded-full bg-white transition-transform ${
                            settings.enableTaskEmailNotifications ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>

                    {/* Show Overdue Tasks on Dashboard */}
                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#13151f] flex items-center justify-between">
                      <div>
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200">Overdue Task Badges</div>
                        <div className="text-[10px] text-slate-400">Display overdue task notifications and warning banners on main dashboard</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateField("showOverdueTasksOnDashboard", !settings.showOverdueTasksOnDashboard)}
                        className={`h-6 w-11 rounded-full p-1 transition-colors ${
                          settings.showOverdueTasksOnDashboard ? "bg-indigo-500" : "bg-slate-300 dark:bg-slate-700"
                        }`}
                      >
                        <div
                          className={`h-4 w-4 rounded-full bg-white transition-transform ${
                            settings.showOverdueTasksOnDashboard ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 4: SECURITY & ISOLATION                                               */}
          {/* ========================================================================= */}
          {activeCategory === "security" && (
            <div className="rounded-2xl border border-slate-200 dark:border-[#1e2330] bg-white dark:bg-[#10121a] p-6 shadow-sm space-y-6">
              <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 dark:border-[#1c1f2b]">
                <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-500">
                  <Shield className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Multi-Tenant Isolation & Security
                  </h3>
                  <p className="text-xs text-slate-400">
                    Enterprise tenancy boundaries, cryptographic session enforcement and audit logging.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-slate-200 dark:border-[#222636] bg-slate-50/50 dark:bg-[#13151f] space-y-2">
                  <div className="text-xs font-bold text-emerald-500 flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4" />
                    Row-Level Tenant Isolation
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    All organization queries are strictly scoped by <code className="text-amber-500 font-mono text-[11px]">organisation_id</code>. Superadmins cannot read or write data of other tenants.
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-[#222636] bg-slate-50/50 dark:bg-[#13151f] space-y-2">
                  <div className="text-xs font-bold text-sky-500 flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4" />
                    Dynamic Branding Scoping
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Changes made by Platform Owners affect platform defaults. Changes made by Organization Superadmins remain strictly scoped to their individual workspace.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Change Logo Modal Dialog */}
      {showLogoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-[#222636] bg-white dark:bg-[#12141c] p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Update {isPlatform ? "Platform" : "Organisation"} Logo
              </h3>
              <button
                type="button"
                onClick={() => setShowLogoModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Option A: Image URL */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Image Web URL</label>
                <input
                  type="text"
                  value={logoInputUrl}
                  onChange={(e) => setLogoInputUrl(e.target.value)}
                  placeholder="https://example.com/logo.png"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* Option B: Upload file */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Or Upload Image File</label>
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleLogoFileUpload}
                  className="w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-amber-500 file:text-slate-950 file:font-bold hover:file:brightness-110 cursor-pointer"
                />
              </div>

              {/* Preset Logos */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Quick Demo Presets</label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      updateField("logo", "/ibh-logo.png");
                      setShowLogoModal(false);
                    }}
                    className="flex-1 p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-500 text-xs font-bold text-center"
                  >
                    IBH Platform Logo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateField("logo", "/dubai_skyline.jpg");
                      setShowLogoModal(false);
                    }}
                    className="flex-1 p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-500 text-xs font-bold text-center"
                  >
                    Burj Corporate
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowLogoModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (logoInputUrl.trim()) {
                    updateField("logo", logoInputUrl.trim());
                  }
                  setShowLogoModal(false);
                }}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors"
              >
                Apply Logo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Raise Domain Request Token Modal */}
      {!isPlatform && showDomainTokenModal && (
        <RaiseTokenModal
          isOpen={showDomainTokenModal}
          onClose={() => setShowDomainTokenModal(false)}
          orgSubdomain={orgSubdomain}
          orgName={initialOrgName || settings?.displayName || orgSubdomain}
          initialCategory="DOMAIN_CHANGE"
          initialCurrentDomain={settings?.websiteUrl || `${orgSubdomain}.bfdesk.com`}
          onTokenCreated={() => refreshDomainStatus()}
        />
      )}

      {/* Active Token Conversation Thread Modal */}
      {activeTokenModalId && (
        <TokenDetailModal
          isOpen={Boolean(activeTokenModalId)}
          onClose={() => setActiveTokenModalId(null)}
          tokenId={activeTokenModalId}
          isPlatformOwner={isPlatform}
          onStatusChanged={() => refreshDomainStatus()}
        />
      )}
    </div>
  );
}
