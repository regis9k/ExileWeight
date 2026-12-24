import {
  POE2_CATEGORIES,
  getCategoryAffixCaps,
  getCategoryById,
  isWaystoneCategory,
} from '../data/categories';
import {
  CategorySlugOverrides,
  CustomEssenceMod,
  HolisticTargetState,
  ManualStatMappings,
  ModDatabase,
  ModDefinition,
  Poe2TradePayload,
  QuickTradeFilters,
  SavedPreset,
  SelectedModConfig,
  SelectedUniqueStatConfig,
  TradeStatGroup,
  UniqueItemRecord,
  VmaxOverrides,
} from '../types/poe2';
import {
  DEFAULT_HOLISTIC_TARGET,
  HolisticCalculationResult,
  calculateHolisticTarget,
  normalizeHolisticTarget,
} from './holisticEngine';
import {
  ParsedPoe2Item,
  PresetEvaluationResult,
  evaluateItemInPreset,
  parsePoe2ItemText,
} from './itemClipboardParser';
import { resolveModConstraintMode } from './modConstraintMode';
import { mergeCategoryModsWithCustom } from './presetsStorage';
import {
  buildAllPseudoMods,
  buildPseudoModRequiredConstraint,
  expandPseudoModFilters,
  getActivePseudoCoverage,
  isModCoveredByPseudo,
  resolvePseudoModStatIds,
} from './pseudoResistances';
import {
  getInflatingRuneStatsForHolisticMode,
  getOrBuildStatLookupIndex,
  isAllowedTradeStatIdForPool,
  resolveModTradeStat,
} from './statMatcher';
import { normalizeParetoSweepState } from './paretoSweepEngine';
import { calculateCustomSummary } from './customModeEngine';
import {
  TradeOverlayContext,
  appendTradeOverlayHash,
  buildCustomTradeOverlayContext,
  buildRareTradeOverlayContext,
  buildUniqueTradeOverlayContext,
} from './tradeOverlayContext';
import {
  CountStatGroupInput,
  NotFilterEntry,
  RequiredFilterEntry,
  WeightedFilterEntry,
  buildTradePayload,
  buildTradeUrl,
  replaceTradeUrlLeague,
  resolveModifiersCountStatId,
} from './tradeUrlBuilder';
import {
  ParsedPastedUniqueItem,
  UniqueEvaluationResult,
  evaluatePastedUnique,
  parsePastedUniqueItem,
} from './uniqueClipboardParser';
import { calculateUniqueDeltaWeights } from './uniqueMath';
import {
  ResolvedUniqueStatTradeResult,
  buildCategoryBaseModLookup,
  buildUniqueNameIndex,
  deduplicateUniqueLinesByTradeId,
  getActiveUniqueBaseType,
  getActiveUniqueLines,
  normalizeUniqueNameKey,
  resolveUniqueStatTradeId,
} from './uniqueParser';
import {
  calculateFinalWeight,
  calculateSignedModWeight,
  calculateWeightedSumThreshold,
  computeModRollSummary,
  formatNumberCompact,
  parseWaystoneMinScore,
} from './weightCalculator';

export interface EquippedItemSummary {
  name: string;
  baseType: string;
  ilvl: number | null;
  isUnique: boolean;
  totalResists: {
    fire: number;
    cold: number;
    lightning: number;
    chaos: number;
  };
}

export interface PinnedItemEvaluationOptions {
  includeSocketedRunes?: boolean;
  customMods?: CustomEssenceMod[];
  manualMappings?: ManualStatMappings;
  vmaxOverrides?: VmaxOverrides;
  uniqueNameIndex?: Map<string, UniqueItemRecord>;
}

export interface PinnedItemEvaluation {
  presetId: string;
  presetType: 'rare' | 'unique';
  isValid: boolean;
  includeSocketedRunes: boolean;
  socketedRuneCount: number;
  itemSummary: EquippedItemSummary;
  hasWeighted: boolean;
  weightedScore: number;
  weightedMax: number;
  weightedPerfectionPct: number | null;
  weightedMin: number | undefined;
  weightedPasses: boolean;
  hasHolistic: boolean;
  holisticLabel: string | null;
  holisticValue: number | null;
  holisticMax: number | null;
  holisticPerfectionPct: number | null;
  holisticMin: number | null;
  holisticPasses: boolean;
  holisticStatsDetail: Array<{
    key: 'ar' | 'ev' | 'es' | 'pdps' | 'edps' | 'dps';
    shortLabel: string;
    itemValue: number;
    maxCeiling: number;
    targetMin: number;
    perfectionPct: number;
    passed: boolean;
  }>;
  combinedPct: number | null;
  overallPasses: boolean;
  parsedRare?: ParsedPoe2Item;
  rareEval?: PresetEvaluationResult;
  parsedUnique?: ParsedPastedUniqueItem;
  uniqueEval?: UniqueEvaluationResult;
}

export type CandidateModDiffStatus = 'up' | 'down' | 'new' | 'lost' | 'same' | 'none';

export interface CandidateModDiff {
  status: CandidateModDiffStatus;
  label: string;
  deltaValue: number;
  deltaPoints: number;
}

export interface CandidateVsEquippedComparison {
  equippedName: string;
  equippedBaseType: string;
  hasAnyRunes: boolean;
  weightedScoreDelta: number | null;
  weightedPctDelta: number | null;
  holisticLabel: string | null;
  holisticValueDelta: number | null;
  holisticPctDelta: number | null;
  perModDiffByModId: Map<string, CandidateModDiff>;
  perUniqueStatDiffById: Map<string, CandidateModDiff>;
}

export type EquippedOverviewSortMode =
  | 'weakest_overall'
  | 'lowest_wsum'
  | 'lowest_holistic'
  | 'folder_order';

export interface EquippedOverviewRowInput {
  preset: SavedPreset;
  evaluation: PinnedItemEvaluation | null;
  folderOrderIndex: number;
}

export interface UpgradePlus10TradeOptions {
  league?: string;
  customMods?: CustomEssenceMod[];
  manualMappings?: ManualStatMappings;
  vmaxOverrides?: VmaxOverrides;
  categorySlugOverrides?: CategorySlugOverrides;
  uniqueNameIndex?: Map<string, UniqueItemRecord>;
}

