import { ModDefinition, TradeStatEntry, TradeStatGroup } from '../types/poe2';
import { normalizeStatTemplate, stripLocalSuffix } from './statMatcher';
import { RequiredFilterEntry, WeightedFilterEntry } from './tradeUrlBuilder';
import { calculateFinalWeight, computeModRollSummary } from './weightCalculator';

export type PseudoResistanceKind = 'total_ele_res' | 'total_all_res';

const SINGLE_ELE_RES_TEMPLATES = new Set([
  '#% to fire resistance',
  '#% to cold resistance',
  '#% to lightning resistance',
]);

const ALL_ELE_RES_TEMPLATE = '#% to all elemental resistances';
const CHAOS_RES_TEMPLATE = '#% to chaos resistance';

const DUAL_ELE_RES_TEMPLATES = new Set([
  '#% to fire and cold resistances',
  '#% to cold and fire resistances',
  '#% to fire and lightning resistances',
  '#% to lightning and fire resistances',
  '#% to cold and lightning resistances',
  '#% to lightning and cold resistances',
]);

const ELE_CHAOS_RES_TEMPLATES = new Set([
  '#% to fire and chaos resistances',
  '#% to chaos and fire resistances',
  '#% to cold and chaos resistances',
  '#% to chaos and cold resistances',
  '#% to lightning and chaos resistances',
  '#% to chaos and lightning resistances',
]);

const ALL_RES_INCLUDING_CHAOS_TEMPLATE = '#% to all resistances';

const ALLOWED_RES_STAT_TYPES = new Set(['explicit', 'implicit', 'desecrated']);

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function getNormalizedModText(text: string): string {
  return stripLocalSuffix(normalizeStatTemplate(text));
}

function getEntryType(entry: TradeStatEntry): string {
  if (entry.type && entry.type.trim()) return entry.type.trim().toLowerCase();
  return entry.id.includes('.') ? entry.id.split('.')[0].toLowerCase() : 'explicit';
}

function getEntryNormalizedTemplates(entry: TradeStatEntry): string[] {
  const raw = [entry.text, ...(entry.aliases ?? [])];
  return raw.map((t) => stripLocalSuffix(normalizeStatTemplate(t)));
}

/**
 * Classifies whether a non-pseudo mod represents an individual Elemental or Chaos resistance stat.
 */
export function classifyIndividualResistanceMod(
  mod: ModDefinition
): 'ele' | 'chaos' | 'both' | null {
  if (mod.isPseudo) return null;
  const norm = getNormalizedModText(mod.text);
  if (SINGLE_ELE_RES_TEMPLATES.has(norm) || norm === ALL_ELE_RES_TEMPLATE || DUAL_ELE_RES_TEMPLATES.has(norm)) {
    return 'ele';
  }
  if (norm === CHAOS_RES_TEMPLATE) {
    return 'chaos';
  }
  if (ELE_CHAOS_RES_TEMPLATES.has(norm) || norm === ALL_RES_INCLUDING_CHAOS_TEMPLATE) {
    return 'both';
  }
  return null;
}

/**
 * Expands a Pseudo Total Resistance virtual mod into exact PoE 2 Trade API Weighted Sum filters:
 * - For `total_ele_res`: uses `pseudo` total Elemental Resistance if present in `tradeStats`;
 *   otherwise expands into all matched explicit/implicit/desecrated Fire, Cold, Lightning (`w_ele`),
 *   Dual-Ele (`2 * w_ele`), and All Elemental Resistances (`3 * w_ele`).
 * - For `total_all_res`: emits the Elemental Resistance part (`w_ele`) PLUS Chaos Resistance (`w_chaos`)
 *   (matching `pseudo` total Chaos Resistance if present, else explicit/implicit/desecrated Chaos Res
 *   and any Elemental+Chaos hybrid resistances) with clean `stat_id` deduplication.
 */
