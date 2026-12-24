import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Layers,
  RotateCcw,
  Scale,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { UniqueRollDirection } from '../types/poe2';
import {
  ParsedPastedUniqueItem,
  UniqueEvaluationResult,
  UniqueIgnoredReason,
  UniqueLoadPlan,
  UniqueLoadStatOverride,
  UniquePasteSource,
  computeUniqueUpgradeTargetPct,
} from '../utils/uniqueClipboardParser';
import { CandidateVsEquippedComparison } from '../utils/equippedEvaluator';
import { canSimulateEquipment } from '../utils/itemRuneSimulator';
import { QualityRunesSimulatorCard } from './QualityRunesSimulatorCard';

interface UniquePasteViewProps {
  parsed: ParsedPastedUniqueItem;
  evaluation: UniqueEvaluationResult;
  loadPlan: UniqueLoadPlan | null;
  activeTab: 'evaluate' | 'load';
  onTabChange: (tab: 'evaluate' | 'load') => void;
  loadOverrides: Record<string, UniqueLoadStatOverride>;
  onToggleLoadStat: (statLineId: string, nextChecked: boolean) => void;
  onChangeLoadMult: (statLineId: string, rawValue: string) => void;
  onToggleLoadDirection: (statLineId: string, currentDir: UniqueRollDirection) => void;
  onResetLoadOverrides: () => void;
  upgradeOffset: number | null; // 0 | 5 | 10 | 15 | null (custom typed)
  targetPctInput: string;
  onSelectUpgradeOffset: (offset: 0 | 5 | 10 | 15) => void;
  onChangeTargetPctInput: (raw: string) => void;
  pinBarSlot?: React.ReactNode;
  vsEquippedSlot?: React.ReactNode;
  vsEquipped?: CandidateVsEquippedComparison | null;
}

const SOURCE_BADGE: Record<UniquePasteSource, { label: string; className: string }> = {
  ingame: {
    label: 'In-Game Paste',
    className: 'bg-[#1f1c14] text-[#e8c675] border-[#594822]',
  },
  trade_text: {
    label: 'PoE 2 Trade Paste',
    className: 'bg-[#151e2e] text-[#93c5fd] border-[#2c4670]',
  },
  day1_fallback: {
    label: 'Day-1 Custom Unique',
    className: 'bg-[#2a1c10] text-[#fdba74] border-[#7c4318]',
  },
};

const IGNORED_BADGE: Record<UniqueIgnoredReason, { label: string; className: string }> = {
  fixed: {
    label: 'Fixed',
    className: 'bg-[#1d1e26] text-[#a8a49a] border-[#333544]',
  },
  rune: {
    label: 'Rune',
    className: 'bg-[#1a2233] text-[#93c5fd] border-[#2d4266]',
  },
  bonded: {
    label: 'Bonded',
    className: 'bg-[#211b30] text-[#c4b5fd] border-[#423468]',
  },
  enchant: {
    label: 'Enchant',
    className: 'bg-[#221b33] text-[#c4b5fd] border-[#43336b]',
  },
  noise: {
    label: 'Ignored',
    className: 'bg-[#1b1b24] text-[#8f8c84] border-[#2f2f3d]',
  },
  unmatched: {
    label: 'Unmatched',
    className: 'bg-[#2b2116] text-[#f5b971] border-[#594022]',
  },
};

function formatCompactNum(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r) ? String(r) : r.toFixed(2).replace(/\.?0+$/, '');
}

function formatRangeDisplay(
  min: number,
  max: number,
  rawRanges?: [[number, number], [number, number]]
): string {
  if (rawRanges) {
    return `${formatCompactNum(rawRanges[0][0])}–${formatCompactNum(rawRanges[0][1])} to ${formatCompactNum(rawRanges[1][0])}–${formatCompactNum(rawRanges[1][1])} (avg ${formatCompactNum(min)}–${formatCompactNum(max)})`;
  }
  return `${formatCompactNum(min)}–${formatCompactNum(max)}`;
}

