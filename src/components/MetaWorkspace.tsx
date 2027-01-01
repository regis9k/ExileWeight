import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { SelectedMetaModConfig } from '../types/poe2';
import { AggregatedMetaModEntry, AggregatedMetaModPool } from '../utils/metaPresetEngine';
import { getActivePseudoCoverage, isModCoveredByPseudo } from '../utils/pseudoResistances';
import { MetaModRow } from './MetaModRow';
import { MetaSelectedModsStrip } from './MetaSelectedModsStrip';

interface MetaWorkspaceProps {
  pool: AggregatedMetaModPool;
  maxIlvl: number;
  searchQuery: string;
  scopedCategoryCount: number;
  essenceExclusiveOnly: boolean;
  onEssenceExclusiveOnlyChange: (exclusiveOnly: boolean) => void;
  selectedMods: SelectedMetaModConfig[];
  selectedMap: Map<string, SelectedMetaModConfig>;
  onToggleMod: (poolKey: string) => void;
  onMultiplierChange: (poolKey: string, rawValue: string) => void;
  onToggleNotMode: (poolKey: string) => void;
  onRemoveMod: (poolKey: string) => void;
  onClearAll: () => void;
}

export const MetaWorkspace: React.FC<MetaWorkspaceProps> = ({
  pool,
  maxIlvl,
  searchQuery,
  scopedCategoryCount,
  essenceExclusiveOnly,
  onEssenceExclusiveOnlyChange,
  selectedMods,
  selectedMap,
  onToggleMod,
  onMultiplierChange,
  onToggleNotMode,
  onRemoveMod,
  onClearAll,
}) => {
  // Pseudo starts collapsed by default (consistent with Rare mode)
  const [pseudoExpanded, setPseudoExpanded] = useState(false);
  const [baseExpanded, setBaseExpanded] = useState(true);
  const [desecratedExpanded, setDesecratedExpanded] = useState(true);
  const [otherworldlyExpanded, setOtherworldlyExpanded] = useState(true);
  const [genesisExpanded, setGenesisExpanded] = useState(true);
  const [essenceExpanded, setEssenceExpanded] = useState(true);
  const [vaalExpanded, setVaalExpanded] = useState(true);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const hasSearchQuery = normalizedQuery.length > 0;

  // Filter aggregated lists purely by searchQuery (independent of selectedMap!)
  const filtered = useMemo(() => {
    const matches = (entry: AggregatedMetaModEntry): boolean => {
      if (!normalizedQuery) return true;
      if (entry.text.toLowerCase().includes(normalizedQuery)) return true;
      if (entry.normalizedText.includes(normalizedQuery)) return true;
      if (entry.slotBreakdown.some((s) => s.categoryLabel.toLowerCase().includes(normalizedQuery))) {
        return true;
      }
      return false;
    };

    const pseudoMods = normalizedQuery ? pool.pseudoMods.filter(matches) : pool.pseudoMods;
    const basePrefixes = normalizedQuery ? pool.basePrefixes.filter(matches) : pool.basePrefixes;
    const baseSuffixes = normalizedQuery ? pool.baseSuffixes.filter(matches) : pool.baseSuffixes;
    const desecratedPrefixes = normalizedQuery
      ? pool.desecratedPrefixes.filter(matches)
      : pool.desecratedPrefixes;
    const desecratedSuffixes = normalizedQuery
      ? pool.desecratedSuffixes.filter(matches)
      : pool.desecratedSuffixes;
    const otherworldlyPrefixes = normalizedQuery
      ? pool.otherworldlyPrefixes.filter(matches)
      : pool.otherworldlyPrefixes;
    const otherworldlySuffixes = normalizedQuery
      ? pool.otherworldlySuffixes.filter(matches)
      : pool.otherworldlySuffixes;
    const genesisPrefixes = normalizedQuery
      ? pool.genesisPrefixes.filter(matches)
      : pool.genesisPrefixes;
    const genesisSuffixes = normalizedQuery
      ? pool.genesisSuffixes.filter(matches)
      : pool.genesisSuffixes;
    const essencePrefixes = normalizedQuery
      ? pool.essencePrefixes.filter(matches)
      : pool.essencePrefixes;
    const essenceSuffixes = normalizedQuery
      ? pool.essenceSuffixes.filter(matches)
      : pool.essenceSuffixes;
    const corruptedImplicits = normalizedQuery
      ? pool.corruptedImplicits.filter(matches)
      : pool.corruptedImplicits;

    const totalVisible =
      pseudoMods.length +
      basePrefixes.length +
      baseSuffixes.length +
      desecratedPrefixes.length +
      desecratedSuffixes.length +
      otherworldlyPrefixes.length +
      otherworldlySuffixes.length +
      genesisPrefixes.length +
      genesisSuffixes.length +
      essencePrefixes.length +
      essenceSuffixes.length +
      corruptedImplicits.length;

    return {
      pseudoMods,
      pseudoHalf: Math.ceil(pseudoMods.length / 2),
      basePrefixes,
      baseSuffixes,
      desecratedPrefixes,
      desecratedSuffixes,
      otherworldlyPrefixes,
      otherworldlySuffixes,
      genesisPrefixes,
      genesisSuffixes,
      essencePrefixes,
      essenceSuffixes,
      corruptedImplicits,
      vaalHalf: Math.ceil(corruptedImplicits.length / 2),
      totalVisible,
    };
  }, [pool, normalizedQuery]);

  const selectedPseudoCount = useMemo(() => {
    let count = 0;
    for (const m of pool.pseudoMods) {
      if (selectedMap.has(m.poolKey)) count += 1;
    }
    return count;
  }, [pool.pseudoMods, selectedMap]);

  const metaPseudoCoveredKeys = useMemo(() => {
    const pseudoInputs: Array<{
      mod: Pick<AggregatedMetaModEntry, 'isPseudo' | 'pseudoKind'>;
      mode?: string;
      multiplier: number;
    }> = [];
    for (const sel of selectedMods) {
      const entry = pool.byPoolKey.get(sel.poolKey);
      if (entry?.isPseudo) {
        pseudoInputs.push({ mod: entry, mode: sel.mode, multiplier: sel.multiplier });
      }
    }
    const { coveredDomains, activeWeightedPseudoKinds } = getActivePseudoCoverage(pseudoInputs);
    const covered = new Set<string>();
    if (coveredDomains.size > 0 || activeWeightedPseudoKinds.has('total_attributes')) {
      for (const entry of pool.allEntries) {
        if (isModCoveredByPseudo(entry, coveredDomains, activeWeightedPseudoKinds)) {
          covered.add(entry.poolKey);
        }
      }
    }
    return covered;
  }, [selectedMods, pool.byPoolKey, pool.allEntries]);

  const renderRow = (entry: AggregatedMetaModEntry) => {
    const sel = selectedMap.get(entry.poolKey);
    return (
      <MetaModRow
        key={entry.poolKey}
        entry={entry}
        maxIlvl={maxIlvl}
        isSelected={Boolean(sel)}
        isInPseudo={metaPseudoCoveredKeys.has(entry.poolKey)}
        multiplier={sel ? sel.multiplier : 1.0}
        rawMultiplier={sel?.rawMultiplier}
        mode={sel?.mode ?? 'weighted'}
        onToggle={onToggleMod}
        onMultiplierChange={onMultiplierChange}
        onToggleNotMode={onToggleNotMode}
      />
    );
  };

  return (
    <div className="space-y-2.5" data-testid="meta-workspace">
      <MetaSelectedModsStrip
        selectedMods={selectedMods}
        byPoolKey={pool.byPoolKey}
        onMultiplierChange={onMultiplierChange}
        onToggleNotMode={onToggleNotMode}
        onRemove={onRemoveMod}
        onClearAll={onClearAll}
      />

      {scopedCategoryCount === 0 ? (
        <div className="rounded-lg border border-[#272731] bg-[#131318] p-8 text-center">
          <p className="text-sm text-[#c9c6bc]">No gear slots enabled in Build Gear Scope.</p>
          <p className="text-xs text-[#85827a] mt-1">
            Enable one or more equipment categories above (or click <span className="text-[#c4b5fd]">Core</span> / <span className="text-[#c4b5fd]">All</span>) to aggregate your build mod pool.
          </p>
        </div>
      ) : filtered.totalVisible === 0 ? (
        <div className="rounded-lg border border-[#272731] bg-[#131318] p-8 text-center">
          <p className="text-sm text-[#c9c6bc]">No build pool mods match your search filter.</p>
          <p className="text-xs text-[#85827a] mt-1">
            Try clearing the Filter Mods box or expanding your Build Gear Scope / Defense Bases.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {/* SECTION 0: PSEUDO MODS */}
          {filtered.pseudoMods.length > 0 && (
            <section
              aria-label="Meta Pseudo Mods"
              data-testid="meta-pseudo-section"
              className="rounded-lg border border-[#2c4a82]/75 bg-[#10141e] overflow-hidden"
            >
              <button
                type="button"
                data-testid="meta-pseudo-toggle"
                onClick={() => setPseudoExpanded((prev) => !prev)}
                aria-expanded={pseudoExpanded}
                className="w-full h-10 px-3 flex items-center justify-between gap-2 bg-[#131b2c] hover:bg-[#172238] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {pseudoExpanded ? (
                    <ChevronDown className="w-4 h-4 text-[#60a5fa] shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#60a5fa] shrink-0" />
                  )}
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#172542] text-[#93c5fd] border border-[#2c4a82] shrink-0">
                    PSEUDO
                  </span>
                  <h2 className="font-display text-sm font-semibold text-[#e2edff] tracking-wide whitespace-nowrap shrink-0">
                    Pseudo Mods
                  </h2>
                  <span className="text-xs text-[#8da7cf] whitespace-nowrap shrink-0">
                    {hasSearchQuery
                      ? `${filtered.pseudoMods.length} of ${pool.pseudoMods.length} available`
                      : `${filtered.pseudoMods.length} available`}
                  </span>
                  {selectedPseudoCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10.5px] font-mono font-semibold bg-[#1d3a6e] text-[#bfdbfe] border border-[#3b82f6]/60 whitespace-nowrap shrink-0">
                      {selectedPseudoCount} active
                    </span>
                  )}
                  {hasSearchQuery && !pseudoExpanded && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#182942] text-[#7dd3fc] border border-[#38bdf8]/50 whitespace-nowrap shrink-0">
                      {filtered.pseudoMods.length}{' '}
                      {filtered.pseudoMods.length === 1 ? 'match' : 'matches'} · expand
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-mono text-[#6e85aa] hidden sm:inline whitespace-nowrap shrink-0">
                  Deduplicated across scope
                </span>
              </button>

              {pseudoExpanded && (
                <div className="border-t border-[#22365c] grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[#1f2e4d]">
                  {filtered.pseudoMods.length > 1 ? (
                    <>
                      <div>{filtered.pseudoMods.slice(0, filtered.pseudoHalf).map(renderRow)}</div>
                      <div>{filtered.pseudoMods.slice(filtered.pseudoHalf).map(renderRow)}</div>
                    </>
                  ) : (
                    <div className="xl:col-span-2">{filtered.pseudoMods.map(renderRow)}</div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* SECTION 1: BASE MODS */}
          {(filtered.basePrefixes.length > 0 || filtered.baseSuffixes.length > 0) && (
            <section
              aria-label="Meta Base Mods"
              data-testid="meta-base-section"
              className="rounded-lg border border-[#272731] bg-[#131318] overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setBaseExpanded((prev) => !prev)}
                aria-expanded={baseExpanded}
                className="w-full flex items-center justify-between px-3.5 py-2.5 bg-[#17171f] border-b border-[#24242f] hover:bg-[#1c1c26] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  {baseExpanded ? (
                    <ChevronDown className="w-4 h-4 text-[#c89b3c]" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#c89b3c]" />
                  )}
                  <h2 className="font-display text-sm font-semibold text-[#f0e6cc] tracking-wide">
                    Base Mods
                  </h2>
                  <span className="text-xs text-[#8f8c83]">
                    {filtered.basePrefixes.length} Prefixes · {filtered.baseSuffixes.length} Suffixes
                  </span>
                </div>
                <span className="text-[11px] font-mono text-[#7a7870] hidden sm:inline">
                  Deduplicated · resolves local/global per slot on Apply
                </span>
              </button>

              {baseExpanded && (
                <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[#24242f]">
                  <div>
                    <div className="flex items-center justify-between px-3 py-1.5 bg-[#111117] border-b border-[#22222c]">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#17253d] text-[#60a5fa] border border-[#253b61]">
                          PRE
                        </span>
                        <span className="text-xs font-semibold text-[#d4d1c8]">
                          Prefixes ({filtered.basePrefixes.length})
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-[#6f6d66]">Mult · Mode</span>
                    </div>
                    {filtered.basePrefixes.length === 0 ? (
                      <p className="px-4 py-5 text-xs text-[#7a7870]">No matching base prefixes.</p>
                    ) : (
                      <div>{filtered.basePrefixes.map(renderRow)}</div>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between px-3 py-1.5 bg-[#111117] border-b border-[#22222c]">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#102a22] text-[#34d399] border border-[#1d4c3d]">
                          SUF
                        </span>
                        <span className="text-xs font-semibold text-[#d4d1c8]">
                          Suffixes ({filtered.baseSuffixes.length})
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-[#6f6d66]">Mult · Mode</span>
                    </div>
                    {filtered.baseSuffixes.length === 0 ? (
                      <p className="px-4 py-5 text-xs text-[#7a7870]">No matching base suffixes.</p>
                    ) : (
                      <div>{filtered.baseSuffixes.map(renderRow)}</div>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* SECTION 2: DESECRATED MODS */}
          {(filtered.desecratedPrefixes.length > 0 || filtered.desecratedSuffixes.length > 0) && (
            <section
              aria-label="Meta Desecrated Mods"
              data-testid="meta-desecrated-section"
              className="rounded-lg border border-[#4a2d6b]/70 bg-[#14121b] overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setDesecratedExpanded((prev) => !prev)}
                aria-expanded={desecratedExpanded}
                className="w-full flex items-center justify-between px-3.5 py-2.5 bg-[#1c1628] border-b border-[#3a2554]/70 hover:bg-[#231b32] transition-colors cursor-pointer"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  {desecratedExpanded ? (
                    <ChevronDown className="w-4 h-4 text-[#c084fc]" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#c084fc]" />
                  )}
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#2e1c47] text-[#d8b4fe] border border-[#5b3787]">
                    DESECRATED
                  </span>
                  <h2 className="font-display text-sm font-semibold text-[#ecdcf9] tracking-wide">
                    Desecrated Mods
                  </h2>
                  <span className="text-xs text-[#a594ba]">
                    {filtered.desecratedPrefixes.length + filtered.desecratedSuffixes.length} mods
                  </span>
                </div>
              </button>

              {desecratedExpanded && (
                <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[#2d213d]">
                  <div>
                    <div className="flex items-center justify-between px-3 py-1.5 bg-[#120f19] border-b border-[#2a1f38]">
                      <span className="text-[11px] font-medium text-[#c084fc]">
                        Desecrated Prefixes ({filtered.desecratedPrefixes.length})
                      </span>
                    </div>
                    {filtered.desecratedPrefixes.length === 0 ? (
                      <p className="px-4 py-4 text-xs text-[#7d708e]">None for this scope.</p>
                    ) : (
                      filtered.desecratedPrefixes.map(renderRow)
                    )}
                  </div>
                  <div>
                    <div className="flex items-center justify-between px-3 py-1.5 bg-[#120f19] border-b border-[#2a1f38]">
                      <span className="text-[11px] font-medium text-[#c084fc]">
                        Desecrated Suffixes ({filtered.desecratedSuffixes.length})
                      </span>
                    </div>
                    {filtered.desecratedSuffixes.length === 0 ? (
                      <p className="px-4 py-4 text-xs text-[#7d708e]">None for this scope.</p>
                    ) : (
                      filtered.desecratedSuffixes.map(renderRow)
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* SECTION 2B: OTHERWORLDLY MODS */}
          {(filtered.otherworldlyPrefixes.length > 0 || filtered.otherworldlySuffixes.length > 0) && (
            <section
              aria-label="Meta Otherworldly Mods"
              data-testid="meta-otherworldly-section"
              className="rounded-lg border border-[#3a4585]/75 bg-[#121420] overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setOtherworldlyExpanded((prev) => !prev)}
                aria-expanded={otherworldlyExpanded}
                className="w-full flex items-center justify-between px-3.5 py-2.5 bg-[#171b2e] border-b border-[#2e386d]/75 hover:bg-[#1d223a] transition-colors cursor-pointer"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  {otherworldlyExpanded ? (
                    <ChevronDown className="w-4 h-4 text-[#818cf8]" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#818cf8]" />
                  )}
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#1e254c] text-[#a5b4fc] border border-[#434f99]">
                    OTH
                  </span>
                  <h2 className="font-display text-sm font-semibold text-[#e6e9ff] tracking-wide">
                    Otherworldly Mods
                  </h2>
                  <span className="text-xs text-[#9ca4d1]">
                    {filtered.otherworldlyPrefixes.length + filtered.otherworldlySuffixes.length} mods
                  </span>
                </div>
              </button>

              {otherworldlyExpanded && (
                <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[#262d52]">
                  <div>
                    <div className="flex items-center justify-between px-3 py-1.5 bg-[#10121d] border-b border-[#22294a]">
                      <span className="text-[11px] font-medium text-[#a5b4fc]">
                        Otherworldly Prefixes ({filtered.otherworldlyPrefixes.length})
                      </span>
                      <span className="text-[10px] font-mono text-[#6a729e]">Mult · Mode</span>
                    </div>
                    {filtered.otherworldlyPrefixes.length === 0 ? (
                      <p className="px-4 py-4 text-xs text-[#737aa3]">None for this scope.</p>
                    ) : (
                      filtered.otherworldlyPrefixes.map(renderRow)
                    )}
                  </div>
                  <div>
                    <div className="flex items-center justify-between px-3 py-1.5 bg-[#10121d] border-b border-[#22294a]">
                      <span className="text-[11px] font-medium text-[#a5b4fc]">
                        Otherworldly Suffixes ({filtered.otherworldlySuffixes.length})
                      </span>
                      <span className="text-[10px] font-mono text-[#6a729e]">Mult · Mode</span>
                    </div>
                    {filtered.otherworldlySuffixes.length === 0 ? (
                      <p className="px-4 py-4 text-xs text-[#737aa3]">None for this scope.</p>
                    ) : (
                      filtered.otherworldlySuffixes.map(renderRow)
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* SECTION 2C: GENESIS TREE MODS */}
          {(filtered.genesisPrefixes.length > 0 || filtered.genesisSuffixes.length > 0) && (
            <section
              aria-label="Meta Genesis Tree Mods"
              data-testid="meta-genesis-section"
              className="rounded-lg border border-[#1f6250]/75 bg-[#0f1816] overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setGenesisExpanded((prev) => !prev)}
                aria-expanded={genesisExpanded}
                className="w-full flex items-center justify-between px-3.5 py-2.5 bg-[#12231e] border-b border-[#1c4f41]/80 hover:bg-[#162d27] transition-colors cursor-pointer"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  {genesisExpanded ? (
                    <ChevronDown className="w-4 h-4 text-[#34d399]" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#34d399]" />
                  )}
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#113329] text-[#6ee7b7] border border-[#24705a]">
                    GEN
                  </span>
                  <h2 className="font-display text-sm font-semibold text-[#e2f9f1] tracking-wide">
                    Genesis Tree Mods
                  </h2>
                  <span className="text-xs text-[#89bfb0]">
                    {filtered.genesisPrefixes.length + filtered.genesisSuffixes.length} mods
                  </span>
                </div>
              </button>

              {genesisExpanded && (
                <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[#1b3d33]">
                  <div>
                    <div className="flex items-center justify-between px-3 py-1.5 bg-[#0d1513] border-b border-[#18352d]">
                      <span className="text-[11px] font-medium text-[#6ee7b7]">
                        Genesis Tree Prefixes ({filtered.genesisPrefixes.length})
                      </span>
                      <span className="text-[10px] font-mono text-[#5c8a7c]">Mult · Mode</span>
                    </div>
                    {filtered.genesisPrefixes.length === 0 ? (
                      <p className="px-4 py-4 text-xs text-[#698d82]">None for this scope.</p>
                    ) : (
                      filtered.genesisPrefixes.map(renderRow)
                    )}
                  </div>
                  <div>
                    <div className="flex items-center justify-between px-3 py-1.5 bg-[#0d1513] border-b border-[#18352d]">
                      <span className="text-[11px] font-medium text-[#6ee7b7]">
                        Genesis Tree Suffixes ({filtered.genesisSuffixes.length})
                      </span>
                      <span className="text-[10px] font-mono text-[#5c8a7c]">Mult · Mode</span>
                    </div>
                    {filtered.genesisSuffixes.length === 0 ? (
                      <p className="px-4 py-4 text-xs text-[#698d82]">None for this scope.</p>
                    ) : (
                      filtered.genesisSuffixes.map(renderRow)
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* SECTION 3: ESSENCE / CUSTOM MODS */}
          {pool.totalEssenceBeforeExclusiveFilter > 0 && (
            <section
              aria-label="Meta Essence and Custom Mods"
              data-testid="meta-essence-section"
              className="rounded-lg border border-[#1d5464]/80 bg-[#10161a] overflow-hidden"
            >
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3.5 py-2 bg-[#132028] border-b border-[#1d4554]/80">
                <button
                  type="button"
                  onClick={() => setEssenceExpanded((prev) => !prev)}
                  aria-expanded={essenceExpanded}
                  className="flex flex-wrap items-center gap-2.5 text-left hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                >
                  {essenceExpanded ? (
                    <ChevronDown className="w-4 h-4 text-[#22d3ee] shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#22d3ee] shrink-0" />
                  )}
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#0f2d36] text-[#67e8f9] border border-[#1f5c6e] shrink-0">
                    ESSENCE
                  </span>
                  <h2 className="font-display text-sm font-semibold text-[#e2f5f9] tracking-wide whitespace-nowrap">
                    Essence / Custom Mods
                  </h2>
                  <span className="text-xs text-[#89adb8] whitespace-nowrap">
                    {filtered.essencePrefixes.length} Prefixes · {filtered.essenceSuffixes.length} Suffixes
                  </span>
                </button>

                <label
                  htmlFor="meta-essence-exclusive-only"
                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded text-[11px] border cursor-pointer select-none transition-colors whitespace-nowrap ${
                    essenceExclusiveOnly
                      ? 'bg-[#251d0e] border-[#78591a] text-[#fde68a]'
                      : 'bg-[#0f1d24] border-[#1f4959] text-[#9cc2ce] hover:text-[#e2f5f9]'
                  }`}
                >
                  <input
                    id="meta-essence-exclusive-only"
                    type="checkbox"
                    checked={essenceExclusiveOnly}
                    onChange={(e) => onEssenceExclusiveOnlyChange(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#c89b3c] cursor-pointer"
                  />
                  <span>
                    Exclusive only
                    {essenceExclusiveOnly && pool.hiddenEssenceCount > 0
                      ? ` (hiding ${pool.hiddenEssenceCount} base ${pool.hiddenEssenceCount === 1 ? 'duplicate' : 'duplicates'})`
                      : ''}
                  </span>
                </label>
              </div>

              {essenceExpanded && (
                <div>
                  {filtered.essencePrefixes.length === 0 && filtered.essenceSuffixes.length === 0 ? (
                    <div className="px-4 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#89adb8]">
                      <span>
                        {essenceExclusiveOnly && pool.hiddenEssenceCount > 0
                          ? `All ${pool.hiddenEssenceCount} Essence mods in scope are base duplicates.`
                          : 'No matching Essence / Custom mods.'}
                      </span>
                      {essenceExclusiveOnly && pool.hiddenEssenceCount > 0 && (
                        <button
                          type="button"
                          onClick={() => onEssenceExclusiveOnlyChange(false)}
                          className="text-[#67e8f9] hover:underline font-medium cursor-pointer whitespace-nowrap"
                        >
                          Show all {pool.hiddenEssenceCount} base duplicates
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[#1c333d]">
                      <div>
                        <div className="flex items-center justify-between px-3 py-1.5 bg-[#0e1519] border-b border-[#1a2e38]">
                          <span className="text-[11px] font-medium text-[#67e8f9]">
                            Essence / Custom Prefixes ({filtered.essencePrefixes.length})
                          </span>
                          <span className="text-[10px] font-mono text-[#5c7c87]">Mult · Mode</span>
                        </div>
                        {filtered.essencePrefixes.length === 0 ? (
                          <p className="px-4 py-4 text-xs text-[#69838d]">None for this scope.</p>
                        ) : (
                          filtered.essencePrefixes.map(renderRow)
                        )}
                      </div>
                      <div>
                        <div className="flex items-center justify-between px-3 py-1.5 bg-[#0e1519] border-b border-[#1a2e38]">
                          <span className="text-[11px] font-medium text-[#67e8f9]">
                            Essence / Custom Suffixes ({filtered.essenceSuffixes.length})
                          </span>
                          <span className="text-[10px] font-mono text-[#5c7c87]">Mult · Mode</span>
                        </div>
                        {filtered.essenceSuffixes.length === 0 ? (
                          <p className="px-4 py-4 text-xs text-[#69838d]">None for this scope.</p>
                        ) : (
                          filtered.essenceSuffixes.map(renderRow)
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* SECTION 4: VAAL IMPLICITS */}
          {filtered.corruptedImplicits.length > 0 && (
            <section
              aria-label="Meta Vaal Implicits"
              data-testid="meta-vaal-section"
              className="rounded-lg border border-[#7f1d2d]/75 bg-[#171013] overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setVaalExpanded((prev) => !prev)}
                aria-expanded={vaalExpanded}
                className="w-full flex items-center justify-between px-3.5 py-2.5 bg-[#241318] border-b border-[#5e1925]/80 hover:bg-[#2c171d] transition-colors cursor-pointer"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  {vaalExpanded ? (
                    <ChevronDown className="w-4 h-4 text-[#f87171]" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#f87171]" />
                  )}
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#3d131b] text-[#fca5a5] border border-[#882132]">
                    VAAL
                  </span>
                  <h2 className="font-display text-sm font-semibold text-[#fce7ea] tracking-wide">
                    Vaal Implicits
                  </h2>
                  <span className="text-xs text-[#c28c95]">
                    {filtered.corruptedImplicits.length}{' '}
                    {filtered.corruptedImplicits.length === 1 ? 'implicit' : 'implicits'}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-[#9c6770] hidden sm:inline">
                  Corrupted implicit pool
                </span>
              </button>

              {vaalExpanded && (
                <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[#33181e]">
                  {filtered.corruptedImplicits.length > 1 ? (
                    <>
                      <div>
                        {filtered.corruptedImplicits.slice(0, filtered.vaalHalf).map(renderRow)}
                      </div>
                      <div>
                        {filtered.corruptedImplicits.slice(filtered.vaalHalf).map(renderRow)}
                      </div>
                    </>
                  ) : (
                    <div className="xl:col-span-2">
                      {filtered.corruptedImplicits.map(renderRow)}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
};
