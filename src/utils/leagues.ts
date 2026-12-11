export const VERCEL_LEAGUES_PROXY_URL = '/api/leagues';
export const POE_NINJA_LEAGUES_URL = 'https://poe.ninja/poe2/api/data/index-state';
export const POE2_TRADE_LEAGUES_URL =
  'https://www.pathofexile.com/api/trade2/data/leagues';

export const DEFAULT_FALLBACK_LEAGUES: readonly string[] = [
  'Forbidden Rites',
  'HC Forbidden Rites',
  'Runes of Aldur',
  'HC Runes of Aldur',
  'Standard',
  'Hardcore',
];

const LEAGUES_STATE_KEY = 'exileweight_leagues_state_v1';
const LEGACY_LEAGUE_KEY = 'exileweight_league_v1';

const POE2_DISPLAY_PREFIX_RE = /^poe2(?:\s*-\s*|\s+)(?=\S)/i;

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
  diagnosticDetail?: string | null;
  proxyUnavailable?: boolean;
  proxyServerError?: string | null;
}

export function stripPoe2DisplayPrefix(name: string): string {
  return name.trim().replace(POE2_DISPLAY_PREFIX_RE, '').trim();
}

export function isSsfLeague(name: string): boolean {
  return /\bssf\b/i.test(name) || /solo\s*self[\s-]*found/i.test(name);
}

export function isRuthlessLeague(name: string): boolean {
  return /\bruthless\b/i.test(name);
}

export function isExcludedLeague(name: string): boolean {
  return isSsfLeague(name) || isRuthlessLeague(name);
}

/**
 * Detects PoE 1 league names that indicate a poisoned PoE 1 API response or stale cache
 * (e.g. legacy PoE 1 Ruthless / Covens leagues).
 */
export function isPoisonedPoe1LeagueName(name: string): boolean {
  return /\bruthless\b/i.test(name) || /\bcovens\b/i.test(name);
}

export function isStandardLeague(name: string): boolean {
  return stripPoe2DisplayPrefix(name).toLowerCase() === 'standard';
}

export function isPermanentHardcoreLeague(name: string): boolean {
  return stripPoe2DisplayPrefix(name).toLowerCase() === 'hardcore';
}

export function isHardcoreChallengeLeague(name: string): boolean {
  const trimmed = stripPoe2DisplayPrefix(name);
  if (isPermanentHardcoreLeague(trimmed)) return false;
  return (
    /^hc\b/i.test(trimmed) ||
    /^hardcore\b/i.test(trimmed) ||
    /\bhc$/i.test(trimmed) ||
    /\(hc\)/i.test(trimmed)
  );
}

function stripHardcorePrefix(name: string): string {
  return stripPoe2DisplayPrefix(name)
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
 * Filters out SSF, Solo Self-Found, and Ruthless leagues, strips any "PoE2 - " display prefix,
 * deduplicates case-insensitively, and sorts leagues so:
 * 1. Active challenge leagues appear first in API / newest-first order, with each Hardcore
 *    variant placed immediately after its matching Softcore counterpart
 * 2. Standard
 * 3. Hardcore
 */
export function sortTradeLeagues(entries: RawLeagueEntry[]): string[] {
  const seen = new Set<string>();
  const unique: Array<{ name: string; startMs: number | null; index: number }> = [];

  entries.forEach((entry, index) => {
    const clean =
      typeof entry.name === 'string' ? stripPoe2DisplayPrefix(entry.name) : '';
    if (!clean) return;
    if (isExcludedLeague(clean)) return;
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
  hardcoreChallenge.sort(sortChallengeDesc);

  // Pair each Hardcore challenge league right after its Softcore counterpart
  const hcByBase = new Map<string, Array<(typeof unique)[number]>>();
  for (const hc of hardcoreChallenge) {
    const baseKey = stripHardcorePrefix(hc.name);
    const list = hcByBase.get(baseKey);
    if (list) {
      list.push(hc);
    } else {
      hcByBase.set(baseKey, [hc]);
    }
  }

  const usedHcNames = new Set<string>();
  const result: string[] = [];

  for (const sc of softcoreChallenge) {
    result.push(sc.name);
    const matchedHc = hcByBase.get(sc.name.toLowerCase());
    if (matchedHc) {
      for (const hc of matchedHc) {
        result.push(hc.name);
        usedHcNames.add(hc.name.toLowerCase());
      }
    }
  }

  // Append any unmatched Hardcore challenge leagues before Standard/Hardcore
  for (const hc of hardcoreChallenge) {
    if (!usedHcNames.has(hc.name.toLowerCase())) {
      result.push(hc.name);
    }
  }

  if (standardEntry) result.push(standardEntry.name);
  if (hardcoreEntry) result.push(hardcoreEntry.name);

  return result;
}

function hasExcludedRule(obj: Record<string, unknown>): boolean {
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
      id.toLowerCase() === 'hardmode' ||
      isExcludedLeague(id) ||
      isExcludedLeague(name)
    );
  });
}

