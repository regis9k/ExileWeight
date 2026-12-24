import {
  AffixType,
  BaseItemEntry,
  DefenseSubtype,
  ModDefinition,
  ModTier,
  ThresholdSettings,
} from '../types/poe2';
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
  /** Sign-preserving reference roll for Waystone signed math (e.g. -10 for -10..-3, +24 for 5..24) */
  signedRefRoll: number;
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
 * Checks whether a mod can roll on the selected Base Type for base-tag-filtered categories
 * (e.g. PoE 2 Jewels: `Ruby`, `Emerald`, `Sapphire`, `Time-Lost Ruby`, etc.).
 * Strictly O(1) per mod.
 */
export function isModEligibleForBaseType(
  mod: ModDefinition,
  baseType: string,
  categoryBases?: BaseItemEntry[]
): boolean {
  const cleanBase = (baseType ?? '').trim();
  if (!cleanBase) return true;
  if (mod.isPseudo || mod.isCustom) return true;

  const lowerBase = cleanBase.toLowerCase();
  if (Array.isArray(mod.eligibleBaseNames) && mod.eligibleBaseNames.length > 0) {
    return mod.eligibleBaseNames.some((bn) => bn.trim().toLowerCase() === lowerBase);
  }

  if (Array.isArray(mod.spawnWeights) && mod.spawnWeights.length > 0 && Array.isArray(categoryBases)) {
    const matchedBase = categoryBases.find((b) => b.name.trim().toLowerCase() === lowerBase);
    if (matchedBase && Array.isArray(matchedBase.tags) && matchedBase.tags.length > 0) {
      const tagSet = new Set<string>(matchedBase.tags);
      tagSet.add('default');
      for (const sw of mod.spawnWeights) {
        if (tagSet.has(sw.tag)) {
          return sw.weight > 0;
        }
      }
      return false;
    }
  }

  return true;
}

const BASE_AFFINITY_SORT_ORDER: Record<string, number> = {
  // Jewels
  ruby: 1,
  emerald: 2,
  sapphire: 3,
  diamond: 4,
  // Relics (Small -> Medium -> Large)
  urn: 10,
  seal: 11,
  amphora: 12,
  tapestry: 13,
  vase: 14,
  coffer: 15,
  incense: 16,
  // Precursor Tablets
  irradiated: 20,
  breach: 21,
  delirium: 22,
  expedition: 23,
  ritual: 24,
  overseer: 25,
  abyss: 26,
  temple: 27,
};

function shortenBaseAffinityLabel(baseName: string): string {
  const trimmed = baseName.trim();
  const shortened = trimmed
    .replace(/^Time[-\s]?Lost\s+/i, '')
    .replace(/\s+Precursor\s+Tablet$/i, '')
    .replace(/\s+Tablet$/i, '')
    .replace(/\s+Relic$/i, '')
    .replace(/\s+Charm$/i, '')
    .trim();
  return shortened || trimmed;
}

/**
 * Returns compact base-affinity micro-badge labels (e.g. `['Ruby']`, `['Ruby', 'Emerald']`)
 * ONLY when a mod is exclusive to a strict proper subset of bases in its category.
 * Returns `[]` for shared mods eligible on all bases.
 */
