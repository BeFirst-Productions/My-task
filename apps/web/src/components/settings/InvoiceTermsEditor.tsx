"use client";

import React, { useState, useMemo } from "react";
import {
  FileText,
  Plus,
  ArrowUp,
  ArrowDown,
  Trash2,
  GripVertical,
  ListOrdered,
  List,
  AlignLeft,
  Sparkles,
  Eye,
  EyeOff,
  Landmark,
  Copy,
  Eraser,
  HelpCircle,
} from "lucide-react";
import { Tooltip } from "@/components/ui/Tooltip";

export interface BankRemittancePreview {
  accountName?: string | null;
  bankName?: string | null;
  accountNumber?: string | null;
  iban?: string | null;
  swiftCode?: string | null;
}

interface InvoiceTermsEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  bankDetails?: BankRemittancePreview;
}

const PRESET_CLAUSES = [
  {
    label: "Payment Due",
    text: "All invoices are payable upon receipt or within the agreed due date unless prior credit terms are approved.",
  },
  {
    label: "Govt. Fees",
    text: "Government, authority, and third-party typing/submission fees must be paid 100% in advance and are non-refundable once processed.",
  },
  {
    label: "Transfer Ref.",
    text: "Please quote the Invoice Number on all bank transfers and share remittance advice for immediate payment reconciliation.",
  },
  {
    label: "Validity & Disputes",
    text: "Any discrepancies or billing queries must be notified in writing within 7 days of invoice issuance.",
  },
  {
    label: "VAT Compliance",
    text: "Applicable Value Added Tax (VAT) is calculated in accordance with prevailing Federal Tax Authority regulations.",
  },
];

/**
 * Splits stored multi-line terms text into non-empty trimmed lines while keeping order.
 */
function parseClauses(raw: string): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/**
 * Strips leading numbers ("1. ", "2) ") or bullet symbols ("• ", "- ", "* ") from a line.
 */
function stripPrefix(line: string): string {
  return line.replace(/^(?:\d+[.)]\s*|[-*•]\s*)/, "").trim();
}

