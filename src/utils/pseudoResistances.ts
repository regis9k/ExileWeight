import {
  BaseItemEntry,
  ManualStatMappings,
  ModDefinition,
  PseudoModKind,
  PseudoStatComponent,
  TradeStatEntry,
  TradeStatGroup,
} from '../types/poe2';
import {
  StatLookupIndex,
  getOrBuildStatLookupIndex,
  getPseudoManualMappingKey,
  normalizeStatTemplate,
  stripLocalSuffix,
} from './statMatcher';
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

const ALLOWED_PSEUDO_STAT_TYPE_LIST = ['explicit', 'implicit', 'desecrated'] as const;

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

// --- Pre-normalized Native Pseudo Templates (module-scope constants) ---
// CRITICAL: `total_attributes` matches ONLY `+# total to attributes` (sum of Str+Dex+Int),
// NEVER `+# total to all attributes` (which only counts `+to all Attributes` rolls).
const NATIVE_PSEUDO_TEMPLATES_BY_KIND: Partial<Record<PseudoModKind, readonly string[]>> = {
  total_attributes: ['+# total to attributes', '# total to attributes'],
  total_strength: ['+# total to strength', '# total to strength'],
  total_dexterity: ['+# total to dexterity', '# total to dexterity'],
  total_intelligence: ['+# total to intelligence', '# total to intelligence'],
  total_max_life: [
    '+# total maximum life',
    '# total maximum life',
    '+# total to maximum life',
    '# total to maximum life',
  ],
  total_ele_res: [
    '+#% total elemental resistance',
    '#% total elemental resistance',
    '+#% total to elemental resistance',
    '#% total to elemental resistance',
    '+#% total elemental resistances',
    '#% total elemental resistances',
  ],
  total_all_res: [
    '+#% total resistance',
    '#% total resistance',
    '+#% total to resistance',
    '#% total to resistance',
    '+#% total all resistances',
    '#% total all resistances',
    '+#% total elemental and chaos resistance',
    '#% total elemental and chaos resistance',
  ],
  total_max_mana: [
    '+# total maximum mana',
    '# total maximum mana',
    '+# total to maximum mana',
    '# total to maximum mana',
  ],
  total_spirit: [
    '+# total spirit',
    '# total spirit',
    '+# total to spirit',
    '# total to spirit',
  ],
};

const NATIVE_PSEUDO_ELE_RES_TEMPLATES = NATIVE_PSEUDO_TEMPLATES_BY_KIND.total_ele_res!;

const NATIVE_PSEUDO_CHAOS_RES_TEMPLATES = [
  '+#% total chaos resistance',
  '#% total chaos resistance',
  '+#% total to chaos resistance',
  '#% total to chaos resistance',
] as const;

// --- Pre-built Static Template Lists (avoid per-call allocations/spreading) ---
const SINGLE_ELE_RES_LIST = Array.from(SINGLE_ELE_RES_TEMPLATES);
const DUAL_ELE_RES_LIST = Array.from(DUAL_ELE_RES_TEMPLATES);
const ALL_ELE_RES_LIST = [ALL_ELE_RES_TEMPLATE] as const;
const CHAOS_RES_LIST = [CHAOS_RES_TEMPLATE] as const;
const ELE_CHAOS_RES_LIST = Array.from(ELE_CHAOS_RES_TEMPLATES);
const ALL_RES_INCLUDING_CHAOS_LIST = Array.from(ALL_RES_INCLUDING_CHAOS_TEMPLATES);
const ANY_RES_IMPLICIT_LIST = [
  ...SINGLE_ELE_RES_LIST,
  ALL_ELE_RES_TEMPLATE,
  CHAOS_RES_TEMPLATE,
  ...DUAL_ELE_RES_LIST,
] as const;

