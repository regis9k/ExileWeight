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
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { SelectedMetaModConfig } from '../types/poe2';
import { AggregatedMetaModPool } from '../utils/metaPresetEngine';
import {
  MetaDecimalSeparator,
  MetaDisabledScopeLookup,
  MetaExportScope,
  MetaExportSectionCode,
  MetaImportMode,
  MetaPresetAiPromptContext,
  MetaPresetImportResult,
  buildMetaPresetAiPrompt,
  buildMetaPresetTsvFilename,
  exportMetaPresetToTsv,
  formatExportMultiplier,
  parseMetaPresetTextImport,
} from '../utils/metaPresetTextCodec';

interface MetaPresetTextModalProps {
  isOpen: boolean;
  onClose: () => void;
  pool: AggregatedMetaModPool;
  selectedMods: SelectedMetaModConfig[];
  aiContext: MetaPresetAiPromptContext;
  disabledScopeLookup?: MetaDisabledScopeLookup | null;
  onEnableMissingScopeCategories?: (categoryIds: string[]) => void;
  onApplyImport: (result: MetaPresetImportResult) => void;
}

type ModalTab = 'export' | 'import';

const FORMAT_BADGE_LABELS: Record<MetaPresetImportResult['detectedFormat'], string> = {
  tsv: 'TSV',
  markdown: 'Markdown Table',
  semicolon: 'Semicolon CSV',
  csv: 'CSV',
  empty: '',
};

