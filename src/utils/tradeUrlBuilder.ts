import {
  hasCategoryRequirements,
  hasEquipmentSpiritFilter,
  isArmourDefenseCategory,
  isAttackWeaponCategory,
  isSocketableCategory,
  isWaystoneCategory,
  resolveTradeCategorySlug,
} from '../data/categories';
import {
  CategorySlugOverrides,
  ItemCategoryMeta,
  Poe2TradePayload,
  QuickTradeFilters,
  TradeCategoryOption,
  TradeStatGroup,
} from '../types/poe2';
import {
  parseBoundedInt,
  parsePositiveLocaleDecimal,
  resolveSafeModifiersRange,
  resolveSafeSocketRange,
  resolveSafeWaystoneTierRange,
} from './numberInput';
import type { ParetoBand, ParetoEquipField } from './paretoSweepEngine';
import type { StatLookupIndex } from './statMatcher';

/**
 * Resolves the native PoE 2 Trade `# Modifiers` (`# modifiers`) pseudo stat ID
 * in O(1) directly from `StatLookupIndex.pseudoByNormalizedText`.
 */
export function resolveModifiersCountStatId(
  statIndex?: Pick<StatLookupIndex, 'pseudoByNormalizedText'> | null
): string | undefined {
  if (!statIndex) return undefined;
  return (
    statIndex.pseudoByNormalizedText.get('# modifiers') ??
    statIndex.pseudoByNormalizedText.get('+# modifiers')
  );
}

export const POE2_TRADE_STAT_FILTER_BUDGET = 35;

/**
 * Counts the exact total number of emitted PoE 2 Trade stat filter entries across
 * all `query.stats` groups (`weight`, `and`, `not`, `count`).
 * PoE 2 Trade rejects search queries exceeding ~35 stat filters.
 */
export function countEmittedTradeStatFilters(payload: Poe2TradePayload | null | undefined): number {
  const groups = payload?.query?.stats;
  if (!Array.isArray(groups) || groups.length === 0) return 0;
  let total = 0;
  for (const group of groups) {
    if (group && Array.isArray(group.filters)) {
      total += group.filters.length;
    }
  }
  return total;
}

export interface WeightedFilterEntry {
  statId: string;
  weight: number;
}

export interface RequiredFilterEntry {
  statId: string;
  min?: number;
  max?: number;
}

export interface NotFilterEntry {
  statId: string;
}

export interface CountFilterEntry {
  statId: string;
  min?: number;
}

export interface CountStatGroupInput {
  group: number;
  min: number;
  filters: CountFilterEntry[];
}

export interface BuildTradePayloadInput {
  category: ItemCategoryMeta | null;
  uniqueName?: string;
  baseType?: string;
  allowSignedWeights?: boolean;
  /** When true, allows `# Modifiers` min/max filter to emit even on Unique queries (e.g. Heart of the Well) */
  allowModifiersFilterOnUnique?: boolean;
  weightedFilters: WeightedFilterEntry[];
  requiredFilters?: RequiredFilterEntry[];
  notFilters?: NotFilterEntry[];
  countGroups?: CountStatGroupInput[];
  extraStatGroups?: TradeStatGroup[];
  minWeightSum: number | undefined;
  filters: QuickTradeFilters;
  emptyPrefixStatId?: string;
  emptySuffixStatId?: string;
  modifiersStatId?: string;
  tradeStatIndex?: Pick<StatLookupIndex, 'pseudoByNormalizedText'>;
  tradeCategories?: TradeCategoryOption[];
  categorySlugOverrides?: CategorySlugOverrides;
  validRuneStatIds?: ReadonlySet<string>;
  paretoBandOverride?: ParetoBand;
}

/**
 * Parses a positive integer filter string (optionally bounded by maxAllowed).
 */
export function parsePositiveIntFilter(
  raw: string | undefined,
  maxAllowed?: number
): number | null {
  const trimmed = (raw ?? '').trim();
  if (trimmed === '' || !/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1) return null;
  if (maxAllowed !== undefined && parsed > maxAllowed) return null;
  return parsed;
}

/**
 * Parses a non-negative integer filter string (0..maxAllowed), used for Sockets Min/Max.
 */
export function parseNonNegativeIntFilter(
  raw: string | undefined,
  maxAllowed?: number
): number | null {
  const trimmed = (raw ?? '').trim();
  if (trimmed === '' || !/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 0) return null;
  if (maxAllowed !== undefined && parsed > maxAllowed) return null;
  return parsed;
}

/**
 * Derives the highest PoE 2 affix item level equippable at character level L (1-100).
 * PoE 2 affix level requirement is floor(0.8 * affix_ilvl), so the exact inverse is:
 * derivedIlvl = clamp(floor((5 * L + 4) / 4), 1, 85).
 */
