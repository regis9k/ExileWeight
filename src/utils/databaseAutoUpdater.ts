import { resolveTradeCategorySlug } from '../data/categories';
import {
  DatabaseSourceTimestamps,
  DatabaseUpdateDiff,
  ManualStatMappings,
  ModDatabase,
} from '../types/poe2';
import { saveDatabaseToIndexedDB } from './indexedDb';
import { LeagueFetchResult, fetchActivePoe2Leagues } from './leagues';
import {
  DEFAULT_POB2_ESSENCE_URL,
  DEFAULT_REPOE_URL,
  DEFAULT_TRADE_STATS_MIRROR_URL,
} from './presetsStorage';
import {
  DEFAULT_FETCH_TIMEOUT_MS,
  FetchSourceOptions,
  fetchPob2EssenceLua,
  fetchPob2Uniques,
  fetchPoe2TradeCategoryFilters,
  fetchRepoeEssences,
  fetchRepoeSkillDisplayNames,
  fetchRepoeStatTranslations,
  fetchTradeStatsMirror,
  fetchWithTimeout,
  withCacheBust,
} from './repoeFetcher';
import { CURRENT_REPOE_SCHEMA_VERSION, parseRepoeToDatabase } from './repoeParser';
import {
  buildStatLookupIndex,
  matchModToTradeStat,
  mergeTradeStatAnnotations,
} from './statMatcher';
import {
  countCorruptedUniqueBaseTypes,
  hasCorruptedUniqueBaseTypes,
  parseAllPob2UniquesFiles,
} from './uniqueParser';

export const STALE_DATABASE_DAYS = 7;

export const MIN_REPOE_MODS_SANITY = 100;
export const MIN_REPOE_BASES_SANITY = 50;
export const MIN_TRADE_STATS_SANITY = 500;

export interface AutoFetchStepEvent {
  index: number;
  state: 'idle' | 'loading' | 'done' | 'warning' | 'error';
  detail?: string;
}

export const AUTO_FETCH_STEP_LABELS = [
  'Fetch base_items.min.json (RePoE)',
  'Fetch mods.min.json (RePoE)',
  'Auto-detect & fetch stat translations (RePoE)',
  'Fetch Essence mappings (PoB2 Essence.lua)',
  'Fetch PoE 2 Uniques (PoB2 Uniques/*.lua)',
  'Fetch PoE 2 Trade Stats & Category Filters',
  'Fetch active PoE 2 Trade leagues',
  'Validate & commit database to IndexedDB',
] as const;

/**
 * Returns true if the stored RePoE database timestamp is older than `maxAgeDays` (default: 7 days).
 */
export function isDatabaseStale(
  updatedAt: string | null | undefined,
  nowMs: number = Date.now(),
  maxAgeDays: number = STALE_DATABASE_DAYS
): boolean {
  if (!updatedAt) return false;
  const parsedMs = Date.parse(updatedAt);
  if (!Number.isFinite(parsedMs)) return false;
  const ageMs = nowMs - parsedMs;
  return ageMs > maxAgeDays * 24 * 60 * 60 * 1000;
}

/**
 * Returns true when an IndexedDB-cached RePoE database is missing `basesByCategory` or
 * uses an older schema version (`< CURRENT_REPOE_SCHEMA_VERSION`), so the app can quietly
 * trigger a background RePoE refresh without blocking the UI or touching user presets/folders.
 */
export function databaseNeedsBaseTypesMigration(db: ModDatabase | null | undefined): boolean {
  if (!db || db.source !== 'repoe') return false;
  if ((db.version ?? 1) < CURRENT_REPOE_SCHEMA_VERSION) return true;
  if (!db.basesByCategory || typeof db.basesByCategory !== 'object') return true;
  if (Object.keys(db.basesByCategory).length === 0) return true;
  if (!Array.isArray(db.uniques)) return true;
  if (hasCorruptedUniqueBaseTypes(db.uniques)) return true;
  return false;
}