function formatMultInput(val: number): string {
  if (!Number.isFinite(val)) return '1.0';
  return Number.isInteger(val) ? val.toFixed(1) : String(val);
}

function getPerfectionTextColor(pct: number | null): string {
  if (pct === null) return 'text-[#6e6b64]';
  if (pct >= 80) return 'text-[#34d399]';
  if (pct >= 50) return 'text-[#f0c76b]';
  return 'text-[#f87171]';
}

function getPerfectionBarColor(pct: number | null): string {
  if (pct === null) return 'bg-[#2d2d39]';
  if (pct >= 80) return 'bg-[#10b981]';
  if (pct >= 50) return 'bg-[#d4a33d]';
  return 'bg-[#ef4444]';
}

export const UniquePasteView: React.FC<UniquePasteViewProps> = ({
  parsed,
  evaluation,
  loadPlan,
  activeTab,
  onTabChange,
  loadOverrides,
  onToggleLoadStat,
  onChangeLoadMult,
  onToggleLoadDirection,
  onResetLoadOverrides,
  upgradeOffset,
  targetPctInput,
  onSelectUpgradeOffset,
  onChangeTargetPctInput,
  pinBarSlot,
  vsEquippedSlot,
  vsEquipped = null,
}) => {
  const [ignoredOpen, setIgnoredOpen] = useState(false);

  const sourceMeta = SOURCE_BADGE[parsed.source];
  const hasLoadOverrides = Object.keys(loadOverrides).length > 0;
  const variantLabel =
    parsed.unique && parsed.unique.variants.length > 1
      ? parsed.unique.variants[parsed.matchedVariant - 1] ?? `Variant ${parsed.matchedVariant}`
      : null;

  return (
    <div className="space-y-4" data-testid="unique-paste-view">
      {/* Unique Item Identity Strip */}
      <div
        data-testid="unique-paste-header"
        className="rounded-md border border-[#5a3b1a] bg-[#16120e] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs min-w-0">
          <span className="font-semibold text-[#f09348]" data-testid="unique-paste-name">
            {parsed.itemName}
          </span>
          {parsed.baseType && (
            <>
              <span className="text-[#665442]">·</span>
              <span className="text-[#dcd9d0] font-medium">{parsed.baseType}</span>
            </>
          )}
          {parsed.categoryLabel && (
            <>
              <span className="text-[#665442]">·</span>
              <span className="text-[#a8a49a]">{parsed.categoryLabel}</span>
            </>
          )}
          {variantLabel && (
            <>
              <span className="text-[#665442]">·</span>
              <span className="font-mono text-[11px] text-[#e5c278]">{variantLabel}</span>
            </>
          )}
          {parsed.itemLevel !== null && (
            <>
              <span className="text-[#665442]">·</span>
              <span className="font-mono text-[#c5c1b8]">ilvl {parsed.itemLevel}</span>
            </>
          )}
          {parsed.sockets > 0 && (
            <>
              <span className="text-[#665442]">·</span>
              <span className="font-mono text-[#93c5fd]">
                {parsed.sockets} {parsed.sockets === 1 ? 'Socket' : 'Sockets'}
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <span
            data-testid="unique-paste-source-badge"
            className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${sourceMeta.className}`}
          >
            {sourceMeta.label}
          </span>
          {parsed.isCorrupted && (
            <span
              data-testid="unique-paste-corrupted-badge"
              className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-[#2b1417] border border-[#6b262d] text-[#fca5a5]"
            >
              Corrupted
            </span>
          )}
          {parsed.detectedVaalImplicits.length > 0 && (
            <span
              data-testid="unique-paste-vaal-badge"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono rounded bg-[#211733] border border-[#4f337a] text-[#d8b4fe]"
            >
              <Sparkles className="w-2.5 h-2.5" />
              <span>
                {parsed.detectedVaalImplicits.length} Vaal{' '}
                {parsed.detectedVaalImplicits.length === 1 ? 'Implicit' : 'Implicits'}
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Pin as Equipped Controls Bar */}
      {pinBarSlot}

      {/* Missing Inline Range Warning for Day-1 Uniques pasted with plain Ctrl+C */}
      {parsed.missingInlineRangesWarning && (
        <div
          data-testid="unique-day1-range-warning"
          className="rounded-md border border-[#6b4719] bg-[#21180d] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#f4d498]"
        >
          <AlertTriangle className="w-4 h-4 text-[#f59e0b] shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">{parsed.itemName}</span> is not yet in the PoB2 Unique database, and this paste does not include inline{' '}
            <span className="font-mono text-[#fde68a]">(min-max)</span> roll ranges. Copy the item in-game with{' '}
            <span className="font-mono font-semibold text-[#fde68a]">Ctrl+Alt+C</span> to automatically synthesize its roll ranges and load it into Unique Mode.
          </div>
        </div>
      )}

      {/* Two-Tab Mode Switcher */}
      <div
        role="tablist"
        aria-label="Unique paste mode"
        className="grid grid-cols-2 gap-1.5 p-1 rounded-md bg-[#0d0d12] border border-[#242430]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'evaluate'}
          data-testid="unique-paste-tab-evaluate"
          onClick={() => onTabChange('evaluate')}
          className={`flex items-center justify-center gap-2 px-3 py-2 rounded text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'evaluate'
              ? 'bg-[#c89b3c]/20 border border-[#c89b3c]/70 text-[#f5e7c1]'
              : 'border border-transparent text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#16161f]'
          }`}
        >
          <Scale className="w-3.5 h-3.5" />
          <span>Evaluate Unique</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'load'}
          data-testid="unique-paste-tab-load"
          onClick={() => onTabChange('load')}
          className={`flex items-center justify-center gap-2 px-3 py-2 rounded text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'load'
              ? 'bg-[#c89b3c]/20 border border-[#c89b3c]/70 text-[#f5e7c1]'
              : 'border border-transparent text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#16161f]'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Load / Upgrade in Unique Mode</span>
          {loadPlan && (
            <span
              data-testid="unique-paste-tab-load-count"
              className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-[#1e1e29] text-[#d4d1c8]"
            >
              {loadPlan.checkedCount}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: EVALUATE UNIQUE */}
      {activeTab === 'evaluate' && (
        <div className="space-y-3" data-testid="unique-evaluate-panel">
          {/* Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* Overall Weighted Perfection */}
            <div className="rounded-md border border-[#2a2a36] bg-[#101016] px-3.5 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-[#8f8c84]">
                  {evaluation.matchesActiveSetup
                    ? 'Weighted Roll Perfection'
                    : 'Unique Roll Perfection'}
                </div>
                <div className="text-[11px] text-[#7c7972] mt-0.5">
                  {evaluation.matchedStatCount} / {evaluation.totalRollableCount} rollable{' '}
                  {evaluation.totalRollableCount === 1 ? 'stat' : 'stats'} matched
                </div>
              </div>
              <div
                data-testid="unique-eval-overall-pct"
                className={`text-2xl font-mono font-bold tabular-nums ${getPerfectionTextColor(evaluation.overallPerfectionPct)}`}
              >
                {evaluation.overallPerfectionPct !== null
                  ? `${evaluation.overallPerfectionPct.toFixed(1)}%`
                  : '—'}
              </div>
            </div>

            {/* Active Setup Benchmark OR Standalone Info */}
            {evaluation.matchesActiveSetup ? (
              <div
                data-testid="unique-eval-setup-card"
                className={`rounded-md border px-3.5 py-3 flex items-center justify-between gap-3 ${
                  evaluation.passesSetup
                    ? 'border-[#1d5e43] bg-[#0e1f18]'
                    : 'border-[#63262d] bg-[#1f1013]'
                }`}
              >
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-wider text-[#9c9990]">
                    Active Setup Benchmark
                  </div>
                  <div
                    data-testid="unique-eval-trade-score"
                    className="text-xs font-mono text-[#ecebe6] mt-0.5 tabular-nums"
                  >
                    Score{' '}
                    <span className="font-semibold text-[#f5e7c1]">
                      {formatCompactNum(evaluation.tradeWeightedScore)}
                    </span>
                    <span className="text-[#7e7b74] mx-1.5">vs</span>
                    Min{' '}
                    <span className="font-semibold text-[#d4d1c8]">
                      {evaluation.tradeMinThreshold !== undefined
                        ? formatCompactNum(evaluation.tradeMinThreshold)
                        : 'Any'}
                    </span>
                  </div>
                  {evaluation.failedReqCount > 0 && (
                    <div className="text-[10px] text-[#fca5a5] mt-0.5">
                      Failed {evaluation.failedReqCount} required{' '}
                      {evaluation.failedReqCount === 1 ? 'stat' : 'stats'}
                    </div>
                  )}
                </div>
                <div
                  data-testid="unique-eval-pass-badge"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold border shrink-0 ${
                    evaluation.passesSetup
                      ? 'bg-[#10b981]/20 border-[#10b981]/60 text-[#6ee7b7]'
                      : 'bg-[#ef4444]/20 border-[#ef4444]/60 text-[#fca5a5]'
                  }`}
                >
                  {evaluation.passesSetup ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Passes Setup</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Fails Setup</span>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div
                data-testid="unique-eval-standalone-card"
                className="rounded-md border border-[#2a2a36] bg-[#101016] px-3.5 py-3 flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-[#8f8c84]">
                    Unweighted Roll Check
                  </div>
                  <div className="text-[11px] text-[#9c9990] mt-0.5 leading-snug">
                    All rollable stats scored at <span className="font-mono text-[#d4d1c8]">1.0×</span>.
                    Load to customize weights &amp; search upgrades.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onTabChange('load')}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-[11px] font-semibold bg-[#c89b3c]/20 border border-[#c89b3c]/60 text-[#f5e7c1] hover:bg-[#c89b3c]/30 cursor-pointer"
                >
                  <span>Upgrade</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>

          {/* Interactive Quality & Runes Simulator for Unique Weapons & Armours */}
          {parsed.holisticStats && canSimulateEquipment(parsed.holisticStats) && (
            <QualityRunesSimulatorCard
              itemKey={`${parsed.itemName}::${parsed.baseType}::${parsed.quality ?? 0}::${parsed.sockets}::${parsed.holisticStats.rawTotalDps}::${parsed.holisticStats.rawArmour}::${parsed.holisticStats.rawEvasion}::${parsed.holisticStats.rawEnergyShield}`}
              holisticStats={parsed.holisticStats}
              parsedSockets={parsed.sockets}
              categoryId={parsed.categoryId}
              holisticBenchmark={null}
              showBaselineSummary
            />
          )}

          {/* VS EQUIPPED Comparison Strip */}
          {vsEquippedSlot}

          {/* Per-Stat Breakdown Table */}
          {evaluation.rows.length > 0 ? (
            <div
              data-testid="unique-eval-table"
              className="rounded-md border border-[#262633] bg-[#0e0e14] overflow-hidden"
            >
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#22222e] bg-[#13131b] text-[10px] uppercase tracking-wider text-[#8a877f]">
                    <th className="py-2 px-3 text-left font-semibold">Stat</th>
                    <th className="py-2 px-2.5 text-right font-semibold">Rolled</th>
                    <th className="py-2 px-2.5 text-right font-semibold">Range</th>
                    <th className="py-2 px-3 text-right font-semibold w-[132px]">Perfection</th>
                    {vsEquipped && (
                      <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">
                        vs Equipped
                      </th>
                    )}
                    {evaluation.matchesActiveSetup && (
                      <th className="py-2 px-2.5 text-right font-semibold w-[88px]">Setup</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1b1b25]">
                  {evaluation.rows.map((row) => {
                    const barWidth =
                      row.statPerfectionPct !== null
                        ? Math.max(0, Math.min(100, row.statPerfectionPct))
                        : 0;
                    const dimmed = evaluation.matchesActiveSetup && !row.isChecked;
                    return (
                      <tr
                        key={row.statLine.id}
                        className={dimmed ? 'opacity-50' : 'hover:bg-[#14141d]'}
                      >
                        <td className="py-2 px-3 text-[#e5e2d9]">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {row.statLine.section === 'implicit' && (
                              <span className="px-1 py-0.2 text-[9px] font-mono uppercase rounded bg-[#232032] border border-[#3e375c] text-[#c4b5fd]">
                                IMP
                              </span>
                            )}
                            {row.direction === 'down' && (
                              <span
                                title="Lower roll is better"
                                className="px-1 py-0.2 text-[9px] font-mono rounded bg-[#2b171b] border border-[#612731] text-[#fda4af]"
                              >
                                ↓ Low
                              </span>
                            )}
                            <span className="break-words">{row.statLine.normalizedTemplate}</span>
                          </div>
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums text-[#f5e7c1] whitespace-nowrap">
                          {row.match.rolledDisplay}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums text-[#9c9990] text-[11px] whitespace-nowrap">
                          {formatRangeDisplay(
                            row.match.min,
                            row.match.max,
                            row.match.rawRanges
                          )}
                        </td>
                        <td className="py-2 px-3 text-right">
                          {row.statPerfectionPct !== null ? (
                            <div className="flex flex-col items-end gap-1">
                              <span
                                className={`font-mono font-semibold tabular-nums ${getPerfectionTextColor(row.statPerfectionPct)}`}
                              >
                                {row.statPerfectionPct.toFixed(1)}%
                              </span>
                              <div className="w-24 h-1.5 rounded-full bg-[#1e1e29] overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${getPerfectionBarColor(row.statPerfectionPct)}`}
                                  style={{ width: `${barWidth}%` }}
                                />
                              </div>
                            </div>
                          ) : (
                            <span className="text-[#66645e] font-mono">Missing</span>
                          )}
                        </td>
                        {vsEquipped && (() => {
                          const diff = vsEquipped.perUniqueStatDiffById.get(row.statLine.id);
                          return (
                            <td className="py-2 px-2.5 text-right font-mono tabular-nums whitespace-nowrap text-[11px]">
                              {!diff || diff.status === 'none' ? (
                                <span className="text-[#55534e]">—</span>
                              ) : diff.status === 'new' ? (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#0f2b22] border border-[#1f6b50] text-[#34d399]">
                                  NEW
                                </span>
                              ) : diff.status === 'lost' ? (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#2b1418] border border-[#7a2932] text-[#fda4af]">
                                  LOST
                                </span>
                              ) : diff.status === 'same' ? (
                                <span className="text-[#78756e]">0</span>
                              ) : diff.status === 'up' ? (
                                <span className="text-[#34d399] font-semibold">{diff.label}</span>
                              ) : (
                                <span className="text-[#f87171] font-semibold">{diff.label}</span>
                              )}
                            </td>
                          );
                        })()}
                        {evaluation.matchesActiveSetup && (
                          <td className="py-2 px-2.5 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1">
                              {row.excluded ? (
                                row.reqStatus === 'fail' ? (
                                  <span className="px-1 py-0.5 rounded text-[9px] font-mono font-semibold bg-[#ef4444]/20 border border-[#ef4444]/50 text-[#fca5a5]">
                                    NOT ✕
                                  </span>
                                ) : (
                                  <span className="px-1 py-0.5 rounded text-[9px] font-mono font-semibold bg-[#10b981]/20 border border-[#10b981]/50 text-[#6ee7b7]">
                                    NOT ✓
                                  </span>
                                )
                              ) : (
                                <>
                                  {row.isChecked ? (
                                    <span className="font-mono text-[11px] text-[#c5c1b8] tabular-nums">
                                      {formatCompactNum(row.multiplier)}×
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-[#6a6860]">Off</span>
                                  )}
                                  {row.reqStatus === 'pass' && (
                                    <span className="px-1 py-0.5 rounded text-[9px] font-mono font-semibold bg-[#10b981]/20 border border-[#10b981]/50 text-[#6ee7b7]">
                                      REQ ✓
                                    </span>
                                  )}
                                  {row.reqStatus === 'fail' && (
                                    <span className="px-1 py-0.5 rounded text-[9px] font-mono font-semibold bg-[#ef4444]/20 border border-[#ef4444]/50 text-[#fca5a5]">
                                      REQ ✕
                                    </span>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-md border border-[#3a2a1a] bg-[#1c160f] p-3.5 text-xs text-[#f0cfa0]">
              No rollable numeric stats were found for this Unique item.
            </div>
          )}

          {/* Detected Vaal Implicits */}
          {parsed.detectedVaalImplicits.length > 0 && (
            <div
              data-testid="unique-eval-vaal-list"
              className="rounded-md border border-[#3d295e] bg-[#151022] px-3.5 py-2.5 space-y-1.5"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#d8b4fe]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Detected Vaal Implicits / Enchants</span>
              </div>
              <div className="space-y-1">
                {parsed.detectedVaalImplicits.map((v, i) => (
                  <div
                    key={`${i}-${v.rawText}`}
                    className="flex items-center justify-between gap-2 text-xs font-mono text-[#e9d5ff]"
                  >
                    <span>{v.rawText}</span>
                    {v.matchedMod && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#2a1d42] border border-[#563a87] text-[#c4b5fd]">
                        Matched Vaal Pool
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: LOAD INTO UNIQUE MODE / UPGRADE SEARCH */}
      {activeTab === 'load' && loadPlan && (
        <div className="space-y-3" data-testid="unique-load-panel">
          {/* Live Weighted Perfection & Target Summary Strip */}
          <div className="rounded-md border border-[#2c2c38] bg-[#101016] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span className="text-[#9c9990]">
                Item Weighted Perfection:{' '}
                <strong
                  data-testid="unique-load-live-pct"
                  className={`font-mono tabular-nums ${getPerfectionTextColor(loadPlan.currentWeightedPerfectionPct)}`}
                >
                  {loadPlan.currentWeightedPerfectionPct !== null
                    ? `${loadPlan.currentWeightedPerfectionPct.toFixed(1)}%`
                    : '—'}
                </strong>
              </span>
              <span className="text-[#4a4944]">·</span>
              <span className="text-[#9c9990]">
                Search Target:{' '}
                <strong
                  data-testid="unique-load-target-display"
                  className="font-mono tabular-nums text-[#f5e7c1]"
                >
                  {loadPlan.targetPerfectionPct}%
                </strong>
              </span>
            </div>

            {hasLoadOverrides && (
              <button
                type="button"
                onClick={onResetLoadOverrides}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] text-[#a8a49a] hover:text-[#ecebe6] hover:bg-[#1b1b26] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Weights</span>
              </button>
            )}
          </div>

          {/* Interactive Rollable Stats Table */}
          {loadPlan.rows.length > 0 ? (
            <div
              data-testid="unique-load-table"
              className="rounded-md border border-[#262633] bg-[#0e0e14] overflow-hidden"
            >
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#22222e] bg-[#13131b] text-[10px] uppercase tracking-wider text-[#8a877f]">
                    <th className="py-2 px-2.5 text-center w-8">On</th>
                    <th className="py-2 px-2 text-left font-semibold">Rollable Stat</th>
                    <th className="py-2 px-2 text-center font-semibold w-[64px]">Dir</th>
                    <th className="py-2 px-2 text-right font-semibold w-[74px]">Mult</th>
                    <th className="py-2 px-2.5 text-right font-semibold">Rolled</th>
                    <th className="py-2 px-3 text-right font-semibold w-[68px]">Roll %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1b1b25]">
                  {loadPlan.rows.map((row, idx) => {
                    const ov = loadOverrides[row.statLine.id];
                    const rawMult = ov?.rawMultiplier ?? formatMultInput(row.multiplier);
                    return (
                      <tr
                        key={row.statLine.id}
                        className={row.checked ? 'hover:bg-[#14141d]' : 'opacity-50'}
                      >
                        <td className="py-1.5 px-2.5 text-center">
                          <input
                            type="checkbox"
                            checked={row.checked}
                            data-testid={`unique-load-check-${idx}`}
                            aria-label={`Include ${row.statLine.normalizedTemplate}`}
                            onChange={(e) => onToggleLoadStat(row.statLine.id, e.target.checked)}
                            className="w-3.5 h-3.5 rounded accent-[#c89b3c] cursor-pointer"
                          />
                        </td>
                        <td className="py-1.5 px-2 text-[#e5e2d9]">
                          <div className="leading-snug">{row.statLine.normalizedTemplate}</div>
                          <div className="text-[10px] font-mono text-[#7c7972]">
                            {formatRangeDisplay(
                              row.match.min,
                              row.match.max,
                              row.match.rawRanges
                            )}
                          </div>
                        </td>
                        <td className="py-1.5 px-2 text-center">
                          <button
                            type="button"
                            disabled={!row.checked}
                            data-testid={`unique-load-dir-${idx}`}
                            title={
                              row.direction === 'up'
                                ? 'Higher roll is better (click to flip)'
                                : 'Lower roll is better (click to flip)'
                            }
                            onClick={() => onToggleLoadDirection(row.statLine.id, row.direction)}
                            className={`inline-flex items-center justify-center gap-0.5 w-12 py-0.5 rounded border text-[10px] font-mono font-semibold transition-colors ${
                              !row.checked
                                ? 'border-[#23232e] text-[#615f59] cursor-not-allowed'
                                : row.direction === 'up'
                                  ? 'bg-[#0f241c] border-[#1f5e45] text-[#6ee7b7] hover:border-[#34d399] cursor-pointer'
                                  : 'bg-[#291318] border-[#662633] text-[#fda4af] hover:border-[#fb7185] cursor-pointer'
                            }`}
                          >
                            {row.direction === 'up' ? (
                              <>
                                <ArrowUp className="w-2.5 h-2.5" />
                                <span>Hi</span>
                              </>
                            ) : (
                              <>
                                <ArrowDown className="w-2.5 h-2.5" />
                                <span>Lo</span>
                              </>
                            )}
                          </button>
                        </td>
                        <td className="py-1.5 px-2 text-right">
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            value={rawMult}
                            disabled={!row.checked}
                            aria-label={`Multiplier for ${row.statLine.normalizedTemplate}`}
                            data-testid={`unique-load-mult-${idx}`}
                            onChange={(e) => onChangeLoadMult(row.statLine.id, e.target.value)}
                            className={`w-16 px-1.5 py-0.5 text-right font-mono text-xs tabular-nums rounded bg-[#0c0c10] border focus:outline-none ${
                              !row.checked
                                ? 'border-[#23232e] text-[#615f59] cursor-not-allowed'
                                : Math.abs(row.multiplier - 1.0) > 1e-6
                                  ? 'border-[#c89b3c] text-[#f5e7c1]'
                                  : 'border-[#2d2d39] text-[#f0e6cc] focus:border-[#c89b3c]'
                            }`}
                          />
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-[#d8d5cc] whitespace-nowrap">
                          {row.match.rolledDisplay}
                        </td>
                        <td
                          className={`py-1.5 px-3 text-right font-mono tabular-nums font-semibold ${getPerfectionTextColor(row.statPerfectionPct)}`}
                        >
                          {row.statPerfectionPct !== null
                            ? `${row.statPerfectionPct.toFixed(1)}%`
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-md border border-[#3a2a1a] bg-[#1c160f] p-3.5 text-xs text-[#f0cfa0]">
              No rollable stats available to load into Unique Mode.
            </div>
          )}

          {/* Quick Upgrade Target Perfection Pills + Editable Target % */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#c5c1b8]">
                Target Perfection % for Upgrade Search
              </span>
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="unique-upgrade-target-input"
                  className="text-[11px] text-[#8f8c84]"
                >
                  Exact Target:
                </label>
                <div className="relative">
                  <input
                    id="unique-upgrade-target-input"
                    data-testid="unique-upgrade-target-input"
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={targetPctInput}
                    onChange={(e) => onChangeTargetPctInput(e.target.value)}
                    className="w-16 pl-2 pr-5 py-1 text-right font-mono text-xs tabular-nums rounded bg-[#0c0c10] border border-[#353545] text-[#f5e7c1] focus:border-[#c89b3c] focus:outline-none"
                  />
                  <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-mono text-[#8f8c84]">
                    %
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(
                [
                  { offset: 0 as const, label: 'Match (+0%)' },
                  { offset: 5 as const, label: 'Upgrade (+5%)' },
                  { offset: 10 as const, label: 'Upgrade (+10%)' },
                  { offset: 15 as const, label: 'Upgrade (+15%)' },
                ] as const
              ).map((pill) => {
                const targetVal = computeUniqueUpgradeTargetPct(
                  loadPlan.currentWeightedPerfectionPct,
                  pill.offset
                );
                const selected = upgradeOffset === pill.offset;
                return (
                  <button
                    key={pill.offset}
                    type="button"
                    data-testid={`unique-upgrade-pill-${pill.offset}`}
                    aria-pressed={selected}
                    onClick={() => onSelectUpgradeOffset(pill.offset)}
                    className={`px-2.5 py-2 rounded border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#c89b3c]/20 border-[#c89b3c] text-[#f5e7c1]'
                        : 'bg-[#0e0e14] border-[#282834] text-[#a8a49a] hover:border-[#3e3e52] hover:text-[#ecebe6]'
                    }`}
                  >
                    <div className="text-[11px] font-semibold leading-tight">{pill.label}</div>
                    <div className="text-[10px] font-mono text-[#9c9990] mt-0.5 tabular-nums">
                      Target {targetVal}%
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Ignored / Fixed Lines Drawer */}
      {parsed.ignoredLines.length > 0 && (
        <div className="rounded-md border border-[#242430] bg-[#0f0f14] overflow-hidden">
          <button
            type="button"
            data-testid="unique-ignored-lines-toggle"
            aria-expanded={ignoredOpen}
            onClick={() => setIgnoredOpen((prev) => !prev)}
            className="w-full px-3.5 py-2 flex items-center justify-between text-xs text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#15151d] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5 font-medium">
              {ignoredOpen ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
              <span>Fixed / Ignored Lines ({parsed.ignoredLines.length})</span>
            </span>
            <span className="text-[10px] text-[#73706a]">
              Grants Skill, runes &amp; unscalable lines
            </span>
          </button>

          {ignoredOpen && (
            <div className="border-t border-[#20202b] divide-y divide-[#1a1a24] max-h-40 overflow-y-auto">
              {parsed.ignoredLines.map((line, idx) => {
                const badge = IGNORED_BADGE[line.reason];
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
  );
};
