import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  ExternalLink,
  FileSearch,
  RefreshCw,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import { ManualStatMappings, ModDatabase, RepoeFilesDiagnostics } from '../types/poe2';
import { loadDatabaseFromIndexedDB } from '../utils/indexedDb';
import {
  fetchPob2EssenceLua,
  fetchRepoeEssences,
  fetchRepoeStatTranslations,
  fetchTradeStatsMirror,
} from '../utils/repoeFetcher';
import { parseRepoeToDatabase } from '../utils/repoeParser';
import { parseTradeStatsJson, remapAllCategoryMods } from '../utils/statMatcher';
import {
  DEFAULT_POB2_ESSENCE_URL,
  DEFAULT_REPOE_URL,
  DEFAULT_TRADE_STATS_MIRROR_URL,
  loadSourceUrls,
  saveSourceUrls,
} from '../utils/presetsStorage';
import {
  POE2_TRADE_LEAGUES_URL,
  fetchActivePoe2Leagues,
  parseLeaguesPayload,
} from '../utils/leagues';

interface UpdateDatabaseModalProps {
  isOpen: boolean;
  database: ModDatabase;
  manualMappings: ManualStatMappings;
  onClose: () => void;
  onDatabaseUpdated: (newDb: ModDatabase) => Promise<void>;
  onLeaguesUpdated?: (leagues: string[], sourceLabel: string) => void;
  onResetToStarter: () => Promise<void>;
}

interface FetchStepStatus {
  label: string;
  state: 'idle' | 'loading' | 'done' | 'warning' | 'error';
  detail?: string;
}