export function expandPseudoResistanceFilters(params: {
  pseudoKind: PseudoResistanceKind;
  vMaxEle: number;
  vMaxChaos?: number;
  multiplier: number;
  tradeStats: TradeStatEntry[];
}): WeightedFilterEntry[] {
  const { pseudoKind, vMaxEle, vMaxChaos = 0, multiplier, tradeStats } = params;
  const wEle = calculateFinalWeight(vMaxEle, multiplier);
  const wChaos = pseudoKind === 'total_all_res' && vMaxChaos > 0
    ? calculateFinalWeight(vMaxChaos, multiplier)
    : 0;

  if (wEle <= 0 && wChaos <= 0) return [];

  const resultMap = new Map<string, number>();
  const addFilter = (statId: string, weight: number) => {
    if (!statId || !Number.isFinite(weight) || weight <= 0) return;
    const existing = resultMap.get(statId);
    if (existing === undefined || weight > existing) {
      resultMap.set(statId, round3(weight));
    }
  };

  // 1. Elemental Resistance part
  if (wEle > 0) {
    const pseudoEleEntry = tradeStats.find((entry) => {
      if (getEntryType(entry) !== 'pseudo') return false;
      return getEntryNormalizedTemplates(entry).some(
        (tpl) =>
          tpl === '#% total elemental resistance' ||
          tpl === '#% total to elemental resistance' ||
          tpl === '#% total elemental resistances'
      );
    });

    if (pseudoEleEntry) {
      addFilter(pseudoEleEntry.id, wEle);
    } else {
      for (const entry of tradeStats) {
        if (!ALLOWED_RES_STAT_TYPES.has(getEntryType(entry))) continue;
        const templates = getEntryNormalizedTemplates(entry);
        if (templates.some((tpl) => SINGLE_ELE_RES_TEMPLATES.has(tpl))) {
          addFilter(entry.id, wEle);
        } else if (templates.some((tpl) => tpl === ALL_ELE_RES_TEMPLATE)) {
          addFilter(entry.id, round3(3 * wEle));
        } else if (templates.some((tpl) => DUAL_ELE_RES_TEMPLATES.has(tpl))) {
          addFilter(entry.id, round3(2 * wEle));
        }
      }
    }
  }

  // 2. Chaos Resistance part (only for total_all_res)
  if (pseudoKind === 'total_all_res' && wChaos > 0) {
    const pseudoChaosEntry = tradeStats.find((entry) => {
      if (getEntryType(entry) !== 'pseudo') return false;
      return getEntryNormalizedTemplates(entry).some(
        (tpl) =>
          tpl === '#% total chaos resistance' ||
          tpl === '#% total to chaos resistance'
      );
    });

    if (pseudoChaosEntry) {
      addFilter(pseudoChaosEntry.id, wChaos);
    } else {
      for (const entry of tradeStats) {
        if (!ALLOWED_RES_STAT_TYPES.has(getEntryType(entry))) continue;
        const templates = getEntryNormalizedTemplates(entry);
        if (templates.some((tpl) => tpl === CHAOS_RES_TEMPLATE)) {
          addFilter(entry.id, wChaos);
        } else if (templates.some((tpl) => ELE_CHAOS_RES_TEMPLATES.has(tpl))) {
          addFilter(entry.id, round3(wEle + wChaos));
        } else if (templates.some((tpl) => tpl === ALL_RES_INCLUDING_CHAOS_TEMPLATE)) {
          addFilter(entry.id, round3(3 * wEle + wChaos));
        }
      }
    }
  }

  return Array.from(resultMap.entries()).map(([statId, weight]) => ({
    statId,
    weight,
  }));
}

export type PseudoResistanceRequiredConstraint =
  | { kind: 'and'; filter: RequiredFilterEntry }
  | { kind: 'group'; group: TradeStatGroup };

