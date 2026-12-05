import { ManualStatMappings, ModDefinition, TradeStatEntry } from '../types/poe2';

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
 * Pluralization/synonym-tolerant template normalizer for minor PoE 2 phrasing mismatches
 * (e.g., `Penetrate` vs `Penetrates`, `Critical Strike` vs `Critical Hit`, `Reservation Efficiency of Skills`).
 */
export function normalizeStemTemplate(text: string): string {
  const base = normalizeStatTemplate(text)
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

export interface ParsedTradeStatsResult {
  entries: TradeStatEntry[];
  emptyPrefixStatId?: string;
  emptySuffixStatId?: string;
}

interface ExiledExchangeStatObj {
  ref?: string;
  matchers?: Array<{ string?: string; negate?: boolean }>;
  trade?: {
    ids?: Record<string, string[]>;
  };
}

/**
 * Extracts all TradeStatEntry records from an Exiled Exchange 2 NDJSON/JSON stat object,
 * preserving `(Local)` annotations and `ref` metadata and attaching alternate `matchers[].string` as aliases.
 */
function extractExiledExchangeEntries(
  obj: ExiledExchangeStatObj,
  pushEntry: (id: unknown, text: unknown, type: unknown, aliases?: string[], ref?: string) => void
): void {
  if (!obj?.trade?.ids || typeof obj.trade.ids !== 'object') return;
  const refText = typeof obj.ref === 'string' && obj.ref.trim() ? obj.ref.trim() : undefined;
  const matcherStrings = Array.isArray(obj.matchers)
    ? obj.matchers
        .map((m) => (typeof m?.string === 'string' ? m.string.trim() : ''))
        .filter(Boolean)
    : [];

  const canonicalText = refText || matcherStrings[0];
  if (!canonicalText) return;

  const isCanonicalLocal = /\(local\)/i.test(canonicalText);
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
        pushEntry(statId.trim(), canonicalText, poolType, aliases, refText);
      }
    }
  }
}

/**
 * Parses raw Trade stats from either:
 * 1) Official PoE 2 Trade API JSON: { result: [ { id, label, entries: [ { id, text, type } ] } ] }
 * 2) Flat array of TradeStatEntry objects
 * 3) NDJSON lines (used by Exiled Exchange 2 `stats.ndjson`)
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
    ref?: string
  ) => {
    if (typeof id !== 'string' || typeof text !== 'string') return;
    const cleanId = id.trim();
    const cleanText = cleanPoe2Markup(text);
    const cleanRef = typeof ref === 'string' && ref.trim() ? cleanPoe2Markup(ref) : undefined;
    if (!cleanId || !cleanText) return;

    const existing = entryById.get(cleanId);
    if (existing) {
      if (cleanRef && (!existing.ref || (/\(local\)|\blocal\b/i.test(cleanRef) && !/\(local\)|\blocal\b/i.test(existing.ref)))) {
        existing.ref = cleanRef;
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
      ...(cleanRef ? { ref: cleanRef } : {}),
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
            pushEntry(entry?.id, entry?.text, entry?.type ?? groupType, undefined, entry?.ref);
          }
        }
      }
    } else if (Array.isArray(data)) {
      for (const item of data) {
        if (item && Array.isArray(item.entries)) {
          for (const entry of item.entries) {
            pushEntry(entry?.id, entry?.text, entry?.type ?? item.id, undefined, entry?.ref);
          }
        } else if (item?.id && item?.text) {
          pushEntry(item.id, item.text, item.type, item.aliases, item.ref);
        } else if (item?.trade?.ids) {
          extractExiledExchangeEntries(item as ExiledExchangeStatObj, pushEntry);
        }
      }
    } else if (data && typeof data === 'object') {
      if ((data as ExiledExchangeStatObj).trade?.ids) {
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
          pushEntry(obj.id, obj.text, obj.type, obj.aliases, obj.ref);
        } else if (obj?.trade?.ids) {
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

export interface StatLookupIndex {
  byId: Map<string, TradeStatEntry>;
  byTypeAndNorm: Map<string, TradeStatEntry[]>;
  byTypeAndStem: Map<string, TradeStatEntry[]>;
  byNorm: Map<string, TradeStatEntry[]>;
  byStem: Map<string, TradeStatEntry[]>;
  byStrippedNorm: Map<string, TradeStatEntry[]>;
  byStrippedStem: Map<string, TradeStatEntry[]>;
  byTokenKey: Map<string, TradeStatEntry[]>;
}

/**
 * Builds an O(1) lookup index over imported TradeStatEntry[] for fast batch matching.
 * Preserves ALL duplicate-label candidates in arrays (never overwriting identical-text stats).
 */
