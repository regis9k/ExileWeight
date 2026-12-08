import { ManualStatMappings, ModDatabase } from '../types/poe2';
import { saveDatabaseToIndexedDB } from './indexedDb';
import { LeagueFetchResult, fetchActivePoe2Leagues } from './leagues';
import {
  DEFAULT_POB2_ESSENCE_URL,
  DEFAULT_REPOE_URL,
  DEFAULT_TRADE_STATS_MIRROR_URL,
} from './presetsStorage';
import {
  fetchPob2EssenceLua,
  fetchPob2Uniques,
  fetchRepoeEssences,
  fetchRepoeSkillDisplayNames,
  fetchRepoeStatTranslations,
  fetchTradeStatsMirror,
} from './repoeFetcher';
import { CURRENT_REPOE_SCHEMA_VERSION, parseRepoeToDatabase } from './repoeParser';
import { hasCorruptedUniqueBaseTypes } from './uniqueParser';

export const STALE_DATABASE_DAYS = 7;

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
  'Fetch PoE 2 Trade Stat IDs (Mirror)',
  'Fetch active PoE 2 Trade leagues',
  'Index equipment & unique pools to IndexedDB',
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
}

export interface FullAutoFetchResult {
  database: ModDatabase;
  leaguesResult: LeagueFetchResult;
  warnings: string[];
  totalMods: number;
  matchedMods: number;
}

