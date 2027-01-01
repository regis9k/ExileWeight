import {
  HolisticTargetMode,
  ManualStatMappings,
  ModDefinition,
  TradeStatEntry,
} from '../types/poe2';

/**
 * Strips PoE 2 inline tooltip hyperlink markup from stat description strings:
 * - `[Resistances|Cold Resistance]` -> `Cold Resistance`
 * - `[Chaos]` -> `Chaos`
 */
export function cleanPoe2Markup(text: string): string {
  return text
    .replace(/\[[^|\]]+\|([^\]]+)\]/g, '$1')
    .replace(/\[([^\]]+)\]/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes a stat template for robust matching between RePoE stat_translations
 * and the official PoE 2 Trade API stats catalog:
 * - Cleans PoE 2 inline tooltip markup
 * - Case-insensitive with normalized whitespace
 * - Tolerant `+` handling (`+#` and `#` normalize identically)
 */
export function normalizeStatTemplate(text: string): string {
  return cleanPoe2Markup(text)
    .replace(/\r?\n/g, ' ')
    .replace(/[–—]/g, '-')
    .replace(/\(\s*-?\d+(?:\.\d+)?\s*(?:to|-)\s*-?\d+(?:\.\d+)?\s*\)/gi, '#')
    .replace(/(?<![a-zA-Z])(?:\+|-)?\d+(?:\.\d+)?(?:\s*to\s*(?:\+|-)?\d+(?:\.\d+)?)?(?=%|\b)/gi, (match) => {
      return /\bto\b/i.test(match) ? '# to #' : '#';
    })
    .replace(/\+\s*#/g, '#')
    .replace(/#%/g, '#%')
    .replace(/\.\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Strips trailing "(Local)" tag to allow fallback comparison while preserving local awareness.
 */
export function stripLocalSuffix(normalized: string): string {
  return normalized.replace(/\s*\(local\)\s*$/i, '').trim();
}

const STEM_WORD_REPLACEMENTS: Record<string, string> = {
  penetrates: 'penetrate',
  attacks: 'attack',
  spells: 'spell',
  skills: 'skill',
  requirements: 'requirement',
  resistances: 'resistance',
  attributes: 'attribute',
  grants: 'grant',
  gains: 'gain',
  leeches: 'leech',
  charges: 'charge',
  enemies: 'enemy',
  allies: 'ally',
  deals: 'deal',
  hits: 'hit',
  strikes: 'hit',
  strike: 'hit',
  items: 'item',
  found: 'found',
};

/**
 * Applies pluralization/synonym stemming to an already-normalized stat template.
 */
function normalizeStemFromNormalized(normalizedText: string): string {
  const base = normalizedText
    .replace(/\bcritical strikes?\b/g, 'critical hit')
    .replace(/\bspirit reservation efficiency of skills\b/g, 'spirit reservation efficiency')
    .replace(/\breservation efficiency of skills\b/g, 'reservation efficiency')
    .replace(/\bof items found\b/g, 'of item found');

  return base
    .split(/\s+/)
    .map((w) => STEM_WORD_REPLACEMENTS[w] ?? w)
    .join(' ')
    .trim();
}

/**
 * Pluralization/synonym-tolerant template normalizer for minor PoE 2 phrasing mismatches
 * (e.g., `Penetrate` vs `Penetrates`, `Critical Strike` vs `Critical Hit`, `Reservation Efficiency of Skills`).
 */
export function normalizeStemTemplate(text: string): string {
  return normalizeStemFromNormalized(normalizeStatTemplate(text));
}

export interface ParsedTradeStatsResult {
  entries: TradeStatEntry[];
  emptyPrefixStatId?: string;
  emptySuffixStatId?: string;
}

interface ExiledExchangeStatObj {
  id?: string;
  ref?: string;
  matchers?: Array<{ string?: string; negate?: boolean }>;
  trade?: {
    ids?: Record<string, string[]>;
  };
  /** Exiled Exchange 2 Patch 1.0+ wrapper for ambiguous local/global stats (e.g. Armour, Attack Speed, Movement Speed, Spirit) */
  resolve?: {
    strat?: string;
    test?: Array<string | Record<string, unknown> | null>;
  };
  stats?: ExiledExchangeStatObj[];
}

/**
 * Extracts all TradeStatEntry records from an Exiled Exchange 2 NDJSON/JSON stat object
 * (including Patch 1.0+ `{ resolve, stats: [...] }` wrapper objects), preserving `(Local)` annotations,
 * `ref` metadata, exact RePoE `id` (`repoeStatId`), and alternate `matchers[].string` aliases.
 */
function extractExiledExchangeEntries(
  obj: ExiledExchangeStatObj,
  pushEntry: (
    id: unknown,
    text: unknown,
    type: unknown,
    aliases?: string[],
    ref?: string,
    repoeStatId?: string
  ) => void,
  resolveHint?: string | Record<string, unknown> | null
): void {
  // Handle Exiled Exchange 2 Patch 1.0+ multi-stat wrapper: { resolve: { strat, test }, stats: [...] }
  if (Array.isArray(obj?.stats) && obj.stats.length > 0) {
    const tests = Array.isArray(obj.resolve?.test) ? obj.resolve!.test : [];
    for (let i = 0; i < obj.stats.length; i++) {
      const child = obj.stats[i];
      if (child && typeof child === 'object') {
        extractExiledExchangeEntries(child, pushEntry, tests[i] ?? null);
      }
    }
    return;
  }

  if (!obj?.trade?.ids || typeof obj.trade.ids !== 'object') return;
  const rawRepoeId =
    typeof obj.id === 'string' && obj.id.trim() && !obj.id.includes('.') ? obj.id.trim() : undefined;

  const isResolveLocal =
    resolveHint === 'ARMOUR' ||
    resolveHint === 'WEAPON' ||
    Boolean(rawRepoeId && /^local_/i.test(rawRepoeId));

  const rawRefText = typeof obj.ref === 'string' && obj.ref.trim() ? obj.ref.trim() : undefined;
  const refText =
    rawRefText && isResolveLocal && !/\(local\)/i.test(rawRefText)
      ? `${rawRefText} (Local)`
      : rawRefText;

  const matcherStrings = Array.isArray(obj.matchers)
    ? obj.matchers
        .map((m) => (typeof m?.string === 'string' ? m.string.trim() : ''))
        .filter(Boolean)
    : [];

  const canonicalText =
    refText ||
    (isResolveLocal && matcherStrings[0] && !/\(local\)/i.test(matcherStrings[0])
      ? `${matcherStrings[0]} (Local)`
      : matcherStrings[0]);
  if (!canonicalText) return;

  const isCanonicalLocal = /\(local\)/i.test(refText ?? canonicalText);
  const aliases: string[] = [];
  for (const ms of matcherStrings) {
    // Keep `(Local)` constraint intact on aliases so global mods never hijack a local Trade ID
    const candidate = isCanonicalLocal && !/\(local\)/i.test(ms) ? `${ms} (Local)` : ms;
    if (candidate.toLowerCase() !== canonicalText.toLowerCase() && !aliases.includes(candidate)) {
      aliases.push(candidate);
    }
  }

  for (const [poolType, idList] of Object.entries(obj.trade.ids)) {
    if (!Array.isArray(idList)) continue;
    for (const statId of idList) {
      if (typeof statId === 'string' && statId.trim()) {
        pushEntry(statId.trim(), canonicalText, poolType, aliases, refText, rawRepoeId);
      }
    }
  }
}

/**
 * Parses raw Trade stats from either:
 * 1) Official PoE 2 Trade API JSON: { result: [ { id, label, entries: [ { id, text, type } ] } ] }
 * 2) Flat array of TradeStatEntry objects
 * 3) NDJSON lines (used by Exiled Exchange 2 `stats.ndjson`, including Patch 1.0+ `{ resolve, stats }` wrappers)
 */
export function parseTradeStatsJson(rawText: string): ParsedTradeStatsResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('The provided Trade stats input is empty.');
  }

  const entries: TradeStatEntry[] = [];
  const entryById = new Map<string, TradeStatEntry>();

  const pushEntry = (
    id: unknown,
    text: unknown,
    type: unknown,
    aliases?: string[],
    ref?: string,
    repoeStatId?: string
  ) => {
    if (typeof id !== 'string' || typeof text !== 'string') return;
    const cleanId = id.trim();
    const cleanText = cleanPoe2Markup(text);
    // Preserve raw EE2 `ref` string cleanly (keeping any `(Local)`, `(Global)`, `(Shield)` tags intact)
    const rawRef = typeof ref === 'string' && ref.trim() ? ref.trim() : undefined;
    const cleanRepoeId =
      typeof repoeStatId === 'string' && repoeStatId.trim() ? repoeStatId.trim() : undefined;
    if (!cleanId || !cleanText) return;

    const existing = entryById.get(cleanId);
    if (existing) {
      if (
        rawRef &&
        (!existing.ref ||
          (/\(local\)|\blocal\b/i.test(rawRef) && !/\(local\)|\blocal\b/i.test(existing.ref)))
      ) {
        existing.ref = rawRef;
      }
      if (cleanRepoeId && !existing.repoeStatId) {
        existing.repoeStatId = cleanRepoeId;
      }
      if (aliases && aliases.length > 0) {
        const merged = new Set(existing.aliases ?? []);
        for (const a of aliases) {
          const cleanAlias = cleanPoe2Markup(a);
          if (cleanAlias && cleanAlias.toLowerCase() !== existing.text.toLowerCase()) {
            merged.add(cleanAlias);
          }
        }
        existing.aliases = Array.from(merged);
      }
      return;
    }

    const inferredType =
      typeof type === 'string' && type.length > 0
        ? type.toLowerCase()
        : cleanId.includes('.')
          ? cleanId.split('.')[0].toLowerCase()
          : 'explicit';

    const cleanAliases = aliases
      ?.map((a) => cleanPoe2Markup(a))
      .filter((a) => Boolean(a) && a.toLowerCase() !== cleanText.toLowerCase());

    const entry: TradeStatEntry = {
      id: cleanId,
      text: cleanText,
      type: inferredType,
      ...(rawRef ? { ref: rawRef } : {}),
      ...(cleanRepoeId ? { repoeStatId: cleanRepoeId } : {}),
      ...(cleanAliases && cleanAliases.length > 0 ? { aliases: cleanAliases } : {}),
    };
    entryById.set(cleanId, entry);
    entries.push(entry);
  };

  let parsedAsJson = false;
  try {
    const data = JSON.parse(trimmed);
    parsedAsJson = true;

    if (data && Array.isArray(data.result)) {
      for (const group of data.result) {
        if (group && Array.isArray(group.entries)) {
          const groupType = typeof group.id === 'string' ? group.id.toLowerCase() : undefined;
          for (const entry of group.entries) {
            pushEntry(
              entry?.id,
              entry?.text,
              entry?.type ?? groupType,
              undefined,
              entry?.ref,
              entry?.repoeStatId
            );
          }
        }
      }
    } else if (Array.isArray(data)) {
      for (const item of data) {
        if (item && Array.isArray(item.entries)) {
          for (const entry of item.entries) {
            pushEntry(
              entry?.id,
              entry?.text,
              entry?.type ?? item.id,
              undefined,
              entry?.ref,
              entry?.repoeStatId
            );
          }
        } else if (item?.id && item?.text) {
          pushEntry(item.id, item.text, item.type, item.aliases, item.ref, item.repoeStatId);
        } else if (item?.trade?.ids || Array.isArray(item?.stats)) {
          extractExiledExchangeEntries(item as ExiledExchangeStatObj, pushEntry);
        }
      }
    } else if (data && typeof data === 'object') {
      if (
        (data as ExiledExchangeStatObj).trade?.ids ||
        Array.isArray((data as ExiledExchangeStatObj).stats)
      ) {
        extractExiledExchangeEntries(data as ExiledExchangeStatObj, pushEntry);
      } else {
        for (const [key, val] of Object.entries(data)) {
          if (typeof val === 'string' && key.includes('.stat_')) {
            pushEntry(key, val, key.split('.')[0]);
          }
        }
      }
    }
  } catch {
    // Attempt NDJSON line-by-line parsing
  }

  if (!parsedAsJson) {
    const lines = trimmed.split(/\r?\n/);
    for (const line of lines) {
      const cleanLine = line.trim();
      if (!cleanLine) continue;
      try {
        const obj = JSON.parse(cleanLine);
        if (obj?.id && obj?.text) {
          pushEntry(obj.id, obj.text, obj.type, obj.aliases, obj.ref, obj.repoeStatId);
        } else if (obj?.trade?.ids || Array.isArray(obj?.stats)) {
          extractExiledExchangeEntries(obj as ExiledExchangeStatObj, pushEntry);
        }
      } catch {
        // Ignore malformed NDJSON lines
      }
    }
  }

  if (entries.length === 0) {
    throw new Error(
      'Could not find any PoE 2 Trade stat entries in the provided JSON. Expected the official /api/trade2/data/stats JSON structure with "result[].entries[]" or Exiled Exchange 2 stats.ndjson.'
    );
  }

  // Auto-detect Empty Prefix / Empty Suffix stat IDs (pseudo or explicit)
  let emptyPrefixStatId: string | undefined;
  let emptySuffixStatId: string | undefined;

  for (const entry of entries) {
    const norm = entry.text.toLowerCase();
    if (!emptyPrefixStatId && /empty prefix modifier|# empty prefix/.test(norm)) {
      emptyPrefixStatId = entry.id;
    }
    if (!emptySuffixStatId && /empty suffix modifier|# empty suffix/.test(norm)) {
      emptySuffixStatId = entry.id;
    }
  }

  return {
    entries,
    emptyPrefixStatId,
    emptySuffixStatId,
  };
}

const STOP_WORDS = new Set([
  'to',
  'of',
  'the',
  'with',
  'base',
  'additional',
  'local',
  'and',
  'as',
  'in',
  'on',
  'per',
  'all',
  'a',
  'an',
  'is',
  'by',
  'from',
  'this',
]);

/**
 * Extracts meaningful canonical word tokens for fallback matching between raw RePoE
 * stat IDs (e.g. `base_maximum_life`) and official Trade stat templates (`+# to maximum Life`).
 */
export function extractCanonicalTokens(text: string): string[] {
  return cleanPoe2Markup(text)
    .toLowerCase()
    .replace(/\(local\)/g, ' ')
    .replace(/[_+%#()\-–]/g, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .map((tok) => {
      if (tok === 'pct') return 'increased';
      if (tok === 'rating') return '';
      if (tok === 'resist') return 'resistance';
      return STEM_WORD_REPLACEMENTS[tok] ?? tok;
    })
    .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok));
}