export function deriveMaxIlvlFromCharLevel(rawLevel: string): number | null {
  const lvl = parsePositiveIntFilter(rawLevel, 100);
  if (lvl === null) return null;
  return Math.min(85, Math.max(1, Math.floor((5 * lvl + 4) / 4)));
}

/**
 * Constructs the official PoE 2 Trade API search payload.
 */
export function buildTradePayload(input: BuildTradePayloadInput): Poe2TradePayload {
  const {
    category,
    uniqueName,
    baseType,
    allowSignedWeights = false,
    allowModifiersFilterOnUnique = false,
    weightedFilters,
    requiredFilters = [],
    notFilters = [],
    countGroups = [],
    extraStatGroups = [],
    minWeightSum,
    filters,
    emptyPrefixStatId,
    emptySuffixStatId,
    modifiersStatId,
    tradeStatIndex,
    tradeCategories,
    categorySlugOverrides,
    validRuneStatIds,
    paretoBandOverride,
  } = input;

  const resolvedModifiersStatId =
    modifiersStatId ?? resolveModifiersCountStatId(tradeStatIndex);

  const effectiveAllowSignedWeights = Boolean(
    allowSignedWeights || (category ? isWaystoneCategory(category) : false)
  );

  const cleanUniqueName = (uniqueName ?? '').trim();
  const isUniqueQuery = cleanUniqueName.length > 0;
  const activeParetoBand = !isUniqueQuery ? paretoBandOverride : undefined;

  // Deduplicate by stat_id so the same Trade stat is never sent twice in Weighted Sum.
  // For Unique queries, keep the latest/single entry without double-summing duplicate IDs.
  const deduplicatedFilters = new Map<string, number>();
  for (const wf of weightedFilters) {
    if (!wf.statId || !Number.isFinite(wf.weight)) continue;
    if (effectiveAllowSignedWeights) {
      if (wf.weight === 0) continue;
    } else if (wf.weight <= 0) {
      continue;
    }
    const roundedW = Math.round(wf.weight * 1000) / 1000;
    const prev = deduplicatedFilters.get(wf.statId);
    if (prev !== undefined) {
      if (isUniqueQuery) {
        continue;
      }
      const summed = Math.round((prev + roundedW) * 1000) / 1000;
      if (summed === 0) {
        deduplicatedFilters.delete(wf.statId);
      } else {
        deduplicatedFilters.set(wf.statId, summed);
      }
    } else {
      deduplicatedFilters.set(wf.statId, roundedW);
    }
  }

  const hasWeightedFilters = deduplicatedFilters.size > 0;
  const stats: TradeStatGroup[] = [];

  if (hasWeightedFilters) {
    const resolvedMinWeightSum = activeParetoBand
      ? activeParetoBand.isHolisticOnly
        ? undefined
        : activeParetoBand.weightedThreshold !== null && activeParetoBand.weightedThreshold > 0
          ? activeParetoBand.weightedThreshold
          : undefined
      : minWeightSum;
    const emitMin =
      resolvedMinWeightSum !== undefined &&
      Number.isFinite(resolvedMinWeightSum) &&
      (effectiveAllowSignedWeights ? true : resolvedMinWeightSum > 0);
    const weightGroup: TradeStatGroup = {
      type: 'weight',
      ...(emitMin ? { value: { min: resolvedMinWeightSum } } : {}),
      filters: Array.from(deduplicatedFilters.entries()).map(([statId, weight]) => ({
        id: statId,
        value: {
          weight,
        },
      })),
    };
    stats.push(weightGroup);
  }

  // Hard Required (AND) filters + Open Prefix / Open Suffix crafting filters (Rare mode only)
  const deduplicatedAnd = new Map<string, { min?: number; max?: number }>();
  const upsertAndFilter = (statId: string, min?: number, max?: number) => {
    if (!statId) return;
    const validMin = min !== undefined && Number.isFinite(min) ? min : undefined;
    const validMax = max !== undefined && Number.isFinite(max) ? max : undefined;
    const existing = deduplicatedAnd.get(statId);
    if (!existing) {
      deduplicatedAnd.set(statId, {
        ...(validMin !== undefined ? { min: validMin } : {}),
        ...(validMax !== undefined ? { max: validMax } : {}),
      });
      return;
    }
    if (validMin !== undefined && (existing.min === undefined || validMin > existing.min)) {
      existing.min = validMin;
    }
    if (validMax !== undefined && (existing.max === undefined || validMax < existing.max)) {
      existing.max = validMax;
    }
  };

  for (const rf of requiredFilters) {
    upsertAndFilter(rf.statId, rf.min, rf.max);
  }
  if (!isUniqueQuery && filters.openPrefix && emptyPrefixStatId) {
    upsertAndFilter(emptyPrefixStatId, 1);
  }
  if (!isUniqueQuery && filters.openSuffix && emptySuffixStatId) {
    upsertAndFilter(emptySuffixStatId, 1);
  }
  if ((!isUniqueQuery || allowModifiersFilterOnUnique) && resolvedModifiersStatId) {
    const safeModifiers = resolveSafeModifiersRange(
      filters.modifiersMin,
      filters.modifiersMax
    );
    if (safeModifiers.min !== undefined || safeModifiers.max !== undefined) {
      upsertAndFilter(resolvedModifiersStatId, safeModifiers.min, safeModifiers.max);
    }
  }

  if (deduplicatedAnd.size > 0) {
    stats.push({
      type: 'and',
      filters: Array.from(deduplicatedAnd.entries()).map(([statId, bounds]) => {
        const hasMin = bounds.min !== undefined;
        const hasMax =
          bounds.max !== undefined && (!hasMin || bounds.max >= bounds.min!);
        if (hasMin || hasMax) {
          return {
            id: statId,
            value: {
              ...(hasMin ? { min: bounds.min } : {}),
              ...(hasMax ? { max: bounds.max } : {}),
            },
          };
        }
        return { id: statId };
      }),
    });
  }

  // Extra stat groups (e.g., fallback Pseudo Total Resistance required minimum sum constraints)
  for (const group of extraStatGroups) {
    if (group && Array.isArray(group.filters) && group.filters.length > 0) {
      stats.push(group);
    }
  }

  // Excluded (NOT) filters (deduplicated by stat_id)
  if (notFilters.length > 0) {
    const seenNotIds = new Set<string>();
    const dedupedNot: Array<{ id: string }> = [];
    for (const nf of notFilters) {
      if (!nf.statId || seenNotIds.has(nf.statId)) continue;
      seenNotIds.add(nf.statId);
      dedupedNot.push({ id: nf.statId });
    }
    if (dedupedNot.length > 0) {
      stats.push({
        type: 'not',
        filters: dedupedNot,
      });
    }
  }

  // Multi-group COUNT filters (sorted ascending by group number)
  if (countGroups.length > 0) {
    const sortedGroups = [...countGroups].sort((a, b) => a.group - b.group);
    for (const cg of sortedGroups) {
      const dedupedCount = new Map<string, number | undefined>();
      for (const f of cg.filters) {
        if (!f.statId) continue;
        const validMin = f.min !== undefined && Number.isFinite(f.min) ? f.min : undefined;
        if (!dedupedCount.has(f.statId)) {
          dedupedCount.set(f.statId, validMin);
        } else {
          const existing = dedupedCount.get(f.statId);
          if (validMin !== undefined && (existing === undefined || validMin > existing)) {
            dedupedCount.set(f.statId, validMin);
          }
        }
      }
      if (dedupedCount.size === 0) continue;
      const safeMin = Math.max(1, Math.floor(Number.isFinite(cg.min) ? cg.min : 1));
      stats.push({
        type: 'count',
        value: { min: safeMin },
        filters: Array.from(dedupedCount.entries()).map(([statId, min]) =>
          min !== undefined ? { id: statId, value: { min } } : { id: statId }
        ),
      });
    }
  }

  const queryFilters: Poe2TradePayload['query']['filters'] = {
    type_filters: {
      filters: isUniqueQuery
        ? {
            rarity: {
              option: 'unique',
            },
          }
        : {
            ...(category
              ? {
                  category: {
                    option: resolveTradeCategorySlug(
                      category,
                      tradeCategories,
                      categorySlugOverrides
                    ),
                  },
                }
              : {}),
            ...(filters.rarity && filters.rarity !== 'any'
              ? {
                  rarity: {
                    option: filters.rarity,
                  },
                }
              : {}),
          },
    },
  };

  // Max price filter (supports both `.` and `,` decimal separators)
  // Empty/relative currency ("Exalted Orb Equivalent") omits `option` per official PoE 2 Trade API.
  const parsedMaxPrice = parsePositiveLocaleDecimal(filters.maxPrice);
  if (parsedMaxPrice !== null) {
    const rawCurrency = typeof filters.currency === 'string' ? filters.currency.trim() : '';
    const explicitCurrency =
      rawCurrency && rawCurrency !== 'relative'
        ? (rawCurrency as Exclude<QuickTradeFilters['currency'], ''>)
        : undefined;
    queryFilters.trade_filters = {
      filters: {
        price: {
          max: parsedMaxPrice,
          ...(explicitCurrency ? { option: explicitCurrency } : {}),
        },
      },
    };
  }

  // Corrupted filter
  if (filters.corrupted === 'true' || filters.corrupted === 'false') {
    queryFilters.misc_filters = {
      filters: {
        corrupted: {
          option: filters.corrupted,
        },
      },
    };
  }

  // Equipment filters:
  // - Attack weapons only -> dps, pdps, edps
  // - Armour & Defensive Offhands -> ar, ev, es (+ spirit)
  // - Sceptres -> spirit
  // - Wands, Staves, Quivers, Jewellery -> none
  const equipFilters: NonNullable<Poe2TradePayload['query']['filters']['equipment_filters']>['filters'] = {};

  if (category && isAttackWeaponCategory(category)) {
    const dps = parsePositiveLocaleDecimal(filters.minDps);
    const pdps = parsePositiveLocaleDecimal(filters.minPdps);
    const edps = parsePositiveLocaleDecimal(filters.minEdps);

    if (dps !== null) equipFilters.dps = { min: dps };
    if (pdps !== null) equipFilters.pdps = { min: pdps };
    if (edps !== null) equipFilters.edps = { min: edps };
  } else if (category && isArmourDefenseCategory(category)) {
    const ar = parsePositiveLocaleDecimal(filters.minArmour);
    const ev = parsePositiveLocaleDecimal(filters.minEvasion);
    const es = parsePositiveLocaleDecimal(filters.minEnergyShield);

    if (ar !== null) equipFilters.ar = { min: ar };
    if (ev !== null) equipFilters.ev = { min: ev };
    if (es !== null) equipFilters.es = { min: es };
  }

  // Apply Pareto Sweep band bounds on the active Holistic equipment field(s)
  const isEquipFieldValid = (field?: ParetoEquipField): field is ParetoEquipField => {
    if (!field || !category) return false;
    if (field === 'dps' || field === 'pdps' || field === 'edps') {
      return isAttackWeaponCategory(category);
    }
    return isArmourDefenseCategory(category);
  };

  if (activeParetoBand) {
    const primaryField = isEquipFieldValid(activeParetoBand.equipField)
      ? activeParetoBand.equipField
      : undefined;
    const secondaryField = isEquipFieldValid(activeParetoBand.secondaryEquipField)
      ? activeParetoBand.secondaryEquipField
      : undefined;

    if (activeParetoBand.isModsOnly) {
      if (primaryField) delete equipFilters[primaryField];
      if (secondaryField) delete equipFilters[secondaryField];
    } else {
      if (primaryField) {
        const bandMin =
          activeParetoBand.holisticValMin !== null &&
          Number.isFinite(activeParetoBand.holisticValMin) &&
          activeParetoBand.holisticValMin > 0
            ? activeParetoBand.holisticValMin
            : undefined;
        const bandMax =
          !activeParetoBand.overlapPossible &&
          activeParetoBand.holisticValMax !== null &&
          Number.isFinite(activeParetoBand.holisticValMax) &&
          activeParetoBand.holisticValMax > 0
            ? activeParetoBand.holisticValMax
            : undefined;
        if (bandMin !== undefined || bandMax !== undefined) {
          equipFilters[primaryField] = {
            ...(bandMin !== undefined ? { min: bandMin } : {}),
            ...(bandMax !== undefined ? { max: bandMax } : {}),
          };
        } else {
          delete equipFilters[primaryField];
        }
      }
      if (secondaryField) {
        const secMin =
          activeParetoBand.secondaryHolisticValMin !== null &&
          Number.isFinite(activeParetoBand.secondaryHolisticValMin) &&
          activeParetoBand.secondaryHolisticValMin > 0
            ? activeParetoBand.secondaryHolisticValMin
            : undefined;
        if (secMin !== undefined) {
          equipFilters[secondaryField] = { min: secMin };
        } else {
          delete equipFilters[secondaryField];
        }
      }
    }
  }

  if (category && hasEquipmentSpiritFilter(category)) {
    const spirit = parsePositiveLocaleDecimal(filters.minSpirit);
    if (spirit !== null) {
      equipFilters.spirit = { min: spirit };
    }
  }

  if (category && isSocketableCategory(category)) {
    const safeSockets = resolveSafeSocketRange(filters.minSockets, filters.maxSockets);
    if (safeSockets.min !== undefined || safeSockets.max !== undefined) {
      equipFilters.rune_sockets = {
        ...(safeSockets.min !== undefined ? { min: safeSockets.min } : {}),
        ...(safeSockets.max !== undefined ? { max: safeSockets.max } : {}),
      };
    }
  }

  if (Object.keys(equipFilters).length > 0) {
    queryFilters.equipment_filters = {
      filters: equipFilters,
    };
  }

  // Requirements (Max) filters — strictly emitted via req_filters (skipped for categories without requirements like Jewels)
  if (category && hasCategoryRequirements(category)) {
    const reqFilters: NonNullable<Poe2TradePayload['query']['filters']['req_filters']>['filters'] = {};
    const reqLvl = parsePositiveIntFilter(filters.maxReqLvl, 100);
    const reqStr = parsePositiveIntFilter(filters.maxReqStr);
    const reqDex = parsePositiveIntFilter(filters.maxReqDex);
    const reqInt = parsePositiveIntFilter(filters.maxReqInt);

    if (reqLvl !== null) {
      reqFilters.lvl = { max: reqLvl };
    }
    if (reqStr !== null) {
      reqFilters.str = { max: reqStr };
    }
    if (reqDex !== null) {
      reqFilters.dex = { max: reqDex };
    }
    if (reqInt !== null) {
      reqFilters.int = { max: reqInt };
    }

    if (Object.keys(reqFilters).length > 0) {
      queryFilters.req_filters = {
        filters: reqFilters,
      };
    }
  }

  // Official PoE 2 Trade Waystone (`map_filters`) — strictly verified `/api/trade2/data/filters` keys
  if (category && isWaystoneCategory(category)) {
    const mapFilters: NonNullable<Poe2TradePayload['query']['filters']['map_filters']>['filters'] = {};
    const safeTier = resolveSafeWaystoneTierRange(
      filters.waystoneTierMin,
      filters.waystoneTierMax
    );
    if (safeTier.min !== undefined || safeTier.max !== undefined) {
      mapFilters.map_tier = {
        ...(safeTier.min !== undefined ? { min: safeTier.min } : {}),
        ...(safeTier.max !== undefined ? { max: safeTier.max } : {}),
      };
    }
    const dropMin = parsePositiveLocaleDecimal(filters.waystoneDropChanceMin);
    if (dropMin !== null) mapFilters.map_bonus = { min: Math.floor(dropMin) };
    const packMin = parsePositiveLocaleDecimal(filters.waystonePackSizeMin);
    if (packMin !== null) mapFilters.map_packsize = { min: Math.floor(packMin) };
    const rarityMin = parsePositiveLocaleDecimal(filters.waystoneItemRarityMin);
    if (rarityMin !== null) mapFilters.map_iir = { min: Math.floor(rarityMin) };
    const rareMin = parsePositiveLocaleDecimal(filters.waystoneRareMonstersMin);
    if (rareMin !== null) mapFilters.map_rare_monsters = { min: Math.floor(rareMin) };
    const magicMin = parsePositiveLocaleDecimal(filters.waystoneMagicMonstersMin);
    if (magicMin !== null) mapFilters.map_magic_monsters = { min: Math.floor(magicMin) };
    const revivesMin = parseBoundedInt(filters.waystoneRevivesMin, 1, 6);
    if (revivesMin !== null) mapFilters.map_revives = { min: revivesMin };

    if (Object.keys(mapFilters).length > 0) {
      queryFilters.map_filters = {
        filters: mapFilters,
      };
    }
  }

  // Resolve PoE 2 Trade API sort order (equipment sorts work even without weighted filters;
  // statgroup.0 requires a Weighted Sum group at stats[0], otherwise falls back to price)
  let sort: Poe2TradePayload['sort'];
  if (activeParetoBand) {
    if (activeParetoBand.isHolisticOnly && isEquipFieldValid(activeParetoBand.equipField)) {
      sort = { [activeParetoBand.equipField]: 'desc' } as Poe2TradePayload['sort'];
    } else {
      sort = hasWeightedFilters ? { 'statgroup.0': 'desc' } : { price: 'asc' };
    }
  } else if (filters.sort === 'price_asc') {
    sort = { price: 'asc' };
  } else if (filters.sort === 'ar_desc' && category && isArmourDefenseCategory(category)) {
    sort = { ar: 'desc' };
  } else if (filters.sort === 'ev_desc' && category && isArmourDefenseCategory(category)) {
    sort = { ev: 'desc' };
  } else if (filters.sort === 'es_desc' && category && isArmourDefenseCategory(category)) {
    sort = { es: 'desc' };
  } else if (filters.sort === 'pdps_desc' && category && isAttackWeaponCategory(category)) {
    sort = { pdps: 'desc' };
  } else if (filters.sort === 'edps_desc' && category && isAttackWeaponCategory(category)) {
    sort = { edps: 'desc' };
  } else if (filters.sort === 'dps_desc' && category && isAttackWeaponCategory(category)) {
    sort = { dps: 'desc' };
  } else {
    sort = hasWeightedFilters ? { 'statgroup.0': 'desc' } : { price: 'asc' };
  }

  const cleanBaseType = (baseType ?? '').trim();
  const shouldEmitBaseType =
    cleanBaseType.length > 0 && (!isUniqueQuery || !/[:{}]/.test(cleanBaseType));

  const rawPayload: Poe2TradePayload = {
    query: {
      status: {
        option: filters.status,
      },
      ...(cleanUniqueName ? { name: cleanUniqueName } : {}),
      ...(shouldEmitBaseType ? { type: cleanBaseType } : {}),
      stats,
      filters: queryFilters,
    },
    sort,
  };

  return sanitizeTradePayload(rawPayload, {
    allowSignedWeights: effectiveAllowSignedWeights,
    validRuneStatIds,
  });
}