const ATTR_SINGLE_LIST = [STR_TEMPLATE, DEX_TEMPLATE, INT_TEMPLATE] as const;
const ATTR_DUAL_LIST = [
  ...DUAL_STR_DEX_TEMPLATES,
  ...DUAL_STR_INT_TEMPLATES,
  ...DUAL_DEX_INT_TEMPLATES,
] as const;
const ATTR_ALL_LIST = Array.from(ALL_ATTR_TEMPLATES);
const STR_SOURCE_LIST = [
  STR_TEMPLATE,
  ...DUAL_STR_DEX_TEMPLATES,
  ...DUAL_STR_INT_TEMPLATES,
  ...ALL_ATTR_TEMPLATES,
] as const;
const DEX_SOURCE_LIST = [
  DEX_TEMPLATE,
  ...DUAL_STR_DEX_TEMPLATES,
  ...DUAL_DEX_INT_TEMPLATES,
  ...ALL_ATTR_TEMPLATES,
] as const;
const INT_SOURCE_LIST = [
  INT_TEMPLATE,
  ...DUAL_STR_INT_TEMPLATES,
  ...DUAL_DEX_INT_TEMPLATES,
  ...ALL_ATTR_TEMPLATES,
] as const;
const FLAT_LIFE_LIST = [FLAT_LIFE_TEMPLATE] as const;
const FLAT_MANA_LIST = [FLAT_MANA_TEMPLATE] as const;
const RARITY_LIST = [RARITY_TEMPLATE] as const;
const FLAT_SPIRIT_LIST = [FLAT_SPIRIT_TEMPLATE] as const;
const LOCAL_ELE_DMG_LIST = Array.from(LOCAL_ELE_DMG_TEMPLATES);
const GLOBAL_ELE_ATTACK_DMG_LIST = Array.from(GLOBAL_ELE_ATTACK_DMG_TEMPLATES);
const EXTRA_ELE_DMG_LIST = Array.from(EXTRA_ELE_DMG_TEMPLATES);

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

function getEntryHash(statId: string): string {
  const dot = statId.indexOf('.');
  return dot >= 0 ? statId.slice(dot + 1) : statId;
}