/**
 * Builds the safe Required (`REQ`) constraint for a Pseudo Total Resistance virtual mod:
 * - If a single native `pseudo` stat ID exists in `tradeStats`, emits it directly into the `AND` group.
 * - Otherwise (fallback expansion), NEVER dumps all individual resistances into `AND` (which would
 *   require every resistance simultaneously). Instead emits a separate `type: 'weight'` constraint group
 *   with `value: { min: reqMin || 1 }` and weight `1` per single resist (`2` per dual resist, `3` for
 *   `+#% to all Elemental Resistances`, plus `1` for Chaos / `2` for Ele+Chaos / `4` for All Res when
 *   `total_all_res` is selected) so PoE 2 Trade enforces the true combined minimum resistance sum.
 */
export function buildPseudoResistanceRequiredConstraint(params: {
  pseudoKind: PseudoResistanceKind;
  reqMin?: number;
  tradeStats: TradeStatEntry[];
}): PseudoResistanceRequiredConstraint | null {
  const { pseudoKind, reqMin, tradeStats } = params;
  const validMin =
    reqMin !== undefined && Number.isFinite(reqMin) && reqMin > 0 ? reqMin : undefined;

  const findPseudoByTemplates = (templates: string[]) =>
    tradeStats.find(
      (entry) =>
        getEntryType(entry) === 'pseudo' &&
        getEntryNormalizedTemplates(entry).some((tpl) => templates.includes(tpl))
    );

  const pseudoEleEntry = findPseudoByTemplates([
    '#% total elemental resistance',
    '#% total to elemental resistance',
    '#% total elemental resistances',
  ]);
  const pseudoChaosEntry = findPseudoByTemplates([
    '#% total chaos resistance',
    '#% total to chaos resistance',
  ]);
  const pseudoAllEntry = findPseudoByTemplates([
    '#% total resistance',
    '#% total to resistance',
    '#% total all resistances',
    '#% total elemental and chaos resistance',
  ]);

  if (pseudoKind === 'total_ele_res' && pseudoEleEntry) {
    return {
      kind: 'and',
      filter: {
        statId: pseudoEleEntry.id,
        ...(validMin !== undefined ? { min: validMin } : {}),
      },
    };
  }

  if (pseudoKind === 'total_all_res' && pseudoAllEntry) {
    return {
      kind: 'and',
      filter: {
        statId: pseudoAllEntry.id,
        ...(validMin !== undefined ? { min: validMin } : {}),
      },
    };
  }

  // Fallback combined sum constraint group (`type: "weight"` with `value.min = reqMin || 1`)
  const filterWeights = new Map<string, number>();
  const addWeight = (statId: string, weight: number) => {
    if (!statId || weight <= 0) return;
    const prev = filterWeights.get(statId);
    if (prev === undefined || weight > prev) {
      filterWeights.set(statId, weight);
    }
  };

  if (pseudoKind === 'total_all_res' && pseudoEleEntry && pseudoChaosEntry) {
    addWeight(pseudoEleEntry.id, 1);
    addWeight(pseudoChaosEntry.id, 1);
  } else {
    for (const entry of tradeStats) {
      if (!ALLOWED_RES_STAT_TYPES.has(getEntryType(entry))) continue;
      const templates = getEntryNormalizedTemplates(entry);
      if (templates.some((tpl) => SINGLE_ELE_RES_TEMPLATES.has(tpl))) {
        addWeight(entry.id, 1);
      } else if (templates.some((tpl) => DUAL_ELE_RES_TEMPLATES.has(tpl))) {
        addWeight(entry.id, 2);
      } else if (templates.some((tpl) => tpl === ALL_ELE_RES_TEMPLATE)) {
        addWeight(entry.id, 3);
      } else if (pseudoKind === 'total_all_res') {
        if (templates.some((tpl) => tpl === CHAOS_RES_TEMPLATE)) {
          addWeight(entry.id, 1);
        } else if (templates.some((tpl) => ELE_CHAOS_RES_TEMPLATES.has(tpl))) {
          addWeight(entry.id, 2);
        } else if (templates.some((tpl) => tpl === ALL_RES_INCLUDING_CHAOS_TEMPLATE)) {
          addWeight(entry.id, 4);
        }
      } else if (templates.some((tpl) => ELE_CHAOS_RES_TEMPLATES.has(tpl))) {
        addWeight(entry.id, 1);
      } else if (templates.some((tpl) => tpl === ALL_RES_INCLUDING_CHAOS_TEMPLATE)) {
        addWeight(entry.id, 3);
      }
    }
  }

  if (filterWeights.size === 0) return null;

  return {
    kind: 'group',
    group: {
      type: 'weight',
      value: { min: validMin ?? 1 },
      filters: Array.from(filterWeights.entries()).map(([statId, weight]) => ({
        id: statId,
        value: { weight },
      })),
    },
  };
}

