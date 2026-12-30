"use client";

import React from "react";
import { Landmark } from "lucide-react";

export interface InvoiceLineItem {
  sl?: number;
  description: string;
  category?: string;
  qty: number;
  unitPrice: number;
  totalPrice: number;
  vatRate?: number | null;
}

export interface InvoiceDocumentTemplateProps {
  documentType?: "INVOICE" | "PROFORMA";
  invoiceNumber?: string;
  issueDate?: string | Date;
  dueDate?: string | Date;
  organisation?: {
    companyName?: string;
    subdomain?: string;
    logo?: string | null;
    primaryLocation?: string;
    setting?: {
      displayName?: string | null;
      logo?: string | null;
      companyAddress?: string | null;
      supportEmail?: string | null;
      supportPhone?: string | null;
      companyTagline?: string | null;
      primaryColor?: string | null;
      invoiceBankAccountName?: string | null;
      invoiceBankName?: string | null;
      invoiceBankBranch?: string | null;
      invoiceBankAccountNumber?: string | null;
      invoiceBankIban?: string | null;
      invoiceBankSwiftCode?: string | null;
      invoiceTermsAndConditions?: string | null;
      invoiceFooterContent?: string | null;
    } | null;
  } | null;
  client?: {
    companyName?: string | null;
    contactPerson?: string | null;
    trnNumber?: string | null;
    phoneNumber?: string | null;
    email?: string | null;
    address?: string | null;
    clientNumber?: string | null;
  } | null;
  serviceReference?: {
    title?: string;
    description?: string;
  };
  items: InvoiceLineItem[];
  currency?: string;
  vatRate?: number; // e.g. 5
  vatAmount?: number;
  subTotal?: number;
  totalAmount?: number;
  paidAmount?: number;
  balanceDue?: number;
  notes?: string | null;
  salesStaff?: {
    fullName?: string | null;
    username?: string | null;
    email?: string | null;
    phoneNumber?: string | null;
  } | null;
  showBankDetails?: boolean;
}