export interface FullAutoFetchOptions {
  repoeUrl?: string;
  tradeStatsUrl?: string;
  pob2EssenceUrl?: string;
  existingDb: ModDatabase;
  manualMappings: ManualStatMappings;
  onStep?: (event: AutoFetchStepEvent) => void;
  /** When true, appends CORS-safe `?t=<timestamp>` cache-busters to external URLs and `cache: 'no-store'` on `/api/*`. */
  forceRefresh?: boolean;
  /** Custom fetch implementation (primarily for deterministic unit tests). */
  fetchFn?: typeof fetch;
  /** Per-request timeout in ms (defaults to 20,000ms). */
  timeoutMs?: number;
  /** Skip IndexedDB write (primarily for Node unit tests without IndexedDB). */
  skipIndexedDbSave?: boolean;
}

export interface FullAutoFetchResult {
  database: ModDatabase;
  leaguesResult: LeagueFetchResult;
  warnings: string[];
  totalMods: number;
  matchedMods: number;
  diff: DatabaseUpdateDiff;
}

function countDbMods(db: ModDatabase): number {
  return Object.values(db.modsByCategory ?? {}).reduce((acc, arr) => acc + arr.length, 0);
}

function countDbBases(db: ModDatabase): number {
  return Object.values(db.basesByCategory ?? {}).reduce((acc, arr) => acc + arr.length, 0);
}

function hasUsableCachedRepoeDb(db: ModDatabase | null | undefined): boolean {
  if (!db || db.source !== 'repoe') return false;
  return countDbMods(db) > 0 && countDbBases(db) > 0 && (db.categories?.length ?? 0) > 0;
}

/**
 * Computes a concise launch-day diff between the previous database and the newly committed database.
 */
export function computeDatabaseUpdateDiff(
  prevDb: ModDatabase,
  nextDb: ModDatabase,
  sources: DatabaseUpdateDiff['sources'],
  leaguesRefreshed: boolean
): DatabaseUpdateDiff {
  const prevMods = countDbMods(prevDb);
  const nextMods = countDbMods(nextDb);
  const prevBases = countDbBases(prevDb);
  const nextBases = countDbBases(nextDb);
  const prevTradeStats = prevDb.tradeStats?.length ?? 0;
  const nextTradeStats = nextDb.tradeStats?.length ?? 0;
  const prevUniques = prevDb.uniques?.length ?? 0;
  const nextUniques = nextDb.uniques?.length ?? 0;

  const prevCatIds = new Set((prevDb.categories ?? []).map((c) => c.id));
  const newCategories = (nextDb.categories ?? [])
    .filter((c) => !prevCatIds.has(c.id))
    .map((c) => c.label);

  return {
    totalMods: nextMods,
    modsDelta: nextMods - prevMods,
    totalBases: nextBases,
    basesDelta: nextBases - prevBases,
    newCategories,
    totalTradeStats: nextTradeStats,
    tradeStatsDelta: nextTradeStats - prevTradeStats,
    tradeCategoriesCount: nextDb.tradeCategories?.length ?? 0,
    totalUniques: nextUniques,
    uniquesDelta: nextUniques - prevUniques,
    leaguesRefreshed,
    sources,
  };
}

/**
 * Bulletproof 1-click full fetch orchestration across 4 independent upstream sources:
 * 1. RePoE (`base_items.min.json`, `mods.min.json`, stat translations, essences, skills)
 * 2. PoE 2 Trade Stats mirror (`stats.ndjson`) & Live Trade Category Filters (`/api/trade-filters`)
 * 3. Active PoE 2 Trade Leagues (`/api/leagues`)
 * 4. PoB2 Uniques (`src/Data/Uniques/*.lua`)
 *
 * Atomic & resilient:
 * - Uses per-request timeouts (`AbortController`, default 20s) and CORS-safe `?t=` cache-busting.
 * - Never wipes IndexedDB before fetching, parsing, and passing sanity checks.
 * - If any single upstream fails or returns corrupt/truncated data, preserves the previously
 *   cached valid data for that source while still committing every source that succeeded.
 */
