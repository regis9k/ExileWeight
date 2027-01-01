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
import { SelectedModConfig } from '../types/poe2';
import { getDefenseSubtypeShortLabel, isWaystoneCategory } from '../data/categories';
import { formatExportMultiplier } from '../utils/metaPresetTextCodec';
import {
  RareDecimalSeparator,
  RareExportScope,
  RareExportSectionCode,
  RareImportMode,
  RarePresetAiPromptContext,
  RarePresetExportPool,
  RarePresetImportResult,
  buildRarePresetAiPrompt,
  buildRarePresetTsvFilename,
  exportRarePresetToTsv,
  isFarmingUtilityCategory,
  parseRarePresetTextImport,
} from '../utils/rarePresetTextCodec';
import { POE2_TRADE_STAT_FILTER_BUDGET } from '../utils/tradeUrlBuilder';

interface RarePresetTextModalProps {
  isOpen: boolean;
  onClose: () => void;
  pool: RarePresetExportPool;
  selectedMods: SelectedModConfig[];
  presetName?: string | null;
  waystoneTierMin?: string;
  waystoneTierMax?: string;
  onApplyImport: (result: RarePresetImportResult) => void;
}

type ModalTab = 'export' | 'import';

const FORMAT_BADGE_LABELS: Record<RarePresetImportResult['detectedFormat'], string> = {
  tsv: 'TSV',
  markdown: 'Markdown Table',
  semicolon: 'Semicolon CSV',
  csv: 'CSV',
  empty: '',
};

