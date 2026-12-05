export const POE2_OFFICIAL_LEAGUES_URL =
  'https://api.pathofexile.com/leagues?realm=poe2&type=main';
export const POE2SCOUT_LEAGUES_URL = 'https://poe2scout.com/api/leagues';
export const POE2_TRADE_LEAGUES_URL =
  'https://www.pathofexile.com/api/trade2/data/leagues';

export const DEFAULT_FALLBACK_LEAGUES: readonly string[] = [
  'Forbidden Rites',
  'HC Forbidden Rites',
  'Standard',
  'Hardcore',
];

const LEAGUES_STATE_KEY = 'exileweight_leagues_state_v1';
const LEGACY_LEAGUE_KEY = 'exileweight_league_v1';

export interface RawLeagueEntry {
  name: string;
  startAt?: string | null;
}

export interface StoredLeagueState {
  fetchedLeagues: string[];
  customLeagues: string[];
  lastDetectedChallenge: string | null;
  updatedAt: string | null;
}

export interface LeagueFetchResult {
  leagues: string[] | null;
  sourceLabel: string | null;
  warning: string | null;
}

export function isSsfLeague(name: string): boolean {
  return /\bssf\b/i.test(name) || /solo\s*self[\s-]*found/i.test(name);
}

export function isStandardLeague(name: string): boolean {
  return name.trim().toLowerCase() === 'standard';
}

export function isPermanentHardcoreLeague(name: string): boolean {
  return name.trim().toLowerCase() === 'hardcore';
}

export function isHardcoreChallengeLeague(name: string): boolean {
  const trimmed = name.trim();
  if (isPermanentHardcoreLeague(trimmed)) return false;
  return (
    /^hc\b/i.test(trimmed) ||
    /^hardcore\b/i.test(trimmed) ||
    /\bhc$/i.test(trimmed) ||
    /\(hc\)/i.test(trimmed)
  );
}

function stripHardcorePrefix(name: string): string {
  return name
    .trim()
    .replace(/^(?:hc|hardcore)\s+/i, '')
    .replace(/\s*\(hc\)\s*$/i, '')
    .replace(/\s+hc$/i, '')
    .trim()
    .toLowerCase();
}