/**
 * Automatically builds the two compact virtual PSEUDO resistance suffix rows for any
 * equipment category that can roll Elemental or Chaos Resistances in its base pool.
 */
export function buildPseudoResistanceMods(params: {
  categoryId: string;
  categoryMods: ModDefinition[];
  maxIlvl: number;
  tradeStats: TradeStatEntry[];
}): ModDefinition[] {
  const { categoryId, categoryMods, maxIlvl, tradeStats } = params;

  const baseMods = categoryMods.filter((m) => m.pool === 'base' && !m.isPseudo);
  let maxSingleEleVMax = 0;
  let maxAllEleVMax = 0;
  let maxChaosVMax = 0;

  for (const mod of baseMods) {
    const norm = getNormalizedModText(mod.text);
    const summary = computeModRollSummary(mod, maxIlvl);
    if (summary.vMax <= 0) continue;

    if (SINGLE_ELE_RES_TEMPLATES.has(norm)) {
      if (summary.vMax > maxSingleEleVMax) maxSingleEleVMax = summary.vMax;
    } else if (norm === ALL_ELE_RES_TEMPLATE) {
      if (summary.vMax > maxAllEleVMax) maxAllEleVMax = summary.vMax;
    } else if (norm === CHAOS_RES_TEMPLATE) {
      if (summary.vMax > maxChaosVMax) maxChaosVMax = summary.vMax;
    }
  }

  // Only inject on categories that can naturally roll Elemental or Chaos Resistances
  if (maxSingleEleVMax <= 0 && maxAllEleVMax <= 0 && maxChaosVMax <= 0) {
    return [];
  }

  const vMaxEle =
    maxSingleEleVMax > 0
      ? maxSingleEleVMax
      : maxAllEleVMax > 0
        ? Math.round(maxAllEleVMax * 3 * 100) / 100
        : 45;

  const vMaxChaos =
    maxChaosVMax > 0
      ? maxChaosVMax
      : Math.max(1, Math.round(vMaxEle * 0.6));

  const eleSourceLabel =
    maxSingleEleVMax > 0
      ? `T1 Single-Element Res (${vMaxEle}%)`
      : maxAllEleVMax > 0
        ? `3× All Elemental Res (${maxAllEleVMax}% × 3 = ${vMaxEle}%)`
        : `Default T1 Elemental Res (${vMaxEle}%)`;

  const chaosSourceLabel =
    maxChaosVMax > 0
      ? `T1 Chaos Res (${vMaxChaos}%)`
      : `Estimated T1 Chaos Res (${vMaxChaos}%)`;

  const eleExpandedPreview = expandPseudoResistanceFilters({
    pseudoKind: 'total_ele_res',
    vMaxEle,
    multiplier: 1,
    tradeStats,
  });

  const allExpandedPreview = expandPseudoResistanceFilters({
    pseudoKind: 'total_all_res',
    vMaxEle,
    vMaxChaos,
    multiplier: 1,
    tradeStats,
  });

  const totalEleMod: ModDefinition = {
    id: `${categoryId}::pseudo::total_ele_res`,
    group: 'PseudoTotalElementalResistance',
    categoryId,
    text: '+#% total Elemental Resistance',
    affixType: 'suffix',
    pool: 'base',
    poolLabel: 'Pseudo',
    isRangeMod: false,
    isLocal: false,
    isPseudo: true,
    pseudoKind: 'total_ele_res',
    pseudoMeta: {
      vMaxEle,
      eleSourceLabel,
    },
    tradeStatId: eleExpandedPreview.length > 0 ? 'pseudo::total_ele_res' : undefined,
    tradeStatText:
      eleExpandedPreview.length === 1 && eleExpandedPreview[0].statId.startsWith('pseudo.')
        ? `Pseudo stat (${eleExpandedPreview[0].statId})`
        : `Auto-expands to ${eleExpandedPreview.length} Ele Res Trade stats (Implicits + Explicits)`,
    tiers: [
      {
        id: `${categoryId}::pseudo::ele_t1`,
        name: eleSourceLabel,
        tierNumber: 1,
        requiredLevel: 1,
        values: [{ min: vMaxEle, max: vMaxEle }],
      },
    ],
  };

  const totalAllMod: ModDefinition = {
    id: `${categoryId}::pseudo::total_all_res`,
    group: 'PseudoTotalAllResistances',
    categoryId,
    text: '+#% total All Resistances (Ele + Chaos)',
    affixType: 'suffix',
    pool: 'base',
    poolLabel: 'Pseudo',
    isRangeMod: false,
    isLocal: false,
    isPseudo: true,
    pseudoKind: 'total_all_res',
    pseudoMeta: {
      vMaxEle,
      vMaxChaos,
      eleSourceLabel,
      chaosSourceLabel,
    },
    tradeStatId: allExpandedPreview.length > 0 ? 'pseudo::total_all_res' : undefined,
    tradeStatText: `Auto-expands to ${allExpandedPreview.length} Ele + Chaos Res Trade stats (Implicits + Explicits)`,
    tiers: [
      {
        id: `${categoryId}::pseudo::all_ele_t1`,
        name: eleSourceLabel,
        tierNumber: 1,
        requiredLevel: 1,
        values: [{ min: vMaxEle, max: vMaxEle }],
      },
      {
        id: `${categoryId}::pseudo::all_chaos_t1`,
        name: chaosSourceLabel,
        tierNumber: 2,
        requiredLevel: 1,
        values: [{ min: vMaxChaos, max: vMaxChaos }],
      },
    ],
  };

  return [totalEleMod, totalAllMod];
}