export type InflatingRuneBucketKey = 'armour' | 'evasion' | 'es' | 'pdps' | 'edps' | 'dps';

export interface InflatingRuneStat {
  id: string;
  text: string;
}

export type InflatingRuneBuckets = Record<InflatingRuneBucketKey, InflatingRuneStat[]>;

const RUNE_DISQUALIFIER_RE =
  /\b(spell|spells|minion|minions|totem|totems|ally|allies|presence|companion|companions|while|if you|recently|on kill|per |from equipped|with bows|with maces|with swords|with axes|with spears|with crossbows|with quarterstaves|as extra|critical|chaos|thorns|to attacks|to spells|leech|resistance|life|mana|spirit|rarity|attribute|strength|dexterity|intelligence|accuracy|stun|block|movement|chill|freeze|shock|ignite|ailment|flask|charm|curse|brand|mine|trap)\b/i;

const RUNE_AR_RE = /^(?:\+?#\s+to|#%\s+increased)\s+armour$/i;
const RUNE_EV_RE = /^(?:\+?#\s+to|#%\s+increased)\s+evasion(?:\s+rating)?$/i;
const RUNE_ES_RE = /^(?:\+?#\s+to|#%\s+increased)\s+(?:maximum\s+)?energy\s+shield$/i;
const RUNE_AR_EV_RE = /^(?:\+?#\s+to|#%\s+increased)\s+armour\s+and\s+evasion(?:\s+rating)?$/i;
const RUNE_AR_ES_RE =
  /^(?:\+?#\s+to|#%\s+increased)\s+armour\s+and\s+(?:maximum\s+)?energy\s+shield$/i;
const RUNE_EV_ES_RE =
  /^(?:\+?#\s+to|#%\s+increased)\s+evasion(?:\s+rating)?\s+and\s+(?:maximum\s+)?energy\s+shield$/i;
const RUNE_ALL_DEF_RE =
  /^(?:\+?#\s+to|#%\s+increased)\s+armour,\s*evasion(?:\s+rating)?\s+and\s+(?:maximum\s+)?energy\s+shield$/i;
const RUNE_PHYS_RE =
  /^(?:#%\s+increased\s+physical\s+damage|adds\s+#\s+to\s+#\s+physical\s+damage)$/i;
const RUNE_ELE_FLAT_RE = /^adds\s+#\s+to\s+#\s+(?:fire|cold|lightning)\s+damage$/i;
const RUNE_AS_RE = /^#%\s+increased\s+attack\s+speed$/i;

function classifyInflatingRuneBuckets(entry: TradeStatEntry): InflatingRuneBucketKey[] {
  if (!entry.id.startsWith('rune.')) return [];
  if (entry.ref && /\(global\)/i.test(entry.ref) && !/\(local\)/i.test(entry.ref)) {
    return [];
  }

  const cleaned = cleanPoe2Markup(entry.text)
    .replace(/\s*\((?:local|martial weapons|armour|weapons?)\)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned || RUNE_DISQUALIFIER_RE.test(cleaned)) return [];

  const buckets = new Set<InflatingRuneBucketKey>();

  if (RUNE_AR_RE.test(cleaned)) {
    buckets.add('armour');
  } else if (RUNE_EV_RE.test(cleaned)) {
    buckets.add('evasion');
  } else if (RUNE_ES_RE.test(cleaned)) {
    buckets.add('es');
  } else if (RUNE_AR_EV_RE.test(cleaned)) {
    buckets.add('armour');
    buckets.add('evasion');
  } else if (RUNE_AR_ES_RE.test(cleaned)) {
    buckets.add('armour');
    buckets.add('es');
  } else if (RUNE_EV_ES_RE.test(cleaned)) {
    buckets.add('evasion');
    buckets.add('es');
  } else if (RUNE_ALL_DEF_RE.test(cleaned)) {
    buckets.add('armour');
    buckets.add('evasion');
    buckets.add('es');
  } else if (RUNE_PHYS_RE.test(cleaned)) {
    buckets.add('pdps');
    buckets.add('dps');
  } else if (RUNE_ELE_FLAT_RE.test(cleaned)) {
    buckets.add('edps');
    buckets.add('dps');
  } else if (RUNE_AS_RE.test(cleaned)) {
    buckets.add('pdps');
    buckets.add('edps');
    buckets.add('dps');
  }

  return Array.from(buckets);
}

export interface StatLookupIndex {
  byId: Map<string, TradeStatEntry>;
  /** Exact O(1) lookup from RePoE stat ID (`entry.repoeStatId` from EE2 `stats.ndjson`) -> matching Trade stats */
  byRepoeId: Map<string, TradeStatEntry[]>;
  /** Exact sign-agnostic, `(Local)`-stripped normalized text (from entry.text & entry.aliases) -> matching stats */
  byNormalizedText: Map<string, TradeStatEntry[]>;
  /** `${type}::${normalizedText}` (e.g. `explicit::# to maximum life`, `pseudo::#% total elemental resistance`) -> matching stats */
  byTypeAndNormalizedText: Map<string, TradeStatEntry[]>;
  byTypeAndNorm: Map<string, TradeStatEntry[]>;
  byTypeAndStem: Map<string, TradeStatEntry[]>;
  byNorm: Map<string, TradeStatEntry[]>;
  byStem: Map<string, TradeStatEntry[]>;
  byStrippedNorm: Map<string, TradeStatEntry[]>;
  byStrippedStem: Map<string, TradeStatEntry[]>;
  byTokenKey: Map<string, TradeStatEntry[]>;
  /** Pre-indexed native PoE 2 `pseudo.*` stat lookup: normalized lowercase text -> exact `pseudo.*` stat ID */
  pseudoByNormalizedText: Map<string, string>;
  /** Pre-indexed inflating `rune.stat_*` IDs per Holistic defence/weapon target (built once per catalog) */
  inflatingRunes: InflatingRuneBuckets;
}

/**
 * Normalizes a native `pseudo.*` stat label to clean lowercase text for exact O(1) lookup,
 * preserving wording distinctions such as `+# total to attributes` vs `+# total to all attributes`.
 */
export function normalizePseudoExactText(text: string): string {
  return cleanPoe2Markup(text)
    .replace(/\r?\n/g, ' ')
    .replace(/\.\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Builds an O(1) lookup index over imported TradeStatEntry[] for fast batch matching.
 * Preserves ALL duplicate-label candidates in arrays (never overwriting identical-text stats).
 */
export function buildStatLookupIndex(tradeStats: TradeStatEntry[]): StatLookupIndex {
  const byId = new Map<string, TradeStatEntry>();
  const byRepoeId = new Map<string, TradeStatEntry[]>();
  const byNormalizedText = new Map<string, TradeStatEntry[]>();
  const byTypeAndNormalizedText = new Map<string, TradeStatEntry[]>();
  const byTypeAndNorm = new Map<string, TradeStatEntry[]>();
  const byTypeAndStem = new Map<string, TradeStatEntry[]>();
  const byNorm = new Map<string, TradeStatEntry[]>();
  const byStem = new Map<string, TradeStatEntry[]>();
  const byStrippedNorm = new Map<string, TradeStatEntry[]>();
  const byStrippedStem = new Map<string, TradeStatEntry[]>();
  const byTokenKey = new Map<string, TradeStatEntry[]>();
  const pseudoByNormalizedText = new Map<string, string>();
  const pseudoPrimaryKeys = new Set<string>();
  const inflatingRunes: InflatingRuneBuckets = {
    armour: [],
    evasion: [],
    es: [],
    pdps: [],
    edps: [],
    dps: [],
  };

  const pushMapList = (map: Map<string, TradeStatEntry[]>, key: string, entry: TradeStatEntry) => {
    const list = map.get(key);
    if (list) {
      if (list[list.length - 1] !== entry) list.push(entry);
    } else {
      map.set(key, [entry]);
    }
  };

  for (const entry of tradeStats) {
    if (byId.has(entry.id)) continue;

    const entryType = (
      entry.type && entry.type.trim()
        ? entry.type.trim()
        : entry.id.includes('.')
          ? entry.id.split('.')[0]
          : 'explicit'
    ).toLowerCase();
    const normalizedEntry: TradeStatEntry =
      entry.type === entryType ? entry : { ...entry, type: entryType };

    byId.set(normalizedEntry.id, normalizedEntry);
    if (normalizedEntry.repoeStatId) {
      pushMapList(byRepoeId, normalizedEntry.repoeStatId, normalizedEntry);
    }

    // Pre-index native PoE 2 `pseudo.*` stats once per Trade catalog (exact lowercase + sign-agnostic keys)
    if (normalizedEntry.id.startsWith('pseudo.')) {
      const registerPseudoKey = (rawText: string, isPrimary: boolean) => {
        const exactKey = normalizePseudoExactText(rawText);
        const signAgnosticKey = normalizeStatTemplate(rawText);
        for (const key of [exactKey, signAgnosticKey]) {
          if (!key) continue;
          if (isPrimary) {
            if (!pseudoPrimaryKeys.has(key)) {
              pseudoPrimaryKeys.add(key);
              pseudoByNormalizedText.set(key, normalizedEntry.id);
            }
          } else if (!pseudoByNormalizedText.has(key)) {
            pseudoByNormalizedText.set(key, normalizedEntry.id);
          }
        }
      };

      registerPseudoKey(normalizedEntry.text, true);
      if (normalizedEntry.aliases) {
        for (const alias of normalizedEntry.aliases) {
          registerPseudoKey(alias, false);
        }
      }
    }

    // Pre-index inflating `rune.*` stat IDs once per Trade catalog
    if (normalizedEntry.id.startsWith('rune.')) {
      const runeBuckets = classifyInflatingRuneBuckets(normalizedEntry);
      if (runeBuckets.length > 0) {
        const runeInfo: InflatingRuneStat = {
          id: normalizedEntry.id,
          text: normalizedEntry.text,
        };
        for (const bucketKey of runeBuckets) {
          inflatingRunes[bucketKey].push(runeInfo);
        }
      }
    }

    const primaryTexts: string[] = [
      normalizedEntry.text,
      ...(normalizedEntry.aliases ?? []),
    ];
    const hasDistinctRef = Boolean(
      normalizedEntry.ref &&
        normalizedEntry.ref !== normalizedEntry.text &&
        !primaryTexts.includes(normalizedEntry.ref)
    );

    const indexSingleText = (rawText: string, includeInTextMaps: boolean) => {
      const norm = normalizeStatTemplate(rawText);
      const stem = normalizeStemFromNormalized(norm);
      const strippedNorm = stripLocalSuffix(norm);
      const strippedStem = stripLocalSuffix(stem);

      if (includeInTextMaps) {
        const signAgnosticNorm = strippedNorm.replace(/\+#/g, '#');
        pushMapList(byNormalizedText, signAgnosticNorm, normalizedEntry);
        pushMapList(byTypeAndNormalizedText, `${entryType}::${signAgnosticNorm}`, normalizedEntry);
      }

      pushMapList(byTypeAndNorm, `${entryType}::${norm}`, normalizedEntry);
      pushMapList(byTypeAndStem, `${entryType}::${stem}`, normalizedEntry);
      pushMapList(byNorm, norm, normalizedEntry);
      pushMapList(byStem, stem, normalizedEntry);
      pushMapList(byStrippedNorm, strippedNorm, normalizedEntry);
      pushMapList(byStrippedStem, strippedStem, normalizedEntry);

      const tokens = Array.from(new Set(extractCanonicalTokens(rawText))).sort();
      if (tokens.length > 0) {
        pushMapList(byTokenKey, tokens.join('|'), normalizedEntry);
      }
    };

    for (const rawText of primaryTexts) {
      indexSingleText(rawText, true);
    }
    if (hasDistinctRef && normalizedEntry.ref) {
      indexSingleText(normalizedEntry.ref, false);
    }
  }

  return {
    byId,
    byRepoeId,
    byNormalizedText,
    byTypeAndNormalizedText,
    byTypeAndNorm,
    byTypeAndStem,
    byNorm,
    byStem,
    byStrippedNorm,
    byStrippedStem,
    byTokenKey,
    pseudoByNormalizedText,
    inflatingRunes,
  };
}

/**
 * Enriches a primary Trade stats list (e.g. official `/api/trade2/data/stats` JSON imported via Plan B)
 * with `repoeStatId`, `ref`, and `aliases` annotations from a secondary source (e.g. Exiled Exchange 2 `stats.ndjson`)
 * matched strictly by exact Trade `entry.id`.
 */
export function mergeTradeStatAnnotations(
  primaryEntries: TradeStatEntry[],
  annotationEntries: TradeStatEntry[]
): TradeStatEntry[] {
  if (!annotationEntries || annotationEntries.length === 0) return primaryEntries;
  const annotationsById = new Map<string, TradeStatEntry>();
  for (const entry of annotationEntries) {
    if (entry.repoeStatId || entry.ref || (entry.aliases && entry.aliases.length > 0)) {
      annotationsById.set(entry.id, entry);
    }
  }
  if (annotationsById.size === 0) return primaryEntries;

  return primaryEntries.map((entry) => {
    const ann = annotationsById.get(entry.id);
    if (!ann) return entry;
    const nextRef = entry.ref ?? ann.ref;
    const nextRepoeId = entry.repoeStatId ?? ann.repoeStatId;
    const nextAliases =
      entry.aliases && entry.aliases.length > 0
        ? entry.aliases
        : ann.aliases && ann.aliases.length > 0
          ? ann.aliases
          : undefined;
    if (
      nextRef === entry.ref &&
      nextRepoeId === entry.repoeStatId &&
      nextAliases === entry.aliases
    ) {
      return entry;
    }
    return {
      ...entry,
      ...(nextRef ? { ref: nextRef } : {}),
      ...(nextRepoeId ? { repoeStatId: nextRepoeId } : {}),
      ...(nextAliases ? { aliases: nextAliases } : {}),
    };
  });
}

/**
 * O(1) lookup returning the deduplicated list of inflating `rune.stat_*` entries
 * to exclude via Trade API `NOT` for the active Holistic Defence / Weapon DPS mode.
 */
export function getInflatingRuneStatsForHolisticMode(
  statIndex: StatLookupIndex,
  mode: HolisticTargetMode,
  activeDefenseStats: Array<'ar' | 'ev' | 'es'> = []
): InflatingRuneStat[] {
  if (mode === 'off') return [];
  const buckets = statIndex.inflatingRunes;
  if (!buckets) return [];

  if (mode === 'ar') return buckets.armour;
  if (mode === 'ev') return buckets.evasion;
  if (mode === 'es') return buckets.es;
  if (mode === 'pdps') return buckets.pdps;
  if (mode === 'edps') return buckets.edps;
  if (mode === 'dps') return buckets.dps;

  if (mode === 'both') {
    const seen = new Set<string>();
    const combined: InflatingRuneStat[] = [];
    const targetStats: Array<'ar' | 'ev' | 'es'> =
      activeDefenseStats.length > 0 ? activeDefenseStats : ['ar', 'ev', 'es'];
    for (const st of targetStats) {
      const list =
        st === 'ar' ? buckets.armour : st === 'ev' ? buckets.evasion : buckets.es;
      for (const item of list) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          combined.push(item);
        }
      }
    }
    return combined;
  }

  return [];
}

const statLookupIndexCache = new WeakMap<TradeStatEntry[], StatLookupIndex>();

/**
 * Returns a cached O(1) StatLookupIndex for a given `tradeStats` array reference,
 * building it at most once per Trade stats catalog instance.
 */
export function getOrBuildStatLookupIndex(tradeStats: TradeStatEntry[]): StatLookupIndex {
  const cached = statLookupIndexCache.get(tradeStats);
  if (cached) return cached;
  const built = buildStatLookupIndex(tradeStats);
  statLookupIndexCache.set(tradeStats, built);
  return built;
}

function hasLocalHint(entry: TradeStatEntry): boolean {
  if (/\(local\)/i.test(entry.text)) return true;
  if (entry.ref && /\(local\)|\blocal\b/i.test(entry.ref)) return true;
  if (entry.aliases && entry.aliases.some((a) => /\(local\)/i.test(a))) return true;
  return false;
}

export const REPOE_OVERRIDE_PREFIX = 'repoe::';
export const PSEUDO_OVERRIDE_PREFIX = 'pseudo::';

export function getPseudoManualMappingKey(pseudoKind: string): string {
  return `${PSEUDO_OVERRIDE_PREFIX}${pseudoKind}`;
}

/**
 * Built-in verified RePoE internal `stat_id` -> canonical PoE 2 Trade stat hash (`stat_XXXXXXXXXX`).
 * Pool prefixes (`explicit.`, `desecrated.`, `implicit.`, `fractured.`) are applied dynamically so one
 * verified entry resolves Base, Desecrated, Essence, Vaal Implicit, Fractured, and Hybrid mods across all 28 categories.
 */
export const VERIFIED_REPOE_TRADE_MAP: Record<string, string> = {
  // Confirmed Local vs. Global #% increased Armour
  'local_physical_damage_reduction_rating_+%': 'stat_1062208444',
  'physical_damage_reduction_rating_+%': 'stat_2866361420',
  // Confirmed Local Sceptre vs. Global #% increased Spirit
  'local_spirit_+%': 'stat_3984865854',
  'spirit_+%': 'stat_1416406066',
  // Confirmed Local vs. Global Accuracy Rating
  local_accuracy_rating: 'stat_691932474',
  accuracy_rating: 'stat_803737631',
  // Confirmed Local vs. Global #% increased Attack Speed
  'local_attack_speed_+%': 'stat_210067635',
  'attack_speed_+%': 'stat_681332047',
  // Confirmed Local vs. Global Flat Armour
  local_base_physical_damage_reduction_rating: 'stat_3484657501',
  base_physical_damage_reduction_rating: 'stat_809229260',
  // Confirmed Local vs. Global Flat Evasion Rating
  local_base_evasion_rating: 'stat_53045048',
  base_evasion_rating: 'stat_2144192055',
  // Confirmed Local vs. Global #% increased Evasion Rating
  'local_evasion_rating_+%': 'stat_124859000',
  'evasion_rating_+%': 'stat_2106365538',
  // Confirmed Local vs. Global Flat Energy Shield
  local_energy_shield: 'stat_4052037485',
  base_maximum_energy_shield: 'stat_3489782002',
  // Confirmed Attributes, Rarity, and Equipment Spirit
  additional_all_attributes: 'stat_1379411836',
  'base_item_found_rarity_+%': 'stat_3917489142',
  base_spirit_from_equipment: 'stat_3981240776',
  // Confirmed Local vs. Global #% increased Block chance (Shields & Bucklers)
  'local_block_chance_+%': 'stat_2481353198',
  'block_chance_+%': 'stat_4147897060',
  // Confirmed Local vs. Global #% increased Critical Hit Chance (Weapons / Trap Tool vs. Jewellery / Quivers / Armour)
  'local_critical_strike_chance_+%': 'stat_2375316951',
  'critical_strike_chance_+%': 'stat_587431675',
  // Confirmed PoE 2 Waystone explicit / desecrated / instilled enchant stat hashes
  map_rare_monster_num_additional_modifiers: 'stat_2550456553',
  'map_monsters_%_all_damage_to_gain_as_fire': 'stat_92381065',
  'map_monsters_%_all_damage_to_gain_as_cold': 'stat_211727',
  'map_monsters_%_all_damage_to_gain_as_lightning': 'stat_512071314',
  'map_monsters_%_all_damage_to_gain_as_chaos': 'stat_2200661314',
  'map_monsters_damage_+%': 'stat_1890519597',
  'map_monster_attack_cast_and_movement_speed_+%': 'stat_3909654181',
  'map_monsters_critical_strike_chance_+%': 'stat_2753083623',
  'map_monsters_critical_strike_multiplier_+': 'stat_57326096',
  'map_monsters_life_+%': 'stat_95249895',
  map_monsters_additional_elemental_resistance: 'stat_1054098949',
  'map_monsters_additional_strength_ratio_%_for_armour': 'stat_2539290279',
  'map_monsters_additional_dexterity_ratio_%_for_evasion': 'stat_2570249991',
  'map_monsters_maximum_life_%_to_add_to_maximum_energy_shield': 'stat_2887760183',
  'map_monsters_chance_to_poison_on_hit_%': 'stat_95221307',
  'map_monsters_chance_to_inflict_bleeding_%': 'stat_2506820610',
  'map_monsters_stun_threshold_+%': 'stat_4101943684',
  'map_monsters_ailment_threshold_+%': 'stat_1994551050',
  'map_monsters_armour_break_physical_damage_%_dealt_as_armour_break': 'stat_1879340377',
  'map_monsters_accuracy_rating_+%': 'stat_1588049749',
  'map_monsters_hit_damage_stun_multiplier_+%': 'stat_115425161',
  'map_monsters_elemental_ailment_chance_+%': 'stat_3877264671',
  map_monsters_additional_number_of_projecitles: 'stat_1309819744',
  'map_monsters_area_of_effect_+%': 'stat_1708461270',
  map_enfeeble_curse_zones: 'stat_2029171424',
  map_temporal_chains_curse_zones: 'stat_1629357380',
  map_elemental_weakness_curse_zones: 'stat_554690751',
  map_base_ground_fire_damage_to_deal_per_10_seconds: 'stat_133340941',
  map_ground_ice_base_magnitude: 'stat_349586058',
  map_ground_lightning: 'stat_3477720557',
  'map_monsters_penetrate_elemental_resistances_%': 'stat_1898978455',
  'map_additional_player_maximum_resistances_%': 'stat_3376488707',
  'map_player_charges_gained_+%': 'stat_2549889921',
  'map_player_life_and_es_recovery_speed_+%_final': 'stat_4181072906',
  'map_player_cooldown_speed_+%_final': 'stat_941368244',
  'map_monsters_base_self_critical_strike_multiplier_-%': 'stat_337935900',
  'map_monsters_curse_effect_on_self_+%_final': 'stat_3796523155',
  'map_pack_size_+%': 'stat_2017682521',
  'map_number_of_rare_packs_+%': 'stat_3793155082',
  'map_map_item_drop_chance_+%': 'stat_2777224821',
  'map_abyss_monster_spawn_amount_+%': 'stat_944630113',
  'map_abyss_monster_experience_+%': 'stat_2975078312',
  map_contains_abyss_depths_with_no_boss: 'stat_2278777540',
  map_contains_abyss_boss: 'stat_2399592398',
  map_abyss_monsters_enhanced_per_chasm_closed: 'stat_360553763',
  map_ground_mana_siphoning: 'stat_3190283174',
  map_natural_rare_monsters_have_x_additional_abyssal_modifiers: 'stat_1168851547',
  map_natural_rare_monsters_have_soul_eater: 'stat_1266185101',
  'map_abyss_no_reward_chance_+%': 'stat_4256531808',
  map_monster_add_x_grasping_vines_on_hit: 'stat_1751584857',
  'map_player_speed_+%_final_per_recent_skill_use': 'stat_4274247770',
  map_uber_map_player_damage_cycle: 'stat_2408625104',
  map_player_death_mark_on_rare_unique_kill_ms: 'stat_436406826',
  map_endgame_fog_depth: 'stat_1715784068',
  'map_tower_augment_quantity_+%': 'stat_3138466258',
  'map_delirium_splinter_stack_size_+%': 'stat_3836551197',
  'map_rare_monster_additional_modifier_chance_%_with_rollover': 'stat_3732878551',
  map_unique_monster_num_additional_modifiers: 'stat_3371085671',
  // Confirmed PoE 2 Otherworldly & Genesis Tree global stat hashes (prevents any local/global ambiguity)
  'spell_damage_+%': 'stat_2974417149',
  'spell_critical_strike_chance_+%': 'stat_737908626',
  'base_spell_critical_strike_multiplier_+': 'stat_274716455',
  all_spell_skill_gem_level_plus: 'stat_124131830',
  'arcane_surge_effect_on_self_+%': 'stat_2103650854',
  'curse_effect_+%': 'stat_2353576063',
  'base_damage_removed_from_mana_before_life_%': 'stat_458438597',
  'minion_damage_+%': 'stat_1589917703',
  'minion_maximum_life_+%': 'stat_770672621',
  minion_skill_gem_level_plus: 'stat_2162097452',
  'offering_effect_+%': 'stat_3191479793',
  'exposure_effect_+%': 'stat_2074866941',
  'invocation_skill_maximum_energy_+%': 'stat_1615901249',
  'spell_damage_%_to_gain_as_cold': 'stat_825116955',
  'spell_damage_%_to_gain_as_fire': 'stat_1321054058',
  'spell_damage_%_to_gain_as_lightning': 'stat_323800555',
  'spell_damage_%_to_gain_as_chaos': 'stat_555706343',
  'non_skill_base_physical_damage_%_to_gain_as_cold': 'stat_758893621',
  fire_spell_additional_critical_strike_chance_permyriad: 'stat_3399401168',
  base_maximum_seals_for_skill: 'stat_4147510958',
};

export type TradeStatResolutionTier =
  | 'user_override'
  | 'verified_map'
  | 'ee2_local_hint'
  | 'unique'
  | 'unverified_ambiguous'
  | 'fallback_stored'
  | 'unmapped';

export interface ModTradeStatMatchResult {
  statId?: string;
  statText?: string;
  /** Upgraded display text when RePoE omits an outer wrapper (e.g. Time-Lost Jewel Small/Notable Passive Skills in Radius). */
  resolvedDisplayText?: string;
  isManual: boolean;
  resolutionTier: TradeStatResolutionTier;
  primaryRepoeStatId?: string;
  isLocal: boolean;
}

export interface ResolvedTradeStatResult extends ModTradeStatMatchResult {
  /** Duplicate/variant Trade stats sharing the same text within the active pool */
  samePoolCandidates: TradeStatEntry[];
  /** All Trade stats sharing the same text across pools (same-pool first) */
  allSameTextCandidates: TradeStatEntry[];
  /** True ONLY when 2+ same-pool candidates remain without Tier 1/2/3 resolution */
  isAmbiguousUnverified: boolean;
}

export interface AmbiguousStatAuditEntry {
  repoeStatId: string;
  isLocal: boolean;
  text: string;
  activeStatId: string;
  candidates: Array<{
    id: string;
    text: string;
    ref?: string;
    type: string;
  }>;
  categories: string[];
}

export function getRepoeManualMappingKey(repoeStatId: string): string {
  return `${REPOE_OVERRIDE_PREFIX}${repoeStatId}`;
}

export function extractTradeStatHash(statId: string): string | null {
  const dotIdx = statId.indexOf('.');
  if (dotIdx <= 0 || dotIdx >= statId.length - 1) return null;
  return statId.slice(dotIdx + 1);
}

export function isAllowedTradeStatIdForPool(
  pool: ModDefinition['pool'],
  statId?: string
): boolean {
  if (!statId) return false;
  if (pool === 'corrupted') {
    const dotIdx = statId.indexOf('.');
    const prefix = dotIdx > 0 ? statId.slice(0, dotIdx).toLowerCase() : '';
    return prefix === 'enchant' || prefix === 'implicit';
  }
  return true;
}

export function getPreferredPoolTypesForMod(mod: ModDefinition): string[] {
  if (mod.categoryId === 'sanctum.relic') {
    return ['sanctum', 'explicit', 'implicit', 'desecrated', 'fractured', 'pseudo'];
  }
  if (mod.pool === 'corrupted') return ['enchant', 'implicit'];
  if (mod.pool === 'desecrated' || mod.pool === 'otherworldly') {
    return ['desecrated', 'explicit', 'fractured', 'pseudo'];
  }
  if (mod.pool === 'genesis') return ['explicit', 'desecrated', 'fractured', 'pseudo'];
  if (mod.poolLabel && /\bfractured\b/i.test(mod.poolLabel)) {
    return ['fractured', 'explicit', 'desecrated', 'pseudo'];
  }
  return ['explicit', 'desecrated', 'fractured', 'pseudo'];
}

/**
 * Returns the canonical RePoE internal stat key that governs a mod's Trade stat mapping:
 * - Single-stat mods -> `statIds[0]`
 * - Split Hybrid mods (`mod.isHybrid`, e.g. `#% increased Armour / +# to maximum Life`) -> `statIds[0]`
 * - Merged Essence mods (union of `local_X` + `X` for one label) -> `local_X` if local else `X`
 * - Combined single-line multi-stat mods (e.g. `#% increased Armour and Energy Shield`) or range mods -> sorted `statIds.join('+')`
 */
export function getPrimaryRepoeStatKey(mod: ModDefinition): string | undefined {
  const statIds = mod.statIds?.filter((id) => Boolean(id && id.trim()));
  if (!statIds || statIds.length === 0) return undefined;
  if (statIds.length === 1) return statIds[0];

  // Split hybrid mod (`A / B`): Trade maps the primary constituent stat (`statIds[0]`)
  if (mod.isHybrid) {
    return statIds[0];
  }

  // Merged Essence mod with both local_X and X for the exact same stat text
  if (mod.pool === 'essence' && !mod.isRangeMod) {
    const strippedRoots = new Set(statIds.map((id) => id.replace(/^local_/i, '').toLowerCase()));
    if (strippedRoots.size === 1) {
      const localId = statIds.find((id) => /^local_/i.test(id));
      const globalId = statIds.find((id) => !/^local_/i.test(id));
      return mod.isLocal ? (localId ?? statIds[0]) : (globalId ?? statIds[0]);
    }
  }

  // Combined single-line multi-stat (e.g. Armour & Energy Shield) or min+max range mod
  return [...statIds].sort().join('+');
}

/**
 * Determines whether a mod's primary mapped stat should be treated as local.
 */
export function isModPrimaryStatLocal(mod: ModDefinition, primaryRepoeStatId?: string): boolean {
  if (primaryRepoeStatId) {
    // Combined keys like `local_a+local_b` or single `local_a`
    const parts = primaryRepoeStatId.split('+');
    if (parts.some((p) => /^local_/i.test(p))) return true;
    // Explicit non-local RePoE stat ID on a non-hybrid mod overrides loose text heuristics
    if (mod.statIds && mod.statIds.length > 0 && !mod.statIds.some((id) => /^local_/i.test(id))) {
      return Boolean(mod.isLocal);
    }
  }
  return Boolean(mod.isLocal || mod.statIds?.some((id) => /^local_/i.test(id)));
}

function resolveStatHashInIndex(
  statHash: string,
  preferredTypes: string[],
  index: StatLookupIndex
): TradeStatEntry | undefined {
  for (const pool of preferredTypes) {
    const hit = index.byId.get(`${pool}.${statHash}`);
    if (hit) return hit;
  }
  return undefined;
}

/**
 * Checks Tier 1 manual user overrides (both legacy `mod.id` keys and RePoE-keyed `repoe::statId` keys).
 * For RePoE-keyed overrides, dynamically projects the numeric stat hash across pools (`explicit.` / `desecrated.` / `enchant.` / `implicit.`)
 * when that hash exists in the mod's preferred Trade pool.
 * VAAL (`pool === 'corrupted'`) mods NEVER accept `explicit.*`, `desecrated.*`, or `fractured.*` IDs.
 */
export const MIN_FULL_TRADE_STATS_FOR_STALE_OVERRIDE_CHECK = 500;

export function lookupManualOverrideForMod(
  mod: ModDefinition,
  index: StatLookupIndex,
  manualMappings: ManualStatMappings,
  primaryRepoeStatId?: string
): { statId: string; statText: string; isRepoeScoped: boolean } | null {
  // Only discard missing manual override IDs when a complete live Trade Stats catalog is loaded
  // (starter DBs and small subsets don't contain every valid GGG Trade stat ID).
  const validateExisting = index.byId.size >= MIN_FULL_TRADE_STATS_FOR_STALE_OVERRIDE_CHECK;
  const isCorruptedPool = mod.pool === 'corrupted';

  // 1a. Backwards-compatible legacy or explicit per-mod override keyed by `mod.id`
  const direct = manualMappings[mod.id];
  if (direct && direct.statId) {
    if (isCorruptedPool && !isAllowedTradeStatIdForPool('corrupted', direct.statId)) {
      // Never allow stale explicit/desecrated/fractured override on a VAAL mod
    } else if (!validateExisting) {
      return { statId: direct.statId, statText: direct.statText, isRepoeScoped: false };
    } else {
      const liveDirect = index.byId.get(direct.statId);
      if (liveDirect) {
        return {
          statId: direct.statId,
          statText: liveDirect.text || direct.statText,
          isRepoeScoped: false,
        };
      }
      // Stale override whose Trade statId no longer exists after a patch — fall through cleanly
    }
  }

  // 1b. Cross-category RePoE stat ID override (`repoe::<statId>`)
  const keyId = primaryRepoeStatId ?? getPrimaryRepoeStatKey(mod);
  if (!keyId) return null;
  const repoeOverride = manualMappings[getRepoeManualMappingKey(keyId)];
  if (!repoeOverride || !repoeOverride.statId) return null;

  const preferredTypes = getPreferredPoolTypesForMod(mod);
  const hash = extractTradeStatHash(repoeOverride.statId);
  const overrideType = repoeOverride.statId.includes('.')
    ? repoeOverride.statId.split('.')[0].toLowerCase()
    : 'explicit';

  if (hash && overrideType !== preferredTypes[0]) {
    const poolProjected = resolveStatHashInIndex(hash, preferredTypes, index);
    if (poolProjected) {
      return {
        statId: poolProjected.id,
        statText: poolProjected.text,
        isRepoeScoped: true,
      };
    }
  }

  // VAAL mods MUST NEVER fall back to an explicit/desecrated/fractured `repoe::` override
  if (isCorruptedPool && !isAllowedTradeStatIdForPool('corrupted', repoeOverride.statId)) {
    return null;
  }

  if (validateExisting) {
    const liveOverride = index.byId.get(repoeOverride.statId);
    if (!liveOverride) {
      // Stale RePoE-scoped override removed by a PoE 2 patch — let auto-resolution take over
      return null;
    }
    return {
      statId: repoeOverride.statId,
      statText: liveOverride.text || repoeOverride.statText,
      isRepoeScoped: true,
    };
  }

  return {
    statId: repoeOverride.statId,
    statText: repoeOverride.statText,
    isRepoeScoped: true,
  };
}

interface CandidatePickResult {
  entry: TradeStatEntry;
  tier: 'ee2_local_hint' | 'unique' | 'unverified_ambiguous';
}

function pickBestCandidateWithTier(
  candidates: TradeStatEntry[],
  preferredTypes: string[],
  preferLocal: boolean,
  strictPoolOnly = false
): CandidatePickResult | undefined {
  if (candidates.length === 0) return undefined;

  // Step 1: Select highest-priority Trade pool (e.g. `explicit` for Base, `desecrated` for Desecrated, `enchant`/`implicit` for Vaal)
  let bestPoolScore = -Infinity;
  let poolCandidates: TradeStatEntry[] = [];

  for (const cand of candidates) {
    const typeIdx = preferredTypes.indexOf(cand.type);
    if (strictPoolOnly && typeIdx < 0) continue;
    const poolScore =
      typeIdx >= 0 ? (preferredTypes.length - typeIdx) * 10 : cand.type === 'explicit' ? 5 : 0;

    if (poolScore > bestPoolScore) {
      bestPoolScore = poolScore;
      poolCandidates = [cand];
    } else if (poolScore === bestPoolScore) {
      if (!poolCandidates.some((c) => c.id === cand.id)) {
        poolCandidates.push(cand);
      }
    }
  }

  if (poolCandidates.length === 0) return undefined;
  if (poolCandidates.length === 1) {
    // Never bind a strictly global mod (e.g. Jewel / Jewellery) to an explicitly `(Local)` Trade stat
    if (!preferLocal && hasLocalHint(poolCandidates[0])) {
      return undefined;
    }
    return { entry: poolCandidates[0], tier: 'unique' };
  }

  // Tier 3: EE2 `ref` / `text` / `matchers` `(Local)` signal disambiguation.
  // Only resolves cleanly when candidates genuinely split into `(Local)` vs non-`(Local)`.
  const localTagged = poolCandidates.filter(hasLocalHint);
  const nonLocalTagged = poolCandidates.filter((c) => !hasLocalHint(c));

  if (localTagged.length > 0 && nonLocalTagged.length > 0) {
    const chosenGroup = preferLocal ? localTagged : nonLocalTagged;
    if (chosenGroup.length === 1) {
      return { entry: chosenGroup[0], tier: 'ee2_local_hint' };
    }
    return { entry: chosenGroup[0], tier: 'unverified_ambiguous' };
  }

  // If every candidate in this pool is explicitly tagged `(Local)` and we need a global stat, do not bind to `(Local)`
  if (!preferLocal && localTagged.length === poolCandidates.length) {
    return undefined;
  }

  // Tier 4: Safe fallback — NEVER blindly pick #2 for `local_*` stats.
  // Default to candidate #1 and keep marked as `unverified_ambiguous` so the amber `N IDs` badge stays visible.
  return { entry: poolCandidates[0], tier: 'unverified_ambiguous' };
}

function matchSingleTemplateWithTier(
  templateText: string,
  index: StatLookupIndex,
  preferredTypes: string[],
  isLocal: boolean,
  strictPoolOnly = false
): CandidatePickResult | undefined {
  const rawNorm = normalizeStatTemplate(templateText);
  const strippedNorm = stripLocalSuffix(rawNorm);
  const rawStem = normalizeStemTemplate(templateText);
  const strippedStem = stripLocalSuffix(rawStem);

  // Pass 1: Exact normalized template (including both `(Local)` and non-`(Local)` variants together
  // so Tier 3 EE2 `(Local)` disambiguation and Tier 4 ambiguity detection see the full candidate set)
  const strippedNormCandidates = index.byStrippedNorm.get(strippedNorm);
  if (strippedNormCandidates && strippedNormCandidates.length > 0) {
    const picked = pickBestCandidateWithTier(
      strippedNormCandidates,
      preferredTypes,
      isLocal,
      strictPoolOnly
    );
    if (picked) return picked;
  }

  // Pass 2: Exact raw norm (if distinct from stripped)
  if (rawNorm !== strippedNorm) {
    const rawNormCandidates = index.byNorm.get(rawNorm);
    if (rawNormCandidates && rawNormCandidates.length > 0) {
      const picked = pickBestCandidateWithTier(
        rawNormCandidates,
        preferredTypes,
        isLocal,
        strictPoolOnly
      );
      if (picked) return picked;
    }
  }

  // Pass 3: Pluralization/synonym-tolerant stem template (stripped + raw)
  const strippedStemCandidates = index.byStrippedStem.get(strippedStem);
  if (strippedStemCandidates && strippedStemCandidates.length > 0) {
    const picked = pickBestCandidateWithTier(
      strippedStemCandidates,
      preferredTypes,
      isLocal,
      strictPoolOnly
    );
    if (picked) return picked;
  }

  if (rawStem !== strippedStem) {
    const rawStemCandidates = index.byStem.get(rawStem);
    if (rawStemCandidates && rawStemCandidates.length > 0) {
      const picked = pickBestCandidateWithTier(
        rawStemCandidates,
        preferredTypes,
        isLocal,
        strictPoolOnly
      );
      if (picked) return picked;
    }
  }

  return undefined;
}

/**
 * Matches a single ModDefinition to the best TradeStatEntry using a strict 4-tier priority:
 * 1. User override (keyed by `repoe::<repoeStatId>` across categories & pools, with legacy `mod.id` fallback)
 * 2. Built-in `VERIFIED_REPOE_TRADE_MAP` keyed by `repoeStatId` (dynamic pool prefix swap)
 * 3. Exiled Exchange 2 `ref` / `matchers` `(Local)` signal disambiguation
 * 4. Safe fallback to candidate #1 (never blindly picking #2 for local) flagged as `unverified_ambiguous`
 */
export function matchModToTradeStat(
  mod: ModDefinition,
  index: StatLookupIndex,
  manualMappings: ManualStatMappings
): ModTradeStatMatchResult {
  const primaryRepoeStatId = getPrimaryRepoeStatKey(mod);
  const effectiveIsLocal = isModPrimaryStatLocal(mod, primaryRepoeStatId);

  if (mod.isPseudo) {
    const directManual = manualMappings[mod.id];
    const pseudoKindManual = mod.pseudoKind
      ? manualMappings[getPseudoManualMappingKey(mod.pseudoKind)]
      : undefined;
    const manual = directManual?.statId ? directManual : pseudoKindManual?.statId ? pseudoKindManual : undefined;
    if (manual?.statId) {
      const entry = index.byId.get(manual.statId);
      const validateExisting = index.byId.size >= MIN_FULL_TRADE_STATS_FOR_STALE_OVERRIDE_CHECK;
      if (!validateExisting || entry) {
        return {
          statId: manual.statId,
          statText: entry?.text ?? manual.statText,
          isManual: true,
          resolutionTier: 'user_override',
          primaryRepoeStatId,
          isLocal: false,
        };
      }
    }

    const nativeId = mod.pseudoMeta?.nativePseudoStatId;
    if (nativeId) {
      const nativeEntry = index.byId.get(nativeId);
      return {
        statId: nativeId,
        statText: nativeEntry?.text ?? mod.pseudoMeta?.nativePseudoStatText ?? mod.tradeStatText,
        isManual: false,
        resolutionTier: 'verified_map',
        primaryRepoeStatId,
        isLocal: false,
      };
    }

    return {
      statId: mod.tradeStatId,
      statText: mod.tradeStatText,
      isManual: false,
      resolutionTier: mod.tradeStatId ? 'unique' : 'unmapped',
      primaryRepoeStatId,
      isLocal: false,
    };
  }

  // Tier 1: User manual override (legacy `mod.id` or RePoE-keyed `repoe::<statId>`)
  const manual = lookupManualOverrideForMod(mod, index, manualMappings, primaryRepoeStatId);
  if (manual) {
    return {
      statId: manual.statId,
      statText: manual.statText,
      isManual: true,
      resolutionTier: 'user_override',
      primaryRepoeStatId,
      isLocal: effectiveIsLocal,
    };
  }

  const preferredTypes = getPreferredPoolTypesForMod(mod);

  // Time-Lost Jewels (`jewel.timelost`): non-corrupted, non-local-radius mods in RePoE omit the
  // in-game "Small Passive Skills in Radius also grant " / "Notable Passive Skills in Radius also grant "
  // wrapper AND share raw `statIds` with standard Jewels. Resolve them strictly against wrapped
  // Trade stats so they NEVER bind to standard Jewel stat IDs.
  const isTimeLostGrantedRadiusMod =
    mod.categoryId === 'jewel.timelost' &&
    mod.pool !== 'corrupted' &&
    !(primaryRepoeStatId && primaryRepoeStatId.startsWith('local_jewel_'));

  if (isTimeLostGrantedRadiusMod) {
    const alreadyWrapped = /^(Small|Notable)\s+Passive\s+Skills\s+in\s+Radius\s+also\s+grant\s+/i.test(
      mod.text
    );
    const mentionsRadius = /\bin\s+radius\b|\bupgrades\s+radius\b/i.test(mod.text);

    if (alreadyWrapped) {
      const wrappedHit = matchSingleTemplateWithTier(mod.text, index, preferredTypes, false);
      if (wrappedHit) {
        return {
          statId: wrappedHit.entry.id,
          statText: wrappedHit.entry.text,
          isManual: false,
          resolutionTier: wrappedHit.tier,
          primaryRepoeStatId,
          isLocal: false,
        };
      }
    } else if (!mentionsRadius && mod.text.trim()) {
      const baseText = mod.text.trim();
      const lookupBodies = Array.from(
        new Set(
          [
            baseText,
            baseText.replace(/\bcharges\b/gi, 'charge'),
            baseText.replace(/\breduced\b/gi, 'increased'),
            baseText.replace(/\bincreased\b/gi, 'reduced'),
          ].filter(Boolean)
        )
      );

      const tryPrefix = (prefix: string) => {
        for (const body of lookupBodies) {
          const hit = matchSingleTemplateWithTier(`${prefix}${body}`, index, preferredTypes, false);
          if (hit) return hit;
        }
        return null;
      };

      const smallPrefix = 'Small Passive Skills in Radius also grant ';
      const notablePrefix = 'Notable Passive Skills in Radius also grant ';
      const smallHit = tryPrefix(smallPrefix);
      const notableHit = tryPrefix(notablePrefix);

      let chosen: { prefix: string; hit: NonNullable<typeof smallHit> } | null = null;
      if (smallHit && !notableHit) {
        chosen = { prefix: smallPrefix, hit: smallHit };
      } else if (notableHit && !smallHit) {
        chosen = { prefix: notablePrefix, hit: notableHit };
      } else if (smallHit && notableHit) {
        // Disambiguate rare shared stats (e.g. Desecrated `% increased maximum Life/Mana`) by exact pool type first
        const primaryPool = preferredTypes[0] ?? 'explicit';
        const notableExactPool = notableHit.entry.type === primaryPool;
        const smallExactPool = smallHit.entry.type === primaryPool;
        if (notableExactPool && !smallExactPool) {
          chosen = { prefix: notablePrefix, hit: notableHit };
        } else if (smallExactPool && !notableExactPool) {
          chosen = { prefix: smallPrefix, hit: smallHit };
        } else {
          chosen = { prefix: notablePrefix, hit: notableHit };
        }
      }

      if (chosen) {
        return {
          statId: chosen.hit.entry.id,
          statText: chosen.hit.entry.text,
          resolvedDisplayText: `${chosen.prefix}${baseText}`,
          isManual: false,
          resolutionTier: chosen.hit.tier,
          primaryRepoeStatId,
          isLocal: false,
        };
      }
    }
  }

  const strictPoolOnly = mod.pool === 'corrupted';

  // Tier 2: Built-in verified RePoE -> Trade hash dictionary (`VERIFIED_REPOE_TRADE_MAP`)
  // Skip normal gear hashes for Relics unless the exact hash exists under `sanctum.*`, so
  // Relic stats always bind cleanly to PoE 2 Trade's `sanctum.stat_*` group.
  // For VAAL (`pool === 'corrupted'`) mods, ONLY bind when the hash actually exists under `enchant.*` or `implicit.*`
  // in the loaded Trade index — NEVER synthesize or fall back to `explicit.*`.
  if (primaryRepoeStatId && !isTimeLostGrantedRadiusMod) {
    const verifiedHash = VERIFIED_REPOE_TRADE_MAP[primaryRepoeStatId];
    if (verifiedHash) {
      if (mod.categoryId === 'sanctum.relic') {
        const sanctumVerifiedHit = index.byId.get(`sanctum.${verifiedHash}`);
        if (sanctumVerifiedHit) {
          return {
            statId: sanctumVerifiedHit.id,
            statText: sanctumVerifiedHit.text,
            isManual: false,
            resolutionTier: 'verified_map',
            primaryRepoeStatId,
            isLocal: false,
          };
        }
      } else {
        const verifiedHit = resolveStatHashInIndex(verifiedHash, preferredTypes, index);
        if (verifiedHit) {
          return {
            statId: verifiedHit.id,
            statText: verifiedHit.text,
            isManual: false,
            resolutionTier: 'verified_map',
            primaryRepoeStatId,
            isLocal: effectiveIsLocal,
          };
        }
        // If the upstream mirror omitted a verified official GGG hash, still emit the verified pool-prefixed ID
        // for standard non-VAAL pools so core stats never degrade to `Map ID`.
        // VAAL mods are strictly excluded from synthetic fallback when absent from Trade's `enchant`/`implicit` pool.
        if (!strictPoolOnly) {
          const primaryPool = preferredTypes[0] ?? 'explicit';
          return {
            statId: `${primaryPool}.${verifiedHash}`,
            statText: mod.statTexts?.[0] ?? mod.text,
            isManual: false,
            resolutionTier: 'verified_map',
            primaryRepoeStatId,
            isLocal: effectiveIsLocal,
          };
        }
      }
    }

    // Tier 2.5: Exact O(1) match via Exiled Exchange 2 `repoeStatId` (`id` field in stats.ndjson)
    const repoeCandidates = index.byRepoeId.get(primaryRepoeStatId);
    if (repoeCandidates && repoeCandidates.length > 0) {
      const picked = pickBestCandidateWithTier(
        repoeCandidates,
        preferredTypes,
        effectiveIsLocal,
        strictPoolOnly
      );
      if (picked) {
        return {
          statId: picked.entry.id,
          statText: picked.entry.text,
          isManual: false,
          resolutionTier: 'verified_map',
          primaryRepoeStatId,
          isLocal: effectiveIsLocal,
        };
      }
    }
  }

  // Tier 3 & 4: Full mod text match (handles single-stat mods and combined Trade stats like Armour & Evasion)
  const fullHit = matchSingleTemplateWithTier(
    mod.text,
    index,
    preferredTypes,
    effectiveIsLocal,
    strictPoolOnly
  );
  if (fullHit) {
    return {
      statId: fullHit.entry.id,
      statText: fullHit.entry.text,
      isManual: false,
      resolutionTier: fullHit.tier,
      primaryRepoeStatId,
      isLocal: effectiveIsLocal,
    };
  }

  // For Hybrid (multi-stat) mods (e.g. `#% increased Armour / +# to maximum Life`),
  // match the primary constituent stat line cleanly
  const subLines =
    mod.statTexts && mod.statTexts.length >= 2
      ? mod.statTexts
      : mod.text.includes(' / ')
        ? mod.text.split(' / ').map((s) => s.trim()).filter(Boolean)
        : [];

  for (let i = 0; i < subLines.length; i++) {
    const subText = subLines[i];
    const subRepoeId = mod.statIds && mod.statIds[i] ? mod.statIds[i] : primaryRepoeStatId;
    const subIsLocal = isModPrimaryStatLocal(mod, subRepoeId);

    // Check Tier 1/2/2.5 specifically for secondary subline if primary subline didn't exist in Trade
    if (i > 0 && subRepoeId) {
      const subManual = lookupManualOverrideForMod(mod, index, manualMappings, subRepoeId);
      if (subManual) {
        return {
          statId: subManual.statId,
          statText: subManual.statText,
          isManual: true,
          resolutionTier: 'user_override',
          primaryRepoeStatId: subRepoeId,
          isLocal: subIsLocal,
        };
      }
      const subVerifiedHash = VERIFIED_REPOE_TRADE_MAP[subRepoeId];
      if (subVerifiedHash) {
        const subVerifiedHit = resolveStatHashInIndex(subVerifiedHash, preferredTypes, index);
        if (subVerifiedHit) {
          return {
            statId: subVerifiedHit.id,
            statText: subVerifiedHit.text,
            isManual: false,
            resolutionTier: 'verified_map',
            primaryRepoeStatId: subRepoeId,
            isLocal: subIsLocal,
          };
        }
        if (!strictPoolOnly) {
          const primaryPool = preferredTypes[0] ?? 'explicit';
          return {
            statId: `${primaryPool}.${subVerifiedHash}`,
            statText: subText,
            isManual: false,
            resolutionTier: 'verified_map',
            primaryRepoeStatId: subRepoeId,
            isLocal: subIsLocal,
          };
        }
      }
      const subRepoeCandidates = index.byRepoeId.get(subRepoeId);
      if (subRepoeCandidates && subRepoeCandidates.length > 0) {
        const picked = pickBestCandidateWithTier(
          subRepoeCandidates,
          preferredTypes,
          subIsLocal,
          strictPoolOnly
        );
        if (picked) {
          return {
            statId: picked.entry.id,
            statText: picked.entry.text,
            isManual: false,
            resolutionTier: 'verified_map',
            primaryRepoeStatId: subRepoeId,
            isLocal: subIsLocal,
          };
        }
      }
    }

    const subHit = matchSingleTemplateWithTier(
      subText,
      index,
      preferredTypes,
      subIsLocal,
      strictPoolOnly
    );
    if (subHit) {
      return {
        statId: subHit.entry.id,
        statText: subHit.entry.text,
        isManual: false,
        resolutionTier: subHit.tier,
        primaryRepoeStatId: subRepoeId,
        isLocal: subIsLocal,
      };
    }
  }

  // Pass 4: Canonical token match from mod.text, subLines, or raw statIds
  const tokenSources = [mod.text, ...subLines, ...(mod.statIds ?? [])];
  for (const src of tokenSources) {
    const tokens = Array.from(new Set(extractCanonicalTokens(src))).sort();
    if (tokens.length === 0) continue;
    const tokenKey = tokens.join('|');
    const tokCandidates = index.byTokenKey.get(tokenKey);
    if (tokCandidates && tokCandidates.length > 0) {
      const picked = pickBestCandidateWithTier(
        tokCandidates,
        preferredTypes,
        effectiveIsLocal,
        strictPoolOnly
      );
      if (picked) {
        return {
          statId: picked.entry.id,
          statText: picked.entry.text,
          isManual: false,
          resolutionTier: picked.tier,
          primaryRepoeStatId,
          isLocal: effectiveIsLocal,
        };
      }
    }
  }

  // Preserve pre-bundled tradeStatId if no new index matches (e.g. starter mode),
  // strictly rejecting any stale non-`enchant.*`/`implicit.*` ID on VAAL (`corrupted`) mods.
  if (mod.tradeStatId && isAllowedTradeStatIdForPool(mod.pool, mod.tradeStatId)) {
    return {
      statId: mod.tradeStatId,
      statText: mod.tradeStatText ?? mod.text,
      isManual: false,
      resolutionTier: 'fallback_stored',
      primaryRepoeStatId,
      isLocal: effectiveIsLocal,
    };
  }

  return {
    statId: undefined,
    statText: undefined,
    isManual: false,
    resolutionTier: 'unmapped',
    primaryRepoeStatId,
    isLocal: effectiveIsLocal,
  };
}

export interface MatchingTradeCandidatesResult {
  /** Duplicate/variant Trade stats sharing the same text within the mod's active pool type */
  samePoolCandidates: TradeStatEntry[];
  /** All Trade stats sharing the same text across pools, ordered same-pool first (drives the modal's Matching Candidates section) */
  allSameTextCandidates: TradeStatEntry[];
}

/**
 * Finds all imported Trade stats matching a mod's template text (preserving all duplicate identical-label IDs
 * such as global vs. local `#% increased Spirit` or `#% increased Armour`).
 */
export function findMatchingTradeCandidates(
  mod: ModDefinition,
  index: StatLookupIndex,
  resolvedStatId?: string
): MatchingTradeCandidatesResult {
  if (mod.isPseudo) {
    const candidates: TradeStatEntry[] = [];
    const seen = new Set<string>();
    const addById = (id?: string) => {
      if (!id || seen.has(id)) return;
      const entry = index.byId.get(id);
      if (entry) {
        seen.add(id);
        candidates.push(entry);
      }
    };
    addById(resolvedStatId);
    addById(mod.pseudoMeta?.nativePseudoStatId);
    return { samePoolCandidates: candidates, allSameTextCandidates: candidates };
  }

  const resolvedEntry = resolvedStatId ? index.byId.get(resolvedStatId) : undefined;
  const targetPoolType =
    resolvedEntry?.type ??
    (resolvedStatId && resolvedStatId.includes('.')
      ? resolvedStatId.split('.')[0].toLowerCase()
      : mod.pool === 'corrupted'
        ? 'enchant'
        : mod.pool === 'desecrated'
          ? 'desecrated'
          : 'explicit');

  const candidateTexts: string[] = [];
  if (resolvedEntry?.text) candidateTexts.push(resolvedEntry.text);
  candidateTexts.push(mod.text);
  if (mod.statTexts && mod.statTexts.length >= 2) {
    candidateTexts.push(mod.statTexts[0]);
  } else if (mod.text.includes(' / ')) {
    const firstPart = mod.text.split(' / ')[0]?.trim();
    if (firstPart) candidateTexts.push(firstPart);
  }

  const seen = new Map<string, TradeStatEntry>();
  const addList = (list?: TradeStatEntry[]) => {
    if (!list) return;
    for (const entry of list) {
      if (mod.pool === 'corrupted' && !isAllowedTradeStatIdForPool('corrupted', entry.id)) {
        continue;
      }
      if (!seen.has(entry.id)) {
        seen.set(entry.id, entry);
      }
    }
  };

  for (const rawText of candidateTexts) {
    const strippedNorm = stripLocalSuffix(normalizeStatTemplate(rawText));
    const strippedStem = stripLocalSuffix(normalizeStemTemplate(rawText));
    const normHits = index.byStrippedNorm.get(strippedNorm);
    if (normHits && normHits.length > 0) {
      addList(normHits);
      // Stop after matching primary text so hybrid mods don't pull unrelated secondary stats unless needed
      break;
    }
    const stemHits = index.byStrippedStem.get(strippedStem);
    if (stemHits && stemHits.length > 0) {
      addList(stemHits);
      break;
    }
  }

  if (
    resolvedEntry &&
    !seen.has(resolvedEntry.id) &&
    isAllowedTradeStatIdForPool(mod.pool, resolvedEntry.id)
  ) {
    seen.set(resolvedEntry.id, resolvedEntry);
  }

  const all = Array.from(seen.values());
  const samePoolCandidates = all.filter((entry) => entry.type === targetPoolType);
  const otherPoolCandidates = all.filter((entry) => entry.type !== targetPoolType);

  return {
    samePoolCandidates,
    allSameTextCandidates: [...samePoolCandidates, ...otherPoolCandidates],
  };
}

/**
 * Live 4-tier runtime resolver for UI components (ModRow, SelectedModsStrip, StatIdMapperModal, Trade Payload).
 * Immediately reflects `VERIFIED_REPOE_TRADE_MAP` and `repoe::` manual overrides across all 28 categories
 * even on already-cached IndexedDB databases.
 */
export function resolveModTradeStat(
  mod: ModDefinition,
  index: StatLookupIndex,
  manualMappings: ManualStatMappings
): ResolvedTradeStatResult {
  const match = matchModToTradeStat(mod, index, manualMappings);
  if (mod.isPseudo || !match.statId) {
    return {
      ...match,
      samePoolCandidates: [],
      allSameTextCandidates: [],
      isAmbiguousUnverified: false,
    };
  }

  const candidates = findMatchingTradeCandidates(mod, index, match.statId);
  const isAmbiguousUnverified =
    match.resolutionTier === 'unverified_ambiguous' && candidates.samePoolCandidates.length > 1;

  return {
    ...match,
    samePoolCandidates: candidates.samePoolCandidates,
    allSameTextCandidates: candidates.allSameTextCandidates,
    isAmbiguousUnverified,
  };
}

/**
 * Scans all categories and returns a deduplicated list of unverified ambiguous Trade stats
 * (Tier 4 stats with 2+ same-pool candidates lacking a user override, verified map entry, or EE2 `(Local)` signal),
 * keyed by unique `repoeStatId`.
 */
export function buildUnverifiedAmbiguousAudit(
  modsByCategory: Record<string, ModDefinition[]>,
  index: StatLookupIndex,
  manualMappings: ManualStatMappings
): AmbiguousStatAuditEntry[] {
  const byRepoeId = new Map<
    string,
    {
      repoeStatId: string;
      isLocal: boolean;
      text: string;
      activeStatId: string;
      candidates: Array<{ id: string; text: string; ref?: string; type: string }>;
      categorySet: Set<string>;
    }
  >();

  for (const [catId, mods] of Object.entries(modsByCategory)) {
    for (const mod of mods) {
      if (mod.isPseudo) continue;
      const resolved = resolveModTradeStat(mod, index, manualMappings);
      if (!resolved.isAmbiguousUnverified || !resolved.statId) continue;

      const repoeId = resolved.primaryRepoeStatId ?? getPrimaryRepoeStatKey(mod) ?? mod.text;
      const existing = byRepoeId.get(repoeId);
      if (existing) {
        existing.categorySet.add(catId);
        // Prefer displaying a clean non-hybrid text label if we previously saw a hybrid
        if (existing.text.includes(' / ') && !mod.text.includes(' / ')) {
          existing.text = mod.text;
        }
      } else {
        const displayText =
          mod.isHybrid && mod.statTexts && mod.statTexts[0]
            ? mod.statTexts[0]
            : mod.text;
        byRepoeId.set(repoeId, {
          repoeStatId: repoeId,
          isLocal: resolved.isLocal,
          text: displayText,
          activeStatId: resolved.statId,
          candidates: resolved.samePoolCandidates.map((c) => ({
            id: c.id,
            text: c.text,
            ...(c.ref ? { ref: c.ref } : {}),
            type: c.type,
          })),
          categorySet: new Set([catId]),
        });
      }
    }
  }

  return Array.from(byRepoeId.values())
    .map((item) => ({
      repoeStatId: item.repoeStatId,
      isLocal: item.isLocal,
      text: item.text,
      activeStatId: item.activeStatId,
      candidates: item.candidates,
      categories: Array.from(item.categorySet).sort(),
    }))
    .sort((a, b) => {
      if (a.isLocal !== b.isLocal) return a.isLocal ? -1 : 1;
      return a.repoeStatId.localeCompare(b.repoeStatId);
    });
}

/**
 * Formats the deduplicated ambiguous Trade stats audit as concise plain text for copying.
 */
export function formatAmbiguousAuditText(entries: AmbiguousStatAuditEntry[]): string {
  if (entries.length === 0) {
    return 'ExileWeight Ambiguous Trade Stats Audit: 0 unverified ambiguous stats remaining.';
  }

  const lines: string[] = [
    `ExileWeight Unverified Ambiguous Trade Stats Audit (${entries.length} unique RePoE stat IDs)`,
    '------------------------------------------------------------------------',
  ];

  entries.forEach((entry, idx) => {
    const scope = entry.isLocal ? 'LOCAL' : 'GLOBAL';
    const catCount = entry.categories.length;
    lines.push(
      `${idx + 1}. ${entry.repoeStatId} [${scope}] — "${entry.text}" (${catCount} ${
        catCount === 1 ? 'category' : 'categories'
      })`
    );
    lines.push(`   Active: ${entry.activeStatId}`);
    lines.push('   Candidates:');
    for (const c of entry.candidates) {
      const refPart = c.ref ? ` | ref: ${c.ref}` : '';
      lines.push(`     - ${c.id}${refPart}`);
    }
  });

  return lines.join('\n');
}

/**
 * Re-applies stat matching across an entire modsByCategory map.
 * Also upgrades raw fallback labels to clean official Trade stat text when matched.
 */
export function remapAllCategoryMods(
  modsByCategory: Record<string, ModDefinition[]>,
  tradeStats: TradeStatEntry[],
  manualMappings: ManualStatMappings
): { modsByCategory: Record<string, ModDefinition[]>; matchedCount: number; totalCount: number } {
  const index = buildStatLookupIndex(tradeStats);
  const updated: Record<string, ModDefinition[]> = {};
  let matchedCount = 0;
  let totalCount = 0;

  for (const [catId, mods] of Object.entries(modsByCategory)) {
    updated[catId] = mods.map((mod) => {
      totalCount++;
      const cleanedText = cleanPoe2Markup(mod.text);
      const cleanedMod = cleanedText === mod.text ? mod : { ...mod, text: cleanedText };
      const res = matchModToTradeStat(cleanedMod, index, manualMappings);
      if (res.statId) matchedCount++;
      const upgradedText = res.resolvedDisplayText
        ? cleanPoe2Markup(res.resolvedDisplayText)
        : cleanedMod.isFallbackText && !cleanedMod.isHybrid && res.statText
          ? cleanPoe2Markup(res.statText)
          : cleanedText;
      return {
        ...cleanedMod,
        text: upgradedText,
        isFallbackText:
          res.resolvedDisplayText
            ? false
            : cleanedMod.isFallbackText && (!res.statText || cleanedMod.isHybrid)
              ? true
              : false,
        tradeStatId: res.statId,
        tradeStatText: res.statText,
      };
    });
  }

  return { modsByCategory: updated, matchedCount, totalCount };
}
