import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Download,
  FileSpreadsheet,
  Info,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { CustomFormulaMode, CustomModRow, CustomTargetN } from '../types/poe2';
import { CustomDatabaseSearchItem } from '../utils/customModeEngine';
import {
  CustomDecimalSeparator,
  CustomExportScope,
  CustomImportMode,
  CustomPresetAiPromptContext,
  CustomPresetImportResult,
  buildCustomPresetAiPrompt,
  buildCustomPresetTsvFilename,
  exportCustomPresetToTsv,
  parseCustomPresetTextImport,
} from '../utils/customPresetTextCodec';
import { formatExportMultiplier } from '../utils/metaPresetTextCodec';
import { POE2_TRADE_STAT_FILTER_BUDGET } from '../utils/tradeUrlBuilder';

interface CustomPresetTextModalProps {
  isOpen: boolean;
  onClose: () => void;
  rows: CustomModRow[];
  dbSearchIndex: CustomDatabaseSearchItem[];
  categoryLabel?: string | null;
  itemNameOrBase?: string | null;
  formula: CustomFormulaMode;
  targetN: CustomTargetN;
  presetName?: string | null;
  onApplyImport: (result: CustomPresetImportResult) => void;
}

type ModalTab = 'export' | 'import';

const FORMAT_BADGE_LABELS: Record<CustomPresetImportResult['detectedFormat'], string> = {
  tsv: 'TSV',
  markdown: 'Markdown Table',
  semicolon: 'Semicolon CSV',
  csv: 'CSV',
  empty: '',
};

const SOURCE_BADGE_CLASSES: Record<string, string> = {
  EXPLICIT: 'bg-[#11241c] border-[#1f5c43] text-[#6ee7b7]',
  PSEUDO: 'bg-[#171d33] border-[#334680] text-[#93c5fd]',
  IMPLICIT: 'bg-[#1e1a2e] border-[#4b3b80] text-[#c4b5fd]',
  ENCHANT: 'bg-[#2a1720] border-[#6b2d45] text-[#fda4af]',
  DESECRATED: 'bg-[#1e2115] border-[#515c27] text-[#bef264]',
  FRACTURED: 'bg-[#272013] border-[#6b5324] text-[#fcd34d]',
  SANCTUM: 'bg-[#16252b] border-[#2d5d6e] text-[#67e8f9]',
  SKILL: 'bg-[#23192e] border-[#56337a] text-[#d8b4fe]',
  MANUAL: 'bg-[#261d0f] border-[#6b4f1d] text-[#fbbf24]',
};

