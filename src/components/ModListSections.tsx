import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, ClipboardPaste, Plus, SlidersHorizontal } from 'lucide-react';
import {
  EssenceSourceMode,
  ManualStatMappings,
  ModDefinition,
  SelectedModConfig,
  VmaxOverrides,
} from '../types/poe2';
import { resolveModConstraintMode } from '../utils/modConstraintMode';
import {
  ResolvedTradeStatResult,
  StatLookupIndex,
  resolveModTradeStat,
} from '../utils/statMatcher';
import { ModRow } from './ModRow';

interface ModListSectionsProps {
  mods: ModDefinition[];
  categoryLabel: string;
  maxIlvl: number;
  searchQuery?: string;
  totalPseudoAvailable?: number;
  essenceSource?: EssenceSourceMode;
  statIndex: StatLookupIndex;
  resolvedTradeStatByModId?: Map<string, ResolvedTradeStatResult>;
  selectedMap: Map<string, SelectedModConfig>;
  manualMappings: ManualStatMappings;
  vmaxOverrides: VmaxOverrides;
  holisticLocalModIds?: Set<string>;
  pseudoCoveredModIds?: Set<string>;
  isWaystone?: boolean;
  baseAffinityBadgesByModId?: Map<string, string[]>;
  redundantPseudoCoveredCount?: number;
  hasActiveResistDeficits?: boolean;
  onOpenResistTuner?: () => void;
  onUncheckPseudoCoveredMods?: () => void;
  onToggleMod: (modId: string) => void;
  onMultiplierChange: (modId: string, rawValue: string) => void;
  onToggleSign?: (modId: string) => void;
  onCycleMode: (modId: string) => void;
  onReqMinChange: (modId: string, rawValue: string) => void;
  onOpenMapper: (mod: ModDefinition) => void;
  onOpenAddCustomMod: () => void;
  onOpenBulkPasteModal: () => void;
  onSetVmaxOverride: (modId: string, vMax: number) => void;
  onClearVmaxOverride: (modId: string) => void;
  onDeleteCustomMod: (modId: string) => void;
}

