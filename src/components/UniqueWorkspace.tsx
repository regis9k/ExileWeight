import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronRight, Lock, Search, Sparkles, X } from 'lucide-react';
import {
  ManualStatMappings,
  ModDefinition,
  SelectedModConfig,
  SelectedUniqueStatConfig,
  UniqueItemRecord,
  UniqueStatLine,
  VmaxOverrides,
} from '../types/poe2';
import { resolveModConstraintMode } from '../utils/modConstraintMode';
import {
  ResolvedTradeStatResult,
  StatLookupIndex,
  resolveModTradeStat,
} from '../utils/statMatcher';
import { ComputedUniqueStatWeight } from '../utils/uniqueMath';
import { ResolvedUniqueStatTradeResult } from '../utils/uniqueParser';
import { ModRow } from './ModRow';
import { UniqueStatRow } from './UniqueStatRow';

interface UniqueWorkspaceProps {
  uniques: UniqueItemRecord[];
  selectedUnique: UniqueItemRecord | null;
  activeBaseType?: string;
  activeCategoryLabel?: string;
  rollableImplicits: UniqueStatLine[];
  rollableExplicits: UniqueStatLine[];
  fixedLines: UniqueStatLine[];
  selectedStatMap: Map<string, SelectedUniqueStatConfig>;
  resolvedStatByLineId: Map<string, ResolvedUniqueStatTradeResult>;
  perStatWeightById: Map<string, ComputedUniqueStatWeight>;
  vaalMods: ModDefinition[];
  selectedVaalMap: Map<string, SelectedModConfig>;
  vaalResolvedTradeByModId: Map<string, ResolvedTradeStatResult>;
  statIndex: StatLookupIndex;
  manualMappings: ManualStatMappings;
  vmaxOverrides: VmaxOverrides;
  maxIlvl: number;
  onSelectUnique: (unique: UniqueItemRecord) => void;
  onToggleStat: (statLineId: string) => void;
  onSelectAllRollable: () => void;
  onClearAllRollable: () => void;
  onDirectionToggle: (statLineId: string) => void;
  onMultiplierChange: (statLineId: string, rawValue: string) => void;
  onToggleRequired: (statLineId: string) => void;
  onToggleExcluded?: (statLineId: string) => void;
  onReqValueChange: (statLineId: string, rawValue: string) => void;
  onOpenUniqueStatMapper: (stat: UniqueStatLine) => void;
  onToggleVaalMod: (modId: string) => void;
  onVaalMultiplierChange: (modId: string, rawValue: string) => void;
  onVaalCycleMode: (modId: string) => void;
  onVaalReqMinChange: (modId: string, rawValue: string) => void;
  onOpenVaalMapper: (mod: ModDefinition) => void;
  onSetVmaxOverride: (modId: string, vMax: number) => void;
  onClearVmaxOverride: (modId: string) => void;
  onCloneToCustom?: () => void;
}