function parseTimestampMs(iso?: string | null): number | null {
  if (!iso || typeof iso !== 'string') return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Filters out SSF leagues, deduplicates case-insensitively, and sorts leagues so:
 * 1. Newest active softcore challenge league(s) come first
 * 2. Hardcore challenge variant(s) follow immediately
 * 3. Standard
 * 4. Hardcore
 */
export function sortTradeLeagues(entries: RawLeagueEntry[]): string[] {
  const seen = new Set<string>();
  const unique: Array<{ name: string; startMs: number | null; index: number }> = [];

  entries.forEach((entry, index) => {
    const clean = typeof entry.name === 'string' ? entry.name.trim() : '';
    if (!clean) return;
    if (isSsfLeague(clean)) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    unique.push({
      name: clean,
      startMs: parseTimestampMs(entry.startAt),
      index,
    });
  });

  const softcoreChallenge: typeof unique = [];
  const hardcoreChallenge: typeof unique = [];
  let standardEntry: (typeof unique)[number] | null = null;
  let hardcoreEntry: (typeof unique)[number] | null = null;

  for (const item of unique) {
    if (isStandardLeague(item.name)) {
      standardEntry = item;
    } else if (isPermanentHardcoreLeague(item.name)) {
      hardcoreEntry = item;
    } else if (isHardcoreChallengeLeague(item.name)) {
      hardcoreChallenge.push(item);
    } else {
      softcoreChallenge.push(item);
    }
  }

  // Sort challenge leagues newest-first when startAt timestamps are available; otherwise keep source order
  const sortChallengeDesc = (
    a: (typeof unique)[number],
    b: (typeof unique)[number]
  ) => {
    if (a.startMs !== null && b.startMs !== null && a.startMs !== b.startMs) {
      return b.startMs - a.startMs;
    }
    return a.index - b.index;
  };

  softcoreChallenge.sort(sortChallengeDesc);

  // Align HC challenge leagues to follow the exact order of their matching softcore challenge league
  const softcoreOrder = new Map<string, number>();
  softcoreChallenge.forEach((item, idx) => {
    softcoreOrder.set(item.name.toLowerCase(), idx);
  });

  hardcoreChallenge.sort((a, b) => {
    const rankA = softcoreOrder.get(stripHardcorePrefix(a.name));
    const rankB = softcoreOrder.get(stripHardcorePrefix(b.name));
    if (rankA !== undefined && rankB !== undefined && rankA !== rankB) {
      return rankA - rankB;
    }
    if (rankA !== undefined && rankB === undefined) return -1;
    if (rankA === undefined && rankB !== undefined) return 1;
    return sortChallengeDesc(a, b);
  });

  const result: string[] = [
    ...softcoreChallenge.map((e) => e.name),
    ...hardcoreChallenge.map((e) => e.name),
  ];

  if (standardEntry) result.push(standardEntry.name);
  if (hardcoreEntry) result.push(hardcoreEntry.name);

  return result;
}

function hasSsfRule(obj: Record<string, unknown>): boolean {
  const rules = obj.rules;
  if (!Array.isArray(rules)) return false;
  return rules.some((rule) => {
    if (!rule || typeof rule !== 'object') return false;
    const r = rule as Record<string, unknown>;
    const id = typeof r.id === 'string' ? r.id : '';
    const name = typeof r.name === 'string' ? r.name : '';
    return (
      id.toLowerCase() === 'noselfparty' ||
      id.toLowerCase() === 'noparty' ||
      isSsfLeague(id) ||
      isSsfLeague(name)
    );
  });
}

function extractLeagueArray(parsed: unknown): unknown[] {
  if (Array.isArray(parsed)) return parsed;
  if (!parsed || typeof parsed !== 'object') return [];
  const obj = parsed as Record<string, unknown>;
  if (Array.isArray(obj.result)) return obj.result;
  if (Array.isArray(obj.leagues)) return obj.leagues;
  if (Array.isArray(obj.data)) return obj.data;
  return [];
}

/**
 * Parses JSON from any of:
 * 1. Official PoE API (/leagues?realm=poe2&type=main)
 * 2. Official Trade API (/api/trade2/data/leagues -> { result: [{ id, realm, text }] })
 * 3. poe2scout.com/api/leagues (array of strings or objects with value/name/id/league)
 */
export function parseLeaguesPayload(raw: unknown): string[] {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) {
      throw new Error('Leagues JSON is empty.');
    }
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error('Invalid JSON. Paste the raw JSON from pathofexile.com/api/trade2/data/leagues.');
    }
  }

  const rawItems = extractLeagueArray(parsed);
  if (rawItems.length === 0) {
    return [];
  }

  // If items carry a `realm` field and at least one is `poe2`, filter strictly to `poe2`
  const hasPoe2Realm = rawItems.some(
    (item) =>
      item &&
      typeof item === 'object' &&
      typeof (item as Record<string, unknown>).realm === 'string' &&
      ((item as Record<string, unknown>).realm as string).toLowerCase() === 'poe2'
  );

  const entries: RawLeagueEntry[] = [];
  for (const item of rawItems) {
    if (typeof item === 'string') {
      entries.push({ name: item });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;

    if (hasPoe2Realm && typeof rec.realm === 'string' && rec.realm.toLowerCase() !== 'poe2') {
      continue;
    }
    if (hasSsfRule(rec)) continue;

    const candidate =
      (typeof rec.id === 'string' && rec.id.trim()) ||
      (typeof rec.value === 'string' && rec.value.trim()) ||
      (typeof rec.name === 'string' && rec.name.trim()) ||
      (typeof rec.league === 'string' && rec.league.trim()) ||
      (typeof rec.text === 'string' && rec.text.trim()) ||
      '';

    if (!candidate) continue;
    const startAt =
      typeof rec.startAt === 'string'
        ? rec.startAt
        : typeof rec.start_at === 'string'
          ? rec.start_at
          : null;

    entries.push({ name: candidate, startAt });
  }

  return sortTradeLeagues(entries);
}

/**
 * Returns the newest active softcore trade challenge league (first non-Standard / non-Hardcore entry),
 * or null if only permanent leagues exist.
 */
export function pickNewestChallengeLeague(leagues: readonly string[]): string | null {
  for (const league of leagues) {
    const clean = league.trim();
    if (!clean) continue;
    if (
      !isStandardLeague(clean) &&
      !isPermanentHardcoreLeague(clean) &&
      !isHardcoreChallengeLeague(clean)
    ) {
      return clean;
    }
  }
  for (const league of leagues) {
    const clean = league.trim();
    if (!clean) continue;
    if (!isStandardLeague(clean) && !isPermanentHardcoreLeague(clean)) {
      return clean;
    }
  }
  return null;
}

/**
 * Returns the default trade league: newest active challenge league, falling back to Standard.
 */
export function pickDefaultLeague(leagues: readonly string[]): string {
  const challenge = pickNewestChallengeLeague(leagues);
  if (challenge) return challenge;
  const standard = leagues.find((l) => isStandardLeague(l));
  return standard ?? leagues[0] ?? 'Standard';
}

/**
 * Builds the final dropdown options list: custom leagues first (most recent at top),
 * followed by the sorted fetched/fallback PoE 2 trade leagues without duplicates.
 */
export function buildLeagueDropdownOptions(
  fetchedLeagues: readonly string[],
  customLeagues: readonly string[],
  activeLeague?: string
): string[] {
  const base = fetchedLeagues.length > 0 ? fetchedLeagues : DEFAULT_FALLBACK_LEAGUES;
  const seen = new Set<string>();
  const result: string[] = [];

  const pushUnique = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(clean);
  };

  for (const c of customLeagues) pushUnique(c);
  for (const l of base) pushUnique(l);
  if (activeLeague) pushUnique(activeLeague);

  return result;
}

export function addCustomLeagueToState(
  state: StoredLeagueState,
  leagueName: string
): StoredLeagueState {
  const clean = leagueName.trim();
  if (!clean) return state;
  const key = clean.toLowerCase();
  const nextCustom = [
    clean,
    ...state.customLeagues.filter((existing) => existing.toLowerCase() !== key),
  ];
  return {
    ...state,
    customLeagues: nextCustom,
  };
}