function extractLeagueArray(parsed: unknown): { items: unknown[]; isEconomyLeagues: boolean } {
  if (Array.isArray(parsed)) return { items: parsed, isEconomyLeagues: false };
  if (!parsed || typeof parsed !== 'object') return { items: [], isEconomyLeagues: false };
  const obj = parsed as Record<string, unknown>;
  if (Array.isArray(obj.economyLeagues)) {
    return { items: obj.economyLeagues, isEconomyLeagues: true };
  }
  if (Array.isArray(obj.result)) return { items: obj.result, isEconomyLeagues: false };
  if (Array.isArray(obj.leagues)) return { items: obj.leagues, isEconomyLeagues: false };
  if (Array.isArray(obj.data)) return { items: obj.data, isEconomyLeagues: false };
  return { items: [], isEconomyLeagues: false };
}

function extractCandidateName(item: unknown): string {
  if (typeof item === 'string') return item.trim();
  if (!item || typeof item !== 'object') return '';
  const rec = item as Record<string, unknown>;
  return (
    (typeof rec.displayName === 'string' && rec.displayName.trim()) ||
    (typeof rec.id === 'string' && rec.id.trim()) ||
    (typeof rec.value === 'string' && rec.value.trim()) ||
    (typeof rec.name === 'string' && rec.name.trim()) ||
    (typeof rec.league === 'string' && rec.league.trim()) ||
    (typeof rec.text === 'string' && rec.text.trim()) ||
    ''
  );
}

/**
 * Inspects a raw JSON leagues payload (before filtering) and returns true if it
 * looks like a PoE 1 league list (e.g., contains "Ruthless" or "Covens").
 * Note: Mixed-realm payloads (official Trade data with both `realm: "pc"` and
 * `realm: "poe2"` entries) are only considered poisoned if a PoE 2 entry or
 * realm-less entry contains PoE 1 league markers.
 */