export function InvoiceTermsEditor({
  value,
  onChange,
  bankDetails,
}: InvoiceTermsEditorProps) {
  const [editorMode, setEditorMode] = useState<"builder" | "text">("builder");
  const [draftClause, setDraftClause] = useState("");
  const [showLivePreview, setShowLivePreview] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const clauses = useMemo(() => parseClauses(value), [value]);

  const commitClauses = (nextClauses: string[]) => {
    onChange(nextClauses.join("\n"));
  };

  const handleAddClause = () => {
    const trimmed = draftClause.trim();
    if (!trimmed) return;
    // Allow pasting multiple lines inside the add field and splitting them cleanly
    const incoming = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    commitClauses([...clauses, ...incoming]);
    setDraftClause("");
  };

  const handleUpdateClause = (index: number, nextText: string) => {
    const updated = [...clauses];
    updated[index] = nextText;
    commitClauses(updated);
  };

  const handleMoveClause = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= clauses.length) return;
    const updated = [...clauses];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIndex, 0, moved);
    commitClauses(updated);
  };

  const handleDuplicateClause = (index: number) => {
    const updated = [...clauses];
    updated.splice(index + 1, 0, clauses[index]);
    commitClauses(updated);
  };

  const handleRemoveClause = (index: number) => {
    const updated = clauses.filter((_, i) => i !== index);
    commitClauses(updated);
  };

  const handleDragStart = (index: number) => {
    setDragIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (dropIndex: number) => {
    if (dragIndex === null || dragIndex === dropIndex) {
      setDragIndex(null);
      setDragOverIndex(null);
      return;
    }
    const updated = [...clauses];
    const [moved] = updated.splice(dragIndex, 1);
    updated.splice(dropIndex, 0, moved);
    commitClauses(updated);
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const handleFormatNumbered = () => {
    if (clauses.length === 0) return;
    const formatted = clauses.map((c, idx) => `${idx + 1}. ${stripPrefix(c)}`);
    commitClauses(formatted);
  };

  const handleFormatBullets = () => {
    if (clauses.length === 0) return;
    const formatted = clauses.map((c) => `• ${stripPrefix(c)}`);
    commitClauses(formatted);
  };

  const handleStripFormatting = () => {
    if (clauses.length === 0) return;
    commitClauses(clauses.map(stripPrefix));
  };

  const handleInsertPreset = (presetText: string) => {
    const normalizedNew = stripPrefix(presetText).toLowerCase();
    const exists = clauses.some((c) => stripPrefix(c).toLowerCase() === normalizedNew);
    if (exists) return;
    commitClauses([...clauses, presetText]);
  };

  const hasAnyBankDetail = Boolean(
    bankDetails?.accountName?.trim() ||
      bankDetails?.bankName?.trim() ||
      bankDetails?.accountNumber?.trim() ||
      bankDetails?.iban?.trim() ||
      bankDetails?.swiftCode?.trim()
  );

  return (
    <div
      id="invoice-terms-settings"
      className="rounded-2xl border border-slate-200 dark:border-[#1e2330] bg-white dark:bg-[#10121a] p-5 shadow-sm space-y-4"
    >
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-[#1c1f2b]">
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded-xl bg-purple-500/10 text-purple-500 shrink-0">
            <FileText className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm lg:text-base font-bold text-slate-900 dark:text-white">
                Invoice Terms &amp; Conditions
              </h3>
              <Tooltip content="Add, edit, format, and reorder terms printed on your organization's official invoices and proformas.">
                <span className="text-slate-400 hover:text-purple-500 cursor-help transition-colors inline-flex">
                  <HelpCircle className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
                </span>
              </Tooltip>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] lg:text-xs font-bold bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                {clauses.length} {clauses.length === 1 ? "Clause" : "Clauses"}
              </span>
            </div>
            <p className="text-xs lg:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Type clauses in the text field below, drag or use arrows to arrange the display order, and sync across all printed invoices.
            </p>
          </div>
        </div>

        {/* Mode Switch & Preview Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-[#151722] border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setEditorMode("builder")}
              className={`px-3 py-1.5 rounded-lg text-xs lg:text-[13px] font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                editorMode === "builder"
                  ? "bg-white dark:bg-[#1e2230] text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              }`}
            >
              <ListOrdered className="h-3.5 w-3.5 text-amber-500" />
              <span>Arrange Clauses</span>
            </button>
            <button
              type="button"
              onClick={() => setEditorMode("text")}
              className={`px-3 py-1.5 rounded-lg text-xs lg:text-[13px] font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                editorMode === "text"
                  ? "bg-white dark:bg-[#1e2230] text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              }`}
            >
              <AlignLeft className="h-3.5 w-3.5 text-purple-500" />
              <span>Full Text Field</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowLivePreview((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl text-xs lg:text-[13px] font-bold border flex items-center gap-1.5 transition-all cursor-pointer ${
              showLivePreview
                ? "bg-amber-500 text-slate-950 border-amber-500 shadow-xs"
                : "bg-slate-50 dark:bg-[#151722] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-amber-500/50"
            }`}
          >
            {showLivePreview ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span>{showLivePreview ? "Hide Invoice Preview" : "Preview on Invoice"}</span>
          </button>
        </div>
      </div>

      {/* Quick Presets & Auto-Format Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 p-3 rounded-xl bg-slate-50/80 dark:bg-[#141722] border border-slate-200/80 dark:border-slate-800/80">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] lg:text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1 flex items-center gap-1">
            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
            Quick Add:
          </span>
          {PRESET_CLAUSES.map((preset) => {
            const alreadyAdded = clauses.some(
              (c) => stripPrefix(c).toLowerCase() === stripPrefix(preset.text).toLowerCase()
            );
            return (
              <button
                key={preset.label}
                type="button"
                disabled={alreadyAdded}
                onClick={() => handleInsertPreset(preset.text)}
                className={`px-2.5 py-1 rounded-lg text-[11px] lg:text-xs font-semibold border transition-all ${
                  alreadyAdded
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 cursor-default"
                    : "bg-white dark:bg-[#1a1e2c] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-500 hover:text-amber-600 dark:hover:text-amber-400 cursor-pointer"
                }`}
              >
                {alreadyAdded ? `✓ ${preset.label}` : `+ ${preset.label}`}
              </button>
            );
          })}
        </div>

        {/* Formatting Controls */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <Tooltip content="Automatically number all arranged clauses (1., 2., 3.)">
            <button
              type="button"
              disabled={clauses.length === 0}
              onClick={handleFormatNumbered}
              className="px-2.5 py-1 rounded-lg text-[11px] lg:text-xs font-bold bg-white dark:bg-[#1a1e2c] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-purple-500 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
            >
              <ListOrdered className="h-3.5 w-3.5" />
              <span>1.2.3</span>
            </button>
          </Tooltip>
          <Tooltip content="Prefix all arranged clauses with clean bullet points">
            <button
              type="button"
              disabled={clauses.length === 0}
              onClick={handleFormatBullets}
              className="px-2.5 py-1 rounded-lg text-[11px] lg:text-xs font-bold bg-white dark:bg-[#1a1e2c] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-purple-500 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
            >
              <List className="h-3.5 w-3.5" />
              <span>Bullets</span>
            </button>
          </Tooltip>
          <Tooltip content="Remove existing numbers or bullets for clean formatting">
            <button
              type="button"
              disabled={clauses.length === 0}
              onClick={handleStripFormatting}
              className="px-2.5 py-1 rounded-lg text-[11px] lg:text-xs font-bold bg-white dark:bg-[#1a1e2c] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-500 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
            >
              <span>Clean</span>
            </button>
          </Tooltip>
          <Tooltip content="Clear all invoice terms and conditions">
            <button
              type="button"
              disabled={clauses.length === 0}
              onClick={() => onChange("")}
              className="px-2.5 py-1 rounded-lg text-[11px] lg:text-xs font-bold bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
            >
              <Eraser className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Mode 1: Interactive Text Input + Drag & Arrow Arrangeable Clauses */}
      {editorMode === "builder" ? (
        <div className="space-y-3">
          {/* Primary Text Field to Add Content */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <textarea
                rows={2}
                value={draftClause}
                onChange={(e) => setDraftClause(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleAddClause();
                  }
                }}
                placeholder="Type an invoice term or condition here (Press Enter to add, Shift+Enter for multi-line)..."
                className="w-full px-3.5 py-2.5 text-xs lg:text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500 resize-y min-h-[58px]"
              />
            </div>
            <button
              type="button"
              onClick={handleAddClause}
              disabled={!draftClause.trim()}
              className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white font-bold text-xs lg:text-sm flex items-center justify-center gap-1.5 shadow-sm transition-all shrink-0 self-stretch sm:self-start sm:min-h-[58px] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add Term</span>
            </button>
          </div>

          {/* Arrangeable Clauses List */}
          {clauses.length === 0 ? (
            <div className="py-6 px-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-[#131622]/40 text-center space-y-1">
              <p className="text-xs lg:text-sm font-semibold text-slate-600 dark:text-slate-300">
                No Invoice Terms &amp; Conditions configured yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Type a clause above or click any Quick Add preset chip to add and arrange your terms.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {clauses.map((clause, index) => (
                <div
                  key={`${index}-${clause.slice(0, 16)}`}
                  draggable
                  onDragStart={() => handleDragStart(index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDrop={() => handleDrop(index)}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={`group flex items-start gap-2 p-2.5 rounded-xl border transition-all ${
                    dragOverIndex === index && dragIndex !== index
                      ? "border-amber-500 bg-amber-500/5 ring-1 ring-amber-500/40"
                      : dragIndex === index
                      ? "opacity-60 border-purple-500/50 bg-purple-500/5"
                      : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#151722] hover:border-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  {/* Drag Handle & Order Index */}
                  <div className="flex items-center gap-1 pt-1.5 shrink-0 cursor-grab active:cursor-grabbing text-slate-400 hover:text-amber-500">
                    <GripVertical className="h-4 w-4" />
                    <span className="text-[11px] lg:text-xs font-mono font-bold w-6 text-center text-slate-500 dark:text-slate-400">
                      #{index + 1}
                    </span>
                  </div>

                  {/* Inline Editable Clause Text Field */}
                  <input
                    type="text"
                    value={clause}
                    onChange={(e) => handleUpdateClause(index, e.target.value)}
                    className="flex-1 min-w-0 px-3 py-1.5 text-xs lg:text-sm rounded-lg border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-purple-500 bg-white/80 dark:bg-[#10121a] text-slate-800 dark:text-slate-100 focus:outline-none transition-colors"
                  />

                  {/* Arrange & Action Controls */}
                  <div className="flex items-center gap-1 pt-0.5 shrink-0">
                    <Tooltip content="Move Up">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => handleMoveClause(index, -1)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors cursor-pointer"
                        aria-label="Move clause up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                    </Tooltip>
                    <Tooltip content="Move Down">
                      <button
                        type="button"
                        disabled={index === clauses.length - 1}
                        onClick={() => handleMoveClause(index, 1)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors cursor-pointer"
                        aria-label="Move clause down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </Tooltip>
                    <Tooltip content="Duplicate Clause">
                      <button
                        type="button"
                        onClick={() => handleDuplicateClause(index)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-purple-500 hover:bg-purple-500/10 transition-colors cursor-pointer"
                        aria-label="Duplicate clause"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </Tooltip>
                    <Tooltip content="Remove Clause">
                      <button
                        type="button"
                        onClick={() => handleRemoveClause(index)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        aria-label="Remove clause"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </Tooltip>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Mode 2: Full Multi-Line Text Field (Synchronized 1:1 with Builder) */
        <div className="space-y-2">
          <textarea
            rows={7}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={"1. All invoices are payable upon receipt unless agreed otherwise.\n2. Government and authority fees are 100% payable in advance.\n3. Please include your Invoice Number on all bank transfers."}
            className="w-full px-4 py-3 text-xs lg:text-sm leading-relaxed rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151722] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500 font-sans"
          />
          <div className="flex items-center justify-between text-[11px] lg:text-xs text-slate-500 dark:text-slate-400 px-1">
            <span>Each line acts as an independent clause when switching back to Arrange Clauses mode.</span>
            <span className="font-mono">{value.length} / 20000 chars</span>
          </div>
        </div>
      )}

      {/* Optional Live Invoice Footer Preview */}
      {showLivePreview && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white text-slate-900 p-4 space-y-4 shadow-inner animate-in fade-in">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <span className="text-[11px] lg:text-xs font-black uppercase tracking-wider text-slate-500">
              Live Invoice Print Preview (Remittance &amp; Terms)
            </span>
            <span className="text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-full">
              Updates in Real Time
            </span>
          </div>

          {/* Bank Details Preview */}
          <div className="p-3.5 rounded-xl bg-amber-50/50 border border-amber-200/70">
            <div className="flex items-center gap-2 mb-2">
              <Landmark className="h-4 w-4 text-amber-600 shrink-0" />
              <span className="text-[11px] lg:text-xs font-black uppercase tracking-wider text-slate-900">
                Official Bank Remittance Details
              </span>
            </div>
            {hasAnyBankDetail ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs lg:text-[13px]">
                <div>
                  <span className="text-[10px] text-slate-500 font-semibold block uppercase">Account Name</span>
                  <span className="font-bold text-slate-900 break-words">{bankDetails?.accountName || "—"}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 font-semibold block uppercase">Bank</span>
                  <span className="font-bold text-slate-900 break-words">{bankDetails?.bankName || "—"}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 font-semibold block uppercase">A/C Number</span>
                  <span className="font-mono font-bold text-slate-900 break-all">{bankDetails?.accountNumber || "—"}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 font-semibold block uppercase">IBAN</span>
                  <span className="font-mono font-bold text-slate-900 break-all">{bankDetails?.iban || "—"}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 font-semibold block uppercase">SWIFT Code</span>
                  <span className="font-mono font-bold text-slate-900 break-all">{bankDetails?.swiftCode || "—"}</span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic">
                Fill in Account Name, Bank, A/C Number, IBAN, and SWIFT Code in Invoice Settings above to display them on invoices.
              </p>
            )}
          </div>

          {/* Terms & Conditions Preview */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="text-[11px] lg:text-xs font-black uppercase tracking-wider text-slate-900 mb-1.5">
              Terms &amp; Conditions
            </div>
            {clauses.length > 0 ? (
              <div className="space-y-1 text-xs lg:text-[13px] text-slate-700 leading-relaxed">
                {clauses.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">
                No terms &amp; conditions added yet.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