export const UniqueWorkspace: React.FC<UniqueWorkspaceProps> = ({
  uniques,
  selectedUnique,
  activeBaseType,
  activeCategoryLabel,
  rollableImplicits,
  rollableExplicits,
  fixedLines,
  selectedStatMap,
  resolvedStatByLineId,
  perStatWeightById,
  vaalMods,
  selectedVaalMap,
  vaalResolvedTradeByModId,
  statIndex,
  manualMappings,
  vmaxOverrides,
  maxIlvl,
  onSelectUnique,
  onToggleStat,
  onSelectAllRollable,
  onClearAllRollable,
  onDirectionToggle,
  onMultiplierChange,
  onToggleRequired,
  onToggleExcluded,
  onReqValueChange,
  onOpenUniqueStatMapper,
  onToggleVaalMod,
  onVaalMultiplierChange,
  onVaalCycleMode,
  onVaalReqMinChange,
  onOpenVaalMapper,
  onSetVmaxOverride,
  onClearVmaxOverride,
  onCloneToCustom,
}) => {
  const [fixedExpanded, setFixedExpanded] = useState(false);
  const [vaalExpanded, setVaalExpanded] = useState(false);
  const [poolFilterQuery, setPoolFilterQuery] = useState('');
  const [selectedStripExpanded, setSelectedStripExpanded] = useState(true);

  useEffect(() => {
    setPoolFilterQuery('');
  }, [selectedUnique?.id]);

  const featuredUniques = useMemo(() => {
    const preferredNames = [
      'Heart of the Well',
      "Horror's Flight",
      'Ingenuity',
      "Ventor's Gamble",
      'Headhunter',
      'Astramentis',
      'Hand of Wisdom and Action',
      'Widowhail',
    ];
    const picked: UniqueItemRecord[] = [];
    const seen = new Set<string>();
    for (const target of preferredNames) {
      const found = uniques.find((u) => u.name.toLowerCase() === target.toLowerCase());
      if (found && !seen.has(found.id)) {
        seen.add(found.id);
        picked.push(found);
      }
      if (picked.length >= 6) break;
    }
    if (picked.length < 6) {
      for (const u of uniques) {
        if (!seen.has(u.id)) {
          seen.add(u.id);
          picked.push(u);
        }
        if (picked.length >= 6) break;
      }
    }
    return picked;
  }, [uniques]);

  const selectedVaalCount = useMemo(() => {
    let count = 0;
    for (const m of vaalMods) {
      if (selectedVaalMap.has(m.id)) count += 1;
    }
    return count;
  }, [vaalMods, selectedVaalMap]);

  const isVariableModPool = Boolean(selectedUnique?.variableModPool);

  const selectedPoolStats = useMemo(() => {
    if (!isVariableModPool || selectedStatMap.size === 0) return [];
    const out: UniqueStatLine[] = [];
    for (const stat of [...rollableImplicits, ...rollableExplicits]) {
      if (selectedStatMap.has(stat.id)) {
        out.push(stat);
      }
    }
    return out;
  }, [isVariableModPool, rollableImplicits, rollableExplicits, selectedStatMap]);

  const normalizedPoolQuery = poolFilterQuery.trim().toLowerCase();
  const filteredRollableImplicits = useMemo(() => {
    if (!isVariableModPool || !normalizedPoolQuery) return rollableImplicits;
    return rollableImplicits.filter((s) =>
      s.rawText.toLowerCase().includes(normalizedPoolQuery) ||
      s.normalizedTemplate.toLowerCase().includes(normalizedPoolQuery)
    );
  }, [isVariableModPool, normalizedPoolQuery, rollableImplicits]);

  const filteredRollableExplicits = useMemo(() => {
    if (!isVariableModPool || !normalizedPoolQuery) return rollableExplicits;
    return rollableExplicits.filter((s) =>
      s.rawText.toLowerCase().includes(normalizedPoolQuery) ||
      s.normalizedTemplate.toLowerCase().includes(normalizedPoolQuery)
    );
  }, [isVariableModPool, normalizedPoolQuery, rollableExplicits]);

  if (!selectedUnique) {
    return (
      <section
        data-testid="unique-empty-state"
        className="rounded-lg border border-[#272731] bg-[#131318] p-6 text-center space-y-3"
      >
        <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#24170f] border border-[#ea580c]/40 text-[#f4b06b]">
          <Sparkles className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h2 className="font-display text-sm font-semibold text-[#f0e6cc] tracking-wide">
            Select a PoE 2 Unique Item
          </h2>
          <p className="text-xs text-[#9c9990] max-w-md mx-auto">
            Search any of the {uniques.length.toLocaleString()} indexed PoE 2 Uniques above to weight
            exact roll perfection (<span className="font-mono text-[#e0b455]">0–100%</span> Delta
            Normalization), flip downside directions, and filter Vaal Implicits.
          </p>
        </div>
        {featuredUniques.length > 0 && (
          <div className="pt-2 flex flex-wrap items-center justify-center gap-1.5">
            {featuredUniques.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => onSelectUnique(u)}
                className="px-2.5 py-1 rounded-md text-xs bg-[#181512] border border-[#4a321d] text-[#f4b06b] hover:bg-[#241c15] hover:border-[#ea580c]/70 transition-colors cursor-pointer"
              >
                {u.name}
              </button>
            ))}
          </div>
        )}
      </section>
    );
  }

  const totalRollable = rollableImplicits.length + rollableExplicits.length;
  const vaalHalf = Math.ceil(vaalMods.length / 2);

  return (
    <div className="space-y-2.5" data-testid="unique-workspace">
      {/* Main Rollable Stats Card */}
      <section
        aria-label="Unique Rollable Stats"
        className="rounded-lg border border-[#272731] bg-[#131318] overflow-hidden"
      >
        {/* Header Bar */}
        <div className="px-3 py-2 border-b border-[#24242f] bg-[#16151a] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
            <h2 className="font-display text-[12px] font-semibold uppercase tracking-wider text-[#e5d8b8]">
              Unique Rollable Stats
            </h2>
            <span className="text-xs font-semibold text-[#f4b06b] truncate">
              {selectedUnique.name}
            </span>
            <span className="text-[11px] text-[#8f8c83] truncate" data-testid="unique-header-base-meta">
              · {activeBaseType || selectedUnique.baseType} · {activeCategoryLabel || selectedUnique.categoryLabel}
            </span>
            {isVariableModPool && (
              <span
                data-testid="unique-variable-pool-badge"
                className="px-1.5 py-0 rounded text-[10px] font-mono bg-[#182231] border border-[#2f4568] text-[#93c5fd]"
                title={`Variable-Mod-Pool Unique: rolls up to ${selectedUnique.maxRolledMods ?? 4} explicit modifiers simultaneously from a ${rollableExplicits.length}-mod pool`}
              >
                Pool · up to {selectedUnique.maxRolledMods ?? 4} mods
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            {isVariableModPool && (
              <div className="relative">
                <Search className="w-3 h-3 text-[#7a7870] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={poolFilterQuery}
                  onChange={(e) => setPoolFilterQuery(e.target.value)}
                  placeholder={`Filter ${totalRollable} pool mods...`}
                  data-testid="unique-pool-filter-input"
                  aria-label="Filter Pool Mods"
                  className="h-6 w-44 sm:w-52 pl-6 pr-5 rounded bg-[#0e0e13] border border-[#303040] text-[11px] text-[#ecebe6] placeholder:text-[#6b6962] focus:border-[#c89b3c] focus:outline-none"
                />
                {poolFilterQuery && (
                  <button
                    type="button"
                    onClick={() => setPoolFilterQuery('')}
                    aria-label="Clear pool mod filter"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#7a7870] hover:text-[#ecebe6] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
            {onCloneToCustom && (
              <button
                type="button"
                data-testid="unique-to-custom-btn"
                onClick={onCloneToCustom}
                disabled={selectedStatMap.size === 0 && selectedVaalMap.size === 0}
                title="Clone selected Unique stats into Custom Mode for free-form editing & weighting"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[#181f29] border border-[#324663] text-[#93c5fd] hover:bg-[#1f2938] hover:border-[#60a5fa] disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ArrowRight className="w-3 h-3" />
                <span>Custom</span>
              </button>
            )}
            <button
              type="button"
              data-testid="unique-select-all-btn"
              onClick={onSelectAllRollable}
              disabled={totalRollable === 0}
              className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#1c1c25] border border-[#2f2f3d] text-[#dcd9d0] hover:border-[#c89b3c]/60 hover:text-[#f5e3b3] disabled:opacity-40 transition-colors cursor-pointer"
            >
              Select All
            </button>
            <button
              type="button"
              data-testid="unique-clear-all-btn"
              onClick={onClearAllRollable}
              disabled={selectedStatMap.size === 0}
              className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#1c1c25] border border-[#2f2f3d] text-[#a8a49a] hover:border-[#f87171]/60 hover:text-[#fca5a5] disabled:opacity-40 transition-colors cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>

        {/* Collapsible Selected Pool Mods Strip (Variable-Mod-Pool Uniques) */}
        {isVariableModPool && selectedPoolStats.length > 0 && (
          <div
            data-testid="unique-selected-pool-strip"
            className="border-b border-[#29241b] bg-[#161410]"
          >
            <button
              type="button"
              onClick={() => setSelectedStripExpanded((prev) => !prev)}
              aria-expanded={selectedStripExpanded}
              className="w-full px-3 py-1.5 flex items-center justify-between text-left hover:bg-[#1c1914] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-[#f5d88e]">
                {selectedStripExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5 text-[#c89b3c]" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-[#c89b3c]" />
                )}
                <span>Selected Pool Mods ({selectedPoolStats.length})</span>
              </span>
              <span className="text-[10px] text-[#9c9484]">
                Active picks stay pinned while filtering
              </span>
            </button>
            {selectedStripExpanded && (
              <div className="px-3 pb-2 flex flex-wrap gap-1.5">
                {selectedPoolStats.map((stat) => {
                  const cfg = selectedStatMap.get(stat.id);
                  const w = perStatWeightById.get(stat.id);
                  const isExcl = Boolean(cfg?.excluded);
                  const isReq = Boolean(!isExcl && cfg?.required);
                  return (
                    <span
                      key={stat.id}
                      className={`inline-flex items-center gap-1.5 pl-2 pr-1 py-0.5 rounded text-[11px] border ${
                        isExcl
                          ? 'bg-[#29141a] border-[#f43f5e]/55 text-[#fda4af]'
                          : isReq
                            ? 'bg-[#261f12] border-[#c89b3c]/70 text-[#f5e3b3]'
                            : 'bg-[#1d1a14] border-[#3c3424] text-[#ece6d8]'
                      }`}
                    >
                      <span className="truncate max-w-[260px]" title={stat.rawText}>
                        {stat.rawText}
                      </span>
                      <span className="font-mono text-[10px] opacity-80">
                        {isExcl
                          ? 'NOT'
                          : `${isReq ? 'REQ · ' : ''}×${cfg?.multiplier ?? 1}${w ? ` (w=${w.roundedWeight})` : ''}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleStat(stat.id)}
                        aria-label={`Remove ${stat.rawText}`}
                        className="p-0.5 rounded hover:bg-black/30 text-[#9c9484] hover:text-[#fca5a5] cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {totalRollable === 0 ? (
          <div className="px-3 py-5 text-center text-xs text-[#8f8c83]">
            This Unique has no variable roll ranges on the active variant — use{' '}
            <span className="text-[#e0b455]">Vaal Implicits</span> below or Quick Trade Filters to
            target specific corruptions.
          </div>
        ) : (
          <div>
            {/* IMPLICIT ROLLS (only rendered when rollable implicits exist) */}
            {filteredRollableImplicits.length > 0 && (
              <div data-testid="unique-implicit-rolls-section">
                <div className="px-3 py-1 bg-[#111117] border-b border-[#22222c] flex items-center justify-between">
                  <span className="text-[10.5px] font-mono font-semibold uppercase tracking-wider text-[#93c5fd]">
                    Implicit Rolls
                  </span>
                  <span className="text-[10px] font-mono text-[#7a7870]">
                    {filteredRollableImplicits.length}
                  </span>
                </div>
                <div>
                  {filteredRollableImplicits.map((stat) => (
                    <UniqueStatRow
                      key={stat.id}
                      stat={stat}
                      selectedConfig={selectedStatMap.get(stat.id)}
                      resolvedTrade={resolvedStatByLineId.get(stat.id)}
                      computedWeight={perStatWeightById.get(stat.id)}
                      isVariableModPool={isVariableModPool}
                      onToggle={onToggleStat}
                      onDirectionToggle={onDirectionToggle}
                      onMultiplierChange={onMultiplierChange}
                      onToggleRequired={onToggleRequired}
                      onToggleExcluded={onToggleExcluded}
                      onReqValueChange={onReqValueChange}
                      onOpenMapper={onOpenUniqueStatMapper}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* EXPLICIT ROLLS */}
            {rollableExplicits.length > 0 && (
              <div data-testid="unique-explicit-rolls-section">
                <div className="px-3 py-1 bg-[#111117] border-y first:border-t-0 border-[#22222c] flex items-center justify-between">
                  <span className="text-[10.5px] font-mono font-semibold uppercase tracking-wider text-[#e0b455]">
                    {isVariableModPool ? 'Rollable Pool Mods' : 'Explicit Rolls'}
                  </span>
                  <span className="text-[10px] font-mono text-[#7a7870]">
                    {normalizedPoolQuery
                      ? `${filteredRollableExplicits.length} / ${rollableExplicits.length}`
                      : rollableExplicits.length}
                  </span>
                </div>
                {filteredRollableExplicits.length === 0 ? (
                  <div className="px-3 py-6 text-center text-xs text-[#8f8c83]">
                    No pool mods match <span className="font-mono text-[#e0b455]">"{poolFilterQuery}"</span>.
                  </div>
                ) : (
                  <div>
                    {filteredRollableExplicits.map((stat) => (
                      <UniqueStatRow
                        key={stat.id}
                        stat={stat}
                        selectedConfig={selectedStatMap.get(stat.id)}
                        resolvedTrade={resolvedStatByLineId.get(stat.id)}
                        computedWeight={perStatWeightById.get(stat.id)}
                        isVariableModPool={isVariableModPool}
                        onToggle={onToggleStat}
                        onDirectionToggle={onDirectionToggle}
                        onMultiplierChange={onMultiplierChange}
                        onToggleRequired={onToggleRequired}
                        onToggleExcluded={onToggleExcluded}
                        onReqValueChange={onReqValueChange}
                        onOpenMapper={onOpenUniqueStatMapper}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Collapsible FIXED / UNSCALABLE STATS Panel (collapsed by default) */}
      {fixedLines.length > 0 && (
        <section
          data-testid="unique-fixed-stats-panel"
          className="rounded-lg border border-[#252530] bg-[#121217] overflow-hidden"
        >
          <button
            type="button"
            data-testid="unique-fixed-stats-toggle"
            aria-expanded={fixedExpanded}
            onClick={() => setFixedExpanded((prev) => !prev)}
            className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-[#17171f] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              {fixedExpanded ? (
                <ChevronDown className="w-3.5 h-3.5 text-[#8f8c83]" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-[#8f8c83]" />
              )}
              <Lock className="w-3 h-3 text-[#7a7870]" />
              <span className="font-display text-[11.5px] font-semibold uppercase tracking-wider text-[#b7b4aa]">
                Fixed / Unscalable Stats
              </span>
              <span className="px-1.5 py-0 rounded-full text-[10px] font-mono bg-[#1d1d27] border border-[#2d2d3b] text-[#9c9990]">
                {fixedLines.length}
              </span>
            </span>
            <span className="text-[10.5px] text-[#76746c]">Static item lines</span>
          </button>

          {fixedExpanded && (
            <div className="px-3 py-2 border-t border-[#22222c] space-y-1 bg-[#0f0f14]">
              {fixedLines.map((line) => (
                <div
                  key={line.id}
                  className="flex items-center gap-2 text-xs text-[#9c9990] leading-snug"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4a4a5a] shrink-0" />
                  <span>{line.rawText}</span>
                  {line.section === 'implicit' && (
                    <span className="text-[9.5px] font-mono uppercase text-[#7aa2d4]">
                      implicit
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Reusable Collapsible VAAL IMPLICITS Panel filtered to the selected Unique's category */}
      {vaalMods.length > 0 && (
        <section
          data-testid="unique-vaal-implicits-panel"
          className="rounded-lg border border-[#3a2026] bg-[#141115] overflow-hidden"
        >
          <button
            type="button"
            data-testid="unique-vaal-implicits-toggle"
            aria-expanded={vaalExpanded}
            onClick={() => setVaalExpanded((prev) => !prev)}
            className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-[#1b151a] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              {vaalExpanded ? (
                <ChevronDown className="w-3.5 h-3.5 text-[#f87171]" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-[#f87171]" />
              )}
              <span className="font-display text-[11.5px] font-semibold uppercase tracking-wider text-[#fca5a5]">
                Vaal Implicits ({activeCategoryLabel || selectedUnique.categoryLabel})
              </span>
              <span className="px-1.5 py-0 rounded-full text-[10px] font-mono bg-[#29151a] border border-[#542630] text-[#fda4af]">
                {vaalMods.length}
              </span>
              {selectedVaalCount > 0 && (
                <span className="px-1.5 py-0 rounded-full text-[10px] font-mono bg-[#c89b3c]/20 border border-[#c89b3c]/50 text-[#f5d88e]">
                  {selectedVaalCount} active
                </span>
              )}
            </span>
            <span className="text-[10.5px] text-[#9c8488]">
              Weighted (+100×Mult max) · REQ · NOT · COUNT
            </span>
          </button>

          {vaalExpanded && (
            <div className="border-t border-[#2d1a20] grid grid-cols-1 xl:grid-cols-2 xl:divide-x divide-[#24181c]">
              {[vaalMods.slice(0, vaalHalf), vaalMods.slice(vaalHalf)].map((col, colIdx) => (
                <div key={colIdx} className="divide-y divide-[#1f191d]">
                  {col.map((mod) => {
                    const sel = selectedVaalMap.get(mod.id);
                    const resolved =
                      vaalResolvedTradeByModId.get(mod.id) ??
                      resolveModTradeStat(mod, statIndex, manualMappings);
                    const constraint = sel
                      ? resolveModConstraintMode(sel)
                      : { mode: 'weighted' as const };
                    return (
                      <ModRow
                        key={mod.id}
                        mod={mod}
                        maxIlvl={maxIlvl}
                        isSelected={Boolean(sel)}
                        multiplier={sel?.multiplier ?? 1.0}
                        rawMultiplier={sel?.rawMultiplier}
                        mode={constraint.mode}
                        countGroup={constraint.countGroup}
                        reqMin={sel?.reqMin ?? ''}
                        resolvedStatId={resolved.statId}
                        resolvedStatText={resolved.statText}
                        isManualMapping={resolved.isManual}
                        resolutionTier={resolved.resolutionTier}
                        isAmbiguousUnverified={resolved.isAmbiguousUnverified}
                        duplicateCandidateCount={resolved.allSameTextCandidates.length}
                        vmaxOverride={vmaxOverrides[mod.id]}
                        onToggle={onToggleVaalMod}
                        onMultiplierChange={onVaalMultiplierChange}
                        onCycleMode={onVaalCycleMode}
                        onReqMinChange={onVaalReqMinChange}
                        onOpenMapper={onOpenVaalMapper}
                        onSetVmaxOverride={onSetVmaxOverride}
                        onClearVmaxOverride={onClearVmaxOverride}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