export interface ResistanceDoubleCountConflict {
  hasConflict: boolean;
  overlappingModIds: string[];
  overlappingLabels: string[];
  hasBothPseudos: boolean;
}

/**
 * Detects when a user has checked a Pseudo Total Resistance option alongside individual
 * Elemental or Chaos resistance mods (which would double-count those resistances in the query).
 */
export function detectResistanceDoubleCounting(
  selectedMods: Array<{ mod: ModDefinition }>
): ResistanceDoubleCountConflict {
  let hasElePseudo = false;
  let hasAllPseudo = false;

  for (const { mod } of selectedMods) {
    if (mod.pseudoKind === 'total_ele_res') hasElePseudo = true;
    if (mod.pseudoKind === 'total_all_res') hasAllPseudo = true;
  }

  if (!hasElePseudo && !hasAllPseudo) {
    return {
      hasConflict: false,
      overlappingModIds: [],
      overlappingLabels: [],
      hasBothPseudos: false,
    };
  }

  const overlappingModIds: string[] = [];
  const overlappingLabels: string[] = [];

  for (const { mod } of selectedMods) {
    const kind = classifyIndividualResistanceMod(mod);
    if (!kind) continue;

    const overlaps =
      hasAllPseudo ||
      (hasElePseudo && (kind === 'ele' || kind === 'both'));

    if (overlaps) {
      overlappingModIds.push(mod.id);
      overlappingLabels.push(mod.text);
    }
  }

  const hasBothPseudos = hasElePseudo && hasAllPseudo;

  return {
    hasConflict: overlappingModIds.length > 0 || hasBothPseudos,
    overlappingModIds,
    overlappingLabels,
    hasBothPseudos,
  };
}
