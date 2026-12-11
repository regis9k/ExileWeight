import { TradeCategoryOption } from '../types/poe2';
import { parseLeaguesPayload } from './leagues';
import { parseTradeCategoryFiltersPayload } from './repoeFetcher';
import { parseTradeStatsJson } from './statMatcher';

export const OFFICIAL_TRADE_FILTERS_URL =
  'https://www.pathofexile.com/api/trade2/data/filters';

export type OfficialTradeJsonKind = 'stats' | 'filters' | 'leagues' | 'unknown';

export interface DetectedTradeJson {
  kind: OfficialTradeJsonKind;
  parsed: unknown | null;
}

/**
 * Auto-detects whether a pasted/uploaded official PoE 2 Trade API JSON payload is:
 * - `'filters'` (`/api/trade2/data/filters` or `{ categories: [{ id, text }] }`)
 * - `'stats'`   (`/api/trade2/data/stats` -> `result[].entries[]`)
 * - `'leagues'` (`/api/trade2/data/leagues` -> `result[]` with `{ id, realm, text }`)
 * - `'unknown'` (invalid JSON or unrecognized shape)
 */
export function detectOfficialTradeJsonKind(rawText: string): DetectedTradeJson {
  const trimmed = rawText.trim();
  if (!trimmed) return { kind: 'unknown', parsed: null };

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { kind: 'unknown', parsed: null };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { kind: 'unknown', parsed: null };
  }

  // 1. Trade Filters (`/api/trade2/data/filters` or `{ categories: [...] }`)
  const filterCategories = parseTradeCategoryFiltersPayload(parsed);
  if (filterCategories.length > 0) {
    return { kind: 'filters', parsed };
  }

  // 2. Trade Stats (`/api/trade2/data/stats`)
  try {
    const stats = parseTradeStatsJson(trimmed);
    if (stats.entries.length > 0) {
      return { kind: 'stats', parsed };
    }
  } catch {
    // Not stats JSON — continue checking
  }

  // 3. Trade Leagues (`/api/trade2/data/leagues`)
  const leagues = parseLeaguesPayload(parsed);
  if (leagues.length > 0) {
    return { kind: 'leagues', parsed };
  }

  return { kind: 'unknown', parsed };
}

/**
 * Strictly parses a pasted/uploaded official PoE 2 Trade Filters JSON payload
 * (`https://www.pathofexile.com/api/trade2/data/filters`) and returns extracted
 * `type_filters -> category` options (`{ id, text }`).
 */
export function parseManualTradeFiltersJson(rawText: string): TradeCategoryOption[] {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Please paste JSON or upload a .json file from /api/trade2/data/filters.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error(
      'Invalid JSON syntax. Make sure you copied the entire page from /api/trade2/data/filters.'
    );
  }

  const categories = parseTradeCategoryFiltersPayload(parsed);
  if (categories.length === 0) {
    throw new Error(
      'No Trade item categories found in this JSON. Expected official PoE 2 /api/trade2/data/filters format (result[].id === "type_filters").'
    );
  }

  return categories;
}
