import { prisma } from "../../database/index.js";
import { resolveOrganisationId } from "../document/document.service.js";
import { sendWhatsAppTemplateMessage, normalizeWhatsAppNumber } from "./whatsapp.service.js";
import { emitOrgSync } from "../realtime/realtime.service.js";

function formatDocType(rawType?: string | null, name?: string | null): string {
  if (!rawType) return "Document";
  const lowerName = (name || "").toLowerCase();

  if (rawType === "TRADE_LICENSE") return "Trade License";
  if (rawType === "VISA" && (lowerName.includes("residence") || lowerName.includes("investor"))) return "Residence Visa";
  if (rawType === "VISA") return "Employment Visa";
  if (rawType === "LABOUR_ESTABLISHMENT_CARD") return "Establishment Card";
  if (rawType === "COMMERCIAL_PERMIT") return "Activity Permit";
  if (rawType === "EMIRATES_ID") return "Emirates ID";
  if (rawType === "TENANCY_CONTRACT") return "Tenancy Contract";
  if (rawType === "TAX_REGISTRATION_CERTIFICATE") return "Tax Registration Certificate";
  if (rawType === "MEMORANDUM_OF_ASSOCIATION") return "Memorandum of Association";

  return rawType.replace(/_/g, " ");
}

/**
 * Executes a full document expiry scan for an organisation (or all organisations).
 * Emits in-app SystemNotifications AND prepares WhatsApp outbox entries atomically.
 */
