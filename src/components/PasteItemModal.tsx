import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Layers,
  Scale,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { getDefenseSubtypeShortLabel } from '../data/categories';
import {
  CustomEssenceMod,
  DefenseSubtype,
  ItemCategoryMeta,
  ManualStatMappings,
  ModDatabase,
  ThresholdSettings,
  VmaxOverrides,
} from '../types/poe2';
import {
  IgnoredLineReason,
  ItemLoadPlan,
  ParsedPoe2Item,
  UpgradeThresholdMode,
  buildItemLoadPlan,
  evaluateItemInPreset,
  parsePoe2ItemText,
} from '../utils/itemClipboardParser';
import { ThresholdCalculationResult, formatNumberCompact } from '../utils/weightCalculator';
import { ResolvedSelectedMod } from './SelectedModsStrip';

interface PasteItemModalProps {
  isOpen: boolean;
  initialText: string;
  database: ModDatabase;
  customMods: CustomEssenceMod[];
  manualMappings: ManualStatMappings;
  activeCategory: ItemCategoryMeta;
  activeDefenseSubtype: DefenseSubtype;
  maxIlvl: number;
  vmaxOverrides: VmaxOverrides;
  resolvedSelectedMods: ResolvedSelectedMod[];
  thresholdSettings: ThresholdSettings;
  thresholdCalc: ThresholdCalculationResult;
  onClose: () => void;
  onApplyLoadPlan: (plan: ItemLoadPlan, parsed: ParsedPoe2Item) => void;
}

const REASON_BADGE_STYLES: Record<IgnoredLineReason, { label: string; className: string }> = {
  rune: {
    label: 'Rune',
    className: 'bg-[#1a2233] text-[#93c5fd] border-[#2d4266]',
  },
  enchant: {
    label: 'Enchant',
    className: 'bg-[#221b33] text-[#c4b5fd] border-[#43336b]',
  },
  implicit: {
    label: 'Implicit',
    className: 'bg-[#1f2428] text-[#cbd5e1] border-[#374151]',
  },
  unmatched: {
    label: 'Unmatched',
    className: 'bg-[#2b2116] text-[#f5b971] border-[#594022]',
  },
};