export const UpdateDatabaseModal: React.FC<UpdateDatabaseModalProps> = ({
  isOpen,
  database,
  manualMappings,
  onClose,
  onDatabaseUpdated,
  onLeaguesUpdated,
  onResetToStarter,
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

  // Plan B Manual Fallback Trade Stats Import state
  const [manualStatsText, setManualStatsText] = useState('');
  const [isProcessingManual, setIsProcessingManual] = useState(false);
  const [manualFeedback, setManualFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Manual Leagues JSON paste fallback state
  const [leaguesPasteOpen, setLeaguesPasteOpen] = useState(false);
  const [manualLeaguesText, setManualLeaguesText] = useState('');
  const [manualLeaguesFeedback, setManualLeaguesFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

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

    const initialSteps: FetchStepStatus[] = [
      { label: 'Fetch base_items.min.json (RePoE)', state: 'loading' },
      { label: 'Fetch mods.min.json (RePoE)', state: 'idle' },
      { label: 'Auto-detect & fetch stat translations (RePoE)', state: 'idle' },
      { label: 'Fetch Essence mappings (PoB2 Essence.lua)', state: 'idle' },
      { label: 'Fetch PoE 2 Trade Stat IDs (Mirror)', state: 'idle' },
      { label: 'Fetch active PoE 2 Trade leagues', state: 'idle' },
      { label: 'Index equipment pools & save to IndexedDB', state: 'idle' },
    ];
    setSteps(initialSteps);

    const warnings: string[] = [];

    try {
      // 1. base_items.min.json
      const baseItemsRes = await fetch(`${normalizedBase}base_items.min.json`);
      if (!baseItemsRes.ok) {
        throw new Error(
          `RePoE base_items.min.json returned HTTP ${baseItemsRes.status}. Verify the RePoE Base URL or check your network connection.`
        );
      }
      const baseItems = await baseItemsRes.json();
      updateStep(0, { state: 'done', detail: `${Object.keys(baseItems).length.toLocaleString()} items` });

      // 2. mods.min.json
      updateStep(1, { state: 'loading' });
      const modsRes = await fetch(`${normalizedBase}mods.min.json`);
      if (!modsRes.ok) {
        throw new Error(
          `RePoE mods.min.json returned HTTP ${modsRes.status}. Verify the RePoE Base URL.`
        );
      }
      const mods = await modsRes.json();
      updateStep(1, { state: 'done', detail: `${Object.keys(mods).length.toLocaleString()} mods` });

      // 3. Self-healing stat translations (never aborts on 404)
      updateStep(2, { state: 'loading' });
      const transResult = await fetchRepoeStatTranslations(normalizedBase);
      if (transResult.translations.length > 0) {
        updateStep(2, {
          state: 'done',
          detail: `${transResult.translations.length.toLocaleString()} templates (${transResult.sourceLabel})`,
        });
      } else {
        updateStep(2, { state: 'warning', detail: 'Fallback labels used' });
        if (transResult.warning) {
          warnings.push(transResult.warning);
        }
      }

      // 4. Fetch PoB2 Essence.lua (non-fatal) + inspect RePoE root diagnostics in parallel
      updateStep(3, { state: 'loading' });
      const [pob2Result, repoeEssencesResult] = await Promise.all([
        fetchPob2EssenceLua(pob2EssenceUrl),
        fetchRepoeEssences(normalizedBase),
      ]);

      if (pob2Result.essences) {
        updateStep(3, {
          state: 'done',
          detail: `${pob2Result.totalEssencesParsed.toLocaleString()} essences (${pob2Result.branchUsed ?? 'PoB2'})`,
        });
      } else if (repoeEssencesResult.essences) {
        updateStep(3, {
          state: 'done',
          detail: `${Object.keys(repoeEssencesResult.essences).length.toLocaleString()} essences (RePoE fallback)`,
        });
        if (pob2Result.warning) warnings.push(pob2Result.warning);
      } else {
        updateStep(3, { state: 'warning', detail: 'Unavailable — use Custom/Paste' });
        if (pob2Result.warning) warnings.push(pob2Result.warning);
      }

      // 5. Auto-discover & fetch Exiled Exchange 2 Trade Stats Mirror (master/main + GitHub Trees API fallback)
      updateStep(4, { state: 'loading' });
      let tradeStats = database.tradeStats;
      let emptyPrefixStatId = database.emptyPrefixStatId;
      let emptySuffixStatId = database.emptySuffixStatId;
      let tradeSourceLabel = 'Existing cached Trade stats';

      const mirrorResult = await fetchTradeStatsMirror(tradeStatsUrl);
      if (mirrorResult.parsed) {
        tradeStats = mirrorResult.parsed.entries;
        emptyPrefixStatId = mirrorResult.parsed.emptyPrefixStatId ?? emptyPrefixStatId;
        emptySuffixStatId = mirrorResult.parsed.emptySuffixStatId ?? emptySuffixStatId;
        tradeSourceLabel = mirrorResult.sourceLabel ?? tradeStatsUrl.trim();
        updateStep(4, {
          state: 'done',
          detail: `${tradeStats.length.toLocaleString()} stats`,
        });
      } else {
        updateStep(4, { state: 'warning', detail: 'Skipped — use Plan B' });
        if (mirrorResult.warning) {
          warnings.push(mirrorResult.warning);
        }
      }

      // 6. Auto-fetch active PoE 2 trade leagues (non-fatal if blocked by CORS)
      updateStep(5, { state: 'loading' });
      const leaguesResult = await fetchActivePoe2Leagues();
      if (leaguesResult.leagues && leaguesResult.leagues.length > 0) {
        onLeaguesUpdated?.(
          leaguesResult.leagues,
          leaguesResult.sourceLabel ?? 'PoE 2 API'
        );
        updateStep(5, {
          state: 'done',
          detail: `${leaguesResult.leagues.length} leagues (${leaguesResult.leagues[0]})`,
        });
      } else {
        updateStep(5, { state: 'warning', detail: 'Cached list kept (CORS)' });
        if (leaguesResult.warning) {
          warnings.push(leaguesResult.warning);
        }
      }

      // 7. Parse & Save to IndexedDB (ALWAYS runs once base_items + mods succeed)
      updateStep(6, { state: 'loading' });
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
        repoeDiagnostics: repoeEssencesResult.diagnostics,
        tradeStats,
        manualMappings,
        emptyPrefixStatId,
        emptySuffixStatId,
        repoeBaseUrl: normalizedBase,
        tradeStatsSource: tradeSourceLabel,
      });

      if (newDb.repoeDiagnostics) {
        setDiagnostics(newDb.repoeDiagnostics);
      }
      const pob2Diag = newDb.repoeDiagnostics?.pob2Essence;
      if (pob2Result.essences && pob2Diag) {
        updateStep(3, {
          state: 'done',
          detail: `${pob2Diag.totalEssencesParsed.toLocaleString()} essences · ${pob2Diag.resolvedModCount.toLocaleString()} resolved`,
        });
      }

      await onDatabaseUpdated(newDb);

      const totalMods = Object.values(newDb.modsByCategory).reduce((acc, arr) => acc + arr.length, 0);
      const matchedMods = Object.values(newDb.modsByCategory).reduce(
        (acc, arr) => acc + arr.filter((m) => Boolean(m.tradeStatId)).length,
        0
      );
      updateStep(6, {
        state: 'done',
        detail: `${totalMods.toLocaleString()} mods across ${newDb.categories.length} categories`,
      });

      setWarningMessages(warnings);
      setSuccessMessage(
        `Saved Full RePoE Database to IndexedDB: ${totalMods.toLocaleString()} equipment mods across ${newDb.categories.length} categories (${matchedMods.toLocaleString()} matched to Trade Stat IDs).`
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

  const handleProcessManualStats = async () => {
    setManualFeedback(null);
    if (!manualStatsText.trim()) {
      setManualFeedback({
        type: 'error',
        message: 'Paste the raw JSON from pathofexile.com/api/trade2/data/stats or upload a .json file first.',
      });
      return;
    }

    setIsProcessingManual(true);
    try {
      const parsed = parseTradeStatsJson(manualStatsText);
      // Always load the latest full RePoE database from IndexedDB so Plan B re-maps the full dataset
      const storedDb = await loadDatabaseFromIndexedDB();
      const targetDb = storedDb ?? database;
      const remapped = remapAllCategoryMods(targetDb.modsByCategory, parsed.entries, manualMappings);

      const updatedDb: ModDatabase = {
        ...targetDb,
        updatedAt: new Date().toISOString(),
        tradeStatsSource: 'Manual Official Trade API Import',
        tradeStats: parsed.entries,
        modsByCategory: remapped.modsByCategory,
        emptyPrefixStatId: parsed.emptyPrefixStatId ?? targetDb.emptyPrefixStatId,
        emptySuffixStatId: parsed.emptySuffixStatId ?? targetDb.emptySuffixStatId,
      };

      await onDatabaseUpdated(updatedDb);
      const dbLabel =
        updatedDb.source === 'repoe' ? 'Full RePoE Database' : 'Starter Demo Database';
      setManualFeedback({
        type: 'success',
        message: `Re-mapped ${dbLabel} in IndexedDB: imported ${parsed.entries.length.toLocaleString()} official PoE 2 Trade stats and matched ${remapped.matchedCount.toLocaleString()} / ${remapped.totalCount.toLocaleString()} mods.`,
      });
      setManualStatsText('');
    } catch (err) {
      setManualFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Could not parse the pasted Trade stats JSON.',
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

  const handleImportManualLeagues = () => {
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

  const totalIndexedMods = Object.values(database.modsByCategory).reduce(
    (sum, arr) => sum + arr.length,
    0
  );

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
                {totalIndexedMods.toLocaleString()} mods · {database.tradeStats.length.toLocaleString()} trade stats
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
                    setSuccessMessage('Restored built-in Starter Demo dataset.');
                    setWarningMessages([]);
                    setErrorMessage(null);
                    setDiagnostics(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs text-[#b7b4aa] bg-[#1a1a22] border border-[#2c2c38] hover:text-[#ecebe6] cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset to Starter Demo</span>
                </button>
              )}
            </div>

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
            {(diagnostics ?? database.repoeDiagnostics) && (() => {
              const diag = diagnostics ?? database.repoeDiagnostics!;
              const pob2 = diag.pob2Essence;
              const hasPob2Resolved = Boolean(pob2 && pob2.totalEssencesParsed > 0);
              return (
                <div className="rounded-md bg-[#0e0e13] border border-[#22222c] overflow-hidden">
                  <button
                    type="button"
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
                  </button>

                  {diagnosticsOpen && (
                    <div className="px-3 pb-3 pt-2 border-t border-[#1e1e28] text-[11px] text-[#9c9990] space-y-1.5">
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
                  2. Manual / Fallback Trade Stats Import (Patch-Proof Plan B)
                </h3>
                <p className="text-xs text-[#9c9990] mt-0.5">
                  Official PoE Trade API blocks browser CORS. Open the stats endpoint, press{' '}
                  <kbd className="px-1 py-0.5 rounded bg-[#1d1d26] border border-[#303040] font-mono text-[10px]">Ctrl+A</kbd>,{' '}
                  <kbd className="px-1 py-0.5 rounded bg-[#1d1d26] border border-[#303040] font-mono text-[10px]">Ctrl+C</kbd>,
                  and paste below — or upload a saved <code className="font-mono">.json</code> file.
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
                Paste Official PoE 2 Trade Stats JSON
              </label>
              <textarea
                id="manual-trade-stats-textarea"
                rows={5}
                value={manualStatsText}
                onChange={(e) => setManualStatsText(e.target.value)}
                placeholder='Paste raw JSON from https://www.pathofexile.com/api/trade2/data/stats here... e.g. {"result":[{"id":"explicit","entries":[...]}]}'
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