function isLocalEntryText(entry: TradeStatEntry): boolean {
  if (/\(local\)/i.test(entry.text)) return true;
  if (entry.aliases) {
    for (const alias of entry.aliases) {
      if (/\(local\)/i.test(alias)) return true;
    }
  }
  return false;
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
 * O(1) lookup of all allowed-pool (`explicit`, `implicit`, `desecrated`) TradeStatEntry records
 * matching any of the provided normalized templates via `statIndex.byTypeAndNormalizedText`.
 */
function collectEntriesByTemplates(
  statIndex: StatLookupIndex,
  templates: readonly string[]
): TradeStatEntry[] {
  const collected: TradeStatEntry[] = [];
  const seen = new Set<string>();
  for (const tpl of templates) {
    for (const poolType of ALLOWED_PSEUDO_STAT_TYPE_LIST) {
      const hits = statIndex.byTypeAndNormalizedText.get(`${poolType}::${tpl}`);
      if (!hits) continue;
      for (const entry of hits) {
        if (!seen.has(entry.id)) {
          seen.add(entry.id);
          collected.push(entry);
        }
      }
    }
  }
  return collected;
}

/**
 * Selects up to one canonical TradeStatEntry per pool type (`explicit`, `implicit`, `desecrated`)
 * for each exact sign-agnostic template in `templates` using O(1) indexed Map lookups,
 * verified hashes, and category-resolved Trade stat IDs to avoid duplicate or wrong-scope IDs.
 */
function resolveCanonicalEntriesByTemplates(params: {
  statIndex: StatLookupIndex;
  templates: readonly string[];
  localMode?: 'any' | 'prefer_local' | 'prefer_global';
  hintHashes?: Set<string>;
}): TradeStatEntry[] {
  const { statIndex, templates, localMode = 'prefer_global', hintHashes } = params;
  const pickedById = new Map<string, TradeStatEntry>();

  for (const tpl of templates) {
    const prefKey = localMode === 'prefer_local' ? `${tpl}::local` : tpl;
    const preferredHashes = PREFERRED_STAT_HASHES[prefKey] ?? PREFERRED_STAT_HASHES[tpl] ?? [];

    for (const poolType of ALLOWED_PSEUDO_STAT_TYPE_LIST) {
      const candidates = statIndex.byTypeAndNormalizedText.get(`${poolType}::${tpl}`);
      if (!candidates || candidates.length === 0) continue;

      if (candidates.length === 1) {
        const only = candidates[0];
        if (
          localMode === 'prefer_local' ||
          !isLocalEntryText(only) ||
          preferredHashes.includes(getEntryHash(only.id))
        ) {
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
  statIndex: StatLookupIndex,
  templates: readonly string[]
): TradeStatEntry | undefined {
  for (const tpl of templates) {
    const nativeId = statIndex.pseudoByNormalizedText.get(tpl);
    if (nativeId) {
      const entry = statIndex.byId.get(nativeId);
      if (entry) return entry;
    }
    const hits = statIndex.byTypeAndNormalizedText.get(`pseudo::${tpl}`);
    if (hits && hits.length > 0) return hits[0];
  }
  return undefined;
}

/**
 * O(1) lookup resolving an ExileWeight `PseudoModKind` to its exact native PoE 2 Trade `pseudo.*` stat ID
 * via `statIndex.pseudoByNormalizedText`. Returns `undefined` when no native `pseudo.*` stat exists
 * in the active Trade catalog (triggering automatic constituent expansion fallback).
 */
export function resolveNativePseudoStatId(
  pseudoKind: PseudoModKind,
  statIndex: StatLookupIndex
): string | undefined {
  const templates = NATIVE_PSEUDO_TEMPLATES_BY_KIND[pseudoKind];
  if (!templates) return undefined;
  for (const tpl of templates) {
    const id = statIndex.pseudoByNormalizedText.get(tpl);
    if (id) return id;
  }
  return undefined;
}

/**
 * O(1) lookup returning the full native `TradeStatEntry` for a `PseudoModKind` when present in `tradeStats`.
 */
export function resolveNativePseudoStatEntry(
  pseudoKind: PseudoModKind,
  statIndex: StatLookupIndex
): TradeStatEntry | undefined {
  const id = resolveNativePseudoStatId(pseudoKind, statIndex);
  return id ? statIndex.byId.get(id) : undefined;
}

/**
 * Checks whether the user explicitly overrode a Pseudo Mod's Trade stat ID via `overrideStatId` or `manualMappings`.
 */
export function resolvePseudoOverrideStatId(
  mod: Pick<ModDefinition, 'id' | 'pseudoKind'>,
  manualMappings?: ManualStatMappings,
  overrideStatId?: string
): string | undefined {
  if (overrideStatId && overrideStatId.trim()) return overrideStatId.trim();
  if (!manualMappings) return undefined;
  const direct = manualMappings[mod.id]?.statId;
  if (direct && direct.trim()) return direct.trim();
  if (mod.pseudoKind) {
    const byKind = manualMappings[getPseudoManualMappingKey(mod.pseudoKind)]?.statId;
    if (byKind && byKind.trim()) return byKind.trim();
  }
  return undefined;
}

/**
 * Builds the exact list of `PseudoStatComponent`s for a given `PseudoModKind` via O(1) Map lookups.
 * Prefers a single native PoE 2 `pseudo.*` stat whenever present in `statIndex.pseudoByNormalizedText`,
 * falling back cleanly to constituent explicit/implicit/desecrated expansion when absent.
 */
function buildComponentsForPseudoKind(params: {
  pseudoKind: PseudoModKind;
  statIndex: StatLookupIndex;
  isLocalWeapon?: boolean;
  hintHashes?: Set<string>;
}): PseudoStatComponent[] {
  const { pseudoKind, statIndex, isLocalWeapon = false, hintHashes } = params;

  const nativePseudoId = resolveNativePseudoStatId(pseudoKind, statIndex);
  if (nativePseudoId) {
    return [{ statId: nativePseudoId, primaryFactor: 1, rawReqFactor: 1 }];
  }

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
      pushEntries(collectEntriesByTemplates(statIndex, SINGLE_ELE_RES_LIST), 1, 1);
      pushEntries(collectEntriesByTemplates(statIndex, DUAL_ELE_RES_LIST), 2, 2);
      pushEntries(collectEntriesByTemplates(statIndex, ALL_ELE_RES_LIST), 3, 3);
      pushEntries(collectEntriesByTemplates(statIndex, ELE_CHAOS_RES_LIST), 1, 1);
      pushEntries(collectEntriesByTemplates(statIndex, ALL_RES_INCLUDING_CHAOS_LIST), 3, 3);
      break;
    }

    case 'total_all_res': {
      // Fallback when `+#% total resistance` is absent: prefer native Ele + Chaos pseudos if present, else constituents
      const pseudoEle = findNativePseudoEntry(statIndex, NATIVE_PSEUDO_ELE_RES_TEMPLATES);
      const pseudoChaos = findNativePseudoEntry(statIndex, NATIVE_PSEUDO_CHAOS_RES_TEMPLATES);

      if (pseudoEle) {
        pushEntries([pseudoEle], 1, 1);
      } else {
        pushEntries(collectEntriesByTemplates(statIndex, SINGLE_ELE_RES_LIST), 1, 1);
        pushEntries(collectEntriesByTemplates(statIndex, DUAL_ELE_RES_LIST), 2, 2);
        pushEntries(collectEntriesByTemplates(statIndex, ALL_ELE_RES_LIST), 3, 3);
      }

      if (pseudoChaos) {
        pushEntries([pseudoChaos], 0, 1, 1);
      } else {
        pushEntries(collectEntriesByTemplates(statIndex, CHAOS_RES_LIST), 0, 1, 1);
        pushEntries(collectEntriesByTemplates(statIndex, ELE_CHAOS_RES_LIST), 1, 2, 1);
        pushEntries(collectEntriesByTemplates(statIndex, ALL_RES_INCLUDING_CHAOS_LIST), 3, 4, 1);
      }
      break;
    }

    case 'total_attributes': {
      pushEntries(
        resolveCanonicalEntriesByTemplates({
          statIndex,
          templates: ATTR_SINGLE_LIST,
          hintHashes,
        }),
        1,
        1
      );
      pushEntries(
        resolveCanonicalEntriesByTemplates({
          statIndex,
          templates: ATTR_DUAL_LIST,
          hintHashes,
        }),
        2,
        2
      );
      pushEntries(
        resolveCanonicalEntriesByTemplates({
          statIndex,
          templates: ATTR_ALL_LIST,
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
          statIndex,
          templates: STR_SOURCE_LIST,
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
          statIndex,
          templates: DEX_SOURCE_LIST,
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
          statIndex,
          templates: INT_SOURCE_LIST,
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
          statIndex,
          templates: FLAT_LIFE_LIST,
          hintHashes,
        }),
        1,
        1
      );
      pushEntries(
        resolveCanonicalEntriesByTemplates({
          statIndex,
          templates: STR_SOURCE_LIST,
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
          statIndex,
          templates: FLAT_MANA_LIST,
          hintHashes,
        }),
        1,
        1
      );
      pushEntries(
        resolveCanonicalEntriesByTemplates({
          statIndex,
          templates: INT_SOURCE_LIST,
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
          statIndex,
          templates: RARITY_LIST,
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
          statIndex,
          templates: FLAT_SPIRIT_LIST,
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
          statIndex,
          templates: isLocalWeapon ? LOCAL_ELE_DMG_LIST : GLOBAL_ELE_ATTACK_DMG_LIST,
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
          statIndex,
          templates: EXTRA_ELE_DMG_LIST,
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
 * Emits ONE single native `pseudo.*` filter (or user override) when available,
 * and falls back cleanly to deduplicated constituent expansion otherwise.
 */
export function expandPseudoModFilters(params: {
  mod: ModDefinition;
  multiplier: number;
  tradeStats: TradeStatEntry[];
  statIndex?: StatLookupIndex;
  manualMappings?: ManualStatMappings;
  overrideStatId?: string;
}): WeightedFilterEntry[] {
  const { mod, multiplier, tradeStats, statIndex, manualMappings, overrideStatId } = params;
  if (!mod.isPseudo || !mod.pseudoKind || !mod.pseudoMeta) return [];

  const vMaxPrimary = mod.pseudoMeta.vMaxPrimary || mod.pseudoMeta.vMaxEle;
  const wPrimary = calculateFinalWeight(vMaxPrimary, multiplier);
  const wChaos =
    mod.pseudoKind === 'total_all_res' && (mod.pseudoMeta.vMaxChaos ?? 0) > 0
      ? calculateFinalWeight(mod.pseudoMeta.vMaxChaos ?? 0, multiplier)
      : 0;

  if (wPrimary <= 0 && wChaos <= 0) return [];

  const userOverrideId = resolvePseudoOverrideStatId(mod, manualMappings, overrideStatId);
  if (userOverrideId) {
    const weight = round3(wPrimary);
    return weight > 0 ? [{ statId: userOverrideId, weight }] : [];
  }

  const index = statIndex ?? getOrBuildStatLookupIndex(tradeStats);
  const nativePseudoId = resolveNativePseudoStatId(mod.pseudoKind, index);
  if (nativePseudoId) {
    const weight = round3(wPrimary);
    return weight > 0 ? [{ statId: nativePseudoId, weight }] : [];
  }

  const components =
    mod.pseudoMeta.components && mod.pseudoMeta.components.length > 0
      ? mod.pseudoMeta.components
      : buildComponentsForPseudoKind({
          pseudoKind: mod.pseudoKind,
          statIndex: index,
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
  statIndex?: StatLookupIndex;
  manualMappings?: ManualStatMappings;
  overrideStatId?: string;
}): WeightedFilterEntry[] {
  const {
    pseudoKind,
    vMaxEle,
    vMaxChaos = 0,
    multiplier,
    tradeStats,
    statIndex,
    manualMappings,
    overrideStatId,
  } = params;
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
  return expandPseudoModFilters({
    mod: syntheticMod,
    multiplier,
    tradeStats,
    statIndex,
    manualMappings,
    overrideStatId,
  });
}

export type PseudoModRequiredConstraint =
  | { kind: 'and'; filter: RequiredFilterEntry }
  | { kind: 'group'; group: TradeStatGroup };

export type PseudoResistanceRequiredConstraint = PseudoModRequiredConstraint;

/**
 * Builds the safe Required (`REQ`) constraint for ANY of the 12 Pseudo Mods:
 * - Whenever a native PoE 2 `pseudo.*` stat ID (or user override) resolves, emits ONE single
 *   filter directly inside the main `AND` group (zero extra raw-weight group workaround).
 * - Only when no native `pseudo.*` stat exists in `tradeStats`, falls back to a dedicated
 *   `type: 'weight'` stat group with `value: { min: reqMin || 1 }` and unnormalized raw unit weights.
 */
export function buildPseudoModRequiredConstraint(params: {
  mod: ModDefinition;
  reqMin?: number;
  tradeStats: TradeStatEntry[];
  statIndex?: StatLookupIndex;
  manualMappings?: ManualStatMappings;
  overrideStatId?: string;
}): PseudoModRequiredConstraint | null {
  const { mod, reqMin, tradeStats, statIndex, manualMappings, overrideStatId } = params;
  if (!mod.isPseudo || !mod.pseudoKind) return null;

  const validMin =
    reqMin !== undefined && Number.isFinite(reqMin) && reqMin > 0 ? reqMin : undefined;

  const userOverrideId = resolvePseudoOverrideStatId(mod, manualMappings, overrideStatId);
  if (userOverrideId) {
    return {
      kind: 'and',
      filter: {
        statId: userOverrideId,
        ...(validMin !== undefined ? { min: validMin } : {}),
      },
    };
  }

  const index = statIndex ?? getOrBuildStatLookupIndex(tradeStats);
  const nativePseudoId = resolveNativePseudoStatId(mod.pseudoKind, index);
  if (nativePseudoId) {
    return {
      kind: 'and',
      filter: {
        statId: nativePseudoId,
        ...(validMin !== undefined ? { min: validMin } : {}),
      },
    };
  }

  const components =
    mod.pseudoMeta?.components && mod.pseudoMeta.components.length > 0
      ? mod.pseudoMeta.components
      : buildComponentsForPseudoKind({
          pseudoKind: mod.pseudoKind,
          statIndex: index,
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
 * Resolves the Trade `stat_id`(s) for a Pseudo Mod via O(1) lookup,
 * used when a Pseudo Mod is marked `NOT` or placed inside a `COUNT` group.
 * Emits a single `[nativePseudoId]` (or `[userOverrideId]`) whenever available,
 * falling back cleanly to deduplicated constituent stat IDs otherwise.
 */
export function resolvePseudoModStatIds(params: {
  mod: ModDefinition;
  tradeStats: TradeStatEntry[];
  statIndex?: StatLookupIndex;
  manualMappings?: ManualStatMappings;
  overrideStatId?: string;
}): string[] {
  const { mod, tradeStats, statIndex, manualMappings, overrideStatId } = params;
  if (!mod.isPseudo || !mod.pseudoKind) return [];

  const userOverrideId = resolvePseudoOverrideStatId(mod, manualMappings, overrideStatId);
  if (userOverrideId) return [userOverrideId];

  const index = statIndex ?? getOrBuildStatLookupIndex(tradeStats);
  const nativePseudoId = resolveNativePseudoStatId(mod.pseudoKind, index);
  if (nativePseudoId) return [nativePseudoId];

  const components =
    mod.pseudoMeta?.components && mod.pseudoMeta.components.length > 0
      ? mod.pseudoMeta.components
      : buildComponentsForPseudoKind({
          pseudoKind: mod.pseudoKind,
          statIndex: index,
          isLocalWeapon: mod.pseudoMeta?.isLocalWeapon,
        });

  const seen = new Set<string>();
  const ids: string[] = [];
  for (const comp of components) {
    if (!comp.statId || seen.has(comp.statId)) continue;
    seen.add(comp.statId);
    ids.push(comp.statId);
  }
  return ids;
}

/**
 * Backwards-compatible wrapper for building Required (`REQ`) constraints on resistance pseudo mods.
 */
export function buildPseudoResistanceRequiredConstraint(params: {
  pseudoKind: PseudoResistanceKind;
  reqMin?: number;
  tradeStats: TradeStatEntry[];
  statIndex?: StatLookupIndex;
}): PseudoResistanceRequiredConstraint | null {
  const { pseudoKind, reqMin, tradeStats, statIndex } = params;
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
  return buildPseudoModRequiredConstraint({ mod: syntheticMod, reqMin, tradeStats, statIndex });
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
  statIndex?: StatLookupIndex;
}): ModDefinition[] {
  const {
    categoryId,
    categoryMods,
    categoryBaseItems = [],
    maxIlvl,
    tradeStats,
    statIndex: providedStatIndex,
  } = params;

  const statIndex = providedStatIndex ?? getOrBuildStatLookupIndex(tradeStats);

  // Pre-normalize each non-pseudo non-hybrid mod text ONCE instead of 18+ repeated scans
  interface IndexedCategoryMod {
    mod: ModDefinition;
    norm: string;
  }
  const baseMods: IndexedCategoryMod[] = [];
  const baseOrDesecratedMods: IndexedCategoryMod[] = [];
  const poolRollMods: IndexedCategoryMod[] = [];

  // Collect resolved Trade stat hashes from category mods as hints for canonical matching
  const hintHashes = new Set<string>();
  for (const mod of categoryMods) {
    if (mod.isPseudo) continue;
    if (mod.tradeStatId) hintHashes.add(getEntryHash(mod.tradeStatId));
    if (mod.isHybrid) continue;
    const isBase = mod.pool === 'base';
    const isDes = mod.pool === 'desecrated';
    const isPoolRoll = isBase || isDes || mod.pool === 'corrupted' || mod.pool === 'essence';
    if (!isPoolRoll) continue;
    const item: IndexedCategoryMod = { mod, norm: getSignAgnosticModText(mod.text) };
    poolRollMods.push(item);
    if (isBase) {
      baseMods.push(item);
      baseOrDesecratedMods.push(item);
    } else if (isDes) {
      baseOrDesecratedMods.push(item);
    }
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

  const hasImplicitTemplate = (templates: readonly string[]): boolean => {
    for (const tpl of templates) {
      if (implicitMaxByTemplate.has(tpl)) return true;
    }
    return false;
  };

  const maxImplicitVal = (templates: readonly string[]): number => {
    let best = 0;
    for (const tpl of templates) {
      const val = implicitMaxByTemplate.get(tpl) ?? 0;
      if (val > best) best = val;
    }
    return best;
  };

  const scanMaxVMax = (
    mods: IndexedCategoryMod[],
    predicate: (norm: string, mod: ModDefinition) => boolean
  ): number => {
    let best = 0;
    for (const { mod, norm } of mods) {
      if (!predicate(norm, mod)) continue;
      const summary = computeModRollSummary(mod, maxIlvl);
      if (summary.vMax > best) best = summary.vMax;
    }
    return best;
  };

  const hasMatchingMod = (
    mods: IndexedCategoryMod[],
    predicate: (norm: string, mod: ModDefinition) => boolean
  ): boolean => {
    for (const { mod, norm } of mods) {
      if (predicate(norm, mod)) return true;
    }
    return false;
  };

  const result: ModDefinition[] = [];

  const resolvePseudoDisplayMeta = (
    kind: PseudoModKind,
    components: PseudoStatComponent[],
    fallbackText: string
  ) => {
    const nativeEntry = resolveNativePseudoStatEntry(kind, statIndex);
    return {
      nativePseudoStatId: nativeEntry?.id,
      nativePseudoStatText: nativeEntry?.text,
      tradeStatId: nativeEntry
        ? nativeEntry.id
        : components.length > 0
          ? `pseudo::${kind}`
          : undefined,
      tradeStatText: nativeEntry ? nativeEntry.text : fallbackText,
    };
  };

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
    hasImplicitTemplate(ANY_RES_IMPLICIT_LIST);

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
      statIndex,
      hintHashes,
    });
    const eleNative = resolvePseudoDisplayMeta(
      'total_ele_res',
      eleComponents,
      `Auto-expands to ${eleComponents.length} Ele Res Trade stats (Implicits + Explicits + Desecrated)`
    );
    const allComponents = buildComponentsForPseudoKind({
      pseudoKind: 'total_all_res',
      statIndex,
      hintHashes,
    });
    const allNative = resolvePseudoDisplayMeta(
      'total_all_res',
      allComponents,
      `Auto-expands to ${allComponents.length} Ele + Chaos Res Trade stats (Implicits + Explicits + Desecrated)`
    );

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
        nativePseudoStatId: eleNative.nativePseudoStatId,
        nativePseudoStatText: eleNative.nativePseudoStatText,
        components: eleComponents,
      },
      tradeStatId: eleNative.tradeStatId,
      tradeStatText: eleNative.tradeStatText,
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
        nativePseudoStatId: allNative.nativePseudoStatId,
        nativePseudoStatText: allNative.nativePseudoStatText,
        components: allComponents,
      },
      tradeStatId: allNative.tradeStatId,
      tradeStatText: allNative.tradeStatText,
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
    hasImplicitTemplate(STR_SOURCE_LIST);

  const hasDexSource =
    maxDexAny > 0 ||
    maxAllAttrAny > 0 ||
    hasMatchingMod(poolRollMods, (n) => DUAL_STR_DEX_TEMPLATES.has(n) || DUAL_DEX_INT_TEMPLATES.has(n)) ||
    hasImplicitTemplate(DEX_SOURCE_LIST);

  const hasIntSource =
    maxIntAny > 0 ||
    maxAllAttrAny > 0 ||
    hasMatchingMod(poolRollMods, (n) => DUAL_STR_INT_TEMPLATES.has(n) || DUAL_DEX_INT_TEMPLATES.has(n)) ||
    hasImplicitTemplate(INT_SOURCE_LIST);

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
      statIndex,
      hintHashes,
    });
    const attrNative = resolvePseudoDisplayMeta(
      'total_attributes',
      attrComponents,
      `Auto-expands to ${attrComponents.length} Attribute Trade stats`
    );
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
        nativePseudoStatId: attrNative.nativePseudoStatId,
        nativePseudoStatText: attrNative.nativePseudoStatText,
        components: attrComponents,
      },
      tradeStatId: attrNative.tradeStatId,
      tradeStatText: attrNative.tradeStatText,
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
      statIndex,
      hintHashes,
    });
    const strNative = resolvePseudoDisplayMeta(
      'total_strength',
      strComponents,
      `Auto-expands to ${strComponents.length} Strength Trade stats`
    );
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
        nativePseudoStatId: strNative.nativePseudoStatId,
        nativePseudoStatText: strNative.nativePseudoStatText,
        components: strComponents,
      },
      tradeStatId: strNative.tradeStatId,
      tradeStatText: strNative.tradeStatText,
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
      statIndex,
      hintHashes,
    });
    const dexNative = resolvePseudoDisplayMeta(
      'total_dexterity',
      dexComponents,
      `Auto-expands to ${dexComponents.length} Dexterity Trade stats`
    );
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
        nativePseudoStatId: dexNative.nativePseudoStatId,
        nativePseudoStatText: dexNative.nativePseudoStatText,
        components: dexComponents,
      },
      tradeStatId: dexNative.tradeStatId,
      tradeStatText: dexNative.tradeStatText,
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
      statIndex,
      hintHashes,
    });
    const intNative = resolvePseudoDisplayMeta(
      'total_intelligence',
      intComponents,
      `Auto-expands to ${intComponents.length} Intelligence Trade stats`
    );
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
        nativePseudoStatId: intNative.nativePseudoStatId,
        nativePseudoStatText: intNative.nativePseudoStatText,
        components: intComponents,
      },
      tradeStatId: intNative.tradeStatId,
      tradeStatText: intNative.tradeStatText,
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
  const hasFlatLifeImplicit = hasImplicitTemplate(FLAT_LIFE_LIST);
  if (maxFlatLifeAny > 0 || hasFlatLifeImplicit) {
    const vMaxLife =
      maxFlatLifeAny > 0
        ? maxFlatLifeAny
        : maxImplicitVal(FLAT_LIFE_LIST) || 139;
    const lifeComponents = buildComponentsForPseudoKind({
      pseudoKind: 'total_max_life',
      statIndex,
      hintHashes,
    });
    const lifeNative = resolvePseudoDisplayMeta(
      'total_max_life',
      lifeComponents,
      `Auto-expands to ${lifeComponents.length} Effective Life Trade stats (Flat Life + 2× Str)`
    );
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
        nativePseudoStatId: lifeNative.nativePseudoStatId,
        nativePseudoStatText: lifeNative.nativePseudoStatText,
        components: lifeComponents,
      },
      tradeStatId: lifeNative.tradeStatId,
      tradeStatText: lifeNative.tradeStatText,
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
  const hasFlatManaImplicit = hasImplicitTemplate(FLAT_MANA_LIST);
  if (maxFlatManaAny > 0 || hasFlatManaImplicit) {
    const vMaxMana =
      maxFlatManaAny > 0
        ? maxFlatManaAny
        : maxImplicitVal(FLAT_MANA_LIST) || 114;
    const manaComponents = buildComponentsForPseudoKind({
      pseudoKind: 'total_max_mana',
      statIndex,
      hintHashes,
    });
    const manaNative = resolvePseudoDisplayMeta(
      'total_max_mana',
      manaComponents,
      `Auto-expands to ${manaComponents.length} Effective Mana Trade stats (Flat Mana + 2× Int)`
    );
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
        nativePseudoStatId: manaNative.nativePseudoStatId,
        nativePseudoStatText: manaNative.nativePseudoStatText,
        components: manaComponents,
      },
      tradeStatId: manaNative.tradeStatId,
      tradeStatText: manaNative.tradeStatText,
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
  const hasRarityImplicit = hasImplicitTemplate(RARITY_LIST);
  if (maxRarityAny > 0 || hasRarityImplicit) {
    const vMaxRarity =
      maxRarityAny > 0
        ? maxRarityAny
        : maxImplicitVal(RARITY_LIST) || 25;
    const rarityComponents = buildComponentsForPseudoKind({
      pseudoKind: 'total_rarity',
      statIndex,
      hintHashes,
    });
    const rarityNative = resolvePseudoDisplayMeta(
      'total_rarity',
      rarityComponents,
      `Auto-expands to ${rarityComponents.length} Item Rarity Trade stats`
    );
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
        nativePseudoStatId: rarityNative.nativePseudoStatId,
        nativePseudoStatText: rarityNative.nativePseudoStatText,
        components: rarityComponents,
      },
      tradeStatId: rarityNative.tradeStatId,
      tradeStatText: rarityNative.tradeStatText,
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
    const hasFlatSpiritImplicit = hasImplicitTemplate(FLAT_SPIRIT_LIST);
    if (maxFlatSpiritAny > 0 || hasFlatSpiritImplicit) {
      const vMaxSpirit =
        maxFlatSpiritAny > 0
          ? maxFlatSpiritAny
          : maxImplicitVal(FLAT_SPIRIT_LIST) || 50;
      const spiritComponents = buildComponentsForPseudoKind({
        pseudoKind: 'total_spirit',
        statIndex,
        hintHashes,
      });
      const spiritNative = resolvePseudoDisplayMeta(
        'total_spirit',
        spiritComponents,
        `Auto-expands to ${spiritComponents.length} flat Spirit Trade stats`
      );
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
          nativePseudoStatId: spiritNative.nativePseudoStatId,
          nativePseudoStatText: spiritNative.nativePseudoStatText,
          components: spiritComponents,
        },
        tradeStatId: spiritNative.tradeStatId,
        tradeStatText: spiritNative.tradeStatText,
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
      statIndex,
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
      statIndex,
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
  statIndex?: StatLookupIndex;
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
  selectedMods: Array<{ mod: ModDefinition; mode?: string }>
): ResistanceDoubleCountConflict {
  let hasElePseudo = false;
  let hasAllPseudo = false;

  for (const { mod, mode } of selectedMods) {
    if (mode === 'not') continue;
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

  for (const { mod, mode } of selectedMods) {
    if (mode === 'not') continue;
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
