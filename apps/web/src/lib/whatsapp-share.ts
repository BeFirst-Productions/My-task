import type { ProformaInvoiceData } from "@/services/proforma.service";

export interface WhatsAppSenderContext {
  fullName?: string | null;
  username?: string | null;
  phoneNumber?: string | null;
  organisationName?: string | null;
}

export interface WhatsAppShareResult {
  ok: boolean;
  url: string;
  usedPhone: string | null;
  missingClientPhone: boolean;
}

/**
 * Normalizes a raw phone/WhatsApp string into clean E.164 digits without `+`
 * for `https://wa.me/{digits}`.
 */
export function normalizeWhatsAppDigits(raw?: string | null): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "");
  if (!digits) return null;

  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }
  // UAE local mobile convenience normalization (05XXXXXXXX / 5XXXXXXXX -> 9715XXXXXXXX)
  if (digits.startsWith("05") && digits.length === 10) {
    digits = "971" + digits.slice(1);
  } else if (digits.startsWith("5") && digits.length === 9) {
    digits = "971" + digits;
  }

  return digits.length >= 7 ? digits : null;
}

function formatCurrencyAmount(value: number | string | undefined | null, currency: string): string {
  const num = Number(value || 0);
  return `${currency} ${num.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatReadableDate(iso?: string | null): string {
  if (!iso) return new Date().toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" });
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

function formatProformaStatus(status?: string | null): string {
  switch (status) {
    case "ISSUED":
      return "Issued";
    case "CONVERTED_TO_WORK":
      return "Converted to Work Order";
    case "CANCELLED":
      return "Cancelled";
    case "DRAFT":
    default:
      return "Draft";
  }
}

/**
 * Dynamically builds a professional, structured WhatsApp message summarizing
 * a Proforma Invoice (number, client, services, totals, bank details, and sender).
 */
export function buildProformaWhatsAppMessage(
  proforma: ProformaInvoiceData,
  sender?: WhatsAppSenderContext | null
): string {
  const setting = proforma.organisation?.setting;
  const currency = proforma.currency?.trim() || "AED";
  const orgName =
    setting?.displayName?.trim() ||
    proforma.organisation?.companyName?.trim() ||
    sender?.organisationName?.trim() ||
    "";
  const orgAddress =
    setting?.companyAddress?.trim() ||
    proforma.organisation?.primaryLocation?.trim() ||
    "";
  const orgPhone = setting?.supportPhone?.trim() || "";
  const orgEmail = setting?.supportEmail?.trim() || "";

  const piNumber = proforma.proformaNumber?.trim() || proforma.invoiceNumber?.trim() || "";
  const clientCompany = proforma.client?.companyName?.trim() || "";
  const contactName = proforma.client?.contactPerson?.trim() || clientCompany;
  const clientNumber = proforma.client?.clientNumber?.trim() || "";
  const issueDate = proforma.createdAt ? formatReadableDate(proforma.createdAt) : "";
  const statusLabel = formatProformaStatus(proforma.status);

  const subTotal = Number(proforma.subTotal || 0);
  const commission = Number(proforma.totalCommission || 0);
  const vat = Number(proforma.vatAmount || 0);
  const grandTotal = Number(proforma.grandTotal || 0);

  const allServices = proforma.client?.services || [];
  const maxVisibleServices = 12;
  const visibleServices = allServices.slice(0, maxVisibleServices);
  const serviceLines = visibleServices
    .map((srv, idx) => {
      const title = srv.serviceItem?.name?.trim();
      if (!title) return null;
      const category = srv.serviceItem?.category?.name?.trim();
      const label = category ? `${title} (${category})` : title;
      return `${idx + 1}. ${label} — ${formatCurrencyAmount(srv.totalPrice, currency)}`;
    })
    .filter((line): line is string => Boolean(line));
  if (allServices.length > maxVisibleServices) {
    serviceLines.push(`...and ${allServices.length - maxVisibleServices} more service(s)`);
  }

  const bankDetails: string[] = [];
  if (setting?.invoiceBankName?.trim()) bankDetails.push(`• Bank Name: ${setting.invoiceBankName.trim()}`);
  if (setting?.invoiceBankAccountName?.trim()) bankDetails.push(`• Account Name: ${setting.invoiceBankAccountName.trim()}`);
  if (setting?.invoiceBankAccountNumber?.trim()) bankDetails.push(`• Account Number: ${setting.invoiceBankAccountNumber.trim()}`);
  if (setting?.invoiceBankIban?.trim()) bankDetails.push(`• IBAN: ${setting.invoiceBankIban.trim()}`);
  if (setting?.invoiceBankBranch?.trim()) bankDetails.push(`• Branch: ${setting.invoiceBankBranch.trim()}`);
  if (setting?.invoiceBankSwiftCode?.trim()) bankDetails.push(`• SWIFT Code: ${setting.invoiceBankSwiftCode.trim()}`);

  const senderName =
    sender?.fullName?.trim() ||
    sender?.username?.trim() ||
    proforma.generatedBy?.fullName?.trim() ||
    proforma.generatedBy?.username?.trim() ||
    "";

  const lines: string[] = [contactName ? `Hello ${contactName},` : "Hello,", ""];

  lines.push(
    orgName
      ? `Please find below the *Proforma Invoice* details from *${orgName}*:`
      : `Please find below your *Proforma Invoice* details:`
  );

  const detailLines: string[] = [];
  if (piNumber) detailLines.push(`• Proforma No: *${piNumber}*`);
  if (clientCompany || clientNumber) {
    const clientLabel = [clientCompany, clientNumber ? `(${clientNumber})` : ""].filter(Boolean).join(" ");
    detailLines.push(`• Client: ${clientLabel}`);
  }
  if (issueDate) detailLines.push(`• Issue Date: ${issueDate}`);
  if (proforma.status) detailLines.push(`• Status: ${statusLabel}`);

  if (detailLines.length > 0) {
    lines.push("", `*PROFORMA INVOICE DETAILS*`, ...detailLines);
  }

  if (serviceLines.length > 0) {
    lines.push("", `*SERVICES INCLUDED*`, ...serviceLines);
  }

  lines.push(
    "",
    `*PAYMENT SUMMARY*`,
    `• Subtotal: ${formatCurrencyAmount(subTotal, currency)}`
  );
  if (commission > 0) {
    lines.push(`• Service Commission: ${formatCurrencyAmount(commission, currency)}`);
  }
  if (vat > 0) {
    lines.push(`• VAT: ${formatCurrencyAmount(vat, currency)}`);
  }
  lines.push(`• *Grand Total: ${formatCurrencyAmount(grandTotal, currency)}*`);

  if (proforma.notes?.trim()) {
    const rawNote = proforma.notes.trim();
    const safeNote = rawNote.length > 260 ? `${rawNote.slice(0, 257)}...` : rawNote;
    lines.push("", `*Notes:* ${safeNote}`);
  }

  if (bankDetails.length > 0) {
    lines.push("", `*BANK REMITTANCE DETAILS*`, ...bankDetails);
  }

  const orgContactLines: string[] = [];
  if (orgAddress) orgContactLines.push(`• Address: ${orgAddress}`);
  if (orgPhone) orgContactLines.push(`• Phone: ${orgPhone}`);
  if (orgEmail) orgContactLines.push(`• Email: ${orgEmail}`);

  if (orgContactLines.length > 0) {
    lines.push("", orgName ? `*${orgName.toUpperCase()} CONTACT*` : `*CONTACT DETAILS*`, ...orgContactLines);
  }

  const senderPhone = sender?.phoneNumber?.trim();
  if (senderName) {
    const senderLine = senderPhone
      ? `Shared by: *${senderName}* (${senderPhone})`
      : `Shared by: *${senderName}*`;
    lines.push("", senderLine);
  } else {
    lines.push("");
  }

  lines.push(
    orgName
      ? `Kindly review and confirm to proceed. Thank you for choosing *${orgName}*.`
      : `Kindly review and confirm to proceed.`
  );

  return lines.join("\n");
}

/**
 * Opens the free official `wa.me` share link directly using the logged-in user's
 * active WhatsApp client (phone/desktop/web) — no API costs or template charges.
 * Pass `preopenedWindow` (opened synchronously inside the click handler) to prevent
 * iOS / iPadOS Safari & mobile popup blockers after async data fetching.
 */
export function openProformaWhatsAppShare(
  proforma: ProformaInvoiceData,
  sender?: WhatsAppSenderContext | null,
  preopenedWindow?: Window | null
): WhatsAppShareResult {
  const rawTarget = proforma.client?.whatsappNumber || proforma.client?.phoneNumber || null;
  const digits = normalizeWhatsAppDigits(rawTarget);
  const message = buildProformaWhatsAppMessage(proforma, sender);
  const encodedText = encodeURIComponent(message);

  const url = digits
    ? `https://wa.me/${digits}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;

  if (typeof window !== "undefined") {
    if (preopenedWindow && !preopenedWindow.closed) {
      try {
        preopenedWindow.opener = null;
        preopenedWindow.location.href = url;
      } catch {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    } else {
      const opened = window.open(url, "_blank", "noopener,noreferrer");
      if (!opened) {
        window.location.href = url;
      }
    }
  }

  return {
    ok: true,
    url,
    usedPhone: digits,
    missingClientPhone: !digits,
  };
}
