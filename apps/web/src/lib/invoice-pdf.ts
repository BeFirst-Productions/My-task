import type { InvoiceDocumentTemplateProps, InvoiceLineItem } from "@/components/invoices/InvoiceDocumentTemplate";
import type { ProformaInvoiceData } from "@/services/proforma.service";

function formatDate(dateInput?: string | Date): string {
  if (!dateInput) {
    return new Date().toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return String(dateInput);
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatMoney(val?: number): string {
  return Number(val || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Attempts to load a remote/data logo URL as a PNG data URL for jsPDF embedding.
 * Returns null gracefully if CORS or image loading fails.
 */
async function loadLogoDataUrl(url?: string | null): Promise<{ dataUrl: string; format: "PNG" | "JPEG" } | null> {
  if (!url || typeof window === "undefined") return null;
  if (url.startsWith("data:image/png")) return { dataUrl: url, format: "PNG" };
  if (url.startsWith("data:image/jpeg") || url.startsWith("data:image/jpg")) {
    return { dataUrl: url, format: "JPEG" };
  }

  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const loaded = await new Promise<HTMLImageElement | null>((resolve) => {
      const timer = setTimeout(() => resolve(null), 3000);
      img.onload = () => {
        clearTimeout(timer);
        resolve(img);
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };
      img.src = url;
    });

    if (!loaded || !loaded.naturalWidth || !loaded.naturalHeight) return null;

    const canvas = document.createElement("canvas");
    canvas.width = loaded.naturalWidth;
    canvas.height = loaded.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(loaded, 0, 0);
    return { dataUrl: canvas.toDataURL("image/png"), format: "PNG" };
  } catch {
    return null;
  }
}

/**
 * Resolves the independent document number for Tax Invoices (INV-) vs
 * Proforma Invoices (PI-). Never converts PI numbers into INV numbers or vice versa.
 */
export function resolveDocumentNumber(
  record?: { proformaNumber?: string | null; invoiceNumber?: string | null } | null,
  documentType: "INVOICE" | "PROFORMA" = "PROFORMA"
): string {
  if (documentType === "INVOICE") {
    return record?.invoiceNumber?.trim() || "INV-17001/26";
  }
  return record?.proformaNumber?.trim() || "PI-17001/26";
}

/**
 * Formats a fallback document number if provided directly as a string.
 */
export function formatDocumentNumber(
  rawNumber?: string | null,
  documentType: "INVOICE" | "PROFORMA" = "PROFORMA"
): string {
  const trimmed = rawNumber?.trim();
  if (documentType === "INVOICE") {
    return trimmed || "INV-17001/26";
  }
  return trimmed || "PI-17001/26";
}

/**
 * Builds InvoiceDocumentTemplateProps consistently from a ProformaInvoiceData API record.
 */
export function buildInvoiceTemplateProps(
  data: ProformaInvoiceData,
  documentType: "INVOICE" | "PROFORMA" = "PROFORMA"
): InvoiceDocumentTemplateProps {
  const docNumber = resolveDocumentNumber(data, documentType);

  const lineItems: InvoiceLineItem[] =
    data.client?.services && data.client.services.length > 0
      ? data.client.services.map((s, idx) => {
        const unit = Number(
          s.totalPrice || Number(s.basePrice || 0) + Number(s.commissionAmount || 0)
        );
        const itemVat =
          s.serviceItem?.vat !== null &&
            s.serviceItem?.vat !== undefined &&
            Number(s.serviceItem.vat) > 0
            ? Number(s.serviceItem.vat)
            : null;
        return {
          sl: idx + 1,
          description: (s.serviceItem?.name || "Corporate Service").toUpperCase(),
          category: s.serviceItem?.category?.name,
          qty: 1,
          unitPrice: unit,
          totalPrice: unit,
          vatRate: itemVat,
        };
      })
      : [
        {
          sl: 1,
          description: "CORPORATE SERVICES & PROCESSING",
          qty: 1,
          unitPrice: Number(data.grandTotal || 0),
          totalPrice: Number(data.grandTotal || 0),
        },
      ];

  const firstMainCategory = data.client?.services?.find(
    (s) => s.serviceItem?.category?.name
  )?.serviceItem?.category?.name;
  const primaryServiceName =
    firstMainCategory ||
    data.client?.services?.[0]?.serviceItem?.name ||
    "CORPORATE SERVICES";
  const defaultProformaDescription =
    "This proforma quotation is valid for 15 days from issuance. Official service activation begins upon confirmation and initial deposit.";
  const rawNotes = data.notes?.trim() || "";
  const normalizedNotes =
    documentType === "PROFORMA" && rawNotes
      ? rawNotes
        .replace(/valid for 30 days from issuance/gi, "valid for 15 days from issuance")
        .replace(/\s*\(Quotation Validity:\s*(?:15|30)\s*Days\)/gi, "")
        .trim()
      : rawNotes;
  const serviceScope =
    normalizedNotes ||
    (documentType === "PROFORMA"
      ? defaultProformaDescription
      : "Corporate services and related document processing charges");

  const subTotal = Number(data.subTotal || 0) + Number(data.totalCommission || 0);
  const vatAmount = Math.max(0, Number(data.vatAmount ?? 0));
  const totalAmount =
    data.grandTotal !== undefined && data.grandTotal !== null
      ? Number(data.grandTotal)
      : subTotal + vatAmount;

  const servicesList = data.client?.services || [];
  const firstSvcVat = Number(servicesList[0]?.serviceItem?.vat || 0);
  const isUniformVat =
    vatAmount > 0 &&
    servicesList.length > 0 &&
    firstSvcVat > 0 &&
    servicesList.every((s) => Number(s.serviceItem?.vat || 0) === firstSvcVat) &&
    Math.abs((subTotal * firstSvcVat) / 100 - vatAmount) < 0.05;
  const effectiveVatRate = vatAmount > 0 ? (isUniformVat ? firstSvcVat : undefined) : 0;

  const isPaid = data.status === "CONVERTED_TO_WORK";
  const paidAmount = isPaid ? totalAmount : 0;
  const balanceDue = Math.max(0, totalAmount - paidAmount);

  return {
    documentType,
    invoiceNumber: docNumber,
    issueDate: data.createdAt,
    organisation: data.organisation,
    client: data.client,
    serviceReference: {
      title: primaryServiceName.toUpperCase(),
      description: serviceScope,
    },
    items: lineItems,
    currency: data.currency || "AED",
    vatRate: effectiveVatRate,
    vatAmount,
    subTotal,
    totalAmount,
    paidAmount,
    balanceDue,
    notes: serviceScope,
    salesStaff: data.generatedBy || (data.client as { salesStaff?: ProformaInvoiceData["generatedBy"] } | undefined)?.salesStaff || null,
    showBankDetails: true,
  };
}

/**
 * Generates and downloads an official A4 PDF matching InvoiceDocumentTemplate,
 * placing Bank Remittance Details in the top section and Terms & Conditions at the end.
 */
export async function downloadInvoicePdf(props: InvoiceDocumentTemplateProps): Promise<void> {
  const {
    documentType = "INVOICE",
    invoiceNumber,
    issueDate,
    organisation,
    client,
    serviceReference,
    items = [],
    currency = "AED",
    vatRate,
    vatAmount,
    subTotal,
    totalAmount,
    paidAmount = 0,
    balanceDue,
    notes,
    salesStaff,
    showBankDetails = true,
  } = props;

  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const computedSubTotal =
    subTotal !== undefined
      ? subTotal
      : items.reduce((sum, item) => sum + Number(item.totalPrice || 0), 0);

  const computedVat =
    vatAmount !== undefined
      ? Math.max(0, Number(vatAmount))
      : vatRate !== undefined && vatRate > 0
        ? (computedSubTotal * vatRate) / 100
        : 0;

  const computedTotal =
    totalAmount !== undefined ? Number(totalAmount) : computedSubTotal + computedVat;

  const computedBalanceDue =
    balanceDue !== undefined ? balanceDue : Math.max(0, computedTotal - (paidAmount || 0));

  const orgPrefix = (organisation?.subdomain || "IBH").toUpperCase();
  const currentYearShort = new Date().getFullYear().toString().slice(-2);
  const displayDocNumber = formatDocumentNumber(
    invoiceNumber ||
    (documentType === "PROFORMA"
      ? `PI-${orgPrefix}-17001/${currentYearShort}`
      : `INV-${orgPrefix}-17001/${currentYearShort}`),
    documentType
  );

  const formattedDateStr = formatDate(issueDate || new Date());
  const primaryServiceTitle =
    serviceReference?.title ||
    (items.length > 0 ? items[0].category || items[0].description : "CORPORATE SERVICES");
  const serviceScopeDesc =
    serviceReference?.description || notes || "Corporate services and related document processing charges";
  const clientDisplayName =
    client?.companyName?.trim() || client?.contactPerson?.trim() || "PREMIUM TOPS TRADING L.L.C";
  const clientTrnDisplay = client?.trnNumber?.trim()
    ? `TRN: ${client.trnNumber.trim()}`
    : "TRN: 104541674800003";

  const setting = organisation?.setting;
  const bankFields = [
    { label: "Bank Name", value: setting?.invoiceBankName?.trim() },
    { label: "Account Name", value: setting?.invoiceBankAccountName?.trim() },
    { label: "Account Number", value: setting?.invoiceBankAccountNumber?.trim() },
    { label: "IBAN", value: setting?.invoiceBankIban?.trim() },
    { label: "Branch", value: setting?.invoiceBankBranch?.trim() },
    { label: "SWIFT Code", value: setting?.invoiceBankSwiftCode?.trim() },
  ].filter((f): f is { label: string; value: string } => Boolean(f.value));

  const termsLines = (setting?.invoiceTermsAndConditions || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const footerLines = (setting?.invoiceFooterContent || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  const ensureSpace = (neededHeight: number, currentY: number): number => {
    if (currentY + neededHeight > pageHeight - 16) {
      doc.addPage();
      return 16;
    }
    return currentY;
  };

  // 1. Header: Org Logo/Name (Left) & Invoice Title/Meta (Right)
  let y = 15;
  const logoResult = await loadLogoDataUrl(setting?.logo?.trim() || organisation?.logo);
  let textStartX = margin;

  if (logoResult) {
    try {
      doc.addImage(logoResult.dataUrl, logoResult.format, margin, y, 16, 16);
      textStartX = margin + 20;
    } catch {
      textStartX = margin;
    }
  } else {
    doc.setFillColor(245, 158, 11);
    doc.roundedRect(margin, y, 14, 14, 2.5, 2.5, "F");
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(orgPrefix.slice(0, 3), margin + 7, y + 8.5, { align: "center" });
    textStartX = margin + 18;
  }

  const orgTitle = (
    setting?.displayName?.trim() ||
    organisation?.companyName?.trim() ||
    "INTERNATIONAL BUSINESS HUB"
  ).toUpperCase();

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  const orgTitleLines = doc.splitTextToSize(orgTitle, 95);
  doc.text(orgTitleLines, textStartX, y + 4.5);

  let leftY = y + 4.5 + orgTitleLines.length * 4.5;

  const orgAddress = setting?.companyAddress?.trim();
  if (orgAddress) {
    doc.setTextColor(30, 41, 59);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.3);
    const addrLines = doc.splitTextToSize(orgAddress, 95);
    doc.text(addrLines, textStartX, leftY);
    leftY += addrLines.length * 4;
  }

  const orgEmail = setting?.supportEmail?.trim();
  if (orgEmail) {
    doc.setTextColor(30, 41, 59);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.2);
    doc.text(orgEmail, textStartX, leftY);
    leftY += 4;
  }

  const orgPhone = setting?.supportPhone?.trim();
  if (orgPhone) {
    doc.setTextColor(30, 41, 59);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.2);
    doc.text(orgPhone, textStartX, leftY);
    leftY += 4;
  }

  // Right header
  doc.setTextColor(12, 24, 41);
  doc.setFont("helvetica", documentType === "PROFORMA" ? "normal" : "bold");
  doc.setFontSize(documentType === "PROFORMA" ? 13 : 15);
  doc.text(documentType === "PROFORMA" ? "PROFORMA INVOICE" : "TAX INVOICE", pageWidth - margin, y + 5, {
    align: "right",
  });

  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.setFont("helvetica", "bold");
  doc.text(
    `${documentType === "PROFORMA" ? "Proforma No.:" : "Invoice No.:"}  ${displayDocNumber}`,
    pageWidth - margin,
    y + 12,
    { align: "right" }
  );
  doc.setFont("helvetica", "normal");
  doc.text(
    `${documentType === "PROFORMA" ? "Proforma Date:" : "Invoice Date:"}  ${formattedDateStr}`,
    pageWidth - margin,
    y + 17,
    { align: "right" }
  );

  const createdByName =
    salesStaff?.fullName?.trim() || salesStaff?.username?.trim() || "";
  if (createdByName) {
    doc.text(`Created By:  ${createdByName}`, pageWidth - margin, y + 22, {
      align: "right",
    });
  }

  y = Math.max(leftY, createdByName ? y + 25 : y + 20) + 3;

  // Gold Divider Bar
  doc.setFillColor(197, 155, 39);
  doc.rect(margin, y, contentWidth, 0.7, "F");
  y += 5;

  // 2. Bill To & Service / Reference Card
  const halfWidth = (contentWidth - 8) / 2;
  const billToLines = doc.splitTextToSize(clientDisplayName.toUpperCase(), halfWidth - 6);
  const refTitleLines = doc.splitTextToSize(primaryServiceTitle, halfWidth - 6);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  const refDescLines = doc.splitTextToSize(serviceScopeDesc, halfWidth - 6);

  const leftCardH = 12 + billToLines.length * 4.5 + (client?.phoneNumber ? 4.5 : 0);
  const rightCardH = 9 + refTitleLines.length * 4.2 + refDescLines.length * 4.1;
  const billBoxHeight = Math.max(24, leftCardH, rightCardH) + 3;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, billBoxHeight, 2, 2, "FD");

  // Left: BILL TO
  let boxLeftY = y + 5.5;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text("BILL TO", margin + 4, boxLeftY);
  boxLeftY += 4.5;

  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(billToLines, margin + 4, boxLeftY);
  boxLeftY += billToLines.length * 4.2;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text(clientTrnDisplay, margin + 4, boxLeftY);
  if (client?.phoneNumber) {
    boxLeftY += 4.3;
    doc.text(`Tel: ${client.phoneNumber}`, margin + 4, boxLeftY);
  }

  // Right: SERVICE / REFERENCE
  const rightColX = margin + halfWidth + 8;
  let boxRightY = y + 5.5;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text("SERVICE / REFERENCE", rightColX, boxRightY);
  boxRightY += 4.5;

  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(refTitleLines, rightColX, boxRightY);
  boxRightY += refTitleLines.length * 4.2;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(30, 41, 59);
  doc.text(refDescLines, rightColX, boxRightY);

  y += billBoxHeight + 5;

  // 3. Line Items Table
  const tableRows =
    items.length > 0
      ? items.map((item, idx) => {
        const vatTag =
          item.vatRate !== null && item.vatRate !== undefined && item.vatRate > 0
            ? ` (VAT ${item.vatRate}%)`
            : "";
        return [
          String(item.sl !== undefined ? item.sl : idx + 1),
          `${item.description}${vatTag}`,
          String(item.qty || 1),
          formatMoney(item.unitPrice),
          formatMoney(item.totalPrice),
        ];
      })
      : [["1", "No line items listed on this document.", "1", "0.00", "0.00"]];

  autoTable(doc, {
    startY: y,
    head: [["SL", "DESCRIPTION", "QTY", `UNIT AMOUNT (${currency})`, `TOTAL (${currency})`]],
    body: tableRows,
    theme: "striped",
    headStyles: {
      fillColor: [12, 24, 41],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8,
    },
    styles: {
      fontSize: 8.5,
      cellPadding: 3,
      textColor: [15, 23, 42],
    },
    columnStyles: {
      0: { halign: "center", cellWidth: 12 },
      1: { halign: "left" },
      2: { halign: "center", cellWidth: 16 },
      3: { halign: "right", cellWidth: 34 },
      4: { halign: "right", cellWidth: 34, fontStyle: "bold" },
    },
    margin: { left: margin, right: margin },
  });

  y =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 30) +
    7;

  // 5. Totals & Balance Due
  y = ensureSpace(32, y);
  const leftSummaryW = 80;
  let sumY = y;

  if (computedVat > 0) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(vatRate && vatRate > 0 ? `VAT @ ${vatRate}%` : "VAT", margin + 2, sumY + 3);
    doc.text(formatMoney(computedVat), margin + leftSummaryW - 2, sumY + 3, { align: "right" });
    sumY += 6;
  }

  // Highlighted TOTAL box
  doc.setFillColor(250, 244, 235);
  doc.setDrawColor(232, 222, 203);
  doc.roundedRect(margin, sumY, leftSummaryW, 9, 1.5, 1.5, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text("TOTAL", margin + 3, sumY + 6);
  doc.text(formatMoney(computedTotal), margin + leftSummaryW - 3, sumY + 6, { align: "right" });
  sumY += 12;

  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text("PAID", margin + 2, sumY + 2);
  doc.text(formatMoney(paidAmount), margin + leftSummaryW - 2, sumY + 2, { align: "right" });

  // Right: Balance Due Navy Box (compact width, flush to right end)
  const balanceValueStr = `${currency} ${formatMoney(computedBalanceDue)}`;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  const labelW = doc.getTextWidth("BALANCE DUE");
  doc.setFontSize(11);
  const valW = doc.getTextWidth(balanceValueStr);
  const balanceBoxW = Math.max(58, Math.min(78, Math.ceil(labelW + valW + 15)));
  const balanceBoxX = pageWidth - margin - balanceBoxW;
  doc.setFillColor(12, 24, 41);
  doc.roundedRect(balanceBoxX, y, balanceBoxW, 17, 2, 2, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(226, 232, 240);
  doc.text("BALANCE DUE", balanceBoxX + 4.5, y + 10);
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text(balanceValueStr, pageWidth - margin - 4.5, y + 10.5, {
    align: "right",
  });

  y = Math.max(sumY + 24, y + 40);

  // 5. Bank Remittance Details Card (placed directly above Terms & Conditions, uniformly aligned single-row table)
  if (showBankDetails && bankFields.length > 0) {
    const innerPadX = 4;
    const fx = margin + innerPadX;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.2);
    const maxLabelW = Math.max(
      28,
      ...bankFields.map((f) => doc.getTextWidth(f.label.toUpperCase()))
    );
    const colonX = fx + maxLabelW + 3;
    const valX = colonX + 3.5;
    const availValW = Math.max(40, pageWidth - margin - innerPadX - valX);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    const preparedRows = bankFields.map((field) => {
      const lines = doc.splitTextToSize(field.value, availValW) as string[];
      return {
        label: field.label.toUpperCase(),
        lines: lines.length > 0 ? lines : [field.value],
      };
    });

    const lineStep = 4.2;
    const rowPadY = 2.4;
    const totalRowsHeight = preparedRows.reduce(
      (sum, r) => sum + r.lines.length * lineStep + rowPadY,
      0
    );
    const bankBoxHeight = 11.5 + totalRowsHeight + 2;

    y = ensureSpace(bankBoxHeight + 4, y);
    doc.setFillColor(250, 244, 235);
    doc.setDrawColor(232, 222, 203);
    doc.roundedRect(margin, y, contentWidth, bankBoxHeight, 2, 2, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text("BANK REMITTANCE DETAILS", fx, y + 5.5);

    doc.setDrawColor(232, 222, 203);
    doc.line(fx, y + 7.8, pageWidth - margin - innerPadX, y + 7.8);

    let rowY = y + 12.2;
    preparedRows.forEach((row, idx) => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.2);
      doc.setTextColor(100, 116, 139);
      doc.text(row.label, fx, rowY);

      doc.setTextColor(148, 163, 184);
      doc.text(":", colonX, rowY);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      row.lines.forEach((ln, lineIdx) => {
        doc.text(ln, valX, rowY + lineIdx * lineStep);
      });

      const currentRowHeight = row.lines.length * lineStep + rowPadY;
      if (idx < preparedRows.length - 1) {
        doc.setDrawColor(239, 231, 214);
        doc.line(fx, rowY + currentRowHeight - 3.6, pageWidth - margin - innerPadX, rowY + currentRowHeight - 3.6);
      }
      rowY += currentRowHeight;
    });

    y += bankBoxHeight + 5;
  }

  // 6. Dynamic Terms & Conditions (Last section of the PDF from DB Settings)
  if (termsLines.length > 0) {
    const wrappedTerms = termsLines.flatMap((line) => doc.splitTextToSize(line, contentWidth - 8));
    const termsBoxHeight = 10 + wrappedTerms.length * 4.2 + 3;
    y = ensureSpace(termsBoxHeight + 12, y);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, y, contentWidth, termsBoxHeight, 2, 2, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text("TERMS & CONDITIONS", margin + 4, y + 5.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    let ty = y + 10;
    for (const tLine of wrappedTerms) {
      doc.text(tLine, margin + 4, ty);
      ty += 4.2;
    }

    y += termsBoxHeight + 5;
  }

  // 7. Dynamic Organization Footer Content (below Terms & Conditions)
  if (footerLines.length > 0) {
    const wrappedFooter = footerLines.flatMap((line) => doc.splitTextToSize(line, contentWidth));
    const footerHeight = wrappedFooter.length * 4.2 + 4;
    y = ensureSpace(footerHeight + 10, y);

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, pageWidth - margin, y);
    y += 5;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    for (const fLine of wrappedFooter) {
      doc.text(fLine, pageWidth / 2, y, { align: "center" });
      y += 4.2;
    }
    y += 2;
  }

  const safeFilename = displayDocNumber.replace(/[^a-zA-Z0-9_-]/g, "_");
  doc.save(`${safeFilename}.pdf`);
}
