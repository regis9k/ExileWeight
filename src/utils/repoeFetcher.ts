import { RepoeFilesDiagnostics, TradeCategoryOption } from '../types/poe2';
import { parsePob2EssenceLua } from './pob2EssenceParser';
import { ParsedTradeStatsResult, parseTradeStatsJson } from './statMatcher';
import { POB2_UNIQUES_FALLBACK_FILES } from './uniqueParser';

export const DEFAULT_FETCH_TIMEOUT_MS = 20000;
export const VERCEL_TRADE_FILTERS_PROXY_URL = '/api/trade-filters';

export interface FetchSourceOptions {
  cacheBust?: number;
  timeoutMs?: number;
}

/**
 * Appends a CORS-safe `?t=<timestamp>` (or `&t=<timestamp>`) query parameter for
 * cache-busting third-party GitHub/RePoE static files without adding non-CORS-safelisted HTTP headers.
 */
export function withCacheBust(url: string, bustToken?: number): string {
  if (!bustToken || !Number.isFinite(bustToken)) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}t=${Math.floor(bustToken)}`;
}

/**
 * Fetch wrapper with an `AbortController` timeout (default 20s) so slow or hung
 * launch-day upstreams never freeze the Update Database flow.
 */
export async function fetchWithTimeout(
  url: string,
  init?: RequestInit,
  timeoutMs: number = DEFAULT_FETCH_TIMEOUT_MS,
  fetchFn: typeof fetch = fetch
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchFn(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export interface RepoeTranslationEntry {
  ids: string[];
  English?: Array<{
    string: string;
    condition?: Array<{ min?: number; max?: number; negated?: boolean }>;
    format?: string[];
    index_handlers?: Array<string[] | string>;
  }>;
}

export interface StatTranslationsFetchResult {
  translations: RepoeTranslationEntry[];
  sourceLabel: string | null;
  warning: string | null;
}

export interface RepoeEssenceEntry {
  name?: string;
  item_level_restriction?: number | null;
  type?: {
    name?: string;
    tier?: number;
    is_corruption_only?: boolean;
  };
  mods?: Record<string, string | string[]>;
}

export interface EssencesFetchResult {
  essences: Record<string, RepoeEssenceEntry> | null;
  sourceLabel: string | null;
  warning: string | null;
  diagnostics: RepoeFilesDiagnostics;
}

export interface TradeMirrorFetchResult {
  parsed: ParsedTradeStatsResult | null;
  sourceLabel: string | null;
  warning: string | null;
}

export interface Pob2EssenceFetchResult {
  essences: Record<string, RepoeEssenceEntry> | null;
  sourceUrl: string | null;
  branchUsed: string | null;
  totalEssencesParsed: number;
  totalModMappings: number;
  warning: string | null;
}

interface GitHubContentItem {
  name: string;
  path: string;
  type: 'file' | 'dir' | string;
  download_url?: string | null;
}

interface GitHubTreeItem {
  path: string;
  type: string;
}

const SINGLE_BUNDLE_TRANSLATION_CANDIDATES = [
  'stat_translations.min.json',
  'stat_translations.json',
];

const SUBFOLDER_TRANSLATION_GROUPS: string[][] = [
  ['stat_translations/stat_descriptions.min.json', 'stat_translations/stat_descriptions.json'],
  [
    'stat_translations/advanced_mod_stat_descriptions.min.json',
    'stat_translations/advanced_mod_stat_descriptions.json',
  ],
  [
    'stat_translations/map_stat_descriptions.min.json',
    'stat_translations/map_stat_descriptions.json',
  ],
];

const EXCLUDED_SPECIALTY_FILE_RX =
  /(?:^|_)(?:passive|atlas|monster|gem|skill|heist|sanctum|buff|curse|minion|sentinel|expedition|talisman|vendor|quest|graft|endgame|strongbox|chest|shrine|necropolis)/i;

const MATCHING_TRANSLATION_FILE_RX =
  /(?:stat.*description|stat[_-]?translation).*\.json$/i;

const MATCHING_ESSENCE_OR_CRAFTING_FILE_RX = /(?:essence|crafting).*\.json$/i;

const EXILED_EXCHANGE_MIRROR_CANDIDATES = [
  'https://raw.githubusercontent.com/Kvan7/Exiled-Exchange-2/master/renderer/public/data/en/stats.ndjson',
  'https://raw.githubusercontent.com/Kvan7/Exiled-Exchange-2/main/renderer/public/data/en/stats.ndjson',
];

/**
 * Infers GitHub owner/repo/path for the GitHub Contents API from a RePoE base URL.
 * Defaults to repoe-fork/poe2 at path "data" (`https://api.github.com/repos/repoe-fork/poe2/contents/data`).
 */
export function inferGitHubContentsBase(repoeBaseUrl: string): {
  owner: string;
  repo: string;
  path: string;
} {
  try {
    const u = new URL(repoeBaseUrl);
    const trimmedPath = u.pathname.replace(/^\/+|\/+$/g, '');

    if (u.hostname.endsWith('.github.io')) {
      const owner = u.hostname.replace(/\.github\.io$/i, '');
      const segments = trimmedPath ? trimmedPath.split('/') : [];
      if (owner.toLowerCase() === 'repoe-fork') {
        return {
          owner: 'repoe-fork',
          repo: 'poe2',
          path: 'data',
        };
      }
      if (segments.length >= 1) {
        return {
          owner,
          repo: `${owner}.github.io`,
          path: trimmedPath,
        };
      }
    }

    if (u.hostname === 'raw.githubusercontent.com') {
      const segments = trimmedPath.split('/');
      if (segments.length >= 3) {
        return {
          owner: segments[0],
          repo: segments[1],
          path: segments.slice(3).join('/') || 'data',
        };
      }
    }
  } catch {
    // Fall through to default
  }

  return {
    owner: 'repoe-fork',
    repo: 'poe2',
    path: 'data',
  };
}

