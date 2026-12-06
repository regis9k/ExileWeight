import {
  BaseItemEntry,
  ModDefinition,
  PseudoModKind,
  PseudoStatComponent,
  TradeStatEntry,
  TradeStatGroup,
} from '../types/poe2';
import { normalizeStatTemplate, stripLocalSuffix } from './statMatcher';
import { RequiredFilterEntry, WeightedFilterEntry } from './tradeUrlBuilder';
import { calculateFinalWeight, computeModRollSummary, formatNumberCompact } from './weightCalculator';

export type PseudoResistanceKind = 'total_ele_res' | 'total_all_res';

export const PSEUDO_MOD_ORDER: PseudoModKind[] = [
  'total_ele_res',
  'total_all_res',
  'total_attributes',
  'total_strength',
  'total_dexterity',
  'total_intelligence',
  'total_max_life',
  'total_max_mana',
  'total_rarity',
  'total_spirit',
  'total_ele_attack_dmg',
  'total_extra_ele_dmg',
];

const ALLOWED_PSEUDO_STAT_TYPES = new Set(['explicit', 'implicit', 'desecrated']);

// --- Resistance Templates ---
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
const ALL_RES_INCLUDING_CHAOS_TEMPLATES = new Set([
  '#% to all resistances',
  '#% to all elemental and chaos resistances',
]);

// --- Attribute Templates ---
const STR_TEMPLATE = '# to strength';
const DEX_TEMPLATE = '# to dexterity';
const INT_TEMPLATE = '# to intelligence';
const DUAL_STR_DEX_TEMPLATES = new Set([
  '# to strength and dexterity',
  '# to dexterity and strength',
]);
const DUAL_STR_INT_TEMPLATES = new Set([
  '# to strength and intelligence',
  '# to intelligence and strength',
]);
const DUAL_DEX_INT_TEMPLATES = new Set([
  '# to dexterity and intelligence',
  '# to intelligence and dexterity',
]);
const ALL_ATTR_TEMPLATES = new Set(['# to all attributes']);

// --- Life / Mana / Rarity / Spirit Templates ---
const FLAT_LIFE_TEMPLATE = '# to maximum life';
const FLAT_MANA_TEMPLATE = '# to maximum mana';
const RARITY_TEMPLATE = '#% increased rarity of items found';
const FLAT_SPIRIT_TEMPLATE = '# to spirit';

// --- Elemental Attack Damage Templates ---
const LOCAL_ELE_DMG_TEMPLATES = new Set([
  'adds # to # fire damage',
  'adds # to # cold damage',
  'adds # to # lightning damage',
]);
const GLOBAL_ELE_ATTACK_DMG_TEMPLATES = new Set([
  'adds # to # fire damage to attacks',
  'adds # to # cold damage to attacks',
  'adds # to # lightning damage to attacks',
]);

// --- Gain Extra Elemental Damage Templates ---
const EXTRA_ELE_DMG_TEMPLATES = new Set([
  'gain #% of damage as extra fire damage',
  'gain #% of damage as extra cold damage',
  'gain #% of damage as extra lightning damage',
]);

// Verified canonical PoE 2 Trade stat hashes used as tie-breakers when multiple Trade entries
// share an identical normalized template within the same pool (`explicit.` / `implicit.` / `desecrated.`).
const PREFERRED_STAT_HASHES: Record<string, string[]> = {
  [FLAT_LIFE_TEMPLATE]: ['stat_3299347043'],
  [FLAT_MANA_TEMPLATE]: ['stat_1050105434'],
  [STR_TEMPLATE]: ['stat_4080418644'],
  [DEX_TEMPLATE]: ['stat_3261801346'],
  [INT_TEMPLATE]: ['stat_328541901'],
  [RARITY_TEMPLATE]: ['stat_3917489142'],
  [FLAT_SPIRIT_TEMPLATE]: ['stat_3981240776'],
  'adds # to # fire damage::local': ['stat_709508406'],
  'adds # to # cold damage::local': ['stat_1037193709'],
  'adds # to # lightning damage::local': ['stat_3336890334'],
  'adds # to # fire damage to attacks': ['stat_1573130764'],
  'adds # to # cold damage to attacks': ['stat_4067062424'],
  'adds # to # lightning damage to attacks': ['stat_1754445556'],
};

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function getNormalizedModText(text: string): string {
  return stripLocalSuffix(normalizeStatTemplate(text));
}