const SECTION_BADGE_CLASSES: Record<MetaExportSectionCode, string> = {
  PSEUDO: 'bg-[#17253a] border-[#2e5280] text-[#93c5fd]',
  BASE_PRE: 'bg-[#1c1a27] border-[#36324d] text-[#d4d2cc]',
  BASE_SUF: 'bg-[#1c1a27] border-[#36324d] text-[#d4d2cc]',
  DESEC_PRE: 'bg-[#1c231c] border-[#3a523a] text-[#a7f3d0]',
  DESEC_SUF: 'bg-[#1c231c] border-[#3a523a] text-[#a7f3d0]',
  OTHERWORLDLY_PRE: 'bg-[#1e254c] border-[#434f99] text-[#a5b4fc]',
  OTHERWORLDLY_SUF: 'bg-[#1e254c] border-[#434f99] text-[#a5b4fc]',
  GENESIS_PRE: 'bg-[#113329] border-[#24705a] text-[#6ee7b7]',
  GENESIS_SUF: 'bg-[#113329] border-[#24705a] text-[#6ee7b7]',
  ESSENCE_PRE: 'bg-[#261c32] border-[#573a78] text-[#ddd6fe]',
  ESSENCE_SUF: 'bg-[#261c32] border-[#573a78] text-[#ddd6fe]',
  VAAL: 'bg-[#2c1518] border-[#6b2630] text-[#fda4af]',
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

export const MetaPresetTextModal: React.FC<MetaPresetTextModalProps> = ({
  isOpen,
  onClose,
  pool,
  selectedMods,
  aiContext,
  disabledScopeLookup,
  onEnableMissingScopeCategories,
  onApplyImport,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('export');
  const [exportScope, setExportScope] = useState<MetaExportScope>('full');
  const [decimalSeparator, setDecimalSeparator] = useState<MetaDecimalSeparator>('.');
  const [copiedMode, setCopiedMode] = useState<'tsv' | 'ai' | null>(null);

  const [importMode, setImportMode] = useState<MetaImportMode>('replace');
  const [importText, setImportText] = useState('');
  const [clipboardError, setClipboardError] = useState<string | null>(null);
  const [warningsExpanded, setWarningsExpanded] = useState(false);

  // Reset transient feedback when opening the modal
  useEffect(() => {
    if (isOpen) {
      setCopiedMode(null);
      setClipboardError(null);
    }
  }, [isOpen]);

  // Close on Escape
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

  const exportResult = useMemo(() => {
    if (!isOpen) {
      return { tsvText: '', rowCount: 0, selectedCount: selectedMods.length, totalPoolCount: pool.allEntries.length };
    }
    return exportMetaPresetToTsv({
      pool,
      selectedMods,
      scope: exportScope,
      decimalSeparator,
    });
  }, [isOpen, pool, selectedMods, exportScope, decimalSeparator]);

  const exportLineCount = useMemo(
    () => (exportResult.tsvText ? exportResult.tsvText.split('\n').length : 0),
    [exportResult.tsvText]
  );

  const dryRun = useMemo(() => {
    if (!isOpen || activeTab !== 'import') {
      return parseMetaPresetTextImport('', pool, importMode, selectedMods, disabledScopeLookup);
    }
    return parseMetaPresetTextImport(importText, pool, importMode, selectedMods, disabledScopeLookup);
  }, [isOpen, activeTab, importText, pool, importMode, selectedMods, disabledScopeLookup]);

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
    // AI prompt always uses dot `.` decimals regardless of the Excel decimal toggle
    const dotExport =
      decimalSeparator === '.'
        ? exportResult
        : exportMetaPresetToTsv({
            pool,
            selectedMods,
            scope: exportScope,
            decimalSeparator: '.',
          });
    const promptText = buildMetaPresetAiPrompt(dotExport.tsvText, aiContext);
    const ok = await copyTextSafely(promptText);
    if (ok) triggerCopiedBadge('ai');
  };

  const handleDownloadTsv = () => {
    const filename = buildMetaPresetTsvFilename(aiContext.presetName);
    const blob = new Blob([exportResult.tsvText], { type: 'text/tab-separated-values;charset=utf-8' });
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
  const previewRows = dryRun.changes.slice(0, 15);
  const remainingPreviewCount = Math.max(0, dryRun.changes.length - previewRows.length);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="meta-text-modal-title"
      data-testid="meta-text-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl border border-[#362c52] bg-[#121218] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#252436] bg-[#161522]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#2e1f52]/80 border border-[#6d48bd]/60 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4 text-[#ddd6fe]" />
            </div>
            <div className="min-w-0">
              <h2
                id="meta-text-modal-title"
                className="text-sm font-semibold text-[#f5f3ec] leading-tight truncate"
              >
                Meta-Preset Text Export &amp; Import
              </h2>
              <p className="text-[11px] text-[#9c9990] leading-tight mt-0.5 truncate">
                Edit weights in Excel / Google Sheets or paste with an AI prompt into Gemini, then import back (Mult &amp; NOT)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Meta-Preset Text modal"
            className="p-1.5 rounded-lg text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#242334] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Top Tabs */}
        <div className="px-5 pt-3 pb-2.5 border-b border-[#222230] bg-[#101016]">
          <div
            role="tablist"
            aria-label="Export or Import Meta-Preset text"
            className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#0b0b10] border border-[#242433]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'export'}
              data-testid="meta-text-tab-export"
              onClick={() => setActiveTab('export')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'export'
                  ? 'bg-[#2b2048] border border-[#6d48bd]/70 text-[#ede9fe]'
                  : 'border border-transparent text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#171722]'
              }`}
            >
              Export (Excel / AI Prompt)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'import'}
              data-testid="meta-text-tab-import"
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
              {/* Scope Toggle */}
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#8f8c83]">
                  Scope
                </span>
                <div className="inline-flex rounded-md bg-[#0b0b10] border border-[#262635] p-0.5">
                  <button
                    type="button"
                    data-testid="meta-export-scope-full"
                    onClick={() => setExportScope('full')}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                      exportScope === 'full'
                        ? 'bg-[#2a2146] text-[#ede9fe] border border-[#6d48bd]/60'
                        : 'text-[#9c9990] hover:text-[#ecebe6] border border-transparent'
                    }`}
                  >
                    Full Pool (All {exportResult.totalPoolCount})
                  </button>
                  <button
                    type="button"
                    data-testid="meta-export-scope-selected"
                    onClick={() => setExportScope('selected')}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                      exportScope === 'selected'
                        ? 'bg-[#2a2146] text-[#ede9fe] border border-[#6d48bd]/60'
                        : 'text-[#9c9990] hover:text-[#ecebe6] border border-transparent'
                    }`}
                  >
                    Selected Only ({exportResult.selectedCount})
                  </button>
                </div>
              </div>

              {/* Decimal Separator Toggle */}
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#8f8c83]">
                  Decimals
                </span>
                <div className="inline-flex rounded-md bg-[#0b0b10] border border-[#262635] p-0.5">
                  <button
                    type="button"
                    data-testid="meta-export-dec-dot"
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
                    data-testid="meta-export-dec-comma"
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

            {exportScope === 'selected' && exportResult.rowCount === 0 && (
              <div className="px-3 py-2 rounded-md bg-[#1a1824] border border-[#3a3154] text-xs text-[#c4b5fd]">
                No mods are currently selected. Switch to <span className="font-semibold">Full Pool</span> to export all {exportResult.totalPoolCount} available mods for Excel or Gemini weighting.
              </div>
            )}

            {/* Preview Meta Bar */}
            <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#8f8c83]">
              <span>
                6-column TSV: <span className="text-[#c9c6be]">Section · Mod · Mult · Mode · Slots · Range</span>
              </span>
              <span data-testid="meta-export-line-count" className="tabular-nums text-[#b5b2a8]">
                {exportResult.rowCount} mods · {exportLineCount} lines
              </span>
            </div>

            {/* Read-only TSV Preview */}
            <textarea
              readOnly
              wrap="off"
              value={exportResult.tsvText}
              data-testid="meta-export-preview"
              aria-label="Meta-Preset TSV Export Preview"
              onFocus={(e) => e.currentTarget.select()}
              className="w-full h-[290px] rounded-lg bg-[#0b0b0f] border border-[#262634] px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-[#dad7ce] focus:outline-none focus:border-[#6d48bd] resize-none overflow-auto"
            />

            <p className="text-[11px] text-[#8f8c83] leading-snug">
              Tip: <span className="text-[#dad7ce]">Copy with AI Prompt (Gemini)</span> wraps this table (always using <span className="font-mono text-[#e0b455]">.</span> decimals) with your active Gear Scope, Defense Base, and Auto-Holistic context so an AI can return a 1-click importable table.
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
                    data-testid="meta-import-mode-replace"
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
                    data-testid="meta-import-mode-merge"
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
                  data-testid="meta-import-paste-btn"
                  onClick={handlePasteFromClipboard}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-[#1a1a24] border border-[#2e2e3e] text-[#dad7ce] hover:border-[#c89b3c]/60 hover:text-[#f5f3ec] transition-colors cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Paste from Clipboard</span>
                </button>
                <button
                  type="button"
                  data-testid="meta-import-clear-btn"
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
                ? 'Replace all: clears current Meta-Preset selections and activates only rows with Mult > 0 or Mode = NOT.'
                : 'Merge / Update: keeps untouched mods, updates weights/NOT for matched rows, and unchecks matched rows whose Mult is blank or 0.'}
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
              data-testid="meta-import-textarea"
              aria-label="Paste Meta-Preset TSV, Markdown Table, or CSV"
              placeholder="Paste TSV from Excel / Google Sheets, Markdown table from Gemini (prose & ```tsv fences are auto-stripped), or CSV..."
              className="w-full h-[155px] rounded-lg bg-[#0b0b0f] border border-[#2a2a38] px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-[#ecebe6] placeholder:text-[#5c5a66] focus:outline-none focus:border-[#c89b3c] resize-y"
            />

            {/* Live Dry-Run Summary Pills */}
            <div
              data-testid="meta-import-summary"
              className="flex flex-wrap items-center gap-2 text-xs"
            >
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#161620] border border-[#2d2d3d] font-mono tabular-nums text-[#dad7ce]">
                Will activate:{' '}
                <span className="text-[#f5f3ec] font-semibold">{dryRun.totalActiveCount}</span>
                <span className="text-[#8f8c83]">(</span>
                <span className="text-[#e0b455] font-semibold">{dryRun.weightedCount}</span>
                <span className="text-[#9c9990]">weighted</span>
                <span className="text-[#8f8c83]">·</span>
                <span className="text-[#fda4af] font-semibold">{dryRun.notCount}</span>
                <span className="text-[#9c9990]">not</span>
                <span className="text-[#8f8c83]">)</span>
              </span>

              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#14141c] border border-[#262634] font-mono tabular-nums text-[#a8a59c]">
                Cleared: <span className="text-[#dad7ce] font-semibold">{dryRun.clearedCount}</span>
                <span className="text-[#5e5c68]">·</span>
                Unchanged: <span className="text-[#dad7ce] font-semibold">{dryRun.unchangedCount}</span>
              </span>

              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-mono tabular-nums ${
                  dryRun.warnings.length > 0
                    ? 'bg-[#261d10] border-[#78531b] text-[#fcd34d]'
                    : 'bg-[#14141c] border-[#262634] text-[#8f8c83]'
                }`}
              >
                Warnings: <span className="font-semibold">{dryRun.warnings.length}</span>
              </span>

              {dryRun.hasTableData && FORMAT_BADGE_LABELS[dryRun.detectedFormat] && (
                <span className="ml-auto px-2 py-0.5 rounded bg-[#1b182a] border border-[#3a2f56] text-[10.5px] font-mono text-[#c4b5fd]">
                  Detected: {FORMAT_BADGE_LABELS[dryRun.detectedFormat]}
                </span>
              )}
            </div>

            {/* Matched Changes Preview List */}
            {previewRows.length > 0 && (
              <div className="rounded-lg border border-[#242432] bg-[#0e0e14] overflow-hidden">
                <div className="px-3 py-1.5 bg-[#151520] border-b border-[#222230] flex items-center justify-between text-[11px] font-mono text-[#9c9990]">
                  <span>Matched Preview ({dryRun.changes.length})</span>
                  <span>Mult / Mode</span>
                </div>
                <div
                  data-testid="meta-import-preview-list"
                  className="max-h-[150px] overflow-y-auto divide-y divide-[#1b1b26]"
                >
                  {previewRows.map((item) => (
                    <div
                      key={`${item.poolKey}-${item.action}`}
                      className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`px-1.5 py-[1px] rounded border text-[9.5px] font-mono font-semibold shrink-0 ${
                            SECTION_BADGE_CLASSES[item.sectionCode]
                          }`}
                        >
                          {item.sectionCode}
                        </span>
                        <span className="text-[#e4e2dc] truncate" title={item.text}>
                          {item.text}
                        </span>
                      </div>
                      <div className="shrink-0">
                        {item.action === 'not' ? (
                          <span className="px-1.5 py-0.5 rounded bg-[#2d1419] border border-[#7f1d2e] text-[10.5px] font-mono font-semibold text-[#fda4af]">
                            NOT
                          </span>
                        ) : item.action === 'clear' ? (
                          <span className="px-1.5 py-0.5 rounded bg-[#1c1c24] border border-[#343444] text-[10.5px] font-mono text-[#9c9990]">
                            Clear
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-[#262013] border border-[#6e5520] text-[10.5px] font-mono font-semibold tabular-nums text-[#f5d07a]">
                            {formatExportMultiplier(item.multiplier, '.')}×
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                  {remainingPreviewCount > 0 && (
                    <div className="px-3 py-1.5 text-[11px] font-mono text-[#8f8c83] bg-[#12121a]">
                      …and {remainingPreviewCount} more matched {remainingPreviewCount === 1 ? 'mod' : 'mods'}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Disabled Build Gear Scope 1-Click Fix Banner */}
            {dryRun.missingScopeCategories.length > 0 && (
              <div
                data-testid="meta-import-missing-scope-banner"
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[#a16c1d]/80 bg-[#23190b] text-xs"
              >
                <div className="flex items-center gap-2 min-w-0 text-[#fde68a]">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
                  <span className="leading-snug">
                    <span className="font-semibold tabular-nums">
                      {dryRun.outOfScopeRowCount}{' '}
                      {dryRun.outOfScopeRowCount === 1 ? 'row belongs' : 'rows belong'}
                    </span>{' '}
                    to disabled Build Gear Scope{' '}
                    {dryRun.missingScopeCategories.length === 1 ? 'slot' : 'slots'}:{' '}
                    <span className="font-semibold text-[#fef3c7]">
                      {dryRun.missingScopeCategories.map((c) => c.category).join(', ')}
                    </span>
                  </span>
                </div>
                {onEnableMissingScopeCategories && (
                  <button
                    type="button"
                    data-testid="meta-import-enable-missing-slots-btn"
                    onClick={() =>
                      onEnableMissingScopeCategories(
                        dryRun.missingScopeCategories.map((c) => c.categoryId)
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-semibold bg-[#c89b3c] text-[#0c0c10] hover:bg-[#ddb252] transition-colors cursor-pointer shrink-0 shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Enable Missing Slots</span>
                  </button>
                )}
              </div>
            )}

            {/* Expandable Warnings / Unrecognized Lines Box */}
            {dryRun.warnings.length > 0 && (
              <div className="rounded-lg border border-[#6b4d1b]/80 bg-[#1a150d] overflow-hidden">
                <button
                  type="button"
                  data-testid="meta-import-warnings-toggle"
                  onClick={() => setWarningsExpanded((v) => !v)}
                  className="w-full px-3 py-2 flex items-center justify-between gap-2 text-xs font-medium text-[#fcd34d] hover:bg-[#241c10] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Warnings / Unrecognized lines ({dryRun.warnings.length})</span>
                  </span>
                  {warningsExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                  )}
                </button>
                {warningsExpanded && (
                  <div
                    data-testid="meta-import-warnings-list"
                    className="max-h-[140px] overflow-y-auto border-t border-[#4a3614] divide-y divide-[#2e2310] text-[11.5px]"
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
                data-testid="meta-download-tsv-btn"
                onClick={handleDownloadTsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#181822] border border-[#2d2d3e] text-[#dad7ce] hover:border-[#6d48bd]/70 hover:text-[#f5f3ec] transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .tsv</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="meta-copy-tsv-btn"
                  onClick={handleCopyTsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#1e1b30] border border-[#4c3a78] text-[#ede9fe] hover:bg-[#292344] hover:border-[#7c5cc2] transition-colors cursor-pointer"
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
                  data-testid="meta-copy-ai-btn"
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
                data-testid="meta-apply-import-btn"
                disabled={!canApplyImport}
                onClick={() => onApplyImport(dryRun)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-semibold bg-[#c89b3c] text-[#0c0c10] hover:bg-[#ddb252] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-sm"
              >
                <Check className="w-3.5 h-3.5" />
                <span>
                  Apply Import
                  {canApplyImport ? ` (${dryRun.totalActiveCount})` : ''}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