function normalizeTranslationJson(data: unknown): RepoeTranslationEntry[] {
  if (Array.isArray(data)) {
    return data.filter(
      (item): item is RepoeTranslationEntry =>
        Boolean(item) &&
        typeof item === 'object' &&
        Array.isArray((item as RepoeTranslationEntry).ids) &&
        Array.isArray((item as RepoeTranslationEntry).English) &&
        ((item as RepoeTranslationEntry).English?.length ?? 0) > 0
    );
  }
  return [];
}

/**
 * Deduplicates `.min.json` and `.json` pairs (preferring `.min.json`),
 * filters out specialty skill/passive/monster files, and prioritizes primary item stat description files.
 */
function selectBestGitHubTranslationFiles(files: GitHubContentItem[]): GitHubContentItem[] {
  const candidates = files.filter(
    (f) => f.type === 'file' && MATCHING_TRANSLATION_FILE_RX.test(f.name) && Boolean(f.download_url)
  );
  if (candidates.length === 0) return [];

  const byStem = new Map<string, GitHubContentItem>();
  for (const file of candidates) {
    const stem = file.name.replace(/\.min\.json$/i, '.json').toLowerCase();
    const existing = byStem.get(stem);
    if (
      !existing ||
      (file.name.toLowerCase().endsWith('.min.json') && !existing.name.toLowerCase().endsWith('.min.json'))
    ) {
      byStem.set(stem, file);
    }
  }

  const deduped = Array.from(byStem.values());
  const mainItemFiles = deduped.filter((f) => !EXCLUDED_SPECIALTY_FILE_RX.test(f.name));
  const pool = mainItemFiles.length > 0 ? mainItemFiles : deduped;

  pool.sort((a, b) => {
    const score = (name: string) => {
      const n = name.toLowerCase();
      if (n.startsWith('stat_descriptions')) return 0;
      if (n.startsWith('advanced_mod_stat_descriptions')) return 1;
      if (n.startsWith('stat_translations')) return 2;
      if (n.includes('item')) return 3;
      return 4;
    };
    const diff = score(a.name) - score(b.name);
    return diff !== 0 ? diff : a.name.localeCompare(b.name);
  });

  return pool.slice(0, 12);
}

/**
 * Self-healing stat_translations fetcher:
 * 1. Tries top-level single-bundle files (`stat_translations.min.json`, `stat_translations.json`).
 * 2. Discovers ALL non-skill/non-passive item stat description files in `poe2/` and `poe2/stat_translations/`
 *    via GitHub Contents API (`stat_descriptions.min.json`, `advanced_mod_stat_descriptions.min.json`, etc.)
 *    and merges their translation tables so weapon local stats like `local_physical_damage_+%` are never missed.
 * 3. Falls back to direct subfolder paths (`stat_translations/stat_descriptions.min.json`,
 *    `stat_translations/advanced_mod_stat_descriptions.min.json`) if GitHub API is unavailable.
 * 4. Never throws on missing translations — returns empty list + warning so indexing continues.
 */