function getSignAgnosticModText(text: string): string {
  return getNormalizedModText(text).replace(/\+#/g, '#');
}

function getEntryType(entry: TradeStatEntry): string {
  if (entry.type && entry.type.trim()) return entry.type.trim().toLowerCase();
  return entry.id.includes('.') ? entry.id.split('.')[0].toLowerCase() : 'explicit';
}

function getEntryHash(statId: string): string {
  const dot = statId.indexOf('.');
  return dot >= 0 ? statId.slice(dot + 1) : statId;
}

function isLocalEntryText(entry: TradeStatEntry): boolean {
  const all = [entry.text, ...(entry.aliases ?? [])];
  return all.some((t) => /\(local\)/i.test(t));
}

function getEntryNormalizedTemplates(entry: TradeStatEntry): string[] {
  const raw = [entry.text, ...(entry.aliases ?? [])];
  return raw.map((t) => stripLocalSuffix(normalizeStatTemplate(t)));
}

function getEntrySignAgnosticTemplates(entry: TradeStatEntry): string[] {
  return getEntryNormalizedTemplates(entry).map((t) => t.replace(/\+#/g, '#'));
}

/**
 * Normalizes a concrete base implicit line (e.g. `+(20-30) to maximum Life`, `+(15-20) to Spirit`,
 * `+(10-15) to Strength and Intelligence`) into a sign-agnostic `#` template for availability checks.
 */
function normalizeImplicitLineToTemplate(line: string): { template: string; maxVal: number } {
  const numbers: number[] = [];
  let working = line.trim();
  // Replace parenthesized ranges like `(20-30)` or `(7–13)` with `#`
  working = working.replace(
    /\(\s*([+-]?\d+(?:\.\d+)?)\s*[-–—]\s*([+-]?\d+(?:\.\d+)?)\s*\)/g,
    (_m, _a: string, b: string) => {
      const nb = Math.abs(Number(b));
      if (Number.isFinite(nb)) numbers.push(nb);
      return '#';
    }
  );
  // Replace remaining standalone numbers with `#`
  working = working.replace(/([+-]?)(\d+(?:\.\d+)?)/g, (_m, _s: string, num: string) => {
    const n = Math.abs(Number(num));
    if (Number.isFinite(n)) numbers.push(n);
    return '#';
  });
  const tpl = stripLocalSuffix(normalizeStatTemplate(working)).replace(/\+#/g, '#');
  const maxVal = numbers.length > 0 ? Math.max(...numbers) : 0;
  return { template: tpl, maxVal };
}

/**
 * Selects up to one canonical TradeStatEntry per pool type (`explicit`, `implicit`, `desecrated`)
 * for each exact sign-agnostic template in `templates`, using verified hashes and category-resolved
 * Trade stat IDs to avoid duplicate or wrong-scope IDs.
 */
function resolveCanonicalEntriesByTemplates(params: {
  tradeStats: TradeStatEntry[];
  templates: Iterable<string>;
  localMode?: 'any' | 'prefer_local' | 'prefer_global';
  hintHashes?: Set<string>;
}): TradeStatEntry[] {
  const { tradeStats, templates, localMode = 'prefer_global', hintHashes } = params;
  const tplList = Array.from(templates);
  const pickedById = new Map<string, TradeStatEntry>();

  for (const tpl of tplList) {
    const byPoolType = new Map<string, TradeStatEntry[]>();
    for (const entry of tradeStats) {
      const poolType = getEntryType(entry);
      if (!ALLOWED_PSEUDO_STAT_TYPES.has(poolType)) continue;
      if (!getEntrySignAgnosticTemplates(entry).includes(tpl)) continue;
      const list = byPoolType.get(poolType);
      if (list) list.push(entry);
      else byPoolType.set(poolType, [entry]);
    }

    const prefKey = localMode === 'prefer_local' ? `${tpl}::local` : tpl;
    const preferredHashes = PREFERRED_STAT_HASHES[prefKey] ?? PREFERRED_STAT_HASHES[tpl] ?? [];

    for (const [, candidates] of byPoolType.entries()) {
      if (candidates.length === 0) continue;
      if (candidates.length === 1) {
        const only = candidates[0];
        // If prefer_global and the ONLY candidate is explicitly marked (Local), still check if localMode disallows it
        if (localMode === 'prefer_local' || !isLocalEntryText(only) || preferredHashes.includes(getEntryHash(only.id))) {
          pickedById.set(only.id, only);
        }
        continue;
      }

      // Rank candidates deterministically
      const ranked = [...candidates].sort((a, b) => {
        const hashA = getEntryHash(a.id);
        const hashB = getEntryHash(b.id);
        const prefA = preferredHashes.includes(hashA) ? 100 : 0;
        const prefB = preferredHashes.includes(hashB) ? 100 : 0;
        if (prefA !== prefB) return prefB - prefA;

        const hintA = hintHashes?.has(hashA) ? 50 : 0;
        const hintB = hintHashes?.has(hashB) ? 50 : 0;
        if (hintA !== hintB) return hintB - hintA;

        const localA = isLocalEntryText(a);
        const localB = isLocalEntryText(b);
        if (localMode === 'prefer_local' && localA !== localB) return localA ? -1 : 1;
        if (localMode === 'prefer_global' && localA !== localB) return localA ? 1 : -1;

        return a.id.localeCompare(b.id);
      });

      const best = ranked[0];
      if (best) pickedById.set(best.id, best);
    }
  }

  return Array.from(pickedById.values());
}

function mergeComponents(components: PseudoStatComponent[]): PseudoStatComponent[] {
  const byId = new Map<string, PseudoStatComponent>();
  for (const comp of components) {
    if (!comp.statId) continue;
    const prev = byId.get(comp.statId);
    if (!prev) {
      byId.set(comp.statId, { ...comp });
    } else {
      byId.set(comp.statId, {
        statId: comp.statId,
        primaryFactor: Math.max(prev.primaryFactor, comp.primaryFactor),
        chaosFactor:
          prev.chaosFactor !== undefined || comp.chaosFactor !== undefined
            ? Math.max(prev.chaosFactor ?? 0, comp.chaosFactor ?? 0)
            : undefined,
        rawReqFactor: Math.max(prev.rawReqFactor, comp.rawReqFactor),
      });
    }
  }
  return Array.from(byId.values());
}

/**
 * Classifies whether a non-pseudo mod represents an individual Elemental or Chaos resistance stat.
 */
export function classifyIndividualResistanceMod(
  mod: ModDefinition
): 'ele' | 'chaos' | 'both' | null {
  if (mod.isPseudo) return null;
  const norm = getSignAgnosticModText(mod.text);
  if (
    SINGLE_ELE_RES_TEMPLATES.has(norm) ||
    norm === ALL_ELE_RES_TEMPLATE ||
    DUAL_ELE_RES_TEMPLATES.has(norm)
  ) {
    return 'ele';
  }
  if (norm === CHAOS_RES_TEMPLATE) {
    return 'chaos';
  }
  if (ELE_CHAOS_RES_TEMPLATES.has(norm) || ALL_RES_INCLUDING_CHAOS_TEMPLATES.has(norm)) {
    return 'both';
  }
  return null;
}

function findNativePseudoEntry(
  tradeStats: TradeStatEntry[],
  templates: string[]
): TradeStatEntry | undefined {
  return tradeStats.find(
    (entry) =>
      getEntryType(entry) === 'pseudo' &&
      getEntrySignAgnosticTemplates(entry).some((tpl) => templates.includes(tpl))
  );
}

/**
 * Builds the exact list of `PseudoStatComponent`s for a given `PseudoModKind`.
 */
function buildComponentsForPseudoKind(params: {
  pseudoKind: PseudoModKind;
  tradeStats: TradeStatEntry[];
  isLocalWeapon?: boolean;
  hintHashes?: Set<string>;
}): PseudoStatComponent[] {
  const { pseudoKind, tradeStats, isLocalWeapon = false, hintHashes } = params;
  const components: PseudoStatComponent[] = [];

  const pushEntries = (
    entries: TradeStatEntry[],
    primaryFactor: number,
    rawReqFactor: number,
    chaosFactor?: number
  ) => {
    for (const entry of entries) {
      components.push({
        statId: entry.id,
        primaryFactor,
        ...(chaosFactor !== undefined ? { chaosFactor } : {}),
        rawReqFactor,
      });
    }
  };

  switch (pseudoKind) {
    case 'total_ele_res': {
      const pseudoEle = findNativePseudoEntry(tradeStats, [
        '#% total elemental resistance',
        '#% total to elemental resistance',
        '#% total elemental resistances',
      ]);
      if (pseudoEle) {
        pushEntries([pseudoEle], 1, 1);
      } else {
        for (const entry of tradeStats) {
          if (!ALLOWED_PSEUDO_STAT_TYPES.has(getEntryType(entry))) continue;
          const templates = getEntrySignAgnosticTemplates(entry);
          if (templates.some((t) => SINGLE_ELE_RES_TEMPLATES.has(t))) {
            pushEntries([entry], 1, 1);
          } else if (templates.some((t) => DUAL_ELE_RES_TEMPLATES.has(t))) {
            pushEntries([entry], 2, 2);
          } else if (templates.some((t) => t === ALL_ELE_RES_TEMPLATE)) {
            pushEntries([entry], 3, 3);
          } else if (templates.some((t) => ELE_CHAOS_RES_TEMPLATES.has(t))) {
            pushEntries([entry], 1, 1);
          } else if (templates.some((t) => ALL_RES_INCLUDING_CHAOS_TEMPLATES.has(t))) {
            pushEntries([entry], 3, 3);
          }
        }
      }
      break;
    }

    case 'total_all_res': {
      const pseudoEle = findNativePseudoEntry(tradeStats, [
        '#% total elemental resistance',
        '#% total to elemental resistance',
        '#% total elemental resistances',
      ]);
      const pseudoChaos = findNativePseudoEntry(tradeStats, [
        '#% total chaos resistance',
        '#% total to chaos resistance',
      ]);

      if (pseudoEle) {
        pushEntries([pseudoEle], 1, 1);
      } else {
        for (const entry of tradeStats) {
          if (!ALLOWED_PSEUDO_STAT_TYPES.has(getEntryType(entry))) continue;
          const templates = getEntrySignAgnosticTemplates(entry);
          if (templates.some((t) => SINGLE_ELE_RES_TEMPLATES.has(t))) {
            pushEntries([entry], 1, 1);
          } else if (templates.some((t) => DUAL_ELE_RES_TEMPLATES.has(t))) {
            pushEntries([entry], 2, 2);
          } else if (templates.some((t) => t === ALL_ELE_RES_TEMPLATE)) {
            pushEntries([entry], 3, 3);
          }
        }
      }

      if (pseudoChaos) {
        pushEntries([pseudoChaos], 0, 1, 1);
      } else {
        for (const entry of tradeStats) {
          if (!ALLOWED_PSEUDO_STAT_TYPES.has(getEntryType(entry))) continue;
          const templates = getEntrySignAgnosticTemplates(entry);
          if (templates.some((t) => t === CHAOS_RES_TEMPLATE)) {
            pushEntries([entry], 0, 1, 1);
          } else if (templates.some((t) => ELE_CHAOS_RES_TEMPLATES.has(t))) {
            pushEntries([entry], 1, 2, 1);
          } else if (templates.some((t) => ALL_RES_INCLUDING_CHAOS_TEMPLATES.has(t))) {
            pushEntries([entry], 3, 4, 1);
          }
        }
      }
      break;
    }

    case 'total_attributes': {
      pushEntries(
        resolveCanonicalEntriesByTemplates({
          tradeStats,
          templates: [STR_TEMPLATE, DEX_TEMPLATE, INT_TEMPLATE],
          hintHashes,
        }),
        1,
        1
      );
      pushEntries(
        resolveCanonicalEntriesByTemplates({
          tradeStats,
          templates: [
            ...DUAL_STR_DEX_TEMPLATES,
            ...DUAL_STR_INT_TEMPLATES,
            ...DUAL_DEX_INT_TEMPLATES,
          ],
          hintHashes,
        }),
        2,
        2
      );
      pushEntries(
        resolveCanonicalEntriesByTemplates({
          tradeStats,
          templates: ALL_ATTR_TEMPLATES,
          hintHashes,
        }),
        3,
        3
      );
      break;
    }

    case 'total_strength': {
      pushEntries(
        resolveCanonicalEntriesByTemplates({
          tradeStats,
          templates: [
            STR_TEMPLATE,
            ...DUAL_STR_DEX_TEMPLATES,
            ...DUAL_STR_INT_TEMPLATES,
            ...ALL_ATTR_TEMPLATES,
          ],
          hintHashes,
        }),
        1,
        1
      );
      break;
    }

    case 'total_dexterity': {
      pushEntries(
        resolveCanonicalEntriesByTemplates({
          tradeStats,
          templates: [
            DEX_TEMPLATE,
            ...DUAL_STR_DEX_TEMPLATES,
            ...DUAL_DEX_INT_TEMPLATES,
            ...ALL_ATTR_TEMPLATES,
          ],
          hintHashes,
        }),
        1,
        1
      );
      break;
    }

    case 'total_intelligence': {
      pushEntries(
        resolveCanonicalEntriesByTemplates({
          tradeStats,
          templates: [
            INT_TEMPLATE,
            ...DUAL_STR_INT_TEMPLATES,
            ...DUAL_DEX_INT_TEMPLATES,
            ...ALL_ATTR_TEMPLATES,
          ],
          hintHashes,
        }),
        1,
        1
      );
      break;
    }

    case 'total_max_life': {
      // Effective Life = Flat Life (1x) + Strength / Dual-Str / All-Attributes (2x)
      pushEntries(
        resolveCanonicalEntriesByTemplates({
          tradeStats,
          templates: [FLAT_LIFE_TEMPLATE],
          hintHashes,
        }),
        1,
        1
      );
      pushEntries(
        resolveCanonicalEntriesByTemplates({
          tradeStats,
          templates: [
            STR_TEMPLATE,
            ...DUAL_STR_DEX_TEMPLATES,
            ...DUAL_STR_INT_TEMPLATES,
            ...ALL_ATTR_TEMPLATES,
          ],
          hintHashes,
        }),
        2,
        2
      );
      break;
    }

    case 'total_max_mana': {
      // Effective Mana = Flat Mana (1x) + Intelligence / Dual-Int / All-Attributes (2x)
      pushEntries(
        resolveCanonicalEntriesByTemplates({
          tradeStats,
          templates: [FLAT_MANA_TEMPLATE],
          hintHashes,
        }),
        1,
        1
      );
      pushEntries(
        resolveCanonicalEntriesByTemplates({
          tradeStats,
          templates: [
            INT_TEMPLATE,
            ...DUAL_STR_INT_TEMPLATES,
            ...DUAL_DEX_INT_TEMPLATES,
            ...ALL_ATTR_TEMPLATES,
          ],
          hintHashes,
        }),
        2,
        2
      );
      break;
    }

    case 'total_rarity': {
      pushEntries(
        resolveCanonicalEntriesByTemplates({
          tradeStats,
          templates: [RARITY_TEMPLATE],
          hintHashes,
        }),
        1,
        1
      );
      break;
    }

    case 'total_spirit': {
      pushEntries(
        resolveCanonicalEntriesByTemplates({
          tradeStats,
          templates: [FLAT_SPIRIT_TEMPLATE],
          localMode: 'prefer_global',
          hintHashes,
        }),
        1,
        1
      );
      break;
    }

    case 'total_ele_attack_dmg': {
      pushEntries(
        resolveCanonicalEntriesByTemplates({
          tradeStats,
          templates: isLocalWeapon ? LOCAL_ELE_DMG_TEMPLATES : GLOBAL_ELE_ATTACK_DMG_TEMPLATES,
          localMode: isLocalWeapon ? 'prefer_local' : 'prefer_global',
          hintHashes,
        }),
        1,
        1
      );
      break;
    }

    case 'total_extra_ele_dmg': {
      pushEntries(
        resolveCanonicalEntriesByTemplates({
          tradeStats,
          templates: EXTRA_ELE_DMG_TEMPLATES,
          hintHashes,
        }),
        1,
        1
      );
      break;
    }
  }

  return mergeComponents(components);
}

/**
 * Expands ANY of the 12 Pseudo Mods into exact PoE 2 Trade API Weighted Sum filters.
 * Overlapping `statId`s within the same pseudo mod are deduplicated cleanly; overlapping
 * `statId`s across multiple selected pseudo mods are summed by the caller.
 */
export function expandPseudoModFilters(params: {
  mod: ModDefinition;
  multiplier: number;
  tradeStats: TradeStatEntry[];
}): WeightedFilterEntry[] {
  const { mod, multiplier, tradeStats } = params;
  if (!mod.isPseudo || !mod.pseudoKind || !mod.pseudoMeta) return [];

  const vMaxPrimary = mod.pseudoMeta.vMaxPrimary || mod.pseudoMeta.vMaxEle;
  const wPrimary = calculateFinalWeight(vMaxPrimary, multiplier);
  const wChaos =
    mod.pseudoKind === 'total_all_res' && (mod.pseudoMeta.vMaxChaos ?? 0) > 0
      ? calculateFinalWeight(mod.pseudoMeta.vMaxChaos ?? 0, multiplier)
      : 0;

  if (wPrimary <= 0 && wChaos <= 0) return [];

  const components =
    mod.pseudoMeta.components && mod.pseudoMeta.components.length > 0
      ? mod.pseudoMeta.components
      : buildComponentsForPseudoKind({
          pseudoKind: mod.pseudoKind,
          tradeStats,
          isLocalWeapon: mod.pseudoMeta.isLocalWeapon,
        });

  const resultMap = new Map<string, number>();
  for (const comp of components) {
    const rawWeight =
      comp.primaryFactor * wPrimary + (comp.chaosFactor ? comp.chaosFactor * wChaos : 0);
    const weight = round3(rawWeight);
    if (!comp.statId || !Number.isFinite(weight) || weight <= 0) continue;
    const prev = resultMap.get(comp.statId);
    if (prev === undefined || weight > prev) {
      resultMap.set(comp.statId, weight);
    }
  }

  return Array.from(resultMap.entries()).map(([statId, weight]) => ({
    statId,
    weight,
  }));
}

/**
 * Backwards-compatible wrapper for expanding resistance pseudo mods (`total_ele_res` / `total_all_res`).
 */
export function expandPseudoResistanceFilters(params: {
  pseudoKind: PseudoResistanceKind;
  vMaxEle: number;
  vMaxChaos?: number;
  multiplier: number;
  tradeStats: TradeStatEntry[];
}): WeightedFilterEntry[] {
  const { pseudoKind, vMaxEle, vMaxChaos = 0, multiplier, tradeStats } = params;
  const syntheticMod: ModDefinition = {
    id: `pseudo::${pseudoKind}`,
    group: pseudoKind,
    categoryId: '',
    text: pseudoKind,
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    isPseudo: true,
    pseudoKind,
    pseudoMeta: {
      vMaxPrimary: vMaxEle,
      vMaxEle,
      vMaxChaos: pseudoKind === 'total_all_res' ? vMaxChaos : undefined,
    },
    tiers: [],
  };
  return expandPseudoModFilters({ mod: syntheticMod, multiplier, tradeStats });
}

export type PseudoModRequiredConstraint =
  | { kind: 'and'; filter: RequiredFilterEntry }
  | { kind: 'group'; group: TradeStatGroup };

export type PseudoResistanceRequiredConstraint = PseudoModRequiredConstraint;

/**
 * Builds the safe Required (`REQ`) constraint for ANY of the 12 Pseudo Mods:
 * - For `total_ele_res` / `total_all_res`, emits a single native `pseudo.` filter in `AND` when present.
 * - For all other cases (and all non-resistance pseudo mods), emits a dedicated `type: 'weight'`
 *   stat group with `value: { min: reqMin || 1 }` and unnormalized raw unit weights (`1`, `2`, `3`, or `4`)
 *   so PoE 2 Trade enforces the true combined minimum stat sum (e.g. `Life >= 150` counts `1` per flat Life + `2` per Str).
 */
export function buildPseudoModRequiredConstraint(params: {
  mod: ModDefinition;
  reqMin?: number;
  tradeStats: TradeStatEntry[];
}): PseudoModRequiredConstraint | null {
  const { mod, reqMin, tradeStats } = params;
  if (!mod.isPseudo || !mod.pseudoKind) return null;

  const validMin =
    reqMin !== undefined && Number.isFinite(reqMin) && reqMin > 0 ? reqMin : undefined;

  if (mod.pseudoKind === 'total_ele_res') {
    const pseudoEle = findNativePseudoEntry(tradeStats, [
      '#% total elemental resistance',
      '#% total to elemental resistance',
      '#% total elemental resistances',
    ]);
    if (pseudoEle) {
      return {
        kind: 'and',
        filter: {
          statId: pseudoEle.id,
          ...(validMin !== undefined ? { min: validMin } : {}),
        },
      };
    }
  }

  if (mod.pseudoKind === 'total_all_res') {
    const pseudoAll = findNativePseudoEntry(tradeStats, [
      '#% total resistance',
      '#% total to resistance',
      '#% total all resistances',
      '#% total elemental and chaos resistance',
    ]);
    if (pseudoAll) {
      return {
        kind: 'and',
        filter: {
          statId: pseudoAll.id,
          ...(validMin !== undefined ? { min: validMin } : {}),
        },
      };
    }
  }

  const components =
    mod.pseudoMeta?.components && mod.pseudoMeta.components.length > 0
      ? mod.pseudoMeta.components
      : buildComponentsForPseudoKind({
          pseudoKind: mod.pseudoKind,
          tradeStats,
          isLocalWeapon: mod.pseudoMeta?.isLocalWeapon,
        });

  const filterWeights = new Map<string, number>();
  for (const comp of components) {
    if (!comp.statId || comp.rawReqFactor <= 0) continue;
    const prev = filterWeights.get(comp.statId);
    if (prev === undefined || comp.rawReqFactor > prev) {
      filterWeights.set(comp.statId, comp.rawReqFactor);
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
 * Backwards-compatible wrapper for building Required (`REQ`) constraints on resistance pseudo mods.
 */
export function buildPseudoResistanceRequiredConstraint(params: {
  pseudoKind: PseudoResistanceKind;
  reqMin?: number;
  tradeStats: TradeStatEntry[];
}): PseudoResistanceRequiredConstraint | null {
  const { pseudoKind, reqMin, tradeStats } = params;
  const syntheticMod: ModDefinition = {
    id: `pseudo::${pseudoKind}`,
    group: pseudoKind,
    categoryId: '',
    text: pseudoKind,
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    isPseudo: true,
    pseudoKind,
    tiers: [],
  };
  return buildPseudoModRequiredConstraint({ mod: syntheticMod, reqMin, tradeStats });
}

/**
 * Dynamically builds the complete category-specific suite of up to 12 mathematically normalized
 * PoE 2 Pseudo Mods based on the active category's indexed base/desecrated/corrupted/essence pools
 * and base item implicits.
 */
export function buildAllPseudoMods(params: {
  categoryId: string;
  categoryMods: ModDefinition[];
  categoryBaseItems?: BaseItemEntry[];
  maxIlvl: number;
  tradeStats: TradeStatEntry[];
}): ModDefinition[] {
  const { categoryId, categoryMods, categoryBaseItems = [], maxIlvl, tradeStats } = params;

  const nonPseudoMods = categoryMods.filter((m) => !m.isPseudo);
  const baseMods = nonPseudoMods.filter((m) => m.pool === 'base');
  const baseOrDesecratedMods = nonPseudoMods.filter(
    (m) => m.pool === 'base' || m.pool === 'desecrated'
  );
  const poolRollMods = nonPseudoMods.filter(
    (m) =>
      m.pool === 'base' ||
      m.pool === 'desecrated' ||
      m.pool === 'corrupted' ||
      m.pool === 'essence'
  );

  // Collect resolved Trade stat hashes from category mods as hints for canonical matching
  const hintHashes = new Set<string>();
  for (const mod of nonPseudoMods) {
    if (mod.tradeStatId) hintHashes.add(getEntryHash(mod.tradeStatId));
  }

  // Scan base item implicits for availability & fallback T1 values (e.g. Solar Amulet Spirit, Gold Ring Rarity, Coral Ring Life)
  const implicitMaxByTemplate = new Map<string, number>();
  for (const base of categoryBaseItems) {
    for (const line of base.implicitsFull ?? []) {
      const { template, maxVal } = normalizeImplicitLineToTemplate(line);
      if (!template) continue;
      const prev = implicitMaxByTemplate.get(template) ?? 0;
      if (maxVal >= prev) {
        implicitMaxByTemplate.set(template, maxVal);
      }
    }
  }

  const hasImplicitTemplate = (templates: Iterable<string>): boolean => {
    for (const tpl of templates) {
      if (implicitMaxByTemplate.has(tpl)) return true;
    }
    return false;
  };

  const maxImplicitVal = (templates: Iterable<string>): number => {
    let best = 0;
    for (const tpl of templates) {
      const val = implicitMaxByTemplate.get(tpl) ?? 0;
      if (val > best) best = val;
    }
    return best;
  };

  const scanMaxVMax = (
    mods: ModDefinition[],
    predicate: (norm: string, mod: ModDefinition) => boolean
  ): number => {
    let best = 0;
    for (const mod of mods) {
      if (mod.isHybrid) continue;
      const norm = getSignAgnosticModText(mod.text);
      if (!predicate(norm, mod)) continue;
      const summary = computeModRollSummary(mod, maxIlvl);
      if (summary.vMax > best) best = summary.vMax;
    }
    return best;
  };

  const hasMatchingMod = (
    mods: ModDefinition[],
    predicate: (norm: string, mod: ModDefinition) => boolean
  ): boolean => {
    return mods.some((mod) => !mod.isHybrid && predicate(getSignAgnosticModText(mod.text), mod));
  };

  const result: ModDefinition[] = [];

  // -------------------------------------------------------------------------
  // 1 & 2. Resistances: total_ele_res & total_all_res
  // -------------------------------------------------------------------------
  const maxSingleEleVMax = scanMaxVMax(baseMods, (n) => SINGLE_ELE_RES_TEMPLATES.has(n));
  const maxAllEleVMax = scanMaxVMax(baseMods, (n) => n === ALL_ELE_RES_TEMPLATE);
  const maxChaosVMax = scanMaxVMax(baseMods, (n) => n === CHAOS_RES_TEMPLATE);
  const hasAnyResInPoolOrImplicit =
    maxSingleEleVMax > 0 ||
    maxAllEleVMax > 0 ||
    maxChaosVMax > 0 ||
    hasImplicitTemplate([
      ...SINGLE_ELE_RES_TEMPLATES,
      ALL_ELE_RES_TEMPLATE,
      CHAOS_RES_TEMPLATE,
      ...DUAL_ELE_RES_TEMPLATES,
    ]);

  if (hasAnyResInPoolOrImplicit) {
    const vMaxEle =
      maxSingleEleVMax > 0
        ? maxSingleEleVMax
        : maxAllEleVMax > 0
          ? Math.round(maxAllEleVMax * 3 * 100) / 100
          : 45;
    const vMaxChaos =
      maxChaosVMax > 0 ? maxChaosVMax : Math.max(1, Math.round(vMaxEle * 0.6));

    const eleSourceLabel =
      maxSingleEleVMax > 0
        ? `T1 Single-Element Res (${formatNumberCompact(vMaxEle)}%)`
        : maxAllEleVMax > 0
          ? `3× All Elemental Res (${formatNumberCompact(maxAllEleVMax)}% × 3 = ${formatNumberCompact(vMaxEle)}%)`
          : `Default T1 Elemental Res (${formatNumberCompact(vMaxEle)}%)`;
    const chaosSourceLabel =
      maxChaosVMax > 0
        ? `T1 Chaos Res (${formatNumberCompact(vMaxChaos)}%)`
        : `Estimated T1 Chaos Res (${formatNumberCompact(vMaxChaos)}%)`;

    const eleComponents = buildComponentsForPseudoKind({
      pseudoKind: 'total_ele_res',
      tradeStats,
      hintHashes,
    });
    const allComponents = buildComponentsForPseudoKind({
      pseudoKind: 'total_all_res',
      tradeStats,
      hintHashes,
    });

    result.push({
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
        vMaxPrimary: vMaxEle,
        vMaxEle,
        eleSourceLabel,
        subtitle: `Fire/Cold/Light (1×) · Dual (2×) · All Ele (3×) · T1 ${formatNumberCompact(vMaxEle)}%`,
        tooltip:
          'Sums Fire, Cold, Lightning (1×), Dual-Element (2×), All Elemental (3×), and Ele+Chaos (1×) across explicits, implicits & desecrated mods.',
        components: eleComponents,
      },
      tradeStatId: eleComponents.length > 0 ? 'pseudo::total_ele_res' : undefined,
      tradeStatText:
        eleComponents.length === 1 && eleComponents[0].statId.startsWith('pseudo.')
          ? `Pseudo stat (${eleComponents[0].statId})`
          : `Auto-expands to ${eleComponents.length} Ele Res Trade stats (Implicits + Explicits + Desecrated)`,
      tiers: [
        {
          id: `${categoryId}::pseudo::ele_t1`,
          name: eleSourceLabel,
          tierNumber: 1,
          requiredLevel: 1,
          values: [{ min: vMaxEle, max: vMaxEle }],
        },
      ],
    });

    result.push({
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
        vMaxPrimary: vMaxEle,
        vMaxEle,
        vMaxChaos,
        eleSourceLabel,
        chaosSourceLabel,
        subtitle: `Implicits+Explicits · T1 Ele ${formatNumberCompact(vMaxEle)}% / Chaos ${formatNumberCompact(vMaxChaos)}%`,
        tooltip:
          'Sums Elemental Resistances normalized to T1 Ele Res PLUS Chaos Resistance normalized to T1 Chaos Res (incl. Ele+Chaos hybrids & All Res).',
        components: allComponents,
      },
      tradeStatId: allComponents.length > 0 ? 'pseudo::total_all_res' : undefined,
      tradeStatText: `Auto-expands to ${allComponents.length} Ele + Chaos Res Trade stats (Implicits + Explicits + Desecrated)`,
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
    });
  }

  // -------------------------------------------------------------------------
  // 3, 4, 5, 6. Attributes: total_attributes, total_strength, total_dexterity, total_intelligence
  // -------------------------------------------------------------------------
  const maxStrBase = scanMaxVMax(baseMods, (n) => n === STR_TEMPLATE);
  const maxDexBase = scanMaxVMax(baseMods, (n) => n === DEX_TEMPLATE);
  const maxIntBase = scanMaxVMax(baseMods, (n) => n === INT_TEMPLATE);
  const maxStrAny = maxStrBase || scanMaxVMax(poolRollMods, (n) => n === STR_TEMPLATE);
  const maxDexAny = maxDexBase || scanMaxVMax(poolRollMods, (n) => n === DEX_TEMPLATE);
  const maxIntAny = maxIntBase || scanMaxVMax(poolRollMods, (n) => n === INT_TEMPLATE);
  const maxAllAttrAny = scanMaxVMax(poolRollMods, (n) => ALL_ATTR_TEMPLATES.has(n));
  const maxDualAttrAny = scanMaxVMax(
    poolRollMods,
    (n) =>
      DUAL_STR_DEX_TEMPLATES.has(n) ||
      DUAL_STR_INT_TEMPLATES.has(n) ||
      DUAL_DEX_INT_TEMPLATES.has(n)
  );

  const hasStrSource =
    maxStrAny > 0 ||
    maxAllAttrAny > 0 ||
    hasMatchingMod(poolRollMods, (n) => DUAL_STR_DEX_TEMPLATES.has(n) || DUAL_STR_INT_TEMPLATES.has(n)) ||
    hasImplicitTemplate([STR_TEMPLATE, ...DUAL_STR_DEX_TEMPLATES, ...DUAL_STR_INT_TEMPLATES, ...ALL_ATTR_TEMPLATES]);

  const hasDexSource =
    maxDexAny > 0 ||
    maxAllAttrAny > 0 ||
    hasMatchingMod(poolRollMods, (n) => DUAL_STR_DEX_TEMPLATES.has(n) || DUAL_DEX_INT_TEMPLATES.has(n)) ||
    hasImplicitTemplate([DEX_TEMPLATE, ...DUAL_STR_DEX_TEMPLATES, ...DUAL_DEX_INT_TEMPLATES, ...ALL_ATTR_TEMPLATES]);

  const hasIntSource =
    maxIntAny > 0 ||
    maxAllAttrAny > 0 ||
    hasMatchingMod(poolRollMods, (n) => DUAL_STR_INT_TEMPLATES.has(n) || DUAL_DEX_INT_TEMPLATES.has(n)) ||
    hasImplicitTemplate([INT_TEMPLATE, ...DUAL_STR_INT_TEMPLATES, ...DUAL_DEX_INT_TEMPLATES, ...ALL_ATTR_TEMPLATES]);

  const highestSingleAttrVMax = Math.max(maxStrAny, maxDexAny, maxIntAny);
  const vMaxAttr =
    highestSingleAttrVMax > 0
      ? highestSingleAttrVMax
      : maxDualAttrAny > 0
        ? Math.round(maxDualAttrAny * 2)
        : maxAllAttrAny > 0
          ? Math.round(maxAllAttrAny * 3)
          : 33;

  if (hasStrSource || hasDexSource || hasIntSource) {
    const attrComponents = buildComponentsForPseudoKind({
      pseudoKind: 'total_attributes',
      tradeStats,
      hintHashes,
    });
    result.push({
      id: `${categoryId}::pseudo::total_attributes`,
      group: 'PseudoTotalAttributes',
      categoryId,
      text: '+# to total Attributes',
      affixType: 'suffix',
      pool: 'base',
      poolLabel: 'Pseudo',
      isRangeMod: false,
      isLocal: false,
      isPseudo: true,
      pseudoKind: 'total_attributes',
      pseudoMeta: {
        vMaxPrimary: vMaxAttr,
        vMaxEle: vMaxAttr,
        eleSourceLabel: `T1 Single Attribute (${formatNumberCompact(vMaxAttr)})`,
        subtitle: `Str/Dex/Int (1×) · Dual (2×) · All Attr (3×) · T1 +${formatNumberCompact(vMaxAttr)}`,
        tooltip:
          'Sums Strength, Dexterity, Intelligence (1×), Dual Attributes (2×), and All Attributes (3×) across explicits, implicits & desecrated mods.',
        components: attrComponents,
      },
      tradeStatId: attrComponents.length > 0 ? 'pseudo::total_attributes' : undefined,
      tradeStatText: `Auto-expands to ${attrComponents.length} Attribute Trade stats`,
      tiers: [
        {
          id: `${categoryId}::pseudo::attr_t1`,
          name: `T1 Single Attribute (+${formatNumberCompact(vMaxAttr)})`,
          tierNumber: 1,
          requiredLevel: 1,
          values: [{ min: vMaxAttr, max: vMaxAttr }],
        },
      ],
    });
  }

  if (hasStrSource) {
    const vMaxStr = maxStrAny > 0 ? maxStrAny : vMaxAttr;
    const strComponents = buildComponentsForPseudoKind({
      pseudoKind: 'total_strength',
      tradeStats,
      hintHashes,
    });
    result.push({
      id: `${categoryId}::pseudo::total_strength`,
      group: 'PseudoTotalStrength',
      categoryId,
      text: '+# to total Strength',
      affixType: 'suffix',
      pool: 'base',
      poolLabel: 'Pseudo',
      isRangeMod: false,
      isLocal: false,
      isPseudo: true,
      pseudoKind: 'total_strength',
      pseudoMeta: {
        vMaxPrimary: vMaxStr,
        vMaxEle: vMaxStr,
        eleSourceLabel: `T1 Strength (+${formatNumberCompact(vMaxStr)})`,
        subtitle: `Str + Dual Str + All Attr (1×) · T1 +${formatNumberCompact(vMaxStr)}`,
        tooltip:
          'Sums flat Strength (1×), Str+Dex (1×), Str+Int (1×), and All Attributes (1×) across explicits, implicits & desecrated mods.',
        components: strComponents,
      },
      tradeStatId: strComponents.length > 0 ? 'pseudo::total_strength' : undefined,
      tradeStatText: `Auto-expands to ${strComponents.length} Strength Trade stats`,
      tiers: [
        {
          id: `${categoryId}::pseudo::str_t1`,
          name: `T1 Strength (+${formatNumberCompact(vMaxStr)})`,
          tierNumber: 1,
          requiredLevel: 1,
          values: [{ min: vMaxStr, max: vMaxStr }],
        },
      ],
    });
  }

  if (hasDexSource) {
    const vMaxDex = maxDexAny > 0 ? maxDexAny : vMaxAttr;
    const dexComponents = buildComponentsForPseudoKind({
      pseudoKind: 'total_dexterity',
      tradeStats,
      hintHashes,
    });
    result.push({
      id: `${categoryId}::pseudo::total_dexterity`,
      group: 'PseudoTotalDexterity',
      categoryId,
      text: '+# to total Dexterity',
      affixType: 'suffix',
      pool: 'base',
      poolLabel: 'Pseudo',
      isRangeMod: false,
      isLocal: false,
      isPseudo: true,
      pseudoKind: 'total_dexterity',
      pseudoMeta: {
        vMaxPrimary: vMaxDex,
        vMaxEle: vMaxDex,
        eleSourceLabel: `T1 Dexterity (+${formatNumberCompact(vMaxDex)})`,
        subtitle: `Dex + Dual Dex + All Attr (1×) · T1 +${formatNumberCompact(vMaxDex)}`,
        tooltip:
          'Sums flat Dexterity (1×), Str+Dex (1×), Dex+Int (1×), and All Attributes (1×) across explicits, implicits & desecrated mods.',
        components: dexComponents,
      },
      tradeStatId: dexComponents.length > 0 ? 'pseudo::total_dexterity' : undefined,
      tradeStatText: `Auto-expands to ${dexComponents.length} Dexterity Trade stats`,
      tiers: [
        {
          id: `${categoryId}::pseudo::dex_t1`,
          name: `T1 Dexterity (+${formatNumberCompact(vMaxDex)})`,
          tierNumber: 1,
          requiredLevel: 1,
          values: [{ min: vMaxDex, max: vMaxDex }],
        },
      ],
    });
  }

  if (hasIntSource) {
    const vMaxInt = maxIntAny > 0 ? maxIntAny : vMaxAttr;
    const intComponents = buildComponentsForPseudoKind({
      pseudoKind: 'total_intelligence',
      tradeStats,
      hintHashes,
    });
    result.push({
      id: `${categoryId}::pseudo::total_intelligence`,
      group: 'PseudoTotalIntelligence',
      categoryId,
      text: '+# to total Intelligence',
      affixType: 'suffix',
      pool: 'base',
      poolLabel: 'Pseudo',
      isRangeMod: false,
      isLocal: false,
      isPseudo: true,
      pseudoKind: 'total_intelligence',
      pseudoMeta: {
        vMaxPrimary: vMaxInt,
        vMaxEle: vMaxInt,
        eleSourceLabel: `T1 Intelligence (+${formatNumberCompact(vMaxInt)})`,
        subtitle: `Int + Dual Int + All Attr (1×) · T1 +${formatNumberCompact(vMaxInt)}`,
        tooltip:
          'Sums flat Intelligence (1×), Str+Int (1×), Dex+Int (1×), and All Attributes (1×) across explicits, implicits & desecrated mods.',
        components: intComponents,
      },
      tradeStatId: intComponents.length > 0 ? 'pseudo::total_intelligence' : undefined,
      tradeStatText: `Auto-expands to ${intComponents.length} Intelligence Trade stats`,
      tiers: [
        {
          id: `${categoryId}::pseudo::int_t1`,
          name: `T1 Intelligence (+${formatNumberCompact(vMaxInt)})`,
          tierNumber: 1,
          requiredLevel: 1,
          values: [{ min: vMaxInt, max: vMaxInt }],
        },
      ],
    });
  }

  // -------------------------------------------------------------------------
  // 7. Effective Maximum Life: Flat Life (1×) + Strength (2×)
  // -------------------------------------------------------------------------
  const maxFlatLifeBase = scanMaxVMax(baseMods, (n) => n === FLAT_LIFE_TEMPLATE);
  const maxFlatLifeAny = maxFlatLifeBase || scanMaxVMax(poolRollMods, (n) => n === FLAT_LIFE_TEMPLATE);
  const hasFlatLifeImplicit = hasImplicitTemplate([FLAT_LIFE_TEMPLATE]);
  if (maxFlatLifeAny > 0 || hasFlatLifeImplicit) {
    const vMaxLife =
      maxFlatLifeAny > 0
        ? maxFlatLifeAny
        : maxImplicitVal([FLAT_LIFE_TEMPLATE]) || 139;
    const lifeComponents = buildComponentsForPseudoKind({
      pseudoKind: 'total_max_life',
      tradeStats,
      hintHashes,
    });
    result.push({
      id: `${categoryId}::pseudo::total_max_life`,
      group: 'PseudoTotalMaximumLife',
      categoryId,
      text: '+# to total maximum Life',
      affixType: 'prefix',
      pool: 'base',
      poolLabel: 'Pseudo',
      isRangeMod: false,
      isLocal: false,
      isPseudo: true,
      pseudoKind: 'total_max_life',
      pseudoMeta: {
        vMaxPrimary: vMaxLife,
        vMaxEle: vMaxLife,
        eleSourceLabel: `T1 Flat Life (+${formatNumberCompact(vMaxLife)})`,
        subtitle: `Flat Life (1×) + Strength (2×) · T1 +${formatNumberCompact(vMaxLife)}`,
        tooltip:
          'PoE 2 Effective Life: sums flat maximum Life (1×) plus 2× Strength, Dual-Str & All Attributes (1 Str = +2 Life).',
        components: lifeComponents,
      },
      tradeStatId: lifeComponents.length > 0 ? 'pseudo::total_max_life' : undefined,
      tradeStatText: `Auto-expands to ${lifeComponents.length} Effective Life Trade stats (Flat Life + 2× Str)`,
      tiers: [
        {
          id: `${categoryId}::pseudo::life_t1`,
          name: `T1 Flat Life (+${formatNumberCompact(vMaxLife)})`,
          tierNumber: 1,
          requiredLevel: 1,
          values: [{ min: vMaxLife, max: vMaxLife }],
        },
      ],
    });
  }

  // -------------------------------------------------------------------------
  // 8. Effective Maximum Mana: Flat Mana (1×) + Intelligence (2×)
  // -------------------------------------------------------------------------
  const maxFlatManaBase = scanMaxVMax(baseMods, (n) => n === FLAT_MANA_TEMPLATE);
  const maxFlatManaAny = maxFlatManaBase || scanMaxVMax(poolRollMods, (n) => n === FLAT_MANA_TEMPLATE);
  const hasFlatManaImplicit = hasImplicitTemplate([FLAT_MANA_TEMPLATE]);
  if (maxFlatManaAny > 0 || hasFlatManaImplicit) {
    const vMaxMana =
      maxFlatManaAny > 0
        ? maxFlatManaAny
        : maxImplicitVal([FLAT_MANA_TEMPLATE]) || 114;
    const manaComponents = buildComponentsForPseudoKind({
      pseudoKind: 'total_max_mana',
      tradeStats,
      hintHashes,
    });
    result.push({
      id: `${categoryId}::pseudo::total_max_mana`,
      group: 'PseudoTotalMaximumMana',
      categoryId,
      text: '+# to total maximum Mana',
      affixType: 'prefix',
      pool: 'base',
      poolLabel: 'Pseudo',
      isRangeMod: false,
      isLocal: false,
      isPseudo: true,
      pseudoKind: 'total_max_mana',
      pseudoMeta: {
        vMaxPrimary: vMaxMana,
        vMaxEle: vMaxMana,
        eleSourceLabel: `T1 Flat Mana (+${formatNumberCompact(vMaxMana)})`,
        subtitle: `Flat Mana (1×) + Intelligence (2×) · T1 +${formatNumberCompact(vMaxMana)}`,
        tooltip:
          'PoE 2 Effective Mana: sums flat maximum Mana (1×) plus 2× Intelligence, Dual-Int & All Attributes (1 Int = +2 Mana).',
        components: manaComponents,
      },
      tradeStatId: manaComponents.length > 0 ? 'pseudo::total_max_mana' : undefined,
      tradeStatText: `Auto-expands to ${manaComponents.length} Effective Mana Trade stats (Flat Mana + 2× Int)`,
      tiers: [
        {
          id: `${categoryId}::pseudo::mana_t1`,
          name: `T1 Flat Mana (+${formatNumberCompact(vMaxMana)})`,
          tierNumber: 1,
          requiredLevel: 1,
          values: [{ min: vMaxMana, max: vMaxMana }],
        },
      ],
    });
  }

  // -------------------------------------------------------------------------
  // 9. Total Item Rarity
  // -------------------------------------------------------------------------
  const maxRarityBase = scanMaxVMax(baseMods, (n) => n === RARITY_TEMPLATE);
  const maxRarityAny = maxRarityBase || scanMaxVMax(poolRollMods, (n) => n === RARITY_TEMPLATE);
  const hasRarityImplicit = hasImplicitTemplate([RARITY_TEMPLATE]);
  if (maxRarityAny > 0 || hasRarityImplicit) {
    const vMaxRarity =
      maxRarityAny > 0
        ? maxRarityAny
        : maxImplicitVal([RARITY_TEMPLATE]) || 25;
    const rarityComponents = buildComponentsForPseudoKind({
      pseudoKind: 'total_rarity',
      tradeStats,
      hintHashes,
    });
    result.push({
      id: `${categoryId}::pseudo::total_rarity`,
      group: 'PseudoTotalItemRarity',
      categoryId,
      text: '#% total Rarity of Items found',
      affixType: 'suffix',
      pool: 'base',
      poolLabel: 'Pseudo',
      isRangeMod: false,
      isLocal: false,
      isPseudo: true,
      pseudoKind: 'total_rarity',
      pseudoMeta: {
        vMaxPrimary: vMaxRarity,
        vMaxEle: vMaxRarity,
        eleSourceLabel: `T1 Item Rarity (${formatNumberCompact(vMaxRarity)}%)`,
        subtitle: `Explicits + Implicits + Desecrated · T1 ${formatNumberCompact(vMaxRarity)}%`,
        tooltip:
          'Sums Prefix/Suffix, Implicit (e.g. Gold Ring / Gold Amulet) & Desecrated Item Rarity, normalized to a single T1 Rarity roll.',
        components: rarityComponents,
      },
      tradeStatId: rarityComponents.length > 0 ? 'pseudo::total_rarity' : undefined,
      tradeStatText: `Auto-expands to ${rarityComponents.length} Item Rarity Trade stats`,
      tiers: [
        {
          id: `${categoryId}::pseudo::rarity_t1`,
          name: `T1 Item Rarity (${formatNumberCompact(vMaxRarity)}%)`,
          tierNumber: 1,
          requiredLevel: 1,
          values: [{ min: vMaxRarity, max: vMaxRarity }],
        },
      ],
    });
  }

  // -------------------------------------------------------------------------
  // 10. Total Spirit (STRICTLY never on weapon.sceptre!)
  // -------------------------------------------------------------------------
  if (categoryId !== 'weapon.sceptre') {
    const maxFlatSpiritBase = scanMaxVMax(baseMods, (n) => n === FLAT_SPIRIT_TEMPLATE);
    const maxFlatSpiritAny =
      maxFlatSpiritBase || scanMaxVMax(poolRollMods, (n) => n === FLAT_SPIRIT_TEMPLATE);
    const hasFlatSpiritImplicit = hasImplicitTemplate([FLAT_SPIRIT_TEMPLATE]);
    if (maxFlatSpiritAny > 0 || hasFlatSpiritImplicit) {
      const vMaxSpirit =
        maxFlatSpiritAny > 0
          ? maxFlatSpiritAny
          : maxImplicitVal([FLAT_SPIRIT_TEMPLATE]) || 50;
      const spiritComponents = buildComponentsForPseudoKind({
        pseudoKind: 'total_spirit',
        tradeStats,
        hintHashes,
      });
      result.push({
        id: `${categoryId}::pseudo::total_spirit`,
        group: 'PseudoTotalSpirit',
        categoryId,
        text: '+# to total Spirit',
        affixType: 'prefix',
        pool: 'base',
        poolLabel: 'Pseudo',
        isRangeMod: false,
        isLocal: false,
        isPseudo: true,
        pseudoKind: 'total_spirit',
        pseudoMeta: {
          vMaxPrimary: vMaxSpirit,
          vMaxEle: vMaxSpirit,
          eleSourceLabel: `T1 Flat Spirit (+${formatNumberCompact(vMaxSpirit)})`,
          subtitle: `Explicit + Implicit + Desecrated · T1 +${formatNumberCompact(vMaxSpirit)}`,
          tooltip:
            'Sums flat +# to Spirit across explicits, Solar Amulet / Vaal implicits & desecrated mods.',
          components: spiritComponents,
        },
        tradeStatId: spiritComponents.length > 0 ? 'pseudo::total_spirit' : undefined,
        tradeStatText: `Auto-expands to ${spiritComponents.length} flat Spirit Trade stats`,
        tiers: [
          {
            id: `${categoryId}::pseudo::spirit_t1`,
            name: `T1 Flat Spirit (+${formatNumberCompact(vMaxSpirit)})`,
            tierNumber: 1,
            requiredLevel: 1,
            values: [{ min: vMaxSpirit, max: vMaxSpirit }],
          },
        ],
      });
    }
  }

  // -------------------------------------------------------------------------
  // 11. Total Flat Elemental Damage to Attacks (Local Weapon vs Global Attack)
  // -------------------------------------------------------------------------
  const maxLocalEleDmg = scanMaxVMax(baseMods, (n, m) => LOCAL_ELE_DMG_TEMPLATES.has(n) && m.isLocal);
  const maxGlobalEleAtkDmg = scanMaxVMax(baseMods, (n) => GLOBAL_ELE_ATTACK_DMG_TEMPLATES.has(n));
  const isLocalWeapon = maxLocalEleDmg > 0 && (categoryId.startsWith('weapon.') || maxGlobalEleAtkDmg === 0);
  const vMaxEleAtkAvg = isLocalWeapon ? maxLocalEleDmg : maxGlobalEleAtkDmg;

  if (vMaxEleAtkAvg > 0) {
    const eleAtkComponents = buildComponentsForPseudoKind({
      pseudoKind: 'total_ele_attack_dmg',
      tradeStats,
      isLocalWeapon,
      hintHashes,
    });
    result.push({
      id: `${categoryId}::pseudo::total_ele_attack_dmg`,
      group: 'PseudoTotalElementalAttackDamage',
      categoryId,
      text: 'Adds # to # total Elemental Damage to Attacks',
      affixType: 'prefix',
      pool: 'base',
      poolLabel: 'Pseudo',
      isRangeMod: true,
      isLocal: isLocalWeapon,
      isPseudo: true,
      pseudoKind: 'total_ele_attack_dmg',
      pseudoMeta: {
        vMaxPrimary: vMaxEleAtkAvg,
        vMaxEle: vMaxEleAtkAvg,
        isLocalWeapon,
        eleSourceLabel: `T1 Flat Ele Avg (${formatNumberCompact(vMaxEleAtkAvg)})`,
        subtitle: `${isLocalWeapon ? 'Local Weapon' : 'Global Attacks'} · Fire+Cold+Light · T1 avg ${formatNumberCompact(vMaxEleAtkAvg)}`,
        tooltip: isLocalWeapon
          ? 'Sums Local flat Fire, Cold & Lightning weapon damage equally (normalized to highest T1 elemental average).'
          : 'Sums flat Fire, Cold & Lightning Damage to Attacks equally (normalized to highest T1 elemental average).',
        components: eleAtkComponents,
      },
      tradeStatId: eleAtkComponents.length > 0 ? 'pseudo::total_ele_attack_dmg' : undefined,
      tradeStatText: `Auto-expands to ${eleAtkComponents.length} ${isLocalWeapon ? 'Local' : 'Attack'} flat Ele Damage Trade stats`,
      tiers: [
        {
          id: `${categoryId}::pseudo::ele_atk_t1`,
          name: `T1 Flat Elemental Avg (${formatNumberCompact(vMaxEleAtkAvg)})`,
          tierNumber: 1,
          requiredLevel: 1,
          values: [{ min: vMaxEleAtkAvg, max: vMaxEleAtkAvg }],
        },
      ],
    });
  }

  // -------------------------------------------------------------------------
  // 12. Gain #% of Damage as Extra Elemental (Fire / Cold / Lightning ONLY)
  // -------------------------------------------------------------------------
  const maxExtraEleDmg = scanMaxVMax(baseOrDesecratedMods, (n) => EXTRA_ELE_DMG_TEMPLATES.has(n));
  if (maxExtraEleDmg > 0) {
    const extraEleComponents = buildComponentsForPseudoKind({
      pseudoKind: 'total_extra_ele_dmg',
      tradeStats,
      hintHashes,
    });
    result.push({
      id: `${categoryId}::pseudo::total_extra_ele_dmg`,
      group: 'PseudoTotalExtraElementalDamage',
      categoryId,
      text: 'Gain #% of Damage as Extra Elemental',
      affixType: 'prefix',
      pool: 'base',
      poolLabel: 'Pseudo',
      isRangeMod: false,
      isLocal: false,
      isPseudo: true,
      pseudoKind: 'total_extra_ele_dmg',
      pseudoMeta: {
        vMaxPrimary: maxExtraEleDmg,
        vMaxEle: maxExtraEleDmg,
        eleSourceLabel: `T1 Extra Elemental (${formatNumberCompact(maxExtraEleDmg)}%)`,
        subtitle: `Extra Fire + Cold + Lightning · T1 ${formatNumberCompact(maxExtraEleDmg)}%`,
        tooltip:
          'Sums Gain #% of Damage as Extra Fire, Cold & Lightning Damage equally (excludes Chaos/Physical).',
        components: extraEleComponents,
      },
      tradeStatId: extraEleComponents.length > 0 ? 'pseudo::total_extra_ele_dmg' : undefined,
      tradeStatText: `Auto-expands to ${extraEleComponents.length} Extra Elemental Trade stats`,
      tiers: [
        {
          id: `${categoryId}::pseudo::extra_ele_t1`,
          name: `T1 Extra Elemental (${formatNumberCompact(maxExtraEleDmg)}%)`,
          tierNumber: 1,
          requiredLevel: 1,
          values: [{ min: maxExtraEleDmg, max: maxExtraEleDmg }],
        },
      ],
    });
  }

  return result;
}

/**
 * Backwards-compatible builder that returns ONLY the two resistance pseudo mods
 * (`total_ele_res` and `total_all_res`) when called directly by legacy code/tests.
 */
export function buildPseudoResistanceMods(params: {
  categoryId: string;
  categoryMods: ModDefinition[];
  maxIlvl: number;
  tradeStats: TradeStatEntry[];
}): ModDefinition[] {
  return buildAllPseudoMods(params).filter(
    (m) => m.pseudoKind === 'total_ele_res' || m.pseudoKind === 'total_all_res'
  );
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