export function buildStatLookupIndex(tradeStats: TradeStatEntry[]): StatLookupIndex {
  const byId = new Map<string, TradeStatEntry>();
  const byTypeAndNorm = new Map<string, TradeStatEntry[]>();
  const byTypeAndStem = new Map<string, TradeStatEntry[]>();
  const byNorm = new Map<string, TradeStatEntry[]>();
  const byStem = new Map<string, TradeStatEntry[]>();
  const byStrippedNorm = new Map<string, TradeStatEntry[]>();
  const byStrippedStem = new Map<string, TradeStatEntry[]>();
  const byTokenKey = new Map<string, TradeStatEntry[]>();

  const pushMapList = (map: Map<string, TradeStatEntry[]>, key: string, entry: TradeStatEntry) => {
    const list = map.get(key);
    if (list) {
      if (!list.some((item) => item.id === entry.id)) list.push(entry);
    } else {
      map.set(key, [entry]);
    }
  };

  for (const entry of tradeStats) {
    const entryType = (entry.type || (entry.id.includes('.') ? entry.id.split('.')[0] : 'explicit')).toLowerCase();
    const normalizedEntry: TradeStatEntry =
      entry.type === entryType ? entry : { ...entry, type: entryType };

    if (!byId.has(normalizedEntry.id)) {
      byId.set(normalizedEntry.id, normalizedEntry);
    }

    const textsToIndex = [
      normalizedEntry.text,
      ...(normalizedEntry.ref && normalizedEntry.ref !== normalizedEntry.text ? [normalizedEntry.ref] : []),
      ...(normalizedEntry.aliases ?? []),
    ];

    for (const rawText of textsToIndex) {
      const norm = normalizeStatTemplate(rawText);
      const stem = normalizeStemTemplate(rawText);
      const strippedNorm = stripLocalSuffix(norm);
      const strippedStem = stripLocalSuffix(stem);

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
    }
  }

  return {
    byId,
    byTypeAndNorm,
    byTypeAndStem,
    byNorm,
    byStem,
    byStrippedNorm,
    byStrippedStem,
    byTokenKey,
  };
}

function hasLocalHint(entry: TradeStatEntry): boolean {
  if (/\(local\)/i.test(entry.text)) return true;
  if (entry.ref && /\(local\)|\blocal\b/i.test(entry.ref)) return true;
  if (entry.aliases && entry.aliases.some((a) => /\(local\)/i.test(a))) return true;
  return false;
}

