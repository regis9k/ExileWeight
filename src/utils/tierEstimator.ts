import { ModDefinition, ModTier, PseudoModKind, VmaxOverrides } from '../types/poe2';
import {
  formatNumberCompact,
  getAvailableTiers,
  getTierMaxEvaluatedValue,
  getTierMinEvaluatedValue,
} from './weightCalculator';

export interface TierStep {
  tierNumber: number;
  min: number;
  max: number;
  mid: number;
}

export interface AffixTierCurve {
  modId: string;
  label: string;
  isPercent: boolean;
  isRangeMod: boolean;
  steps: TierStep[]; // Ordered T1 (best) -> TM (worst) at active maxIlvl
  vMax: number;
}

export interface ContinuousTierSolveResult {
  isAtOrBelowBase: boolean;
  belowLowestTier: boolean;
  tier: number | null;
  maxTier: number;
  label: string;
}

export interface WeightedSumTierEstimate {
  label: string;
  tier: number | null;
  maxTier: number;
  tooltip: string;
}

/**
 * Builds an ordered list of TierSteps (T1 best -> TM worst) from a ModDefinition at `maxIlvl`.
 * For range mods (`Adds # to # ...`), uses the arithmetic mean of min and max bounds.
 */
export function extractModTierSteps(mod: ModDefinition, maxIlvl: number): TierStep[] {
  const available = getAvailableTiers(mod, maxIlvl);
  if (available.length === 0) return [];

  return available.map((tier, idx) => {
    const rawMin = getTierMinEvaluatedValue(tier, mod.isRangeMod);
    const rawMax = getTierMaxEvaluatedValue(tier, mod.isRangeMod);
    const min = Math.min(rawMin, rawMax);
    const max = Math.max(rawMin, rawMax);
    return {
      tierNumber: idx + 1,
      min,
      max,
      mid: (min + max) / 2,
    };
  });
}

/**
 * Extracts ordered TierSteps (T1 best -> TM worst) for a specific stat value index
 * within a ModDefinition (useful for hybrid prefixes like `% Armour / +Life` or `% Phys / Accuracy`).
 */
export function extractStatIndexTierSteps(
  mod: ModDefinition,
  maxIlvl: number,
  valueIndex: number,
  isRangeAtValueIndex = false
): TierStep[] {
  const eligible = mod.tiers.filter((t) => t.requiredLevel <= maxIlvl && t.values.length > 0);
  if (eligible.length === 0) return [];

  const getBounds = (tier: ModTier): { min: number; max: number } => {
    if (isRangeAtValueIndex && tier.values.length >= valueIndex + 2) {
      const a = tier.values[valueIndex];
      const b = tier.values[valueIndex + 1];
      const min = (Math.abs(a.min) + Math.abs(b.min)) / 2;
      const max = (Math.abs(a.max) + Math.abs(b.max)) / 2;
      return { min: Math.min(min, max), max: Math.max(min, max) };
    }
    const v = tier.values[Math.min(valueIndex, tier.values.length - 1)];
    if (!v) return { min: 0, max: 0 };
    const a = Math.abs(v.min);
    const b = Math.abs(v.max);
    return { min: Math.min(a, b), max: Math.max(a, b) };
  };

  const sorted = [...eligible].sort((a, b) => {
    const ba = getBounds(a);
    const bb = getBounds(b);
    if (bb.max !== ba.max) return bb.max - ba.max;
    return b.requiredLevel - a.requiredLevel;
  });

  return sorted.map((tier, idx) => {
    const { min, max } = getBounds(tier);
    return {
      tierNumber: idx + 1,
      min,
      max,
      mid: (min + max) / 2,
    };
  });
}

/**
 * Evaluates an affix's exact continuous per-tier curve `v_i(u)` for `u in [0, M]`,
 * where each integer interval `[k - 1, k]` maps strictly to Tier `k` (`1 <= k <= M`,
 * best-to-worst at the active `Max ilvl`):
 * - `u = k - 1`: 100% (top) of Tier `k`
 * - `u = k - 0.5`: 50% (middle) of Tier `k`
 * - `u = k`: 0% (bottom) of Tier `k`
 *
 * Seamless boundary values:
 * - `b_0 = max_1`
 * - `b_k = (min_k + max_{k+1}) / 2` for `1 <= k < M`
 * - `b_M = min_M`
 */