export function InvoiceDocumentTemplate({
  documentType = "INVOICE",
  invoiceNumber,
  issueDate,
  dueDate,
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
}: InvoiceDocumentTemplateProps) {
  // Format Date Helper (e.g. "5 Aug 2026")
  const formatDate = (dateInput?: string | Date) => {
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
  };

  // Helper to format money with thousands commas & 2 decimal places
  const formatMoney = (val?: number) => {
    const num = Number(val || 0);
    return num.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  // Compute calculated amounts if not provided
  const computedSubTotal =
    subTotal !== undefined
      ? subTotal
      : items.reduce((sum, item) => sum + Number(item.totalPrice || 0), 0);

  // Use explicit vatAmount when provided; only calculate from vatRate if explicitly positive (never default to 5%)
  const computedVat =
    vatAmount !== undefined
      ? Math.max(0, Number(vatAmount))
      : vatRate !== undefined && vatRate > 0
        ? (computedSubTotal * vatRate) / 100
        : 0;

  const computedTotal =
    totalAmount !== undefined
      ? Number(totalAmount)
      : computedSubTotal + computedVat;

  const computedBalanceDue =
    balanceDue !== undefined ? balanceDue : Math.max(0, computedTotal - (paidAmount || 0));

  // Determine dynamic sequential number
  const orgPrefix = (organisation?.subdomain || "IBH").toUpperCase();
  const currentYearShort = new Date().getFullYear().toString().slice(-2);
  const displayDocNumber =
    invoiceNumber ||
    (documentType === "PROFORMA"
      ? `PI-${orgPrefix}-17001/${currentYearShort}`
      : `INV-${orgPrefix}-17001/${currentYearShort}`);

  const formattedDateStr = formatDate(issueDate || new Date());

  // Derive Service / Reference content
  const primaryServiceTitle =
    serviceReference?.title ||
    (items.length > 0 ? items[0].category || items[0].description : "CORPORATE SERVICES");

  const serviceScopeDesc =
    serviceReference?.description ||
    notes ||
    "Corporate services and related document processing charges";

  const clientDisplayName =
    client?.companyName?.trim() || client?.contactPerson?.trim() || "PREMIUM TOPS TRADING L.L.C";

  const clientTrnDisplay = client?.trnNumber?.trim()
    ? `TRN: ${client.trnNumber.trim()}`
    : "TRN: 104541674800003";

  const setting = organisation?.setting;
  const orgLogo = setting?.logo?.trim() || organisation?.logo;
  const orgDisplayName =
    setting?.displayName?.trim() ||
    organisation?.companyName?.trim() ||
    "INTERNATIONAL BUSINESS HUB";
  const orgAddress = setting?.companyAddress?.trim();
  const orgEmail = setting?.supportEmail?.trim();
  const orgPhone = setting?.supportPhone?.trim();
  const createdByName =
    salesStaff?.fullName?.trim() || salesStaff?.username?.trim() || "";

  const bankFields = [
    { label: "Bank Name", value: setting?.invoiceBankName?.trim(), mono: false },
    { label: "Account Name", value: setting?.invoiceBankAccountName?.trim(), mono: false },
    { label: "Account Number", value: setting?.invoiceBankAccountNumber?.trim(), mono: true },
    { label: "IBAN", value: setting?.invoiceBankIban?.trim(), mono: true },
    { label: "Branch", value: setting?.invoiceBankBranch?.trim(), mono: false },
    { label: "SWIFT Code", value: setting?.invoiceBankSwiftCode?.trim(), mono: true },
  ].filter((f) => Boolean(f.value));

  const termsLines = (setting?.invoiceTermsAndConditions || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const footerLines = (setting?.invoiceFooterContent || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <div className="w-full bg-white text-slate-900 font-sans p-6 sm:p-10 select-text max-w-4xl mx-auto print:p-0 print:m-0 print:max-w-none print:bg-white print:text-black">
      {/* ── TOP SECTION: LOGO & DOCUMENT HEADER ──────────────────────── */}
      <div className="flex flex-col sm:flex-row justify-between items-start gap-4 mb-3">
        {/* Organization Brand & Logo */}
        <div className="flex items-start gap-3.5">
          {orgLogo ? (
            <img
              src={orgLogo}
              alt={orgDisplayName}
              className="h-16 w-auto max-w-[200px] object-contain shrink-0"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-tr from-amber-500 via-amber-400 to-amber-300 text-slate-950 font-black text-2xl shadow-sm shrink-0">
              {orgPrefix.slice(0, 3)}
            </div>
          )}

          <div>
            <h1 className="text-base sm:text-lg font-black tracking-tight text-slate-950 uppercase leading-snug">
              {orgDisplayName}
            </h1>
            {orgAddress && (
              <p className="text-xs font-semibold text-slate-800 mt-1 leading-snug">
                {orgAddress}
              </p>
            )}
            {orgEmail && (
              <p className="text-xs font-semibold text-slate-800 mt-0.5">
                {orgEmail}
              </p>
            )}
            {orgPhone && (
              <p className="text-xs font-semibold text-slate-800 mt-0.5">
                {orgPhone}
              </p>
            )}
          </div>
        </div>

        {/* Document Title & Number / Date */}
        <div className="sm:text-right shrink-0 w-full sm:w-auto mt-2 sm:mt-0">
          <h2
            className={`${documentType === "PROFORMA"
              ? "text-lg sm:text-xl font-normal"
              : "text-xl sm:text-2xl font-black"
              } text-[#0c1829] tracking-tight uppercase print:text-black`}
          >
            {documentType === "PROFORMA" ? "PROFORMA INVOICE" : "TAX INVOICE"}
          </h2>
          <div className="mt-2 space-y-1 text-xs text-slate-700 print:text-black">
            <p className="flex sm:justify-end gap-2 font-semibold">
              <span className="text-slate-900 font-bold">
                {documentType === "PROFORMA" ? "Proforma No." : "Invoice No."}
              </span>
              <span className="font-mono font-bold text-slate-950">{displayDocNumber}</span>
            </p>
            <p className="flex sm:justify-end gap-2 font-semibold">
              <span className="text-slate-900 font-bold">
                {documentType === "PROFORMA" ? "Proforma Date" : "Invoice Date"}
              </span>
              <span>{formattedDateStr}</span>
            </p>
            {createdByName && (
              <p className="flex sm:justify-end gap-2 font-semibold">
                <span className="text-slate-900 font-bold">Created By</span>
                <span>{createdByName}</span>
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ── ELEGANT GOLD ACCENT DIVIDER ──────────────────────────────── */}
      <div className="w-full h-0.5 bg-[#C59B27] mt-3 mb-5" />

      {/* ── BILL TO & SERVICE / REFERENCE CARD ──────────────────────── */}
      <div className="w-full rounded-xl bg-[#F8FAFC] border border-slate-200/90 p-4 sm:p-5 mb-6 grid grid-cols-1 sm:grid-cols-2 gap-5 print:bg-[#F8FAFC] print:border-slate-300">
        {/* Left: Bill To */}
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
            BILL TO
          </span>
          <p className="text-sm font-black text-slate-950 uppercase tracking-tight">
            {clientDisplayName}
          </p>
          <p className="text-xs font-mono font-bold text-slate-800 mt-1.5">{clientTrnDisplay}</p>
          {client?.phoneNumber && (
            <p className="text-xs font-semibold text-slate-800 mt-0.5">Tel: {client.phoneNumber}</p>
          )}
        </div>

        {/* Right: Service / Reference */}
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
            SERVICE / REFERENCE
          </span>
          <p className="text-xs sm:text-sm font-black text-slate-950 uppercase tracking-tight">
            {primaryServiceTitle}
          </p>
          <p className="text-xs font-semibold text-slate-800 mt-1.5 leading-relaxed">
            {serviceScopeDesc}
          </p>
        </div>
      </div>

      {/* ── LINE ITEMS TABLE ────────────────────────────────────────── */}
      <div className="w-full overflow-hidden rounded-xl border border-slate-200 mb-6 print:border-black">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-[#0c1829] text-white print:bg-[#0c1829] print:text-white">
              <th className="py-2.5 px-3 text-center text-[10px] sm:text-[11px] font-bold tracking-wider w-12">
                SL
              </th>
              <th className="py-2.5 px-4 text-left text-[10px] sm:text-[11px] font-bold tracking-wider">
                DESCRIPTION
              </th>
              <th className="py-2.5 px-3 text-center text-[10px] sm:text-[11px] font-bold tracking-wider w-16">
                QTY
              </th>
              <th className="py-2.5 px-4 text-right text-[10px] sm:text-[11px] font-bold tracking-wider w-36">
                UNIT AMOUNT ({currency})
              </th>
              <th className="py-2.5 px-4 text-right text-[10px] sm:text-[11px] font-bold tracking-wider w-36">
                TOTAL ({currency})
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 print:divide-slate-200">
            {items && items.length > 0 ? (
              items.map((item, idx) => (
                <tr
                  key={idx}
                  className={
                    idx % 2 === 0
                      ? "bg-white"
                      : "bg-[#F8FAFC] print:bg-[#F8FAFC]"
                  }
                >
                  <td className="py-3 px-3 text-center text-xs text-slate-500 font-medium font-mono">
                    {item.sl !== undefined ? item.sl : idx + 1}
                  </td>
                  <td className="py-3 px-4 text-left text-xs font-bold text-slate-900 uppercase">
                    <span>{item.description}</span>
                    {item.vatRate !== null && item.vatRate !== undefined && item.vatRate > 0 && (
                      <span className="ml-2 inline-block px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[10px] normal-case align-middle">
                        VAT {item.vatRate}%
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-center text-xs text-slate-700 font-mono">
                    {item.qty || 1}
                  </td>
                  <td className="py-3 px-4 text-right text-xs font-mono text-slate-700">
                    {formatMoney(item.unitPrice)}
                  </td>
                  <td className="py-3 px-4 text-right text-xs font-mono font-bold text-slate-950">
                    {formatMoney(item.totalPrice)}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-400 text-xs">
                  No line items listed on this document.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* ── TOTALS & SUMMARY SECTION ────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 mb-12">
        {/* Left Side: VAT (shown only when > 0), Highlighted Total, Paid */}
        <div className="w-full sm:w-80 space-y-1.5">
          {computedVat > 0 && (
            <div className="flex justify-between items-center text-xs font-semibold text-slate-700 px-3 py-1">
              <span>{vatRate && vatRate > 0 ? `VAT @ ${vatRate}%` : "VAT"}</span>
              <span className="font-mono font-bold">{formatMoney(computedVat)}</span>
            </div>
          )}

          {/* Highlighted Total Box (Cream / Soft Gold Background) */}
          <div className="flex justify-between items-center text-xs font-black text-slate-950 py-2.5 px-4 rounded-lg bg-[#FAF4EB] border border-[#e8decb] shadow-sm print:bg-[#FAF4EB] print:border-[#e8decb]">
            <span className="uppercase tracking-wider">TOTAL</span>
            <span className="font-mono text-sm sm:text-base font-bold">
              {formatMoney(computedTotal)}
            </span>
          </div>

          <div className="flex justify-between items-center text-xs font-semibold text-slate-700 px-3 py-1">
            <span>PAID</span>
            <span className="font-mono font-bold">{formatMoney(paidAmount)}</span>
          </div>
        </div>

        {/* Right Side: Solid Dark Navy Balance Due Box (flush to right end) */}
        <div className="ml-auto w-fit min-w-[235px] rounded-xl bg-[#0c1829] text-white px-4 py-3.5 sm:px-5 sm:py-4 flex items-center justify-between gap-5 shadow-md print:bg-[#0c1829] print:text-white shrink-0">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-200 whitespace-nowrap">
            BALANCE DUE
          </span>
          <span className="text-base sm:text-lg font-black font-mono text-white tracking-tight whitespace-nowrap">
            {currency} {formatMoney(computedBalanceDue)}
          </span>
        </div>
      </div>

      {/* ── BANK REMITTANCE DETAILS, TERMS & FOOTER ─────────────────── */}
      {((showBankDetails && bankFields.length > 0) ||
        termsLines.length > 0 ||
        footerLines.length > 0) && (
        <div className="mt-8 pt-10 border-t border-slate-200 print:border-slate-300 space-y-5">
        {showBankDetails && bankFields.length > 0 && (
          <div className="w-full rounded-xl bg-amber-50/45 border border-amber-200/70 p-4 sm:p-5 print:bg-white print:border-slate-300 break-inside-avoid">
            <div className="flex items-center gap-2 pb-2.5 mb-2.5 border-b border-amber-200/60 print:border-slate-200">
              <Landmark className="h-4 w-4 text-amber-600 shrink-0" />
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-900">
                Bank Remittance Details
              </span>
            </div>
            <div className="divide-y divide-amber-200/40 print:divide-slate-200">
              {bankFields.map((field) => (
                <div
                  key={field.label}
                  className="grid grid-cols-[120px_12px_1fr] sm:grid-cols-[138px_14px_1fr] items-baseline py-1.5 first:pt-0.5 last:pb-0.5 text-xs"
                >
                  <span className="text-[10px] sm:text-[10.5px] text-slate-500 font-semibold uppercase tracking-wide whitespace-nowrap">
                    {field.label}
                  </span>
                  <span className="text-[10px] text-slate-400 font-bold text-center select-none">
                    :
                  </span>
                  <span
                    className={`text-slate-950 min-w-0 break-words leading-snug ${
                      field.mono ? "font-mono font-bold tracking-tight" : "font-bold"
                    }`}
                  >
                    {field.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

            {termsLines.length > 0 && (
              <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/80 print:bg-white print:border-slate-300 break-inside-avoid">
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-900 mb-2">
                  Terms &amp; Conditions
                </div>
                <div className="space-y-1 text-[11px] text-slate-600 leading-relaxed print:text-slate-800">
                  {termsLines.map((line, idx) => (
                    <p key={idx}>{line}</p>
                  ))}
                </div>
              </div>
            )}

            {/* Dynamic Organization Footer Content */}
            {footerLines.length > 0 && (
              <div className="pt-3 border-t border-slate-200/80 text-center space-y-1 text-[11px] text-slate-600 leading-relaxed print:text-slate-800 break-inside-avoid">
                {footerLines.map((line, idx) => (
                  <p key={idx}>{line}</p>
                ))}
              </div>
            )}
          </div>
        )}
    </div>
  );
}