export function containsPoe1Poison(raw: unknown): boolean {
  const { items: rawItems } = extractLeagueArray(raw);
  if (rawItems.length === 0) return false;

  for (const item of rawItems) {
    if (typeof item === 'string') {
      if (isPoisonedPoe1LeagueName(item)) return true;
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;

    // If explicitly tagged with another realm (e.g., official mixed-realm list), skip it here
    if (
      typeof rec.realm === 'string' &&
      rec.realm.trim() !== '' &&
      rec.realm.trim().toLowerCase() !== 'poe2'
    ) {
      continue;
    }

    const fields = [rec.displayName, rec.id, rec.value, rec.name, rec.league, rec.text];
    for (const field of fields) {
      if (typeof field === 'string' && isPoisonedPoe1LeagueName(field)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Parses JSON from any of:
 * 1. Vercel Serverless Proxy (/api/leagues -> { leagues: [...], source })
 * 2. poe.ninja PoE 2 index-state ({ economyLeagues: [{ displayName, name }] })
 * 3. Official Trade API (/api/trade2/data/leagues -> { result: [{ id, realm, text }] })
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
      throw new Error(
        'Invalid JSON. Paste the raw JSON from pathofexile.com/api/trade2/data/leagues.'
      );
    }
  }

  const { items: rawItems, isEconomyLeagues } = extractLeagueArray(parsed);
  if (rawItems.length === 0) {
    return [];
  }

  const entries: RawLeagueEntry[] = [];
  for (const item of rawItems) {
    if (typeof item === 'string') {
      entries.push({ name: item });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;

    // Strictly enforce realm === "poe2" whenever realm is present
    if (
      typeof rec.realm === 'string' &&
      rec.realm.trim() !== '' &&
      rec.realm.trim().toLowerCase() !== 'poe2'
    ) {
      continue;
    }
    if (hasExcludedRule(rec)) continue;

    const candidate = extractCandidateName(rec);
    if (!candidate) continue;

    const startAt =
      typeof rec.startAt === 'string'
        ? rec.startAt
        : typeof rec.start_at === 'string'
          ? rec.start_at
          : null;

    entries.push({ name: candidate, startAt });
  }

  const sorted = sortTradeLeagues(entries);
  if (isEconomyLeagues && sorted.length > 0) {
    const lowerSet = new Set(sorted.map((l) => l.toLowerCase()));
    if (!lowerSet.has('standard')) sorted.push('Standard');
    if (!lowerSet.has('hardcore')) sorted.push('Hardcore');
  }
  return sorted;
}

/**
 * Returns the first active Softcore challenge league (does NOT start with "HC " / "Hardcore",
 * is NOT "Standard" or "Hardcore", and is not excluded/poisoned), or null if none exists.
 */
export function pickNewestChallengeLeague(leagues: readonly string[]): string | null {
  for (const league of leagues) {
    const clean = stripPoe2DisplayPrefix(league);
    if (!clean) continue;
    if (isExcludedLeague(clean) || isPoisonedPoe1LeagueName(clean)) continue;
    if (
      !isStandardLeague(clean) &&
      !isPermanentHardcoreLeague(clean) &&
      !isHardcoreChallengeLeague(clean)
    ) {
      return clean;
    }
  }
  return null;
}

/**
 * Always picks the first Softcore challenge league (e.g. "Forbidden Rites").
 * Falls back to "Standard" ONLY if no Softcore challenge league exists.
 */
export function pickDefaultLeague(leagues: readonly string[]): string {
  const challenge = pickNewestChallengeLeague(leagues);
  if (challenge) return challenge;
  const standard = leagues.find((l) => isStandardLeague(l));
  return standard ? stripPoe2DisplayPrefix(standard) : 'Standard';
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
    const clean = stripPoe2DisplayPrefix(name);
    if (!clean) return;
    if (isExcludedLeague(clean)) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(clean);
  };

  for (const c of customLeagues) pushUnique(c);
  for (const l of base) pushUnique(l);
  if (activeLeague && !isPoisonedPoe1LeagueName(activeLeague)) {
    pushUnique(activeLeague);
  }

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
 * If a newer active Softcore challenge league is detected compared to `lastDetectedChallenge`
 * (or if the current selection was a poisoned PoE 1 league), switches selection automatically;
 * otherwise preserves the user's current selection.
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
  const currentIsPoisoned =
    !currentSelectedLeague.trim() ||
    isPoisonedPoe1LeagueName(currentSelectedLeague) ||
    isExcludedLeague(currentSelectedLeague);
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
    currentIsPoisoned
      ? pickDefaultLeague(fetchedLeagues)
      : isNewerChallenge && newestChallenge
        ? newestChallenge
        : currentSelectedLeague.trim() || pickDefaultLeague(fetchedLeagues);

  return {
    nextState,
    nextSelectedLeague,
    switchedToNewChallenge: Boolean(
      (isNewerChallenge || currentIsPoisoned) &&
        nextSelectedLeague.toLowerCase() !== currentSelectedLeague.trim().toLowerCase()
    ),
  };
}

export interface NewChallengeLeagueDetection {
  newTopLeague: string | null;
  previousLeagueMissing: boolean;
  autoFallbackLeague: string | null;
}

/**
 * Pure launch-day league detector comparing previously known leagues vs freshly fetched leagues:
 * - Detects when the user's currently selected league vanished (and is not a user custom league)
 *   so the app can safely auto-fallback to the top available league.
 * - Detects when a brand-new top Softcore challenge league appears so the UI can surface a
 *   non-blocking 1-click switch prompt.
 */
export function detectNewChallengeLeague(
  prevLeagues: readonly string[],
  nextLeagues: readonly string[],
  currentSelectedLeague: string,
  customLeagues: readonly string[] = []
): NewChallengeLeagueDetection {
  if (nextLeagues.length === 0) {
    return {
      newTopLeague: null,
      previousLeagueMissing: false,
      autoFallbackLeague: null,
    };
  }

  const cleanCurrent = stripPoe2DisplayPrefix(currentSelectedLeague);
  const currentLower = cleanCurrent.toLowerCase();
  const isUserCustom =
    Boolean(cleanCurrent) &&
    customLeagues.some((c) => stripPoe2DisplayPrefix(c).toLowerCase() === currentLower);
  const existsInNext =
    Boolean(cleanCurrent) &&
    nextLeagues.some((l) => stripPoe2DisplayPrefix(l).toLowerCase() === currentLower);

  const previousLeagueMissing = Boolean(cleanCurrent) && !isUserCustom && !existsInNext;
  const autoFallbackLeague = previousLeagueMissing ? pickDefaultLeague(nextLeagues) : null;

  const prevTop = pickNewestChallengeLeague(prevLeagues);
  const nextTop = pickNewestChallengeLeague(nextLeagues);
  const isNewTop =
    Boolean(nextTop) &&
    (!prevTop || nextTop!.toLowerCase() !== prevTop.toLowerCase()) &&
    currentLower !== nextTop!.toLowerCase();

  return {
    newTopLeague: isNewTop ? nextTop : null,
    previousLeagueMissing,
    autoFallbackLeague,
  };
}

async function fetchResponseWithTimeout(
  url: string,
  timeoutMs = 15000,
  fetchFn: typeof fetch = fetch
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchFn(url, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    });
  } finally {
    globalThis.clearTimeout(timer);
  }
}

