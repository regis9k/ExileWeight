import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileSearch,
  Pencil,
  RefreshCw,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import {
  CategorySlugOverrides,
  DatabaseSourceKey,
  DatabaseUpdateDiff,
  ManualStatMappings,
  ModDatabase,
  RepoeFilesDiagnostics,
} from '../types/poe2';
import {
  AUTO_FETCH_STEP_LABELS,
  runFullDatabaseAutoFetch,
} from '../utils/databaseAutoUpdater';
import { isSlugInLiveTradeCategories, resolveTradeCategorySlug } from '../data/categories';
import { loadDatabaseFromIndexedDB } from '../utils/indexedDb';
import {
  OFFICIAL_TRADE_FILTERS_URL,
  detectOfficialTradeJsonKind,
  parseManualTradeFiltersJson,
} from '../utils/manualTradeImport';
import {
  StatLookupIndex,
  buildUnverifiedAmbiguousAudit,
  formatAmbiguousAuditText,
  mergeTradeStatAnnotations,
  parseTradeStatsJson,
  remapAllCategoryMods,
} from '../utils/statMatcher';
import {
  DEFAULT_POB2_ESSENCE_URL,
  DEFAULT_REPOE_URL,
  DEFAULT_TRADE_STATS_MIRROR_URL,
  loadSourceUrls,
  saveSourceUrls,
} from '../utils/presetsStorage';
import {
  POE2_TRADE_LEAGUES_URL,
  parseLeaguesPayload,
} from '../utils/leagues';
import { countCorruptedUniqueBaseTypes } from '../utils/uniqueParser';

interface UpdateDatabaseModalProps {
  isOpen: boolean;
  database: ModDatabase;
  statIndex: StatLookupIndex;
  manualMappings: ManualStatMappings;
  categorySlugOverrides?: CategorySlugOverrides;
  onSaveCategorySlugOverride?: (categoryId: string, slug: string | null) => void;
  onClose: () => void;
  onDatabaseUpdated: (newDb: ModDatabase, diff?: DatabaseUpdateDiff) => Promise<void>;
  onLeaguesUpdated?: (leagues: string[], sourceLabel: string) => void;
  onResetToStarter: () => Promise<void>;
  onResetAllManualMappings: () => Promise<number>;
}

const SOURCE_LABELS: Array<{ key: DatabaseSourceKey; label: string }> = [
  { key: 'repoe', label: 'RePoE Bases & Mods' },
  { key: 'tradeStats', label: 'Trade Stat IDs' },
  { key: 'tradeFilters', label: 'Trade Category Slugs' },
  { key: 'pob2Uniques', label: 'PoB2 Uniques' },
  { key: 'leagues', label: 'PoE 2 Leagues' },
];