/**
 * Merges newly fetched PoE 2 leagues into persisted league state.
 * If a newer active challenge league is detected compared to `lastDetectedChallenge`,
 * switches selection automatically; otherwise preserves the user's current selection.
 */
export function applyFetchedLeagues(
  currentState: StoredLeagueState,
  currentSelectedLeague: string,
  fetchedLeagues: string[]
): {
  nextState: StoredLeagueState;
  nextSelectedLeague: string;
  switchedToNewChallenge: boolean;
} {
  if (fetchedLeagues.length === 0) {
    return {
      nextState: currentState,
      nextSelectedLeague: currentSelectedLeague,
      switchedToNewChallenge: false,
    };
  }

  const newestChallenge = pickNewestChallengeLeague(fetchedLeagues);
  const prevChallenge = currentState.lastDetectedChallenge;
  const isNewerChallenge =
    Boolean(newestChallenge) &&
    (!prevChallenge || newestChallenge!.toLowerCase() !== prevChallenge.toLowerCase());

  const nextState: StoredLeagueState = {
    ...currentState,
    fetchedLeagues,
    lastDetectedChallenge: newestChallenge ?? prevChallenge,
    updatedAt: new Date().toISOString(),
  };

  const nextSelectedLeague =
    isNewerChallenge && newestChallenge
      ? newestChallenge
      : currentSelectedLeague.trim() || pickDefaultLeague(fetchedLeagues);

  return {
    nextState,
    nextSelectedLeague,
    switchedToNewChallenge: Boolean(
      isNewerChallenge &&
        newestChallenge &&
        newestChallenge.toLowerCase() !== currentSelectedLeague.trim().toLowerCase()
    ),
  };
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 6500): Promise<unknown> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    globalThis.clearTimeout(timer);
  }
}

/**
 * Attempts to fetch active PoE 2 trade leagues from CORS-friendly endpoints in order:
 * 1. https://api.pathofexile.com/leagues?realm=poe2&type=main
 * 2. https://poe2scout.com/api/leagues
 * Never throws; returns a non-fatal warning if all endpoints fail or are blocked by CORS.
 */
export async function fetchActivePoe2Leagues(): Promise<LeagueFetchResult> {
  const endpoints: Array<{ url: string; label: string }> = [
    { url: POE2_OFFICIAL_LEAGUES_URL, label: 'api.pathofexile.com' },
    { url: POE2SCOUT_LEAGUES_URL, label: 'poe2scout.com' },
  ];

  const errors: string[] = [];

  for (const endpoint of endpoints) {
    try {
      const json = await fetchJsonWithTimeout(endpoint.url);
      const leagues = parseLeaguesPayload(json);
      if (leagues.length > 0) {
        return {
          leagues,
          sourceLabel: endpoint.label,
          warning: null,
        };
      }
      errors.push(`${endpoint.label}: returned 0 trade leagues`);
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'network/CORS error';
      errors.push(`${endpoint.label}: ${reason}`);
    }
  }

  return {
    leagues: null,
    sourceLabel: null,
    warning: `Could not auto-fetch active PoE 2 leagues (${errors.join('; ')}). Using cached/built-in league list — you can add a custom league or paste leagues JSON anytime.`,
  };
}

export function loadLeagueState(): StoredLeagueState {
  const fallback: StoredLeagueState = {
    fetchedLeagues: [...DEFAULT_FALLBACK_LEAGUES],
    customLeagues: [],
    lastDetectedChallenge: pickNewestChallengeLeague(DEFAULT_FALLBACK_LEAGUES),
    updatedAt: null,
  };

  try {
    const raw = localStorage.getItem(LEAGUES_STATE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredLeagueState>;
    const fetched =
      Array.isArray(parsed.fetchedLeagues) && parsed.fetchedLeagues.length > 0
        ? parsed.fetchedLeagues.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        : [...DEFAULT_FALLBACK_LEAGUES];
    const custom = Array.isArray(parsed.customLeagues)
      ? parsed.customLeagues.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [];
    return {
      fetchedLeagues: fetched.length > 0 ? fetched : [...DEFAULT_FALLBACK_LEAGUES],
      customLeagues: custom,
      lastDetectedChallenge:
        typeof parsed.lastDetectedChallenge === 'string' && parsed.lastDetectedChallenge.trim()
          ? parsed.lastDetectedChallenge.trim()
          : pickNewestChallengeLeague(fetched),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch {
    return fallback;
  }
}

export function saveLeagueState(state: StoredLeagueState): void {
  try {
    localStorage.setItem(LEAGUES_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadInitialSelectedLeague(state: StoredLeagueState): string {
  try {
    const saved = localStorage.getItem(LEGACY_LEAGUE_KEY);
    if (saved && saved.trim()) {
      return saved.trim();
    }
  } catch {
    // Ignore
  }
  const available = buildLeagueDropdownOptions(state.fetchedLeagues, state.customLeagues);
  return pickDefaultLeague(available);
}
