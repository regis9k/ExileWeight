import { DefenseSubtype, ModDefinition, ModTier, ThresholdSettings } from '../types/poe2';
import { parseLocaleDecimal } from './numberInput';

export interface ModRollSummary {
  availableTiers: ModTier[];
  minRollDisplay: string;
  maxRollDisplay: string;
  rangeDisplay: string;
  vMax: number;
  baseVMax: number;
  isVMaxOverridden: boolean;
  baseWeight: number;
}

/**
 * Checks whether a mod is eligible for the chosen defense subtype.
 */
export function isModEligibleForDefense(mod: ModDefinition, defenseSubtype: DefenseSubtype): boolean {
  if (defenseSubtype === 'all') return true;
  if (!mod.defenseSubtypes || mod.defenseSubtypes.length === 0) return true;
  return mod.defenseSubtypes.includes(defenseSubtype);
}

/**
 * Filters a mod's tiers by the configured Max ilvl.
 * Returns tiers sorted from highest (Tier 1 / best roll) to lowest.
 */
export function getAvailableTiers(mod: ModDefinition, maxIlvl: number): ModTier[] {
  return mod.tiers
    .filter((tier) => tier.requiredLevel <= maxIlvl)
    .sort((a, b) => {
      const aVal = getTierMaxEvaluatedValue(a, mod.isRangeMod);
      const bVal = getTierMaxEvaluatedValue(b, mod.isRangeMod);
      if (bVal !== aVal) return bVal - aVal;
      return b.requiredLevel - a.requiredLevel;
    });
}

/**
 * Evaluates a single tier's maximum value according to PoE 2 Trade rules:
 * - Single-value mod: max value of stat 0 (absolute magnitude for negative mods if any).
 * - Range mod (e.g., Adds # to # Fire Damage): arithmetic mean (X_max + Y_max) / 2.
 */
export function getTierMaxEvaluatedValue(tier: ModTier, isRangeMod: boolean): number {
  if (!tier.values || tier.values.length === 0) return 0;
  if (isRangeMod && tier.values.length >= 2) {
    const xMax = Math.abs(tier.values[0].max);
    const yMax = Math.abs(tier.values[1].max);
    return (xMax + yMax) / 2;
  }
  return Math.max(Math.abs(tier.values[0].max), Math.abs(tier.values[0].min));
}

export function getTierMinEvaluatedValue(tier: ModTier, isRangeMod: boolean): number {
  if (!tier.values || tier.values.length === 0) return 0;
  if (isRangeMod && tier.values.length >= 2) {
    const xMin = Math.abs(tier.values[0].min);
    const yMin = Math.abs(tier.values[1].min);
    return (xMin + yMin) / 2;
  }
  return Math.min(Math.abs(tier.values[0].min), Math.abs(tier.values[0].max));
}

/**
 * Formats a single tier's roll range cleanly for tooltips/tables.
 */
export function formatTierRoll(tier: ModTier, isRangeMod: boolean): string {
  if (!tier.values || tier.values.length === 0) return '—';
  if (isRangeMod && tier.values.length >= 2) {
    const a = tier.values[0];
    const b = tier.values[1];
    const aMin = formatNumberCompact(a.min);
    const aMax = formatNumberCompact(a.max);
    const bMin = formatNumberCompact(b.min);
    const bMax = formatNumberCompact(b.max);
    const partA = aMin === aMax ? aMin : `(${aMin}–${aMax})`;
    const partB = bMin === bMax ? bMin : `(${bMin}–${bMax})`;
    return `${partA} to ${partB}`;
  }
  if (tier.values.length >= 2) {
    return tier.values
      .map((v) => {
        const vMin = formatNumberCompact(v.min);
        const vMax = formatNumberCompact(v.max);
        return vMin === vMax ? vMin : `${vMin}–${vMax}`;
      })
      .join(' / ');
  }
  const v = tier.values[0];
  const vMin = formatNumberCompact(v.min);
  const vMax = formatNumberCompact(v.max);
  return vMin === vMax ? vMin : `${vMin}–${vMax}`;
}

/**
 * Computes V_max, base weight (100 / V_max), and formatted overall roll span
 * across all tiers eligible at or below maxIlvl.
 */