export interface UpgradePlus10TradeResult {
  url: string;
  payload: Poe2TradePayload;
  upgradedWeightedMin: number | undefined;
  upgradedHolisticMins: Partial<Record<'ar' | 'ev' | 'es' | 'pdps' | 'edps' | 'dps', number>>;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function isPresetPinnable(preset: SavedPreset): boolean {
  return (
    preset.presetType !== 'meta' &&
    preset.itemMode !== 'meta' &&
    preset.presetType !== 'custom' &&
    preset.itemMode !== 'custom'
  );
}

export function isUniqueSavedPreset(preset: SavedPreset): boolean {
  return (
    (preset.presetType === 'unique' || preset.itemMode === 'unique') &&
    Boolean(preset.uniqueConfig)
  );
}

function computeCombinedPct(
  weightedPct: number | null,
  holisticPct: number | null
): number | null {
  if (weightedPct !== null && holisticPct !== null) {
    return round1((weightedPct + holisticPct) / 2);
  }
  if (weightedPct !== null) return round1(weightedPct);
  if (holisticPct !== null) return round1(holisticPct);
  return null;
}

/**
 * Resolves all active Rare preset mods (including Pseudos + Custom mods) and Holistic target
 * directly from a SavedPreset using the exact same helpers as App.tsx.
 */
function resolveRarePresetContext(
  preset: SavedPreset,
  database: ModDatabase,
  customMods: CustomEssenceMod[],
  manualMappings: ManualStatMappings,
  vmaxOverrides: VmaxOverrides
) {
  const categories =
    database.categories && database.categories.length > 0 ? database.categories : POE2_CATEGORIES;
  const category =
    getCategoryById(preset.categoryId, categories) ??
    categories[0] ??
    POE2_CATEGORIES[0];

  const rawCategoryMods = database.modsByCategory[category.id] ?? [];
  const categoryCustom = customMods.filter((cm) => cm.categoryId === category.id);
  const mergedCategoryMods =
    categoryCustom.length > 0
      ? mergeCategoryModsWithCustom(rawCategoryMods, categoryCustom)
      : rawCategoryMods;
  const statIndex = getOrBuildStatLookupIndex(database.tradeStats);
  const categoryBases = database.basesByCategory?.[category.id] ?? [];
  const pseudoMods = buildAllPseudoMods({
    categoryId: category.id,
    categoryMods: mergedCategoryMods,
    categoryBaseItems: categoryBases,
    maxIlvl: preset.maxIlvl,
    tradeStats: database.tradeStats,
    statIndex,
  });
  const allMods = [...pseudoMods, ...mergedCategoryMods];
  const modById = new Map<string, ModDefinition>(allMods.map((m) => [m.id, m]));

  const resolvedSelectedMods = preset.selectedMods
    .map((sel) => {
      const mod = modById.get(sel.modId);
      if (!mod) return null;
      const constraint = resolveModConstraintMode(sel);
      const resolvedStat = resolveModTradeStat(mod, statIndex, manualMappings);
      const safeStatId =
        mod.isPseudo || isAllowedTradeStatIdForPool(mod.pool, resolvedStat.statId)
          ? resolvedStat.statId
          : undefined;
      return {
        mod,
        multiplier: sel.multiplier,
        mode: constraint.mode,
        countGroup: constraint.countGroup,
        required: constraint.mode === 'req' || Boolean(sel.required),
        reqMin: sel.reqMin ?? '',
        resolvedStatId: safeStatId,
        rawConfig: sel as SelectedModConfig,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const holisticTarget: HolisticTargetState = normalizeHolisticTarget(
    preset.holisticTarget ?? DEFAULT_HOLISTIC_TARGET
  );

  const holisticResult: HolisticCalculationResult | null =
    holisticTarget.mode !== 'off'
      ? calculateHolisticTarget({
          categoryId: category.id,
          categories,
          defenseSubtype: preset.defenseSubtype,
          selectedBaseType: preset.baseType ?? '',
          maxIlvl: preset.maxIlvl,
          maxReqLvl: preset.filters.maxReqLvl,
          state: holisticTarget,
          categoryBases,
          categoryMods: mergedCategoryMods,
          selectedMods: preset.selectedMods,
          modMap: modById,
          countGroupMins: preset.countGroupMins ?? {},
          openPrefix: Boolean(preset.filters.openPrefix),
          openSuffix: Boolean(preset.filters.openSuffix),
          targetMatchedMods: preset.threshold.targetMatchedMods,
        })
      : null;

  const holisticLocalModIds = holisticResult?.localModIds ?? new Set<string>();

  // Build weighted entries for calculateWeightedSumThreshold (matching App.tsx exactly)
  const { coveredDomains, activeWeightedPseudoKinds } = getActivePseudoCoverage(
    resolvedSelectedMods.map((r) => ({
      mod: r.mod,
      mode: r.mode,
      multiplier: r.multiplier,
    }))
  );

  const weightedEntriesForThreshold: Array<{
    mod: ModDefinition;
    multiplier: number;
    weight: number;
    isMapped: boolean;
  }> = [];

  const isWaystone = isWaystoneCategory(category);
  for (const r of resolvedSelectedMods) {
    if (r.mode === 'not' || r.mode === 'count') continue;
    if (isWaystone ? r.multiplier === 0 : r.multiplier <= 0) continue;
    if (holisticTarget.mode !== 'off' && holisticLocalModIds.has(r.mod.id)) continue;
    if (isModCoveredByPseudo(r.mod, coveredDomains, activeWeightedPseudoKinds)) continue;

    if (r.mod.isPseudo && r.mod.pseudoMeta) {
      const vMaxPrimary = r.mod.pseudoMeta.vMaxPrimary || r.mod.pseudoMeta.vMaxEle;
      const weight = calculateFinalWeight(vMaxPrimary, r.multiplier);
      const isMapped = Boolean(
        r.resolvedStatId ||
          (r.mod.pseudoMeta.components && r.mod.pseudoMeta.components.length > 0)
      );
      weightedEntriesForThreshold.push({
        mod: r.mod,
        multiplier: r.multiplier,
        weight,
        isMapped,
      });
    } else {
      const roll = computeModRollSummary(r.mod, preset.maxIlvl, vmaxOverrides[r.mod.id]);
      const weight = calculateSignedModWeight(roll, r.multiplier, isWaystone);
      weightedEntriesForThreshold.push({
        mod: r.mod,
        multiplier: r.multiplier,
        weight,
        isMapped: Boolean(r.resolvedStatId),
      });
    }
  }

  const mappedWeightedEntries = weightedEntriesForThreshold.filter((e) => e.isMapped);
  const pseudoResistanceMultipliers = mappedWeightedEntries
    .filter((e) => e.mod.isPseudo && !e.mod.pseudoMeta?.isModifierCount)
    .map((e) => e.multiplier);
  const affixCaps = getCategoryAffixCaps(category);

  const thresholdCalc = calculateWeightedSumThreshold(
    mappedWeightedEntries.map((e) => e.multiplier),
    preset.threshold,
    {
      pseudoResistanceMultipliers,
      maxPrefixes: affixCaps.maxPrefixes,
      maxSuffixes: affixCaps.maxSuffixes,
      maxExplicitMods: affixCaps.maxExplicitMods,
      weightedItems: mappedWeightedEntries.map((e) => ({
        multiplier: e.multiplier,
        affixType: e.mod.affixType,
        isPseudo: e.mod.isPseudo,
        isModifierCount: e.mod.pseudoMeta?.isModifierCount,
      })),
    }
  );

  return {
    categories,
    category,
    mergedCategoryMods,
    resolvedSelectedMods,
    holisticTarget,
    holisticResult,
    holisticLocalModIds,
    coveredDomains,
    activeWeightedPseudoKinds,
    thresholdCalc,
    statIndex,
  };
}

/**
 * Pure, zero-React evaluator that benchmarks a pinned (or candidate) PoE 2 item clipboard text
 * against any saved Rare or Unique preset, strictly reusing `itemClipboardParser`, `holisticEngine`,
 * `uniqueClipboardParser`, and `uniqueMath` (ZERO duplicate math).
 */
export function evaluatePinnedItemAgainstPreset(
  rawText: string,
  preset: SavedPreset,
  database: ModDatabase,
  options: PinnedItemEvaluationOptions = {}
): PinnedItemEvaluation {
  const includeSocketedRunes = options.includeSocketedRunes === true;
  const customMods = options.customMods ?? [];
  const manualMappings = options.manualMappings ?? {};
  const vmaxOverrides = options.vmaxOverrides ?? {};

  // === UNIQUE PRESET ===
  if (isUniqueSavedPreset(preset) && preset.uniqueConfig) {
    const uniqueNameIndex =
      options.uniqueNameIndex ?? buildUniqueNameIndex(database.uniques ?? []);
    const statIndex = getOrBuildStatLookupIndex(database.tradeStats);
    const parsedUnique = parsePastedUniqueItem({
      rawText,
      database,
      uniqueNameIndex,
      manualMappings,
      statLookupIndex: statIndex,
    });

    // Resolve saved UniqueItemRecord
    const savedUniqueRecord =
      database.uniques?.find((u) => u.id === preset.uniqueConfig!.uniqueId) ??
      uniqueNameIndex.get(normalizeUniqueNameKey(preset.uniqueConfig.uniqueName)) ??
      parsedUnique.unique;

    const variant = preset.uniqueConfig.variant || savedUniqueRecord?.defaultVariant || 1;
    const activeLines = savedUniqueRecord
      ? getActiveUniqueLines(savedUniqueRecord, variant)
      : { rollableImplicits: [], rollableExplicits: [], fixedLines: [] };
    const rawRollableStats = [...activeLines.rollableImplicits, ...activeLines.rollableExplicits];

    const categoryMods = savedUniqueRecord
      ? database.modsByCategory[savedUniqueRecord.categoryId] ?? []
      : [];
    const categoryBaseModLookup = buildCategoryBaseModLookup(categoryMods);
    const resolvedStatByLineId = new Map<string, ResolvedUniqueStatTradeResult>();
    for (const st of rawRollableStats) {
      resolvedStatByLineId.set(
        st.id,
        resolveUniqueStatTradeId(
          st,
          savedUniqueRecord?.categoryId ?? preset.categoryId,
          categoryBaseModLookup,
          statIndex,
          manualMappings
        )
      );
    }
    const rollableStats = [
      ...deduplicateUniqueLinesByTradeId(activeLines.rollableImplicits, resolvedStatByLineId),
      ...deduplicateUniqueLinesByTradeId(activeLines.rollableExplicits, resolvedStatByLineId),
    ];

    const selectedStatMap = new Map<string, SelectedUniqueStatConfig>(
      preset.uniqueConfig.selectedStats.map((s) => [s.statLineId, s])
    );
    const vaalMods = categoryMods.filter((m) => m.pool === 'corrupted');
    const vaalStatIdByModId = new Map<string, string | undefined>();
    for (const vm of vaalMods) {
      vaalStatIdByModId.set(vm.id, resolveModTradeStat(vm, statIndex, manualMappings).statId);
    }

    const deltaCalc = calculateUniqueDeltaWeights({
      rollableStats,
      selectedStatMap,
      resolvedStatByLineId,
      vaalMods,
      selectedVaalMods: preset.uniqueConfig.vaalMods ?? [],
      vaalCountGroupMins: preset.uniqueConfig.vaalCountGroupMins ?? {},
      vaalStatIdByModId,
      maxIlvl: preset.maxIlvl,
      vmaxOverrides,
      perfectionPct: preset.uniqueConfig.perfectionPct,
      manualMinOverride: preset.uniqueConfig.manualMinOverride ?? '',
      isMinCleared: Boolean(preset.uniqueConfig.isMinCleared),
      variableModPool: Boolean(savedUniqueRecord?.variableModPool),
      maxRolledMods: savedUniqueRecord?.maxRolledMods,
      targetMatchedMods: preset.uniqueConfig.targetMatchedMods,
    });

    const uniqueEval = evaluatePastedUnique({
      parsed: parsedUnique,
      activeItemMode: 'unique',
      activeUnique: savedUniqueRecord ?? null,
      activeSelectedStats: preset.uniqueConfig.selectedStats,
      activeDeltaCalc: deltaCalc,
    });

    // Extract resist summary cleanly via parsePoe2ItemText (which parses all resist lines including runes if toggled)
    const resistScan = parsePoe2ItemText(rawText, database, customMods, {
      includeSocketedRunes,
    });

    const hasWeighted = uniqueEval.weightedActiveCount > 0 || uniqueEval.overallPerfectionPct !== null;
    const weightedPerfectionPct = uniqueEval.overallPerfectionPct;
    const weightedMax = round1(deltaCalc.sMax);

    return {
      presetId: preset.id,
      presetType: 'unique',
      isValid: parsedUnique.isUnique && !parsedUnique.errorMessage,
      includeSocketedRunes,
      socketedRuneCount: resistScan.socketedRuneCount ?? 0,
      itemSummary: {
        name: parsedUnique.itemName || preset.uniqueConfig.uniqueName || 'Unique Item',
        baseType: parsedUnique.baseType || preset.baseType || '',
        ilvl: parsedUnique.itemLevel,
        isUnique: true,
        totalResists: {
          fire: resistScan.resistances.fireRes ?? 0,
          cold: resistScan.resistances.coldRes ?? 0,
          lightning: resistScan.resistances.lightningRes ?? 0,
          chaos: resistScan.resistances.chaosRes ?? 0,
        },
      },
      hasWeighted,
      weightedScore: uniqueEval.tradeWeightedScore,
      weightedMax,
      weightedPerfectionPct,
      weightedMin: uniqueEval.tradeMinThreshold,
      weightedPasses: uniqueEval.passesWeightedMin,
      hasHolistic: false,
      holisticLabel: null,
      holisticValue: null,
      holisticMax: null,
      holisticPerfectionPct: null,
      holisticMin: null,
      holisticPasses: true,
      holisticStatsDetail: [],
      combinedPct: weightedPerfectionPct,
      overallPasses: uniqueEval.passesSetup,
      parsedUnique,
      uniqueEval,
    };
  }

  // === RARE / CRAFT PRESET ===
  const parsedRare = parsePoe2ItemText(rawText, database, customMods, {
    includeSocketedRunes,
  });

  const ctx = resolveRarePresetContext(
    preset,
    database,
    customMods,
    manualMappings,
    vmaxOverrides
  );

  // Exclude holistic-owned local mods from weighted evaluation (matching App.tsx active preset behavior)
  const evalSelectedMods =
    ctx.holisticTarget.mode !== 'off' && ctx.holisticLocalModIds.size > 0
      ? ctx.resolvedSelectedMods.filter((r) => !ctx.holisticLocalModIds.has(r.mod.id))
      : ctx.resolvedSelectedMods;

  const rareEval = evaluateItemInPreset({
    parsed: parsedRare,
    activeCategoryId: ctx.category.id,
    activeCategoryLabel: ctx.category.label,
    resolvedSelectedMods: evalSelectedMods,
    countGroupMins: preset.countGroupMins,
    maxIlvl: preset.maxIlvl,
    vmaxOverrides,
    thresholdCalc: ctx.thresholdCalc,
    thresholdSettings: preset.threshold,
    activeHolisticResult: ctx.holisticResult,
    database,
    manualMappings,
  });

  const hasWeighted = rareEval.isWaystoneSignedScoring
    ? rareEval.rows.some((r) => r.checked && r.mode !== 'not' && r.multiplier !== 0)
    : rareEval.topNMax > 0;
  const weightedPerfectionPct =
    !rareEval.isWaystoneSignedScoring && hasWeighted ? round1(rareEval.perfectionPct) : null;

  const hb = rareEval.holisticBenchmark;
  const hasHolistic = Boolean(hb && hb.stats.length > 0);
  const primaryStat = hb?.stats[0] ?? null;
  const holisticLabel = hb
    ? hb.stats.length > 1
      ? hb.stats.map((s) => s.shortLabel).join('+')
      : primaryStat?.shortLabel ?? hb.modeLabel
    : null;
  const holisticValue = primaryStat ? round1(primaryStat.itemNormalizedValue) : null;
  const holisticMax = primaryStat ? round1(primaryStat.maxCeiling) : null;
  const holisticMin = primaryStat ? round1(primaryStat.targetFloor) : null;
  const holisticPerfectionPct = hasHolistic && hb ? round1(hb.overallCeilingPct) : null;
  const holisticPasses = hasHolistic && hb ? hb.passed : true;

  const holisticStatsDetail = hb
    ? hb.stats.map((s) => ({
        key: s.key,
        shortLabel: s.shortLabel,
        itemValue: round1(s.itemNormalizedValue),
        maxCeiling: round1(s.maxCeiling),
        targetMin: round1(s.targetFloor),
        perfectionPct: round1(s.ceilingPct),
        passed: s.passed,
      }))
    : [];

  const combinedPct = computeCombinedPct(weightedPerfectionPct, holisticPerfectionPct);

  return {
    presetId: preset.id,
    presetType: 'rare',
    isValid: parsedRare.isValid,
    includeSocketedRunes,
    socketedRuneCount: parsedRare.socketedRuneCount ?? 0,
    itemSummary: {
      name: parsedRare.itemName || 'Unknown Item',
      baseType: parsedRare.baseType || '',
      ilvl: parsedRare.itemLevel,
      isUnique: /^unique$/i.test(parsedRare.rarity ?? ''),
      totalResists: {
        fire: parsedRare.resistances.fireRes ?? 0,
        cold: parsedRare.resistances.coldRes ?? 0,
        lightning: parsedRare.resistances.lightningRes ?? 0,
        chaos: parsedRare.resistances.chaosRes ?? 0,
      },
    },
    hasWeighted,
    weightedScore: round1(rareEval.itemScore),
    weightedMax: round1(rareEval.topNMax),
    weightedPerfectionPct,
    weightedMin: rareEval.minThreshold,
    weightedPasses: rareEval.passesThreshold,
    hasHolistic,
    holisticLabel,
    holisticValue,
    holisticMax,
    holisticPerfectionPct,
    holisticMin,
    holisticPasses,
    holisticStatsDetail,
    combinedPct,
    overallPasses: rareEval.overallPassed,
    parsedRare,
    rareEval,
  };
}

/**
 * Compares a pasted Trade candidate evaluation side-by-side against a pinned Equipped evaluation
 * for the same preset, producing W.Sum delta, Holistic delta, and per-mod diff badges (`+22%`, `-11`, `NEW`, `LOST`).
 */
export function compareCandidateAgainstEquipped(
  candidate: PinnedItemEvaluation,
  equipped: PinnedItemEvaluation
): CandidateVsEquippedComparison {
  const hasAnyRunes = candidate.socketedRuneCount > 0 || equipped.socketedRuneCount > 0;

  const weightedScoreDelta =
    candidate.hasWeighted || equipped.hasWeighted
      ? round1(candidate.weightedScore - equipped.weightedScore)
      : null;

  const weightedPctDelta =
    candidate.weightedPerfectionPct !== null && equipped.weightedPerfectionPct !== null
      ? round1(candidate.weightedPerfectionPct - equipped.weightedPerfectionPct)
      : null;

  const holisticLabel = candidate.holisticLabel ?? equipped.holisticLabel;
  const holisticValueDelta =
    candidate.holisticValue !== null && equipped.holisticValue !== null
      ? round1(candidate.holisticValue - equipped.holisticValue)
      : null;
  const holisticPctDelta =
    candidate.holisticPerfectionPct !== null && equipped.holisticPerfectionPct !== null
      ? round1(candidate.holisticPerfectionPct - equipped.holisticPerfectionPct)
      : null;

  const perModDiffByModId = new Map<string, CandidateModDiff>();
  if (candidate.rareEval && equipped.rareEval) {
    const equippedRowByModId = new Map(
      equipped.rareEval.rows.map((row) => [row.mod.id, row])
    );

    for (const candRow of candidate.rareEval.rows) {
      const eqRow = equippedRowByModId.get(candRow.mod.id);
      const eqMatched = Boolean(eqRow?.matched);
      const candMatched = candRow.matched;
      const candVal = candRow.rolledValue ?? 0;
      const eqVal = eqRow?.rolledValue ?? 0;
      const deltaPoints = round1(candRow.points - (eqRow?.points ?? 0));

      if (!candMatched && !eqMatched) {
        perModDiffByModId.set(candRow.mod.id, {
          status: 'none',
          label: '—',
          deltaValue: 0,
          deltaPoints: 0,
        });
      } else if (candMatched && !eqMatched) {
        perModDiffByModId.set(candRow.mod.id, {
          status: 'new',
          label: 'NEW',
          deltaValue: round1(candVal),
          deltaPoints,
        });
      } else if (!candMatched && eqMatched) {
        perModDiffByModId.set(candRow.mod.id, {
          status: 'lost',
          label: 'LOST',
          deltaValue: round1(-eqVal),
          deltaPoints,
        });
      } else {
        const deltaVal = round1(candVal - eqVal);
        const isPct =
          candRow.mod.text.includes('%') ||
          candRow.rolledDisplay.includes('%') ||
          (eqRow?.rolledDisplay.includes('%') ?? false);
        if (Math.abs(deltaVal) < 0.05) {
          perModDiffByModId.set(candRow.mod.id, {
            status: 'same',
            label: '0',
            deltaValue: 0,
            deltaPoints,
          });
        } else {
          const sign = deltaVal > 0 ? '+' : '';
          perModDiffByModId.set(candRow.mod.id, {
            status: deltaVal > 0 ? 'up' : 'down',
            label: `${sign}${formatNumberCompact(deltaVal)}${isPct ? '%' : ''}`,
            deltaValue: deltaVal,
            deltaPoints,
          });
        }
      }
    }
  }

  const perUniqueStatDiffById = new Map<string, CandidateModDiff>();
  if (candidate.uniqueEval && equipped.uniqueEval) {
    const eqByStatId = new Map(
      equipped.uniqueEval.rows.map((r) => [r.statLine.id, r])
    );
    for (const candRow of candidate.uniqueEval.rows) {
      const eqRow = eqByStatId.get(candRow.statLine.id);
      const candMatched = candRow.match.matched && candRow.match.rolledValue !== undefined;
      const eqMatched = Boolean(eqRow?.match.matched && eqRow.match.rolledValue !== undefined);
      const deltaPoints = round1(candRow.tradePoints - (eqRow?.tradePoints ?? 0));

      if (!candMatched && !eqMatched) {
        perUniqueStatDiffById.set(candRow.statLine.id, {
          status: 'none',
          label: '—',
          deltaValue: 0,
          deltaPoints: 0,
        });
      } else if (candMatched && !eqMatched) {
        perUniqueStatDiffById.set(candRow.statLine.id, {
          status: 'new',
          label: 'NEW',
          deltaValue: round1(candRow.match.rolledValue ?? 0),
          deltaPoints,
        });
      } else if (!candMatched && eqMatched) {
        perUniqueStatDiffById.set(candRow.statLine.id, {
          status: 'lost',
          label: 'LOST',
          deltaValue: round1(-(eqRow?.match.rolledValue ?? 0)),
          deltaPoints,
        });
      } else {
        const deltaVal = round1(
          (candRow.match.rolledValue ?? 0) - (eqRow?.match.rolledValue ?? 0)
        );
        const isPct =
          candRow.statLine.normalizedTemplate.includes('%') ||
          candRow.match.rolledDisplay.includes('%');
        if (Math.abs(deltaVal) < 0.05) {
          perUniqueStatDiffById.set(candRow.statLine.id, {
            status: 'same',
            label: '0',
            deltaValue: 0,
            deltaPoints,
          });
        } else {
          // For 'down' (lower-is-better) stats, a negative delta is an upgrade ('up')
          const isBetter = candRow.direction === 'down' ? deltaVal < 0 : deltaVal > 0;
          const sign = deltaVal > 0 ? '+' : '';
          perUniqueStatDiffById.set(candRow.statLine.id, {
            status: isBetter ? 'up' : 'down',
            label: `${sign}${formatNumberCompact(deltaVal)}${isPct ? '%' : ''}`,
            deltaValue: deltaVal,
            deltaPoints,
          });
        }
      }
    }
  }

  return {
    equippedName: equipped.itemSummary.name,
    equippedBaseType: equipped.itemSummary.baseType,
    hasAnyRunes,
    weightedScoreDelta,
    weightedPctDelta,
    holisticLabel,
    holisticValueDelta,
    holisticPctDelta,
    perModDiffByModId,
    perUniqueStatDiffById,
  };
}

/**
 * Builds a non-destructive one-off PoE 2 Trade search URL requesting an upgrade at least +10%
 * stronger than the pinned item (never mutating the saved preset):
 *  - Rare Weighted Sum Min = max(presetMin, pinnedScore * 1.10)
 *  - Rare Holistic Min = max(presetHolisticMin, pinnedHolistic * 1.10) for each active Holistic stat
 *  - Unique Weighted Min = max(presetMin, target at min(100%, pinnedPerfection% + 10%))
 */
export function buildUpgradePlus10TradeUrl(
  preset: SavedPreset,
  evaluation: PinnedItemEvaluation,
  database: ModDatabase,
  options: UpgradePlus10TradeOptions = {}
): UpgradePlus10TradeResult {
  const customMods = options.customMods ?? [];
  const manualMappings = options.manualMappings ?? {};
  const vmaxOverrides = options.vmaxOverrides ?? {};
  const categorySlugOverrides = options.categorySlugOverrides ?? {};
  const league = (options.league ?? preset.filters.league ?? 'Standard').trim() || 'Standard';

  const validRuneStatIds = new Set<string>();
  for (const s of database.tradeStats) {
    if (s.id.startsWith('rune.')) validRuneStatIds.add(s.id);
  }

  // === UNIQUE UPGRADE +10% ===
  if (isUniqueSavedPreset(preset) && preset.uniqueConfig) {
    const uniqueNameIndex =
      options.uniqueNameIndex ?? buildUniqueNameIndex(database.uniques ?? []);
    const statIndex = getOrBuildStatLookupIndex(database.tradeStats);
    const savedUnique =
      database.uniques?.find((u) => u.id === preset.uniqueConfig!.uniqueId) ??
      uniqueNameIndex.get(normalizeUniqueNameKey(preset.uniqueConfig.uniqueName)) ??
      evaluation.parsedUnique?.unique ??
      null;

    const categories =
      database.categories && database.categories.length > 0 ? database.categories : POE2_CATEGORIES;
    const category =
      getCategoryById(savedUnique?.categoryId ?? preset.categoryId, categories) ??
      categories[0] ??
      POE2_CATEGORIES[0];

    const variant = preset.uniqueConfig.variant || savedUnique?.defaultVariant || 1;
    const activeLines = savedUnique
      ? getActiveUniqueLines(savedUnique, variant)
      : { rollableImplicits: [], rollableExplicits: [], fixedLines: [] };
    const rawRollableStats = [...activeLines.rollableImplicits, ...activeLines.rollableExplicits];

    const categoryMods = database.modsByCategory[category.id] ?? [];
    const categoryBaseModLookup = buildCategoryBaseModLookup(categoryMods);
    const resolvedStatByLineId = new Map<string, ResolvedUniqueStatTradeResult>();
    for (const st of rawRollableStats) {
      resolvedStatByLineId.set(
        st.id,
        resolveUniqueStatTradeId(st, category.id, categoryBaseModLookup, statIndex, manualMappings)
      );
    }
    const rollableStats = [
      ...deduplicateUniqueLinesByTradeId(activeLines.rollableImplicits, resolvedStatByLineId),
      ...deduplicateUniqueLinesByTradeId(activeLines.rollableExplicits, resolvedStatByLineId),
    ];

    const selectedStatMap = new Map<string, SelectedUniqueStatConfig>(
      preset.uniqueConfig.selectedStats.map((s) => [s.statLineId, s])
    );
    const vaalMods = categoryMods.filter((m) => m.pool === 'corrupted');
    const vaalStatIdByModId = new Map<string, string | undefined>();
    for (const vm of vaalMods) {
      vaalStatIdByModId.set(vm.id, resolveModTradeStat(vm, statIndex, manualMappings).statId);
    }

    const deltaCalc = calculateUniqueDeltaWeights({
      rollableStats,
      selectedStatMap,
      resolvedStatByLineId,
      vaalMods,
      selectedVaalMods: preset.uniqueConfig.vaalMods ?? [],
      vaalCountGroupMins: preset.uniqueConfig.vaalCountGroupMins ?? {},
      vaalStatIdByModId,
      maxIlvl: preset.maxIlvl,
      vmaxOverrides,
      perfectionPct: preset.uniqueConfig.perfectionPct,
      manualMinOverride: preset.uniqueConfig.manualMinOverride ?? '',
      isMinCleared: Boolean(preset.uniqueConfig.isMinCleared),
      variableModPool: Boolean(savedUnique?.variableModPool),
      maxRolledMods: savedUnique?.maxRolledMods,
      targetMatchedMods: preset.uniqueConfig.targetMatchedMods,
    });

    let upgradedWeightedMin: number | undefined = deltaCalc.tradeMin;
    if (deltaCalc.weightedFilters.length > 0 && evaluation.weightedPerfectionPct !== null) {
      const targetPct = Math.min(100, round1(evaluation.weightedPerfectionPct + 10));
      const bumpedMin = round1(
        deltaCalc.sMin + (targetPct / 100) * (deltaCalc.sMax - deltaCalc.sMin)
      );
      upgradedWeightedMin =
        deltaCalc.tradeMin !== undefined ? Math.max(deltaCalc.tradeMin, bumpedMin) : bumpedMin;
    }

    const payload = buildTradePayload({
      category,
      uniqueName: savedUnique?.name ?? preset.uniqueConfig.uniqueName,
      baseType: savedUnique ? getActiveUniqueBaseType(savedUnique, variant) : preset.baseType,
      allowSignedWeights: true,
      allowModifiersFilterOnUnique: Boolean(savedUnique?.variableModPool),
      modifiersStatId: resolveModifiersCountStatId(statIndex),
      weightedFilters: deltaCalc.weightedFilters,
      requiredFilters: deltaCalc.requiredFilters,
      notFilters: deltaCalc.notFilters,
      countGroups: deltaCalc.countGroups,
      minWeightSum: upgradedWeightedMin,
      filters: {
        ...preset.filters,
        league,
        rarity: 'unique',
        openPrefix: false,
        openSuffix: false,
      },
      tradeCategories: database.tradeCategories,
      categorySlugOverrides,
      validRuneStatIds,
    });

    const overlayCtx = buildUniqueTradeOverlayContext({
      label: savedUnique?.name ?? preset.uniqueConfig.uniqueName ?? preset.name,
      uMin: deltaCalc.sMin,
      uMax: deltaCalc.sMax,
      weightedStatCount: deltaCalc.weightedStatCount,
      variableModPool: deltaCalc.isVariableModPool,
    });

    return {
      url: appendTradeOverlayHash(buildTradeUrl(league, payload), overlayCtx),
      payload,
      upgradedWeightedMin,
      upgradedHolisticMins: {},
    };
  }

  // === RARE UPGRADE +10% ===
  const ctx = resolveRarePresetContext(
    preset,
    database,
    customMods,
    manualMappings,
    vmaxOverrides
  );

  const weightedFilters: WeightedFilterEntry[] = [];
  const requiredFilters: RequiredFilterEntry[] = [];
  const notFilters: NotFilterEntry[] = [];
  const extraStatGroups: TradeStatGroup[] = [];
  const countBuckets = new Map<number, Array<{ statId: string; min?: number }>>();

  for (const r of ctx.resolvedSelectedMods) {
    if (ctx.holisticTarget.mode !== 'off' && ctx.holisticLocalModIds.has(r.mod.id)) {
      continue;
    }

    if (r.mode === 'not') {
      if (r.mod.isPseudo) {
        const ids = resolvePseudoModStatIds({
          mod: r.mod,
          tradeStats: database.tradeStats,
          statIndex: ctx.statIndex,
          manualMappings,
        });
        for (const id of ids) {
          notFilters.push({ statId: id });
        }
      } else if (r.resolvedStatId) {
        notFilters.push({ statId: r.resolvedStatId });
      }
      continue;
    }

    const trimmedReqMin = r.reqMin.trim();
    const parsedReqMin = trimmedReqMin !== '' ? Number(trimmedReqMin) : undefined;
    const validReqMin =
      parsedReqMin !== undefined && Number.isFinite(parsedReqMin) && parsedReqMin >= 0
        ? parsedReqMin
        : undefined;

    if (r.mode === 'count') {
      const grp = r.countGroup ?? 1;
      if (r.mod.isPseudo) {
        const ids = resolvePseudoModStatIds({
          mod: r.mod,
          tradeStats: database.tradeStats,
          statIndex: ctx.statIndex,
          manualMappings,
        });
        const list = countBuckets.get(grp) ?? [];
        for (const id of ids) {
          list.push({
            statId: id,
            ...(validReqMin !== undefined ? { min: validReqMin } : {}),
          });
        }
        countBuckets.set(grp, list);
      } else if (r.resolvedStatId) {
        const list = countBuckets.get(grp) ?? [];
        list.push({
          statId: r.resolvedStatId,
          ...(validReqMin !== undefined ? { min: validReqMin } : {}),
        });
        countBuckets.set(grp, list);
      }
      continue;
    }

    // Weighted / Required
    const covered = isModCoveredByPseudo(
      r.mod,
      ctx.coveredDomains,
      ctx.activeWeightedPseudoKinds
    );

    if (r.mod.isPseudo) {
      if (!covered && r.multiplier > 0) {
        const expandedWeighted = expandPseudoModFilters({
          mod: r.mod,
          multiplier: r.multiplier,
          tradeStats: database.tradeStats,
          statIndex: ctx.statIndex,
          manualMappings,
        });
        weightedFilters.push(...expandedWeighted);
      }
      if (r.required) {
        const reqConstraint = buildPseudoModRequiredConstraint({
          mod: r.mod,
          reqMin: validReqMin,
          tradeStats: database.tradeStats,
          statIndex: ctx.statIndex,
          manualMappings,
        });
        if (reqConstraint) {
          if (reqConstraint.kind === 'and') {
            requiredFilters.push(reqConstraint.filter);
          } else {
            extraStatGroups.push(reqConstraint.group);
          }
        }
      }
      continue;
    }

    if (!r.resolvedStatId) continue;

    const isWaystonePreset = isWaystoneCategory(ctx.category);
    if (!covered && (isWaystonePreset ? r.multiplier !== 0 : r.multiplier > 0)) {
      const roll = computeModRollSummary(r.mod, preset.maxIlvl, vmaxOverrides[r.mod.id]);
      const weight = calculateSignedModWeight(roll, r.multiplier, isWaystonePreset);
      if (isWaystonePreset ? weight !== 0 : weight > 0) {
        weightedFilters.push({ statId: r.resolvedStatId, weight });
      }
    }

    if (r.required) {
      requiredFilters.push({
        statId: r.resolvedStatId,
        ...(validReqMin !== undefined ? { min: validReqMin } : {}),
      });
    }
  }

  // Add inflating rune exclusions when Holistic Target has excludeInflatingRunes active
  if (ctx.holisticTarget.mode !== 'off' && ctx.holisticTarget.excludeInflatingRunes) {
    const activeDefenseStats: Array<'ar' | 'ev' | 'es'> = [];
    if (ctx.holisticResult?.kind === 'defence') {
      for (const s of ctx.holisticResult.stats) {
        if (s.key === 'ar' || s.key === 'ev' || s.key === 'es') {
          activeDefenseStats.push(s.key);
        }
      }
    }
    const runeStats = getInflatingRuneStatsForHolisticMode(
      ctx.statIndex,
      ctx.holisticTarget.mode,
      activeDefenseStats
    );
    for (const r of runeStats) {
      notFilters.push({ statId: r.id });
    }
  }

  const countGroups: CountStatGroupInput[] = Array.from(countBuckets.entries()).map(
    ([group, filters]) => ({
      group,
      min: Math.max(1, Math.min(filters.length, preset.countGroupMins?.[group] ?? 1)),
      filters,
    })
  );

  const isWaystonePreset = isWaystoneCategory(ctx.category);
  // Compute upgraded Weighted Sum Min = max(presetMin, pinnedScore * 1.10)
  const presetWeightedMin = isWaystonePreset
    ? parseWaystoneMinScore(preset.threshold.waystoneMinScore)
    : ctx.thresholdCalc.effectiveMin;
  let upgradedWeightedMin: number | undefined = presetWeightedMin;
  if (
    !isWaystonePreset &&
    weightedFilters.length > 0 &&
    evaluation.hasWeighted &&
    evaluation.weightedScore > 0
  ) {
    const bumpedScore = round1(evaluation.weightedScore * 1.1);
    upgradedWeightedMin =
      presetWeightedMin !== undefined
        ? Math.max(presetWeightedMin, bumpedScore)
        : bumpedScore;
  }

  // Clone filters non-destructively and apply Holistic upgraded mins: max(presetHolisticMin, pinnedHolistic * 1.10)
  const upgradedFilters: QuickTradeFilters = {
    ...preset.filters,
    league,
  };
  const upgradedHolisticMins: Partial<
    Record<'ar' | 'ev' | 'es' | 'pdps' | 'edps' | 'dps', number>
  > = {};

  if (ctx.holisticResult && evaluation.hasHolistic) {
    const fieldMap: Record<
      'ar' | 'ev' | 'es' | 'pdps' | 'edps' | 'dps',
      'minArmour' | 'minEvasion' | 'minEnergyShield' | 'minPdps' | 'minEdps' | 'minDps'
    > = {
      ar: 'minArmour',
      ev: 'minEvasion',
      es: 'minEnergyShield',
      pdps: 'minPdps',
      edps: 'minEdps',
      dps: 'minDps',
    };

    for (const stat of evaluation.holisticStatsDetail) {
      const presetFloor = stat.targetMin;
      const bumpedHolistic = Math.round(stat.itemValue * 1.1);
      const finalMin = Math.max(Math.round(presetFloor), bumpedHolistic);
      if (finalMin > 0) {
        upgradedFilters[fieldMap[stat.key]] = String(finalMin);
        upgradedHolisticMins[stat.key] = finalMin;
      }
    }
  }

  const payload = buildTradePayload({
    category: ctx.category,
    baseType: preset.baseType,
    allowSignedWeights: isWaystonePreset,
    weightedFilters,
    requiredFilters,
    notFilters,
    countGroups,
    extraStatGroups,
    minWeightSum: upgradedWeightedMin,
    filters: upgradedFilters,
    emptyPrefixStatId: database.emptyPrefixStatId,
    emptySuffixStatId: database.emptySuffixStatId,
    tradeStatIndex: getOrBuildStatLookupIndex(database.tradeStats),
    tradeCategories: database.tradeCategories,
    categorySlugOverrides,
    validRuneStatIds,
  });

  const overlayCtx = buildRareTradeOverlayContext({
    label: preset.name || ctx.category.label,
    weightedMax: ctx.thresholdCalc.maxScoreN,
    holisticResult: ctx.holisticResult,
    paretoSweep: normalizeParetoSweepState(preset.paretoSweep),
    omitWeighted: isWaystonePreset,
  });

  return {
    url: appendTradeOverlayHash(buildTradeUrl(league, payload), overlayCtx),
    payload,
    upgradedWeightedMin,
    upgradedHolisticMins,
  };
}

/**
 * Computes the exact `#ew=...` TradeOverlayContext from a saved preset's own weights,
 * Holistic settings, and Pareto balance (never leaking unrelated active-editor ceilings).
 */
export function buildSavedPresetTradeOverlayContext(
  preset: SavedPreset,
  database: ModDatabase,
  options: Omit<UpgradePlus10TradeOptions, 'league' | 'categorySlugOverrides'> = {}
): TradeOverlayContext | null {
  if ((preset.presetType === 'custom' || preset.itemMode === 'custom') && preset.customConfig) {
    const summary = calculateCustomSummary(preset.customConfig);
    return buildCustomTradeOverlayContext({
      label: preset.name || preset.customConfig.itemNameOrBase || 'Custom Search',
      useSpanBounds: summary.useSpanBounds,
      sMin: summary.sMin,
      sMax: summary.sMax,
      weightedStatCount: summary.weightedActiveCount,
    });
  }
  if (!isPresetPinnable(preset)) return null;
  const customMods = options.customMods ?? [];
  const manualMappings = options.manualMappings ?? {};
  const vmaxOverrides = options.vmaxOverrides ?? {};

  if (isUniqueSavedPreset(preset) && preset.uniqueConfig) {
    const uniqueNameIndex =
      options.uniqueNameIndex ?? buildUniqueNameIndex(database.uniques ?? []);
    const statIndex = getOrBuildStatLookupIndex(database.tradeStats);
    const savedUnique =
      database.uniques?.find((u) => u.id === preset.uniqueConfig!.uniqueId) ??
      uniqueNameIndex.get(normalizeUniqueNameKey(preset.uniqueConfig.uniqueName)) ??
      null;

    const categories =
      database.categories && database.categories.length > 0 ? database.categories : POE2_CATEGORIES;
    const category =
      getCategoryById(savedUnique?.categoryId ?? preset.categoryId, categories) ??
      categories[0] ??
      POE2_CATEGORIES[0];

    const variant = preset.uniqueConfig.variant || savedUnique?.defaultVariant || 1;
    const activeLines = savedUnique
      ? getActiveUniqueLines(savedUnique, variant)
      : { rollableImplicits: [], rollableExplicits: [], fixedLines: [] };
    const rawRollableStats = [...activeLines.rollableImplicits, ...activeLines.rollableExplicits];

    const categoryMods = database.modsByCategory[category.id] ?? [];
    const categoryBaseModLookup = buildCategoryBaseModLookup(categoryMods);
    const resolvedStatByLineId = new Map<string, ResolvedUniqueStatTradeResult>();
    for (const st of rawRollableStats) {
      resolvedStatByLineId.set(
        st.id,
        resolveUniqueStatTradeId(st, category.id, categoryBaseModLookup, statIndex, manualMappings)
      );
    }
    const rollableStats = [
      ...deduplicateUniqueLinesByTradeId(activeLines.rollableImplicits, resolvedStatByLineId),
      ...deduplicateUniqueLinesByTradeId(activeLines.rollableExplicits, resolvedStatByLineId),
    ];

    const selectedStatMap = new Map<string, SelectedUniqueStatConfig>(
      preset.uniqueConfig.selectedStats.map((s) => [s.statLineId, s])
    );
    const vaalMods = categoryMods.filter((m) => m.pool === 'corrupted');
    const vaalStatIdByModId = new Map<string, string | undefined>();
    for (const vm of vaalMods) {
      vaalStatIdByModId.set(vm.id, resolveModTradeStat(vm, statIndex, manualMappings).statId);
    }

    const deltaCalc = calculateUniqueDeltaWeights({
      rollableStats,
      selectedStatMap,
      resolvedStatByLineId,
      vaalMods,
      selectedVaalMods: preset.uniqueConfig.vaalMods ?? [],
      vaalCountGroupMins: preset.uniqueConfig.vaalCountGroupMins ?? {},
      vaalStatIdByModId,
      maxIlvl: preset.maxIlvl,
      vmaxOverrides,
      perfectionPct: preset.uniqueConfig.perfectionPct,
      manualMinOverride: preset.uniqueConfig.manualMinOverride ?? '',
      isMinCleared: Boolean(preset.uniqueConfig.isMinCleared),
      variableModPool: Boolean(savedUnique?.variableModPool),
      maxRolledMods: savedUnique?.maxRolledMods,
      targetMatchedMods: preset.uniqueConfig.targetMatchedMods,
    });

    return buildUniqueTradeOverlayContext({
      label: savedUnique?.name ?? preset.uniqueConfig.uniqueName ?? preset.name,
      uMin: deltaCalc.sMin,
      uMax: deltaCalc.sMax,
      weightedStatCount: deltaCalc.weightedStatCount,
      variableModPool: deltaCalc.isVariableModPool,
    });
  }

  const ctx = resolveRarePresetContext(
    preset,
    database,
    customMods,
    manualMappings,
    vmaxOverrides
  );

  return buildRareTradeOverlayContext({
    label: preset.name || ctx.category.label,
    weightedMax: ctx.thresholdCalc.maxScoreN,
    holisticResult: ctx.holisticResult,
    paretoSweep: normalizeParetoSweepState(preset.paretoSweep),
    omitWeighted: isWaystoneCategory(ctx.category),
  });
}

/**
 * Resolves a saved preset's live PoE 2 Trade URL with the active league substituted and
 * its own fresh `#ew=...` overlay fragment attached.
 */
export function resolveSavedPresetTradeUrl(
  preset: SavedPreset,
  activeLeague: string,
  database: ModDatabase,
  options: Omit<UpgradePlus10TradeOptions, 'league' | 'categorySlugOverrides'> = {}
): string {
  if (!preset.tradeUrl || !preset.tradeUrl.trim()) {
    return '';
  }
  const baseUrl = replaceTradeUrlLeague(preset.tradeUrl, activeLeague);
  const overlayCtx = buildSavedPresetTradeOverlayContext(preset, database, options);
  return appendTradeOverlayHash(baseUrl, overlayCtx);
}

/**
 * Pure deterministic sorter for Equipped Overview rows.
 * - `weakest_overall` (default): pinned presets ascending by `combinedPct` (lowest first), then unpinned at bottom in folder order.
 * - `lowest_wsum`: pinned presets with W.Sum ascending by `weightedPerfectionPct`, then pinned without W.Sum, then unpinned.
 * - `lowest_holistic`: pinned presets with Holistic ascending by `holisticPerfectionPct`, then pinned without Holistic, then unpinned.
 * - `folder_order`: preserves exact sidebar folder/order sequence.
 */
export function sortEquippedOverviewRows<T extends EquippedOverviewRowInput>(
  rows: readonly T[],
  sortMode: EquippedOverviewSortMode
): T[] {
  const copy = [...rows];
  if (sortMode === 'folder_order') {
    copy.sort((a, b) => a.folderOrderIndex - b.folderOrderIndex);
    return copy;
  }

  const getRankValue = (row: T): { tier: number; metric: number } => {
    if (!row.evaluation) {
      return { tier: 2, metric: Infinity };
    }
    if (sortMode === 'lowest_wsum') {
      if (row.evaluation.weightedPerfectionPct !== null) {
        return { tier: 0, metric: row.evaluation.weightedPerfectionPct };
      }
      return { tier: 1, metric: row.evaluation.combinedPct ?? Infinity };
    }
    if (sortMode === 'lowest_holistic') {
      if (row.evaluation.holisticPerfectionPct !== null) {
        return { tier: 0, metric: row.evaluation.holisticPerfectionPct };
      }
      return { tier: 1, metric: row.evaluation.combinedPct ?? Infinity };
    }
    // weakest_overall
    if (row.evaluation.combinedPct !== null) {
      return { tier: 0, metric: row.evaluation.combinedPct };
    }
    return { tier: 1, metric: Infinity };
  };

  copy.sort((a, b) => {
    const ra = getRankValue(a);
    const rb = getRankValue(b);
    if (ra.tier !== rb.tier) return ra.tier - rb.tier;
    if (ra.metric !== rb.metric) return ra.metric - rb.metric;
    return a.folderOrderIndex - b.folderOrderIndex;
  });

  return copy;
}