export async function runFullDatabaseAutoFetch(
  options: FullAutoFetchOptions
): Promise<FullAutoFetchResult> {
  const {
    repoeUrl = DEFAULT_REPOE_URL,
    tradeStatsUrl = DEFAULT_TRADE_STATS_MIRROR_URL,
    pob2EssenceUrl = DEFAULT_POB2_ESSENCE_URL,
    existingDb,
    manualMappings,
    onStep,
    forceRefresh = true,
    fetchFn = fetch,
    timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
    skipIndexedDbSave = false,
  } = options;

  const normalizedBase = repoeUrl.trim().replace(/\/+$/, '') + '/';
  const bustToken = forceRefresh ? Date.now() : undefined;
  const fetchOpts: FetchSourceOptions = { cacheBust: bustToken, timeoutMs };
  const warnings: string[] = [];
  const nowIso = new Date().toISOString();
  const prevTimestamps: DatabaseSourceTimestamps = {
    ...(existingDb.sourceTimestamps ?? {}),
  };
  const nextTimestamps: DatabaseSourceTimestamps = { ...prevTimestamps };
  const canPreserveExistingRepoe = hasUsableCachedRepoeDb(existingDb);

  const sources: DatabaseUpdateDiff['sources'] = {
    repoe: { status: 'cached' },
    tradeStats: { status: 'cached' },
    tradeFilters: { status: 'cached' },
    leagues: { status: 'cached' },
    pob2Uniques: { status: 'cached' },
  };

  // =========================================================================
  // Source 1: RePoE (base_items + mods + translations + essences + skills)
  // =========================================================================
  let baseItems: Record<string, unknown> | null = null;
  let mods: Record<string, unknown> | null = null;
  let repoeFailureReason: string | null = null;

  onStep?.({ index: 0, state: 'loading' });
  try {
    const baseItemsRes = await fetchWithTimeout(
      withCacheBust(`${normalizedBase}base_items.min.json`, bustToken),
      undefined,
      timeoutMs,
      fetchFn
    );
    if (!baseItemsRes.ok) {
      throw new Error(`HTTP ${baseItemsRes.status}`);
    }
    const parsedBases = await baseItemsRes.json();
    const baseCount =
      parsedBases && typeof parsedBases === 'object' && !Array.isArray(parsedBases)
        ? Object.keys(parsedBases).length
        : 0;
    if (baseCount <= MIN_REPOE_BASES_SANITY) {
      throw new Error(
        `Sanity check failed (expected > ${MIN_REPOE_BASES_SANITY} base items, got ${baseCount})`
      );
    }
    baseItems = parsedBases as Record<string, unknown>;
    onStep?.({
      index: 0,
      state: 'done',
      detail: `${baseCount.toLocaleString()} items`,
    });
  } catch (err) {
    repoeFailureReason = `RePoE base_items.min.json failed (${err instanceof Error ? err.message : 'network error'})`;
    onStep?.({
      index: 0,
      state: canPreserveExistingRepoe ? 'warning' : 'error',
      detail: canPreserveExistingRepoe ? 'Kept cached RePoE bases' : repoeFailureReason,
    });
  }

  onStep?.({ index: 1, state: 'loading' });
  if (!repoeFailureReason) {
    try {
      const modsRes = await fetchWithTimeout(
        withCacheBust(`${normalizedBase}mods.min.json`, bustToken),
        undefined,
        timeoutMs,
        fetchFn
      );
      if (!modsRes.ok) {
        throw new Error(`HTTP ${modsRes.status}`);
      }
      const parsedMods = await modsRes.json();
      const modCount =
        parsedMods && typeof parsedMods === 'object' && !Array.isArray(parsedMods)
          ? Object.keys(parsedMods).length
          : 0;
      if (modCount <= MIN_REPOE_MODS_SANITY) {
        throw new Error(
          `Sanity check failed (expected > ${MIN_REPOE_MODS_SANITY} mods, got ${modCount})`
        );
      }
      mods = parsedMods as Record<string, unknown>;
      onStep?.({
        index: 1,
        state: 'done',
        detail: `${modCount.toLocaleString()} mods`,
      });
    } catch (err) {
      repoeFailureReason = `RePoE mods.min.json failed (${err instanceof Error ? err.message : 'network error'})`;
      onStep?.({
        index: 1,
        state: canPreserveExistingRepoe ? 'warning' : 'error',
        detail: canPreserveExistingRepoe ? 'Kept cached RePoE mods' : repoeFailureReason,
      });
    }
  } else {
    onStep?.({
      index: 1,
      state: canPreserveExistingRepoe ? 'warning' : 'error',
      detail: canPreserveExistingRepoe ? 'Skipped — kept cached RePoE' : 'Skipped',
    });
  }

  const repoeSucceeded = Boolean(baseItems && mods && !repoeFailureReason);
  if (!repoeSucceeded && !canPreserveExistingRepoe) {
    throw new Error(
      `${repoeFailureReason ?? 'RePoE download failed'}. Verify the RePoE Base URL or check your network connection.`
    );
  }

  let transResult = {
    translations: [] as Awaited<ReturnType<typeof fetchRepoeStatTranslations>>['translations'],
    sourceLabel: null as string | null,
    warning: null as string | null,
  };
  let pob2Result: Awaited<ReturnType<typeof fetchPob2EssenceLua>> | null = null;
  let repoeEssencesResult: Awaited<ReturnType<typeof fetchRepoeEssences>> | null = null;
  let skillDisplayNames: Record<string, string> = {};

  if (repoeSucceeded) {
    sources.repoe = { status: 'updated' };
    nextTimestamps.repoe = nowIso;

    // Step 3: Self-healing stat translations
    onStep?.({ index: 2, state: 'loading' });
    transResult = await fetchRepoeStatTranslations(normalizedBase, fetchFn, fetchOpts);
    if (transResult.translations.length > 0) {
      onStep?.({
        index: 2,
        state: 'done',
        detail: `${transResult.translations.length.toLocaleString()} templates (${transResult.sourceLabel})`,
      });
    } else {
      onStep?.({
        index: 2,
        state: 'done',
        detail: 'Recovered from mods.min.json text',
      });
    }

    // Step 4: PoB2 Essence.lua + RePoE diagnostics + skill display names
    onStep?.({ index: 3, state: 'loading' });
    [pob2Result, repoeEssencesResult, skillDisplayNames] = await Promise.all([
      fetchPob2EssenceLua(pob2EssenceUrl, fetchFn, fetchOpts),
      fetchRepoeEssences(normalizedBase, fetchFn, fetchOpts),
      fetchRepoeSkillDisplayNames(normalizedBase, fetchFn, fetchOpts),
    ]);

    if (pob2Result.essences) {
      onStep?.({
        index: 3,
        state: 'done',
        detail: `${pob2Result.totalEssencesParsed.toLocaleString()} essences (${pob2Result.branchUsed ?? 'PoB2'})`,
      });
    } else if (repoeEssencesResult.essences) {
      onStep?.({
        index: 3,
        state: 'done',
        detail: `${Object.keys(repoeEssencesResult.essences).length.toLocaleString()} essences (RePoE fallback)`,
      });
      if (pob2Result.warning) warnings.push(pob2Result.warning);
    } else {
      onStep?.({ index: 3, state: 'warning', detail: 'Unavailable — use Custom/Paste' });
      if (pob2Result.warning) warnings.push(pob2Result.warning);
    }
  } else {
    sources.repoe = { status: 'cached', reason: repoeFailureReason ?? 'RePoE unavailable' };
    warnings.push(`${repoeFailureReason} — preserved existing cached RePoE mods & bases.`);
    onStep?.({ index: 2, state: 'warning', detail: 'Kept cached translations' });
    onStep?.({ index: 3, state: 'warning', detail: 'Kept cached essences' });
  }

  // =========================================================================
  // Sources 2, 3, 4: Fetch PoB2 Uniques, Trade Stats + Trade Filters, Leagues
  // independently so any single upstream failure never blocks the others
  // =========================================================================
  onStep?.({ index: 4, state: 'loading' });
  onStep?.({ index: 5, state: 'loading' });
  onStep?.({ index: 6, state: 'loading' });

  const [pob2UniquesResult, mirrorResult, tradeFiltersResult, leaguesResult] = await Promise.all([
    fetchPob2Uniques(fetchFn, fetchOpts),
    fetchTradeStatsMirror(tradeStatsUrl, fetchFn, fetchOpts),
    fetchPoe2TradeCategoryFilters(fetchFn, fetchOpts),
    fetchActivePoe2Leagues({ fetchFn, timeoutMs, cacheBust: bustToken }),
  ]);

  // Step 5 (PoB2 Uniques)
  let uniquesUpdated = false;
  if (pob2UniquesResult.files.length > 0) {
    uniquesUpdated = true;
    sources.pob2Uniques = { status: 'updated' };
    nextTimestamps.pob2Uniques = nowIso;
    onStep?.({
      index: 4,
      state: 'done',
      detail: `${pob2UniquesResult.filesFetched} Lua files (${pob2UniquesResult.branchUsed ?? 'dev'})`,
    });
  } else {
    sources.pob2Uniques = {
      status: 'cached',
      reason: pob2UniquesResult.warning ?? 'PoB2 Uniques unavailable',
    };
    onStep?.({ index: 4, state: 'warning', detail: 'Kept cached uniques' });
    if (pob2UniquesResult.warning) warnings.push(pob2UniquesResult.warning);
  }

  // Step 6 (Trade Stats & Live Trade Category Filters)
  let tradeStats = existingDb.tradeStats;
  let emptyPrefixStatId = existingDb.emptyPrefixStatId;
  let emptySuffixStatId = existingDb.emptySuffixStatId;
  let tradeSourceLabel = existingDb.tradeStatsSource ?? 'Existing cached Trade stats';
  let tradeStatsUpdated = false;

  const hasManualOfficialTradeStats = Boolean(
    existingDb.tradeStatsSource &&
      /manual official|official poe 2 trade stats/i.test(existingDb.tradeStatsSource) &&
      existingDb.tradeStats.length > MIN_TRADE_STATS_SANITY
  );

  if (mirrorResult.parsed && mirrorResult.parsed.entries.length > MIN_TRADE_STATS_SANITY) {
    if (
      hasManualOfficialTradeStats &&
      existingDb.tradeStats.length > mirrorResult.parsed.entries.length
    ) {
      // Preserve higher-coverage official Plan B Trade stats while enriching them with EE2 `repoeStatId` & `(Local)` metadata
      tradeStats = mergeTradeStatAnnotations(existingDb.tradeStats, mirrorResult.parsed.entries);
      emptyPrefixStatId = emptyPrefixStatId ?? mirrorResult.parsed.emptyPrefixStatId;
      emptySuffixStatId = emptySuffixStatId ?? mirrorResult.parsed.emptySuffixStatId;
      tradeSourceLabel = 'Official PoE 2 Trade Stats (Plan B + EE2 IDs)';
      tradeStatsUpdated = true;
      sources.tradeStats = {
        status: 'updated',
        detail: `Preserved ${tradeStats.length.toLocaleString()} official Plan B stats (enriched with EE2 IDs)`,
      };
    } else {
      tradeStats = mirrorResult.parsed.entries;
      emptyPrefixStatId = mirrorResult.parsed.emptyPrefixStatId ?? emptyPrefixStatId;
      emptySuffixStatId = mirrorResult.parsed.emptySuffixStatId ?? emptySuffixStatId;
      tradeSourceLabel = mirrorResult.sourceLabel ?? tradeStatsUrl.trim();
      tradeStatsUpdated = true;
      sources.tradeStats = { status: 'updated' };
      nextTimestamps.tradeStats = nowIso;
    }
  } else {
    const reason = mirrorResult.parsed
      ? `Sanity check failed (expected > ${MIN_TRADE_STATS_SANITY} trade stats, got ${mirrorResult.parsed.entries.length})`
      : mirrorResult.warning ?? 'Trade stats mirror unavailable';
    sources.tradeStats = { status: 'cached', reason };
    warnings.push(
      mirrorResult.parsed
        ? `Trade stats mirror returned truncated data (${mirrorResult.parsed.entries.length} stats) — preserved existing cached Trade stats.`
        : mirrorResult.warning ?? 'Trade stats mirror unavailable — preserved existing cached Trade stats.'
    );
  }

  let tradeCategories = existingDb.tradeCategories ?? [];
  let tradeFiltersUpdated = false;
  if (tradeFiltersResult.categories && tradeFiltersResult.categories.length > 0) {
    tradeCategories = tradeFiltersResult.categories;
    tradeFiltersUpdated = true;
    sources.tradeFilters = { status: 'updated' };
    nextTimestamps.tradeFilters = nowIso;
  } else {
    sources.tradeFilters = {
      status: 'cached',
      reason: tradeFiltersResult.warning ?? 'Trade filters unavailable',
    };
  }

  if (tradeStatsUpdated) {
    onStep?.({
      index: 5,
      state: 'done',
      detail: `${tradeStats.length.toLocaleString()} stats${tradeCategories.length > 0 ? ` · ${tradeCategories.length} slugs` : ''}`,
    });
  } else {
    onStep?.({
      index: 5,
      state: 'warning',
      detail: `Kept cached stats${tradeCategories.length > 0 ? ` · ${tradeCategories.length} slugs` : ''}`,
    });
  }

  // Step 7 (Active Leagues)
  const leaguesRefreshed = Boolean(leaguesResult.leagues && leaguesResult.leagues.length > 0);
  if (leaguesRefreshed && leaguesResult.leagues) {
    sources.leagues = { status: 'updated' };
    nextTimestamps.leagues = nowIso;
    onStep?.({
      index: 6,
      state: 'done',
      detail: `${leaguesResult.leagues.length} leagues (${leaguesResult.leagues[0]})`,
    });
  } else {
    sources.leagues = {
      status: 'cached',
      reason: leaguesResult.warning ?? 'League proxy unavailable',
    };
    onStep?.({ index: 6, state: 'warning', detail: 'Kept cached leagues' });
    if (leaguesResult.warning) warnings.push(leaguesResult.warning);
  }

  // =========================================================================
  // Step 8: Parse / Merge, Sanity-Check & Atomically Commit to IndexedDB
  // =========================================================================
  onStep?.({ index: 7, state: 'loading' });

  let newDb: ModDatabase;

  if (repoeSucceeded && baseItems && mods) {
    newDb = parseRepoeToDatabase({
      baseItems: baseItems as Parameters<typeof parseRepoeToDatabase>[0]['baseItems'],
      mods: mods as Parameters<typeof parseRepoeToDatabase>[0]['mods'],
      statTranslations: transResult.translations,
      essences: repoeEssencesResult?.essences ?? null,
      pob2Essences: pob2Result?.essences ?? null,
      pob2EssenceMeta: pob2Result
        ? {
            sourceUrl: pob2Result.sourceUrl,
            branchUsed: pob2Result.branchUsed,
            totalEssencesParsed: pob2Result.totalEssencesParsed,
            totalModMappings: pob2Result.totalModMappings,
            warning: pob2Result.warning,
          }
        : null,
      pob2UniquesFiles: pob2UniquesResult.files,
      pob2ModVeiledLuaText: pob2UniquesResult.modVeiledLuaText,
      pob2UniquesMeta: {
        sourceLabel: pob2UniquesResult.sourceLabel,
        branchUsed: pob2UniquesResult.branchUsed,
        filesFetched: pob2UniquesResult.filesFetched,
        filesFailed: pob2UniquesResult.filesFailed,
        warning: pob2UniquesResult.warning,
      },
      existingUniques: existingDb.uniques,
      repoeDiagnostics: repoeEssencesResult?.diagnostics ?? undefined,
      skillDisplayNames,
      tradeStats,
      tradeCategories,
      manualMappings,
      emptyPrefixStatId,
      emptySuffixStatId,
      repoeBaseUrl: normalizedBase,
      tradeStatsSource: tradeSourceLabel,
      sourceTimestamps: nextTimestamps,
    });

    // Final post-parse sanity check: never overwrite a valid cached DB with an empty parse
    const parsedModTotal = countDbMods(newDb);
    const parsedBaseTotal = countDbBases(newDb);
    if ((parsedModTotal === 0 || parsedBaseTotal === 0) && canPreserveExistingRepoe) {
      sources.repoe = {
        status: 'cached',
        reason: `Parsed 0 mods/bases from RePoE — kept previous cache`,
      };
      nextTimestamps.repoe = prevTimestamps.repoe;
      warnings.push('Parsed RePoE output was empty — preserved existing cached RePoE data.');
      newDb = mergeNonRepoeUpdatesOntoExistingDb({
        existingDb,
        tradeStats,
        tradeStatsUpdated,
        tradeCategories,
        tradeFiltersUpdated,
        emptyPrefixStatId,
        emptySuffixStatId,
        tradeSourceLabel,
        manualMappings,
        pob2UniquesResult,
        uniquesUpdated,
        sourceTimestamps: nextTimestamps,
        nowIso,
      });
    }
  } else {
    newDb = mergeNonRepoeUpdatesOntoExistingDb({
      existingDb,
      tradeStats,
      tradeStatsUpdated,
      tradeCategories,
      tradeFiltersUpdated,
      emptyPrefixStatId,
      emptySuffixStatId,
      tradeSourceLabel,
      manualMappings,
      pob2UniquesResult,
      uniquesUpdated,
      sourceTimestamps: nextTimestamps,
      nowIso,
    });
  }

  // If PoB2 Uniques parsed 0 valid items despite fetching files, keep existing cached uniques
  if (uniquesUpdated && (newDb.uniques?.length ?? 0) === 0 && (existingDb.uniques?.length ?? 0) > 0) {
    newDb = {
      ...newDb,
      uniques: existingDb.uniques,
      sourceTimestamps: {
        ...(newDb.sourceTimestamps ?? {}),
        pob2Uniques: prevTimestamps.pob2Uniques,
      },
    };
    sources.pob2Uniques = {
      status: 'cached',
      reason: 'Parsed 0 uniques from fetched Lua files — kept cached uniques',
    };
    warnings.push('PoB2 Uniques parsed 0 items — preserved existing cached uniques.');
  }

  const pob2Diag = newDb.repoeDiagnostics?.pob2Essence;
  if (repoeSucceeded && pob2Result?.essences && pob2Diag) {
    onStep?.({
      index: 3,
      state: 'done',
      detail: `${pob2Diag.totalEssencesParsed.toLocaleString()} essences · ${pob2Diag.resolvedModCount.toLocaleString()} resolved`,
    });
  }

  const uniquesCount = newDb.uniques?.length ?? 0;
  if (sources.pob2Uniques.status === 'updated') {
    onStep?.({
      index: 4,
      state: 'done',
      detail: `${uniquesCount.toLocaleString()} uniques (${pob2UniquesResult.filesFetched} files)`,
    });
  }

  // Atomic commit to IndexedDB only after all parsing & sanity checks have succeeded
  if (!skipIndexedDbSave) {
    await saveDatabaseToIndexedDB(newDb);
  }

  const totalMods = countDbMods(newDb);
  const matchedMods = Object.values(newDb.modsByCategory).reduce(
    (acc, arr) => acc + arr.filter((m) => Boolean(m.tradeStatId)).length,
    0
  );
  const diff = computeDatabaseUpdateDiff(existingDb, newDb, sources, leaguesRefreshed);

  const anyCachedFallback = Object.values(sources).some((s) => s.status === 'cached');
  onStep?.({
    index: 7,
    state: anyCachedFallback && !repoeSucceeded ? 'warning' : 'done',
    detail: `${totalMods.toLocaleString()} mods · ${uniquesCount.toLocaleString()} uniques`,
  });

  return {
    database: newDb,
    leaguesResult,
    warnings,
    totalMods,
    matchedMods,
    diff,
  };
}

