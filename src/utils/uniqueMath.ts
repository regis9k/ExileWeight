import {
  CountGroupMins,
  ModDefinition,
  SelectedModConfig,
  SelectedUniqueStatConfig,
  UniqueStatLine,
  VmaxOverrides,
} from '../types/poe2';
import {
  ActiveCountGroupInfo,
  getActiveCountGroups,
  resolveModConstraintMode,
} from './modConstraintMode';
import {
  CountStatGroupInput,
  NotFilterEntry,
  RequiredFilterEntry,
  WeightedFilterEntry,
} from './tradeUrlBuilder';
import { parseLocaleDecimal } from './numberInput';
import { ResolvedUniqueStatTradeResult } from './uniqueParser';
import { calculateFinalWeight, computeModRollSummary } from './weightCalculator';

export interface ComputedUniqueStatWeight {
  statLineId: string;
  delta: number;
  absWeight: number;
  signedWeight: number; // Exact signed weight (+absWeight for 'up', -absWeight for 'down')
  roundedWeight: number; // 3-decimal weight sent to Trade API
  worst: number;
  best: number;
}

export interface UniqueDeltaCalculationInput {
  rollableStats: UniqueStatLine[];
  selectedStatMap: Map<string, SelectedUniqueStatConfig>;
  resolvedStatByLineId: Map<string, ResolvedUniqueStatTradeResult>;
  vaalMods?: ModDefinition[];
  selectedVaalMods?: SelectedModConfig[];
  vaalCountGroupMins?: CountGroupMins;
  vaalStatIdByModId?: Map<string, string | undefined>;
  maxIlvl?: number;
  vmaxOverrides?: VmaxOverrides;
  perfectionPct: number; // 0..100
  manualMinOverride?: string;
  isMinCleared?: boolean;
  /** True for Variable-Mod-Pool Uniques (e.g. Heart of the Well) that roll up to `maxRolledMods` from a large pool */
  variableModPool?: boolean;
  /** Maximum explicit mods that can roll on a Variable-Mod-Pool Unique (default 4) */
  maxRolledMods?: number;
  /** Target matched mods N (1..maxRolledMods) for Top-N ceiling calculation */
  targetMatchedMods?: number;
}