export function evalAffixTierCurve(steps: TierStep[], u: number): number {
  const M = steps.length;
  if (M === 0) return 0;
  if (!Number.isFinite(u) || u <= 0) return steps[0].max;
  if (u >= M) return steps[M - 1].min;

  const k = Math.min(M, Math.max(1, Math.floor(u) + 1)); // 1..M
  const pos = Math.max(0, Math.min(1, k - u)); // in [0, 1]
  const bUpper = k === 1 ? steps[0].max : (steps[k - 2].min + steps[k - 1].max) / 2;
  const bLower = k === M ? steps[M - 1].min : (steps[k - 1].min + steps[k].max) / 2;

  const result = bLower + pos * (bUpper - bLower);
  return Number.isFinite(result) ? result : 0;
}

/**
 * Formats a continuous tier position `u in [0, maxTier]` into a discrete tier + roll-band
 * descriptor without any `≈` prefix (e.g. `T1 (high, 100%)`, `T2 (mid, 50%)`, `T3 (low, 12%)`).
 */
export function formatTierDescriptor(u: number, maxTier: number): string {
  const safeMax = Number.isFinite(maxTier) ? Math.max(1, Math.round(maxTier)) : 1;
  const safeU = Number.isFinite(u) ? u : safeMax;
  const clamped = Math.max(0, Math.min(safeMax, safeU));

  let k: number;
  let pct: number;
  if (clamped >= safeMax - 1e-9) {
    k = safeMax;
    pct = 0;
  } else {
    k = Math.floor(clamped) + 1;
    pct = Math.min(100, Math.max(0, Math.round((k - clamped) * 100)));
  }

  const band = pct >= 67 ? 'high' : pct >= 34 ? 'mid' : 'low';
  return `T${k} (${band}, ${pct}%)`;
}

/**
 * Formats a solved continuous tier position `u in [0, maxTier]` into the unified label:
 * - At/below 20% Q white base (Holistic): `≤ white base`
 * - Strictly below lowest tier minimum (`target < valueAt(maxTier)`): `> T${maxTier}`
 * - Otherwise: `≈ T{k} (low | mid | high, XX%)` (never prints decimal tiers like `T2.16 rolls`)
 */
export function formatAverageTier(
  u: number | null,
  maxTier: number,
  options?: { isAtOrBelowBase?: boolean; belowLowestTier?: boolean }
): string {
  if (options?.isAtOrBelowBase) {
    return '≤ white base';
  }
  const safeMax = Math.max(1, Math.round(maxTier));
  if (options?.belowLowestTier || u === null || !Number.isFinite(u) || u > safeMax + 1e-6) {
    return `> T${safeMax}`;
  }
  return `≈ ${formatTierDescriptor(u, safeMax)}`;
}

/**
 * Solves `evalAtTier(u) = targetValue` via a fast 18-step binary search on `[0, maxTier]`,
 * assuming `evalAtTier(u)` is monotonically non-increasing as `u` increases (worse tiers -> lower values).
 */