/**
 * Shared 1-click full fetch orchestration (RePoE + PoB2 Essence.lua + Trade Mirror + Active Leagues).
 * Used both on first-visit auto-hydration (when IndexedDB is empty) and in UpdateDatabaseModal.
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
  } = options;

  const normalizedBase = repoeUrl.trim().replace(/\/+$/, '') + '/';
  const warnings: string[] = [];

  // 1. base_items.min.json
  onStep?.({ index: 0, state: 'loading' });
  const baseItemsRes = await fetch(`${normalizedBase}base_items.min.json`);
  if (!baseItemsRes.ok) {
    throw new Error(
      `RePoE base_items.min.json returned HTTP ${baseItemsRes.status}. Verify the RePoE Base URL or check your network connection.`
    );
  }
  const baseItems = await baseItemsRes.json();
  onStep?.({
    index: 0,
    state: 'done',
    detail: `${Object.keys(baseItems).length.toLocaleString()} items`,
  });

  // 2. mods.min.json
  onStep?.({ index: 1, state: 'loading' });
  const modsRes = await fetch(`${normalizedBase}mods.min.json`);
  if (!modsRes.ok) {
    throw new Error(
      `RePoE mods.min.json returned HTTP ${modsRes.status}. Verify the RePoE Base URL.`
    );
  }
  const mods = await modsRes.json();
  onStep?.({
    index: 1,
    state: 'done',
    detail: `${Object.keys(mods).length.toLocaleString()} mods`,
  });

  // 3. Self-healing stat translations (never aborts on 404)
  onStep?.({ index: 2, state: 'loading' });
  const transResult = await fetchRepoeStatTranslations(normalizedBase);
  if (transResult.translations.length > 0) {
    onStep?.({
      index: 2,
      state: 'done',
      detail: `${transResult.translations.length.toLocaleString()} templates (${transResult.sourceLabel})`,
    });
  } else {
    onStep?.({ index: 2, state: 'warning', detail: 'Fallback labels used' });
    if (transResult.warning) warnings.push(transResult.warning);
  }

  // 4. Fetch PoB2 Essence.lua (non-fatal), RePoE root diagnostics, and optional skill display names in parallel
  onStep?.({ index: 3, state: 'loading' });
  const [pob2Result, repoeEssencesResult, skillDisplayNames] = await Promise.all([
    fetchPob2EssenceLua(pob2EssenceUrl),
    fetchRepoeEssences(normalizedBase),
    fetchRepoeSkillDisplayNames(normalizedBase),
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

  // 5. Fetch PoE 2 Uniques from PathOfBuilding-PoE2 (non-fatal)
  onStep?.({ index: 4, state: 'loading' });
  const pob2UniquesResult = await fetchPob2Uniques();
  if (pob2UniquesResult.files.length > 0) {
    onStep?.({
      index: 4,
      state: 'done',
      detail: `${pob2UniquesResult.filesFetched} Lua files (${pob2UniquesResult.branchUsed ?? 'dev'})`,
    });
  } else {
    onStep?.({ index: 4, state: 'warning', detail: 'Kept existing uniques' });
    if (pob2UniquesResult.warning) warnings.push(pob2UniquesResult.warning);
  }

  // 6. Auto-discover & fetch Exiled Exchange 2 Trade Stats Mirror
  onStep?.({ index: 5, state: 'loading' });
  let tradeStats = existingDb.tradeStats;
  let emptyPrefixStatId = existingDb.emptyPrefixStatId;
  let emptySuffixStatId = existingDb.emptySuffixStatId;
  let tradeSourceLabel = 'Existing cached Trade stats';

  const mirrorResult = await fetchTradeStatsMirror(tradeStatsUrl);
  if (mirrorResult.parsed) {
    tradeStats = mirrorResult.parsed.entries;
    emptyPrefixStatId = mirrorResult.parsed.emptyPrefixStatId ?? emptyPrefixStatId;
    emptySuffixStatId = mirrorResult.parsed.emptySuffixStatId ?? emptySuffixStatId;
    tradeSourceLabel = mirrorResult.sourceLabel ?? tradeStatsUrl.trim();
    onStep?.({
      index: 5,
      state: 'done',
      detail: `${tradeStats.length.toLocaleString()} stats`,
    });
  } else {
    onStep?.({ index: 5, state: 'warning', detail: 'Skipped — use Plan B' });
    if (mirrorResult.warning) warnings.push(mirrorResult.warning);
  }

  // 7. Auto-fetch active PoE 2 trade leagues (non-fatal if blocked by CORS)
  onStep?.({ index: 6, state: 'loading' });
  const leaguesResult = await fetchActivePoe2Leagues();
  if (leaguesResult.leagues && leaguesResult.leagues.length > 0) {
    onStep?.({
      index: 6,
      state: 'done',
      detail: `${leaguesResult.leagues.length} leagues (${leaguesResult.leagues[0]})`,
    });
  } else {
    onStep?.({ index: 6, state: 'warning', detail: 'Cached list kept (CORS)' });
    if (leaguesResult.warning) warnings.push(leaguesResult.warning);
  }

  // 8. Parse & Save to IndexedDB
  onStep?.({ index: 7, state: 'loading' });
  const newDb = parseRepoeToDatabase({
    baseItems,
    mods,
    statTranslations: transResult.translations,
    essences: repoeEssencesResult.essences,
    pob2Essences: pob2Result.essences,
    pob2EssenceMeta: {
      sourceUrl: pob2Result.sourceUrl,
      branchUsed: pob2Result.branchUsed,
      totalEssencesParsed: pob2Result.totalEssencesParsed,
      totalModMappings: pob2Result.totalModMappings,
      warning: pob2Result.warning,
    },
    pob2UniquesFiles: pob2UniquesResult.files,
    pob2UniquesMeta: {
      sourceLabel: pob2UniquesResult.sourceLabel,
      branchUsed: pob2UniquesResult.branchUsed,
      filesFetched: pob2UniquesResult.filesFetched,
      filesFailed: pob2UniquesResult.filesFailed,
      warning: pob2UniquesResult.warning,
    },
    existingUniques: existingDb.uniques,
    repoeDiagnostics: repoeEssencesResult.diagnostics,
    skillDisplayNames,
    tradeStats,
    manualMappings,
    emptyPrefixStatId,
    emptySuffixStatId,
    repoeBaseUrl: normalizedBase,
    tradeStatsSource: tradeSourceLabel,
  });

  const pob2Diag = newDb.repoeDiagnostics?.pob2Essence;
  if (pob2Result.essences && pob2Diag) {
    onStep?.({
      index: 3,
      state: 'done',
      detail: `${pob2Diag.totalEssencesParsed.toLocaleString()} essences · ${pob2Diag.resolvedModCount.toLocaleString()} resolved`,
    });
  }

  const uniquesCount = newDb.uniques?.length ?? 0;
  if (pob2UniquesResult.files.length > 0) {
    onStep?.({
      index: 4,
      state: 'done',
      detail: `${uniquesCount.toLocaleString()} uniques (${pob2UniquesResult.filesFetched} files)`,
    });
  }

  await saveDatabaseToIndexedDB(newDb);

  const totalMods = Object.values(newDb.modsByCategory).reduce((acc, arr) => acc + arr.length, 0);
  const matchedMods = Object.values(newDb.modsByCategory).reduce(
    (acc, arr) => acc + arr.filter((m) => Boolean(m.tradeStatId)).length,
    0
  );

  onStep?.({
    index: 7,
    state: 'done',
    detail: `${totalMods.toLocaleString()} mods · ${uniquesCount.toLocaleString()} uniques`,
  });

  return {
    database: newDb,
    leaguesResult,
    warnings,
    totalMods,
    matchedMods,
  };
}