export interface UniqueDeltaCalculationResult {
  perStatWeightById: Map<string, ComputedUniqueStatWeight>;
  sMin: number;
  sMax: number;
  isVariableModPool: boolean;
  effectiveN: number;
  topNMax: number;
  calculatedMin: number; // Calculated Trade Min at current perfectionPct (may be negative or positive)
  tradeMin: number | undefined; // Final value.min to emit in Trade API weight group (undefined when omitted)
  isManualOverride: boolean;
  weightedFilters: WeightedFilterEntry[];
  requiredFilters: RequiredFilterEntry[];
  notFilters: NotFilterEntry[];
  countGroups: CountStatGroupInput[];
  activeVaalCountGroups: ActiveCountGroupInfo[];
  weightedStatCount: number;
  requiredStatCount: number;
  notStatCount: number;
  countStatCount: number;
  mappedActiveCount: number;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Exact Delta Normalization Engine for PoE 2 Unique Items (`v1.020`) + Variable-Mod-Pool Top-N Engine (`v1.047`):
 *
 * Standard Unique (`variableModPool !== true`):
 *   - For each checked, mapped rollable stat `i` with `Mult_i > 0` and `max_i > min_i`:
 *     `delta_i = max_i - min_i`, `absWeight_i = (100 / delta_i) * Mult_i`,
 *     `worst_i / best_i` span `[S_min, S_max]`, `tradeMin = S_min + (P/100)*(S_max - S_min)`.
 *
 * Variable-Mod-Pool Unique (`variableModPool === true`, e.g. Heart of the Well, `maxRolledMods = 4`):
 *   - Uses Standard Rare-style weighting `w_i = (100 * Mult_i) / max_i` (supporting single-value pool mods
 *     where `min === max === 1`, e.g. `+1% to all Maximum Elemental Resistances`, `Gain 1 Rage on Melee Hit`).
 *   - Supports `NOT` exclusions (`sel.excluded === true`) emitted into Trade `not` group and excluded from Top-N.
 *   - `Top-N Theoretical Max` strictly sums ONLY the top `min(targetMatchedMods, maxRolledMods, count)` positive
 *     pool weights (`100 * Mult_i`), plus any weighted Vaal Implicits (`sMin = 0`, `sMax = topNMax`).
 */
export function calculateUniqueDeltaWeights(
  input: UniqueDeltaCalculationInput
): UniqueDeltaCalculationResult {
  const {
    rollableStats,
    selectedStatMap,
    resolvedStatByLineId,
    vaalMods = [],
    selectedVaalMods = [],
    vaalCountGroupMins = {},
    vaalStatIdByModId = new Map<string, string | undefined>(),
    maxIlvl = 82,
    vmaxOverrides = {},
    perfectionPct,
    manualMinOverride = '',
    isMinCleared = false,
    variableModPool = false,
    maxRolledMods = 4,
    targetMatchedMods,
  } = input;

  const isVariableModPool = Boolean(variableModPool);
  const perStatWeightById = new Map<string, ComputedUniqueStatWeight>();
  const weightedFilters: WeightedFilterEntry[] = [];
  const requiredFilters: RequiredFilterEntry[] = [];
  const notFilters: NotFilterEntry[] = [];

  let sMin = 0;
  let sMax = 0;
  const poolTopNContributions: number[] = [];
  let vaalMaxSum = 0;
  let weightedStatCount = 0;
  let requiredStatCount = 0;
  let notStatCount = 0;
  let countStatCount = 0;
  const activeMappedKeys = new Set<string>();
  const seenUniqueWeightStatIds = new Set<string>();
  const seenUniqueReqStatIds = new Set<string>();
  const seenUniqueNotStatIds = new Set<string>();

  // 1. Unique rollable implicit & explicit stats
  for (const stat of rollableStats) {
    if (stat.min === undefined || stat.max === undefined) continue;
    if (!isVariableModPool && stat.isFixed) continue;

    const delta = stat.max - stat.min;
    if (!isVariableModPool && !(delta > 0)) continue;

    const sel = selectedStatMap.get(stat.id);
    const direction = sel?.direction ?? stat.defaultDirection;
    const mult = sel ? (Number.isFinite(sel.multiplier) && sel.multiplier >= 0 ? sel.multiplier : 0) : 1;

    let absWeight: number;
    let signedWeight: number;
    let roundedWeight: number;
    let worst: number;
    let best: number;

    if (isVariableModPool) {
      const refRoll = stat.max > 0 ? stat.max : stat.min < 0 ? stat.min : 1;
      const denom = Math.abs(refRoll) > 0 ? Math.abs(refRoll) : 1;
      absWeight = (100 / denom) * mult;
      signedWeight = direction === 'up' ? absWeight : -absWeight;
      roundedWeight = round3(signedWeight);
      worst = 0;
      best = 100 * mult;
    } else {
      absWeight = (100 / delta) * mult;
      signedWeight = direction === 'up' ? absWeight : -absWeight;
      roundedWeight = round3(signedWeight);
      worst = direction === 'up' ? signedWeight * stat.min : signedWeight * stat.max;
      best = direction === 'up' ? signedWeight * stat.max : signedWeight * stat.min;
    }

    // Store weight computation for display even when unchecked (at Mult=1 preview) or checked
    perStatWeightById.set(stat.id, {
      statLineId: stat.id,
      delta: isVariableModPool ? Math.abs(stat.max || 1) : delta,
      absWeight,
      signedWeight,
      roundedWeight,
      worst,
      best,
    });

    if (!sel) continue;

    const resolved = resolvedStatByLineId.get(stat.id);
    const statId = resolved?.statId;
    if (!statId) continue;

    // Variable-Mod-Pool NOT exclusion
    if (isVariableModPool && sel.excluded) {
      if (!seenUniqueNotStatIds.has(statId)) {
        seenUniqueNotStatIds.add(statId);
        notFilters.push({ statId });
        notStatCount += 1;
        activeMappedKeys.add(`u:${stat.id}`);
      }
      continue;
    }

    if (mult > 0 && roundedWeight !== 0 && !seenUniqueWeightStatIds.has(statId)) {
      seenUniqueWeightStatIds.add(statId);
      weightedFilters.push({ statId, weight: roundedWeight });
      if (isVariableModPool) {
        if (roundedWeight > 0) {
          poolTopNContributions.push(100 * mult);
        }
      } else {
        sMin += worst;
        sMax += best;
      }
      weightedStatCount += 1;
      activeMappedKeys.add(`u:${stat.id}`);
    }

    if (sel.required && !seenUniqueReqStatIds.has(statId)) {
      seenUniqueReqStatIds.add(statId);
      const trimmedReq = (sel.reqValue ?? '').trim();
      const parsedReq = trimmedReq !== '' ? parseLocaleDecimal(trimmedReq) : null;
      if (direction === 'down') {
        requiredFilters.push({
          statId,
          ...(parsedReq !== null && Number.isFinite(parsedReq) ? { max: parsedReq } : {}),
        });
      } else {
        requiredFilters.push({
          statId,
          ...(parsedReq !== null && Number.isFinite(parsedReq) ? { min: parsedReq } : {}),
        });
      }
      requiredStatCount += 1;
      activeMappedKeys.add(`u:${stat.id}`);
    }
  }

  // 2. Checked Vaal Implicits (Weighted, REQ, NOT, COUNT)
  const vaalModById = new Map<string, ModDefinition>(vaalMods.map((m) => [m.id, m]));
  const countGroupBucketMap = new Map<number, Array<{ statId: string; min?: number }>>();
  const activeVaalCountGroups = getActiveCountGroups(selectedVaalMods, vaalCountGroupMins);

  for (const sel of selectedVaalMods) {
    const mod = vaalModById.get(sel.modId);
    if (!mod) continue;
    const statId = vaalStatIdByModId.get(mod.id);
    if (!statId) continue;

    const constraint = resolveModConstraintMode(sel);
    const mult = Number.isFinite(sel.multiplier) && sel.multiplier >= 0 ? sel.multiplier : 0;

    if (constraint.mode === 'not') {
      notFilters.push({ statId });
      notStatCount += 1;
      activeMappedKeys.add(`v:${mod.id}`);
      continue;
    }

    if (mult > 0) {
      const override = vmaxOverrides[mod.id];
      const effectiveVMax =
        typeof override === 'number' && Number.isFinite(override) && override > 0
          ? override
          : computeModRollSummary(mod, maxIlvl).vMax;
      const weight = calculateFinalWeight(effectiveVMax, mult);
      if (weight > 0) {
        weightedFilters.push({ statId, weight });
        // Vaal Implicit contributes +100 * Mult to S_max and 0 to S_min
        if (isVariableModPool) {
          vaalMaxSum += 100 * mult;
        } else {
          sMax += 100 * mult;
        }
        weightedStatCount += 1;
        activeMappedKeys.add(`v:${mod.id}`);
      }
    }

    const trimmedMin = (sel.reqMin ?? '').trim();
    const parsedMin = trimmedMin !== '' ? parseLocaleDecimal(trimmedMin) : null;
    const validMin = parsedMin !== null && Number.isFinite(parsedMin) ? parsedMin : undefined;

    if (constraint.mode === 'req') {
      requiredFilters.push({
        statId,
        ...(validMin !== undefined ? { min: validMin } : {}),
      });
      requiredStatCount += 1;
      activeMappedKeys.add(`v:${mod.id}`);
    } else if (constraint.mode === 'count' && constraint.countGroup !== undefined) {
      const list = countGroupBucketMap.get(constraint.countGroup) ?? [];
      list.push({ statId, ...(validMin !== undefined ? { min: validMin } : {}) });
      countGroupBucketMap.set(constraint.countGroup, list);
      countStatCount += 1;
      activeMappedKeys.add(`v:${mod.id}`);
    }
  }

  const countGroups: CountStatGroupInput[] = [];
  for (const info of activeVaalCountGroups) {
    const filters = countGroupBucketMap.get(info.group);
    if (!filters || filters.length === 0) continue;
    countGroups.push({
      group: info.group,
      min: Math.min(info.effectiveMin, filters.length),
      filters,
    });
  }

  let effectiveN = weightedStatCount;
  if (isVariableModPool) {
    const safeCap = Math.max(1, Math.floor(maxRolledMods));
    const requestedN =
      targetMatchedMods !== undefined && Number.isFinite(targetMatchedMods)
        ? Math.max(1, Math.min(safeCap, Math.floor(targetMatchedMods)))
        : safeCap;
    poolTopNContributions.sort((a, b) => b - a);
    effectiveN = Math.min(requestedN, poolTopNContributions.length);
    let topNSum = 0;
    for (let i = 0; i < effectiveN; i++) {
      topNSum += poolTopNContributions[i];
    }
    sMin = 0;
    sMax = topNSum + vaalMaxSum;
  }

  const clampedPct = Math.max(0, Math.min(100, Number.isFinite(perfectionPct) ? perfectionPct : 0));
  const hasWeighted = weightedFilters.length > 0;

  const calculatedMin = hasWeighted
    ? round1(sMin + (clampedPct / 100) * (sMax - sMin))
    : 0;

  const trimmedManual = manualMinOverride.trim();
  const parsedManual = trimmedManual !== '' ? parseLocaleDecimal(trimmedManual) : null;
  const isManualOverride =
    !isMinCleared && trimmedManual !== '' && parsedManual !== null && Number.isFinite(parsedManual);

  let tradeMin: number | undefined;
  if (!hasWeighted || isMinCleared) {
    tradeMin = undefined;
  } else if (isManualOverride && parsedManual !== null) {
    tradeMin = parsedManual;
  } else if (clampedPct <= 0) {
    tradeMin = undefined;
  } else {
    tradeMin = calculatedMin;
  }

  return {
    perStatWeightById,
    sMin: round1(sMin),
    sMax: round1(sMax),
    isVariableModPool,
    effectiveN,
    topNMax: round1(sMax),
    calculatedMin,
    tradeMin,
    isManualOverride,
    weightedFilters,
    requiredFilters,
    notFilters,
    countGroups,
    activeVaalCountGroups,
    weightedStatCount,
    requiredStatCount,
    notStatCount,
    countStatCount,
    mappedActiveCount: activeMappedKeys.size,
  };
}