export async function fetchRepoeStatTranslations(
  repoeBaseUrl: string,
  fetchFn: typeof fetch = fetch,
  options?: FetchSourceOptions
): Promise<StatTranslationsFetchResult> {
  const normalizedBase = repoeBaseUrl.trim().replace(/\/+$/, '') + '/';
  const timeoutMs = options?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const bust = options?.cacheBust;

  // Pass 1: Single-bundle top-level files
  for (const relPath of SINGLE_BUNDLE_TRANSLATION_CANDIDATES) {
    try {
      const res = await fetchWithTimeout(
        withCacheBust(`${normalizedBase}${relPath}`, bust),
        undefined,
        timeoutMs,
        fetchFn
      );
      if (res.ok) {
        const parsed = normalizeTranslationJson(await res.json());
        if (parsed.length > 0) {
          return {
            translations: parsed,
            sourceLabel: relPath,
            warning: null,
          };
        }
      }
    } catch {
      // Try next candidate
    }
  }

  const merged: RepoeTranslationEntry[] = [];
  const fetchedStems = new Set<string>();
  const fetchedLabels: string[] = [];

  const fileStem = (nameOrPath: string) => {
    const base = nameOrPath.split('/').pop() ?? nameOrPath;
    return base.replace(/\.min\.json$/i, '.json').toLowerCase();
  };

  // Pass 2: Direct subfolder core files (stat_descriptions + advanced_mod_stat_descriptions)
  for (const group of SUBFOLDER_TRANSLATION_GROUPS) {
    for (const relPath of group) {
      const stem = fileStem(relPath);
      if (fetchedStems.has(stem)) break;
      try {
        const res = await fetchWithTimeout(
          withCacheBust(`${normalizedBase}${relPath}`, bust),
          undefined,
          timeoutMs,
          fetchFn
        );
        if (res.ok) {
          const parsed = normalizeTranslationJson(await res.json());
          if (parsed.length > 0) {
            merged.push(...parsed);
            fetchedStems.add(stem);
            fetchedLabels.push(relPath);
            break;
          }
        }
      } catch {
        // Try next variant in group
      }
    }
  }

  // Pass 3: Dynamic discovery via GitHub Contents API to pick up any additional item description files
  try {
    const { owner, repo, path } = inferGitHubContentsBase(normalizedBase);
    const discoveredFiles: GitHubContentItem[] = [];

    const rootApiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
    const rootRes = await fetchWithTimeout(
      rootApiUrl,
      { headers: { Accept: 'application/vnd.github+json' } },
      timeoutMs,
      fetchFn
    );

    if (rootRes.ok) {
      const rootItems = (await rootRes.json()) as GitHubContentItem[];
      if (Array.isArray(rootItems)) {
        discoveredFiles.push(...selectBestGitHubTranslationFiles(rootItems));

        const subDir = rootItems.find(
          (item) => item.type === 'dir' && item.name.toLowerCase() === 'stat_translations'
        );
        if (subDir) {
          try {
            const subApiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${subDir.path}`;
            const subRes = await fetchWithTimeout(
              subApiUrl,
              { headers: { Accept: 'application/vnd.github+json' } },
              timeoutMs,
              fetchFn
            );
            if (subRes.ok) {
              const subItems = (await subRes.json()) as GitHubContentItem[];
              if (Array.isArray(subItems)) {
                discoveredFiles.push(...selectBestGitHubTranslationFiles(subItems));
              }
            }
          } catch {
            // Subfolder probe failed; continue
          }
        }
      }
    }

    const prioritized = selectBestGitHubTranslationFiles(discoveredFiles);
    for (const file of prioritized) {
      if (!file.download_url) continue;
      const stem = fileStem(file.name);
      if (fetchedStems.has(stem)) continue; // Already loaded in Pass 2
      try {
        const fileRes = await fetchWithTimeout(
          withCacheBust(file.download_url, bust),
          undefined,
          timeoutMs,
          fetchFn
        );
        if (fileRes.ok) {
          const entries = normalizeTranslationJson(await fileRes.json());
          if (entries.length > 0) {
            merged.push(...entries);
            fetchedStems.add(stem);
            fetchedLabels.push(file.name);
          }
        }
      } catch {
        // Skip individual failed file
      }
    }
  } catch {
    // GitHub Contents API unavailable or rate-limited — continue with any files already fetched
  }

  if (merged.length > 0) {
    const summaryLabel =
      fetchedLabels.length === 1
        ? fetchedLabels[0]
        : `${fetchedLabels.length} files (${fetchedLabels.map((l) => l.split('/').pop()).join(', ')})`;
    return {
      translations: merged,
      sourceLabel: summaryLabel,
      warning: null,
    };
  }

  return {
    translations: [],
    sourceLabel: null,
    warning:
      'RePoE stat_translations contained 0 English templates — automatically recovered in-game mod text and scaled values from mods.min.json.',
  };
}

const ESSENCE_CANDIDATES = ['essences.min.json', 'essences.json'];

/**
 * Validates and normalizes an essence mapping JSON file into `{ [key]: { name, mods: { ItemClass: modId } } }`.
 * Returns `null` if the file does not contain actual item_class -> mod_id essence mappings
 * (for example, crafting bench option files without essence item-class tables).
 */
export function extractValidEssenceMappings(
  raw: unknown
): Record<string, RepoeEssenceEntry> | null {
  if (!raw || typeof raw !== 'object') return null;

  const valid: Record<string, RepoeEssenceEntry> = {};

  if (Array.isArray(raw)) {
    raw.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const obj = item as Record<string, unknown>;
      const modsObj =
        obj.mods && typeof obj.mods === 'object' && !Array.isArray(obj.mods)
          ? (obj.mods as Record<string, string | string[]>)
          : obj.item_class_mods &&
              typeof obj.item_class_mods === 'object' &&
              !Array.isArray(obj.item_class_mods)
            ? (obj.item_class_mods as Record<string, string | string[]>)
            : null;
      if (!modsObj) return;
      const entries = Object.entries(modsObj).filter(
        ([, v]) => typeof v === 'string' || (Array.isArray(v) && v.some((x) => typeof x === 'string'))
      );
      if (entries.length > 0) {
        const key = typeof obj.id === 'string' ? obj.id : `essence_${idx}`;
        valid[key] = {
          name: typeof obj.name === 'string' ? obj.name : undefined,
          mods: Object.fromEntries(entries),
        };
      }
    });
    return Object.keys(valid).length > 0 ? valid : null;
  }

  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const obj = value as Record<string, unknown>;
    const modsObj =
      obj.mods && typeof obj.mods === 'object' && !Array.isArray(obj.mods)
        ? (obj.mods as Record<string, string | string[]>)
        : obj.item_class_mods &&
            typeof obj.item_class_mods === 'object' &&
            !Array.isArray(obj.item_class_mods)
          ? (obj.item_class_mods as Record<string, string | string[]>)
          : null;
    if (!modsObj) continue;

    const entries = Object.entries(modsObj).filter(
      ([, v]) => typeof v === 'string' || (Array.isArray(v) && v.some((x) => typeof x === 'string'))
    );
    if (entries.length > 0) {
      valid[key] = {
        ...(obj as RepoeEssenceEntry),
        mods: Object.fromEntries(entries),
      };
    }
  }

  return Object.keys(valid).length > 0 ? valid : null;
}

/**
 * Fetches RePoE PoE 2 essence mappings and records root file diagnostics:
 * 1. Queries GitHub Contents API (`contents/poe2`) to inspect all root files and detect ANY
 *    file whose name contains `essence` or `crafting`.
 * 2. Tries direct `essences.min.json` / `essences.json` and any discovered `*essence*` / `*crafting*`
 *    files, validating that the file actually contains `item_class -> mod_id` mappings.
 * 3. Non-fatal if no essence mapping table exists — returns `essences: null` + full diagnostics
 *    so `parseRepoeToDatabase` runs strict heuristic filtering on `mods.min.json` and reports it honestly.
 */
export async function fetchRepoeEssences(
  repoeBaseUrl: string,
  fetchFn: typeof fetch = fetch,
  options?: FetchSourceOptions
): Promise<EssencesFetchResult> {
  const normalizedBase = repoeBaseUrl.trim().replace(/\/+$/, '') + '/';
  const timeoutMs = options?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const bust = options?.cacheBust;

  const diagnostics: RepoeFilesDiagnostics = {
    rootFilesChecked: false,
    totalRootFiles: 0,
    matchedEssenceOrCraftingFiles: [],
    essenceMappingFileUsed: null,
  };

  let discoveredCandidates: GitHubContentItem[] = [];

  // Step 1: Always inspect GitHub Contents API root file list for diagnostics + discovery
  try {
    const { owner, repo, path } = inferGitHubContentsBase(normalizedBase);
    const rootApiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
    const rootRes = await fetchWithTimeout(
      rootApiUrl,
      { headers: { Accept: 'application/vnd.github+json' } },
      timeoutMs,
      fetchFn
    );
    if (rootRes.ok) {
      const items = (await rootRes.json()) as GitHubContentItem[];
      if (Array.isArray(items)) {
        diagnostics.rootFilesChecked = true;
        diagnostics.totalRootFiles = items.filter((i) => i.type === 'file').length;
        discoveredCandidates = items
          .filter(
            (f) =>
              f.type === 'file' &&
              MATCHING_ESSENCE_OR_CRAFTING_FILE_RX.test(f.name) &&
              Boolean(f.download_url)
          )
          .sort((a, b) => {
            const aEss = a.name.toLowerCase().includes('essence') ? 0 : 1;
            const bEss = b.name.toLowerCase().includes('essence') ? 0 : 1;
            if (aEss !== bEss) return aEss - bEss;
            const aMin = a.name.toLowerCase().endsWith('.min.json') ? 0 : 1;
            const bMin = b.name.toLowerCase().endsWith('.min.json') ? 0 : 1;
            return aMin - bMin || a.name.localeCompare(b.name);
          });
        diagnostics.matchedEssenceOrCraftingFiles = discoveredCandidates.map((f) => f.name);
      }
    }
  } catch {
    // GitHub API unavailable or rate-limited — still try direct candidates below
  }

  // Step 2: Try direct essences.min.json / essences.json first
  for (const relPath of ESSENCE_CANDIDATES) {
    try {
      const res = await fetchWithTimeout(
        withCacheBust(`${normalizedBase}${relPath}`, bust),
        undefined,
        timeoutMs,
        fetchFn
      );
      if (res.ok) {
        const extracted = extractValidEssenceMappings(await res.json());
        if (extracted) {
          diagnostics.essenceMappingFileUsed = relPath;
          if (!diagnostics.matchedEssenceOrCraftingFiles.includes(relPath)) {
            diagnostics.matchedEssenceOrCraftingFiles.unshift(relPath);
          }
          return {
            essences: extracted,
            sourceLabel: relPath,
            warning: null,
            diagnostics,
          };
        }
      }
    } catch {
      // Try next candidate
    }
  }

  // Step 3: Try any additional discovered *essence* or *crafting* files from GitHub Contents API
  const triedStems = new Set(ESSENCE_CANDIDATES.map((n) => n.replace(/\.min\.json$/i, '.json').toLowerCase()));
  for (const file of discoveredCandidates) {
    if (!file.download_url) continue;
    const stem = file.name.replace(/\.min\.json$/i, '.json').toLowerCase();
    // If direct essences.min.json failed (e.g. different path), still allow GitHub download_url
    if (triedStems.has(stem) && diagnostics.essenceMappingFileUsed) continue;
    try {
      const fileRes = await fetchWithTimeout(
        withCacheBust(file.download_url, bust),
        undefined,
        timeoutMs,
        fetchFn
      );
      if (fileRes.ok) {
        const extracted = extractValidEssenceMappings(await fileRes.json());
        if (extracted) {
          diagnostics.essenceMappingFileUsed = file.name;
          return {
            essences: extracted,
            sourceLabel: `GitHub auto-detected (${file.name})`,
            warning: null,
            diagnostics,
          };
        }
      }
    } catch {
      // Try next discovered file
    }
  }

  return {
    essences: null,
    sourceLabel: null,
    warning: null,
    diagnostics,
  };
}

/**
 * Auto-discovers and fetches the Exiled Exchange 2 English `stats.ndjson` Trade stat mirror:
 * 1. Tries user-configured URL (when it points to a file, not a directory).
 * 2. Tries `master` and `main` branches of Kvan7/Exiled-Exchange-2 directly.
 * 3. Falls back to the GitHub Trees API (`git/trees/master?recursive=1` / `main`) to locate
 *    the English `stats.ndjson` file dynamically and fetch it via `raw.githubusercontent.com`.
 */
export async function fetchTradeStatsMirror(
  configuredUrl: string,
  fetchFn: typeof fetch = fetch,
  options?: FetchSourceOptions
): Promise<TradeMirrorFetchResult> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const bust = options?.cacheBust;

  const candidates: string[] = [];
  const trimmed = configuredUrl.trim();
  if (trimmed && !trimmed.endsWith('/')) {
    candidates.push(trimmed);
  }
  for (const url of EXILED_EXCHANGE_MIRROR_CANDIDATES) {
    if (!candidates.includes(url)) {
      candidates.push(url);
    }
  }

  let lastReason = 'HTTP 404';

  for (const url of candidates) {
    try {
      const res = await fetchWithTimeout(withCacheBust(url, bust), undefined, timeoutMs, fetchFn);
      if (!res.ok) {
        lastReason = `HTTP ${res.status}`;
        continue;
      }
      const rawText = await res.text();
      const parsed = parseTradeStatsJson(rawText);
      if (parsed.entries.length > 0) {
        return {
          parsed,
          sourceLabel: url,
          warning: null,
        };
      }
    } catch (err) {
      lastReason = err instanceof Error ? err.message : 'Network error';
    }
  }

  // Dynamic fallback via GitHub Trees API on Kvan7/Exiled-Exchange-2
  for (const branch of ['master', 'main']) {
    try {
      const treeUrl = `https://api.github.com/repos/Kvan7/Exiled-Exchange-2/git/trees/${branch}?recursive=1`;
      const treeRes = await fetchWithTimeout(
        treeUrl,
        { headers: { Accept: 'application/vnd.github+json' } },
        timeoutMs,
        fetchFn
      );
      if (!treeRes.ok) {
        lastReason = `HTTP ${treeRes.status}`;
        continue;
      }
      const treeJson = (await treeRes.json()) as { tree?: GitHubTreeItem[] };
      const blobs = Array.isArray(treeJson?.tree) ? treeJson.tree : [];

      const match =
        blobs.find((b) => b.type === 'blob' && /(?:^|\/)en\/stats\.ndjson$/i.test(b.path)) ??
        blobs.find((b) => b.type === 'blob' && /(?:^|\/)en\/.*stats\.(?:ndjson|json)$/i.test(b.path)) ??
        blobs.find((b) => b.type === 'blob' && /stats\.ndjson$/i.test(b.path));

      if (match) {
        const rawUrl = `https://raw.githubusercontent.com/Kvan7/Exiled-Exchange-2/${branch}/${match.path}`;
        const rawRes = await fetchWithTimeout(withCacheBust(rawUrl, bust), undefined, timeoutMs, fetchFn);
        if (rawRes.ok) {
          const rawText = await rawRes.text();
          const parsed = parseTradeStatsJson(rawText);
          if (parsed.entries.length > 0) {
            return {
              parsed,
              sourceLabel: `Exiled Exchange 2 (${branch}/${match.path})`,
              warning: null,
            };
          }
        }
      }
    } catch (err) {
      lastReason = err instanceof Error ? err.message : 'GitHub Trees API error';
    }
  }

  return {
    parsed: null,
    sourceLabel: null,
    warning: `Trade Stat IDs mirror failed (${lastReason}). All RePoE mods were still indexed and saved — paste the official JSON in Plan B below to map all Trade stat IDs.`,
  };
}

const POB2_REPO_OWNER = 'PathOfBuildingCommunity';
const POB2_REPO_NAME = 'PathOfBuilding-PoE2';
const POB2_ESSENCE_REL_PATH = 'src/Data/Essence.lua';
const POB2_ESSENCE_FALLBACK_BRANCHES = ['dev', 'master', 'main'];

function extractBranchLabelFromRawUrl(url: string): string {
  try {
    const u = new URL(url);
    if (u.hostname === 'raw.githubusercontent.com') {
      const parts = u.pathname.replace(/^\/+/, '').split('/');
      // /{owner}/{repo}/{branch}/...
      if (parts.length >= 3) {
        return parts[2];
      }
    }
    return u.hostname;
  } catch {
    return 'custom';
  }
}

/**
 * Fetches Path of Building PoE 2's `src/Data/Essence.lua` mapping table:
 * 1. Tries the user-configured URL first (defaults to `dev` branch).
 * 2. On 404/failure, tries `dev`, `master`, and `main` branches directly.
 * 3. As a last resort, queries `https://api.github.com/repos/PathOfBuildingCommunity/PathOfBuilding-PoE2`
 *    to discover `default_branch` and locate `src/Data/Essence.lua` dynamically.
 * Always non-fatal — returns `essences: null` + warning on failure so Base/Desecrated/Vaal indexing continues.
 */
export async function fetchPob2EssenceLua(
  configuredUrl: string,
  fetchFn: typeof fetch = fetch,
  options?: FetchSourceOptions
): Promise<Pob2EssenceFetchResult> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const bust = options?.cacheBust;

  const candidates: Array<{ url: string; branch: string }> = [];
  const seenUrls = new Set<string>();

  const pushCandidate = (url: string, branch: string) => {
    const cleaned = url.trim();
    if (!cleaned || seenUrls.has(cleaned)) return;
    seenUrls.add(cleaned);
    candidates.push({ url: cleaned, branch });
  };

  if (configuredUrl.trim()) {
    pushCandidate(configuredUrl, extractBranchLabelFromRawUrl(configuredUrl));
  }
  for (const branch of POB2_ESSENCE_FALLBACK_BRANCHES) {
    pushCandidate(
      `https://raw.githubusercontent.com/${POB2_REPO_OWNER}/${POB2_REPO_NAME}/${branch}/${POB2_ESSENCE_REL_PATH}`,
      branch
    );
  }

  let lastReason = 'HTTP 404';

  const tryFetchAndParse = async (
    url: string,
    branch: string
  ): Promise<Pob2EssenceFetchResult | null> => {
    try {
      const res = await fetchWithTimeout(withCacheBust(url, bust), undefined, timeoutMs, fetchFn);
      if (!res.ok) {
        lastReason = `HTTP ${res.status}`;
        return null;
      }
      const luaText = await res.text();
      const parsed = parsePob2EssenceLua(luaText);
      if (parsed.totalEssencesParsed > 0) {
        return {
          essences: parsed.essences,
          sourceUrl: url,
          branchUsed: branch,
          totalEssencesParsed: parsed.totalEssencesParsed,
          totalModMappings: parsed.totalModMappings,
          warning: null,
        };
      }
      lastReason = 'Parsed 0 essence entries from Lua file';
    } catch (err) {
      lastReason = err instanceof Error ? err.message : 'Network error';
    }
    return null;
  };

  for (const candidate of candidates) {
    const hit = await tryFetchAndParse(candidate.url, candidate.branch);
    if (hit) return hit;
  }

  // Last resort: query GitHub Repo API to discover default_branch and locate Essence.lua
  try {
    const repoRes = await fetchWithTimeout(
      `https://api.github.com/repos/${POB2_REPO_OWNER}/${POB2_REPO_NAME}`,
      { headers: { Accept: 'application/vnd.github+json' } },
      timeoutMs,
      fetchFn
    );
    if (repoRes.ok) {
      const repoJson = (await repoRes.json()) as { default_branch?: string };
      const defaultBranch = repoJson?.default_branch?.trim();
      if (defaultBranch) {
        const directUrl = `https://raw.githubusercontent.com/${POB2_REPO_OWNER}/${POB2_REPO_NAME}/${defaultBranch}/${POB2_ESSENCE_REL_PATH}`;
        if (!seenUrls.has(directUrl)) {
          seenUrls.add(directUrl);
          const hit = await tryFetchAndParse(directUrl, defaultBranch);
          if (hit) return hit;
        }

        // Also scan git tree on default_branch in case Essence.lua moved path
        const treeRes = await fetchWithTimeout(
          `https://api.github.com/repos/${POB2_REPO_OWNER}/${POB2_REPO_NAME}/git/trees/${defaultBranch}?recursive=1`,
          { headers: { Accept: 'application/vnd.github+json' } },
          timeoutMs,
          fetchFn
        );
        if (treeRes.ok) {
          const treeJson = (await treeRes.json()) as { tree?: GitHubTreeItem[] };
          const blobs = Array.isArray(treeJson?.tree) ? treeJson.tree : [];
          const essenceBlob =
            blobs.find((b) => b.type === 'blob' && /(?:^|\/)src\/data\/essence\.lua$/i.test(b.path)) ??
            blobs.find((b) => b.type === 'blob' && /(?:^|\/)essence\.lua$/i.test(b.path));
          if (essenceBlob) {
            const rawUrl = `https://raw.githubusercontent.com/${POB2_REPO_OWNER}/${POB2_REPO_NAME}/${defaultBranch}/${essenceBlob.path}`;
            if (!seenUrls.has(rawUrl)) {
              const hit = await tryFetchAndParse(rawUrl, defaultBranch);
              if (hit) return hit;
            }
          }
        }
      }
    } else {
      lastReason = `GitHub API HTTP ${repoRes.status}`;
    }
  } catch (err) {
    lastReason = err instanceof Error ? err.message : 'GitHub API error';
  }

  return {
    essences: null,
    sourceUrl: null,
    branchUsed: null,
    totalEssencesParsed: 0,
    totalModMappings: 0,
    warning: `PoB2 Essence.lua could not be fetched (${lastReason}). Base, Desecrated, and Vaal Implicits were still indexed — you can retry later or use Paste Table / Add Custom Mod.`,
  };
}

interface RepoeSkillGemEntry {
  base_item?: {
    display_name?: string;
    id?: string;
  };
  display_name?: string;
  name?: string;
  grants_skills?: string[];
}

/**
 * Extracts a lookup map of both skill gem metadata IDs (e.g. `Metadata/Items/Gems/SkillGemChaosbolt`)
 * and granted effect IDs (e.g. `ChaosBoltPlayer`) to their exact in-game display names
 * from RePoE `skill_gems.min.json` (or `skills.min.json`).
 */
export function buildSkillDisplayNameMap(raw: unknown): Record<string, string> {
  const map: Record<string, string> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return map;

  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue;
    const entry = value as RepoeSkillGemEntry & { active_skill?: { display_name?: string } };
    const displayName = (
      entry.base_item?.display_name ??
      entry.active_skill?.display_name ??
      entry.display_name ??
      entry.name ??
      ''
    ).trim();

    if (!displayName || /\[(dnt|unused|wip)\]/i.test(displayName) || displayName.includes('{0}')) {
      continue;
    }

    if (key) {
      map[key] = displayName;
    }
    if (entry.base_item?.id) {
      map[entry.base_item.id] = displayName;
    }
    if (Array.isArray(entry.grants_skills)) {
      for (const geId of entry.grants_skills) {
        if (typeof geId === 'string' && geId.trim() && !map[geId.trim()]) {
          map[geId.trim()] = displayName;
        }
      }
    }
  }

  return map;
}

const SKILL_NAME_CANDIDATES = ['skill_gems.min.json', 'skill_gems.json', 'granted_effects.min.json'];

/**
 * Best-effort optional fetch of RePoE PoE 2 skill display names (`skill_gems.min.json`).
 * Never throws or blocks indexing if 404 or unreachable.
 */
export async function fetchRepoeSkillDisplayNames(
  repoeBaseUrl: string,
  fetchFn: typeof fetch = fetch,
  options?: FetchSourceOptions
): Promise<Record<string, string>> {
  const normalizedBase = repoeBaseUrl.trim().replace(/\/+$/, '') + '/';
  const timeoutMs = options?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const bust = options?.cacheBust;

  for (const relPath of SKILL_NAME_CANDIDATES) {
    try {
      const res = await fetchWithTimeout(
        withCacheBust(`${normalizedBase}${relPath}`, bust),
        undefined,
        timeoutMs,
        fetchFn
      );
      if (!res.ok) continue;
      const json = await res.json();
      const map = buildSkillDisplayNameMap(json);
      if (Object.keys(map).length > 0) {
        return map;
      }
    } catch {
      // Non-fatal; try next candidate
    }
  }

  return {};
}

export interface Pob2UniquesFetchResult {
  files: Array<{ fileName: string; luaText: string }>;
  modVeiledLuaText?: string | null;
  sourceLabel: string | null;
  branchUsed: string | null;
  filesFetched: number;
  filesFailed: number;
  warning: string | null;
}

const POB2_UNIQUES_DIR_PATH = 'src/Data/Uniques';
const POB2_MOD_VEILED_REL_PATH = 'src/Data/ModVeiled.lua';

/**
 * Fetches PoE 2 Unique `.lua` definitions from `PathOfBuildingCommunity/PathOfBuilding-PoE2`:
 *  1. Lists `src/Data/Uniques` via GitHub Contents API (`ref=dev`, falling back to `main`/`master`).
 *  2. Falls back to `POB2_UNIQUES_FALLBACK_FILES` if the GitHub Contents API is rate-limited or unreachable.
 *  3. Fetches all `.lua` raw files concurrently in batches via `raw.githubusercontent.com`.
 * Always non-fatal — returns whatever files succeeded plus diagnostics.
 */
export async function fetchPob2Uniques(
  fetchFn: typeof fetch = fetch,
  options?: FetchSourceOptions
): Promise<Pob2UniquesFetchResult> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const bust = options?.cacheBust;

  let branchUsed = 'dev';
  let fileEntries: Array<{ name: string; url: string }> = [];
  let discoveredViaApi = false;

  for (const branch of POB2_ESSENCE_FALLBACK_BRANCHES) {
    try {
      const apiUrl = `https://api.github.com/repos/${POB2_REPO_OWNER}/${POB2_REPO_NAME}/contents/${POB2_UNIQUES_DIR_PATH}?ref=${branch}`;
      const res = await fetchWithTimeout(
        apiUrl,
        { headers: { Accept: 'application/vnd.github+json' } },
        timeoutMs,
        fetchFn
      );
      if (!res.ok) continue;
      const list = (await res.json()) as Array<{
        name?: string;
        type?: string;
        download_url?: string | null;
      }>;
      if (Array.isArray(list)) {
        const luaItems = list
          .filter((item) => item?.type === 'file' && typeof item.name === 'string' && item.name.endsWith('.lua'))
          .map((item) => ({
            name: item.name!,
            url:
              item.download_url ||
              `https://raw.githubusercontent.com/${POB2_REPO_OWNER}/${POB2_REPO_NAME}/${branch}/${POB2_UNIQUES_DIR_PATH}/${item.name!}`,
          }));
        if (luaItems.length > 0) {
          branchUsed = branch;
          fileEntries = luaItems;
          discoveredViaApi = true;
          break;
        }
      }
    } catch {
      // Fall through to next branch or fallback list
    }
  }

  if (fileEntries.length === 0) {
    branchUsed = 'dev';
    fileEntries = POB2_UNIQUES_FALLBACK_FILES.map((name) => ({
      name,
      url: `https://raw.githubusercontent.com/${POB2_REPO_OWNER}/${POB2_REPO_NAME}/${branchUsed}/${POB2_UNIQUES_DIR_PATH}/${name}`,
    }));
  }

  const fetchedFiles: Array<{ fileName: string; luaText: string }> = [];
  let failedCount = 0;

  // Fetch in concurrent batches of 8 to stay fast without flooding browser connections
  const BATCH_SIZE = 8;
  for (let i = 0; i < fileEntries.length; i += BATCH_SIZE) {
    const batch = fileEntries.slice(i, i + BATCH_SIZE);
    const settled = await Promise.allSettled(
      batch.map(async (entry) => {
        const res = await fetchWithTimeout(
          withCacheBust(entry.url, bust),
          undefined,
          timeoutMs,
          fetchFn
        );
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const luaText = await res.text();
        return { fileName: entry.name, luaText };
      })
    );

    for (const outcome of settled) {
      if (outcome.status === 'fulfilled' && outcome.value.luaText.trim().length > 0) {
        fetchedFiles.push(outcome.value);
      } else {
        failedCount += 1;
      }
    }
  }

  // Also fetch PoB2 `src/Data/ModVeiled.lua` (authoritative pool for Heart of the Well `UniqueHeart*` mods)
  let modVeiledLuaText: string | null = null;
  const veiledBranches = Array.from(new Set([branchUsed, ...POB2_ESSENCE_FALLBACK_BRANCHES]));
  for (const branch of veiledBranches) {
    try {
      const veiledUrl = `https://raw.githubusercontent.com/${POB2_REPO_OWNER}/${POB2_REPO_NAME}/${branch}/${POB2_MOD_VEILED_REL_PATH}`;
      const res = await fetchWithTimeout(withCacheBust(veiledUrl, bust), undefined, timeoutMs, fetchFn);
      if (!res.ok) continue;
      const text = await res.text();
      if (text && text.includes('UniqueHeart')) {
        modVeiledLuaText = text;
        break;
      }
    } catch {
      // Non-fatal; fallback to bundled Heart of the Well pool
    }
  }

  if (fetchedFiles.length === 0) {
    return {
      files: [],
      modVeiledLuaText,
      sourceLabel: null,
      branchUsed,
      filesFetched: 0,
      filesFailed: failedCount,
      warning: 'Could not download PoB2 Uniques/*.lua files (network or GitHub limit).',
    };
  }

  return {
    files: fetchedFiles,
    modVeiledLuaText,
    sourceLabel: discoveredViaApi
      ? `PoB2 GitHub (${branchUsed}/src/Data/Uniques)`
      : `PoB2 Raw Fallback (${branchUsed}/src/Data/Uniques)`,
    branchUsed,
    filesFetched: fetchedFiles.length,
    filesFailed: failedCount,
    warning: null,
  };
}