export function computeModRollSummary(
  mod: ModDefinition,
  maxIlvl: number,
  vmaxOverride?: number
): ModRollSummary {
  const availableTiers = getAvailableTiers(mod, maxIlvl);
  if (availableTiers.length === 0) {
    return {
      availableTiers: [],
      minRollDisplay: '—',
      maxRollDisplay: '—',
      rangeDisplay: 'No tiers at ilvl',
      vMax: 0,
      baseVMax: 0,
      isVMaxOverridden: false,
      baseWeight: 0,
    };
  }

  let baseVMax = 0;
  let globalMin0 = Infinity;
  let globalMax0 = -Infinity;
  let globalMin1 = Infinity;
  let globalMax1 = -Infinity;

  const isHybridMultiStat =
    !mod.isRangeMod &&
    (Boolean(mod.isHybrid) || availableTiers.some((t) => t.values.length >= 2));

  for (const tier of availableTiers) {
    const tierMaxVal = getTierMaxEvaluatedValue(tier, mod.isRangeMod);
    if (tierMaxVal > baseVMax) {
      baseVMax = tierMaxVal;
    }
    if (tier.values[0]) {
      globalMin0 = Math.min(globalMin0, tier.values[0].min, tier.values[0].max);
      globalMax0 = Math.max(globalMax0, tier.values[0].min, tier.values[0].max);
    }
    if ((mod.isRangeMod || isHybridMultiStat) && tier.values[1]) {
      globalMin1 = Math.min(globalMin1, tier.values[1].min, tier.values[1].max);
      globalMax1 = Math.max(globalMax1, tier.values[1].min, tier.values[1].max);
    }
  }

  const hasValidOverride =
    typeof vmaxOverride === 'number' && Number.isFinite(vmaxOverride) && vmaxOverride > 0;
  const vMax = hasValidOverride ? vmaxOverride : baseVMax;
  const baseWeight = vMax > 0 ? 100 / vMax : 0;

  let rangeDisplay: string;
  let minRollDisplay: string;
  let maxRollDisplay: string;

  if (mod.isRangeMod && globalMin1 !== Infinity) {
    const min0 = formatNumberCompact(globalMin0);
    const max0 = formatNumberCompact(globalMax0);
    const min1 = formatNumberCompact(globalMin1);
    const max1 = formatNumberCompact(globalMax1);
    const span0 = min0 === max0 ? max0 : `${min0}–${max0}`;
    const span1 = min1 === max1 ? max1 : `${min1}–${max1}`;
    minRollDisplay = `${min0}–${min1}`;
    maxRollDisplay = `${max0}–${max1}`;
    rangeDisplay = `${span0} to ${span1} · avg ${formatNumberCompact(vMax)}`;
  } else if (isHybridMultiStat && globalMin1 !== Infinity) {
    const min0 = formatNumberCompact(globalMin0);
    const max0 = formatNumberCompact(globalMax0);
    const min1 = formatNumberCompact(globalMin1);
    const max1 = formatNumberCompact(globalMax1);
    const span0 = min0 === max0 ? max0 : `${min0}–${max0}`;
    const span1 = min1 === max1 ? max1 : `${min1}–${max1}`;
    minRollDisplay = min0;
    maxRollDisplay = max0;
    rangeDisplay = `${span0} / ${span1}`;
  } else {
    const min0 = formatNumberCompact(globalMin0);
    const max0 = formatNumberCompact(globalMax0);
    minRollDisplay = min0;
    maxRollDisplay = max0;
    rangeDisplay = min0 === max0 ? max0 : `${min0} – ${max0}`;
  }

  return {
    availableTiers,
    minRollDisplay,
    maxRollDisplay,
    rangeDisplay,
    vMax,
    baseVMax,
    isVMaxOverridden: hasValidOverride,
    baseWeight,
  };
}

/**
 * Calculates final normalized weight rounded to 3 decimal places:
 * w_i = round((100 / V_max) * multiplier, 3)
 */
export function calculateFinalWeight(vMax: number, multiplier: number): number {
  if (!Number.isFinite(vMax) || vMax <= 0) return 0;
  const safeMult = Number.isFinite(multiplier) ? multiplier : 0;
  return Math.round(((100 / vMax) * safeMult) * 1000) / 1000;
}