async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below when clipboard API is blocked in an iframe or non-secure context
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    el.style.pointerEvents = 'none';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export const CustomPresetTextModal: React.FC<CustomPresetTextModalProps> = ({
  isOpen,
  onClose,
  rows,
  dbSearchIndex,
  categoryLabel,
  itemNameOrBase,
  formula,
  targetN,
  presetName,
  onApplyImport,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('export');
  const [exportScope, setExportScope] = useState<CustomExportScope>('full');
  const [decimalSeparator, setDecimalSeparator] = useState<CustomDecimalSeparator>('.');
  const [copiedMode, setCopiedMode] = useState<'tsv' | 'ai' | null>(null);

  const [importMode, setImportMode] = useState<CustomImportMode>('replace');
  const [importText, setImportText] = useState('');
  const [clipboardError, setClipboardError] = useState<string | null>(null);
  const [warningsExpanded, setWarningsExpanded] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setCopiedMode(null);
      setClipboardError(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const scopeBadgeText = useMemo(() => {
    const parts: string[] = [];
    if (itemNameOrBase?.trim()) parts.push(itemNameOrBase.trim());
    if (categoryLabel?.trim()) parts.push(categoryLabel.trim());
    parts.push(formula === 'span' ? 'Span' : 'Standard');
    return parts.join(' · ');
  }, [itemNameOrBase, categoryLabel, formula]);

  const aiContext = useMemo<CustomPresetAiPromptContext>(
    () => ({
      categoryLabel,
      itemNameOrBase,
      formula,
      targetN,
    }),
    [categoryLabel, itemNameOrBase, formula, targetN]
  );

  const exportResult = useMemo(() => {
    if (!isOpen) {
      return {
        tsvText: '',
        rowCount: 0,
        activeCount: rows.filter((r) => r.enabled).length,
        totalCount: rows.length,
      };
    }
    return exportCustomPresetToTsv({
      rows,
      scope: exportScope,
      decimalSeparator,
    });
  }, [isOpen, rows, exportScope, decimalSeparator]);

  const exportLineCount = useMemo(
    () => (exportResult.tsvText ? exportResult.tsvText.split('\n').length : 0),
    [exportResult.tsvText]
  );

  const dryRun = useMemo(() => {
    if (!isOpen || activeTab !== 'import') {
      return parseCustomPresetTextImport({
        rawText: '',
        currentRows: rows,
        importMode,
        dbSearchIndex,
      });
    }
    return parseCustomPresetTextImport({
      rawText: importText,
      currentRows: rows,
      importMode,
      dbSearchIndex,
    });
  }, [isOpen, activeTab, importText, rows, importMode, dbSearchIndex]);

  if (!isOpen) return null;

  const triggerCopiedBadge = (kind: 'tsv' | 'ai') => {
    setCopiedMode(kind);
    window.setTimeout(() => {
      setCopiedMode((curr) => (curr === kind ? null : curr));
    }, 2200);
  };

  const handleCopyTsv = async () => {
    const ok = await copyTextSafely(exportResult.tsvText);
    if (ok) triggerCopiedBadge('tsv');
  };

  const handleCopyAiPrompt = async () => {
    const dotExport =
      decimalSeparator === '.'
        ? exportResult
        : exportCustomPresetToTsv({
            rows,
            scope: exportScope,
            decimalSeparator: '.',
          });
    const promptText = buildCustomPresetAiPrompt(dotExport.tsvText, aiContext);
    const ok = await copyTextSafely(promptText);
    if (ok) triggerCopiedBadge('ai');
  };

  const handleDownloadTsv = () => {
    const filename = buildCustomPresetTsvFilename({
      itemNameOrBase,
      categoryLabel,
      presetName,
    });
    const blob = new Blob([exportResult.tsvText], {
      type: 'text/tab-separated-values;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePasteFromClipboard = async () => {
    setClipboardError(null);
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
        setClipboardError('Clipboard read unavailable here — press Ctrl+V inside the text box.');
        return;
      }
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setClipboardError('Clipboard is empty.');
        return;
      }
      setImportText(text);
    } catch {
      setClipboardError('Browser blocked clipboard read — click the box and press Ctrl+V.');
    }
  };

  const canApplyImport = dryRun.hasTableData && dryRun.matchedRowCount > 0;
  const previewRows = dryRun.changes.slice(0, 20);
  const remainingPreviewCount = Math.max(0, dryRun.changes.length - previewRows.length);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-text-modal-title"
      data-testid="custom-text-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl border border-[#3e3320] bg-[#121218] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#252432] bg-[#16151e]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#c89b3c]/15 border border-[#c89b3c]/45 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4 text-[#e0b455]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="custom-text-modal-title"
                  className="text-sm font-semibold text-[#f5f3ec] leading-tight truncate"
                >
                  Custom Sheet Text Export &amp; Import
                </h2>
                <span
                  data-testid="custom-text-scope-badge"
                  className="px-2 py-0.5 rounded bg-[#211c12] border border-[#6e5520] text-[10.5px] font-mono font-medium text-[#f5d07a] whitespace-nowrap"
                >
                  {scopeBadgeText}
                </span>
              </div>
              <p className="text-[11px] text-[#9c9990] leading-tight mt-0.5 truncate">
                Export your Custom sheet (Min, Max, Mult, Mode) to Excel or Gemini AI, then import back with automatic DB stat linking
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Custom Text modal"
            className="p-1.5 rounded-lg text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#242334] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Top Tabs */}
        <div className="px-5 pt-3 pb-2.5 border-b border-[#222230] bg-[#101016]">
          <div
            role="tablist"
            aria-label="Export or Import Custom text"
            className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#0b0b10] border border-[#242433]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'export'}
              data-testid="custom-text-tab-export"
              onClick={() => setActiveTab('export')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'export'
                  ? 'bg-[#2a2112] border border-[#c89b3c]/65 text-[#f5d07a]'
                  : 'border border-transparent text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#171722]'
              }`}
            >
              Export (Excel / AI Prompt)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'import'}
              data-testid="custom-text-tab-import"
              onClick={() => setActiveTab('import')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'import'
                  ? 'bg-[#c89b3c]/20 border border-[#c89b3c]/65 text-[#f5d07a]'
                  : 'border border-transparent text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#171722]'
              }`}
            >
              Import (Paste Table)
            </button>
          </div>
        </div>

        {/* Body */}
        {activeTab === 'export' ? (
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
            {/* Scope & Decimal Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#8f8c83]">
                  Scope
                </span>
                <div className="inline-flex rounded-md bg-[#0b0b10] border border-[#262635] p-0.5">
                  <button
                    type="button"
                    data-testid="custom-export-scope-full"
                    onClick={() => setExportScope('full')}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                      exportScope === 'full'
                        ? 'bg-[#252116] text-[#f5d07a] border border-[#7c6024]'
                        : 'text-[#9c9990] hover:text-[#ecebe6] border border-transparent'
                    }`}
                  >
                    Full List ({exportResult.totalCount})
                  </button>
                  <button
                    type="button"
                    data-testid="custom-export-scope-selected"
                    onClick={() => setExportScope('selected')}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                      exportScope === 'selected'
                        ? 'bg-[#252116] text-[#f5d07a] border border-[#7c6024]'
                        : 'text-[#9c9990] hover:text-[#ecebe6] border border-transparent'
                    }`}
                  >
                    Active Only ({exportResult.activeCount})
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#8f8c83]">
                  Decimals
                </span>
                <div className="inline-flex rounded-md bg-[#0b0b10] border border-[#262635] p-0.5">
                  <button
                    type="button"
                    data-testid="custom-export-dec-dot"
                    onClick={() => setDecimalSeparator('.')}
                    className={`px-2.5 py-1 rounded text-xs font-mono transition-colors cursor-pointer ${
                      decimalSeparator === '.'
                        ? 'bg-[#252116] text-[#f5d07a] border border-[#7c6024]'
                        : 'text-[#9c9990] hover:text-[#ecebe6] border border-transparent'
                    }`}
                  >
                    . (AI / Standard)
                  </button>
                  <button
                    type="button"
                    data-testid="custom-export-dec-comma"
                    onClick={() => setDecimalSeparator(',')}
                    className={`px-2.5 py-1 rounded text-xs font-mono transition-colors cursor-pointer ${
                      decimalSeparator === ','
                        ? 'bg-[#252116] text-[#f5d07a] border border-[#7c6024]'
                        : 'text-[#9c9990] hover:text-[#ecebe6] border border-transparent'
                    }`}
                  >
                    , (Excel PL/EU)
                  </button>
                </div>
              </div>
            </div>

            {exportResult.rowCount === 0 && (
              <div className="px-3 py-2 rounded-md bg-[#1f1b13] border border-[#5e4a21] text-xs text-[#f5d07a]">
                {exportResult.totalCount === 0
                  ? 'Your Custom Weight Sheet is empty. Add rows first or switch to Import (Paste Table) to build one directly from Excel or Gemini.'
                  : `No active rows are checked. Switch to Full List to export all ${exportResult.totalCount} rows.`}
              </div>
            )}

            {/* Preview Meta Bar */}
            <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#8f8c83]">
              <span>
                6-column TSV:{' '}
                <span className="text-[#c9c6be]">Source · Mod · Min · Max · Mult · Mode</span>
              </span>
              <span data-testid="custom-export-line-count" className="tabular-nums text-[#b5b2a8]">
                {exportResult.rowCount} rows · {exportLineCount} lines
              </span>
            </div>

            {/* Read-only TSV Preview */}
            <textarea
              readOnly
              wrap="off"
              value={exportResult.tsvText}
              data-testid="custom-export-preview"
              aria-label="Custom Sheet TSV Export Preview"
              onFocus={(e) => e.currentTarget.select()}
              className="w-full h-[290px] rounded-lg bg-[#0b0b0f] border border-[#262634] px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-[#dad7ce] focus:outline-none focus:border-[#c89b3c] resize-none overflow-auto"
            />

            <p className="text-[11px] text-[#8f8c83] leading-snug">
              Tip: <span className="text-[#dad7ce]">Copy with AI Prompt (Gemini)</span> wraps your
              sheet (always <span className="font-mono text-[#e0b455]">.</span> decimals) with your
              active Category, Formula, and Trade stat-filter budget. New rows pasted back auto-link
              against the official PoE 2 Trade stat catalog or import cleanly as{' '}
              <span className="font-mono text-[#fbbf24]">MANUAL</span>.
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
            {/* Import Mode & Clipboard Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#8f8c83]">
                  Import Mode
                </span>
                <div className="inline-flex rounded-md bg-[#0b0b10] border border-[#262635] p-0.5">
                  <button
                    type="button"
                    data-testid="custom-import-mode-replace"
                    onClick={() => setImportMode('replace')}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                      importMode === 'replace'
                        ? 'bg-[#c89b3c]/20 text-[#f5d07a] border border-[#c89b3c]/60'
                        : 'text-[#9c9990] hover:text-[#ecebe6] border border-transparent'
                    }`}
                  >
                    Replace all
                  </button>
                  <button
                    type="button"
                    data-testid="custom-import-mode-merge"
                    onClick={() => setImportMode('merge')}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                      importMode === 'merge'
                        ? 'bg-[#2a2146] text-[#ede9fe] border border-[#6d48bd]/60'
                        : 'text-[#9c9990] hover:text-[#ecebe6] border border-transparent'
                    }`}
                  >
                    Merge / Update
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="custom-import-paste-btn"
                  onClick={handlePasteFromClipboard}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-[#1a1a24] border border-[#2e2e3e] text-[#dad7ce] hover:border-[#c89b3c]/60 hover:text-[#f5f3ec] transition-colors cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Paste from Clipboard</span>
                </button>
                <button
                  type="button"
                  data-testid="custom-import-clear-btn"
                  onClick={() => {
                    setImportText('');
                    setClipboardError(null);
                  }}
                  disabled={!importText}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-[#16161e] border border-[#292938] text-[#9c9990] hover:text-[#fda4af] hover:border-[#6b2630] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              </div>
            </div>

            <p className="text-[11px] text-[#8f8c83]">
              {importMode === 'replace'
                ? 'Replace all: replaces your Custom sheet with the pasted rows. New rows auto-link to PoE 2 Trade DB stats when matched, or import as MANUAL (Calc Only).'
                : 'Merge / Update: keeps untouched rows, updates Min/Max/Mult/Mode for matched rows, and appends newly pasted DB-linked or MANUAL rows.'}
            </p>

            {clipboardError && (
              <div className="px-3 py-1.5 rounded-md bg-[#261a14] border border-[#6b4423] text-xs text-[#fdba74]">
                {clipboardError}
              </div>
            )}

            {/* Paste Textarea */}
            <textarea
              value={importText}
              onChange={(e) => {
                setImportText(e.target.value);
                if (clipboardError) setClipboardError(null);
              }}
              data-testid="custom-import-textarea"
              aria-label="Paste Custom Sheet TSV, Markdown Table, or CSV"
              placeholder="Paste 6-column TSV (Source, Mod, Min, Max, Mult, Mode) from Excel or a ```tsv block from Gemini — supports signed Mult, REQ, REQ:<min>, NOT, and auto-links new DB stats..."
              className="w-full h-[155px] rounded-lg bg-[#0b0b0f] border border-[#2a2a38] px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-[#ecebe6] placeholder:text-[#5c5a66] focus:outline-none focus:border-[#c89b3c] resize-y"
            />

            {/* Amber warning if DB-linked rows exceed PoE 2 Trade's ~35 stat filter budget */}
            {dryRun.hasTableData && dryRun.estimatedTradeStatCount > POE2_TRADE_STAT_FILTER_BUDGET && (
              <div
                data-testid="custom-import-budget-warning"
                className="px-3 py-2 rounded-md bg-[#291d0e] border border-[#96621c] flex items-center gap-2 text-xs text-[#fcd34d]"
              >
                <AlertTriangle className="w-4 h-4 text-[#f59e0b] shrink-0" />
                <span>
                  This sheet emits{' '}
                  <strong className="font-mono">
                    {dryRun.estimatedTradeStatCount} / {POE2_TRADE_STAT_FILTER_BUDGET} stats
                  </strong>{' '}
                  — PoE 2 Trade rejects queries exceeding ~35 stat filters. Trim low-impact DB rows before searching.
                </span>
              </div>
            )}

            {/* Live Dry-Run Summary Pills */}
            <div
              data-testid="custom-import-summary"
              className="flex flex-wrap items-center gap-2 text-xs"
            >
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#161620] border border-[#2d2d3d] font-mono tabular-nums text-[#dad7ce]">
                Result:{' '}
                <span className="text-[#f5f3ec] font-semibold">{dryRun.totalRowCount}</span>
                <span className="text-[#8f8c83]">(</span>
                <span className="text-[#6ee7b7] font-semibold">{dryRun.linkedCount}</span>
                <span className="text-[#9c9990]">DB</span>
                <span className="text-[#8f8c83]">·</span>
                <span className="text-[#fbbf24] font-semibold">{dryRun.manualCount}</span>
                <span className="text-[#9c9990]">Manual</span>
                <span className="text-[#8f8c83]">)</span>
              </span>

              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#14141c] border border-[#262634] font-mono tabular-nums text-[#a8a59c]">
                Updated: <span className="text-[#dad7ce] font-semibold">{dryRun.updatedCount}</span>
                <span className="text-[#5e5c68]">·</span>
                New DB:{' '}
                <span className="text-[#6ee7b7] font-semibold">+{dryRun.newLinkedCount}</span>
                <span className="text-[#5e5c68]">·</span>
                New Manual:{' '}
                <span className="text-[#fbbf24] font-semibold">+{dryRun.newManualCount}</span>
              </span>

              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#14141c] border border-[#262634] font-mono tabular-nums text-[#a8a59c]">
                Budget:{' '}
                <span
                  className={`font-semibold ${
                    dryRun.estimatedTradeStatCount > POE2_TRADE_STAT_FILTER_BUDGET
                      ? 'text-[#fbbf24]'
                      : 'text-[#6ee7b7]'
                  }`}
                >
                  {dryRun.estimatedTradeStatCount} / {POE2_TRADE_STAT_FILTER_BUDGET}
                </span>
              </span>

              {dryRun.hasTableData && FORMAT_BADGE_LABELS[dryRun.detectedFormat] && (
                <span className="ml-auto px-2 py-0.5 rounded bg-[#211c12] border border-[#5e4a21] text-[10.5px] font-mono text-[#f5d07a]">
                  Detected: {FORMAT_BADGE_LABELS[dryRun.detectedFormat]}
                </span>
              )}
            </div>

            {/* Matched Changes Preview List */}
            {previewRows.length > 0 && (
              <div className="rounded-lg border border-[#242432] bg-[#0e0e14] overflow-hidden">
                <div className="px-3 py-1.5 bg-[#151520] border-b border-[#222230] flex items-center justify-between text-[11px] font-mono text-[#9c9990]">
                  <span>Imported Rows Preview ({dryRun.changes.length})</span>
                  <span>Range · Mult / Mode</span>
                </div>
                <div
                  data-testid="custom-import-preview-list"
                  className="max-h-[155px] overflow-y-auto divide-y divide-[#1b1b26]"
                >
                  {previewRows.map((item) => {
                    const badgeClass =
                      SOURCE_BADGE_CLASSES[item.sourceLabel] ??
                      'bg-[#1c1c26] border-[#323244] text-[#b8b5ac]';
                    return (
                      <div
                        key={item.rowId}
                        className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`px-1.5 py-[1px] rounded border text-[9.5px] font-mono font-semibold shrink-0 ${badgeClass}`}
                          >
                            {item.sourceLabel}
                          </span>
                          {item.isNew && (
                            <span className="px-1 py-[1px] rounded bg-[#152822] border border-[#285c48] text-[9px] font-mono font-semibold text-[#6ee7b7] shrink-0">
                              NEW
                            </span>
                          )}
                          <span className="text-[#e4e2dc] truncate" title={item.label}>
                            {item.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10.5px] font-mono tabular-nums text-[#8f8c83]">
                            {item.min}–{item.max}
                          </span>
                          {item.mode === 'not' ? (
                            <span className="px-1.5 py-0.5 rounded bg-[#2d1419] border border-[#7f1d2e] text-[10.5px] font-mono font-semibold text-[#fda4af]">
                              NOT
                            </span>
                          ) : item.mode === 'req' ? (
                            <span className="px-1.5 py-0.5 rounded bg-[#2b210e] border border-[#a16c1d] text-[10.5px] font-mono font-semibold tabular-nums text-[#fde68a]">
                              {item.reqMin ? `REQ ≥ ${item.reqMin}` : 'REQ'}
                            </span>
                          ) : (
                            <span
                              className={`px-1.5 py-0.5 rounded border text-[10.5px] font-mono font-semibold tabular-nums ${
                                item.multiplier < 0
                                  ? 'bg-[#2a1715] border-[#8c433a] text-[#fca58a]'
                                  : 'bg-[#262013] border-[#6e5520] text-[#f5d07a]'
                              }`}
                            >
                              {formatExportMultiplier(item.multiplier, '.', true)}×
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {remainingPreviewCount > 0 && (
                    <div className="px-3 py-1.5 text-[11px] font-mono text-[#8f8c83] bg-[#12121a]">
                      …and {remainingPreviewCount} more imported{' '}
                      {remainingPreviewCount === 1 ? 'row' : 'rows'}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Expandable Warnings / Notes Box */}
            {dryRun.warnings.length > 0 && (
              <div className="rounded-lg border border-[#6b4d1b]/80 bg-[#1a150d] overflow-hidden">
                <button
                  type="button"
                  data-testid="custom-import-warnings-toggle"
                  onClick={() => setWarningsExpanded((v) => !v)}
                  className="w-full px-3 py-2 flex items-center justify-between gap-2 text-xs font-medium text-[#fcd34d] hover:bg-[#241c10] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Warnings / Notes ({dryRun.warnings.length})</span>
                  </span>
                  {warningsExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                  )}
                </button>
                {warningsExpanded && (
                  <div
                    data-testid="custom-import-warnings-list"
                    className="max-h-[145px] overflow-y-auto border-t border-[#4a3614] divide-y divide-[#2e2310] text-[11.5px]"
                  >
                    {dryRun.warnings.map((w, idx) => (
                      <div key={`${w.lineNumber}-${idx}`} className="px-3 py-1.5 flex items-start gap-2">
                        {w.severity === 'info' ? (
                          <Info className="w-3.5 h-3.5 text-[#93c5fd] shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-[#fbbf24] shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className={w.severity === 'info' ? 'text-[#bfdbfe]' : 'text-[#fde68a]'}>
                            {w.lineNumber > 0 ? (
                              <span className="font-mono text-[10.5px] opacity-80 mr-1.5">
                                L{w.lineNumber}:
                              </span>
                            ) : null}
                            {w.reason}
                          </div>
                          {w.rawText && w.lineNumber > 0 && (
                            <div className="font-mono text-[10.5px] text-[#9c9178] truncate mt-0.5">
                              {w.rawText}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Footer Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-3 border-t border-[#242432] bg-[#0f0f15]">
          {activeTab === 'export' ? (
            <>
              <button
                type="button"
                data-testid="custom-download-tsv-btn"
                onClick={handleDownloadTsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#181822] border border-[#2d2d3e] text-[#dad7ce] hover:border-[#c89b3c]/70 hover:text-[#f5f3ec] transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .tsv</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="custom-copy-tsv-btn"
                  onClick={handleCopyTsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#1b1b25] border border-[#3a3a4d] text-[#ecebe6] hover:bg-[#232330] hover:border-[#c89b3c]/60 transition-colors cursor-pointer"
                >
                  {copiedMode === 'tsv' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#34d399]" />
                      <span className="text-[#34d399]">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy TSV (Excel)</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  data-testid="custom-copy-ai-btn"
                  onClick={handleCopyAiPrompt}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold bg-[#c89b3c] text-[#0c0c10] hover:bg-[#ddb252] transition-colors cursor-pointer shadow-sm"
                >
                  {copiedMode === 'ai' ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied AI Prompt!</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Copy with AI Prompt (Gemini)</span>
                    </>
                  )}
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-md text-xs font-medium bg-[#181822] border border-[#2c2c3c] text-[#b5b2a8] hover:text-[#f5f3ec] hover:border-[#3e3e52] transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                data-testid="custom-apply-import-btn"
                disabled={!canApplyImport}
                onClick={() => onApplyImport(dryRun)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-semibold bg-[#c89b3c] text-[#0c0c10] hover:bg-[#ddb252] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-sm"
              >
                <Check className="w-3.5 h-3.5" />
                <span>
                  Apply Import
                  {canApplyImport ? ` (${dryRun.totalRowCount})` : ''}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