export interface TradeCategoryFiltersFetchResult {
  categories: TradeCategoryOption[] | null;
  sourceLabel: string | null;
  warning: string | null;
}

/**
 * Extracts `type_filters -> category` options from either our `/api/trade-filters` proxy
 * (`{ categories: [{ id, text }] }`) or a raw official `/api/trade2/data/filters` payload.
 */
export function parseTradeCategoryFiltersPayload(raw: unknown): TradeCategoryOption[] {
  if (!raw || typeof raw !== 'object') return [];
  const obj = raw as Record<string, unknown>;
  const seen = new Set<string>();
  const out: TradeCategoryOption[] = [];

  const pushOption = (idRaw: unknown, textRaw: unknown) => {
    const id = typeof idRaw === 'string' ? idRaw.trim() : '';
    const text = typeof textRaw === 'string' ? textRaw.trim() : '';
    if (!id || !text) return;
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ id, text });
  };

  if (Array.isArray(obj.categories)) {
    for (const item of obj.categories) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      pushOption(rec.id, rec.text);
    }
    if (out.length > 0) return out;
  }

  if (Array.isArray(obj.result)) {
    for (const group of obj.result) {
      if (!group || typeof group !== 'object') continue;
      const g = group as Record<string, unknown>;
      if (g.id !== 'type_filters' || !Array.isArray(g.filters)) continue;
      for (const filter of g.filters) {
        if (!filter || typeof filter !== 'object') continue;
        const f = filter as Record<string, unknown>;
        if (f.id !== 'category') continue;
        const optionObj = f.option as Record<string, unknown> | undefined;
        const options = Array.isArray(optionObj?.options) ? optionObj.options : [];
        for (const opt of options) {
          if (!opt || typeof opt !== 'object') continue;
          const o = opt as Record<string, unknown>;
          pushOption(o.id, o.text);
        }
      }
    }
  }

  return out;
}