export function solveContinuousTier(params: {
  targetValue: number;
  maxTier: number;
  evalAtTier: (u: number) => number;
  baseZeroValue?: number;
}): ContinuousTierSolveResult {
  const { targetValue, evalAtTier, baseZeroValue } = params;
  const maxTier = Number.isFinite(params.maxTier) ? Math.max(1, Math.round(params.maxTier)) : 1;

  if (!Number.isFinite(targetValue)) {
    return {
      isAtOrBelowBase: baseZeroValue !== undefined,
      belowLowestTier: baseZeroValue === undefined,
      tier: baseZeroValue !== undefined ? null : maxTier,
      maxTier,
      label: formatAverageTier(baseZeroValue !== undefined ? null : maxTier, maxTier, {
        isAtOrBelowBase: baseZeroValue !== undefined,
        belowLowestTier: baseZeroValue === undefined,
      }),
    };
  }

  if (baseZeroValue !== undefined && Number.isFinite(baseZeroValue) && targetValue <= baseZeroValue) {
    return {
      isAtOrBelowBase: true,
      belowLowestTier: false,
      tier: null,
      maxTier,
      label: formatAverageTier(null, maxTier, { isAtOrBelowBase: true }),
    };
  }

  const valAtBest = evalAtTier(0);
  const valAtWorst = evalAtTier(maxTier);

  if (!Number.isFinite(valAtBest) || !Number.isFinite(valAtWorst)) {
    return {
      isAtOrBelowBase: baseZeroValue !== undefined,
      belowLowestTier: baseZeroValue === undefined,
      tier: baseZeroValue !== undefined ? null : maxTier,
      maxTier,
      label: formatAverageTier(baseZeroValue !== undefined ? null : maxTier, maxTier, {
        isAtOrBelowBase: baseZeroValue !== undefined,
        belowLowestTier: baseZeroValue === undefined,
      }),
    };
  }

  if (baseZeroValue !== undefined && Number.isFinite(baseZeroValue) && valAtBest <= baseZeroValue) {
    return {
      isAtOrBelowBase: true,
      belowLowestTier: false,
      tier: null,
      maxTier,
      label: formatAverageTier(null, maxTier, { isAtOrBelowBase: true }),
    };
  }

  if (targetValue >= valAtBest) {
    return {
      isAtOrBelowBase: false,
      belowLowestTier: false,
      tier: 0,
      maxTier,
      label: formatAverageTier(0, maxTier),
    };
  }

  if (targetValue < valAtWorst) {
    return {
      isAtOrBelowBase: false,
      belowLowestTier: true,
      tier: maxTier,
      maxTier,
      label: formatAverageTier(maxTier, maxTier, { belowLowestTier: true }),
    };
  }

  let lo = 0;
  let hi = maxTier;
  for (let i = 0; i < 18; i += 1) {
    const mid = (lo + hi) / 2;
    const val = evalAtTier(mid);
    if (val >= targetValue) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const solved = (lo + hi) / 2;
  return {
    isAtOrBelowBase: false,
    belowLowestTier: false,
    tier: solved,
    maxTier,
    label: formatAverageTier(solved, maxTier),
  };
}

/**
 * Resolves a reference base affix in `categoryMods` for a virtual PSEUDO mod so
 * Weighted Sum tier estimation uses real PoE 2 tier tables at the active `maxIlvl`.
 */
export function resolvePseudoReferenceMod(
  pseudoKind: PseudoModKind,
  categoryMods: ModDefinition[],
  maxIlvl: number
): ModDefinition | null {
  const baseMods = categoryMods.filter((m) => m.pool === 'base' && !m.isPseudo);
  if (baseMods.length === 0) return null;

  const pickHighestVmax = (predicate: (cleanText: string, mod: ModDefinition) => boolean): ModDefinition | null => {
    let bestMod: ModDefinition | null = null;
    let bestVal = -1;
    for (const mod of baseMods) {
      const clean = mod.text.replace(/\s*\(local\)\s*$/i, '').trim();
      if (!predicate(clean, mod)) continue;
      const steps = extractModTierSteps(mod, maxIlvl);
      if (steps.length === 0) continue;
      const top = steps[0].max;
      if (top > bestVal) {
        bestVal = top;
        bestMod = mod;
      }
    }
    return bestMod;
  };

  switch (pseudoKind) {
    case 'total_ele_res':
      return pickHighestVmax((t) => /^\+?#%\s+to\s+(?:fire|cold|lightning)\s+resistance$/i.test(t));
    case 'total_fire_res':
      return pickHighestVmax((t) => /^\+?#%\s+to\s+fire\s+resistance$/i.test(t));
    case 'total_cold_res':
      return pickHighestVmax((t) => /^\+?#%\s+to\s+cold\s+resistance$/i.test(t));
    case 'total_lightning_res':
      return pickHighestVmax((t) => /^\+?#%\s+to\s+lightning\s+resistance$/i.test(t));
    case 'total_chaos_res':
      return pickHighestVmax((t) => /^\+?#%\s+to\s+chaos\s+resistance$/i.test(t));
    case 'total_max_life':
      return pickHighestVmax((t) => /^\+?#\s+to\s+maximum\s+life$/i.test(t));
    case 'total_max_mana':
      return pickHighestVmax((t) => /^\+?#\s+to\s+maximum\s+mana$/i.test(t));
    case 'total_strength':
      return pickHighestVmax((t) => /^\+?#\s+to\s+strength$/i.test(t));
    case 'total_dexterity':
      return pickHighestVmax((t) => /^\+?#\s+to\s+dexterity$/i.test(t));
    case 'total_intelligence':
      return pickHighestVmax((t) => /^\+?#\s+to\s+intelligence$/i.test(t));
    case 'total_attributes':
      return pickHighestVmax((t) => /^\+?#\s+to\s+(?:strength|dexterity|intelligence)$/i.test(t));
    case 'total_rarity':
      return pickHighestVmax((t) => /^#%\s+increased\s+rarity\s+of\s+items\s+found$/i.test(t));
    case 'total_ele_attack_dmg':
      return pickHighestVmax((t) =>
        /^adds\s+#\s+to\s+#\s+(?:fire|cold|lightning)\s+damage(?:\s+to\s+attacks)?$/i.test(t)
      );
    case 'total_extra_ele_dmg':
      return pickHighestVmax((t) =>
        /^gain\s+#%\s+of\s+damage\s+as\s+extra\s+(?:fire|cold|lightning)\s+damage$/i.test(t)
      );
    case 'count_implicit_mods':
    case 'count_prefix_mods':
    case 'count_suffix_mods':
    case 'count_empty_prefix_mods':
    case 'count_empty_suffix_mods':
    case 'count_empty_mods':
    default:
      return null;
  }
}

export interface WeightedSumTierEntryInput {
  mod: ModDefinition;
  multiplier: number;
}

/**
 * Estimates the continuous average roll tier `t` required across selected weighted mods
 * to hit the active `Weighted Sum Min` (`targetScore`) relative to `topNMax`:
 *
 *   S(t) = topNMax * ( sum(Mult_i * (v_i(t) / Vmax_i)) / sum(Mult_i) )
 *
 * Excludes `NOT` and `Mult = 0` entries (caller passes only active weighted entries).
 * Skips custom/pseudo mods that have no tier table.
 */
export function estimateWeightedSumTier(params: {
  weightedEntries: WeightedSumTierEntryInput[];
  categoryMods: ModDefinition[];
  maxIlvl: number;
  vmaxOverrides?: VmaxOverrides;
  topNMax: number;
  targetScore: number | undefined;
  isMinCleared?: boolean;
}): WeightedSumTierEstimate | null {
  const {
    weightedEntries,
    categoryMods,
    maxIlvl,
    vmaxOverrides = {},
    topNMax,
    targetScore,
    isMinCleared = false,
  } = params;

  if (
    isMinCleared ||
    targetScore === undefined ||
    !Number.isFinite(targetScore) ||
    targetScore <= 0 ||
    !Number.isFinite(topNMax) ||
    topNMax <= 0
  ) {
    return null;
  }

  interface CurveItem {
    label: string;
    multiplier: number;
    steps: TierStep[];
    vMax: number;
    isPercent: boolean;
  }

  const curves: CurveItem[] = [];
  let sumMult = 0;
  let maxTier = 0;

  for (const entry of weightedEntries) {
    if (!Number.isFinite(entry.multiplier) || entry.multiplier <= 0) continue;

    const { mod } = entry;
    let sourceMod: ModDefinition | null = mod;

    if (mod.isPseudo) {
      if (!mod.pseudoKind) continue;
      sourceMod = resolvePseudoReferenceMod(mod.pseudoKind, categoryMods, maxIlvl);
      if (!sourceMod) continue;
    }

    const steps = extractModTierSteps(sourceMod, maxIlvl);
    if (steps.length === 0) continue;

    const override = !mod.isPseudo ? vmaxOverrides[mod.id] : undefined;
    const vMax =
      override !== undefined && Number.isFinite(override) && override > 0
        ? override
        : steps[0].max;
    if (vMax <= 0) continue;

    curves.push({
      label: mod.text.replace(/\s*\(local\)\s*$/i, '').trim(),
      multiplier: entry.multiplier,
      steps,
      vMax,
      isPercent: sourceMod.text.includes('%'),
    });
    sumMult += entry.multiplier;
    if (steps.length > maxTier) maxTier = steps.length;
  }

  if (curves.length === 0 || sumMult <= 0 || maxTier <= 0) {
    return null;
  }

  const evalScoreAtTier = (t: number): number => {
    let weightedFracSum = 0;
    for (const item of curves) {
      const val = evalAffixTierCurve(item.steps, t);
      const frac = Math.max(0, Math.min(1, val / item.vMax));
      weightedFracSum += item.multiplier * frac;
    }
    return topNMax * (weightedFracSum / sumMult);
  };

  const solved = solveContinuousTier({
    targetValue: targetScore,
    maxTier,
    evalAtTier: evalScoreAtTier,
  });

  const evalU = solved.tier ?? maxTier;
  const headerTier = solved.belowLowestTier
    ? `> T${maxTier}`
    : formatTierDescriptor(evalU, maxTier);

  const previewLimit = 6;
  const lines: string[] = [
    `Avg roll per mod at ${headerTier} (target ${formatNumberCompact(targetScore)} / ${formatNumberCompact(topNMax)} pts):`,
  ];

  for (const item of curves.slice(0, previewLimit)) {
    const val = evalAffixTierCurve(item.steps, evalU);
    const rounded = val >= 10 ? Math.round(val) : Math.round(val * 10) / 10;
    const unit = item.isPercent ? '%' : '';
    const maxDisplay = formatNumberCompact(item.vMax);
    lines.push(`• ${item.label}: ~${formatNumberCompact(rounded)}${unit} (T1 max ${maxDisplay}${unit})`);
  }

  if (curves.length > previewLimit) {
    lines.push(`• …and ${curves.length - previewLimit} more weighted mod${curves.length - previewLimit === 1 ? '' : 's'}`);
  }

  return {
    label: solved.label,
    tier: solved.tier,
    maxTier,
    tooltip: lines.join('\n'),
  };
}