function matchSingleTemplate(
  templateText: string,
  index: StatLookupIndex,
  preferredTypes: string[],
  isLocal: boolean
): TradeStatEntry | undefined {
  const rawNorm = normalizeStatTemplate(templateText);
  const strippedNorm = stripLocalSuffix(rawNorm);
  const rawStem = normalizeStemTemplate(templateText);
  const strippedStem = stripLocalSuffix(rawStem);

  const normCandidates: string[] = isLocal
    ? [`${strippedNorm} (local)`, rawNorm, strippedNorm]
    : [strippedNorm, rawNorm, `${strippedNorm} (local)`];

  const stemCandidates: string[] = isLocal
    ? [`${strippedStem} (local)`, rawStem, strippedStem]
    : [strippedStem, rawStem, `${strippedStem} (local)`];

  // Pass 1a: Exact pool prefix + exact normalized template (strict local-first when isLocal is true)
  if (isLocal) {
    for (const type of preferredTypes) {
      const localHits = index.byTypeAndNorm.get(`${type}::${strippedNorm} (local)`);
      if (localHits && localHits.length > 0) {
        const best = pickBestCandidate(localHits, preferredTypes, true);
        if (best) return best;
      }
      const localStemHits = index.byTypeAndStem.get(`${type}::${strippedStem} (local)`);
      if (localStemHits && localStemHits.length > 0) {
        const best = pickBestCandidate(localStemHits, preferredTypes, true);
        if (best) return best;
      }
    }
  }

  for (const type of preferredTypes) {
    for (const tpl of normCandidates) {
      const hits = index.byTypeAndNorm.get(`${type}::${tpl}`);
      if (hits && hits.length > 0) {
        const best = pickBestCandidate(hits, preferredTypes, isLocal);
        if (best) return best;
      }
    }
  }

  // Pass 1b: Exact pool prefix + plural/synonym-tolerant stem template
  for (const type of preferredTypes) {
    for (const tpl of stemCandidates) {
      const hits = index.byTypeAndStem.get(`${type}::${tpl}`);
      if (hits && hits.length > 0) {
        const best = pickBestCandidate(hits, preferredTypes, isLocal);
        if (best) return best;
      }
    }
  }

  // Pass 2: Any matching normalized or stemmed template, strictly scored by pool + local preference
  for (const tpl of normCandidates) {
    const candidates = index.byNorm.get(tpl);
    if (candidates && candidates.length > 0) {
      const best = pickBestCandidate(candidates, preferredTypes, isLocal);
      if (best) return best;
    }
  }
  for (const tpl of stemCandidates) {
    const candidates = index.byStem.get(tpl);
    if (candidates && candidates.length > 0) {
      const best = pickBestCandidate(candidates, preferredTypes, isLocal);
      if (best) return best;
    }
  }

  // Pass 3: Stripped local fallback (strictly preferring (Local) if isLocal, else global)
  const strippedCandidates =
    index.byStrippedNorm.get(strippedNorm) ?? index.byStrippedStem.get(strippedStem);
  if (strippedCandidates && strippedCandidates.length > 0) {
    const best = pickBestCandidate(strippedCandidates, preferredTypes, isLocal);
    if (best) return best;
  }

  return undefined;
}

/**
 * Matches a single ModDefinition to the best TradeStatEntry, prioritizing:
 * 1. User manual overrides (persisted in localStorage)
 * 2. Exact pool type + normalized template (strictly preferring "(Local)" / local ref / second identical duplicate when mod.isLocal is true)
 * 3. Pluralization/synonym-tolerant stemmed template
 * 4. For Hybrid (multi-stat) mods, matching the primary constituent stat cleanly
 * 5. Canonical token set match (self-heals raw RePoE stat IDs when stat_translations is missing)
 */
export function matchModToTradeStat(
  mod: ModDefinition,
  index: StatLookupIndex,
  manualMappings: ManualStatMappings
): { statId?: string; statText?: string; isManual: boolean } {
  const manual = manualMappings[mod.id];
  if (manual && manual.statId) {
    return { statId: manual.statId, statText: manual.statText, isManual: true };
  }

  const preferredTypes: string[] =
    mod.pool === 'corrupted'
      ? ['implicit', 'explicit', 'enchant']
      : mod.pool === 'desecrated'
        ? ['desecrated', 'explicit', 'pseudo']
        : ['explicit', 'desecrated', 'pseudo'];

  const effectiveIsLocal =
    mod.isLocal || Boolean(mod.statIds?.some((id) => /^local_/i.test(id)));

  // Try full mod text first (handles single-stat mods and combined Trade stats like Armour & Evasion)
  const fullHit = matchSingleTemplate(mod.text, index, preferredTypes, effectiveIsLocal);
  if (fullHit) {
    return { statId: fullHit.id, statText: fullHit.text, isManual: false };
  }

  // For Hybrid (multi-stat) mods (e.g. `#% increased Physical Damage / +# to Accuracy Rating`),
  // match the primary constituent stat line cleanly
  const subLines =
    mod.statTexts && mod.statTexts.length >= 2
      ? mod.statTexts
      : mod.text.includes(' / ')
        ? mod.text.split(' / ').map((s) => s.trim()).filter(Boolean)
        : [];

  for (const subText of subLines) {
    const subHit = matchSingleTemplate(subText, index, preferredTypes, effectiveIsLocal);
    if (subHit) {
      return { statId: subHit.id, statText: subHit.text, isManual: false };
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
      const best = pickBestCandidate(tokCandidates, preferredTypes, effectiveIsLocal);
      if (best) {
        return { statId: best.id, statText: best.text, isManual: false };
      }
    }
  }

  // Preserve pre-bundled tradeStatId if no new index matches (e.g. starter mode)
  if (mod.tradeStatId) {
    return { statId: mod.tradeStatId, statText: mod.tradeStatText ?? mod.text, isManual: false };
  }

  return { statId: undefined, statText: undefined, isManual: false };
}