export async function runDailyDocumentExpiryCheck(targetOrgId?: string) {
  const resolvedId = targetOrgId ? await resolveOrganisationId(targetOrgId) : null;
  const orgWhere = resolvedId
    ? { id: resolvedId }
    : targetOrgId
    ? { OR: [{ id: targetOrgId }, { subdomain: targetOrgId }] }
    : { status: "ACTIVE" as const };
  const organisations = await prisma.organisation.findMany({
    where: orgWhere,
    include: {
      setting: true,
      notificationConfig: true,
      whatsappAccount: true,
    },
  });

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  let totalScanned = 0;
  let totalAlertsGenerated = 0;

  for (const org of organisations) {
    const setting = org.setting;
    const preAlert1Days = setting?.preAlert1Days ?? 7;
    const preAlert1Enabled = setting?.preAlert1Enabled ?? true;
    const preAlert2Days = setting?.preAlert2Days ?? 3;
    const preAlert2Enabled = setting?.preAlert2Enabled ?? true;
    const preAlert3Days = setting?.preAlert3Days ?? 1;
    const preAlert3Enabled = setting?.preAlert3Enabled ?? true;
    const remindExpiredToday = setting?.remindExpiredToday ?? true;
    const postAlert1Days = setting?.postAlert1Days ?? 1;
    const postAlert1Enabled = setting?.postAlert1Enabled ?? true;
    const postAlert2Days = setting?.postAlert2Days ?? 3;
    const postAlert2Enabled = setting?.postAlert2Enabled ?? true;
    const postAlert3Days = setting?.postAlert3Days ?? 7;
    const postAlert3Enabled = setting?.postAlert3Enabled ?? true;

    // Active alert thresholds for pre-expiry, on-day expiry, and post-expiry overdue reminders
    const activeThresholds: { days: number; stage: any }[] = [];
    if (preAlert1Enabled) activeThresholds.push({ days: preAlert1Days, stage: "SEVEN_DAYS" });
    if (preAlert2Enabled) activeThresholds.push({ days: preAlert2Days, stage: "THREE_DAYS" });
    if (preAlert3Enabled) activeThresholds.push({ days: preAlert3Days, stage: "ONE_DAY" });
    if (remindExpiredToday) activeThresholds.push({ days: 0, stage: "EXPIRED_TODAY" });
    if (postAlert1Enabled && postAlert1Days > 0) activeThresholds.push({ days: -postAlert1Days, stage: "POST_ONE_DAY" });
    if (postAlert2Enabled && postAlert2Days > 0) activeThresholds.push({ days: -postAlert2Days, stage: "POST_THREE_DAYS" });
    if (postAlert3Enabled && postAlert3Days > 0) activeThresholds.push({ days: -postAlert3Days, stage: "POST_SEVEN_DAYS" });

    // Fetch active documents for this organisation
    const documents = await prisma.document.findMany({
      where: {
        organisationId: org.id,
        expiryDate: { not: null },
        status: { notIn: ["ARCHIVED", "DRAFT"] },
      },
      include: {
        client: true,
      },
    });

    totalScanned += documents.length;

    for (const doc of documents) {
      if (!doc.expiryDate) continue;

      const expDate = new Date(doc.expiryDate);
      const expDateStart = new Date(expDate.getFullYear(), expDate.getMonth(), expDate.getDate());
      const diffMs = expDateStart.getTime() - todayStart.getTime();
      const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

      const matchedThreshold = activeThresholds.find((t) => t.days === diffDays);
      if (!matchedThreshold) continue;

      // Idempotency check: has the scheduler already created an alert today for this doc & stage?
      const alreadyCreatedToday = await prisma.documentNotification.findFirst({
        where: {
          organisationId: org.id,
          documentId: doc.id,
          stage: matchedThreshold.stage,
          templateName: "document_expiry_alert_v1",
          createdAt: { gte: todayStart },
        },
      });

      if (alreadyCreatedToday) {
        continue;
      }

      const client = doc.client;
      const clientName = client?.contactPerson || client?.companyName || doc.assignedPerson || "Valued Client";
      const docTypeLabel = formatDocType(doc.documentType, doc.documentName);
      const docReference = doc.description || doc.documentName || doc.id.slice(0, 8);
      const formattedDate = expDate.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });

      const overdueDays = Math.abs(diffDays);
      const daysLabel =
        diffDays === 0
          ? "expires today"
          : diffDays === 1
          ? "expires tomorrow"
          : diffDays > 1
          ? `expires in ${diffDays} days`
          : `expired ${overdueDays} ${overdueDays === 1 ? "day" : "days"} ago`;

      // 1. In-App System Notification for internal officials & staff (ALWAYS created)
      await prisma.systemNotification.create({
        data: {
          organisationId: org.id,
          title: `Document Alert: ${docTypeLabel} (${clientName})`,
          message: `${clientName}'s ${docTypeLabel} (Ref: ${docReference}) ${daysLabel} on ${formattedDate}. Please verify renewal status.`,
          type: "DOCUMENT_EXPIRY",
          referenceId: doc.id,
          isRead: false,
        },
      });

      // 2. WhatsApp Notification Outbox Entry (Client Pre-Alert & Overdue Alert)
      const recipientPhone = client?.whatsappNumber || client?.phoneNumber;
      const shouldSendWhatsApp =
        Boolean(recipientPhone) &&
        (client?.whatsappOptIn ?? true) &&
        (setting?.enableWhatsAppAlerts ?? true);

      if (shouldSendWhatsApp && recipientPhone) {
        const cleanRecipient = normalizeWhatsAppNumber(recipientPhone);
        const orgDisplayName = setting?.displayName || org.companyName || "Invest First Business Platform";
        const staffPhone = setting?.supportPhone || "+971 50 123 4567";

        const outboxMessage =
          diffDays === 0
            ? `Hello ${clientName},\n\nYour ${docTypeLabel} (Ref: ${docReference}) expires today (${formattedDate}). Please contact ${orgDisplayName} at ${staffPhone} for immediate renewal.\n\nThank you.`
            : diffDays < 0
            ? `Hello ${clientName},\n\nURGENT: Your ${docTypeLabel} (Ref: ${docReference}) expired on ${formattedDate} (${overdueDays} ${overdueDays === 1 ? "day" : "days"} overdue).\n\nPlease contact ${orgDisplayName} (${staffPhone}) immediately to avoid penalties.\n\nThank you.`
            : `Hello ${clientName},\n\nYour ${docTypeLabel} (Ref: ${docReference}) is scheduled to expire on ${formattedDate} (${diffDays} days remaining).\n\nPlease prepare renewal documents or contact ${orgDisplayName} (${staffPhone}) for assistance.\n\nThank you.`;

        await prisma.documentNotification.create({
          data: {
            organisationId: org.id,
            documentId: doc.id,
            daysBeforeExpiry: diffDays,
            stage: matchedThreshold.stage,
            channel: "WHATSAPP",
            recipient: cleanRecipient,
            title: diffDays <= 0 ? `Expired Notice: ${docTypeLabel}` : `Expiry Notice: ${docTypeLabel}`,
            message: outboxMessage,
            status: "PENDING",
            scheduledFor: now,
            templateName: "document_expiry_alert_v1",
            createdAt: now,
          },
        });

        totalAlertsGenerated++;
      }
    }

    // Process pending WhatsApp outbox for this organisation
    await dispatchPendingWhatsAppOutbox(org.id).catch((err) => {
      console.warn(`[dispatchPendingWhatsAppOutbox] Org ${org.id} error:`, err);
    });
  }

  if (totalAlertsGenerated > 0) {
    for (const org of organisations) {
      await emitOrgSync(org.id, ["notifications", "documents", "dashboard"]);
    }
  }

  return {
    scannedDocuments: totalScanned,
    alertsGenerated: totalAlertsGenerated,
  };
}