export interface ThresholdCalculationResult {
  effectiveN: number;
  maxScoreN: number;
  calculatedMin: number;
  effectiveMin: number | undefined; // undefined when cleared or 0 mods selected
  isManualOverride: boolean;
  isUncappedByPseudo?: boolean;
}

export interface ThresholdCalculationOptions {
  /**
   * Multipliers of any selected Pseudo Total Resistance mods.
   * When non-empty, `N` is NOT capped to the raw checkbox count (up to 6),
   * because a single pseudo resistance checkbox can represent 2–3 resistance affixes + an implicit.
   */
  pseudoResistanceMultipliers?: number[];
}

/**
 * Computes the Weighted Sum Min threshold:
 * 1. Effective N = clampedTarget if a Pseudo Total Resistance mod is selected, else min(clampedTarget, selectedMultipliers.length)
 * 2. Theoretical max score = sum of top N multipliers * 100 (padding extra resistance slots using the checked pseudo multiplier when N > raw count)
 * 3. Calculated min = maxScoreN * (targetPerfectionPct / 100)
 * 4. Respects manual override or explicit clear.
 */
export function calculateWeightedSumThreshold(
  selectedMultipliers: number[],
  settings: ThresholdSettings,
  options?: ThresholdCalculationOptions
): ThresholdCalculationResult {
  const count = selectedMultipliers.length;
  if (count === 0) {
    return {
      effectiveN: 0,
      maxScoreN: 0,
      calculatedMin: 0,
      effectiveMin: undefined,
      isManualOverride: false,
      isUncappedByPseudo: false,
    };
  }

  const clampedTarget = Math.max(1, Math.min(6, Math.floor(settings.targetMatchedMods || 1)));
  const pseudoMults = (options?.pseudoResistanceMultipliers ?? []).filter(
    (m) => Number.isFinite(m) && m > 0
  );
  const hasPseudoRes = pseudoMults.length > 0;
  const effectiveN = hasPseudoRes ? clampedTarget : Math.min(clampedTarget, count);
  const isUncappedByPseudo = hasPseudoRes && clampedTarget > count;

  const normalizedMults = selectedMultipliers.map((m) => (Number.isFinite(m) && m > 0 ? m : 0));

  // If a Pseudo Resistance checkbox is selected and N exceeds raw checkbox count,
  // fill the additional virtual T1 resistance slots using the highest selected pseudo multiplier.
  if (isUncappedByPseudo) {
    const padMult = Math.max(...pseudoMults);
    const extraSlots = effectiveN - normalizedMults.length;
    for (let i = 0; i < extraSlots; i += 1) {
      normalizedMults.push(padMult);
    }
  }

  const sortedTop = normalizedMults
    .sort((a, b) => b - a)
    .slice(0, effectiveN);

  const sumTopMultipliers = sortedTop.reduce((acc, val) => acc + val, 0);
  const maxScoreN = Math.round(sumTopMultipliers * 100 * 10) / 10;
  const pct = Number.isFinite(settings.targetPerfectionPct) ? Math.max(0, settings.targetPerfectionPct) : 85;
  const calculatedMin = Math.round(maxScoreN * (pct / 100) * 10) / 10;

  if (settings.isMinCleared) {
    return {
      effectiveN,
      maxScoreN,
      calculatedMin,
      effectiveMin: undefined,
      isManualOverride: false,
      isUncappedByPseudo,
    };
  }

  const trimmedOverride = settings.manualMinOverride.trim();
  if (trimmedOverride !== '') {
    const parsed = parseLocaleDecimal(trimmedOverride);
    if (parsed !== null && Number.isFinite(parsed) && parsed >= 0) {
      return {
        effectiveN,
        maxScoreN,
        calculatedMin,
        effectiveMin: Math.round(parsed * 10) / 10,
        isManualOverride: true,
        isUncappedByPseudo,
      };
    }
  }

  return {
    effectiveN,
    maxScoreN,
    calculatedMin,
    effectiveMin: calculatedMin,
    isManualOverride: false,
    isUncappedByPseudo,
  };
}

export function formatNumberCompact(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  const normalized = rounded === 0 ? 0 : rounded;
  return Number.isInteger(normalized)
    ? String(normalized)
    : normalized.toFixed(2).replace(/\.?0+$/, '');
}