function pickBestCandidate(
  candidates: TradeStatEntry[],
  preferredTypes: string[],
  preferLocal: boolean
): TradeStatEntry | undefined {
  let bestScore = -Infinity;
  let tiedBest: TradeStatEntry[] = [];

  for (const cand of candidates) {
    let score = 0;
    const typeIdx = preferredTypes.indexOf(cand.type);
    if (typeIdx >= 0) {
      score += (preferredTypes.length - typeIdx) * 10;
    } else if (cand.type === 'explicit') {
      score += 5;
    }

    const isLocalEntry = hasLocalHint(cand);
    // Strict Local vs Global prioritization when `(Local)` / local `ref` hint is present
    if (preferLocal) {
      score += isLocalEntry ? 30 : -15;
    } else {
      score += !isLocalEntry ? 30 : -15;
    }

    if (score > bestScore) {
      bestScore = score;
      tiedBest = [cand];
    } else if (score === bestScore) {
      tiedBest.push(cand);
    }
  }

  if (tiedBest.length === 0) return undefined;

  // Disambiguate identical-text duplicate stats without `(Local)` hints (e.g., `#% increased Spirit`
  // where Trade's first `explicit` entry is global and the second entry is local for Sceptres).
  if (preferLocal && tiedBest.length >= 2 && !hasLocalHint(tiedBest[0])) {
    return tiedBest[1];
  }

  return tiedBest[0];
}

export interface MatchingTradeCandidatesResult {
  /** Duplicate/variant Trade stats sharing the same text within the mod's active pool type (drives the `N IDs` badge) */
  samePoolCandidates: TradeStatEntry[];
  /** All Trade stats sharing the same text across pools, ordered same-pool first (drives the modal's Matching Candidates section) */
  allSameTextCandidates: TradeStatEntry[];
}

/**
 * Finds all imported Trade stats matching a mod's template text (preserving all duplicate identical-label IDs
 * such as global vs. local Sceptre `#% increased Spirit`).
 */
export function findMatchingTradeCandidates(
  mod: ModDefinition,
  index: StatLookupIndex,
  resolvedStatId?: string
): MatchingTradeCandidatesResult {
  if (mod.isPseudo) {
    return { samePoolCandidates: [], allSameTextCandidates: [] };
  }

  const resolvedEntry = resolvedStatId ? index.byId.get(resolvedStatId) : undefined;
  const targetPoolType =
    resolvedEntry?.type ??
    (resolvedStatId && resolvedStatId.includes('.')
      ? resolvedStatId.split('.')[0].toLowerCase()
      : mod.pool === 'corrupted'
        ? 'implicit'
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

  if (resolvedEntry && !seen.has(resolvedEntry.id)) {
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
      const upgradedText =
        cleanedMod.isFallbackText && !cleanedMod.isHybrid && res.statText
          ? cleanPoe2Markup(res.statText)
          : cleanedText;
      return {
        ...cleanedMod,
        text: upgradedText,
        isFallbackText:
          cleanedMod.isFallbackText && (!res.statText || cleanedMod.isHybrid) ? true : false,
        tradeStatId: res.statId,
        tradeStatText: res.statText,
      };
    });
  }

  return { modsByCategory: updated, matchedCount, totalCount };
}