/**
 * Dispatches pending WhatsApp notifications from the outbox via Meta Cloud API.
 */
export async function dispatchPendingWhatsAppOutbox(organisationId?: string) {
  const where: any = {
    status: "PENDING",
    channel: "WHATSAPP",
    templateName: { not: null },
    scheduledFor: { lte: new Date() },
    attemptCount: { lt: 3 },
  };

  if (organisationId) {
    where.organisationId = organisationId;
  }

  const pendingNotifications = await prisma.documentNotification.findMany({
    where,
    include: {
      organisation: {
        include: {
          setting: true,
          whatsappAccount: true,
        },
      },
      document: {
        include: {
          client: true,
        },
      },
    },
    take: 50, // Batch limit per cycle
    orderBy: { scheduledFor: "asc" },
  });

  if (pendingNotifications.length === 0) return { dispatched: 0 };

  let count = 0;

  for (const notif of pendingNotifications) {
    const org = notif.organisation;
    const account = org.whatsappAccount;

    // If Cloud API credentials are not set up or inactive, keep as pending
    if (!account || !account.isActive || !account.encryptedAccessToken || !account.phoneNumberId) {
      continue;
    }

    const doc = notif.document;
    const client = doc?.client;
    const clientName = client?.contactPerson || client?.companyName || doc?.assignedPerson || "Valued Client";
    const orgName = org.setting?.displayName || org.companyName || "Our Organization";
    const docTypeLabel = formatDocType(doc?.documentType, doc?.documentName);
    const docRef = doc?.description || doc?.documentName || notif.documentId.slice(0, 8);
    const expDate = doc?.expiryDate ? new Date(doc.expiryDate) : new Date();
    const formattedExpDate = expDate.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const staffPhone = org.setting?.supportPhone || "+971 50 123 4567";

    // Standard parameter set for template: {{1}}=Client, {{2}}=Org, {{3}}=DocType, {{4}}=Ref, {{5}}=ExpDate, {{6}}=Days, {{7}}=Phone
    const parameters = [
      clientName,
      orgName,
      docTypeLabel,
      docRef,
      formattedExpDate,
      String(Math.max(0, notif.daysBeforeExpiry)),
      staffPhone,
    ];

    await sendWhatsAppTemplateMessage({
      organisationId: org.id,
      recipientPhone: notif.recipient,
      templateName: notif.templateName || "document_expiry_alert_v1",
      languageCode: "en",
      parameters,
      documentNotificationId: notif.id,
    });

    count++;
  }

  return { dispatched: count };
}

let cronTimer: NodeJS.Timeout | null = null;

/**
 * Initializes background hourly timer to check expiry dates and process outbox.
 */
export function startExpiryCronScheduler() {
  if (cronTimer) return;

  // Run on start after 10 seconds
  setTimeout(() => {
    runDailyDocumentExpiryCheck().catch((err) => {
      console.warn("[startExpiryCronScheduler] Initial run error:", err);
    });
  }, 10000);

  // Then run every 60 minutes
  cronTimer = setInterval(() => {
    runDailyDocumentExpiryCheck().catch((err) => {
      console.warn("[startExpiryCronScheduler] Interval run error:", err);
    });
  }, 60 * 60 * 1000);

  console.log("   ➜ Expiry Scheduler: Active (Running hourly document scans)");
}

/**
 * Stops background scheduler.
 */
export function stopExpiryCronScheduler() {
  if (cronTimer) {
    clearInterval(cronTimer);
    cronTimer = null;
  }
}