function formatProxyErrorDetail(status: number, json: unknown): string {
  if (json && typeof json === 'object') {
    const rec = json as Record<string, unknown>;
    const errMsg =
      typeof rec.error === 'string' && rec.error.trim()
        ? rec.error.trim()
        : `League proxy error (HTTP ${status})`;
    const details = Array.isArray(rec.details)
      ? rec.details.filter((d): d is string => typeof d === 'string' && d.trim().length > 0)
      : [];
    return details.length > 0 ? `${errMsg} (${details.join('; ')})` : `${errMsg} (HTTP ${status})`;
  }
  return `League proxy returned HTTP ${status}`;
}

function resolveProxySourceLabel(json: unknown): string {
  if (json && typeof json === 'object') {
    const src = (json as Record<string, unknown>).source;
    if (src === 'poe.ninja') return 'poe.ninja';
    if (src === 'official') return 'PoE 2 API';
  }
  return 'poe.ninja';
}

export const LEAGUE_REFRESH_UNAVAILABLE_MESSAGE =
  'Could not reach league API — using cached list or "+ Custom league..."';

/**
 * Fetches active PoE 2 trade leagues from the Vercel Serverless Proxy (/api/leagues),
 * which resolves server-side via poe.ninja PoE 2 index-state -> official PoE 2 Trade API.
 *
 * Rejects any response that looks like PoE 1 (e.g. contains "Ruthless" or "Covens").
 * Keeps technical diagnostics in `diagnosticDetail` for console logging while exposing a clean
 * short user-facing `warning`. Never throws.
 */