export const ModListSections: React.FC<ModListSectionsProps> = ({
  mods,
  categoryLabel,
  maxIlvl,
  searchQuery = '',
  totalPseudoAvailable,
  essenceSource,
  statIndex,
  resolvedTradeStatByModId,
  selectedMap,
  manualMappings,
  vmaxOverrides,
  holisticLocalModIds,
  pseudoCoveredModIds,
  isWaystone = false,
  baseAffinityBadgesByModId,
  redundantPseudoCoveredCount = 0,
  hasActiveResistDeficits = false,
  onOpenResistTuner,
  onUncheckPseudoCoveredMods,
  onToggleMod,
  onMultiplierChange,
  onToggleSign,
  onCycleMode,
  onReqMinChange,
  onOpenMapper,
  onOpenAddCustomMod,
  onOpenBulkPasteModal,
  onSetVmaxOverride,
  onClearVmaxOverride,
  onDeleteCustomMod,
}) => {
  // Dedicated PSEUDO MODS section starts collapsed by default so BASE MODS stay immediately scannable
  const [pseudoExpanded, setPseudoExpanded] = useState(false);
  const [baseExpanded, setBaseExpanded] = useState(true);
  const [desecratedExpanded, setDesecratedExpanded] = useState(true);
  const [otherworldlyExpanded, setOtherworldlyExpanded] = useState(true);
  const [genesisExpanded, setGenesisExpanded] = useState(true);
  const [essenceExpanded, setEssenceExpanded] = useState(true);
  const [essenceExclusiveOnly, setEssenceExclusiveOnly] = useState(true);
  const [vaalExpanded, setVaalExpanded] = useState(true);
  const [specialExpanded, setSpecialExpanded] = useState(true);

  // Partition mods into pools ONCE per `mods` list change (never re-filtered on individual affix clicks)
  const pools = useMemo(() => {
    const pseudoMods: ModDefinition[] = [];
    const basePrefixes: ModDefinition[] = [];
    const baseSuffixes: ModDefinition[] = [];
    const desecratedMods: ModDefinition[] = [];
    const desecratedPrefixes: ModDefinition[] = [];
    const desecratedSuffixes: ModDefinition[] = [];
    const otherworldlyMods: ModDefinition[] = [];
    const otherworldlyPrefixes: ModDefinition[] = [];
    const otherworldlySuffixes: ModDefinition[] = [];
    const genesisMods: ModDefinition[] = [];
    const genesisPrefixes: ModDefinition[] = [];
    const genesisSuffixes: ModDefinition[] = [];
    const allEssenceMods: ModDefinition[] = [];
    const vaalImplicits: ModDefinition[] = [];
    const specialMods: ModDefinition[] = [];
    let baseDuplicateCount = 0;

    for (const m of mods) {
      if (m.isPseudo) {
        pseudoMods.push(m);
      } else if (m.pool === 'base') {
        if (m.affixType === 'prefix') basePrefixes.push(m);
        else if (m.affixType === 'suffix') baseSuffixes.push(m);
      } else if (m.pool === 'desecrated') {
        desecratedMods.push(m);
        if (m.affixType === 'prefix') desecratedPrefixes.push(m);
        else if (m.affixType === 'suffix') desecratedSuffixes.push(m);
      } else if (m.pool === 'otherworldly') {
        otherworldlyMods.push(m);
        if (m.affixType === 'prefix') otherworldlyPrefixes.push(m);
        else if (m.affixType === 'suffix') otherworldlySuffixes.push(m);
      } else if (m.pool === 'genesis') {
        genesisMods.push(m);
        if (m.affixType === 'prefix') genesisPrefixes.push(m);
        else if (m.affixType === 'suffix') genesisSuffixes.push(m);
      } else if (m.pool === 'essence') {
        allEssenceMods.push(m);
        if (!m.isCustom && m.isExclusiveEssence === false) {
          baseDuplicateCount += 1;
        }
      } else if (m.pool === 'corrupted') {
        vaalImplicits.push(m);
      } else if (m.pool === 'special') {
        specialMods.push(m);
      }
    }

    return {
      pseudoMods,
      pseudoHalf: Math.ceil(pseudoMods.length / 2),
      basePrefixes,
      baseSuffixes,
      desecratedMods,
      desecratedPrefixes,
      desecratedSuffixes,
      otherworldlyMods,
      otherworldlyPrefixes,
      otherworldlySuffixes,
      genesisMods,
      genesisPrefixes,
      genesisSuffixes,
      allEssenceMods,
      baseDuplicateCount,
      vaalImplicits,
      vaalHalf: Math.ceil(vaalImplicits.length / 2),
      specialMods,
    };
  }, [mods]);

  const {
    pseudoMods,
    pseudoHalf,
    basePrefixes,
    baseSuffixes,
    desecratedMods,
    desecratedPrefixes,
    desecratedSuffixes,
    otherworldlyMods,
    otherworldlyPrefixes,
    otherworldlySuffixes,
    genesisMods,
    genesisPrefixes,
    genesisSuffixes,
    allEssenceMods,
    baseDuplicateCount,
    vaalImplicits,
    vaalHalf,
    specialMods,
  } = pools;

  const selectedPseudoCount = useMemo(() => {
    let count = 0;
    for (const m of pseudoMods) {
      if (selectedMap.has(m.id)) count += 1;
    }
    return count;
  }, [pseudoMods, selectedMap]);

  const hasSearchQuery = searchQuery.trim().length > 0;

  const { essenceMods, hiddenBaseDuplicateCount, essencePrefixes, essenceSuffixes, essenceOther } =
    useMemo(() => {
      let hidden = 0;
      const visible: ModDefinition[] = [];
      const prefixes: ModDefinition[] = [];
      const suffixes: ModDefinition[] = [];
      const other: ModDefinition[] = [];

      for (const m of allEssenceMods) {
        if (essenceExclusiveOnly && !m.isCustom && m.isExclusiveEssence === false && !selectedMap.has(m.id)) {
          hidden += 1;
          continue;
        }
        visible.push(m);
        if (m.affixType === 'prefix') prefixes.push(m);
        else if (m.affixType === 'suffix') suffixes.push(m);
        else other.push(m);
      }

      return {
        essenceMods: visible,
        hiddenBaseDuplicateCount: hidden,
        essencePrefixes: prefixes,
        essenceSuffixes: suffixes,
        essenceOther: other,
      };
    }, [allEssenceMods, essenceExclusiveOnly, selectedMap]);

  const renderModRow = (mod: ModDefinition) => {
    const sel = selectedMap.get(mod.id);
    const resolvedConstraint = resolveModConstraintMode(sel);
    const resolved =
      resolvedTradeStatByModId?.get(mod.id) ??
      resolveModTradeStat(mod, statIndex, manualMappings);
    const resolvedStatId = resolved.statId;
    const resolvedStatText = resolved.statText;
    const duplicateCandidateCount = resolved.samePoolCandidates.length;

    return (
      <ModRow
        key={mod.id}
        mod={mod}
        maxIlvl={maxIlvl}
        isSelected={Boolean(sel)}
        multiplier={sel ? sel.multiplier : 1.0}
        rawMultiplier={sel?.rawMultiplier}
        mode={resolvedConstraint.mode}
        countGroup={resolvedConstraint.countGroup}
        reqMin={sel?.reqMin ?? ''}
        resolvedStatId={resolvedStatId}
        resolvedStatText={resolvedStatText}
        isManualMapping={resolved.isManual}
        resolutionTier={resolved.resolutionTier}
        isAmbiguousUnverified={resolved.isAmbiguousUnverified}
        duplicateCandidateCount={duplicateCandidateCount}
        vmaxOverride={vmaxOverrides[mod.id]}
        isInHolistic={Boolean(holisticLocalModIds && holisticLocalModIds.has(mod.id))}
        isInPseudo={Boolean(pseudoCoveredModIds && pseudoCoveredModIds.has(mod.id))}
        isWaystone={isWaystone}
        baseAffinityBadges={baseAffinityBadgesByModId?.get(mod.id)}
        onToggle={onToggleMod}
        onMultiplierChange={onMultiplierChange}
        onToggleSign={onToggleSign}
        onCycleMode={onCycleMode}
        onReqMinChange={onReqMinChange}
        onOpenMapper={onOpenMapper}
        onSetVmaxOverride={onSetVmaxOverride}
        onClearVmaxOverride={onClearVmaxOverride}
        onDeleteCustomMod={mod.isCustom ? onDeleteCustomMod : undefined}
      />
    );
  };

  if (mods.length === 0) {
    return (
      <div className="rounded-lg border border-[#272731] bg-[#131318] p-8 text-center">
        <p className="text-sm text-[#c9c6bc]">No mods match the current filters.</p>
        <p className="text-xs text-[#85827a] mt-1">
          Try clearing your search filter, changing the defense subtype, or updating the RePoE database for all equipment categories.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {/* SECTION 0: PSEUDO MODS (Collapsed by default, directly below Selected Mods and above Base Mods) */}
      {pseudoMods.length > 0 && (
        <section
          aria-label="Pseudo Mods"
          data-testid="pseudo-mods-section"
          className="rounded-lg border border-[#2c4a82]/75 bg-[#10141e] overflow-hidden"
        >
          <div className="w-full h-10 px-3 flex items-center justify-between gap-2 bg-[#131b2c] hover:bg-[#172238] transition-colors">
            <button
              type="button"
              data-testid="pseudo-mods-toggle"
              onClick={() => setPseudoExpanded((prev) => !prev)}
              aria-expanded={pseudoExpanded}
              className="flex items-center gap-2 min-w-0 flex-1 h-full text-left cursor-pointer focus:outline-none"
            >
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
                  ? `${pseudoMods.length} of ${totalPseudoAvailable ?? pseudoMods.length} available`
                  : `${pseudoMods.length} available`}
              </span>
              {selectedPseudoCount > 0 && (
                <span
                  data-testid="pseudo-mods-active-pill"
                  className="px-1.5 py-0.5 rounded-full text-[10.5px] font-mono font-semibold bg-[#1d3a6e] text-[#bfdbfe] border border-[#3b82f6]/60 whitespace-nowrap shrink-0"
                >
                  {selectedPseudoCount} active
                </span>
              )}
              {hasSearchQuery && !pseudoExpanded && (
                <span
                  data-testid="pseudo-mods-search-match-pill"
                  className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#182942] text-[#7dd3fc] border border-[#38bdf8]/50 whitespace-nowrap shrink-0"
                >
                  {pseudoMods.length} {pseudoMods.length === 1 ? 'match' : 'matches'} · expand
                </span>
              )}
            </button>
            <div className="flex items-center gap-2 shrink-0">
              {onOpenResistTuner &&
                pseudoMods.some(
                  (pm) =>
                    pm.pseudoKind === 'total_ele_res' ||
                    pm.pseudoKind === 'total_fire_res' ||
                    pm.pseudoKind === 'total_cold_res' ||
                    pm.pseudoKind === 'total_lightning_res' ||
                    pm.pseudoKind === 'total_chaos_res'
                ) && (
                <button
                  type="button"
                  data-testid="open-resist-tuner-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenResistTuner();
                  }}
                  title="Auto-calculate Fire, Cold, Lightning & Chaos resistance weights from your character resistances and caps"
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10.5px] font-medium bg-[#1a1814] border border-[#c89b3c]/50 text-[#f2d68a] hover:bg-[#c89b3c]/20 hover:border-[#c89b3c] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <SlidersHorizontal className="w-3 h-3 text-[#e0b455]" />
                  <span>Resist Tuner</span>
                  {hasActiveResistDeficits && (
                    <span
                      data-testid="resist-tuner-active-dot"
                      className="w-1.5 h-1.5 rounded-full bg-[#e0b455]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              )}
              {redundantPseudoCoveredCount >= 1 && onUncheckPseudoCoveredMods && (
                <button
                  type="button"
                  data-testid="pseudo-uncheck-covered-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUncheckPseudoCoveredMods();
                  }}
                  title="Uncheck redundant plain-weighted sub-mods already covered by active PSEUDO mods (preserves REQ / NOT / COUNT constraints)"
                  className="px-2 py-0.5 rounded text-[10.5px] font-mono font-semibold bg-[#102338] border border-[#24517a] text-[#7dd3fc] hover:bg-[#16314d] hover:text-[#bae6fd] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Uncheck {redundantPseudoCoveredCount} covered
                </button>
              )}
              <span className="text-[11px] font-mono text-[#6e85aa] hidden sm:inline whitespace-nowrap shrink-0">
                Normalized combined totals
              </span>
            </div>
          </div>

          {pseudoExpanded && (
            <div
              data-testid="pseudo-mods-body"
              className="border-t border-[#22365c] grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[#1f2e4d]"
            >
              {pseudoMods.length > 1 ? (
                <>
                  <div>{pseudoMods.slice(0, pseudoHalf).map(renderModRow)}</div>
                  <div>{pseudoMods.slice(pseudoHalf).map(renderModRow)}</div>
                </>
              ) : (
                <div className="xl:col-span-2">{pseudoMods.map(renderModRow)}</div>
              )}
            </div>
          )}
        </section>
      )}

      {/* SECTION 1: BASE MODS (Prefixes / Suffixes 2-column split on wide screens) */}
      <section aria-label="Base Mods" data-testid="base-mods-section" className="rounded-lg border border-[#272731] bg-[#131318] overflow-hidden">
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
              {basePrefixes.length} Prefixes · {baseSuffixes.length} Suffixes
            </span>
          </div>
          <span className="text-[11px] font-mono text-[#7a7870] hidden sm:inline">
            Standard explicit pool
          </span>
        </button>

        {baseExpanded && (
          <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[#24242f]">
            {/* Prefixes Column */}
            <div>
              <div className="flex items-center justify-between px-3 py-1.5 bg-[#111117] border-b border-[#22222c]">
                <div className="flex items-center gap-2">
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#17253d] text-[#60a5fa] border border-[#253b61]">
                    PRE
                  </span>
                  <span className="text-xs font-semibold text-[#d4d1c8]">
                    Prefixes ({basePrefixes.length})
                  </span>
                </div>
                <span className="text-[10px] font-mono text-[#6f6d66]">Mult · Weight</span>
              </div>
              {basePrefixes.length === 0 ? (
                <p className="px-4 py-5 text-xs text-[#7a7870]">No matching base prefixes.</p>
              ) : (
                <div>{basePrefixes.map(renderModRow)}</div>
              )}
            </div>

            {/* Suffixes Column */}
            <div>
              <div className="flex items-center justify-between px-3 py-1.5 bg-[#111117] border-b border-[#22222c]">
                <div className="flex items-center gap-2">
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#102a22] text-[#34d399] border border-[#1d4c3d]">
                    SUF
                  </span>
                  <span className="text-xs font-semibold text-[#d4d1c8]">
                    Suffixes ({baseSuffixes.length})
                  </span>
                </div>
                <span className="text-[10px] font-mono text-[#6f6d66]">Mult · Weight</span>
              </div>
              {baseSuffixes.length === 0 ? (
                <p className="px-4 py-5 text-xs text-[#7a7870]">No matching base suffixes.</p>
              ) : (
                <div>{baseSuffixes.map(renderModRow)}</div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* SECTION 2: DESECRATED MODS */}
      {desecratedMods.length > 0 && (
        <section
          aria-label="Desecrated Mods"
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
                {desecratedMods.length} {desecratedMods.length === 1 ? 'mod' : 'mods'} · Higher rarity &amp; crafting complexity
              </span>
            </div>
          </button>

          {desecratedExpanded && (
            <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[#2d213d]">
              <div>
                <div className="flex items-center justify-between px-3 py-1.5 bg-[#120f19] border-b border-[#2a1f38]">
                  <span className="text-[11px] font-medium text-[#c084fc]">
                    Desecrated Prefixes ({desecratedPrefixes.length})
                  </span>
                </div>
                {desecratedPrefixes.length === 0 ? (
                  <p className="px-4 py-4 text-xs text-[#7d708e]">None for this selection.</p>
                ) : (
                  desecratedPrefixes.map(renderModRow)
                )}
              </div>

              <div>
                <div className="flex items-center justify-between px-3 py-1.5 bg-[#120f19] border-b border-[#2a1f38]">
                  <span className="text-[11px] font-medium text-[#c084fc]">
                    Desecrated Suffixes ({desecratedSuffixes.length})
                  </span>
                </div>
                {desecratedSuffixes.length === 0 ? (
                  <p className="px-4 py-4 text-xs text-[#7d708e]">None for this selection.</p>
                ) : (
                  desecratedSuffixes.map(renderModRow)
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* SECTION 2B: OTHERWORLDLY MODS */}
      {otherworldlyMods.length > 0 && (
        <section
          aria-label="Otherworldly Mods"
          data-testid="otherworldly-mods-section"
          className="rounded-lg border border-[#3a4585]/75 bg-[#121420] overflow-hidden"
        >
          <button
            type="button"
            data-testid="otherworldly-mods-toggle"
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
                {otherworldlyPrefixes.length} Prefixes · {otherworldlySuffixes.length} Suffixes
              </span>
            </div>
            <span className="text-[11px] font-mono text-[#7c85b8] hidden sm:inline">
              Altered Collarbone · Breach Desecration
            </span>
          </button>

          {otherworldlyExpanded && (
            <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[#262d52]">
              <div>
                <div className="flex items-center justify-between px-3 py-1.5 bg-[#10121d] border-b border-[#22294a]">
                  <span className="text-[11px] font-medium text-[#a5b4fc]">
                    Otherworldly Prefixes ({otherworldlyPrefixes.length})
                  </span>
                  <span className="text-[10px] font-mono text-[#6a729e]">Mult · Weight</span>
                </div>
                {otherworldlyPrefixes.length === 0 ? (
                  <p className="px-4 py-4 text-xs text-[#737aa3]">None for this selection.</p>
                ) : (
                  otherworldlyPrefixes.map(renderModRow)
                )}
              </div>

              <div>
                <div className="flex items-center justify-between px-3 py-1.5 bg-[#10121d] border-b border-[#22294a]">
                  <span className="text-[11px] font-medium text-[#a5b4fc]">
                    Otherworldly Suffixes ({otherworldlySuffixes.length})
                  </span>
                  <span className="text-[10px] font-mono text-[#6a729e]">Mult · Weight</span>
                </div>
                {otherworldlySuffixes.length === 0 ? (
                  <p className="px-4 py-4 text-xs text-[#737aa3]">None for this selection.</p>
                ) : (
                  otherworldlySuffixes.map(renderModRow)
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* SECTION 2C: GENESIS TREE MODS */}
      {genesisMods.length > 0 && (
        <section
          aria-label="Genesis Tree Mods"
          data-testid="genesis-mods-section"
          className="rounded-lg border border-[#1f6250]/75 bg-[#0f1816] overflow-hidden"
        >
          <button
            type="button"
            data-testid="genesis-mods-toggle"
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
                {genesisPrefixes.length} Prefixes · {genesisSuffixes.length} Suffixes
              </span>
            </div>
            <span className="text-[11px] font-mono text-[#6a9e8f] hidden sm:inline">
              Multi-tier Genesis Tree explicit pool
            </span>
          </button>

          {genesisExpanded && (
            <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[#1b3d33]">
              <div>
                <div className="flex items-center justify-between px-3 py-1.5 bg-[#0d1513] border-b border-[#18352d]">
                  <span className="text-[11px] font-medium text-[#6ee7b7]">
                    Genesis Tree Prefixes ({genesisPrefixes.length})
                  </span>
                  <span className="text-[10px] font-mono text-[#5c8a7c]">Mult · Weight</span>
                </div>
                {genesisPrefixes.length === 0 ? (
                  <p className="px-4 py-4 text-xs text-[#698d82]">None for this selection.</p>
                ) : (
                  genesisPrefixes.map(renderModRow)
                )}
              </div>

              <div>
                <div className="flex items-center justify-between px-3 py-1.5 bg-[#0d1513] border-b border-[#18352d]">
                  <span className="text-[11px] font-medium text-[#6ee7b7]">
                    Genesis Tree Suffixes ({genesisSuffixes.length})
                  </span>
                  <span className="text-[10px] font-mono text-[#5c8a7c]">Mult · Weight</span>
                </div>
                {genesisSuffixes.length === 0 ? (
                  <p className="px-4 py-4 text-xs text-[#698d82]">None for this selection.</p>
                ) : (
                  genesisSuffixes.map(renderModRow)
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* SECTION 3: ESSENCE / CUSTOM MODS (Always visible so users can add exact Essence/Custom rolls) */}
      <section
        aria-label="Essence and Custom Mods"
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
              {essencePrefixes.length} Prefixes · {essenceSuffixes.length} Suffixes
              {essenceOther.length > 0 ? ` · ${essenceOther.length} Other` : ''}
            </span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {allEssenceMods.length > 0 && (
              <label
                htmlFor="essence-exclusive-only-toggle"
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded text-[11px] border cursor-pointer select-none transition-colors whitespace-nowrap ${
                  essenceExclusiveOnly
                    ? 'bg-[#251d0e] border-[#78591a] text-[#fde68a]'
                    : 'bg-[#0f1d24] border-[#1f4959] text-[#9cc2ce] hover:text-[#e2f5f9]'
                }`}
                title="Hide non-exclusive PoB2 Essence mods whose stat already exists in Base Mods so lower Essence caps do not skew weights"
              >
                <input
                  id="essence-exclusive-only-toggle"
                  type="checkbox"
                  checked={essenceExclusiveOnly}
                  onChange={(e) => setEssenceExclusiveOnly(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#c89b3c] cursor-pointer"
                />
                <span>
                  Exclusive only
                  {essenceExclusiveOnly && hiddenBaseDuplicateCount > 0
                    ? ` (hiding ${hiddenBaseDuplicateCount} base ${hiddenBaseDuplicateCount === 1 ? 'duplicate' : 'duplicates'})`
                    : !essenceExclusiveOnly && baseDuplicateCount > 0
                      ? ` (${baseDuplicateCount} base ${baseDuplicateCount === 1 ? 'duplicate' : 'duplicates'} shown)`
                      : ''}
                </span>
              </label>
            )}
            <button
              type="button"
              onClick={onOpenBulkPasteModal}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-semibold bg-[#11242d] border border-[#2a697d] text-[#a5f3fc] hover:bg-[#193b49] hover:border-[#22d3ee] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>Paste Table (PoE2DB / CoE)</span>
            </button>
            <button
              type="button"
              onClick={onOpenAddCustomMod}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-semibold bg-[#0f2d36] border border-[#22d3ee]/60 text-[#67e8f9] hover:bg-[#22d3ee] hover:text-[#081317] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Essence / Custom Mod</span>
            </button>
          </div>
        </div>

        {essenceExpanded && (
          <div>
            {essenceMods.length === 0 ? (
              <div className="px-4 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#89adb8]">
                {essenceExclusiveOnly && hiddenBaseDuplicateCount > 0 ? (
                  <>
                    <p>
                      All {hiddenBaseDuplicateCount} mapped Essence{' '}
                      {hiddenBaseDuplicateCount === 1 ? 'mod is a duplicate' : 'mods are duplicates'} of standard Base Mods for {categoryLabel}.
                    </p>
                    <button
                      type="button"
                      onClick={() => setEssenceExclusiveOnly(false)}
                      className="text-[#67e8f9] hover:underline font-medium cursor-pointer whitespace-nowrap"
                    >
                      Show all {hiddenBaseDuplicateCount} base duplicates
                    </button>
                  </>
                ) : (
                  <p>
                    {essenceSource === 'pob2'
                      ? `No PoB2 Essence mods mapped for ${categoryLabel}. Use "Paste Table (PoE2DB / CoE)" or "+ Add Essence / Custom Mod" above to add custom rolls.`
                      : essenceSource === 'exact'
                        ? `No official RePoE essence mods for ${categoryLabel}. Add custom mods or paste an Essence table above.`
                        : `No Essence mapping table loaded yet — click "Update Database" to auto-fetch PoB2 Essence.lua, or use "Paste Table (PoE2DB / CoE)" / "+ Add Essence / Custom Mod" for ${categoryLabel}.`}
                  </p>
                )}
              </div>
            ) : (
              <>
                {(essencePrefixes.length > 0 || essenceSuffixes.length > 0) && (
                  <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[#1c333d]">
                    <div>
                      <div className="flex items-center justify-between px-3 py-1.5 bg-[#0e1519] border-b border-[#1a2e38]">
                        <span className="text-[11px] font-medium text-[#67e8f9]">
                          Essence / Custom Prefixes ({essencePrefixes.length})
                        </span>
                        <span className="text-[10px] font-mono text-[#5c7c87]">Mult · Weight</span>
                      </div>
                      {essencePrefixes.length === 0 ? (
                        <p className="px-4 py-4 text-xs text-[#69838d]">None for this selection.</p>
                      ) : (
                        essencePrefixes.map(renderModRow)
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between px-3 py-1.5 bg-[#0e1519] border-b border-[#1a2e38]">
                        <span className="text-[11px] font-medium text-[#67e8f9]">
                          Essence / Custom Suffixes ({essenceSuffixes.length})
                        </span>
                        <span className="text-[10px] font-mono text-[#5c7c87]">Mult · Weight</span>
                      </div>
                      {essenceSuffixes.length === 0 ? (
                        <p className="px-4 py-4 text-xs text-[#69838d]">None for this selection.</p>
                      ) : (
                        essenceSuffixes.map(renderModRow)
                      )}
                    </div>
                  </div>
                )}

                {essenceOther.length > 0 && (
                  <div className="border-t border-[#1c333d]">
                    {essenceOther.map(renderModRow)}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </section>

      {/* SECTION 4: VAAL IMPLICITS (CORRUPTED IMPLICITS) */}
      {vaalImplicits.length > 0 && (
        <section
          aria-label="Vaal Implicits"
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
                {vaalImplicits.length} {vaalImplicits.length === 1 ? 'implicit' : 'implicits'} · Vaal Orb corruption outcomes
              </span>
            </div>
            <span className="text-[11px] font-mono text-[#9c6770] hidden sm:inline">
              Corrupted implicit pool
            </span>
          </button>

          {vaalExpanded && (
            <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[#33181e]">
              {vaalImplicits.length > 1 ? (
                <>
                  <div>
                    {vaalImplicits.slice(0, vaalHalf).map(renderModRow)}
                  </div>
                  <div>
                    {vaalImplicits.slice(vaalHalf).map(renderModRow)}
                  </div>
                </>
              ) : (
                <div className="xl:col-span-2">{vaalImplicits.map(renderModRow)}</div>
              )}
            </div>
          )}
        </section>
      )}

      {/* SECTION 5: SPECIAL POOLS (if any non-Essence, non-Vaal special mods exist) */}
      {specialMods.length > 0 && (
        <section
          aria-label="Special Mod Pools"
          className="rounded-lg border border-[#4a3b20]/70 bg-[#151310] overflow-hidden"
        >
          <button
            type="button"
            onClick={() => setSpecialExpanded((prev) => !prev)}
            aria-expanded={specialExpanded}
            className="w-full flex items-center justify-between px-3.5 py-2.5 bg-[#1e1a13] border-b border-[#3d311b]/80 hover:bg-[#262017] transition-colors cursor-pointer"
          >
            <div className="flex flex-wrap items-center gap-2.5">
              {specialExpanded ? (
                <ChevronDown className="w-4 h-4 text-[#fbbf24]" />
              ) : (
                <ChevronRight className="w-4 h-4 text-[#fbbf24]" />
              )}
              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#2e2110] text-[#fcd34d] border border-[#63441b]">
                SPECIAL
              </span>
              <h2 className="font-display text-sm font-semibold text-[#f5ebd6] tracking-wide">
                Special Pools
              </h2>
              <span className="text-xs text-[#b0a082]">
                {specialMods.length} {specialMods.length === 1 ? 'mod' : 'mods'} · Specialized crafting sources
              </span>
            </div>
          </button>

          {specialExpanded && <div>{specialMods.map(renderModRow)}</div>}
        </section>
      )}
    </div>
  );
};