export interface SanitizeTradePayloadOptions {
  allowSignedWeights?: boolean;
  validRuneStatIds?: ReadonlySet<string>;
}

function roundTradeWeight(w: number): number {
  const rounded = Math.round(w * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Single deterministic final gate run on every PoE 2 Trade payload before URL encoding
 * or JSON preview rendering:
 * - Strips any `NaN`, `Infinity`, `-Infinity`, `undefined`, or empty `{}` filter objects.
 * - Deduplicates `stat_id` within every `weight`, `not`, `and`, and `count` group.
 * - Ensures `query.type` in Unique mode never contains `:`, `{`, or `}`.
 * - Ensures all `weight` values are cleanly rounded finite non-zero numbers.
 * - Ensures `rune_sockets` never has `min > max`.
 * - When `validRuneStatIds` is provided, strips any `rune.*` ID in `not` groups not in loaded `tradeStats`.
 */
export function sanitizeTradePayload(
  payload: Poe2TradePayload,
  options?: SanitizeTradePayloadOptions
): Poe2TradePayload {
  const allowSignedWeights = Boolean(options?.allowSignedWeights);
  const validRuneStatIds = options?.validRuneStatIds;

  const isUniqueQuery =
    Boolean(payload.query.name?.trim()) ||
    payload.query.filters?.type_filters?.filters?.rarity?.option === 'unique';

  // 1. Sanitize stat groups
  const sanitizedStats: TradeStatGroup[] = [];
  for (const group of payload.query.stats ?? []) {
    if (!group || !Array.isArray(group.filters) || group.filters.length === 0) continue;

    if (group.type === 'weight') {
      const seen = new Set<string>();
      const cleanFilters: TradeStatGroup['filters'] = [];
      for (const f of group.filters) {
        const id = typeof f?.id === 'string' ? f.id.trim() : '';
        const rawW = f?.value?.weight;
        if (!id || seen.has(id) || typeof rawW !== 'number' || !Number.isFinite(rawW)) continue;
        const w = roundTradeWeight(rawW);
        if (allowSignedWeights ? w === 0 : w <= 0) continue;
        seen.add(id);
        cleanFilters.push({ id, value: { weight: w } });
      }
      if (cleanFilters.length === 0) continue;

      const rawMin = group.value?.min;
      const keepMin =
        typeof rawMin === 'number' &&
        Number.isFinite(rawMin) &&
        (allowSignedWeights ? true : rawMin > 0);
      sanitizedStats.push({
        type: 'weight',
        ...(keepMin ? { value: { min: Math.round(rawMin! * 10) / 10 } } : {}),
        filters: cleanFilters,
      });
    } else if (group.type === 'not') {
      const seen = new Set<string>();
      const cleanFilters: TradeStatGroup['filters'] = [];
      for (const f of group.filters) {
        const id = typeof f?.id === 'string' ? f.id.trim() : '';
        if (!id || seen.has(id)) continue;
        if (validRuneStatIds && id.startsWith('rune.') && !validRuneStatIds.has(id)) {
          continue;
        }
        seen.add(id);
        cleanFilters.push({ id });
      }
      if (cleanFilters.length === 0) continue;
      sanitizedStats.push({ type: 'not', filters: cleanFilters });
    } else if (group.type === 'and' || group.type === 'count') {
      const seen = new Set<string>();
      const cleanFilters: TradeStatGroup['filters'] = [];
      for (const f of group.filters) {
        const id = typeof f?.id === 'string' ? f.id.trim() : '';
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const minVal =
          typeof f.value?.min === 'number' && Number.isFinite(f.value.min)
            ? f.value.min
            : undefined;
        const maxVal =
          typeof f.value?.max === 'number' && Number.isFinite(f.value.max)
            ? f.value.max
            : undefined;
        // Guard impossible min > max on a single stat filter
        const safeMax =
          minVal !== undefined && maxVal !== undefined && minVal > maxVal ? undefined : maxVal;
        if (minVal !== undefined || safeMax !== undefined) {
          cleanFilters.push({
            id,
            value: {
              ...(minVal !== undefined ? { min: minVal } : {}),
              ...(safeMax !== undefined ? { max: safeMax } : {}),
            },
          });
        } else {
          cleanFilters.push({ id });
        }
      }
      if (cleanFilters.length === 0) continue;
      if (group.type === 'count') {
        const rawMin = group.value?.min;
        const safeMin =
          typeof rawMin === 'number' && Number.isFinite(rawMin)
            ? Math.max(1, Math.min(cleanFilters.length, Math.floor(rawMin)))
            : 1;
        sanitizedStats.push({
          type: 'count',
          value: { min: safeMin },
          filters: cleanFilters,
        });
      } else {
        sanitizedStats.push({ type: 'and', filters: cleanFilters });
      }
    }
  }

  // 2. Sanitize filters (strip NaN/Infinity/empty objects, validate rune_sockets min <= max)
  const rawFilters = payload.query.filters ?? { type_filters: { filters: {} } };
  const cleanTypeFilters: NonNullable<Poe2TradePayload['query']['filters']['type_filters']>['filters'] = {};
  if (rawFilters.type_filters?.filters?.category?.option?.trim()) {
    cleanTypeFilters.category = {
      option: rawFilters.type_filters.filters.category.option.trim(),
    };
  }
  if (rawFilters.type_filters?.filters?.rarity?.option) {
    cleanTypeFilters.rarity = {
      option: rawFilters.type_filters.filters.rarity.option,
    };
  }

  const sanitizedFilters: Poe2TradePayload['query']['filters'] = {
    type_filters: {
      filters: cleanTypeFilters,
    },
  };

  const price = rawFilters.trade_filters?.filters?.price;
  if (price && typeof price.max === 'number' && Number.isFinite(price.max) && price.max > 0) {
    const rawOpt = typeof price.option === 'string' ? price.option.trim() : '';
    const cleanOpt =
      rawOpt && rawOpt !== 'relative'
        ? (rawOpt as Exclude<QuickTradeFilters['currency'], ''>)
        : undefined;
    sanitizedFilters.trade_filters = {
      filters: {
        price: {
          max: price.max,
          ...(cleanOpt ? { option: cleanOpt } : {}),
        },
      },
    };
  }

  const corrupted = rawFilters.misc_filters?.filters?.corrupted;
  if (corrupted && (corrupted.option === 'true' || corrupted.option === 'false')) {
    sanitizedFilters.misc_filters = {
      filters: {
        corrupted: { option: corrupted.option },
      },
    };
  }

  const rawEquip = rawFilters.equipment_filters?.filters;
  if (rawEquip && typeof rawEquip === 'object') {
    const cleanEquip: NonNullable<Poe2TradePayload['query']['filters']['equipment_filters']>['filters'] = {};
    const numericRangeKeys = ['dps', 'pdps', 'edps', 'ar', 'ev', 'es'] as const;
    for (const key of numericRangeKeys) {
      const entry = rawEquip[key];
      if (!entry || typeof entry !== 'object') continue;
      const minVal =
        typeof entry.min === 'number' && Number.isFinite(entry.min) && entry.min > 0
          ? entry.min
          : undefined;
      const maxVal =
        typeof entry.max === 'number' && Number.isFinite(entry.max) && entry.max > 0
          ? entry.max
          : undefined;
      const safeMax =
        minVal !== undefined && maxVal !== undefined && minVal > maxVal ? undefined : maxVal;
      if (minVal !== undefined || safeMax !== undefined) {
        cleanEquip[key] = {
          ...(minVal !== undefined ? { min: minVal } : {}),
          ...(safeMax !== undefined ? { max: safeMax } : {}),
        };
      }
    }
    const spiritMin = rawEquip.spirit?.min;
    if (typeof spiritMin === 'number' && Number.isFinite(spiritMin) && spiritMin > 0) {
      cleanEquip.spirit = { min: spiritMin };
    }
    const rs = rawEquip.rune_sockets;
    if (rs && typeof rs === 'object') {
      const rMin =
        typeof rs.min === 'number' && Number.isFinite(rs.min) && rs.min >= 0 && rs.min <= 6
          ? Math.floor(rs.min)
          : undefined;
      const rMax =
        typeof rs.max === 'number' && Number.isFinite(rs.max) && rs.max >= 0 && rs.max <= 6
          ? Math.floor(rs.max)
          : undefined;
      const safeMax = rMin !== undefined && rMax !== undefined && rMin > rMax ? undefined : rMax;
      if (rMin !== undefined || safeMax !== undefined) {
        cleanEquip.rune_sockets = {
          ...(rMin !== undefined ? { min: rMin } : {}),
          ...(safeMax !== undefined ? { max: safeMax } : {}),
        };
      }
    }
    if (Object.keys(cleanEquip).length > 0) {
      sanitizedFilters.equipment_filters = { filters: cleanEquip };
    }
  }

  const rawReq = rawFilters.req_filters?.filters;
  if (rawReq && typeof rawReq === 'object') {
    const cleanReq: NonNullable<Poe2TradePayload['query']['filters']['req_filters']>['filters'] = {};
    for (const key of ['lvl', 'str', 'dex', 'int'] as const) {
      const val = rawReq[key]?.max;
      if (typeof val === 'number' && Number.isFinite(val) && val >= 1) {
        cleanReq[key] = { max: Math.floor(val) };
      }
    }
    if (Object.keys(cleanReq).length > 0) {
      sanitizedFilters.req_filters = { filters: cleanReq };
    }
  }

  const rawMap = rawFilters.map_filters?.filters;
  if (rawMap && typeof rawMap === 'object') {
    const cleanMap: NonNullable<Poe2TradePayload['query']['filters']['map_filters']>['filters'] = {};
    const tier = rawMap.map_tier;
    if (tier && typeof tier === 'object') {
      const tMin =
        typeof tier.min === 'number' && Number.isFinite(tier.min) && tier.min >= 1 && tier.min <= 16
          ? Math.floor(tier.min)
          : undefined;
      const tMax =
        typeof tier.max === 'number' && Number.isFinite(tier.max) && tier.max >= 1 && tier.max <= 16
          ? Math.floor(tier.max)
          : undefined;
      const safeMax = tMin !== undefined && tMax !== undefined && tMin > tMax ? undefined : tMax;
      if (tMin !== undefined || safeMax !== undefined) {
        cleanMap.map_tier = {
          ...(tMin !== undefined ? { min: tMin } : {}),
          ...(safeMax !== undefined ? { max: safeMax } : {}),
        };
      }
    }
    for (const key of [
      'map_bonus',
      'map_packsize',
      'map_iir',
      'map_rare_monsters',
      'map_magic_monsters',
    ] as const) {
      const entry = rawMap[key];
      if (!entry || typeof entry !== 'object') continue;
      const minVal =
        typeof entry.min === 'number' && Number.isFinite(entry.min) && entry.min > 0
          ? Math.floor(entry.min)
          : undefined;
      const maxVal =
        typeof entry.max === 'number' && Number.isFinite(entry.max) && entry.max > 0
          ? Math.floor(entry.max)
          : undefined;
      const safeMax =
        minVal !== undefined && maxVal !== undefined && minVal > maxVal ? undefined : maxVal;
      if (minVal !== undefined || safeMax !== undefined) {
        cleanMap[key] = {
          ...(minVal !== undefined ? { min: minVal } : {}),
          ...(safeMax !== undefined ? { max: safeMax } : {}),
        };
      }
    }
    const rev = rawMap.map_revives;
    if (rev && typeof rev === 'object') {
      const rMin =
        typeof rev.min === 'number' && Number.isFinite(rev.min) && rev.min >= 1 && rev.min <= 6
          ? Math.floor(rev.min)
          : undefined;
      const rMax =
        typeof rev.max === 'number' && Number.isFinite(rev.max) && rev.max >= 1 && rev.max <= 6
          ? Math.floor(rev.max)
          : undefined;
      const safeMax = rMin !== undefined && rMax !== undefined && rMin > rMax ? undefined : rMax;
      if (rMin !== undefined || safeMax !== undefined) {
        cleanMap.map_revives = {
          ...(rMin !== undefined ? { min: rMin } : {}),
          ...(safeMax !== undefined ? { max: safeMax } : {}),
        };
      }
    }
    if (Object.keys(cleanMap).length > 0) {
      sanitizedFilters.map_filters = { filters: cleanMap };
    }
  }

  // 3. Sanitize Unique name & type (never emit `:`, `{`, or `}` in Unique `query.type`)
  const cleanName = typeof payload.query.name === 'string' ? payload.query.name.trim() : '';
  const rawType = typeof payload.query.type === 'string' ? payload.query.type.trim() : '';
  const cleanType =
    rawType.length > 0 && (!isUniqueQuery || !/[:{}]/.test(rawType)) ? rawType : '';

  // 4. Ensure sort `statgroup.0` only appears when stats[0] is actually a weight group
  const hasLeadWeightGroup = sanitizedStats.length > 0 && sanitizedStats[0].type === 'weight';
  let sanitizedSort: Poe2TradePayload['sort'] = payload.sort;
  if ('statgroup.0' in sanitizedSort && !hasLeadWeightGroup) {
    sanitizedSort = { price: 'asc' };
  }

  return {
    query: {
      status: {
        option: payload.query.status?.option ?? 'available',
      },
      ...(cleanName ? { name: cleanName } : {}),
      ...(cleanType ? { type: cleanType } : {}),
      stats: sanitizedStats,
      filters: sanitizedFilters,
    },
    sort: sanitizedSort,
  };
}

/**
 * Generates the official PoE 2 Trade direct search URL.
 */
export function buildTradeUrl(league: string, payload: Poe2TradePayload): string {
  const cleanLeague = league.trim() || 'Standard';
  const encodedLeague = encodeURIComponent(cleanLeague);
  const encodedPayload = encodeURIComponent(JSON.stringify(payload));
  return `https://www.pathofexile.com/trade2/search/poe2/${encodedLeague}?q=${encodedPayload}`;
}

/**
 * Dynamically substitutes the currently selected league into any saved PoE 2 Trade search URL
 * while preserving the encoded `?q=...` query payload intact.
 */
export function replaceTradeUrlLeague(tradeUrl: string, activeLeague: string): string {
  const cleanLeague = activeLeague.trim() || 'Standard';
  const encodedLeague = encodeURIComponent(cleanLeague);
  if (!tradeUrl) {
    return `https://www.pathofexile.com/trade2/search/poe2/${encodedLeague}`;
  }
  return tradeUrl.replace(
    /(\/trade2\/search\/poe2\/)([^?/#]+)/i,
    `$1${encodedLeague}`
  );
}