function formatSourceFreshness(iso?: string | null): string {
  if (!iso) return 'Not synced';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

interface FetchStepStatus {
  label: string;
  state: 'idle' | 'loading' | 'done' | 'warning' | 'error';
  detail?: string;
}

export const UpdateDatabaseModal: React.FC<UpdateDatabaseModalProps> = ({
  isOpen,
  database,
  statIndex,
  manualMappings,
  categorySlugOverrides = {},
  onSaveCategorySlugOverride,
  onClose,
  onDatabaseUpdated,
  onLeaguesUpdated,
  onResetToStarter,
  onResetAllManualMappings,
}) => {
  const initialUrls = loadSourceUrls();
  const [repoeUrl, setRepoeUrl] = useState(initialUrls.repoeUrl);
  const [tradeStatsUrl, setTradeStatsUrl] = useState(initialUrls.tradeStatsUrl);
  const [pob2EssenceUrl, setPob2EssenceUrl] = useState(initialUrls.pob2EssenceUrl);
  const [isUpdating, setIsUpdating] = useState(false);
  const [steps, setSteps] = useState<FetchStepStatus[]>([]);
  const [warningMessages, setWarningMessages] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [diagnostics, setDiagnostics] = useState<RepoeFilesDiagnostics | null>(
    database.repoeDiagnostics ?? null
  );
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [auditCopied, setAuditCopied] = useState(false);
  const [confirmingResetOverrides, setConfirmingResetOverrides] = useState(false);
  const [isResettingOverrides, setIsResettingOverrides] = useState(false);

  // Plan B Manual Fallback Trade Stats / Auto-Detect Import state
  const [manualStatsText, setManualStatsText] = useState('');
  const [isProcessingManual, setIsProcessingManual] = useState(false);
  const [manualFeedback, setManualFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Manual Trade Filters JSON paste fallback state (Category Slugs)
  const [filtersPasteOpen, setFiltersPasteOpen] = useState(false);
  const [manualFiltersText, setManualFiltersText] = useState('');
  const [isProcessingFilters, setIsProcessingFilters] = useState(false);
  const [manualFiltersFeedback, setManualFiltersFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const filtersFileInputRef = useRef<HTMLInputElement>(null);

  // Manual Leagues JSON paste fallback state
  const [leaguesPasteOpen, setLeaguesPasteOpen] = useState(false);
  const [manualLeaguesText, setManualLeaguesText] = useState('');
  const [manualLeaguesFeedback, setManualLeaguesFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Inline category slug override editor in Diagnostics
  const [editingSlugCatId, setEditingSlugCatId] = useState<string | null>(null);
  const [draftSlugValue, setDraftSlugValue] = useState('');

  const manualOverrideCount = Object.keys(manualMappings).length;
  const slugOverrideCount = Object.keys(categorySlugOverrides).length;

  const ambiguousAuditEntries = useMemo(() => {
    if (!isOpen) return [];
    return buildUnverifiedAmbiguousAudit(database.modsByCategory, statIndex, manualMappings);
  }, [isOpen, database.modsByCategory, statIndex, manualMappings]);

  const handleCopyAudit = async () => {
    const text = formatAmbiguousAuditText(ambiguousAuditEntries);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setAuditCopied(true);
    window.setTimeout(() => setAuditCopied(false), 2000);
  };

  if (!isOpen) return null;

  const updateStep = (index: number, patch: Partial<FetchStepStatus>) => {
    setSteps((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  };

  const handleAutoFetch = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setWarningMessages([]);
    setManualFeedback(null);
    setIsUpdating(true);

    const normalizedBase = repoeUrl.trim().replace(/\/+$/, '') + '/';
    saveSourceUrls({
      repoeUrl: normalizedBase,
      tradeStatsUrl: tradeStatsUrl.trim(),
      pob2EssenceUrl: pob2EssenceUrl.trim() || DEFAULT_POB2_ESSENCE_URL,
    });

    const initialSteps: FetchStepStatus[] = AUTO_FETCH_STEP_LABELS.map((label, idx) => ({
      label,
      state: idx === 0 ? 'loading' : 'idle',
    }));
    setSteps(initialSteps);

    try {
      const result = await runFullDatabaseAutoFetch({
        repoeUrl: normalizedBase,
        tradeStatsUrl: tradeStatsUrl.trim(),
        pob2EssenceUrl: pob2EssenceUrl.trim() || DEFAULT_POB2_ESSENCE_URL,
        existingDb: database,
        manualMappings,
        forceRefresh: true,
        onStep: (ev) => {
          updateStep(ev.index, {
            state: ev.state,
            ...(ev.detail !== undefined ? { detail: ev.detail } : {}),
          });
        },
      });

      if (result.leaguesResult.leagues && result.leaguesResult.leagues.length > 0) {
        onLeaguesUpdated?.(
          result.leaguesResult.leagues,
          result.leaguesResult.sourceLabel ?? 'PoE 2 API'
        );
      }

      if (result.database.repoeDiagnostics) {
        setDiagnostics(result.database.repoeDiagnostics);
      }

      await onDatabaseUpdated(result.database, result.diff);

      setWarningMessages(result.warnings);
      setSuccessMessage(
        `Saved Full RePoE Database to IndexedDB: ${result.totalMods.toLocaleString()} equipment mods across ${result.database.categories.length} categories (${result.matchedMods.toLocaleString()} matched to Trade Stat IDs).`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to fetch RePoE base_items/mods due to a network or CORS error.';
      setErrorMessage(
        `${msg} If GitHub Pages is temporarily unreachable or blocked by CORS, you can still import official PoE 2 Trade Stats directly using Plan B below.`
      );
      setSteps((prev) => prev.map((s) => (s.state === 'loading' ? { ...s, state: 'error' } : s)));
    } finally {
      setIsUpdating(false);
    }
  };

  const applyManualTradeFiltersJson = async (rawText: string): Promise<string> => {
    const parsedCategories = parseManualTradeFiltersJson(rawText);
    const storedDb = await loadDatabaseFromIndexedDB();
    const targetDb = storedDb ?? database;
    const nowIso = new Date().toISOString();

    const updatedCategories = targetDb.categories.map((cat) => ({
      ...cat,
      tradeCategorySlug: resolveTradeCategorySlug(
        { ...cat, tradeCategorySlug: undefined },
        parsedCategories
      ),
    }));

    const nextDiagnostics: RepoeFilesDiagnostics | undefined = targetDb.repoeDiagnostics
      ? {
          ...targetDb.repoeDiagnostics,
          tradeCategoriesCount: parsedCategories.length,
          tradeCategoriesSource: 'Manual Official Trade Filters JSON',
        }
      : undefined;

    const updatedDb: ModDatabase = {
      ...targetDb,
      updatedAt: nowIso,
      categories: updatedCategories,
      tradeCategories: parsedCategories,
      sourceTimestamps: {
        ...(targetDb.sourceTimestamps ?? {}),
        tradeFilters: nowIso,
      },
      ...(nextDiagnostics ? { repoeDiagnostics: nextDiagnostics } : {}),
    };

    await onDatabaseUpdated(updatedDb);
    if (nextDiagnostics) {
      setDiagnostics(nextDiagnostics);
    }

    return `Synced ${parsedCategories.length} live PoE 2 Trade category slugs and re-resolved all ${updatedCategories.length} equipment categories.`;
  };

  const handleProcessManualStats = async () => {
    setManualFeedback(null);
    if (!manualStatsText.trim()) {
      setManualFeedback({
        type: 'error',
        message: 'Paste raw JSON from official PoE 2 Trade API (stats, filters, or leagues) or upload a .json file first.',
      });
      return;
    }

    setIsProcessingManual(true);
    try {
      const detected = detectOfficialTradeJsonKind(manualStatsText);

      // Auto-route official `/api/trade2/data/filters` JSON
      if (detected.kind === 'filters') {
        const msg = await applyManualTradeFiltersJson(manualStatsText);
        setManualFeedback({
          type: 'success',
          message: `Auto-detected Trade Filters JSON: ${msg}`,
        });
        setManualStatsText('');
        return;
      }

      // Auto-route official `/api/trade2/data/leagues` JSON
      if (detected.kind === 'leagues') {
        const parsedLeagues = parseLeaguesPayload(manualStatsText);
        if (parsedLeagues.length === 0) {
          throw new Error('No trade leagues found in the pasted JSON (SSF leagues are filtered out).');
        }
        onLeaguesUpdated?.(parsedLeagues, 'Manual Official Trade API Import');
        const storedDb = await loadDatabaseFromIndexedDB();
        const targetDb = storedDb ?? database;
        const nowIso = new Date().toISOString();
        await onDatabaseUpdated({
          ...targetDb,
          sourceTimestamps: {
            ...(targetDb.sourceTimestamps ?? {}),
            leagues: nowIso,
          },
        });
        setManualFeedback({
          type: 'success',
          message: `Auto-detected Trade Leagues JSON: imported ${parsedLeagues.length} PoE 2 trade leagues (${parsedLeagues.join(', ')}).`,
        });
        setManualStatsText('');
        return;
      }

      // Default: parse official Trade Stats JSON (or NDJSON)
      const parsed = parseTradeStatsJson(manualStatsText);
      const storedDb = await loadDatabaseFromIndexedDB();
      const targetDb = storedDb ?? database;
      // Preserve any RePoE `repoeStatId` / `(Local)` annotations from existing EE2 entries matched by exact Trade ID
      const enrichedEntries = mergeTradeStatAnnotations(parsed.entries, targetDb.tradeStats);
      const remapped = remapAllCategoryMods(
        targetDb.modsByCategory,
        enrichedEntries,
        manualMappings
      );
      const nowIso = new Date().toISOString();

      const updatedDb: ModDatabase = {
        ...targetDb,
        updatedAt: nowIso,
        tradeStatsSource: 'Official PoE 2 Trade Stats (Manual Plan B)',
        tradeStats: enrichedEntries,
        modsByCategory: remapped.modsByCategory,
        emptyPrefixStatId: parsed.emptyPrefixStatId ?? targetDb.emptyPrefixStatId,
        emptySuffixStatId: parsed.emptySuffixStatId ?? targetDb.emptySuffixStatId,
        sourceTimestamps: {
          ...(targetDb.sourceTimestamps ?? {}),
          tradeStats: nowIso,
        },
      };

      await onDatabaseUpdated(updatedDb);
      const dbLabel =
        updatedDb.source === 'repoe' ? 'Full RePoE Database' : 'Starter Demo Database';
      setManualFeedback({
        type: 'success',
        message: `Re-mapped ${dbLabel} in IndexedDB: imported ${enrichedEntries.length.toLocaleString()} official PoE 2 Trade stats — ${remapped.matchedCount.toLocaleString()} / ${remapped.totalCount.toLocaleString()} matched to Trade Stat IDs.`,
      });
      setManualStatsText('');
    } catch (err) {
      setManualFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Could not parse the pasted Trade JSON.',
      });
    } finally {
      setIsProcessingManual(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setManualStatsText(reader.result);
        setManualFeedback(null);
      }
    };
    reader.onerror = () => {
      setManualFeedback({ type: 'error', message: 'Failed to read the selected JSON file.' });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleProcessManualFilters = async () => {
    setManualFiltersFeedback(null);
    if (!manualFiltersText.trim()) {
      setManualFiltersFeedback({
        type: 'error',
        message: 'Paste raw JSON from pathofexile.com/api/trade2/data/filters or upload a .json file first.',
      });
      return;
    }

    setIsProcessingFilters(true);
    try {
      const msg = await applyManualTradeFiltersJson(manualFiltersText);
      setManualFiltersFeedback({ type: 'success', message: msg });
      setManualFiltersText('');
    } catch (err) {
      setManualFiltersFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Could not parse the pasted Trade filters JSON.',
      });
    } finally {
      setIsProcessingFilters(false);
    }
  };

  const handleFiltersFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setManualFiltersText(reader.result);
        setManualFiltersFeedback(null);
      }
    };
    reader.onerror = () => {
      setManualFiltersFeedback({
        type: 'error',
        message: 'Failed to read the selected Trade filters JSON file.',
      });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleImportManualLeagues = async () => {
    setManualLeaguesFeedback(null);
    if (!manualLeaguesText.trim()) {
      setManualLeaguesFeedback({
        type: 'error',
        message: 'Paste raw JSON from pathofexile.com/api/trade2/data/leagues first.',
      });
      return;
    }
    try {
      const parsed = parseLeaguesPayload(manualLeaguesText);
      if (parsed.length === 0) {
        setManualLeaguesFeedback({
          type: 'error',
          message: 'No trade leagues found in the pasted JSON (SSF leagues are filtered out).',
        });
        return;
      }
      onLeaguesUpdated?.(parsed, 'Manual Official Trade API Import');
      const storedDb = await loadDatabaseFromIndexedDB();
      const targetDb = storedDb ?? database;
      await onDatabaseUpdated({
        ...targetDb,
        sourceTimestamps: {
          ...(targetDb.sourceTimestamps ?? {}),
          leagues: new Date().toISOString(),
        },
      });
      setManualLeaguesFeedback({
        type: 'success',
        message: `Imported ${parsed.length} PoE 2 trade leagues: ${parsed.join(', ')}.`,
      });
      setManualLeaguesText('');
    } catch (err) {
      setManualLeaguesFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to parse pasted leagues JSON.',
      });
    }
  };

  const commitCategorySlugOverride = (categoryId: string) => {
    const clean = draftSlugValue.trim();
    onSaveCategorySlugOverride?.(categoryId, clean || null);
    setEditingSlugCatId(null);
    setDraftSlugValue('');
  };

  const totalIndexedMods = Object.values(database.modsByCategory).reduce(
    (sum, arr) => sum + arr.length,
    0
  );
  const totalIndexedUniques = database.uniques?.length ?? 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-db-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl border border-[#2d2d39] bg-[#131318] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#24242f]">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-[#c89b3c]" />
            <div>
              <h2 id="update-db-title" className="font-display text-base font-semibold text-[#f0e6cc]">
                Update PoE 2 Mod Database
              </h2>
              <p className="text-xs text-[#9c9990]">
                {database.source === 'starter' ? 'Starter Demo' : 'Full RePoE Database'} ·{' '}
                {totalIndexedMods.toLocaleString()} mods · {totalIndexedUniques.toLocaleString()} uniques ·{' '}
                {database.tradeStats.length.toLocaleString()} trade stats
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Update Database modal"
            className="p-1.5 rounded text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#1f1f28] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto space-y-6">
          {/* Section 1: Automatic One-Click Fetch */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#ecebe6]">
                1. Automatic Patch Fetch (RePoE PoE 2 + PoB2 Essences + Trade Mirror)
              </h3>
              <button
                type="button"
                onClick={() => {
                  setRepoeUrl(DEFAULT_REPOE_URL);
                  setTradeStatsUrl(DEFAULT_TRADE_STATS_MIRROR_URL);
                  setPob2EssenceUrl(DEFAULT_POB2_ESSENCE_URL);
                }}
                className="text-[11px] text-[#9c9990] hover:text-[#e0b455] cursor-pointer"
              >
                Restore default URLs
              </button>
            </div>

            <div className="space-y-2.5">
              <div>
                <label htmlFor="repoe-url-input" className="block text-xs text-[#b7b4aa] mb-1">
                  RePoE PoE 2 Base URL (fetches base_items, mods, stat_translations)
                </label>
                <input
                  id="repoe-url-input"
                  type="url"
                  value={repoeUrl}
                  onChange={(e) => setRepoeUrl(e.target.value)}
                  placeholder="https://repoe-fork.github.io/poe2/"
                  className="w-full px-3 py-2 text-xs font-mono rounded bg-[#0c0c10] border border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="pob2-essence-url-input" className="block text-xs text-[#b7b4aa] mb-1">
                  PoB2 Essence.lua URL (auto-maps Essences to item slots via PathOfBuilding-PoE2)
                </label>
                <input
                  id="pob2-essence-url-input"
                  type="url"
                  value={pob2EssenceUrl}
                  onChange={(e) => setPob2EssenceUrl(e.target.value)}
                  placeholder={DEFAULT_POB2_ESSENCE_URL}
                  className="w-full px-3 py-2 text-xs font-mono rounded bg-[#0c0c10] border border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="trade-mirror-url-input" className="block text-xs text-[#b7b4aa] mb-1">
                  Trade Stat IDs Mirror URL (JSON or NDJSON, optional)
                </label>
                <input
                  id="trade-mirror-url-input"
                  type="url"
                  value={tradeStatsUrl}
                  onChange={(e) => setTradeStatsUrl(e.target.value)}
                  placeholder="https://raw.githubusercontent.com/..."
                  className="w-full px-3 py-2 text-xs font-mono rounded bg-[#0c0c10] border border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={isUpdating}
                onClick={handleAutoFetch}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                {isUpdating ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>{isUpdating ? 'Fetching & Indexing...' : 'Fetch Latest PoE 2 Data'}</span>
              </button>

              {database.source === 'repoe' && (
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={async () => {
                    await onResetToStarter();
                    setConfirmingResetOverrides(false);
                    setSuccessMessage('Restored built-in Starter Demo dataset.');
                    setWarningMessages([]);
                    setErrorMessage(null);
                    setDiagnostics(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs text-[#b7b4aa] bg-[#1a1a22] border border-[#2c2c38] hover:text-[#ecebe6] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset to Starter Demo</span>
                </button>
              )}

              <button
                type="button"
                disabled={isUpdating || isResettingOverrides || manualOverrideCount === 0}
                onClick={() => setConfirmingResetOverrides((prev) => !prev)}
                title={
                  manualOverrideCount === 0
                    ? 'All mod Trade IDs are already using built-in defaults'
                    : `Clear ${manualOverrideCount} custom Trade Stat ID ${
                        manualOverrideCount === 1 ? 'override' : 'overrides'
                      } and restore built-in defaults (keeps folders, presets & database)`
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs text-[#b7b4aa] bg-[#1a1a22] border border-[#2c2c38] hover:text-[#ecebe6] hover:border-[#c89b3c]/50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Stat ID Overrides ({manualOverrideCount})</span>
              </button>
            </div>

            {/* Inline confirmation for resetting all manual Trade Stat ID overrides */}
            {confirmingResetOverrides && manualOverrideCount > 0 && (
              <div
                role="alertdialog"
                aria-label="Confirm reset of custom Trade Stat ID overrides"
                className="rounded-md bg-[#1d1812] border border-[#78591a] p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5 text-[#fde68a] min-w-0 flex-1">
                  <p className="font-medium">
                    Clear all {manualOverrideCount} custom Trade Stat ID{' '}
                    {manualOverrideCount === 1 ? 'override' : 'overrides'} and restore built-in mappings?
                  </p>
                  <p className="text-[11px] text-[#c7b992]">
                    Saved presets, folder hierarchy, custom Essences, active league, and your downloaded database will not be touched.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isResettingOverrides}
                    onClick={() => setConfirmingResetOverrides(false)}
                    className="px-2.5 py-1.5 rounded text-xs text-[#b7b4aa] bg-[#16161d] border border-[#2c2c38] hover:text-[#ecebe6] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isResettingOverrides}
                    onClick={async () => {
                      setIsResettingOverrides(true);
                      try {
                        const cleared = await onResetAllManualMappings();
                        setConfirmingResetOverrides(false);
                        setWarningMessages([]);
                        setErrorMessage(null);
                        setSuccessMessage(
                          `Restored factory Trade Stat ID mappings (cleared ${cleared} ${
                            cleared === 1 ? 'override' : 'overrides'
                          }).`
                        );
                      } finally {
                        setIsResettingOverrides(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded text-xs font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    {isResettingOverrides ? 'Restoring...' : 'Confirm Reset'}
                  </button>
                </div>
              </div>
            )}

            {/* Progress steps */}
            {steps.length > 0 && (
              <div className="rounded-md bg-[#0e0e13] border border-[#22222c] p-3 space-y-1.5">
                {steps.map((step, i) => (
                  <div key={i} className="flex items-center justify-between gap-3 text-xs min-w-0">
                    <span className="flex items-center gap-2 text-[#d4d1c8] min-w-0 flex-1">
                      {step.state === 'loading' && <RefreshCw className="w-3.5 h-3.5 text-[#c89b3c] animate-spin shrink-0" />}
                      {step.state === 'done' && <CheckCircle2 className="w-3.5 h-3.5 text-[#34d399] shrink-0" />}
                      {step.state === 'warning' && <AlertTriangle className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />}
                      {step.state === 'error' && <AlertCircle className="w-3.5 h-3.5 text-[#f87171] shrink-0" />}
                      {step.state === 'idle' && <span className="w-3.5 h-3.5 inline-block text-center text-[#5c5a54] shrink-0">·</span>}
                      <span className="truncate">{step.label}</span>
                    </span>
                    {step.detail && (
                      <span
                        title={step.detail}
                        className={`font-mono text-[11px] truncate min-w-0 max-w-[48%] text-right ${
                          step.state === 'warning' ? 'text-[#fbbf24]' : 'text-[#9c9990]'
                        }`}
                      >
                        {step.detail}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {errorMessage && (
              <div className="rounded-md bg-[#2a1414] border border-[#6e2b2b] p-3 text-xs text-[#fecaca] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#f87171]" />
                <span>{errorMessage}</span>
              </div>
            )}

            {warningMessages.length > 0 && (
              <div
                role="status"
                className="rounded-md bg-[#261f0e] border border-[#78591a] p-3 text-xs text-[#fde68a] space-y-1.5"
              >
                {warningMessages.map((warn, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#f59e0b]" />
                    <span>{warn}</span>
                  </div>
                ))}
              </div>
            )}

            {successMessage && (
              <div className="rounded-md bg-[#11261e] border border-[#245943] p-3 text-xs text-[#bbf7d0] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#34d399]" />
                <span>{successMessage}</span>
              </div>
            )}

            {/* Collapsible RePoE & PoB2 Files Diagnostics */}
            {(() => {
              const diag = diagnostics ?? database.repoeDiagnostics;
              const pob2 = diag?.pob2Essence;
              const hasPob2Resolved = Boolean(pob2 && pob2.totalEssencesParsed > 0);
              const liveTradeSlugCount = database.tradeCategories?.length ?? 0;
              const dynamicCategoriesCount = database.categories.filter((c) => c.isDynamic).length;
              return (
                <div className="rounded-md bg-[#0e0e13] border border-[#22222c] overflow-hidden">
                  <button
                    type="button"
                    data-testid="diagnostics-drawer-toggle"
                    onClick={() => setDiagnosticsOpen((prev) => !prev)}
                    aria-expanded={diagnosticsOpen}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs text-[#b7b4aa] hover:text-[#ecebe6] hover:bg-[#14141c] transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      {diagnosticsOpen ? (
                        <ChevronDown className="w-3.5 h-3.5 text-[#c89b3c]" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-[#c89b3c]" />
                      )}
                      <FileSearch className="w-3.5 h-3.5 text-[#8f8c83]" />
                      <span>RePoE &amp; PoB2 Files Diagnostics</span>
                    </span>
                    <span className="inline-flex items-center gap-2 min-w-0">
                      {ambiguousAuditEntries.length > 0 ? (
                        <span className="px-1.5 py-0.5 rounded font-mono text-[10px] bg-[#221d14] border border-[#6e5628]/80 text-[#e0b455] shrink-0">
                          {ambiguousAuditEntries.length} ambiguous
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded font-mono text-[10px] bg-[#10221b] border border-[#1f4d3b] text-[#34d399] shrink-0">
                          0 ambiguous
                        </span>
                      )}
                      {diag && (
                        <span
                          className={`font-mono text-[11px] truncate ${
                            hasPob2Resolved || diag.essenceMappingFileUsed
                              ? 'text-[#34d399]'
                              : 'text-[#fbbf24]'
                          }`}
                        >
                          {hasPob2Resolved
                            ? `PoB2 (${pob2!.branchUsed ?? 'custom'}): ${pob2!.resolvedModCount} resolved`
                            : diag.essenceMappingFileUsed
                              ? `RePoE: ${diag.essenceMappingFileUsed}`
                              : 'No Essence source loaded'}
                        </span>
                      )}
                    </span>
                  </button>

                  {diagnosticsOpen && (
                    <div className="px-3 pb-3 pt-2 border-t border-[#1e1e28] text-[11px] text-[#9c9990] space-y-2">
                      {/* Per-Source Freshness Timestamps & Live Trade Category Slugs */}
                      <div
                        data-testid="diag-source-timestamps"
                        className="space-y-1 pb-2 border-b border-[#1b1b24]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-medium text-[#b7b4aa]">
                          <span>Per-Source Freshness:</span>
                          <span
                            data-testid="diag-trade-slugs-count"
                            className="font-mono text-[#93c5fd]"
                          >
                            {liveTradeSlugCount > 0
                              ? `${liveTradeSlugCount} live Trade category slugs`
                              : 'Derived Trade category slugs'}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5 font-mono text-[10px] bg-[#121219] border border-[#242432] rounded px-2 py-1.5">
                          {SOURCE_LABELS.map(({ key, label }) => {
                            const ts = database.sourceTimestamps?.[key] ?? (key === 'repoe' && database.source === 'repoe' ? database.updatedAt : undefined);
                            return (
                              <div key={key} className="flex items-center justify-between gap-2">
                                <span className="text-[#8f8c83] truncate">{label}:</span>
                                <span className={ts ? 'text-[#d4d1c8]' : 'text-[#6c6961]'}>
                                  {formatSourceFreshness(ts)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Discovered Equipment Categories */}
                      <div
                        data-testid="diag-discovered-categories"
                        className="space-y-1 pb-2 border-b border-[#1b1b24]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-medium text-[#b7b4aa]">
                          <span>Discovered Equipment Categories:</span>
                          <span className="font-mono text-[#d4d1c8]">
                            {database.categories.length} classes
                            {dynamicCategoriesCount > 0 && (
                              <span className="ml-1.5 text-[#34d399]">
                                (+{dynamicCategoriesCount} dynamic)
                              </span>
                            )}
                            {slugOverrideCount > 0 && (
                              <span className="ml-1.5 text-[#fbbf24]">
                                · {slugOverrideCount} custom slug{slugOverrideCount === 1 ? '' : 's'}
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="font-mono text-[10px] text-[#9c9990] bg-[#121219] border border-[#242432] rounded px-2 py-1.5 max-h-36 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-0.5">
                          {database.categories.map((cat) => {
                            const slug = resolveTradeCategorySlug(
                              cat,
                              database.tradeCategories,
                              categorySlugOverrides
                            );
                            const isOverridden = Boolean(categorySlugOverrides[cat.id]);
                            const hasLiveTradeSlugs = (database.tradeCategories?.length ?? 0) > 0;
                            const isDerivedSlug =
                              hasLiveTradeSlugs &&
                              !isOverridden &&
                              !isSlugInLiveTradeCategories(slug, database.tradeCategories);
                            const modsCnt = database.modsByCategory[cat.id]?.length ?? 0;
                            const isEditing = editingSlugCatId === cat.id;

                            return (
                              <div
                                key={cat.id}
                                className={`flex items-center justify-between gap-1.5 leading-snug min-h-[20px] rounded px-0.5 ${
                                  isEditing ? 'bg-[#1c1a14] ring-1 ring-[#c89b3c]/50' : ''
                                }`}
                              >
                                <span className="truncate text-[#e6e3da]">
                                  {cat.label}
                                  {cat.isDynamic && (
                                    <span className="ml-1 px-1 rounded text-[8.5px] bg-[#102920] text-[#34d399] border border-[#1f5c43]">
                                      NEW
                                    </span>
                                  )}
                                  {isDerivedSlug && (
                                    <span
                                      data-testid={`derived-slug-badge-${cat.id}`}
                                      title={`"${slug}" was not found in the ${database.tradeCategories?.length ?? 0} live synced PoE 2 Trade category slugs — click the pencil icon to pick an official slug.`}
                                      className="ml-1 px-1 rounded text-[8.5px] bg-[#2a1f0d] text-[#fbbf24] border border-[#6e4c14]"
                                    >
                                      derived
                                    </span>
                                  )}
                                </span>

                                <span className="inline-flex items-center gap-1 shrink-0">
                                  <span
                                    className={
                                      isOverridden
                                        ? 'text-[#fbbf24]'
                                        : isDerivedSlug
                                          ? 'text-[#f59e0b]'
                                          : 'text-[#7c7971]'
                                    }
                                    title={
                                      isOverridden
                                        ? `Custom Trade slug override (default: ${resolveTradeCategorySlug(cat, database.tradeCategories)})`
                                        : isDerivedSlug
                                          ? `Derived slug "${slug}" (not matched in live synced Trade filters)`
                                          : `Resolved Trade category slug: ${slug}`
                                    }
                                  >
                                    {slug} · {modsCnt}m
                                  </span>
                                  {onSaveCategorySlugOverride && (
                                    <button
                                      type="button"
                                      data-testid={`edit-slug-btn-${cat.id}`}
                                      onClick={() => {
                                        if (isEditing) {
                                          setEditingSlugCatId(null);
                                          setDraftSlugValue('');
                                        } else {
                                          setEditingSlugCatId(cat.id);
                                          setDraftSlugValue(slug);
                                        }
                                      }}
                                      aria-label={`Edit Trade slug for ${cat.label}`}
                                      title={`Pick or override Trade category slug for ${cat.label}`}
                                      className={`p-0.5 rounded transition-colors cursor-pointer ${
                                        isEditing
                                          ? 'text-[#e0b455] bg-[#2a2212]'
                                          : 'text-[#66645e] hover:text-[#e0b455]'
                                      }`}
                                    >
                                      <Pencil className="w-2.5 h-2.5" />
                                    </button>
                                  )}
                                  {isOverridden && onSaveCategorySlugOverride && (
                                    <button
                                      type="button"
                                      data-testid={`reset-slug-btn-${cat.id}`}
                                      onClick={() => onSaveCategorySlugOverride(cat.id, null)}
                                      aria-label={`Reset Trade slug override for ${cat.label}`}
                                      title="Reset to auto-resolved Trade slug"
                                      className="p-0.5 rounded text-[#9c9990] hover:text-[#f87171] transition-colors cursor-pointer"
                                    >
                                      <RotateCcw className="w-2.5 h-2.5" />
                                    </button>
                                  )}
                                </span>
                              </div>
                            );
                          })}
                        </div>

                        {/* Searchable Live Trade Category Slug Picker + Custom Entry */}
                        {editingSlugCatId && (() => {
                          const editingCat = database.categories.find((c) => c.id === editingSlugCatId);
                          if (!editingCat) return null;
                          const currentAutoSlug = resolveTradeCategorySlug(
                            editingCat,
                            database.tradeCategories
                          );
                          const currentActiveSlug = resolveTradeCategorySlug(
                            editingCat,
                            database.tradeCategories,
                            categorySlugOverrides
                          );
                          const liveOptions = database.tradeCategories ?? [];
                          const rawQuery = draftSlugValue.trim().toLowerCase();
                          // When input still equals the untouched initial slug, show full live options list so user can browse immediately
                          const filterQuery =
                            rawQuery && rawQuery !== currentActiveSlug.toLowerCase() ? rawQuery : '';
                          const filteredOptions = filterQuery
                            ? liveOptions.filter(
                                (opt) =>
                                  opt.id.toLowerCase().includes(filterQuery) ||
                                  opt.text.toLowerCase().includes(filterQuery)
                              )
                            : liveOptions;

                          return (
                            <div
                              data-testid="live-slug-picker"
                              className="mt-1.5 rounded bg-[#0e0e14] border border-[#c89b3c]/50 p-2 space-y-1.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <span className="text-[10.5px] text-[#e5d8b8]">
                                  Trade slug for <span className="font-semibold">{editingCat.label}</span>
                                  {liveOptions.length > 0 && (
                                    <span className="ml-1.5 text-[10px] text-[#8f8c83]">
                                      ({filteredOptions.length} / {liveOptions.length} live options)
                                    </span>
                                  )}
                                </span>
                                <div className="inline-flex items-center gap-1">
                                  <input
                                    type="text"
                                    autoFocus
                                    data-testid={`edit-slug-input-${editingCat.id}`}
                                    aria-label={`Override Trade slug for ${editingCat.label}`}
                                    value={draftSlugValue}
                                    onChange={(e) => setDraftSlugValue(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        commitCategorySlugOverride(editingCat.id);
                                      } else if (e.key === 'Escape') {
                                        e.preventDefault();
                                        setEditingSlugCatId(null);
                                        setDraftSlugValue('');
                                      }
                                    }}
                                    placeholder={
                                      liveOptions.length > 0
                                        ? 'Search live slugs or type custom...'
                                        : currentAutoSlug
                                    }
                                    className="w-48 px-1.5 py-0.5 h-6 text-[10.5px] font-mono rounded bg-[#09090d] border border-[#c89b3c] text-[#f5f3ec] placeholder:text-[#66645e] focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => commitCategorySlugOverride(editingCat.id)}
                                    aria-label={`Save Trade slug for ${editingCat.label}`}
                                    title="Save Trade category slug override"
                                    className="px-1.5 py-0.5 h-6 rounded text-[10px] font-medium bg-[#143026] text-[#34d399] border border-[#245943] hover:bg-[#1a3d30] cursor-pointer inline-flex items-center gap-0.5"
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>Save</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingSlugCatId(null);
                                      setDraftSlugValue('');
                                    }}
                                    aria-label={`Cancel Trade slug edit for ${editingCat.label}`}
                                    title="Cancel"
                                    className="p-1 h-6 rounded text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#1d1d28] cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>

                              {liveOptions.length > 0 && (
                                <div
                                  data-testid="live-slug-picker-list"
                                  className="max-h-28 overflow-y-auto rounded bg-[#09090d] border border-[#22222e] divide-y divide-[#171720]"
                                >
                                  {filteredOptions.length === 0 ? (
                                    <div className="px-2 py-1.5 text-[10px] text-[#7c7971]">
                                      No live Trade category matches "{draftSlugValue.trim()}" — press Save or Enter to use as a custom slug.
                                    </div>
                                  ) : (
                                    filteredOptions.map((opt) => {
                                      const isSelected =
                                        opt.id.toLowerCase() === currentActiveSlug.toLowerCase();
                                      return (
                                        <button
                                          key={opt.id}
                                          type="button"
                                          data-testid={`live-slug-option-${opt.id}`}
                                          onClick={() => {
                                            if (onSaveCategorySlugOverride) {
                                              const isAutoDefault =
                                                opt.id.toLowerCase() === currentAutoSlug.toLowerCase();
                                              onSaveCategorySlugOverride(
                                                editingCat.id,
                                                isAutoDefault ? null : opt.id
                                              );
                                            }
                                            setEditingSlugCatId(null);
                                            setDraftSlugValue('');
                                          }}
                                          className={`w-full px-2 py-1 flex items-center justify-between gap-2 text-left text-[10px] hover:bg-[#1b1b26] transition-colors cursor-pointer ${
                                            isSelected ? 'bg-[#1f1b11] text-[#fbbf24]' : 'text-[#d4d1c8]'
                                          }`}
                                        >
                                          <span className="truncate">{opt.text}</span>
                                          <span className="font-mono text-[#8f8c83] shrink-0">
                                            {opt.id}
                                          </span>
                                        </button>
                                      );
                                    })
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>

                      {/* PoB2 Uniques Diagnostics */}
                      <div className="space-y-1.5 pb-1.5 border-b border-[#1b1b24]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span>PoB2 Uniques indexed:</span>
                          <span className="font-mono text-[#f4b06b]">
                            {totalIndexedUniques.toLocaleString()} uniques
                            {diag?.pob2Uniques
                              ? ` (${diag.pob2Uniques.filesFetched} files${diag.pob2Uniques.branchUsed ? ` · ${diag.pob2Uniques.branchUsed}` : ''})`
                              : database.source === 'starter'
                                ? ' (starter)'
                                : ''}
                          </span>
                        </div>
                        {(() => {
                          const corruptedCount = countCorruptedUniqueBaseTypes(database.uniques);
                          return (
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span>Corrupted unique base types:</span>
                              <span
                                data-testid="diag-corrupted-unique-bases"
                                className={`font-mono ${
                                  corruptedCount === 0 ? 'text-[#34d399]' : 'text-[#f87171]'
                                }`}
                              >
                                {corruptedCount}
                              </span>
                            </div>
                          );
                        })()}
                      </div>
                      {pob2 && (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span>PoB2 Essence.lua source:</span>
                            <span
                              title={pob2.sourceUrl ?? undefined}
                              className="font-mono text-[#d4d1c8] truncate max-w-[380px]"
                            >
                              {pob2.sourceUrl
                                ? `${pob2.branchUsed ? `[${pob2.branchUsed}] ` : ''}${pob2.sourceUrl}`
                                : 'Unreachable / Not loaded'}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span>Essence entries parsed:</span>
                            <span className="font-mono text-[#d4d1c8]">
                              {pob2.totalEssencesParsed.toLocaleString()} essences ({pob2.totalMappingsCount.toLocaleString()} slot mappings)
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span>ModIds resolved in mods.min.json:</span>
                            <span className="font-mono">
                              <span className="text-[#34d399]">{pob2.resolvedModCount.toLocaleString()} resolved</span>
                              {' · '}
                              <span className={pob2.unresolvedModCount > 0 ? 'text-[#fbbf24]' : 'text-[#8f8c83]'}>
                                {pob2.unresolvedModCount.toLocaleString()} unresolved
                              </span>
                            </span>
                          </div>
                          {(() => {
                            const entries =
                              pob2.unresolvedEntries && pob2.unresolvedEntries.length > 0
                                ? pob2.unresolvedEntries
                                : pob2.sampleUnresolvedModIds.map((modId) => ({
                                    modId,
                                    essenceNames: [] as string[],
                                    reason: undefined as string | undefined,
                                  }));
                            if (entries.length === 0) return null;
                            return (
                              <div className="pt-1 space-y-1">
                                <span className="text-[#fbbf24]">
                                  Unresolved ModIds ({entries.length} unique · {pob2.unresolvedModCount} total mappings):
                                </span>
                                <div className="font-mono text-[10px] text-[#d4d1c8] bg-[#14141c] border border-[#242432] rounded px-2 py-1.5 max-h-48 overflow-y-auto space-y-1">
                                  {entries.map((item) => (
                                    <div key={item.modId} className="leading-snug break-words">
                                      <span className="text-[#fcd34d]">{item.modId}</span>
                                      {item.essenceNames.length > 0 && (
                                        <span className="text-[#9c9990]">
                                          {' — '}
                                          {item.essenceNames.join(', ')}
                                        </span>
                                      )}
                                      {item.reason && (
                                        <span className="text-[#7a7870]"> ({item.reason})</span>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })()}
                          {pob2.skippedEntries && pob2.skippedEntries.length > 0 && (
                            <div className="pt-1 space-y-1">
                              <span className="text-[#fbbf24]">
                                Skipped resolved Essence mods ({pob2.skippedEntries.length}):
                              </span>
                              <div className="font-mono text-[10px] text-[#d4d1c8] bg-[#14141c] border border-[#242432] rounded px-2 py-1.5 max-h-36 overflow-y-auto space-y-1">
                                {pob2.skippedEntries.map((item, idx) => (
                                  <div key={`${item.modId}-${item.slot}-${idx}`} className="leading-snug break-words">
                                    <span className="text-[#fcd34d]">{item.modId}</span>
                                    <span className="text-[#9c9990]">
                                      {' — '}
                                      {item.essenceName} [{item.slot}]
                                    </span>
                                    <span className="text-[#fca5a5]">: {item.reason}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          {pob2.unrecognizedSlotKeys.length > 0 && (
                            <div className="pt-1 space-y-0.5">
                              <span className="text-[#fbbf24]">
                                Unrecognized PoB2 slot keys ({pob2.unrecognizedSlotKeys.length}):
                              </span>
                              <div className="font-mono text-[10px] text-[#d4d1c8] bg-[#14141c] border border-[#242432] rounded px-2 py-1 break-all">
                                {pob2.unrecognizedSlotKeys.join(', ')}
                              </div>
                            </div>
                          )}
                        </>
                      )}

                      {diag && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#1c1c26]">
                          <span>
                            RePoE <code className="font-mono">*essence*</code> /{' '}
                            <code className="font-mono">*crafting*</code> files
                            {diag.rootFilesChecked ? ` (${diag.totalRootFiles} root files)` : ''}:
                          </span>
                          <span className="font-mono text-[#d4d1c8]">
                            {diag.matchedEssenceOrCraftingFiles.length > 0
                              ? diag.matchedEssenceOrCraftingFiles.join(', ')
                              : diag.rootFilesChecked
                                ? 'None'
                                : 'Root listing unavailable'}
                          </span>
                        </div>
                      )}

                      {diag?.strippedNonRareBases && diag.strippedNonRareBases.count > 0 && (
                        <div
                          data-testid="stripped-nonrare-bases-debug"
                          className="pt-2 border-t border-[#1c1c26] space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-medium text-[#b7b4aa]">
                            <span>Non-Rare / Unique-Only Bases Stripped:</span>
                            <span className="font-mono text-[#e0b455]">
                              {diag.strippedNonRareBases.count.toLocaleString()} excluded
                            </span>
                          </div>
                          {diag.strippedNonRareBases.samples.length > 0 && (
                            <div className="font-mono text-[10px] text-[#9c9990] bg-[#121219] border border-[#242432] rounded px-2 py-1.5 space-y-0.5">
                              {diag.strippedNonRareBases.samples.map((sample) => (
                                <div key={sample.id} className="leading-snug break-words">
                                  <span className="text-[#ecebe6]">{sample.name}</span>
                                  <span className="text-[#6e6b63]"> · id: </span>
                                  <span className="text-[#d4d1c8]">{sample.id}</span>
                                  <span className="text-[#6e6b63]"> · state: </span>
                                  <span className="text-[#fbbf24]">{sample.releaseState}</span>
                                  <span className="text-[#6e6b63]"> · tags: </span>
                                  <span>[{sample.tags.join(', ')}]</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {diag?.casterBaseSamples && diag.casterBaseSamples.length > 0 && (
                        <div
                          data-testid="caster-base-samples-debug"
                          className="pt-2 border-t border-[#1c1c26] space-y-1"
                        >
                          <div className="text-[10.5px] font-medium text-[#b7b4aa]">
                            Caster Base Summary Samples (Sceptre / Wand / Staff):
                          </div>
                          <div className="font-mono text-[10px] text-[#9c9990] bg-[#121219] border border-[#242432] rounded px-2 py-1.5 space-y-0.5">
                            {diag.casterBaseSamples.map((sample) => (
                              <div key={`${sample.categoryLabel}-${sample.baseName}`} className="leading-snug break-words">
                                <span className="text-[#ecebe6]">{sample.baseName}</span>
                                <span className="text-[#6e6b63]"> → </span>
                                <span>
                                  props: [{sample.propsKeys.join(', ')}], implicits: [
                                  {sample.implicits.join(', ')}], skills_granted: [
                                  {sample.skillsGranted.join(', ')}]
                                </span>
                                <span className="text-[#6e6b63]"> ⇒ </span>
                                <span className="text-[#e0b455]">{sample.resolvedSummary}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Compact Ambiguous Trade IDs Audit (deduplicated by unique RePoE stat ID across all categories) */}
                      <div className="pt-2 border-t border-[#1c1c26] space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-[#e5d8b8]">
                            Unverified Ambiguous Stats (2+ IDs){' '}
                            <span className="font-mono text-[10.5px] text-[#9c9990]">
                              ({ambiguousAuditEntries.length} unique across all categories)
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyAudit()}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-medium bg-[#1a1a24] border border-[#2f2f3f] text-[#d4d1c8] hover:border-[#c89b3c] hover:text-[#f0e6cc] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            {auditCopied ? (
                              <>
                                <Check className="w-3 h-3 text-[#34d399]" />
                                <span className="text-[#34d399]">Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3 text-[#c89b3c]" />
                                <span>Copy Audit</span>
                              </>
                            )}
                          </button>
                        </div>

                        {ambiguousAuditEntries.length === 0 ? (
                          <div className="text-[10.5px] text-[#34d399] bg-[#10221b] border border-[#1f4d3b] rounded px-2.5 py-1.5">
                            All multi-ID Trade stats across your loaded categories are cleanly resolved.
                          </div>
                        ) : (
                          <div className="bg-[#121219] border border-[#242432] rounded max-h-56 overflow-y-auto divide-y divide-[#1d1d28]">
                            {ambiguousAuditEntries.map((entry) => (
                              <div key={entry.repoeStatId} className="px-2.5 py-2 space-y-1">
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                    <code className="font-mono text-[10.5px] text-[#ecebe6] break-all">
                                      {entry.repoeStatId}
                                    </code>
                                    <span
                                      className={`px-1 py-0 rounded text-[9px] font-mono font-semibold tracking-wider shrink-0 ${
                                        entry.isLocal
                                          ? 'bg-[#2a2112] text-[#f5d07a] border border-[#6e5628]/80'
                                          : 'bg-[#172133] text-[#93c5fd] border border-[#2b4269]'
                                      }`}
                                    >
                                      {entry.isLocal ? 'LOCAL' : 'GLOBAL'}
                                    </span>
                                  </div>
                                  <span className="font-mono text-[10px] text-[#7a7870] shrink-0">
                                    {entry.categories.length}{' '}
                                    {entry.categories.length === 1 ? 'cat' : 'cats'}
                                  </span>
                                </div>
                                <div className="text-[11px] text-[#c9c6bc]">{entry.text}</div>
                                <div className="font-mono text-[10px] text-[#9c9990] space-y-0.5 pl-2 border-l border-[#2a2a38]">
                                  {entry.candidates.map((cand) => {
                                    const isActive = cand.id === entry.activeStatId;
                                    return (
                                      <div key={cand.id} className="leading-snug break-words">
                                        <span className={isActive ? 'text-[#e0b455] font-semibold' : 'text-[#a6a399]'}>
                                          {cand.id}
                                        </span>
                                        {isActive && (
                                          <span className="ml-1 text-[9px] uppercase text-[#e0b455]">
                                            (active)
                                          </span>
                                        )}
                                        {cand.ref && (
                                          <span className="text-[#78756d] ml-1.5">
                                            · ref: {cand.ref}
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </section>

          <hr className="border-[#24242f]" />

          {/* Section 2: Plan B Manual / Fallback Trade Stats Import */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#ecebe6]">
                  2. Manual / Fallback Trade JSON Import (Patch-Proof Plan B)
                </h3>
                <p className="text-xs text-[#9c9990] mt-0.5">
                  Official PoE Trade API blocks browser CORS. Open any endpoint (<code className="font-mono">stats</code>,{' '}
                  <code className="font-mono">filters</code>, or <code className="font-mono">leagues</code>), press{' '}
                  <kbd className="px-1 py-0.5 rounded bg-[#1d1d26] border border-[#303040] font-mono text-[10px]">Ctrl+A</kbd>,{' '}
                  <kbd className="px-1 py-0.5 rounded bg-[#1d1d26] border border-[#303040] font-mono text-[10px]">Ctrl+C</kbd>,
                  and paste below (auto-detected) — or upload a saved <code className="font-mono">.json</code> file.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href="https://www.pathofexile.com/api/trade2/data/stats"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#1c1c25] border border-[#c89b3c]/40 text-[#e5d8b8] hover:bg-[#252531] transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#c89b3c]" />
                <span>Open Official PoE 2 Trade Stats JSON</span>
              </a>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json,.ndjson,text/plain"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#1c1c25] border border-[#2f2f3c] text-[#d4d1c8] hover:bg-[#252531] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload .json File</span>
              </button>
            </div>

            <div>
              <label htmlFor="manual-trade-stats-textarea" className="sr-only">
                Paste Official PoE 2 Trade Stats, Filters, or Leagues JSON
              </label>
              <textarea
                id="manual-trade-stats-textarea"
                rows={5}
                value={manualStatsText}
                onChange={(e) => setManualStatsText(e.target.value)}
                placeholder='Paste raw JSON from /api/trade2/data/stats, /filters, or /leagues (auto-detected)...'
                className="w-full p-2.5 text-xs font-mono rounded bg-[#0c0c10] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5e5c56] focus:border-[#c89b3c] focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={isProcessingManual}
                onClick={handleProcessManualStats}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold bg-[#262633] border border-[#c89b3c]/60 text-[#f0e6cc] hover:bg-[#c89b3c] hover:text-[#0c0c0e] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isProcessingManual ? 'Processing...' : 'Process & Save'}</span>
              </button>

              {manualStatsText.length > 0 && (
                <span className="text-[11px] font-mono text-[#9c9990]">
                  {(manualStatsText.length / 1024).toFixed(1)} KB pasted
                </span>
              )}
            </div>

            {manualFeedback && (
              <div
                className={`rounded-md p-3 text-xs flex items-start gap-2 border ${
                  manualFeedback.type === 'success'
                    ? 'bg-[#11261e] border-[#245943] text-[#bbf7d0]'
                    : 'bg-[#2a1414] border-[#6e2b2b] text-[#fecaca]'
                }`}
              >
                {manualFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#34d399]" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#f87171]" />
                )}
                <span>{manualFeedback.message}</span>
              </div>
            )}

            {/* Collapsible Patch-Proof Trade Filters JSON Fallback (Category Slugs) */}
            <div className="pt-2 border-t border-[#20202b]">
              <button
                type="button"
                data-testid="toggle-manual-filters-fallback"
                onClick={() => setFiltersPasteOpen((prev) => !prev)}
                aria-expanded={filtersPasteOpen}
                className="flex items-center gap-1.5 text-xs text-[#b7b4aa] hover:text-[#e5d8b8] cursor-pointer"
              >
                {filtersPasteOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-[#c89b3c]" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-[#c89b3c]" />
                )}
                <span>Manual PoE 2 Trade Filters JSON Fallback (Category Slugs)</span>
              </button>

              {filtersPasteOpen && (
                <div
                  data-testid="manual-filters-fallback-panel"
                  className="mt-2.5 space-y-2.5 rounded-md bg-[#0e0e13] border border-[#22222c] p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-[#9c9990]">
                      Sync exact live category slugs (e.g. Patch 1.0 Traps) from official <code className="font-mono">/api/trade2/data/filters</code> JSON.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={OFFICIAL_TRADE_FILTERS_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-[#e0b455] hover:underline whitespace-nowrap"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Open Official PoE 2 Trade Filters JSON</span>
                      </a>
                      <input
                        ref={filtersFileInputRef}
                        type="file"
                        accept=".json,application/json,text/plain"
                        onChange={handleFiltersFileUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => filtersFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] bg-[#1a1a23] border border-[#2f2f3c] text-[#d4d1c8] hover:bg-[#232330] cursor-pointer whitespace-nowrap"
                      >
                        <Upload className="w-3 h-3" />
                        <span>Upload .json</span>
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={3}
                    data-testid="manual-trade-filters-textarea"
                    value={manualFiltersText}
                    onChange={(e) => setManualFiltersText(e.target.value)}
                    aria-label="Paste Official PoE 2 Trade Filters JSON"
                    placeholder='Paste raw JSON from https://www.pathofexile.com/api/trade2/data/filters...'
                    className="w-full p-2 text-xs font-mono rounded bg-[#0a0a0e] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5e5c56] focus:border-[#c89b3c] focus:outline-none"
                  />

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      data-testid="manual-trade-filters-save-btn"
                      disabled={isProcessingFilters}
                      onClick={handleProcessManualFilters}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-[#262633] border border-[#c89b3c]/60 text-[#f0e6cc] hover:bg-[#c89b3c] hover:text-[#0c0c0e] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isProcessingFilters ? 'Processing...' : 'Process & Save'}</span>
                    </button>
                    {manualFiltersText.length > 0 && (
                      <span className="text-[11px] font-mono text-[#9c9990]">
                        {(manualFiltersText.length / 1024).toFixed(1)} KB pasted
                      </span>
                    )}
                  </div>

                  {manualFiltersFeedback && (
                    <div
                      className={`rounded p-2 text-xs flex items-start gap-2 border ${
                        manualFiltersFeedback.type === 'success'
                          ? 'bg-[#11261e] border-[#245943] text-[#bbf7d0]'
                          : 'bg-[#2a1414] border-[#6e2b2b] text-[#fecaca]'
                      }`}
                    >
                      {manualFiltersFeedback.type === 'success' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#34d399]" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#f87171]" />
                      )}
                      <span>{manualFiltersFeedback.message}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Collapsible Patch-Proof Leagues JSON Paste Fallback */}
            <div className="pt-2 border-t border-[#20202b]">
              <button
                type="button"
                onClick={() => setLeaguesPasteOpen((prev) => !prev)}
                aria-expanded={leaguesPasteOpen}
                className="flex items-center gap-1.5 text-xs text-[#b7b4aa] hover:text-[#e5d8b8] cursor-pointer"
              >
                {leaguesPasteOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-[#c89b3c]" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-[#c89b3c]" />
                )}
                <span>Manual PoE 2 Leagues JSON Fallback (Optional)</span>
              </button>

              {leaguesPasteOpen && (
                <div className="mt-2.5 space-y-2.5 rounded-md bg-[#0e0e13] border border-[#22222c] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-[#9c9990]">
                      Paste JSON from the official Trade leagues endpoint if automatic refresh is blocked by CORS.
                    </p>
                    <a
                      href={POE2_TRADE_LEAGUES_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-[#e0b455] hover:underline whitespace-nowrap"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Open Official Leagues JSON</span>
                    </a>
                  </div>

                  <textarea
                    rows={3}
                    value={manualLeaguesText}
                    onChange={(e) => setManualLeaguesText(e.target.value)}
                    aria-label="Paste Official PoE 2 Trade Leagues JSON"
                    placeholder='Paste raw JSON from https://www.pathofexile.com/api/trade2/data/leagues...'
                    className="w-full p-2 text-xs font-mono rounded bg-[#0a0a0e] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5e5c56] focus:border-[#c89b3c] focus:outline-none"
                  />

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleImportManualLeagues}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-[#262633] border border-[#c89b3c]/60 text-[#f0e6cc] hover:bg-[#c89b3c] hover:text-[#0c0c0e] transition-colors cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Import Leagues</span>
                    </button>
                  </div>

                  {manualLeaguesFeedback && (
                    <div
                      className={`rounded p-2 text-xs flex items-start gap-2 border ${
                        manualLeaguesFeedback.type === 'success'
                          ? 'bg-[#11261e] border-[#245943] text-[#bbf7d0]'
                          : 'bg-[#2a1414] border-[#6e2b2b] text-[#fecaca]'
                      }`}
                    >
                      {manualLeaguesFeedback.type === 'success' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#34d399]" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#f87171]" />
                      )}
                      <span>{manualLeaguesFeedback.message}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