/**
 * Fetches live PoE 2 Trade API `type_filters -> category` slugs via `/api/trade-filters`.
 * Always non-fatal: returns `{ categories: null }` if unavailable (e.g. local Vite dev without Vercel functions).
 */
export async function fetchPoe2TradeCategoryFilters(
  fetchFn: typeof fetch = fetch,
  options?: FetchSourceOptions
): Promise<TradeCategoryFiltersFetchResult> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const url = withCacheBust(VERCEL_TRADE_FILTERS_PROXY_URL, options?.cacheBust);

  try {
    const res = await fetchWithTimeout(
      url,
      {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      },
      timeoutMs,
      fetchFn
    );
    const contentType = res.headers?.get?.('content-type') ?? '';
    if (res.status === 404 || (contentType && !/json/i.test(contentType))) {
      return {
        categories: null,
        sourceLabel: null,
        warning: 'Trade category filters proxy unavailable in this environment — using derived slugs.',
      };
    }
    if (!res.ok) {
      return {
        categories: null,
        sourceLabel: null,
        warning: `Trade category filters proxy returned HTTP ${res.status} — using cached/derived slugs.`,
      };
    }
    const json = await res.json();
    const categories = parseTradeCategoryFiltersPayload(json);
    if (categories.length === 0) {
      return {
        categories: null,
        sourceLabel: null,
        warning: 'Trade category filters returned 0 categories — using cached/derived slugs.',
      };
    }
    return {
      categories,
      sourceLabel: 'PoE 2 Trade Filters API',
      warning: null,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'network error';
    return {
      categories: null,
      sourceLabel: null,
      warning: `Trade category filters unavailable (${reason}) — using cached/derived slugs.`,
    };
  }
}