const SECTION_BADGE_CLASSES: Record<RareExportSectionCode, string> = {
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

export const RarePresetTextModal: React.FC<RarePresetTextModalProps> = ({
  isOpen,
  onClose,
  pool,
  selectedMods,
  presetName,
  waystoneTierMin,
  waystoneTierMax,
  onApplyImport,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('export');
  const [exportScope, setExportScope] = useState<RareExportScope>('full');
  const [decimalSeparator, setDecimalSeparator] = useState<RareDecimalSeparator>('.');
  const [copiedMode, setCopiedMode] = useState<'tsv' | 'ai' | null>(null);

  const [importMode, setImportMode] = useState<RareImportMode>('replace');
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

  const scopeBadgeText = useMemo(() => {
    const parts: string[] = [pool.category.label];
    if (pool.baseType) {
      parts.push(pool.baseType);
    } else if (pool.category.hasDefenseSubtypes) {
      const defShort =
        pool.defenseSubtype !== 'all'
          ? getDefenseSubtypeShortLabel(pool.defenseSubtype) ?? pool.defenseSubtype.toUpperCase()
          : 'ALL';
      parts.push(defShort);
    }
    parts.push(`ilvl ${pool.maxIlvl}`);
    return parts.join(' · ');
  }, [pool.category.label, pool.category.hasDefenseSubtypes, pool.baseType, pool.defenseSubtype, pool.maxIlvl]);

  const holisticActive = pool.holisticLocalModIds.size > 0;
  const farmingUtility = isFarmingUtilityCategory(pool.category);
  const isWaystone = isWaystoneCategory(pool.category);

  const aiContext = useMemo<RarePresetAiPromptContext>(() => {
    const holisticExcludedModTexts: string[] = [];
    if (holisticActive) {
      for (const entry of pool.entries) {
        if (entry.isHolisticSuppressed) {
          holisticExcludedModTexts.push(entry.mod.text);
        }
      }
    }
    return {
      category: pool.category,
      baseType: pool.baseType,
      defenseSubtype: pool.defenseSubtype,
      maxIlvl: pool.maxIlvl,
      presetName,
      holisticActive,
      holisticSummaryLabel: pool.holisticSummaryLabel,
      holisticExcludedModTexts,
      waystoneTierMin,
      waystoneTierMax,
    };
  }, [
    pool.category,
    pool.baseType,
    pool.defenseSubtype,
    pool.maxIlvl,
    pool.entries,
    pool.holisticSummaryLabel,
    presetName,
    holisticActive,
    waystoneTierMin,
    waystoneTierMax,
  ]);

  const exportResult = useMemo(() => {
    if (!isOpen) {
      return {
        tsvText: '',
        rowCount: 0,
        selectedCount: selectedMods.length,
        totalPoolCount: pool.entries.length,
      };
    }
    return exportRarePresetToTsv({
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
      return parseRarePresetTextImport('', pool, importMode, selectedMods);
    }
    return parseRarePresetTextImport(importText, pool, importMode, selectedMods);
  }, [isOpen, activeTab, importText, pool, importMode, selectedMods]);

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
        : exportRarePresetToTsv({
            pool,
            selectedMods,
            scope: exportScope,
            decimalSeparator: '.',
          });
    const promptText = buildRarePresetAiPrompt(dotExport.tsvText, aiContext);
    const ok = await copyTextSafely(promptText);
    if (ok) triggerCopiedBadge('ai');
  };

  const handleDownloadTsv = () => {
    const filename = buildRarePresetTsvFilename({
      categoryLabel: pool.category.label,
      baseType: pool.baseType,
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
      aria-labelledby="rare-text-modal-title"
      data-testid="rare-text-modal"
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
                  id="rare-text-modal-title"
                  className="text-sm font-semibold text-[#f5f3ec] leading-tight truncate"
                >
                  Rare / Craft Text Export &amp; Import
                </h2>
                <span
                  data-testid="rare-text-scope-badge"
                  className="px-2 py-0.5 rounded bg-[#211c12] border border-[#6e5520] text-[10.5px] font-mono font-medium text-[#f5d07a] whitespace-nowrap"
                >
                  {scopeBadgeText}
                </span>
                {holisticActive && pool.holisticSummaryLabel && (
                  <span className="px-1.5 py-0.5 rounded bg-[#0f241c] border border-[#1f6b52] text-[10px] font-mono text-[#6ee7b7] whitespace-nowrap">
                    Holistic: {pool.holisticSummaryLabel}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#9c9990] leading-tight mt-0.5 truncate">
                Export the active narrowed mod pool to Excel or Gemini AI, then 1-click import weights, REQ, and NOT back
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Rare / Craft Text modal"
            className="p-1.5 rounded-lg text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#242334] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Top Tabs */}
        <div className="px-5 pt-3 pb-2.5 border-b border-[#222230] bg-[#101016]">
          <div
            role="tablist"
            aria-label="Export or Import Rare / Craft text"
            className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#0b0b10] border border-[#242433]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'export'}
              data-testid="rare-text-tab-export"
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
              data-testid="rare-text-tab-import"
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
                    data-testid="rare-export-scope-full"
                    onClick={() => setExportScope('full')}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                      exportScope === 'full'
                        ? 'bg-[#252116] text-[#f5d07a] border border-[#7c6024]'
                        : 'text-[#9c9990] hover:text-[#ecebe6] border border-transparent'
                    }`}
                  >
                    Full Pool ({exportResult.totalPoolCount})
                  </button>
                  <button
                    type="button"
                    data-testid="rare-export-scope-selected"
                    onClick={() => setExportScope('selected')}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                      exportScope === 'selected'
                        ? 'bg-[#252116] text-[#f5d07a] border border-[#7c6024]'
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
                    data-testid="rare-export-dec-dot"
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
                    data-testid="rare-export-dec-comma"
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
              <div className="px-3 py-2 rounded-md bg-[#1f1b13] border border-[#5e4a21] text-xs text-[#f5d07a]">
                No mods are currently selected. Switch to <span className="font-semibold">Full Pool</span> to export all {exportResult.totalPoolCount} rollable mods for Excel or Gemini weighting.
              </div>
            )}

            {/* Preview Meta Bar */}
            <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#8f8c83]">
              <span>
                5-column TSV: <span className="text-[#c9c6be]">Section · Mod · Mult · Mode · Range</span>
              </span>
              <span data-testid="rare-export-line-count" className="tabular-nums text-[#b5b2a8]">
                {exportResult.rowCount} mods · {exportLineCount} lines
              </span>
            </div>

            {/* Read-only TSV Preview */}
            <textarea
              readOnly
              wrap="off"
              value={exportResult.tsvText}
              data-testid="rare-export-preview"
              aria-label="Rare / Craft TSV Export Preview"
              onFocus={(e) => e.currentTarget.select()}
              className="w-full h-[290px] rounded-lg bg-[#0b0b0f] border border-[#262634] px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-[#dad7ce] focus:outline-none focus:border-[#c89b3c] resize-none overflow-auto"
            />

            <p className="text-[11px] text-[#8f8c83] leading-snug">
              Tip: <span className="text-[#dad7ce]">Copy with AI Prompt (Gemini)</span> uses the{' '}
              <span className="text-[#e0b455]">
                {isWaystone
                  ? 'Waystone (Signed Least-Bad + Bonus)'
                  : farmingUtility
                    ? 'Farming / Utility'
                    : 'Combat Gear & Jewels'}
              </span>{' '}
              prompt profile (always <span className="font-mono text-[#e0b455]">.</span> decimals
              {holisticActive ? ', auto-excluding IN HOLISTIC local mods' : ''}) so Gemini returns a 1-click importable table with{' '}
              {isWaystone ? (
                <>
                  <span className="font-mono text-[#6ee7b7]">+Mult</span>,{' '}
                  <span className="font-mono text-[#fca58a]">-Mult</span>, and{' '}
                  <span className="font-mono text-[#fda4af]">NOT</span> (≤ 30 rows budget).
                </>
              ) : (
                <>
                  <span className="font-mono text-[#dad7ce]">Mult</span>,{' '}
                  <span className="font-mono text-[#f5d07a]">REQ</span>, and{' '}
                  <span className="font-mono text-[#fda4af]">NOT</span>.
                </>
              )}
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
                    data-testid="rare-import-mode-replace"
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
                    data-testid="rare-import-mode-merge"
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
                  data-testid="rare-import-paste-btn"
                  onClick={handlePasteFromClipboard}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-[#1a1a24] border border-[#2e2e3e] text-[#dad7ce] hover:border-[#c89b3c]/60 hover:text-[#f5f3ec] transition-colors cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Paste from Clipboard</span>
                </button>
                <button
                  type="button"
                  data-testid="rare-import-clear-btn"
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
                ? isWaystone
                  ? 'Replace all: clears current selections and activates rows with signed Mult (+bonus / -penalty), Mode = REQ / REQ:<min>, or Mode = NOT.'
                  : 'Replace all: clears current selections and activates only rows with Mult > 0, Mode = REQ / REQ:<min>, or Mode = NOT.'
                : 'Merge / Update: keeps untouched mods, updates weights/REQ/NOT for matched rows, and unchecks matched weighted rows whose Mult is blank or 0.'}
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
              data-testid="rare-import-textarea"
              aria-label="Paste Rare / Craft TSV, Markdown Table, or CSV"
              placeholder={
                isWaystone
                  ? 'Paste Waystone TSV from Excel or a ```tsv block from Gemini (supports +Mult bonus, -Mult penalty, and NOT)...'
                  : 'Paste TSV from Excel / Google Sheets or a ```tsv block from Gemini (supports Mult, REQ, REQ:<min>, and NOT)...'
              }
              className="w-full h-[155px] rounded-lg bg-[#0b0b0f] border border-[#2a2a38] px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-[#ecebe6] placeholder:text-[#5c5a66] focus:outline-none focus:border-[#c89b3c] resize-y"
            />

            {/* Amber warning if imported table exceeds PoE 2 Trade's ~35 stat filter budget */}
            {dryRun.hasTableData && dryRun.estimatedTradeStatCount > POE2_TRADE_STAT_FILTER_BUDGET && (
              <div
                data-testid="rare-import-budget-warning"
                className="px-3 py-2 rounded-md bg-[#291d0e] border border-[#96621c] flex items-center gap-2 text-xs text-[#fcd34d]"
              >
                <AlertTriangle className="w-4 h-4 text-[#f59e0b] shrink-0" />
                <span>
                  This table emits{' '}
                  <strong className="font-mono">
                    {dryRun.estimatedTradeStatCount} / {POE2_TRADE_STAT_FILTER_BUDGET} stats
                  </strong>{' '}
                  — PoE 2 Trade rejects queries exceeding ~35 stat filters. Trim low-impact mods before searching.
                </span>
              </div>
            )}

            {/* Live Dry-Run Summary Pills */}
            <div
              data-testid="rare-import-summary"
              className="flex flex-wrap items-center gap-2 text-xs"
            >
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#161620] border border-[#2d2d3d] font-mono tabular-nums text-[#dad7ce]">
                Will activate:{' '}
                <span className="text-[#f5f3ec] font-semibold">{dryRun.totalActiveCount}</span>
                <span className="text-[#8f8c83]">(</span>
                {isWaystone ? (
                  <span
                    data-testid="rare-import-waystone-breakdown"
                    className="inline-flex items-center gap-1.5"
                  >
                    <span className="text-[#6ee7b7] font-semibold">+{dryRun.bonusCount} bonus</span>
                    <span className="text-[#8f8c83]">·</span>
                    <span className="text-[#fca58a] font-semibold">-{dryRun.penaltyCount} penalty</span>
                    <span className="text-[#8f8c83]">·</span>
                    <span className="text-[#fda4af] font-semibold">{dryRun.notCount} not</span>
                    {dryRun.reqCount > 0 && (
                      <>
                        <span className="text-[#8f8c83]">·</span>
                        <span className="text-[#fde68a] font-semibold">{dryRun.reqCount} req</span>
                      </>
                    )}
                  </span>
                ) : (
                  <>
                    <span className="text-[#e0b455] font-semibold">{dryRun.weightedCount}</span>
                    <span className="text-[#9c9990]">weighted</span>
                    <span className="text-[#8f8c83]">·</span>
                    <span className="text-[#fde68a] font-semibold">{dryRun.reqCount}</span>
                    <span className="text-[#9c9990]">req</span>
                    <span className="text-[#8f8c83]">·</span>
                    <span className="text-[#fda4af] font-semibold">{dryRun.notCount}</span>
                    <span className="text-[#9c9990]">not</span>
                    {dryRun.countModeCount > 0 && (
                      <>
                        <span className="text-[#8f8c83]">·</span>
                        <span className="text-[#6ee7b7] font-semibold">{dryRun.countModeCount}</span>
                        <span className="text-[#9c9990]">count</span>
                      </>
                    )}
                  </>
                )}
                <span className="text-[#8f8c83]">)</span>
              </span>

              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#14141c] border border-[#262634] font-mono tabular-nums text-[#a8a59c]">
                Cleared: <span className="text-[#dad7ce] font-semibold">{dryRun.clearedCount}</span>
                <span className="text-[#5e5c68]">·</span>
                Unchanged:{' '}
                <span className="text-[#dad7ce] font-semibold">{dryRun.unchangedCount}</span>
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
                <span className="ml-auto px-2 py-0.5 rounded bg-[#211c12] border border-[#5e4a21] text-[10.5px] font-mono text-[#f5d07a]">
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
                  data-testid="rare-import-preview-list"
                  className="max-h-[155px] overflow-y-auto divide-y divide-[#1b1b26]"
                >
                  {previewRows.map((item) => (
                    <div
                      key={`${item.modId}-${item.action}`}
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
                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.action === 'not' ? (
                          <span className="px-1.5 py-0.5 rounded bg-[#2d1419] border border-[#7f1d2e] text-[10.5px] font-mono font-semibold text-[#fda4af]">
                            NOT
                          </span>
                        ) : item.action === 'clear' ? (
                          <span className="px-1.5 py-0.5 rounded bg-[#1c1c24] border border-[#343444] text-[10.5px] font-mono text-[#9c9990]">
                            Clear
                          </span>
                        ) : item.action === 'req' ? (
                          <>
                            {item.multiplier !== 0 && (
                              <span
                                className={`px-1.5 py-0.5 rounded border text-[10.5px] font-mono font-semibold tabular-nums ${
                                  item.multiplier < 0
                                    ? 'bg-[#2a1715] border-[#8c433a] text-[#fca58a]'
                                    : 'bg-[#262013] border-[#6e5520] text-[#f5d07a]'
                                }`}
                              >
                                {formatExportMultiplier(item.multiplier, '.', isWaystone)}×
                              </span>
                            )}
                            <span className="px-1.5 py-0.5 rounded bg-[#2b210e] border border-[#a16c1d] text-[10.5px] font-mono font-semibold tabular-nums text-[#fde68a]">
                              {item.reqMin ? `REQ ≥ ${item.reqMin}` : 'REQ'}
                            </span>
                          </>
                        ) : (
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10.5px] font-mono font-semibold tabular-nums ${
                              item.multiplier < 0
                                ? 'bg-[#2a1715] border-[#8c433a] text-[#fca58a]'
                                : isWaystone
                                  ? 'bg-[#10241c] border-[#266b4e] text-[#6ee7b7]'
                                  : 'bg-[#262013] border-[#6e5520] text-[#f5d07a]'
                            }`}
                          >
                            {isWaystone && item.multiplier > 0 ? '+' : ''}
                            {formatExportMultiplier(item.multiplier, '.', isWaystone)}×
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                  {remainingPreviewCount > 0 && (
                    <div className="px-3 py-1.5 text-[11px] font-mono text-[#8f8c83] bg-[#12121a]">
                      …and {remainingPreviewCount} more matched{' '}
                      {remainingPreviewCount === 1 ? 'mod' : 'mods'}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Expandable Warnings / Unrecognized Lines Box */}
            {dryRun.warnings.length > 0 && (
              <div className="rounded-lg border border-[#6b4d1b]/80 bg-[#1a150d] overflow-hidden">
                <button
                  type="button"
                  data-testid="rare-import-warnings-toggle"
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
                    data-testid="rare-import-warnings-list"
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
                data-testid="rare-download-tsv-btn"
                onClick={handleDownloadTsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#181822] border border-[#2d2d3e] text-[#dad7ce] hover:border-[#c89b3c]/70 hover:text-[#f5f3ec] transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .tsv</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="rare-copy-tsv-btn"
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
                  data-testid="rare-copy-ai-btn"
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
                data-testid="rare-apply-import-btn"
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