export const PasteItemModal: React.FC<PasteItemModalProps> = ({
  isOpen,
  initialText,
  database,
  customMods,
  manualMappings,
  activeCategory,
  activeDefenseSubtype,
  maxIlvl,
  vmaxOverrides,
  resolvedSelectedMods,
  thresholdSettings,
  thresholdCalc,
  onClose,
  onApplyLoadPlan,
}) => {
  const [rawText, setRawText] = useState('');
  const [activeTab, setActiveTab] = useState<'evaluate' | 'load'>('evaluate');
  const [clipboardError, setClipboardError] = useState<string | null>(null);
  const [ignoredDrawerOpen, setIgnoredDrawerOpen] = useState(false);

  // Tab 2 options
  const [setBaseType, setSetBaseType] = useState(true);
  const [groupResistancesIntoPseudo, setGroupResistancesIntoPseudo] = useState(true);
  const [includeMinSockets, setIncludeMinSockets] = useState(false);
  const [upgradeMode, setUpgradeMode] = useState<UpgradeThresholdMode>('auto');

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Sync modal open state & initial clipboard text
  useEffect(() => {
    if (!isOpen) return;
    setRawText(initialText);
    setClipboardError(null);
    setIgnoredDrawerOpen(false);
    setActiveTab('evaluate');
    setSetBaseType(true);
    setGroupResistancesIntoPseudo(true);
    setIncludeMinSockets(false);
    setUpgradeMode('auto');
    if (!initialText) {
      window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 30);
    }
  }, [isOpen, initialText]);

  // Escape key closes modal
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

  const parsed = useMemo(
    () => parsePoe2ItemText(rawText, database, customMods),
    [rawText, database, customMods]
  );

  const evaluation = useMemo(() => {
    if (!parsed.isValid) return null;
    return evaluateItemInPreset({
      parsed,
      activeCategoryId: activeCategory.id,
      activeCategoryLabel: activeCategory.label,
      resolvedSelectedMods,
      maxIlvl,
      vmaxOverrides,
      thresholdCalc,
      database,
      manualMappings,
    });
  }, [
    parsed,
    activeCategory.id,
    activeCategory.label,
    resolvedSelectedMods,
    maxIlvl,
    vmaxOverrides,
    thresholdCalc,
    database,
    manualMappings,
  ]);

  const loadPlan = useMemo(() => {
    if (!parsed.isValid) return null;
    return buildItemLoadPlan({
      parsed,
      fallbackCategoryId: activeCategory.id,
      fallbackDefenseSubtype: activeDefenseSubtype,
      database,
      customMods,
      maxIlvl,
      vmaxOverrides,
      currentThresholdSettings: thresholdSettings,
      options: {
        groupResistancesIntoPseudo,
        setBaseType,
        includeMinSockets,
        upgradeMode,
      },
    });
  }, [
    parsed,
    activeCategory.id,
    activeDefenseSubtype,
    database,
    customMods,
    maxIlvl,
    vmaxOverrides,
    thresholdSettings,
    groupResistancesIntoPseudo,
    setBaseType,
    includeMinSockets,
    upgradeMode,
  ]);

  if (!isOpen) return null;

  const handleReadClipboard = async () => {
    setClipboardError(null);
    if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) {
      setClipboardError('Clipboard access is not available in this browser — press Ctrl+V in the box below.');
      textareaRef.current?.focus();
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        setClipboardError('Clipboard is empty. Copy a PoE 2 item with Ctrl+C first.');
        return;
      }
      setRawText(text);
    } catch {
      setClipboardError('Browser blocked automatic clipboard read — press Ctrl+V directly inside the box below.');
      textareaRef.current?.focus();
    }
  };

  const rarityColor =
    parsed.rarity?.toLowerCase() === 'unique'
      ? 'text-[#e08b46]'
      : parsed.rarity?.toLowerCase() === 'rare'
        ? 'text-[#f2d06b]'
        : parsed.rarity?.toLowerCase() === 'magic'
          ? 'text-[#88a8ff]'
          : 'text-[#ecebe6]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="paste-item-modal-title"
      data-testid="paste-item-modal"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-lg border border-[#323241] bg-[#14141a] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#24242f] shrink-0">
          <div className="flex items-center gap-2.5">
            <ClipboardPaste className="w-4 h-4 text-[#c89b3c]" />
            <div>
              <h2 id="paste-item-modal-title" className="text-sm font-semibold text-[#f0e6cc]">
                Paste PoE 2 Item (Ctrl+C)
              </h2>
              <p className="text-[11px] text-[#8f8c84]">
                Benchmark an item against your current preset or load its base &amp; stats into an upgrade search.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Paste Item modal"
            className="p-1.5 rounded text-[#8f8c84] hover:text-[#ecebe6] hover:bg-[#1e1e28] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Paste Input Area */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="paste-item-textarea" className="text-xs font-medium text-[#c5c1b8]">
                PoE 2 Item Text (<span className="font-mono text-[#e0b455]">Ctrl+C</span> or{' '}
                <span className="font-mono text-[#e0b455]">Ctrl+Alt+C</span>)
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleReadClipboard()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-[#1d1d27] border border-[#38384a] text-[#ecebe6] hover:border-[#c89b3c]/70 hover:text-[#f0e6cc] transition-colors cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5 text-[#c89b3c]" />
                  <span>Paste from Clipboard</span>
                </button>
                {rawText && (
                  <button
                    type="button"
                    onClick={() => {
                      setRawText('');
                      setClipboardError(null);
                      textareaRef.current?.focus();
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-[#9c9990] hover:text-[#f87171] hover:bg-[#23191c] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>

            <textarea
              ref={textareaRef}
              id="paste-item-textarea"
              data-testid="paste-item-textarea"
              rows={4}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                setClipboardError(null);
              }}
              placeholder={`Item Class: Gloves\nRarity: Rare\nGrim Grip\nExpert Riveted Mitts\n--------\nItem Level: 81\nSockets: S S\n--------\n+118 to maximum Life\n+38% to Fire Resistance`}
              className="w-full px-3 py-2 rounded bg-[#0c0c10] border border-[#2a2a36] text-xs font-mono text-[#ecebe6] placeholder:text-[#55534e] focus:border-[#c89b3c] focus:outline-none resize-y"
            />

            {clipboardError && (
              <p className="text-[11px] text-[#f59e0b]" role="alert">
                {clipboardError}
              </p>
            )}
          </div>

          {/* Parsed Item Summary & Tabs */}
          {parsed.isValid ? (
            <div className="space-y-4">
              {/* Compact Parsed Item Identity Strip */}
              <div
                data-testid="parsed-item-header"
                className="rounded-md border border-[#2c2c38] bg-[#101016] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs min-w-0">
                  <span className={`font-semibold ${rarityColor}`}>{parsed.itemName}</span>
                  {parsed.baseType && parsed.baseType !== parsed.itemName && (
                    <>
                      <span className="text-[#5e5c56]">·</span>
                      <span className="text-[#dcd9d0] font-medium">{parsed.baseType}</span>
                    </>
                  )}
                  {parsed.categoryLabel && (
                    <>
                      <span className="text-[#5e5c56]">·</span>
                      <span className="text-[#a8a49a]">{parsed.categoryLabel}</span>
                    </>
                  )}
                  {parsed.itemLevel !== null && (
                    <>
                      <span className="text-[#5e5c56]">·</span>
                      <span className="font-mono text-[#c5c1b8]">ilvl {parsed.itemLevel}</span>
                    </>
                  )}
                  {parsed.sockets > 0 && (
                    <>
                      <span className="text-[#5e5c56]">·</span>
                      <span className="font-mono text-[#93c5fd]">
                        {parsed.sockets} {parsed.sockets === 1 ? 'Socket' : 'Sockets'}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {parsed.defenseSubtype && (
                    <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-[#1b1b24] border border-[#323242] text-[#d6d3ca]">
                      {getDefenseSubtypeShortLabel(parsed.defenseSubtype)}
                    </span>
                  )}
                  {parsed.isCorrupted && (
                    <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-[#2b1417] border border-[#6b262d] text-[#fca5a5]">
                      Corrupted
                    </span>
                  )}
                </div>
              </div>

              {/* Two-Tab Mode Switcher */}
              <div
                role="tablist"
                aria-label="Paste item mode"
                className="grid grid-cols-2 gap-1.5 p-1 rounded-md bg-[#0d0d12] border border-[#242430]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'evaluate'}
                  data-testid="paste-tab-evaluate"
                  onClick={() => setActiveTab('evaluate')}
                  className={`flex items-center justify-center gap-2 px-3 py-2 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    activeTab === 'evaluate'
                      ? 'bg-[#c89b3c]/20 border border-[#c89b3c]/70 text-[#f5e7c1]'
                      : 'border border-transparent text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#16161f]'
                  }`}
                >
                  <Scale className="w-3.5 h-3.5" />
                  <span>Evaluate in Current Preset</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'load'}
                  data-testid="paste-tab-load"
                  onClick={() => setActiveTab('load')}
                  className={`flex items-center justify-center gap-2 px-3 py-2 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    activeTab === 'load'
                      ? 'bg-[#c89b3c]/20 border border-[#c89b3c]/70 text-[#f5e7c1]'
                      : 'border border-transparent text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#16161f]'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Load Item, Base &amp; Stats</span>
                  {loadPlan && (
                    <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-[#1e1e29] text-[#d4d1c8]">
                      {loadPlan.rows.length}
                    </span>
                  )}
                </button>
              </div>

              {/* TAB 1: Evaluate in Current Preset (Benchmark — read-only) */}
              {activeTab === 'evaluate' && evaluation && (
                <div className="space-y-3" data-testid="paste-evaluate-panel">
                  {evaluation.categoryMismatch && (
                    <div
                      data-testid="paste-category-mismatch"
                      className="rounded-md border border-[#5c4318] bg-[#21190d] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#f2d08b]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <AlertTriangle className="w-4 h-4 text-[#f59e0b] shrink-0" />
                        <span>
                          Pasted item is <strong>{parsed.categoryLabel}</strong>, while your active preset is{' '}
                          <strong>{evaluation.activeCategoryLabel}</strong>.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('load')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] cursor-pointer whitespace-nowrap"
                      >
                        <span>Load Item Instead</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  {resolvedSelectedMods.length === 0 ? (
                    <div className="rounded-md border border-[#272733] bg-[#101016] p-5 text-center space-y-2.5">
                      <p className="text-xs text-[#b7b4aa]">
                        No mods are currently selected in the editor to benchmark against.
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('load')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] cursor-pointer"
                      >
                        <span>Switch to Load Item, Base &amp; Stats</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Prominent Score & Perfection Summary */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className="rounded-md border border-[#2a2a36] bg-[#101016] px-3.5 py-2.5">
                          <div className="text-[11px] text-[#8f8c84]">Item Score</div>
                          <div
                            data-testid="eval-item-score"
                            className="text-xl font-mono font-bold tabular-nums text-[#f0e6cc]"
                          >
                            {formatNumberCompact(evaluation.itemScore)} pts
                          </div>
                          <div className="text-[11px] font-mono text-[#8f8c84]">
                            Min Threshold:{' '}
                            <span className="text-[#c5c1b8]">
                              {evaluation.minThreshold !== undefined
                                ? `${formatNumberCompact(evaluation.minThreshold)} pts`
                                : 'None'}
                            </span>
                          </div>
                        </div>

                        <div className="rounded-md border border-[#2a2a36] bg-[#101016] px-3.5 py-2.5">
                          <div className="text-[11px] text-[#8f8c84]">Perfection %</div>
                          <div
                            data-testid="eval-perfection-pct"
                            className="text-xl font-mono font-bold tabular-nums text-[#e0b455]"
                          >
                            {evaluation.perfectionPct.toFixed(1)}%
                          </div>
                          <div className="text-[11px] font-mono text-[#8f8c84]">
                            of Top-{thresholdCalc.effectiveN} Max ({formatNumberCompact(evaluation.topNMax)} pts)
                          </div>
                        </div>

                        <div
                          className={`rounded-md border px-3.5 py-2.5 flex flex-col justify-center ${
                            evaluation.overallPassed
                              ? 'border-[#255c44] bg-[#0f221a]'
                              : 'border-[#5e272d] bg-[#221215]'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            {evaluation.overallPassed ? (
                              <CheckCircle2 className="w-4 h-4 text-[#34d399] shrink-0" />
                            ) : (
                              <XCircle className="w-4 h-4 text-[#f87171] shrink-0" />
                            )}
                            <span
                              data-testid="eval-pass-badge"
                              className={`text-sm font-semibold ${
                                evaluation.overallPassed ? 'text-[#6ee7b7]' : 'text-[#fca5a5]'
                              }`}
                            >
                              {evaluation.overallPassed ? 'Passes Preset' : 'Below Preset'}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#b7b4aa] mt-0.5">
                            {evaluation.overallPassed
                              ? 'Meets Min Threshold & REQ rules'
                              : !evaluation.passesThreshold && !evaluation.allReqsPassed
                                ? 'Below Min Threshold & failed REQ'
                                : !evaluation.passesThreshold
                                  ? `Needs +${formatNumberCompact(
                                      (evaluation.minThreshold ?? 0) - evaluation.itemScore
                                    )} pts`
                                  : 'Failed one or more REQ checks'}
                          </div>
                        </div>
                      </div>

                      {/* Per-Mod Breakdown Table */}
                      <div className="rounded-md border border-[#272733] bg-[#0f0f15] overflow-hidden">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-[#22222d] bg-[#14141c] text-[11px] text-[#8f8c84]">
                              <th className="py-2 px-3 font-medium">Active Preset Mod</th>
                              <th className="py-2 px-3 font-medium text-right">Item Roll</th>
                              <th className="py-2 px-3 font-medium text-right">Points</th>
                              <th className="py-2 px-3 font-medium text-center">REQ</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#1d1d27]">
                            {evaluation.rows.map((row) => (
                              <tr key={row.mod.id} className="hover:bg-[#161620]">
                                <td className="py-2 px-3">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {row.isPseudo && (
                                      <span className="px-1 py-0.2 rounded text-[10px] font-mono bg-[#182838] text-[#7dd3fc] border border-[#2a4a68]">
                                        PSEUDO
                                      </span>
                                    )}
                                    <span className={row.matched ? 'text-[#ecebe6]' : 'text-[#7a7870]'}>
                                      {row.mod.text}
                                    </span>
                                    {row.multiplier !== 1 && (
                                      <span className="text-[10px] font-mono text-[#9c9990]">
                                        (×{formatNumberCompact(row.multiplier)})
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td
                                  className={`py-2 px-3 text-right font-mono tabular-nums ${
                                    row.matched ? 'text-[#d8d5cc]' : 'text-[#615f59]'
                                  }`}
                                >
                                  {row.rolledDisplay}
                                </td>
                                <td
                                  className={`py-2 px-3 text-right font-mono tabular-nums font-semibold ${
                                    row.points > 0 ? 'text-[#34d399]' : 'text-[#615f59]'
                                  }`}
                                >
                                  {row.points > 0 ? `+${formatNumberCompact(row.points)}` : '0'}
                                </td>
                                <td className="py-2 px-3 text-center font-mono text-[11px]">
                                  {row.reqPassed === null ? (
                                    <span className="text-[#55534e]">—</span>
                                  ) : row.reqPassed ? (
                                    <span className="text-[#34d399]">PASS</span>
                                  ) : (
                                    <span className="text-[#f87171]">
                                      FAIL{row.reqMin ? ` (≥${row.reqMin})` : ''}
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <p className="text-[11px] text-[#7f7d75]">
                        Read-only benchmark at Max ilvl {maxIlvl}. Your active preset, filters, and multipliers are unchanged.
                      </p>
                    </>
                  )}
                </div>
              )}

              {/* TAB 2: Load Item, Base & Stats (Full Load / Upgrade Search) */}
              {activeTab === 'load' && loadPlan && (
                <div className="space-y-3.5" data-testid="paste-load-panel">
                  {/* Load Toggles */}
                  <div className="rounded-md border border-[#272733] bg-[#101016] p-3 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:flex-wrap gap-x-5 gap-y-2 text-xs">
                      <label
                        className={`inline-flex items-center gap-2 ${
                          parsed.baseType ? 'text-[#ecebe6] cursor-pointer' : 'text-[#66645e] cursor-not-allowed'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(setBaseType && parsed.baseType)}
                          disabled={!parsed.baseType}
                          onChange={(e) => setSetBaseType(e.target.checked)}
                          className="rounded border-[#3a3a4a] bg-[#0c0c10] accent-[#c89b3c]"
                        />
                        <span>
                          Set Base Type:{' '}
                          <strong className="text-[#e0b455]">{parsed.baseType ?? 'Not detected'}</strong>
                        </span>
                      </label>

                      <label
                        className={`inline-flex items-center gap-2 ${
                          loadPlan.canGroupResistances
                            ? 'text-[#ecebe6] cursor-pointer'
                            : 'text-[#66645e] cursor-not-allowed'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(groupResistancesIntoPseudo && loadPlan.canGroupResistances)}
                          disabled={!loadPlan.canGroupResistances}
                          onChange={(e) => setGroupResistancesIntoPseudo(e.target.checked)}
                          className="rounded border-[#3a3a4a] bg-[#0c0c10] accent-[#c89b3c]"
                        />
                        <span>Group resistances into PSEUDO Total Resistance</span>
                      </label>

                      <label
                        className={`inline-flex items-center gap-2 ${
                          loadPlan.canApplyMinSockets
                            ? 'text-[#ecebe6] cursor-pointer'
                            : 'text-[#66645e] cursor-not-allowed'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(includeMinSockets && loadPlan.canApplyMinSockets)}
                          disabled={!loadPlan.canApplyMinSockets}
                          onChange={(e) => setIncludeMinSockets(e.target.checked)}
                          className="rounded border-[#3a3a4a] bg-[#0c0c10] accent-[#c89b3c]"
                        />
                        <span>Include Min Sockets ({parsed.sockets})</span>
                      </label>
                    </div>
                  </div>

                  {/* Loaded Item Score & Perfection */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="rounded-md border border-[#2a2a36] bg-[#101016] px-3.5 py-2.5 flex items-baseline justify-between">
                      <div>
                        <div className="text-[11px] text-[#8f8c84]">Item Score (Loaded Mods)</div>
                        <div
                          data-testid="load-item-score"
                          className="text-lg font-mono font-bold tabular-nums text-[#f0e6cc]"
                        >
                          {formatNumberCompact(loadPlan.itemScore)} pts
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] text-[#8f8c84]">Perfection</div>
                        <div
                          data-testid="load-perfection-pct"
                          className="text-lg font-mono font-bold tabular-nums text-[#e0b455]"
                        >
                          {loadPlan.perfectionPct.toFixed(1)}%
                        </div>
                      </div>
                    </div>

                    <div className="rounded-md border border-[#2a2a36] bg-[#101016] px-3.5 py-2.5 flex flex-col justify-center">
                      <div className="text-[11px] text-[#8f8c84]">Target Category &amp; Normalization</div>
                      <div className="text-xs text-[#ecebe6] font-medium mt-0.5">
                        {loadPlan.targetCategoryMeta.label}
                        {loadPlan.targetCategoryMeta.hasDefenseSubtypes && (
                          <span className="text-[#a8a49a]">
                            {' '}
                            · Defense:{' '}
                            {loadPlan.targetDefenseSubtype === 'all'
                              ? 'All'
                              : getDefenseSubtypeShortLabel(loadPlan.targetDefenseSubtype)}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-[#8f8c84] mt-0.5">
                        Top-{loadPlan.targetN} Max: {formatNumberCompact(loadPlan.topNMax)} pts (ilvl {maxIlvl})
                      </div>
                    </div>
                  </div>

                  {/* Loaded Mods Breakdown Table */}
                  {loadPlan.rows.length > 0 ? (
                    <div className="rounded-md border border-[#272733] bg-[#0f0f15] overflow-hidden">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#22222d] bg-[#14141c] text-[11px] text-[#8f8c84]">
                            <th className="py-2 px-3 font-medium">Mod to Load (Mult 1.0)</th>
                            <th className="py-2 px-3 font-medium text-right">Rolled Value</th>
                            <th className="py-2 px-3 font-medium text-right">Points</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1d1d27]">
                          {loadPlan.rows.map((row) => (
                            <tr key={row.mod.id} className="hover:bg-[#161620]">
                              <td className="py-2 px-3">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {row.isPseudo && (
                                    <span className="px-1 py-0.2 rounded text-[10px] font-mono bg-[#182838] text-[#7dd3fc] border border-[#2a4a68]">
                                      PSEUDO
                                    </span>
                                  )}
                                  {row.sourceTag === 'desecrated' && (
                                    <span className="px-1 py-0.2 rounded text-[10px] font-mono bg-[#251833] text-[#d8b4fe] border border-[#4c2e6b]">
                                      Desecrated
                                    </span>
                                  )}
                                  {row.mod.pool === 'corrupted' && (
                                    <span className="px-1 py-0.2 rounded text-[10px] font-mono bg-[#2b1417] text-[#fca5a5] border border-[#6b262d]">
                                      Vaal
                                    </span>
                                  )}
                                  <span className="text-[#ecebe6]">{row.mod.text}</span>
                                </div>
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums text-[#d8d5cc]">
                                {row.rolledDisplay}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-[#34d399]">
                                +{formatNumberCompact(row.points)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="rounded-md border border-[#3a2a1a] bg-[#1c160f] p-3.5 text-xs text-[#f0cfa0]">
                      No matching explicit mods were found in this category&apos;s database. Try updating the RePoE database or inspect Ignored / Unmatched Lines below.
                    </div>
                  )}

                  {/* Upgrade Threshold Quick-Selector */}
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-[#c5c1b8]">Upgrade Threshold</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {(
                        [
                          {
                            id: 'auto' as const,
                            label: `Auto (${thresholdSettings.targetPerfectionPct}%)`,
                            sub: `Min ${formatNumberCompact(loadPlan.autoMin)}`,
                          },
                          {
                            id: 'match' as const,
                            label: 'Match item (+0%)',
                            sub: `Min ${Math.round(loadPlan.itemScore)}`,
                          },
                          {
                            id: 'plus10' as const,
                            label: 'Upgrade (+10%)',
                            sub: `Min ${Math.round(loadPlan.itemScore * 1.1)}`,
                          },
                          {
                            id: 'plus20' as const,
                            label: 'Upgrade (+20%)',
                            sub: `Min ${Math.round(loadPlan.itemScore * 1.2)}`,
                          },
                        ] as const
                      ).map((opt) => {
                        const selected = upgradeMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            data-testid={`upgrade-mode-${opt.id}`}
                            aria-pressed={selected}
                            onClick={() => setUpgradeMode(opt.id)}
                            className={`px-2.5 py-2 rounded border text-left transition-colors cursor-pointer ${
                              selected
                                ? 'bg-[#c89b3c]/20 border-[#c89b3c] text-[#f5e7c1]'
                                : 'bg-[#0e0e14] border-[#282834] text-[#a8a49a] hover:border-[#3e3e52] hover:text-[#ecebe6]'
                            }`}
                          >
                            <div className="text-[11px] font-semibold leading-tight">{opt.label}</div>
                            <div className="text-[10px] font-mono text-[#9c9990] mt-0.5">{opt.sub}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Shared Collapsible Ignored / Unmatched Lines Drawer */}
              {parsed.ignoredLines.length > 0 && (
                <div className="rounded-md border border-[#242430] bg-[#0f0f14] overflow-hidden">
                  <button
                    type="button"
                    data-testid="ignored-lines-toggle"
                    aria-expanded={ignoredDrawerOpen}
                    onClick={() => setIgnoredDrawerOpen((prev) => !prev)}
                    className="w-full px-3.5 py-2 flex items-center justify-between text-xs text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#15151d] transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      {ignoredDrawerOpen ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                      <span>Ignored / Unmatched Lines ({parsed.ignoredLines.length})</span>
                    </span>
                    <span className="text-[10px] text-[#73706a]">
                      Runes, enchants, base implicits &amp; unrecognized lines
                    </span>
                  </button>

                  {ignoredDrawerOpen && (
                    <div
                      data-testid="ignored-lines-list"
                      className="border-t border-[#20202b] divide-y divide-[#1a1a24] max-h-44 overflow-y-auto"
                    >
                      {parsed.ignoredLines.map((line, idx) => {
                        const badge = REASON_BADGE_STYLES[line.reason];
                        return (
                          <div
                            key={`${idx}-${line.rawText}`}
                            className="px-3.5 py-1.5 flex items-start justify-between gap-2 text-[11px]"
                          >
                            <div className="min-w-0">
                              <div className="font-mono text-[#c5c1b8] break-words">{line.rawText}</div>
                              <div className="text-[10px] text-[#7a7870]">{line.note}</div>
                            </div>
                            <span
                              className={`shrink-0 px-1.5 py-0.5 rounded border text-[10px] font-mono ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : rawText.trim().length > 0 ? (
            <div className="rounded-md border border-[#5e272d] bg-[#221215] p-3.5 text-xs text-[#fca5a5]">
              Could not recognize a Path of Exile 2 item header. Make sure you hover an item in-game and copy the full tooltip with{' '}
              <span className="font-mono">Ctrl+C</span> (starting with <span className="font-mono">Item Class:</span> or{' '}
              <span className="font-mono">Rarity:</span>).
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-[#24242f] bg-[#111116] shrink-0">
          <span className="text-[11px] text-[#7f7d75] hidden sm:inline">
            Tip: Press <span className="font-mono text-[#c5c1b8]">Ctrl+V</span> anywhere outside an input to open this automatically.
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded text-xs font-medium bg-[#1c1c25] border border-[#2f2f3d] text-[#c5c1b8] hover:text-[#ecebe6] hover:border-[#424255] cursor-pointer"
            >
              Close
            </button>
            {activeTab === 'load' && loadPlan && parsed.isValid && (
              <button
                type="button"
                data-testid="paste-apply-editor-btn"
                onClick={() => onApplyLoadPlan(loadPlan, parsed)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded text-xs font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] transition-colors cursor-pointer"
              >
                <span>Apply to Editor</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
