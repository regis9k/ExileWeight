import {
  hasEquipmentSpiritFilter,
  isArmourDefenseCategory,
  isAttackWeaponCategory,
  isSocketableCategory,
  resolveTradeCategorySlug,
} from '../data/categories';
import {
  ItemCategoryMeta,
  Poe2TradePayload,
  QuickTradeFilters,
  TradeCategoryOption,
  TradeStatGroup,
} from '../types/poe2';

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
  category: ItemCategoryMeta;
  uniqueName?: string;
  baseType?: string;
  allowSignedWeights?: boolean;
  weightedFilters: WeightedFilterEntry[];
  requiredFilters?: RequiredFilterEntry[];
  notFilters?: NotFilterEntry[];
  countGroups?: CountStatGroupInput[];
  extraStatGroups?: TradeStatGroup[];
  minWeightSum: number | undefined;
  filters: QuickTradeFilters;
  emptyPrefixStatId?: string;
  emptySuffixStatId?: string;
  tradeCategories?: TradeCategoryOption[];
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
    weightedFilters,
    requiredFilters = [],
    notFilters = [],
    countGroups = [],
    extraStatGroups = [],
    minWeightSum,
    filters,
    emptyPrefixStatId,
    emptySuffixStatId,
    tradeCategories,
  } = input;

  const cleanUniqueName = (uniqueName ?? '').trim();
  const isUniqueQuery = cleanUniqueName.length > 0;

  // Deduplicate by stat_id so the same Trade stat is never sent twice in Weighted Sum
  const deduplicatedFilters = new Map<string, number>();
  for (const wf of weightedFilters) {
    if (!wf.statId || !Number.isFinite(wf.weight)) continue;
    if (allowSignedWeights) {
      if (wf.weight === 0) continue;
    } else if (wf.weight <= 0) {
      continue;
    }
    const prev = deduplicatedFilters.get(wf.statId);
    if (prev !== undefined) {
      const summed = Math.round((prev + wf.weight) * 1000) / 1000;
      if (summed === 0) {
        deduplicatedFilters.delete(wf.statId);
      } else {
        deduplicatedFilters.set(wf.statId, summed);
      }
    } else {
      deduplicatedFilters.set(wf.statId, Math.round(wf.weight * 1000) / 1000);
    }
  }

  const hasWeightedFilters = deduplicatedFilters.size > 0;
  const stats: TradeStatGroup[] = [];

  if (hasWeightedFilters) {
    const emitMin =
      minWeightSum !== undefined &&
      Number.isFinite(minWeightSum) &&
      (allowSignedWeights ? true : minWeightSum > 0);
    const weightGroup: TradeStatGroup = {
      type: 'weight',
      ...(emitMin ? { value: { min: minWeightSum } } : {}),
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

  if (deduplicatedAnd.size > 0) {
    stats.push({
      type: 'and',
      filters: Array.from(deduplicatedAnd.entries()).map(([statId, bounds]) => {
        const hasMin = bounds.min !== undefined;
        const hasMax = bounds.max !== undefined;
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
            category: {
              option: resolveTradeCategorySlug(category, tradeCategories),
            },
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

  // Max price filter
  const parsedMaxPrice = Number(filters.maxPrice.trim());
  if (filters.maxPrice.trim() !== '' && Number.isFinite(parsedMaxPrice) && parsedMaxPrice > 0) {
    queryFilters.trade_filters = {
      filters: {
        price: {
          max: parsedMaxPrice,
          option: filters.currency,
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

  if (isAttackWeaponCategory(category)) {
    const rawDps = (filters.minDps ?? '').trim();
    const rawPdps = (filters.minPdps ?? '').trim();
    const rawEdps = (filters.minEdps ?? '').trim();
    const dps = Number(rawDps);
    const pdps = Number(rawPdps);
    const edps = Number(rawEdps);

    if (rawDps !== '' && Number.isFinite(dps) && dps > 0) {
      equipFilters.dps = { min: dps };
    }
    if (rawPdps !== '' && Number.isFinite(pdps) && pdps > 0) {
      equipFilters.pdps = { min: pdps };
    }
    if (rawEdps !== '' && Number.isFinite(edps) && edps > 0) {
      equipFilters.edps = { min: edps };
    }
  } else if (isArmourDefenseCategory(category)) {
    const rawAr = (filters.minArmour ?? '').trim();
    const rawEv = (filters.minEvasion ?? '').trim();
    const rawEs = (filters.minEnergyShield ?? '').trim();
    const ar = Number(rawAr);
    const ev = Number(rawEv);
    const es = Number(rawEs);

    if (rawAr !== '' && Number.isFinite(ar) && ar > 0) {
      equipFilters.ar = { min: ar };
    }
    if (rawEv !== '' && Number.isFinite(ev) && ev > 0) {
      equipFilters.ev = { min: ev };
    }
    if (rawEs !== '' && Number.isFinite(es) && es > 0) {
      equipFilters.es = { min: es };
    }
  }

  if (hasEquipmentSpiritFilter(category)) {
    const rawSpirit = (filters.minSpirit ?? '').trim();
    const spirit = Number(rawSpirit);
    if (rawSpirit !== '' && Number.isFinite(spirit) && spirit > 0) {
      equipFilters.spirit = { min: spirit };
    }
  }

  if (isSocketableCategory(category)) {
    const minSockets = parseNonNegativeIntFilter(filters.minSockets, 6);
    const maxSockets = parseNonNegativeIntFilter(filters.maxSockets, 6);
    if (minSockets !== null || maxSockets !== null) {
      equipFilters.rune_sockets = {
        ...(minSockets !== null ? { min: minSockets } : {}),
        ...(maxSockets !== null ? { max: maxSockets } : {}),
      };
    }
  }

  if (Object.keys(equipFilters).length > 0) {
    queryFilters.equipment_filters = {
      filters: equipFilters,
    };
  }

  // Requirements (Max) filters — strictly emitted via req_filters (never ilvl in type_filters)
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

  // Resolve PoE 2 Trade API sort order (equipment sorts work even without weighted filters;
  // statgroup.0 requires a Weighted Sum group at stats[0], otherwise falls back to price)
  let sort: Poe2TradePayload['sort'];
  if (filters.sort === 'price_asc') {
    sort = { price: 'asc' };
  } else if (filters.sort === 'ar_desc' && isArmourDefenseCategory(category)) {
    sort = { ar: 'desc' };
  } else if (filters.sort === 'ev_desc' && isArmourDefenseCategory(category)) {
    sort = { ev: 'desc' };
  } else if (filters.sort === 'es_desc' && isArmourDefenseCategory(category)) {
    sort = { es: 'desc' };
  } else if (filters.sort === 'pdps_desc' && isAttackWeaponCategory(category)) {
    sort = { pdps: 'desc' };
  } else if (filters.sort === 'edps_desc' && isAttackWeaponCategory(category)) {
    sort = { edps: 'desc' };
  } else if (filters.sort === 'dps_desc' && isAttackWeaponCategory(category)) {
    sort = { dps: 'desc' };
  } else {
    sort = hasWeightedFilters ? { 'statgroup.0': 'desc' } : { price: 'asc' };
  }

  const cleanBaseType = (baseType ?? '').trim();
  const shouldEmitBaseType =
    cleanBaseType.length > 0 && (!isUniqueQuery || !/[:{}]/.test(cleanBaseType));

  return {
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