export function getModBaseAffinityBadges(
  mod: ModDefinition,
  categoryBases?: BaseItemEntry[]
): string[] {
  if (mod.isPseudo || mod.isCustom) return [];
  if (!Array.isArray(categoryBases) || categoryBases.length <= 1) return [];

  let eligibleNames: string[] = [];
  if (Array.isArray(mod.eligibleBaseNames) && mod.eligibleBaseNames.length > 0) {
    const validLower = new Set(categoryBases.map((b) => b.name.trim().toLowerCase()));
    eligibleNames = mod.eligibleBaseNames.filter((bn) =>
      validLower.has(bn.trim().toLowerCase())
    );
  } else if (Array.isArray(mod.spawnWeights) && mod.spawnWeights.length > 0) {
    for (const base of categoryBases) {
      if (isModEligibleForBaseType(mod, base.name, categoryBases)) {
        eligibleNames.push(base.name);
      }
    }
  } else {
    return [];
  }

  if (eligibleNames.length === 0 || eligibleNames.length >= categoryBases.length) {
    return [];
  }

  // For Trial of the Sekhemas Relics, collapse exact multi-base size-tier subsets
  // (Small = Urn/Seal, Medium = Amphora/Tapestry, Large = Vase/Coffer/Incense)
  // into crisp `Small` / `Medium` / `Large` badges instead of 4–5 individual base pills.
  if (mod.categoryId === 'sanctum.relic' && eligibleNames.length >= 2) {
    const eligibleLower = new Set(eligibleNames.map((n) => n.trim().toLowerCase()));
    const groups: Array<{ label: string; tag: string }> = [
      { label: 'Small', tag: 'small_sanctum_relic' },
      { label: 'Medium', tag: 'medium_sanctum_relic' },
      { label: 'Large', tag: 'large_sanctum_relic' },
    ];
    const matchedLabels: string[] = [];
    let coveredCount = 0;
    let exactGroupMatch = true;
    for (const grp of groups) {
      const grpBases = categoryBases.filter((b) =>
        (b.tags ?? []).some((t) => t.toLowerCase() === grp.tag)
      );
      if (grpBases.length === 0) continue;
      const hits = grpBases.filter((b) => eligibleLower.has(b.name.trim().toLowerCase()));
      if (hits.length === grpBases.length) {
        matchedLabels.push(grp.label);
        coveredCount += hits.length;
      } else if (hits.length > 0) {
        exactGroupMatch = false;
        break;
      }
    }
    if (exactGroupMatch && matchedLabels.length > 0 && coveredCount === eligibleLower.size) {
      return matchedLabels;
    }
  }

  const uniqueShort = Array.from(new Set(eligibleNames.map(shortenBaseAffinityLabel)));
  uniqueShort.sort((a, b) => {
    const oa = BASE_AFFINITY_SORT_ORDER[a.toLowerCase()] ?? 99;
    const ob = BASE_AFFINITY_SORT_ORDER[b.toLowerCase()] ?? 99;
    if (oa !== ob) return oa - ob;
    return a.localeCompare(b);
  });
  return uniqueShort;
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
      signedRefRoll: 1,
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

  const isNegativeRollSpan =
    !mod.isRangeMod &&
    Number.isFinite(globalMin0) &&
    Number.isFinite(globalMax0) &&
    globalMax0 <= 0 &&
    globalMin0 < 0;
  const rawSignedRefRoll = isNegativeRollSpan
    ? hasValidOverride
      ? -Math.abs(vMax)
      : globalMin0
    : vMax;
  const signedRefRoll =
    Number.isFinite(rawSignedRefRoll) && rawSignedRefRoll !== 0 ? rawSignedRefRoll : 1;

  return {
    availableTiers,
    minRollDisplay,
    maxRollDisplay,
    rangeDisplay,
    vMax,
    baseVMax,
    isVMaxOverridden: hasValidOverride,
    baseWeight,
    signedRefRoll,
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

/**
 * Resolves the sign-preserving reference roll for Waystone signed weight math:
 * - For negative-only roll spans (e.g. `-10..-3` max res), returns `min` (`-10`).
 * - For positive roll spans (e.g. `5..24` or `35..55`), returns `max` (`+24` / `+55`).
 * - Falls back to `1` if `refRoll === 0` or non-finite.
 */
export function computeWaystoneRefRoll(min: number, max: number): number {
  const refRoll = max <= 0 && min < 0 ? min : max;
  return Number.isFinite(refRoll) && refRoll !== 0 ? refRoll : 1;
}

/**
 * Sign-aware PoE 2 Trade weight formula for Waystones:
 * `tradeWeight = round((100 * mult) / refRoll, 3)`.
 * Preserves the exact mathematical sign across both positive-roll mods and negative-roll mods
 * (e.g. `-10..-3` with `Mult = -2.0` -> `refRoll = -10` -> `w = +20.0`, so worst roll `-10` scores `-200 pts`).
 */
export function computeWaystoneWeight(min: number, max: number, multiplier: number): number {
  if (!Number.isFinite(multiplier) || multiplier === 0) return 0;
  const refRoll = computeWaystoneRefRoll(min, max);
  const rounded = Math.round(((100 * multiplier) / refRoll) * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Unified weight helper supporting standard non-negative categories and Waystone signed scoring.
 */
export function calculateSignedModWeight(
  summary: Pick<ModRollSummary, 'vMax' | 'signedRefRoll'>,
  multiplier: number,
  isWaystone: boolean
): number {
  if (!isWaystone) {
    return calculateFinalWeight(summary.vMax, Math.max(0, multiplier));
  }
  if (!Number.isFinite(multiplier) || multiplier === 0) return 0;
  const refRoll =
    Number.isFinite(summary.signedRefRoll) && summary.signedRefRoll !== 0
      ? summary.signedRefRoll
      : Number.isFinite(summary.vMax) && summary.vMax > 0
        ? summary.vMax
        : 1;
  const rounded = Math.round(((100 * multiplier) / refRoll) * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Parses the optional Waystone signed Min Score input (`""` -> `undefined`, `"-100"` -> `-100`, `"0"` -> `0`, `"+100"` -> `100`).
 */
export function parseWaystoneMinScore(raw: string | undefined): number | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (trimmed === '') return undefined;
  const parsed = parseLocaleDecimal(trimmed);
  if (parsed === null || !Number.isFinite(parsed)) return undefined;
  const rounded = Math.round(parsed * 10) / 10;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Formats a finite signed number with explicit `+` / `-` sign (e.g. `+135`, `-140`, `0`).
 */
export function formatSignedNumberCompact(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  const normalized = rounded === 0 ? 0 : rounded;
  const formatted = formatNumberCompact(normalized);
  if (normalized > 0) return `+${formatted}`;
  return formatted;
}

export interface ThresholdCalculationResult {
  effectiveN: number;
  maxScoreN: number;
  calculatedMin: number;
  effectiveMin: number | undefined; // undefined when cleared or 0 mods selected
  isManualOverride: boolean;
  isUncappedByPseudo?: boolean;
}

export interface WeightedThresholdItem {
  multiplier: number;
  affixType: AffixType;
  isPseudo?: boolean;
  isModifierCount?: boolean;
}

export interface ThresholdCalculationOptions {
  /**
   * Multipliers of any selected Pseudo Total Resistance mods.
   * When non-empty, `N` is NOT capped to the raw checkbox count (up to `maxExplicitMods`),
   * because a single pseudo resistance checkbox can represent 2–3 resistance affixes + an implicit.
   */
  pseudoResistanceMultipliers?: number[];
  /** Maximum explicit prefixes allowed on a Rare item in this category (default 3; 2 for Jewels) */
  maxPrefixes?: number;
  /** Maximum explicit suffixes allowed on a Rare item in this category (default 3; 2 for Jewels) */
  maxSuffixes?: number;
  /** Maximum total explicit mods allowed on a Rare item in this category (default 6; 4 for Jewels) */
  maxExplicitMods?: number;
  /**
   * Optional per-mod affix-typed entries enabling physically accurate per-slot capping
   * (e.g. `2 Pre + 2 Suf = 4` on PoE 2 Jewels so 4 checked prefixes cap at 200 pts, never 400 pts).
   */
  weightedItems?: WeightedThresholdItem[];
}

/**
 * Computes the Weighted Sum Min threshold:
 * 1. Respects dynamic category affix caps (`maxPrefixes`, `maxSuffixes`, `maxExplicitMods`).
 * 2. Effective N = clampedTarget if a Pseudo Total Resistance mod is selected, else min(clampedTarget, cappedPool.length).
 * 3. Theoretical max score = sum of top N eligible multipliers * 100 (at most `maxPrefixes` prefixes + `maxSuffixes` suffixes).
 * 4. Calculated min = maxScoreN * (targetPerfectionPct / 100).
 * 5. Respects manual override or explicit clear.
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

  const maxExplicit = Math.max(1, Math.floor(options?.maxExplicitMods ?? 6));
  const maxPre = Math.max(1, Math.floor(options?.maxPrefixes ?? 3));
  const maxSuf = Math.max(1, Math.floor(options?.maxSuffixes ?? 3));

  const clampedTarget = Math.max(1, Math.min(maxExplicit, Math.floor(settings.targetMatchedMods || 1)));
  const pseudoMults = (options?.pseudoResistanceMultipliers ?? []).filter(
    (m) => Number.isFinite(m) && m > 0
  );
  const hasPseudoRes = pseudoMults.length > 0;

  let eligibleMults: number[];
  if (Array.isArray(options?.weightedItems) && options.weightedItems.length > 0) {
    const prefixMults: number[] = [];
    const suffixMults: number[] = [];
    const otherMults: number[] = [];
    for (const item of options.weightedItems) {
      const m = Number.isFinite(item.multiplier) && item.multiplier > 0 ? item.multiplier : 0;
      if (m <= 0) continue;
      if (item.isPseudo || item.affixType === 'implicit') {
        otherMults.push(m);
      } else if (item.affixType === 'prefix') {
        prefixMults.push(m);
      } else if (item.affixType === 'suffix') {
        suffixMults.push(m);
      } else {
        otherMults.push(m);
      }
    }
    prefixMults.sort((a, b) => b - a);
    suffixMults.sort((a, b) => b - a);
    otherMults.sort((a, b) => b - a);
    eligibleMults = [
      ...prefixMults.slice(0, maxPre),
      ...suffixMults.slice(0, maxSuf),
      ...otherMults,
    ];
  } else {
    eligibleMults = selectedMultipliers.map((m) => (Number.isFinite(m) && m > 0 ? m : 0));
  }

  const effectiveN = hasPseudoRes ? clampedTarget : Math.min(clampedTarget, eligibleMults.length);
  const isUncappedByPseudo = hasPseudoRes && clampedTarget > eligibleMults.length;

  // If a Pseudo Resistance checkbox is selected and N exceeds raw slot count,
  // fill the additional virtual T1 resistance slots using the highest selected pseudo multiplier.
  if (isUncappedByPseudo) {
    const padMult = Math.max(...pseudoMults);
    const extraSlots = effectiveN - eligibleMults.length;
    for (let i = 0; i < extraSlots; i += 1) {
      eligibleMults.push(padMult);
    }
  }

  const sortedTop = eligibleMults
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
