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
 * Evaluates an affix's exact continuous tier curve `v_i(t)` for real tier `t >= 0.50`:
 * - `t <= 0.50`: `max_1` (100% perfect T1)
 * - `t in (0.50, 1.00)`: `m_1 + (1 - t) * (max_1 - min_1)` (top half of T1, from `max_1` to `m_1`)
 * - `t in [k, k+1]` (`1 <= k < M`): linear interpolation between tier midpoints `m_k` and `m_{k+1}`
 * - `t in (M, M + 0.5]`: linear interpolation from lowest tier midpoint `m_M` down to `min_M`
 * - `t > M + 0.5`: clamped at `min_M`
 */
export function evalAffixTierCurve(steps: TierStep[], t: number): number {
  const M = steps.length;
  if (M === 0) return 0;

  const first = steps[0];
  if (t <= 0.5) return first.max;
  if (t < 1.0) {
    const span = first.max - first.min;
    if (span <= 0) return first.max;
    return first.mid + (1 - t) * span;
  }

  if (t <= M) {
    const k = Math.floor(t);
    if (k >= M) return steps[M - 1].mid;
    const frac = t - k;
    const mK = steps[k - 1].mid;
    const mNext = steps[k].mid;
    return mK - frac * (mK - mNext);
  }

  const last = steps[M - 1];
  if (t <= M + 0.5) {
    const frac = (t - M) / 0.5;
    return last.mid - frac * (last.mid - last.min);
  }

  return last.min;
}

/**
 * Formats a solved continuous tier `t` into a compact, human-readable label:
 * - At/below 20% Q white base (Holistic): `≤ white base`
 * - Below lowest tier (`min_M`): `> T${maxTier}`
 * - Top half of T1 (`t < 1.00`): `≈ T1 (high, ${pct}%)` where `pct = round((1.5 - t) * 100)`
 * - Mid T1 down through T_M: `≈ T${t.toFixed(2)} rolls`
 */
export function formatAverageTier(
  t: number | null,
  maxTier: number,
  options?: { isAtOrBelowBase?: boolean; belowLowestTier?: boolean }
): string {
  if (options?.isAtOrBelowBase) {
    return '≤ white base';
  }
  const safeMax = Math.max(1, Math.round(maxTier));
  if (options?.belowLowestTier || t === null || t >= safeMax + 0.5 - 1e-6) {
    return `> T${safeMax}`;
  }
  if (t < 1.0 - 1e-6) {
    const pct = Math.min(100, Math.max(51, Math.round((1.5 - t) * 100)));
    return `≈ T1 (high, ${pct}%)`;
  }
  const displayTier = Math.min(safeMax, Math.max(1.0, t));
  return `≈ T${displayTier.toFixed(2)} rolls`;
}

/**
 * Solves `evalAtTier(t) = targetValue` via a fast 16-step binary search on `[0.50, maxTier + 0.5]`,
 * assuming `evalAtTier(t)` is monotonically non-increasing as `t` increases (worse tiers -> lower values).
 */
export function solveContinuousTier(params: {
  targetValue: number;
  maxTier: number;
  evalAtTier: (t: number) => number;
  baseZeroValue?: number;
}): ContinuousTierSolveResult {
  const { targetValue, evalAtTier, baseZeroValue } = params;
  const maxTier = Math.max(1, Math.round(params.maxTier));

  if (baseZeroValue !== undefined && targetValue <= baseZeroValue) {
    return {
      isAtOrBelowBase: true,
      belowLowestTier: false,
      tier: null,
      maxTier,
      label: formatAverageTier(null, maxTier, { isAtOrBelowBase: true }),
    };
  }

  const valAtBest = evalAtTier(0.5);
  const valAtWorst = evalAtTier(maxTier + 0.5);

  if (baseZeroValue !== undefined && valAtBest <= baseZeroValue) {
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
      tier: 0.5,
      maxTier,
      label: formatAverageTier(0.5, maxTier),
    };
  }

  if (targetValue <= valAtWorst) {
    return {
      isAtOrBelowBase: false,
      belowLowestTier: true,
      tier: maxTier + 0.5,
      maxTier,
      label: formatAverageTier(maxTier + 0.5, maxTier, { belowLowestTier: true }),
    };
  }

  let lo = 0.5;
  let hi = maxTier + 0.5;
  for (let i = 0; i < 16; i += 1) {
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
    case 'total_all_res':
      return pickHighestVmax((t) => /^\+?#%\s+to\s+(?:fire|cold|lightning)\s+resistance$/i.test(t));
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
    case 'total_spirit':
      return pickHighestVmax((t) => /^\+?#\s+to\s+spirit$/i.test(t));
    case 'total_ele_attack_dmg':
      return pickHighestVmax((t) =>
        /^adds\s+#\s+to\s+#\s+(?:fire|cold|lightning)\s+damage(?:\s+to\s+attacks)?$/i.test(t)
      );
    case 'total_extra_ele_dmg':
      return pickHighestVmax((t) =>
        /^gain\s+#%\s+of\s+damage\s+as\s+extra\s+(?:fire|cold|lightning)\s+damage$/i.test(t)
      );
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

  const evalT = solved.tier ?? maxTier + 0.5;
  const headerTier = solved.belowLowestTier
    ? `below T${maxTier}`
    : solved.tier !== null && solved.tier < 1.0 - 1e-6
      ? `T1 (high, ${Math.min(100, Math.max(51, Math.round((1.5 - solved.tier) * 100)))}%)`
      : `T${Math.min(maxTier, Math.max(1, evalT)).toFixed(2)}`;

  const previewLimit = 6;
  const lines: string[] = [
    `Avg roll per mod at ${headerTier} (target ${formatNumberCompact(targetScore)} / ${formatNumberCompact(topNMax)} pts):`,
  ];

  for (const item of curves.slice(0, previewLimit)) {
    const val = evalAffixTierCurve(item.steps, evalT);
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
