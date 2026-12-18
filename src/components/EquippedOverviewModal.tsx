import React, { useEffect, useMemo, useState } from 'react';
import {
  ClipboardPaste,
  ExternalLink,
  Eye,
  FolderOpen,
  Pin,
  Shield,
  Sparkles,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import {
  POE2_CATEGORIES,
  getCategoryById,
  getDefenseSubtypeShortLabel,
} from '../data/categories';
import {
  CategorySlugOverrides,
  CustomEssenceMod,
  ManualStatMappings,
  ModDatabase,
  PresetFolder,
  SavedPreset,
  UniqueItemRecord,
  VmaxOverrides,
} from '../types/poe2';
import {
  EquippedOverviewSortMode,
  PinnedItemEvaluation,
  buildUpgradePlus10TradeUrl,
  evaluatePinnedItemAgainstPreset,
  isPresetPinnable,
  isUniqueSavedPreset,
  sortEquippedOverviewRows,
} from '../utils/equippedEvaluator';
import { getDescendantFolderIds } from '../utils/folderTree';
import { replaceTradeUrlLeague } from '../utils/tradeUrlBuilder';
import { formatNumberCompact } from '../utils/weightCalculator';

interface EquippedOverviewModalProps {
  isOpen: boolean;
  presets: SavedPreset[];
  folders: PresetFolder[];
  activePresetId: string | null;
  activeLeague: string;
  database: ModDatabase;
  customMods: CustomEssenceMod[];
  manualMappings: ManualStatMappings;
  vmaxOverrides: VmaxOverrides;
  categorySlugOverrides?: CategorySlugOverrides;
  uniqueNameIndex?: Map<string, UniqueItemRecord>;
  basePinnedEvaluations: Map<string, PinnedItemEvaluation>;
  presetTradeUrlById?: Map<string, string>;
  onClose: () => void;
  onLoadPreset: (preset: SavedPreset) => void;
  onInspectPinnedItem: (preset: SavedPreset) => void;
  onPasteAndPin: (preset: SavedPreset) => void;
  onUnpinItem: (presetId: string) => void;
}

const ALL_FOLDERS_KEY = '__all__';
const UNFILED_FOLDER_KEY = '__unfiled__';

const SORT_OPTIONS: Array<{ id: EquippedOverviewSortMode; label: string }> = [
  { id: 'weakest_overall', label: 'Weakest Overall' },
  { id: 'lowest_wsum', label: 'Lowest W.Sum %' },
  { id: 'lowest_holistic', label: 'Lowest Holistic %' },
  { id: 'folder_order', label: 'Folder Order' },
];

function getPctTextColor(pct: number | null): string {
  if (pct === null) return 'text-[#6e6b64]';
  if (pct >= 80) return 'text-[#34d399]';
  if (pct >= 60) return 'text-[#f0c76b]';
  return 'text-[#f87171]';
}

function getPctBarColor(pct: number | null): string {
  if (pct === null) return 'bg-[#2a2a36]';
  if (pct >= 80) return 'bg-[#10b981]';
  if (pct >= 60) return 'bg-[#d4a33d]';
  return 'bg-[#ef4444]';
}

function formatHolisticMetricValue(evalData: PinnedItemEvaluation): string {
  if (!evalData.hasHolistic || evalData.holisticStatsDetail.length === 0) return '—';
  if (evalData.holisticStatsDetail.length === 1) {
    const s = evalData.holisticStatsDetail[0];
    return `${formatNumberCompact(Math.round(s.itemValue))} ${s.shortLabel}`;
  }
  return evalData.holisticStatsDetail
    .map((s) => `${formatNumberCompact(Math.round(s.itemValue))} ${s.shortLabel}`)
    .join(' / ');
}

export const EquippedOverviewModal: React.FC<EquippedOverviewModalProps> = ({
  isOpen,
  presets,
  folders,
  activePresetId,
  activeLeague,
  database,
  customMods,
  manualMappings,
  vmaxOverrides,
  categorySlugOverrides = {},
  uniqueNameIndex,
  basePinnedEvaluations,
  presetTradeUrlById,
  onClose,
  onLoadPreset,
  onInspectPinnedItem,
  onPasteAndPin,
  onUnpinItem,
}) => {
  const [selectedFolderKey, setSelectedFolderKey] = useState<string>(ALL_FOLDERS_KEY);
  const [sortMode, setSortMode] = useState<EquippedOverviewSortMode>('weakest_overall');
  const [includeSocketedRunes, setIncludeSocketedRunes] = useState<boolean>(false);

  const pinnablePresets = useMemo(() => presets.filter(isPresetPinnable), [presets]);
  const folderById = useMemo(
    () => new Map(folders.map((f) => [f.id, f])),
    [folders]
  );

  // Build ordered flat folder list with indentation depth for the <select>
  const orderedFolderOptions = useMemo(() => {
    const childrenByParent = new Map<string | null, PresetFolder[]>();
    for (const f of folders) {
      const parentKey = f.parentId && folderById.has(f.parentId) ? f.parentId : null;
      const list = childrenByParent.get(parentKey) ?? [];
      list.push(f);
      childrenByParent.set(parentKey, list);
    }
    for (const list of childrenByParent.values()) {
      list.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
    }

    const result: Array<{ id: string; name: string; depth: number; pinnedCount: number; totalCount: number }> = [];
    const visit = (parentId: string | null, depth: number) => {
      const children = childrenByParent.get(parentId) ?? [];
      for (const f of children) {
        const descendants = getDescendantFolderIds(f.id, folders);
        const scopeIds = new Set<string>([f.id, ...descendants]);
        let pinnedCount = 0;
        let totalCount = 0;
        for (const p of pinnablePresets) {
          if (p.folderId && scopeIds.has(p.folderId)) {
            totalCount += 1;
            if (p.pinnedItem) pinnedCount += 1;
          }
        }
        result.push({ id: f.id, name: f.name, depth, pinnedCount, totalCount });
        visit(f.id, depth + 1);
      }
    };
    visit(null, 0);
    return result;
  }, [folders, folderById, pinnablePresets]);

  const unfiledStats = useMemo(() => {
    let total = 0;
    let pinned = 0;
    for (const p of pinnablePresets) {
      if (!p.folderId || !folderById.has(p.folderId)) {
        total += 1;
        if (p.pinnedItem) pinned += 1;
      }
    }
    return { total, pinned };
  }, [pinnablePresets, folderById]);

  // Default folder filter when opening modal: active preset's folder -> first folder with pinned items -> All Folders
  useEffect(() => {
    if (!isOpen) return;
    setSortMode('weakest_overall');
    setIncludeSocketedRunes(false);

    const activePreset = activePresetId
      ? pinnablePresets.find((p) => p.id === activePresetId) ?? null
      : null;

    if (activePreset) {
      if (activePreset.folderId && folderById.has(activePreset.folderId)) {
        setSelectedFolderKey(activePreset.folderId);
        return;
      }
    }

    const firstPinnedFolder = orderedFolderOptions.find((f) => f.pinnedCount > 0);
    if (firstPinnedFolder) {
      setSelectedFolderKey(firstPinnedFolder.id);
      return;
    }

    setSelectedFolderKey(ALL_FOLDERS_KEY);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Escape closes modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Presets matching the selected folder filter (preserving natural sidebar order)
  const scopedPresets = useMemo(() => {
    let list: SavedPreset[];
    if (selectedFolderKey === ALL_FOLDERS_KEY) {
      list = pinnablePresets;
    } else if (selectedFolderKey === UNFILED_FOLDER_KEY) {
      list = pinnablePresets.filter((p) => !p.folderId || !folderById.has(p.folderId));
    } else {
      const descendants = getDescendantFolderIds(selectedFolderKey, folders);
      const scopeIds = new Set<string>([selectedFolderKey, ...descendants]);
      list = pinnablePresets.filter((p) => Boolean(p.folderId && scopeIds.has(p.folderId)));
    }
    return [...list].sort(
      (a, b) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER)
    );
  }, [selectedFolderKey, pinnablePresets, folderById, folders]);

  // Reuse App's memoized 0-rune evaluations when includeSocketedRunes === false;
  // only re-evaluate scoped pinned presets when user toggles `Include Socketed Runes`.
  const evaluationsByPresetId = useMemo(() => {
    if (!includeSocketedRunes) {
      return basePinnedEvaluations;
    }
    const map = new Map<string, PinnedItemEvaluation>();
    for (const p of scopedPresets) {
      if (!p.pinnedItem?.rawText) continue;
      map.set(
        p.id,
        evaluatePinnedItemAgainstPreset(p.pinnedItem.rawText, p, database, {
          includeSocketedRunes: true,
          customMods,
          manualMappings,
          vmaxOverrides,
          uniqueNameIndex,
        })
      );
    }
    return map;
  }, [
    includeSocketedRunes,
    basePinnedEvaluations,
    scopedPresets,
    database,
    customMods,
    manualMappings,
    vmaxOverrides,
    uniqueNameIndex,
  ]);

  const sortedRows = useMemo(() => {
    const rawRows = scopedPresets.map((preset, idx) => ({
      preset,
      evaluation: preset.pinnedItem ? evaluationsByPresetId.get(preset.id) ?? null : null,
      folderOrderIndex: idx,
    }));
    return sortEquippedOverviewRows(rawRows, sortMode);
  }, [scopedPresets, evaluationsByPresetId, sortMode]);

  // Precompute non-destructive +10% Upgrade Trade URLs for pinned rows currently displayed
  const upgradePlus10UrlByPresetId = useMemo(() => {
    const map = new Map<string, string>();
    if (!isOpen) return map;
    for (const row of sortedRows) {
      if (!row.evaluation) continue;
      const result = buildUpgradePlus10TradeUrl(row.preset, row.evaluation, database, {
        league: activeLeague,
        customMods,
        manualMappings,
        vmaxOverrides,
        categorySlugOverrides,
        uniqueNameIndex,
      });
      map.set(row.preset.id, result.url);
    }
    return map;
  }, [
    isOpen,
    sortedRows,
    database,
    activeLeague,
    customMods,
    manualMappings,
    vmaxOverrides,
    categorySlugOverrides,
    uniqueNameIndex,
  ]);

  // Summary strip stats
  const summaryStats = useMemo(() => {
    const totalPresets = sortedRows.length;
    let pinnedCount = 0;
    let wSumTotal = 0;
    let wSumCount = 0;
    let holTotal = 0;
    let holCount = 0;
    let bottleneck: { name: string; pct: number } | null = null;
    let anySocketedRunes = false;

    for (const row of sortedRows) {
      const ev = row.evaluation;
      if (!ev) continue;
      pinnedCount += 1;
      if (ev.socketedRuneCount > 0) anySocketedRunes = true;
      if (ev.weightedPerfectionPct !== null) {
        wSumTotal += ev.weightedPerfectionPct;
        wSumCount += 1;
      }
      if (ev.holisticPerfectionPct !== null) {
        holTotal += ev.holisticPerfectionPct;
        holCount += 1;
      }
      if (ev.combinedPct !== null) {
        if (!bottleneck || ev.combinedPct < bottleneck.pct) {
          bottleneck = { name: row.preset.name, pct: ev.combinedPct };
        }
      }
    }

    return {
      totalPresets,
      pinnedCount,
      avgWsumPct: wSumCount > 0 ? Math.round((wSumTotal / wSumCount) * 10) / 10 : null,
      avgHolisticPct: holCount > 0 ? Math.round((holTotal / holCount) * 10) / 10 : null,
      bottleneck,
      anySocketedRunes,
    };
  }, [sortedRows]);

  if (!isOpen) return null;

  const activeCategories =
    database.categories && database.categories.length > 0 ? database.categories : POE2_CATEGORIES;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="equipped-overview-title"
      data-testid="equipped-overview-modal"
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-lg border border-[#323241] bg-[#14141a] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#24242f] shrink-0">
          <div className="flex items-center gap-2.5">
            <Shield className="w-4 h-4 text-[#c89b3c]" />
            <div>
              <h2 id="equipped-overview-title" className="text-sm font-semibold text-[#f0e6cc]">
                Equipped Overview — Upgrade Radar
              </h2>
              <p className="text-[11px] text-[#8f8c84]">
                Inspect all pinned gear against your saved presets to spot your weakest upgrade slot at a glance.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Equipped Overview"
            className="p-1.5 rounded text-[#8f8c84] hover:text-[#ecebe6] hover:bg-[#1e1e28] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Top Control Bar: Folder Filter + Sort Pills + Rune Toggle */}
        <div className="px-5 py-2.5 border-b border-[#22222d] bg-[#111117] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5">
              <FolderOpen className="w-3.5 h-3.5 text-[#c89b3c] shrink-0" />
              <select
                aria-label="Filter by folder"
                data-testid="equipped-folder-filter"
                value={selectedFolderKey}
                onChange={(e) => setSelectedFolderKey(e.target.value)}
                className="px-2 py-1 rounded bg-[#0c0c10] border border-[#323242] text-xs text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none cursor-pointer max-w-[230px]"
              >
                <option value={ALL_FOLDERS_KEY}>
                  All Folders ({pinnablePresets.filter((p) => p.pinnedItem).length}/{pinnablePresets.length})
                </option>
                {orderedFolderOptions.map((f) => (
                  <option key={f.id} value={f.id}>
                    {'\u00A0'.repeat(f.depth * 3)}
                    {f.depth > 0 ? '└ ' : ''}
                    {f.name} ({f.pinnedCount}/{f.totalCount})
                  </option>
                ))}
                {unfiledStats.total > 0 && (
                  <option value={UNFILED_FOLDER_KEY}>
                    Unfiled / Root ({unfiledStats.pinned}/{unfiledStats.total})
                  </option>
                )}
              </select>
            </div>

            {/* Sort Pills */}
            <div
              className="inline-flex items-center rounded bg-[#0c0c10] border border-[#282836] p-0.5"
              role="group"
              aria-label="Sort equipped presets"
            >
              {SORT_OPTIONS.map((opt) => {
                const active = sortMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`equipped-sort-${opt.id}`}
                    aria-pressed={active}
                    onClick={() => setSortMode(opt.id)}
                    className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#c89b3c]/25 text-[#f5e7c1] border border-[#c89b3c]/60'
                        : 'text-[#8f8c84] hover:text-[#ecebe6] border border-transparent'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rune Evaluation Toggle */}
          <div
            className="inline-flex items-center rounded bg-[#0c0c10] border border-[#282836] p-0.5"
            role="group"
            aria-label="Rune evaluation mode"
          >
            <button
              type="button"
              data-testid="equipped-runes-off-btn"
              aria-pressed={!includeSocketedRunes}
              onClick={() => setIncludeSocketedRunes(false)}
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                !includeSocketedRunes
                  ? 'bg-[#1c1c26] text-[#f0e6cc] border border-[#3e3e52]'
                  : 'text-[#85827a] hover:text-[#d6d3ca] border border-transparent'
              }`}
              title="Normalize all items to 20% Quality, 0 Runes (clean apples-to-apples Trade comparison)"
            >
              20% Q, 0 Runes
            </button>
            <button
              type="button"
              data-testid="equipped-runes-on-btn"
              aria-pressed={includeSocketedRunes}
              onClick={() => setIncludeSocketedRunes(true)}
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                includeSocketedRunes
                  ? 'bg-[#1a2638] text-[#93c5fd] border border-[#3b6ca8]'
                  : 'text-[#85827a] hover:text-[#d6d3ca] border border-transparent'
              }`}
              title="Keep actual socketed runes on pinned items while normalizing Quality to 20%"
            >
              Include Socketed Runes
            </button>
          </div>
        </div>

        {/* Summary Strip (1 compact row) */}
        <div
          data-testid="equipped-summary-strip"
          className="px-5 py-2 border-b border-[#22222d] bg-[#101016] flex flex-wrap items-center justify-between gap-x-5 gap-y-1 text-xs shrink-0"
        >
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span className="inline-flex items-center gap-1.5 text-[#a8a49a]">
              <Pin className="w-3.5 h-3.5 text-[#c89b3c]" />
              <span>Pinned:</span>
              <span
                data-testid="equipped-summary-pinned-count"
                className="font-mono font-semibold text-[#ecebe6] tabular-nums"
              >
                {summaryStats.pinnedCount} / {summaryStats.totalPresets}
              </span>
              <span className="text-[#78756e]">presets</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-[#a8a49a]">
              <span>Avg W.Sum:</span>
              <span
                data-testid="equipped-summary-avg-wsum"
                className={`font-mono font-semibold tabular-nums ${getPctTextColor(summaryStats.avgWsumPct)}`}
              >
                {summaryStats.avgWsumPct !== null ? `${summaryStats.avgWsumPct.toFixed(1)}%` : '—'}
              </span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-[#a8a49a]">
              <span>Avg Holistic:</span>
              <span
                data-testid="equipped-summary-avg-holistic"
                className={`font-mono font-semibold tabular-nums ${getPctTextColor(summaryStats.avgHolisticPct)}`}
              >
                {summaryStats.avgHolisticPct !== null
                  ? `${summaryStats.avgHolisticPct.toFixed(1)}%`
                  : '—'}
              </span>
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5 text-[#a8a49a]">
            <TrendingUp className="w-3.5 h-3.5 text-[#f59e0b]" />
            <span>Biggest Bottleneck:</span>
            {summaryStats.bottleneck ? (
              <span
                data-testid="equipped-summary-bottleneck"
                className={`font-semibold ${getPctTextColor(summaryStats.bottleneck.pct)}`}
              >
                {summaryStats.bottleneck.name}{' '}
                <span className="font-mono tabular-nums">
                  ({summaryStats.bottleneck.pct.toFixed(1)}%)
                </span>
              </span>
            ) : (
              <span className="text-[#6e6b64] font-mono">—</span>
            )}
          </div>
        </div>

        {/* Gear Table Body */}
        <div className="flex-1 overflow-y-auto px-5 py-3">
          {sortedRows.length === 0 ? (
            <div className="rounded-md border border-[#272733] bg-[#0f0f15] py-10 px-4 text-center space-y-2">
              <p className="text-xs text-[#b7b4aa]">
                No saved Rare or Unique presets found in this folder.
              </p>
              <p className="text-[11px] text-[#7a7870]">
                Save a Rare or Unique preset in the sidebar, then paste your equipped item via{' '}
                <span className="font-mono text-[#e0b455]">Paste PoE 2 Item (Ctrl+C)</span> to pin it.
              </p>
            </div>
          ) : (
            <div className="rounded-md border border-[#272733] bg-[#0f0f15] overflow-hidden">
              <table className="w-full text-left border-collapse text-xs" data-testid="equipped-overview-table">
                <thead>
                  <tr className="border-b border-[#22222d] bg-[#14141c] text-[10.5px] uppercase tracking-wider text-[#8f8c84]">
                    <th className="py-2 px-3 font-semibold">Preset / Slot</th>
                    <th className="py-2 px-2.5 font-semibold">Equipped Item</th>
                    <th className="py-2 px-2.5 font-semibold w-[142px]">W.Sum %</th>
                    <th className="py-2 px-2.5 font-semibold w-[148px]">Holistic %</th>
                    <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1c1c26]">
                  {sortedRows.map(({ preset, evaluation }) => {
                    const isUnique = isUniqueSavedPreset(preset);
                    const cat = getCategoryById(preset.categoryId, activeCategories);
                    const slotLabel = isUnique
                      ? 'Unique'
                      : cat?.label ?? preset.categoryId;
                    const defLabel =
                      !isUnique && preset.defenseSubtype && preset.defenseSubtype !== 'all'
                        ? getDefenseSubtypeShortLabel(preset.defenseSubtype)
                        : null;
                    const liveTradeUrl =
                      presetTradeUrlById?.get(preset.id) ??
                      (preset.tradeUrl
                        ? replaceTradeUrlLeague(preset.tradeUrl, activeLeague)
                        : null);
                    const upgrade10Url = upgradePlus10UrlByPresetId.get(preset.id) ?? null;

                    return (
                      <tr
                        key={preset.id}
                        data-testid={`equipped-row-${preset.id}`}
                        className="hover:bg-[#15151f] transition-colors"
                      >
                        {/* 1. Preset / Slot */}
                        <td className="py-2.5 px-3 align-middle">
                          <div className="font-semibold text-[#ecebe6] leading-snug truncate max-w-[195px]" title={preset.name}>
                            {preset.name}
                          </div>
                          <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                            {isUnique ? (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9.5px] font-semibold bg-[#291a0e] border border-[#6e3f18] text-[#f09348]">
                                <Sparkles className="w-2.5 h-2.5" />
                                <span>Unique</span>
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.2 rounded text-[9.5px] font-medium bg-[#1b1b26] border border-[#2d2d3d] text-[#b8b4aa]">
                                {slotLabel}
                              </span>
                            )}
                            {defLabel && (
                              <span className="px-1 py-0.2 rounded text-[9.5px] font-mono bg-[#171722] border border-[#2a2a38] text-[#9c9990]">
                                {defLabel}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* 2. Equipped Item */}
                        <td className="py-2.5 px-2.5 align-middle">
                          {evaluation ? (
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`font-medium truncate max-w-[175px] ${
                                    evaluation.itemSummary.isUnique
                                      ? 'text-[#f09348]'
                                      : 'text-[#f2d06b]'
                                  }`}
                                  title={evaluation.itemSummary.name}
                                >
                                  {evaluation.itemSummary.name}
                                </span>
                                {evaluation.socketedRuneCount > 0 && (
                                  <span
                                    title={`${evaluation.socketedRuneCount} socketed ${evaluation.socketedRuneCount === 1 ? 'rune' : 'runes'}`}
                                    className="px-1 py-0.2 rounded text-[9px] font-mono bg-[#182233] border border-[#2d4266] text-[#93c5fd] shrink-0"
                                  >
                                    {evaluation.socketedRuneCount}R
                                  </span>
                                )}
                              </div>
                              <div className="text-[10.5px] text-[#8f8c84] truncate max-w-[195px]">
                                {evaluation.itemSummary.baseType}
                                {evaluation.itemSummary.ilvl !== null
                                  ? ` · ilvl ${evaluation.itemSummary.ilvl}`
                                  : ''}
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] text-[#66645e] italic">Not pinned</span>
                              <button
                                type="button"
                                data-testid={`equipped-paste-pin-${preset.id}`}
                                onClick={() => onPasteAndPin(preset)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-medium bg-[#1d1c15] border border-[#5e4a1f] text-[#e8c675] hover:border-[#c89b3c] hover:bg-[#2a2415] transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <ClipboardPaste className="w-3 h-3" />
                                <span>Paste &amp; Pin</span>
                              </button>
                            </div>
                          )}
                        </td>

                        {/* 3. W.Sum % */}
                        <td className="py-2.5 px-2.5 align-middle">
                          {evaluation && evaluation.hasWeighted && evaluation.weightedPerfectionPct !== null ? (
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-1.5 font-mono tabular-nums">
                                <span className={`font-semibold text-[11.5px] ${getPctTextColor(evaluation.weightedPerfectionPct)}`}>
                                  {evaluation.weightedPerfectionPct.toFixed(1)}%
                                </span>
                                <span
                                  title={evaluation.weightedPasses ? 'Passes preset Min threshold' : 'Below preset Min threshold'}
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    evaluation.weightedPasses ? 'bg-[#10b981]' : 'bg-[#ef4444]'
                                  }`}
                                />
                              </div>
                              <div className="w-full h-1.5 rounded-full bg-[#1e1e29] overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${getPctBarColor(evaluation.weightedPerfectionPct)}`}
                                  style={{
                                    width: `${Math.max(0, Math.min(100, evaluation.weightedPerfectionPct))}%`,
                                  }}
                                />
                              </div>
                              <div className="text-[10px] font-mono text-[#7f7d75] tabular-nums">
                                {formatNumberCompact(evaluation.weightedScore)} /{' '}
                                {formatNumberCompact(evaluation.weightedMax)} pts
                              </div>
                            </div>
                          ) : (
                            <span className="text-[#5a5852] font-mono">—</span>
                          )}
                        </td>

                        {/* 4. Holistic % */}
                        <td className="py-2.5 px-2.5 align-middle">
                          {evaluation && evaluation.hasHolistic && evaluation.holisticPerfectionPct !== null ? (
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-1.5 font-mono tabular-nums">
                                <span className={`font-semibold text-[11.5px] ${getPctTextColor(evaluation.holisticPerfectionPct)}`}>
                                  {evaluation.holisticPerfectionPct.toFixed(1)}%
                                </span>
                                <span
                                  title={evaluation.holisticPasses ? 'Passes Holistic floor' : 'Below Holistic floor'}
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    evaluation.holisticPasses ? 'bg-[#10b981]' : 'bg-[#ef4444]'
                                  }`}
                                />
                              </div>
                              <div className="w-full h-1.5 rounded-full bg-[#1e1e29] overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${getPctBarColor(evaluation.holisticPerfectionPct)}`}
                                  style={{
                                    width: `${Math.max(0, Math.min(100, evaluation.holisticPerfectionPct))}%`,
                                  }}
                                />
                              </div>
                              <div className="text-[10px] font-mono text-[#9c9990] tabular-nums truncate">
                                {formatHolisticMetricValue(evaluation)}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[#5a5852] font-mono">—</span>
                          )}
                        </td>

                        {/* 5. Actions */}
                        <td className="py-2.5 px-3 align-middle text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              data-testid={`equipped-load-${preset.id}`}
                              onClick={() => {
                                onLoadPreset(preset);
                                onClose();
                              }}
                              title="Load this preset into the editor"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10.5px] font-medium bg-[#1a1a24] border border-[#2f2f3f] text-[#dcd9d0] hover:border-[#c89b3c]/70 hover:text-[#f5e7c1] transition-colors cursor-pointer"
                            >
                              <Upload className="w-3 h-3" />
                              <span>Load</span>
                            </button>

                            {evaluation && (
                              <button
                                type="button"
                                data-testid={`equipped-inspect-${preset.id}`}
                                onClick={() => onInspectPinnedItem(preset)}
                                title="Inspect pinned item in Paste PoE 2 Item modal"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10.5px] font-medium bg-[#1a1a24] border border-[#2f2f3f] text-[#c5c1b8] hover:border-[#c89b3c]/70 hover:text-[#f5e7c1] transition-colors cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>Inspect</span>
                              </button>
                            )}

                            {liveTradeUrl && (
                              <a
                                href={liveTradeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-testid={`equipped-trade-${preset.id}`}
                                title="Open saved preset search on PoE 2 Trade"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10.5px] font-medium bg-[#1a1a24] border border-[#2f2f3f] text-[#c5c1b8] hover:border-[#c89b3c]/70 hover:text-[#f5e7c1] transition-colors"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Trade</span>
                              </a>
                            )}

                            {evaluation && upgrade10Url && (
                              <a
                                href={upgrade10Url}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-testid={`equipped-upgrade-10-${preset.id}`}
                                title="Open non-destructive PoE 2 Trade search for an item ≥ +10% stronger than your pinned item"
                                className="inline-flex items-center gap-0.5 px-2 py-1 rounded text-[10.5px] font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] transition-colors"
                              >
                                <span>+10%</span>
                              </a>
                            )}

                            {evaluation && (
                              <button
                                type="button"
                                data-testid={`equipped-unpin-${preset.id}`}
                                onClick={() => onUnpinItem(preset.id)}
                                title="Unpin item from this preset"
                                aria-label={`Unpin item from ${preset.name}`}
                                className="p-1 rounded text-[#78756e] hover:text-[#f87171] hover:bg-[#241619] transition-colors cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-2.5 border-t border-[#24242f] bg-[#111116] flex items-center justify-between text-[11px] text-[#7f7d75] shrink-0">
          <span>
            {includeSocketedRunes
              ? 'Evaluating at 20% Quality with actual socketed runes included.'
              : 'Evaluating all gear normalized to 20% Quality, 0 Runes for apples-to-apples Trade comparison.'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded text-xs font-medium bg-[#1c1c25] border border-[#2f2f3d] text-[#c5c1b8] hover:text-[#ecebe6] hover:border-[#424255] cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