function mergeNonRepoeUpdatesOntoExistingDb(params: {
  existingDb: ModDatabase;
  tradeStats: ModDatabase['tradeStats'];
  tradeStatsUpdated: boolean;
  tradeCategories: NonNullable<ModDatabase['tradeCategories']>;
  tradeFiltersUpdated: boolean;
  emptyPrefixStatId?: string;
  emptySuffixStatId?: string;
  tradeSourceLabel: string;
  manualMappings: ManualStatMappings;
  pob2UniquesResult: Awaited<ReturnType<typeof fetchPob2Uniques>>;
  uniquesUpdated: boolean;
  sourceTimestamps: DatabaseSourceTimestamps;
  nowIso: string;
}): ModDatabase {
  const {
    existingDb,
    tradeStats,
    tradeStatsUpdated,
    tradeCategories,
    tradeFiltersUpdated,
    emptyPrefixStatId,
    emptySuffixStatId,
    tradeSourceLabel,
    manualMappings,
    pob2UniquesResult,
    uniquesUpdated,
    sourceTimestamps,
    nowIso,
  } = params;

  const updatedCategories = tradeFiltersUpdated
    ? existingDb.categories.map((cat) => ({
        ...cat,
        tradeCategorySlug: resolveTradeCategorySlug(cat, tradeCategories),
      }))
    : existingDb.categories;

  let updatedModsByCategory = existingDb.modsByCategory;
  if (tradeStatsUpdated && tradeStats.length > 0) {
    const statIndex = buildStatLookupIndex(tradeStats);
    const remapped: ModDatabase['modsByCategory'] = {};
    for (const [catId, modsList] of Object.entries(existingDb.modsByCategory)) {
      remapped[catId] = modsList.map((mod) => {
        const match = matchModToTradeStat(mod, statIndex, manualMappings);
        return {
          ...mod,
          tradeStatId: match.statId,
          tradeStatText: match.statText,
        };
      });
    }
    updatedModsByCategory = remapped;
  }

  let updatedUniques = existingDb.uniques ?? [];
  let updatedPob2UniquesDiag = existingDb.repoeDiagnostics?.pob2Uniques;
  if (uniquesUpdated && pob2UniquesResult.files.length > 0) {
    const parsedUniques = parseAllPob2UniquesFiles(
      pob2UniquesResult.files,
      existingDb.basesByCategory,
      updatedCategories,
      pob2UniquesResult.modVeiledLuaText
    );
    if (parsedUniques.length > 0) {
      updatedUniques = parsedUniques;
      updatedPob2UniquesDiag = {
        sourceLabel: pob2UniquesResult.sourceLabel,
        branchUsed: pob2UniquesResult.branchUsed,
        filesFetched: pob2UniquesResult.filesFetched,
        filesFailed: pob2UniquesResult.filesFailed,
        totalUniquesParsed: parsedUniques.length,
        corruptedBaseTypesCount: countCorruptedUniqueBaseTypes(parsedUniques),
        warning: pob2UniquesResult.warning,
      };
    }
  }

  const prevDiag = existingDb.repoeDiagnostics;
  const nextDiag = prevDiag
    ? {
        ...prevDiag,
        pob2Uniques: updatedPob2UniquesDiag,
        tradeCategoriesCount: tradeCategories.length,
        tradeCategoriesSource: tradeFiltersUpdated
          ? 'PoE 2 Trade Filters API'
          : prevDiag.tradeCategoriesSource ?? null,
      }
    : undefined;

  return {
    ...existingDb,
    updatedAt: nowIso,
    categories: updatedCategories,
    modsByCategory: updatedModsByCategory,
    tradeStats,
    tradeCategories,
    uniques: updatedUniques,
    emptyPrefixStatId,
    emptySuffixStatId,
    tradeStatsSource: tradeSourceLabel,
    sourceTimestamps,
    repoeDiagnostics: nextDiag,
  };
}