export async function fetchActivePoe2Leagues(options?: {
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  cacheBust?: number;
}): Promise<LeagueFetchResult> {
  const fetchFn = options?.fetchFn ?? fetch;
  const timeoutMs = options?.timeoutMs ?? 15000;
  const url =
    options?.cacheBust && Number.isFinite(options.cacheBust)
      ? `${VERCEL_LEAGUES_PROXY_URL}?t=${Math.floor(options.cacheBust)}`
      : VERCEL_LEAGUES_PROXY_URL;
  try {
    const res = await fetchResponseWithTimeout(url, timeoutMs, fetchFn);
    const contentType = res.headers?.get?.('content-type') ?? '';
    const isNonJson = Boolean(contentType && !/json/i.test(contentType));

    if (res.status === 404 || isNonJson) {
      return {
        leagues: null,
        sourceLabel: null,
        warning: LEAGUE_REFRESH_UNAVAILABLE_MESSAGE,
        diagnosticDetail: `/api/leagues unavailable in preview (HTTP ${res.status}, ${contentType ? contentType.split(';')[0].trim() : '404'})`,
        proxyUnavailable: true,
        proxyServerError: null,
      };
    }

    if (res.ok) {
      const json = await res.json();
      if (containsPoe1Poison(json)) {
        const detail = 'League proxy returned a non-PoE 2 league payload.';
        return {
          leagues: null,
          sourceLabel: null,
          warning: LEAGUE_REFRESH_UNAVAILABLE_MESSAGE,
          diagnosticDetail: detail,
          proxyUnavailable: false,
          proxyServerError: detail,
        };
      }
      const leagues = parseLeaguesPayload(json);
      if (leagues.length > 0) {
        return {
          leagues,
          sourceLabel: resolveProxySourceLabel(json),
          warning: null,
          diagnosticDetail: null,
          proxyUnavailable: false,
          proxyServerError: null,
        };
      }
      const emptyDetail = 'League proxy returned 0 PoE 2 trade leagues.';
      return {
        leagues: null,
        sourceLabel: null,
        warning: LEAGUE_REFRESH_UNAVAILABLE_MESSAGE,
        diagnosticDetail: emptyDetail,
        proxyUnavailable: false,
        proxyServerError: emptyDetail,
      };
    }

    let parsedErrorJson: unknown = null;
    try {
      parsedErrorJson = await res.json();
    } catch {
      // Non-JSON error body
    }
    const serverError = formatProxyErrorDetail(res.status, parsedErrorJson);
    return {
      leagues: null,
      sourceLabel: null,
      warning: LEAGUE_REFRESH_UNAVAILABLE_MESSAGE,
      diagnosticDetail: serverError,
      proxyUnavailable: false,
      proxyServerError: serverError,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'network error';
    return {
      leagues: null,
      sourceLabel: null,
      warning: LEAGUE_REFRESH_UNAVAILABLE_MESSAGE,
      diagnosticDetail: `/api/leagues: ${reason}`,
      proxyUnavailable: true,
      proxyServerError: null,
    };
  }
}

function listHasPoisonedPoe1League(items: readonly string[]): boolean {
  return items.some((name) => isPoisonedPoe1LeagueName(name));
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

    const rawFetched = Array.isArray(parsed.fetchedLeagues)
      ? parsed.fetchedLeagues.filter(
          (x): x is string => typeof x === 'string' && x.trim().length > 0
        )
      : [];
    const rawCustom = Array.isArray(parsed.customLeagues)
      ? parsed.customLeagues.filter(
          (x): x is string => typeof x === 'string' && x.trim().length > 0
        )
      : [];
    const rawLastDetected =
      typeof parsed.lastDetectedChallenge === 'string'
        ? parsed.lastDetectedChallenge.trim()
        : null;

    // One-time cache migration / auto-purge if previous cache was poisoned by PoE 1 leagues
    const isCachePoisoned =
      listHasPoisonedPoe1League(rawFetched) ||
      (rawLastDetected ? isPoisonedPoe1LeagueName(rawLastDetected) : false);

    if (isCachePoisoned) {
      const cleanCustom = rawCustom.filter(
        (name) => !isPoisonedPoe1LeagueName(name) && !isExcludedLeague(name)
      );
      const purgedState: StoredLeagueState = {
        fetchedLeagues: [...DEFAULT_FALLBACK_LEAGUES],
        customLeagues: cleanCustom,
        lastDetectedChallenge: pickNewestChallengeLeague(DEFAULT_FALLBACK_LEAGUES),
        updatedAt: null,
      };
      saveLeagueState(purgedState);
      const savedActive = localStorage.getItem(LEGACY_LEAGUE_KEY);
      if (savedActive && (isPoisonedPoe1LeagueName(savedActive) || isExcludedLeague(savedActive))) {
        localStorage.setItem(LEGACY_LEAGUE_KEY, pickDefaultLeague(DEFAULT_FALLBACK_LEAGUES));
      }
      return purgedState;
    }

    const cleanedFetched = sortTradeLeagues(rawFetched.map((name) => ({ name })));
    const fetched =
      cleanedFetched.length > 0 ? cleanedFetched : [...DEFAULT_FALLBACK_LEAGUES];
    const cleanedCustom = rawCustom.filter(
      (name) => !isPoisonedPoe1LeagueName(name) && !isExcludedLeague(name)
    );

    return {
      fetchedLeagues: fetched,
      customLeagues: cleanedCustom,
      lastDetectedChallenge:
        rawLastDetected && !isExcludedLeague(rawLastDetected)
          ? stripPoe2DisplayPrefix(rawLastDetected)
          : pickNewestChallengeLeague(fetched),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch {
    return fallback;
  }
}

export function saveLeagueState(state: StoredLeagueState): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(LEAGUES_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or SecurityError issues cleanly
  }
}

export function loadInitialSelectedLeague(state: StoredLeagueState): string {
  const baseLeagues =
    state.fetchedLeagues.length > 0 ? state.fetchedLeagues : DEFAULT_FALLBACK_LEAGUES;
  const fallbackLeague = pickDefaultLeague(baseLeagues);

  try {
    const saved = localStorage.getItem(LEGACY_LEAGUE_KEY);
    if (saved && saved.trim()) {
      const trimmed = stripPoe2DisplayPrefix(saved);
      if (isPoisonedPoe1LeagueName(trimmed) || isExcludedLeague(trimmed)) {
        // Purge poisoned PoE 1 league selection immediately
        localStorage.setItem(LEGACY_LEAGUE_KEY, fallbackLeague);
        return fallbackLeague;
      }
      return trimmed;
    }
  } catch {
    // Ignore
  }
  return fallbackLeague;
}
