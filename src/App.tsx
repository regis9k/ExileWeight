import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Database,
  ExternalLink,
  FileSpreadsheet,
  HelpCircle,
  Layers,
  PanelLeft,
  RefreshCw,
  Search,
  Share2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  CATEGORY_GROUP_LABELS,
  DEFENSE_SUBTYPES,
  POE2_CATEGORIES,
  getCategoryAffixCaps,
  hasBaseTypeTagFiltering,
  hasCategoryPseudoMods,
  isCategoryEligibleForMetaPreset,
  isTimeLostJewelCategory,
  isWaystoneCategory,
} from './data/categories';
import { createStarterDatabase } from './data/starterDataset';
import {
  AppItemMode,
  BackupPayload,
  CategorySlugOverrides,
  ConcreteDefenseSubtype,
  CountGroupMins,
  CustomEssenceMod,
  CustomModMode,
  DatabaseUpdateDiff,
  DefenseSubtype,
  FolderColorId,
  FolderIconId,
  HolisticTargetState,
  ItemCategoryMeta,
  ManualStatMappings,
  MetaAutoHolisticArmour,
  MetaAutoHolisticWeapon,
  ModDatabase,
  ModDefinition,
  ParetoSweepState,
  PresetFolder,
  QuickTradeFilters,
  ResistTunerProfile,
  SavedCustomConfig,
  SavedMetaPresetConfig,
  SavedPreset,
  SavedUniqueConfig,
  SelectedMetaModConfig,
  SelectedModConfig,
  SelectedUniqueStatConfig,
  ThresholdSettings,
  TradeStatEntry,
  TradeStatGroup,
  UniqueItemRecord,
  UniqueStatLine,
  VmaxOverrides,
} from './types/poe2';
import {
  AUTO_FETCH_STEP_LABELS,
  databaseNeedsBaseTypesMigration,
  isDatabaseStale,
  runFullDatabaseAutoFetch,
} from './utils/databaseAutoUpdater';
import {
  canCreateSubfolder,
  deleteFolderWithStrategy,
  duplicatePresetInList,
  expandFolderAndAncestors,
  extractFolderSubtreeForExport,
  FolderDropTarget,
  getChildFolders,
  getPresetsInFolder,
  moveFolder,
  movePreset,
  PresetDropTarget,
} from './utils/folderTree';
import {
  clearDatabaseFromIndexedDB,
  loadDatabaseFromIndexedDB,
  saveDatabaseToIndexedDB,
} from './utils/indexedDb';
import {
  StoredLeagueState,
  addCustomLeagueToState,
  applyFetchedLeagues,
  buildLeagueDropdownOptions,
  detectNewChallengeLeague,
  fetchActivePoe2Leagues,
  loadInitialSelectedLeague,
  loadLeagueState,
  saveLeagueState,
} from './utils/leagues';
import {
  formatDatabaseUpdateDiffSummary,
  hydrateMetaPresetAgainstDb,
  hydrateRarePresetAgainstDb,
  hydrateUniquePresetAgainstDb,
} from './utils/presetHydration';
import {
  DEFAULT_MAX_ILVL,
  DEFAULT_QUICK_FILTERS,
  DEFAULT_THRESHOLD_SETTINGS,
  clearAllManualMappings,
  createBackupPayload,
  isWelcomeGuideDismissed,
  loadCategorySlugOverrides,
  loadCustomMods,
  loadInitialFoldersAndPresets,
  loadManualMappings,
  loadSourceUrls,
  loadVmaxOverrides,
  mergeCategoryModsWithCustom,
  mergeImportedBackup,
  normalizePresetNote,
  normalizeQuickTradeFilters,
  normalizeSavedSelectedMods,
  parseBackupJson,
  saveCategorySlugOverrides,
  saveCustomMods,
  saveFolders,
  saveLeague,
  saveManualMappings,
  savePresets,
  saveVmaxOverrides,
  setWelcomeGuideDismissed,
  subscribeStorageWarnings,
} from './utils/presetsStorage';
import { parseLocaleDecimal } from './utils/numberInput';
import {
  DEFAULT_PARETO_SWEEP_STATE,
  ParetoBand,
  ParetoEquipField,
  generateParetoBands,
  normalizeParetoSweepState,
  shouldTriggerGlobalEnterSearch,
} from './utils/paretoSweepEngine';
import {
  getActiveCountGroups,
  getNextModConstraintState,
  normalizeCountGroupMins,
  resolveModConstraintMode,
} from './utils/modConstraintMode';
import {
  buildAllPseudoMods,
  buildPseudoModRequiredConstraint,
  expandPseudoModFilters,
  getActivePseudoCoverage,
  getConflictingPseudoKinds,
  isModCoveredByPseudo,
  resolvePseudoModStatIds,
} from './utils/pseudoResistances';
import {
  RESIST_ELEMENTS,
  ResistTunerResult,
  applyResistTunerToSelectedMods,
  loadResistTunerProfile,
  saveResistTunerProfile,
} from './utils/resistTuner';
import {
  SharedSetupState,
  decodeSharedSetupFromHash,
  encodeSharedSetupToHash,
  resolveSelectedModsForCategory,
} from './utils/shareSetup';
import {
  ResolvedTradeStatResult,
  getInflatingRuneStatsForHolisticMode,
  getOrBuildStatLookupIndex,
  getPreferredPoolTypesForMod,
  getPrimaryRepoeStatKey,
  getPseudoManualMappingKey,
  getRepoeManualMappingKey,
  isAllowedTradeStatIdForPool,
  remapAllCategoryMods,
  resolveModTradeStat,
} from './utils/statMatcher';
import { estimateWeightedSumTier } from './utils/tierEstimator';
import {
  filterBaseItemsForCategory,
  isNormalRareDroppableBase,
} from './utils/repoeParser';
import {
  appendTradeOverlayHash,
  buildCustomTradeOverlayContext,
  buildRareTradeOverlayContext,
  buildUniqueTradeOverlayContext,
} from './utils/tradeOverlayContext';
import {
  CountFilterEntry,
  CountStatGroupInput,
  NotFilterEntry,
  RequiredFilterEntry,
  WeightedFilterEntry,
  buildTradePayload,
  buildTradeUrl,
  deriveMaxIlvlFromCharLevel,
  resolveModifiersCountStatId,
} from './utils/tradeUrlBuilder';
import {
  calculateFinalWeight,
  calculateSignedModWeight,
  calculateWeightedSumThreshold,
  computeModRollSummary,
  getModBaseAffinityBadges,
  isModEligibleForBaseType,
  isModEligibleForDefense,
  parseWaystoneMinScore,
} from './utils/weightCalculator';
import {
  ItemLoadPlan,
  ParsedPoe2Item,
  looksLikePoe2ItemText,
} from './utils/itemClipboardParser';
import {
  DEFAULT_HOLISTIC_TARGET,
  EquipmentFilterField,
  adaptHolisticModeForContext,
  adaptSortOptionForContext,
  applyHolisticEquipmentOverrides,
  calculateHolisticTarget,
  getEffectiveDefenseStats,
  normalizeHolisticTarget,
} from './utils/holisticEngine';
import { calculateUniqueDeltaWeights } from './utils/uniqueMath';
import {
  UniqueLoadPlan,
  looksLikePoe2UniqueText,
} from './utils/uniqueClipboardParser';
import {
  ResolvedUniqueStatTradeResult,
  buildBaseTypeCategoryMap,
  buildCategoryBaseModLookup,
  buildUniqueNameIndex,
  deduplicateUniqueLinesByTradeId,
  getActiveUniqueBaseType,
  getActiveUniqueLines,
  getUniqueStatMappingKey,
  normalizeUniqueNameKey,
  resolveUniqueCategory,
  resolveUniqueStatTradeId,
} from './utils/uniqueParser';
import {
  CustomDatabaseSearchItem,
  buildCustomDatabaseSearchIndex,
  calculateCustomSummary,
  cloneRareToCustomConfig,
  cloneUniqueToCustomConfig,
  createCustomRowId,
  createDefaultCustomConfig,
  extractTradeStatGroup,
  normalizeSavedCustomConfig,
} from './utils/customModeEngine';
import { generateDefaultPresetMeta } from './utils/presetMetaGenerator';
import {
  ALL_CONCRETE_DEFENSE_BASES,
  DEFAULT_META_CORE_CATEGORIES,
  AggregatedMetaModPool,
  aggregateMetaModPool,
  computeMetaSlotCoverage,
  formatDefenseBasesSummary,
  isAllDefenseBasesSelected,
  projectMetaPresetToSlot,
} from './utils/metaPresetEngine';
import { AddCustomModModal } from './components/AddCustomModModal';
import { AppFooter } from './components/AppFooter';
import { BaseTypeDropdown } from './components/BaseTypeDropdown';
import { BulkPasteEssenceModal } from './components/BulkPasteEssenceModal';
import { CustomWorkspace } from './components/CustomWorkspace';
import { EquippedOverviewModal } from './components/EquippedOverviewModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  PinnedItemEvaluation,
  evaluatePinnedItemAgainstPreset,
  isPresetPinnable,
  resolveSavedPresetTradeUrl,
} from './utils/equippedEvaluator';
import { HolisticTargetBar } from './components/HolisticTargetBar';
import { ImportBackupModal } from './components/ImportBackupModal';
import { MetaPresetSidebar } from './components/MetaPresetSidebar';
import { MetaPresetTextModal } from './components/MetaPresetTextModal';
import { MetaTopRow1Controls, MetaTopSubRows } from './components/MetaTopControls';
import { MetaWorkspace } from './components/MetaWorkspace';
import {
  MetaPresetAiPromptContext,
  MetaPresetImportResult,
  buildMetaDisabledScopeLookup,
} from './utils/metaPresetTextCodec';
import { ModListSections } from './components/ModListSections';
import { PasteItemModal } from './components/PasteItemModal';
import { PresetsSidebar } from './components/PresetsSidebar';
import { PresetModalMode, SavePresetModal } from './components/SavePresetModal';
import { CustomPresetTextModal } from './components/CustomPresetTextModal';
import { CustomPresetImportResult } from './utils/customPresetTextCodec';
import { RarePresetTextModal } from './components/RarePresetTextModal';
import {
  RarePresetImportResult,
  buildRarePresetExportPool,
} from './utils/rarePresetTextCodec';
import { ResistTunerModal } from './components/ResistTunerModal';
import { ResolvedSelectedMod, SelectedModsStrip } from './components/SelectedModsStrip';
import { StatIdMapperModal } from './components/StatIdMapperModal';
import { TradeFiltersPanel } from './components/TradeFiltersPanel';
import { UniquePresetTextModal } from './components/UniquePresetTextModal';
import {
  UniquePresetImportResult,
  buildUniquePresetExportPool,
} from './utils/uniquePresetTextCodec';
import { UniqueSelectorDropdown } from './components/UniqueSelectorDropdown';
import { UniqueWorkspace } from './components/UniqueWorkspace';
import { UpdateDatabaseModal } from './components/UpdateDatabaseModal';
import { TradeOverlayModal } from './components/TradeOverlayModal';
import { WelcomeGuideModal } from './components/WelcomeGuideModal';

function formatUpdatedTimestamp(iso: string | null): string {
  if (!iso) return 'Built-in sample';
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function buildCategoryModsSnapshot(
  db: ModDatabase,
  targetCategoryId: string,
  targetDefenseSubtype: DefenseSubtype,
  targetMaxIlvl: number,
  allCustomMods: CustomEssenceMod[],
  selectedIdSet?: Set<string>,
  targetBaseType?: string
): ModDefinition[] {
  const catMeta =
    db.categories.find((c) => c.id === targetCategoryId) ??
    POE2_CATEGORIES.find((c) => c.id === targetCategoryId);
  const raw = db.modsByCategory[targetCategoryId] ?? [];
  const defenseFiltered = catMeta?.hasDefenseSubtypes
    ? raw.filter((m) => isModEligibleForDefense(m, targetDefenseSubtype))
    : raw;
  const catBases = db.basesByCategory?.[targetCategoryId] ?? [];
  const filteredDbMods =
    catMeta && hasBaseTypeTagFiltering(catMeta) && targetBaseType
      ? defenseFiltered.filter((m) => isModEligibleForBaseType(m, targetBaseType, catBases))
      : defenseFiltered;
  const pseudoMods = buildAllPseudoMods({
    categoryId: targetCategoryId,
    categoryMods: filteredDbMods,
    categoryBaseItems: db.basesByCategory?.[targetCategoryId],
    maxIlvl: targetMaxIlvl,
    tradeStats: db.tradeStats,
    statIndex: getOrBuildStatLookupIndex(db.tradeStats),
  });
  const baseWithPseudo = pseudoMods.length > 0 ? [...pseudoMods, ...filteredDbMods] : filteredDbMods;
  const categoryCustomList = allCustomMods.filter((cm) => cm.categoryId === targetCategoryId);
  if (categoryCustomList.length === 0) return baseWithPseudo;
  return mergeCategoryModsWithCustom(baseWithPseudo, categoryCustomList, selectedIdSet);
}

export default function App() {
  // Atomic initial bootstrap so first-visit starter preset seeding runs cleanly once
  const [initialBootstrap] = useState(() => {
    const loadedLeagues = loadLeagueState();
    const initialLeague = loadInitialSelectedLeague(loadedLeagues);
    const initialStorage = loadInitialFoldersAndPresets(initialLeague);
    return {
      loadedLeagues,
      initialLeague,
      ...initialStorage,
    };
  });

  // Core Database State (IndexedDB backed, defaults immediately to Starter Demo)
  const [database, setDatabase] = useState<ModDatabase>(() => createStarterDatabase());
  const [dbHydrated, setDbHydrated] = useState(false);
  const [autoFetchState, setAutoFetchState] = useState<{
    status: 'idle' | 'loading' | 'error';
    stepLabel: string;
    stepProgress: string;
    errorMessage: string | null;
  }>({
    status: 'idle',
    stepLabel: '',
    stepProgress: '',
    errorMessage: null,
  });

  const [manualMappings, setManualMappings] = useState<ManualStatMappings>(() =>
    loadManualMappings()
  );
  const [customMods, setCustomMods] = useState<CustomEssenceMod[]>(() => loadCustomMods());
  const [vmaxOverrides, setVmaxOverrides] = useState<VmaxOverrides>(() => loadVmaxOverrides());
  const [categorySlugOverrides, setCategorySlugOverrides] = useState<CategorySlugOverrides>(() =>
    loadCategorySlugOverrides()
  );

  // Active PoE 2 Trade Leagues State (cached + custom leagues persisted in localStorage)
  const [leagueState, setLeagueState] = useState<StoredLeagueState>(
    () => initialBootstrap.loadedLeagues
  );
  const [isRefreshingLeagues, setIsRefreshingLeagues] = useState(false);
  const [leagueFeedback, setLeagueFeedback] = useState<{
    type: 'success' | 'warning';
    message: string;
  } | null>(null);

  // Mode Switcher (`Rare / Craft` | `Unique`) — preserves separate working states when toggling
  const [itemMode, setItemMode] = useState<AppItemMode>('rare');

  // Rare / Craft Mode State
  const [categoryId, setCategoryId] = useState<string>('armour.gloves');
  const [defenseSubtype, setDefenseSubtype] = useState<DefenseSubtype>('str');
  const [baseType, setBaseType] = useState<string>('');
  const [maxIlvl, setMaxIlvl] = useState<number>(DEFAULT_MAX_ILVL);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedMods, setSelectedMods] = useState<SelectedModConfig[]>([]);
  const [countGroupMins, setCountGroupMins] = useState<CountGroupMins>({});
  const [thresholdSettings, setThresholdSettings] = useState<ThresholdSettings>(
    DEFAULT_THRESHOLD_SETTINGS
  );
  const [holisticTarget, setHolisticTarget] = useState<HolisticTargetState>(
    DEFAULT_HOLISTIC_TARGET
  );
  const [paretoSweep, setParetoSweep] = useState<ParetoSweepState>(
    DEFAULT_PARETO_SWEEP_STATE
  );
  const [paretoOpenedIndices, setParetoOpenedIndices] = useState<Set<number>>(
    () => new Set()
  );
  const [quickFilters, setQuickFilters] = useState<QuickTradeFilters>(() => ({
    ...DEFAULT_QUICK_FILTERS,
    league: initialBootstrap.initialLeague,
  }));

  // Unique Items Mode State (isolated from Rare / Craft working state)
  const [customDay1Uniques, setCustomDay1Uniques] = useState<UniqueItemRecord[]>([]);
  const [selectedUniqueId, setSelectedUniqueId] = useState<string>('');
  const [selectedUniqueVariant, setSelectedUniqueVariant] = useState<number>(1);
  const [selectedUniqueStats, setSelectedUniqueStats] = useState<SelectedUniqueStatConfig[]>([]);
  const [uniqueVaalMods, setUniqueVaalMods] = useState<SelectedModConfig[]>([]);
  const [uniqueVaalCountGroupMins, setUniqueVaalCountGroupMins] = useState<CountGroupMins>({});
  const [uniquePerfectionPct, setUniquePerfectionPct] = useState<number>(80);
  const [uniqueManualMinOverride, setUniqueManualMinOverride] = useState<string>('');
  const [uniqueIsMinCleared, setUniqueIsMinCleared] = useState<boolean>(false);
  const [uniqueTargetMatchedMods, setUniqueTargetMatchedMods] = useState<number>(4);
  const [uniqueQuickFilters, setUniqueQuickFilters] = useState<QuickTradeFilters>(() => ({
    ...DEFAULT_QUICK_FILTERS,
    league: initialBootstrap.initialLeague,
    rarity: 'unique',
  }));
  const uniqueNameIndexRef = useRef<Map<string, UniqueItemRecord>>(new Map());

  // Meta-Preset (Build Mod Pool) Mode State (isolated from Rare / Craft & Unique working state)
  const [metaGearScopeCategories, setMetaGearScopeCategories] = useState<string[]>(() => [
    ...DEFAULT_META_CORE_CATEGORIES,
  ]);
  const [metaDefenseBases, setMetaDefenseBases] = useState<ConcreteDefenseSubtype[]>(() => [
    ...ALL_CONCRETE_DEFENSE_BASES,
  ]);
  const [metaMaxIlvl, setMetaMaxIlvl] = useState<number>(DEFAULT_MAX_ILVL);
  const [metaSearchQuery, setMetaSearchQuery] = useState<string>('');
  const [metaAutoHolisticArmour, setMetaAutoHolisticArmour] =
    useState<MetaAutoHolisticArmour>('off');
  const [metaAutoHolisticWeapon, setMetaAutoHolisticWeapon] =
    useState<MetaAutoHolisticWeapon>('off');
  const [metaSelectedMods, setMetaSelectedMods] = useState<SelectedMetaModConfig[]>([]);
  const [metaEssenceExclusiveOnly, setMetaEssenceExclusiveOnly] = useState<boolean>(false);
  const [activeMetaPresetName, setActiveMetaPresetName] = useState<string | null>(null);
  const aggregatedMetaPoolRef = useRef<AggregatedMetaModPool | null>(null);

  // Custom Mode State (isolated from Rare / Craft, Unique & Meta-Preset working states)
  const [customConfig, setCustomConfig] = useState<SavedCustomConfig>(() =>
    createDefaultCustomConfig()
  );
  const [customQuickFilters, setCustomQuickFilters] = useState<QuickTradeFilters>(() => ({
    ...DEFAULT_QUICK_FILTERS,
    league: initialBootstrap.initialLeague,
  }));

  // Presets & Folders State
  const [folders, setFolders] = useState<PresetFolder[]>(() => initialBootstrap.folders);
  const [presets, setPresets] = useState<SavedPreset[]>(() => initialBootstrap.presets);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [backupStatus, setBackupStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Shared Setup Banner & Toast State
  const [pendingSharedSetup, setPendingSharedSetup] = useState<SharedSetupState | null>(() =>
    typeof window !== 'undefined' ? decodeSharedSetupFromHash(window.location.hash) : null
  );
  const [sharedSetupBannerVisible, setSharedSetupBannerVisible] = useState(false);
  const [shareToastMessage, setShareToastMessage] = useState<string | null>(null);
  const [hydrationWarningToast, setHydrationWarningToast] = useState<string | null>(null);
  const [dbUpdateDiffToast, setDbUpdateDiffToast] = useState<{
    headline: string;
    cachedNotes: string[];
    hasCachedFallbacks: boolean;
  } | null>(null);
  const [newLeaguePrompt, setNewLeaguePrompt] = useState<string | null>(null);
  const [copiedHeaderLink, setCopiedHeaderLink] = useState(false);
  const [sharedHeaderSetup, setSharedHeaderSetup] = useState(false);

  // Modals State
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [presetModalState, setPresetModalState] = useState<{
    mode: PresetModalMode;
    preset?: SavedPreset;
  } | null>(null);
  const [addCustomModModalOpen, setAddCustomModModalOpen] = useState(false);
  const [bulkPasteModalOpen, setBulkPasteModalOpen] = useState(false);
  const [pasteItemModalOpen, setPasteItemModalOpen] = useState(false);
  const [pasteItemInitialText, setPasteItemInitialText] = useState('');
  const [pastePreselectedPinPresetId, setPastePreselectedPinPresetId] = useState<string | null>(
    null
  );
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [equippedOverviewOpen, setEquippedOverviewOpen] = useState(false);
  const [metaTextModalOpen, setMetaTextModalOpen] = useState(false);
  const [rareTextModalOpen, setRareTextModalOpen] = useState(false);
  const [uniqueTextModalOpen, setUniqueTextModalOpen] = useState(false);
  const [customTextModalOpen, setCustomTextModalOpen] = useState(false);
  const [resistTunerProfile, setResistTunerProfile] = useState<ResistTunerProfile>(() =>
    loadResistTunerProfile()
  );
  const [resistTunerModalOpen, setResistTunerModalOpen] = useState(false);
  const [mappingMod, setMappingMod] = useState<ModDefinition | null>(null);
  const [pendingImportBackup, setPendingImportBackup] = useState<BackupPayload | null>(null);
  const [welcomeModalOpen, setWelcomeModalOpen] = useState<boolean>(
    () => !isWelcomeGuideDismissed()
  );
  const [welcomeOpenedManually, setWelcomeOpenedManually] = useState(false);
  const [tradeOverlayModalOpen, setTradeOverlayModalOpen] = useState(false);

  // Refs for fresh values inside async auto-fetch / hydration callbacks
  const databaseRef = useRef(database);
  databaseRef.current = database;
  const manualMappingsRef = useRef(manualMappings);
  manualMappingsRef.current = manualMappings;
  const customModsRef = useRef(customMods);
  customModsRef.current = customMods;
  const leagueStateRef = useRef(leagueState);
  leagueStateRef.current = leagueState;
  const quickFiltersRef = useRef(quickFilters);
  quickFiltersRef.current = quickFilters;
  const categoryIdRef = useRef(categoryId);
  categoryIdRef.current = categoryId;
  const defenseSubtypeRef = useRef(defenseSubtype);
  defenseSubtypeRef.current = defenseSubtype;
  const maxIlvlRef = useRef(maxIlvl);
  maxIlvlRef.current = maxIlvl;
  const selectedModsRef = useRef(selectedMods);
  selectedModsRef.current = selectedMods;
  const autoFetchInFlightRef = useRef(false);

  const runAutomaticDatabaseFetch = useCallback(
    async (baseDb?: ModDatabase, options?: { quiet?: boolean }) => {
      if (autoFetchInFlightRef.current) return;
      autoFetchInFlightRef.current = true;
      const quiet = Boolean(options?.quiet);
      const urls = loadSourceUrls();

      if (!quiet) {
        setAutoFetchState({
          status: 'loading',
          stepLabel: AUTO_FETCH_STEP_LABELS[0],
          stepProgress: `Step 1/${AUTO_FETCH_STEP_LABELS.length}`,
          errorMessage: null,
        });
      }

      try {
        const result = await runFullDatabaseAutoFetch({
          repoeUrl: urls.repoeUrl,
          tradeStatsUrl: urls.tradeStatsUrl,
          pob2EssenceUrl: urls.pob2EssenceUrl,
          existingDb: baseDb ?? databaseRef.current,
          manualMappings: manualMappingsRef.current,
          onStep: quiet
            ? undefined
            : (ev) => {
                const label = AUTO_FETCH_STEP_LABELS[ev.index] ?? 'Indexing PoE 2 mods';
                const progress = `Step ${ev.index + 1}/${AUTO_FETCH_STEP_LABELS.length}${
                  ev.detail ? ` · ${ev.detail}` : ''
                }`;
                setAutoFetchState((prev) =>
                  prev.status === 'loading'
                    ? { ...prev, stepLabel: label, stepProgress: progress }
                    : prev
                );
              },
        });

        const prevDb = databaseRef.current;
        const currentSelected = selectedModsRef.current;
        if (currentSelected.length > 0) {
          const oldSnapshot = buildCategoryModsSnapshot(
            prevDb,
            categoryIdRef.current,
            defenseSubtypeRef.current,
            maxIlvlRef.current,
            customModsRef.current
          );
          const oldById = new Map(oldSnapshot.map((m) => [m.id, m]));
          const newSnapshot = buildCategoryModsSnapshot(
            result.database,
            categoryIdRef.current,
            defenseSubtypeRef.current,
            maxIlvlRef.current,
            customModsRef.current
          );
          const prevStatIndex = getOrBuildStatLookupIndex(prevDb.tradeStats);
          const descriptors = currentSelected.map((sel) => {
            const oldMod = oldById.get(sel.modId);
            const resolvedConstraint = resolveModConstraintMode(sel);
            return {
              modId: sel.modId,
              multiplier: sel.multiplier,
              mode: resolvedConstraint.mode,
              countGroup: resolvedConstraint.countGroup,
              required: resolvedConstraint.mode === 'req',
              reqMin: sel.reqMin,
              tradeStatId: oldMod
                ? resolveModTradeStat(oldMod, prevStatIndex, manualMappingsRef.current).statId
                : undefined,
              pool: oldMod?.pool,
              affixType: oldMod?.affixType,
              text: oldMod?.text,
            };
          });
          setSelectedMods(
            resolveSelectedModsForCategory(descriptors, newSnapshot, manualMappingsRef.current)
          );
        }

        setDatabase(result.database);
        if (result.leaguesResult.leagues && result.leaguesResult.leagues.length > 0) {
          const detection = detectNewChallengeLeague(
            leagueStateRef.current.fetchedLeagues,
            result.leaguesResult.leagues,
            quickFiltersRef.current.league,
            leagueStateRef.current.customLeagues
          );
          const leagueRes = applyFetchedLeagues(
            leagueStateRef.current,
            quickFiltersRef.current.league,
            result.leaguesResult.leagues
          );
          setLeagueState(leagueRes.nextState);
          if (detection.previousLeagueMissing && detection.autoFallbackLeague) {
            setQuickFilters((prev) => ({ ...prev, league: detection.autoFallbackLeague! }));
            setUniqueQuickFilters((prev) => ({ ...prev, league: detection.autoFallbackLeague! }));
            setCustomQuickFilters((prev) => ({ ...prev, league: detection.autoFallbackLeague! }));
          } else if (detection.newTopLeague) {
            setNewLeaguePrompt(detection.newTopLeague);
          } else if (leagueRes.nextSelectedLeague !== quickFiltersRef.current.league) {
            setQuickFilters((prev) => ({ ...prev, league: leagueRes.nextSelectedLeague }));
            setUniqueQuickFilters((prev) => ({ ...prev, league: leagueRes.nextSelectedLeague }));
            setCustomQuickFilters((prev) => ({ ...prev, league: leagueRes.nextSelectedLeague }));
          }
        }

        if (!quiet) {
          setAutoFetchState({
            status: 'idle',
            stepLabel: '',
            stepProgress: '',
            errorMessage: null,
          });
        }
      } catch (err) {
        if (!quiet) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Could not download latest PoE 2 mod database (network or CORS error).';
          setAutoFetchState({
            status: 'error',
            stepLabel: '',
            stepProgress: '',
            errorMessage: msg,
          });
        }
      } finally {
        autoFetchInFlightRef.current = false;
        setDbHydrated(true);
      }
    },
    []
  );

  // Hydrate database from IndexedDB on mount; if empty (first visit), auto-fetch latest PoE 2 data
  useEffect(() => {
    let active = true;
    loadDatabaseFromIndexedDB()
      .then((storedDb) => {
        if (!active) return;
        if (storedDb) {
          setDatabase(storedDb);
          if (!storedDb.modsByCategory[categoryId] && storedDb.categories[0]) {
            setCategoryId(storedDb.categories[0].id);
          }
          setDbHydrated(true);
          // Smooth IndexedDB schema migration: quietly refresh RePoE in background if basesByCategory is missing
          if (databaseNeedsBaseTypesMigration(storedDb)) {
            void runAutomaticDatabaseFetch(storedDb, { quiet: true });
          } else {
            // Quietly refresh active PoE 2 leagues on startup without blocking UI
            void fetchActivePoe2Leagues().then((leaguesRes) => {
              if (!active) return;
              if (leaguesRes.leagues && leaguesRes.leagues.length > 0) {
                const merged = applyFetchedLeagues(
                  leagueStateRef.current,
                  quickFiltersRef.current.league,
                  leaguesRes.leagues
                );
                setLeagueState(merged.nextState);
                if (merged.nextSelectedLeague !== quickFiltersRef.current.league) {
                  setQuickFilters((prev) => ({
                    ...prev,
                    league: merged.nextSelectedLeague,
                  }));
                }
              }
            });
          }
        } else {
          void runAutomaticDatabaseFetch(databaseRef.current);
        }
      })
      .catch(() => {
        if (!active) return;
        void runAutomaticDatabaseFetch(databaseRef.current);
      });
    return () => {
      active = false;
    };
  }, [runAutomaticDatabaseFetch]);

  // Listen for `#s=...` hash changes so shared setup links hydrate dynamically
  useEffect(() => {
    const onHashChange = () => {
      const decoded = decodeSharedSetupFromHash(window.location.hash);
      if (decoded) {
        setPendingSharedSetup(decoded);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Global Ctrl+V shortcut: open Paste Item modal automatically when pasting a PoE 2 item outside inputs
  useEffect(() => {
    const onWindowPaste = (e: ClipboardEvent) => {
      const target = (e.target ?? document.activeElement) as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable ||
          Boolean(target.closest('[contenteditable="true"]'))
        ) {
          return;
        }
      }
      const text = e.clipboardData?.getData('text/plain') ?? '';
      if (!looksLikePoe2ItemText(text) && !looksLikePoe2UniqueText(text, uniqueNameIndexRef.current)) {
        return;
      }
      e.preventDefault();
      setPasteItemInitialText(text);
      setPasteItemModalOpen(true);
    };

    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
  }, []);

  // Apply pending shared setup once database hydration / first-visit auto-fetch finishes
  useEffect(() => {
    if (!dbHydrated || !pendingSharedSetup) return;

    if (pendingSharedSetup.itemMode === 'meta' && pendingSharedSetup.metaConfig) {
      const hydrated = hydrateMetaPresetAgainstDb({
        presetName: 'Shared Meta-Preset',
        metaConfig: pendingSharedSetup.metaConfig,
        database,
        customMods: customModsRef.current,
      });
      const cfg = hydrated.config;
      setItemMode('meta');
      setMetaGearScopeCategories(cfg.gearScopeCategories);
      setMetaDefenseBases(cfg.defenseBases);
      setMetaMaxIlvl(cfg.maxIlvl);
      setMetaAutoHolisticArmour(cfg.autoHolisticArmour);
      setMetaAutoHolisticWeapon(cfg.autoHolisticWeapon);
      setMetaSelectedMods(cfg.selectedMods);
      setMetaSearchQuery('');
      setActiveMetaPresetName(null);
      if (hydrated.warningMessage) {
        setHydrationWarningToast(hydrated.warningMessage);
      }
      setSharedSetupBannerVisible(true);
      setPendingSharedSetup(null);
      return;
    }

    if (pendingSharedSetup.itemMode === 'custom' && pendingSharedSetup.customConfig) {
      const normalizedCustom =
        normalizeSavedCustomConfig(pendingSharedSetup.customConfig) ?? createDefaultCustomConfig();
      setItemMode('custom');
      setCustomConfig(normalizedCustom);
      setCustomQuickFilters((prev) =>
        normalizeQuickTradeFilters({
          ...prev,
          ...pendingSharedSetup.filters,
          league: pendingSharedSetup.filters.league || prev.league,
        })
      );
      setSharedSetupBannerVisible(true);
      setPendingSharedSetup(null);
      return;
    }

    if (pendingSharedSetup.itemMode === 'unique' && pendingSharedSetup.uniqueConfig) {
      const cfg = pendingSharedSetup.uniqueConfig;
      const hydrated = hydrateUniquePresetAgainstDb({
        presetName: 'Shared Unique',
        uniqueConfig: {
          ...cfg,
          vaalMods: pendingSharedSetup.selectedMods,
        },
        database,
      });
      const resolvedUniqueId = hydrated.unique?.id ?? cfg.uniqueId;
      const targetCatId = hydrated.unique?.categoryId ?? pendingSharedSetup.categoryId;
      const isVariablePool = Boolean(hydrated.unique?.variableModPool);
      const vaalPool = (database.modsByCategory[targetCatId] ?? []).filter(
        (m) => m.pool === 'corrupted'
      );
      const resolvedVaal = resolveSelectedModsForCategory(
        hydrated.config.vaalMods ?? [],
        vaalPool,
        manualMappingsRef.current
      );
      setItemMode('unique');
      setSelectedUniqueId(resolvedUniqueId);
      setSelectedUniqueVariant(hydrated.config.variant);
      setSelectedUniqueStats(
        hydrated.config.selectedStats.map((st) => ({
          statLineId: st.statLineId,
          multiplier: st.multiplier,
          direction: st.direction,
          required: Boolean(st.required),
          ...(st.excluded ? { excluded: true } : {}),
          reqValue: st.reqValue ?? '',
        }))
      );
      setUniqueVaalMods(resolvedVaal);
      setUniqueVaalCountGroupMins(normalizeCountGroupMins(cfg.vaalCountGroupMins));
      setUniquePerfectionPct(cfg.perfectionPct);
      setUniqueManualMinOverride(cfg.manualMinOverride ?? '');
      setUniqueIsMinCleared(Boolean(cfg.isMinCleared));
      setUniqueTargetMatchedMods(
        typeof cfg.targetMatchedMods === 'number' && cfg.targetMatchedMods >= 1
          ? Math.min(hydrated.unique?.maxRolledMods ?? 4, Math.floor(cfg.targetMatchedMods))
          : hydrated.unique?.maxRolledMods ?? 4
      );
      setUniqueQuickFilters((prev) => {
        const merged = normalizeQuickTradeFilters({
          ...prev,
          ...pendingSharedSetup.filters,
          league: pendingSharedSetup.filters.league || prev.league,
          rarity: 'unique',
          openPrefix: false,
          openSuffix: false,
          ...(isVariablePool ? {} : { modifiersMin: '', modifiersMax: '' }),
        });
        return {
          ...merged,
          sort: adaptSortOptionForContext(merged.sort, targetCatId, 'all', database.categories),
        };
      });
      if (hydrated.warningMessage) {
        setHydrationWarningToast(hydrated.warningMessage);
      }
      setSharedSetupBannerVisible(true);
      setPendingSharedSetup(null);
      return;
    }

    const hydratedRare = hydrateRarePresetAgainstDb({
      presetName: 'Shared setup',
      categoryId: pendingSharedSetup.categoryId,
      defenseSubtype: pendingSharedSetup.defenseSubtype,
      baseType: pendingSharedSetup.baseType ?? '',
      maxIlvl: pendingSharedSetup.maxIlvl,
      selectedMods: pendingSharedSetup.selectedMods,
      database,
      customMods: customModsRef.current,
    });
    const targetCategory = hydratedRare.categoryId;

    const snapshotMods = buildCategoryModsSnapshot(
      database,
      targetCategory,
      hydratedRare.defenseSubtype,
      pendingSharedSetup.maxIlvl,
      customModsRef.current
    );

    const resolvedSelections = resolveSelectedModsForCategory(
      hydratedRare.selectedMods,
      snapshotMods,
      manualMappingsRef.current
    );

    const safeSharedBase =
      hydratedRare.baseType && isNormalRareDroppableBase({ name: hydratedRare.baseType })
        ? hydratedRare.baseType
        : '';
    setItemMode('rare');
    setCategoryId(targetCategory);
    setDefenseSubtype(hydratedRare.defenseSubtype);
    setBaseType(safeSharedBase);
    setMaxIlvl(pendingSharedSetup.maxIlvl);
    setSelectedMods(resolvedSelections);
    setCountGroupMins(normalizeCountGroupMins(pendingSharedSetup.countGroupMins));
    const sharedCaps = getCategoryAffixCaps(targetCategory, database.categories);
    setThresholdSettings({
      ...pendingSharedSetup.threshold,
      targetMatchedMods: Math.min(
        Math.max(1, pendingSharedSetup.threshold.targetMatchedMods),
        sharedCaps.maxExplicitMods
      ),
    });
    const restoredHolistic = normalizeHolisticTarget(pendingSharedSetup.holisticTarget);
    setHolisticTarget({
      ...restoredHolistic,
      mode: adaptHolisticModeForContext(
        restoredHolistic.mode,
        targetCategory,
        hydratedRare.defenseSubtype,
        false,
        database.categories
      ),
    });
    setParetoSweep(normalizeParetoSweepState(pendingSharedSetup.paretoSweep));
    setParetoOpenedIndices(new Set());
    setQuickFilters((prev) => {
      const merged = normalizeQuickTradeFilters({
        ...prev,
        ...pendingSharedSetup.filters,
        league: pendingSharedSetup.filters.league || prev.league,
      });
      return {
        ...merged,
        sort: adaptSortOptionForContext(
          merged.sort,
          targetCategory,
          hydratedRare.defenseSubtype,
          database.categories
        ),
      };
    });
    if (hydratedRare.warningMessage) {
      setHydrationWarningToast(hydratedRare.warningMessage);
    }
    setSearchQuery('');
    setSharedSetupBannerVisible(true);
    setPendingSharedSetup(null);
  }, [dbHydrated, pendingSharedSetup, database]);

  // Persist folders, presets, mappings, and league in localStorage
  useEffect(() => {
    saveFolders(folders);
  }, [folders]);

  useEffect(() => {
    savePresets(presets);
  }, [presets]);

  useEffect(() => {
    if (Object.keys(manualMappings).length === 0) {
      clearAllManualMappings();
    } else {
      saveManualMappings(manualMappings);
    }
  }, [manualMappings]);

  useEffect(() => {
    saveCustomMods(customMods);
  }, [customMods]);

  useEffect(() => {
    saveVmaxOverrides(vmaxOverrides);
  }, [vmaxOverrides]);

  useEffect(() => {
    saveCategorySlugOverrides(categorySlugOverrides);
  }, [categorySlugOverrides]);

  useEffect(() => {
    saveResistTunerProfile(resistTunerProfile);
  }, [resistTunerProfile]);

  useEffect(() => {
    return subscribeStorageWarnings((msg) => {
      setHydrationWarningToast(msg);
    });
  }, []);

  useEffect(() => {
    saveLeague(quickFilters.league);
  }, [quickFilters.league]);

  useEffect(() => {
    saveLeagueState(leagueState);
  }, [leagueState]);

  const availableLeagues = useMemo(
    () =>
      buildLeagueDropdownOptions(
        leagueState.fetchedLeagues,
        leagueState.customLeagues,
        quickFilters.league
      ),
    [leagueState, quickFilters.league]
  );

  // Active category metadata
  const activeCategory: ItemCategoryMeta = useMemo(() => {
    return (
      database.categories.find((c) => c.id === categoryId) ??
      POE2_CATEGORIES.find((c) => c.id === categoryId) ??
      database.categories[0] ??
      POE2_CATEGORIES[0]
    );
  }, [database.categories, categoryId]);

  // Sorted Base Type entries for active Item Category + Defense Base
  const availableBaseItems = useMemo(
    () =>
      filterBaseItemsForCategory(
        database.basesByCategory?.[activeCategory.id],
        activeCategory,
        defenseSubtype
      ),
    [database.basesByCategory, activeCategory, defenseSubtype]
  );

  // Count of non-duplicate saved custom/essence mods per category for dropdown counts
  const customModCountByCategory = useMemo(() => {
    const counts: Record<string, number> = {};
    const byCat = new Map<string, CustomEssenceMod[]>();
    for (const cm of customMods) {
      const list = byCat.get(cm.categoryId);
      if (list) list.push(cm);
      else byCat.set(cm.categoryId, [cm]);
    }
    for (const [catId, list] of byCat.entries()) {
      const dbMods = database.modsByCategory[catId] ?? [];
      const merged = mergeCategoryModsWithCustom(dbMods, list);
      counts[catId] = merged.length - dbMods.length;
    }
    return counts;
  }, [customMods, database.modsByCategory]);

  // O(1) lookup index over imported Trade stats (built ONCE whenever database.tradeStats changes)
  const statLookupIndex = useMemo(
    () => getOrBuildStatLookupIndex(database.tradeStats),
    [database.tradeStats]
  );

  // O(1) native PoE 2 Trade `# Modifiers` stat ID (e.g. pseudo.pseudo_number_of_affix_mods)
  const modifiersStatId = useMemo(
    () => resolveModifiersCountStatId(statLookupIndex),
    [statLookupIndex]
  );

  // Active category base items (computed ONCE per category/db change)
  const categoryBases = useMemo(
    () => database.basesByCategory?.[activeCategory.id] ?? [],
    [database.basesByCategory, activeCategory.id]
  );

  // 1. Category DB mods filtered by defense subtype & Base-Type RePoE tag eligibility (NEVER depends on selectedMods, search, or trade filters)
  const filteredDbMods = useMemo(() => {
    const raw = database.modsByCategory[activeCategory.id] ?? [];
    const defenseFiltered = activeCategory.hasDefenseSubtypes
      ? raw.filter((m) => isModEligibleForDefense(m, defenseSubtype))
      : raw;
    if (hasBaseTypeTagFiltering(activeCategory) && baseType) {
      return defenseFiltered.filter((m) =>
        isModEligibleForBaseType(m, baseType, categoryBases)
      );
    }
    return defenseFiltered;
  }, [database.modsByCategory, activeCategory, defenseSubtype, baseType, categoryBases]);

  // 2. Normalized Pseudo Mods (strictly independent of selectedMods, multipliers, reqFilters, and searchQuery)
  const pseudoMods = useMemo(
    () =>
      buildAllPseudoMods({
        categoryId: activeCategory.id,
        categoryMods: filteredDbMods,
        categoryBaseItems: database.basesByCategory?.[activeCategory.id],
        maxIlvl,
        tradeStats: database.tradeStats,
        statIndex: statLookupIndex,
      }),
    [
      activeCategory.id,
      filteredDbMods,
      database.basesByCategory,
      maxIlvl,
      database.tradeStats,
      statLookupIndex,
    ]
  );

  const baseWithPseudoMods = useMemo(
    () => (pseudoMods.length > 0 ? [...pseudoMods, ...filteredDbMods] : filteredDbMods),
    [pseudoMods, filteredDbMods]
  );

  const categoryCustomMods = useMemo(
    () => customMods.filter((cm) => cm.categoryId === activeCategory.id),
    [customMods, activeCategory.id]
  );

  // Stable primitive key of currently selected custom-mod IDs ONLY (remains '' when toggling any non-custom mod,
  // so categoryMods & resolvedTradeStatByModId NEVER rebuild on affix clicks!)
  const selectedCustomModIdsKey = useMemo(() => {
    if (categoryCustomMods.length === 0 || selectedMods.length === 0) return '';
    const customIdSet = new Set(categoryCustomMods.map((cm) => cm.id));
    const matched: string[] = [];
    for (const sel of selectedMods) {
      if (customIdSet.has(sel.modId)) matched.push(sel.modId);
    }
    if (matched.length === 0) return '';
    matched.sort();
    return matched.join('|');
  }, [categoryCustomMods, selectedMods]);

  // 3. Full active category mod pool (Base + Pseudo + Desecrated + Essence/Custom + Vaal)
  const categoryMods = useMemo(() => {
    if (categoryCustomMods.length === 0) return baseWithPseudoMods;
    const selectedIdSet = selectedCustomModIdsKey
      ? new Set(selectedCustomModIdsKey.split('|'))
      : undefined;
    return mergeCategoryModsWithCustom(baseWithPseudoMods, categoryCustomMods, selectedIdSet);
  }, [baseWithPseudoMods, categoryCustomMods, selectedCustomModIdsKey]);

  const totalPseudoAvailable = pseudoMods.length;

  // Compact Jewel base-affinity micro-badges (computed ONCE when viewing Any Base on tag-filtered categories, never on affix clicks)
  const baseAffinityBadgesByModId = useMemo(() => {
    if (!hasBaseTypeTagFiltering(activeCategory) || baseType || categoryBases.length === 0) {
      return undefined;
    }
    const map = new Map<string, string[]>();
    for (const mod of categoryMods) {
      if (mod.isPseudo) continue;
      const badges = getModBaseAffinityBadges(mod, categoryBases);
      if (badges.length > 0) {
        map.set(mod.id, badges);
      }
    }
    return map.size > 0 ? map : undefined;
  }, [activeCategory, baseType, categoryBases, categoryMods]);

  // Mods filtered by search input
  const visibleMods = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return categoryMods;
    return categoryMods.filter(
      (m) =>
        m.text.toLowerCase().includes(q) ||
        (m.poolLabel && m.poolLabel.toLowerCase().includes(q)) ||
        m.affixType.includes(q)
    );
  }, [categoryMods, searchQuery]);

  // Pre-resolved Trade Stat IDs for every mod in the active category (computed ONCE per category/db/override change,
  // NEVER re-run when clicking affixes or typing multipliers)
  const resolvedTradeStatByModId = useMemo(() => {
    const map = new Map<string, ResolvedTradeStatResult>();
    for (const mod of categoryMods) {
      map.set(mod.id, resolveModTradeStat(mod, statLookupIndex, manualMappings));
    }
    return map;
  }, [categoryMods, statLookupIndex, manualMappings]);

  // Lookup maps for O(1) rendering
  const selectedMap = useMemo(() => {
    const map = new Map<string, SelectedModConfig>();
    for (const item of selectedMods) {
      map.set(item.modId, item);
    }
    return map;
  }, [selectedMods]);

  const categoryModById = useMemo(() => {
    const map = new Map<string, ModDefinition>();
    for (const mod of categoryMods) {
      map.set(mod.id, mod);
    }
    return map;
  }, [categoryMods]);

  const categoryModByIdRef = useRef<Map<string, ModDefinition>>(categoryModById);
  categoryModByIdRef.current = categoryModById;
  const isWaystoneActive = isWaystoneCategory(activeCategory);
  const isWaystoneActiveRef = useRef<boolean>(isWaystoneActive);
  isWaystoneActiveRef.current = isWaystoneActive;

  // Resolved selected mods for current category & defense base (O(K) where K = selected mods count, ~1-10 items)
  const resolvedSelectedMods: ResolvedSelectedMod[] = useMemo(() => {
    const result: ResolvedSelectedMod[] = [];
    for (const sel of selectedMods) {
      const mod = categoryModById.get(sel.modId);
      if (!mod) continue;
      const summary = computeModRollSummary(mod, maxIlvl, vmaxOverrides[mod.id]);
      if (summary.availableTiers.length === 0) continue;
      const resolved =
        resolvedTradeStatByModId.get(mod.id) ??
        resolveModTradeStat(mod, statLookupIndex, manualMappings);
      const resolvedStatId = resolved.statId;
      const duplicateCandidateCount = resolved.samePoolCandidates.length;
      const resolvedConstraint = resolveModConstraintMode(sel);
      result.push({
        mod,
        multiplier: sel.multiplier,
        rawMultiplier: sel.rawMultiplier,
        mode: resolvedConstraint.mode,
        countGroup: resolvedConstraint.countGroup,
        required: resolvedConstraint.mode === 'req',
        reqMin: sel.reqMin ?? '',
        resolvedStatId,
        duplicateCandidateCount,
        isAmbiguousUnverified: resolved.isAmbiguousUnverified,
      });
    }
    return result;
  }, [
    selectedMods,
    categoryModById,
    maxIlvl,
    vmaxOverrides,
    resolvedTradeStatByModId,
    statLookupIndex,
    manualMappings,
  ]);

  // Active COUNT groups (sorted ascending with member counts and safely clamped Min thresholds)
  const activeCountGroups = useMemo(
    () => getActiveCountGroups(resolvedSelectedMods, countGroupMins),
    [resolvedSelectedMods, countGroupMins]
  );

  // Automatic sub-mod suppression (`IN PSEUDO`) for active weighted PSEUDO mods
  const activePseudoCoverage = useMemo(() => {
    const { coveredDomains, activeWeightedPseudoKinds } =
      getActivePseudoCoverage(resolvedSelectedMods);
    const coveredModIds = new Set<string>();
    if (coveredDomains.size > 0 || activeWeightedPseudoKinds.has('total_attributes')) {
      for (const mod of categoryMods) {
        if (isModCoveredByPseudo(mod, coveredDomains, activeWeightedPseudoKinds)) {
          coveredModIds.add(mod.id);
        }
      }
    }
    const redundantCheckedWeightedModIds: string[] = [];
    for (const item of resolvedSelectedMods) {
      if (item.mode === 'weighted' && coveredModIds.has(item.mod.id)) {
        redundantCheckedWeightedModIds.push(item.mod.id);
      }
    }
    return {
      coveredDomains,
      activeWeightedPseudoKinds,
      coveredModIds,
      redundantCheckedWeightedModIds,
    };
  }, [resolvedSelectedMods, categoryMods]);

  const holisticResult = useMemo(
    () =>
      calculateHolisticTarget({
        categoryId: activeCategory.id,
        defenseSubtype,
        selectedBaseType: baseType,
        maxIlvl,
        maxReqLvl: quickFilters.maxReqLvl,
        categoryBases,
        categoryMods,
        selectedMods,
        modMap: categoryModById,
        countGroupMins,
        openPrefix: quickFilters.openPrefix,
        openSuffix: quickFilters.openSuffix,
        targetMatchedMods: thresholdSettings.targetMatchedMods,
        state: holisticTarget,
        categories: database.categories,
      }),
    [
      activeCategory.id,
      defenseSubtype,
      baseType,
      maxIlvl,
      quickFilters.maxReqLvl,
      quickFilters.openPrefix,
      quickFilters.openSuffix,
      categoryBases,
      categoryMods,
      selectedMods,
      categoryModById,
      countGroupMins,
      thresholdSettings.targetMatchedMods,
      holisticTarget,
      database.categories,
    ]
  );

  // Mapped selected mods contributing to Weighted Sum (Mult > 0, or Mult !== 0 for signed Waystone scoring;
  // excluding NOT mods, IN PSEUDO suppressed mods, and IN HOLISTIC local mods)
  const mappedSelectedEntries = useMemo(() => {
    const activeHolisticLocalIds = holisticResult.isActive ? holisticResult.localModIds : null;
    return resolvedSelectedMods
      .map((item) => {
        if (item.mode === 'not') return null;
        if (isWaystoneActive ? item.multiplier === 0 : item.multiplier <= 0) return null;
        if (activePseudoCoverage.coveredModIds.has(item.mod.id)) return null;
        if (activeHolisticLocalIds && activeHolisticLocalIds.has(item.mod.id)) return null;
        if (item.mod.isPseudo && item.mod.pseudoKind && item.mod.pseudoMeta) {
          const expanded = expandPseudoModFilters({
            mod: item.mod,
            multiplier: item.multiplier,
            tradeStats: database.tradeStats,
            statIndex: statLookupIndex,
            manualMappings,
          });
          return {
            item,
            isPseudo: true,
            expandedFilters: expanded,
            normalFilter: null as null | { statId: string; vMax: number; weight: number; multiplier: number },
          };
        }
        if (!item.resolvedStatId) return null;
        if (!isAllowedTradeStatIdForPool(item.mod.pool, item.resolvedStatId)) return null;
        const summary = computeModRollSummary(item.mod, maxIlvl, vmaxOverrides[item.mod.id]);
        const weight = calculateSignedModWeight(summary, item.multiplier, isWaystoneActive);
        if (isWaystoneActive ? weight === 0 : weight <= 0) return null;
        return {
          item,
          isPseudo: false,
          expandedFilters: [] as WeightedFilterEntry[],
          normalFilter: {
            statId: item.resolvedStatId,
            vMax: summary.vMax,
            weight,
            multiplier: item.multiplier,
          },
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => {
        if (!entry) return false;
        return entry.isPseudo ? entry.expandedFilters.length > 0 : Boolean(entry.normalFilter);
      });
  }, [
    resolvedSelectedMods,
    isWaystoneActive,
    activePseudoCoverage.coveredModIds,
    holisticResult.isActive,
    holisticResult.localModIds,
    database.tradeStats,
    statLookupIndex,
    manualMappings,
    maxIlvl,
    vmaxOverrides,
  ]);

  const { waystoneBonusCount, waystonePenaltyCount } = useMemo(() => {
    if (!isWaystoneActive) return { waystoneBonusCount: 0, waystonePenaltyCount: 0 };
    let bonus = 0;
    let penalty = 0;
    for (const entry of mappedSelectedEntries) {
      if (entry.item.multiplier > 0) bonus += 1;
      else if (entry.item.multiplier < 0) penalty += 1;
    }
    return { waystoneBonusCount: bonus, waystonePenaltyCount: penalty };
  }, [isWaystoneActive, mappedSelectedEntries]);

  // Hard constraint groups: REQ (`and` / raw pseudo `weight`), NOT (`not`), and COUNT 1..6 (`count`)
  const constraintGroupData = useMemo(() => {
    const requiredFilters: RequiredFilterEntry[] = [];
    const extraStatGroups: TradeStatGroup[] = [];
    const notFilters: NotFilterEntry[] = [];
    const countFiltersByGroup = new Map<number, CountFilterEntry[]>();
    let requiredModCount = 0;
    let notModCount = 0;
    let countModCount = 0;
    const filterOnlyModIds = new Set<string>();
    const activeHolisticLocalIds = holisticResult.isActive ? holisticResult.localModIds : null;

    const activeMinByGroup = new Map<number, number>();
    for (const info of activeCountGroups) {
      activeMinByGroup.set(info.group, info.effectiveMin);
    }

    for (const item of resolvedSelectedMods) {
      if (item.mode === 'weighted') continue;

      const trimmedMin = item.reqMin.trim();
      const parsedMin = trimmedMin !== '' ? parseLocaleDecimal(trimmedMin) : null;
      const validMin =
        parsedMin !== null && Number.isFinite(parsedMin) && parsedMin >= 0
          ? parsedMin
          : undefined;

      const isHolisticSuppressed = Boolean(
        activeHolisticLocalIds && activeHolisticLocalIds.has(item.mod.id)
      );
      const safeNonPseudoStatId =
        !item.mod.isPseudo &&
        item.resolvedStatId &&
        isAllowedTradeStatIdForPool(item.mod.pool, item.resolvedStatId)
          ? item.resolvedStatId
          : undefined;

      if (item.mode === 'req') {
        const isWeightSuppressed =
          item.multiplier <= 0 ||
          activePseudoCoverage.coveredModIds.has(item.mod.id) ||
          isHolisticSuppressed;
        if (item.mod.isPseudo && item.mod.pseudoKind) {
          const constraint = buildPseudoModRequiredConstraint({
            mod: item.mod,
            reqMin: validMin,
            tradeStats: database.tradeStats,
            statIndex: statLookupIndex,
            manualMappings,
          });
          if (!constraint) continue;
          requiredModCount += 1;
          if (isWeightSuppressed) filterOnlyModIds.add(item.mod.id);
          if (constraint.kind === 'and') {
            requiredFilters.push(constraint.filter);
          } else {
            extraStatGroups.push(constraint.group);
          }
        } else if (safeNonPseudoStatId) {
          requiredModCount += 1;
          if (isWeightSuppressed) filterOnlyModIds.add(item.mod.id);
          requiredFilters.push({
            statId: safeNonPseudoStatId,
            ...(validMin !== undefined ? { min: validMin } : {}),
          });
        }
      } else if (item.mode === 'not') {
        if (item.mod.isPseudo && item.mod.pseudoKind) {
          const statIds = resolvePseudoModStatIds({
            mod: item.mod,
            tradeStats: database.tradeStats,
            statIndex: statLookupIndex,
            manualMappings,
          });
          if (statIds.length === 0) continue;
          notModCount += 1;
          filterOnlyModIds.add(item.mod.id);
          for (const statId of statIds) {
            notFilters.push({ statId });
          }
        } else if (safeNonPseudoStatId) {
          notModCount += 1;
          filterOnlyModIds.add(item.mod.id);
          notFilters.push({ statId: safeNonPseudoStatId });
        }
      } else if (item.mode === 'count' && item.countGroup !== undefined) {
        const group = item.countGroup;
        const isWeightSuppressed =
          item.multiplier <= 0 ||
          activePseudoCoverage.coveredModIds.has(item.mod.id) ||
          isHolisticSuppressed;
        if (item.mod.isPseudo && item.mod.pseudoKind) {
          const statIds = resolvePseudoModStatIds({
            mod: item.mod,
            tradeStats: database.tradeStats,
            statIndex: statLookupIndex,
            manualMappings,
          });
          if (statIds.length === 0) continue;
          countModCount += 1;
          if (isWeightSuppressed) filterOnlyModIds.add(item.mod.id);
          const list = countFiltersByGroup.get(group) ?? [];
          for (const statId of statIds) {
            list.push({
              statId,
              ...(validMin !== undefined ? { min: validMin } : {}),
            });
          }
          countFiltersByGroup.set(group, list);
        } else if (safeNonPseudoStatId) {
          countModCount += 1;
          if (isWeightSuppressed) filterOnlyModIds.add(item.mod.id);
          const list = countFiltersByGroup.get(group) ?? [];
          list.push({
            statId: safeNonPseudoStatId,
            ...(validMin !== undefined ? { min: validMin } : {}),
          });
          countFiltersByGroup.set(group, list);
        }
      }
    }

    const countGroups: CountStatGroupInput[] = Array.from(countFiltersByGroup.entries())
      .sort(([a], [b]) => a - b)
      .map(([group, filters]) => ({
        group,
        min: activeMinByGroup.get(group) ?? 1,
        filters,
      }));

    return {
      requiredFilters,
      extraStatGroups,
      notFilters,
      countGroups,
      requiredModCount,
      notModCount,
      countModCount,
      filterOnlyCount: filterOnlyModIds.size,
    };
  }, [
    resolvedSelectedMods,
    activePseudoCoverage.coveredModIds,
    holisticResult.isActive,
    holisticResult.localModIds,
    activeCountGroups,
    database.tradeStats,
    statLookupIndex,
    manualMappings,
  ]);

  // Deduplicate Trade filters cleanly:
  // - Non-pseudo mods sharing a stat_id (e.g. pure % Phys + hybrid % Phys/Accuracy) combine V_max
  //   so T1 pure + T1 hybrid contributes sum(multipliers) * 100 points.
  // - Multiple Pseudo Mods sharing a stat_id (e.g. Total Life + Total Strength both touching explicit Str)
  //   SUM their weights into a single deduplicated filter entry rounded to 3 decimal places.
  const deduplicatedTradeFilters = useMemo(() => {
    const normalGrouped = new Map<
      string,
      { sumVMax: number; sumMult: number; singleWeight: number; sumWeight: number; count: number }
    >();
    const pseudoMap = new Map<string, number>();

    for (const entry of mappedSelectedEntries) {
      if (entry.isPseudo) {
        for (const wf of entry.expandedFilters) {
          const prev = pseudoMap.get(wf.statId) ?? 0;
          pseudoMap.set(wf.statId, Math.round((prev + wf.weight) * 1000) / 1000);
        }
      } else if (entry.normalFilter) {
        const f = entry.normalFilter;
        const existing = normalGrouped.get(f.statId);
        if (existing) {
          existing.sumVMax += f.vMax;
          existing.sumMult += f.multiplier;
          existing.sumWeight += f.weight;
          existing.count += 1;
        } else {
          normalGrouped.set(f.statId, {
            sumVMax: f.vMax,
            sumMult: f.multiplier,
            singleWeight: f.weight,
            sumWeight: f.weight,
            count: 1,
          });
        }
      }
    }

    const finalMap = new Map<string, number>();
    for (const [statId, info] of normalGrouped.entries()) {
      finalMap.set(
        statId,
        info.count === 1
          ? info.singleWeight
          : isWaystoneActive
            ? Math.round(info.sumWeight * 1000) / 1000
            : calculateFinalWeight(info.sumVMax, info.sumMult)
      );
    }
    for (const [statId, weight] of pseudoMap.entries()) {
      const prev = finalMap.get(statId);
      if (prev === undefined) {
        finalMap.set(statId, weight);
      } else {
        // Keep combined weight cleanly deduplicated if user intentionally kept both checked
        finalMap.set(statId, Math.round((prev + weight) * 1000) / 1000);
      }
    }

    return Array.from(finalMap.entries()).map(([statId, weight]) => ({ statId, weight }));
  }, [mappedSelectedEntries, isWaystoneActive]);

  // Weighted Sum threshold calculation (ONLY includes mods with Mult > 0; modifier-count pseudos strictly contribute 100 * Mult;
  // enforces dynamic category prefix/suffix/explicit caps such as 2 Pre + 2 Suf = 4 for Jewels)
  const thresholdCalc = useMemo(() => {
    const caps = getCategoryAffixCaps(activeCategory);
    const pseudoResistanceMultipliers = mappedSelectedEntries
      .filter((entry) => entry.isPseudo && !entry.item.mod.pseudoMeta?.isModifierCount)
      .map((entry) => entry.item.multiplier);
    const weightedItems = mappedSelectedEntries.map((entry) => ({
      multiplier: entry.item.multiplier,
      affixType: entry.item.mod.affixType,
      isPseudo: entry.isPseudo,
      isModifierCountPseudo: Boolean(entry.item.mod.pseudoMeta?.isModifierCount),
    }));
    return calculateWeightedSumThreshold(
      mappedSelectedEntries.map((entry) => entry.item.multiplier),
      thresholdSettings,
      {
        pseudoResistanceMultipliers,
        weightedItems,
        maxPrefixes: caps.maxPrefixes,
        maxSuffixes: caps.maxSuffixes,
        maxExplicitMods: caps.maxExplicitMods,
      }
    );
  }, [activeCategory, mappedSelectedEntries, thresholdSettings]);

  const effectiveQuickFilters = useMemo(
    () => applyHolisticEquipmentOverrides(quickFilters, holisticResult.equipmentOverrides),
    [quickFilters, holisticResult.equipmentOverrides]
  );

  const holisticAutoFields = useMemo(
    () => new Set(Object.keys(holisticResult.equipmentOverrides) as EquipmentFilterField[]),
    [holisticResult.equipmentOverrides]
  );

  // O(1) lookup of inflating `rune.stat_*` IDs for the active Holistic Defence / Weapon DPS target
  const excludedHolisticRuneStats = useMemo(() => {
    if (!holisticResult.isActive || holisticResult.mode === 'off') return [];
    const activeDefenseStats =
      holisticResult.kind === 'defence'
        ? getEffectiveDefenseStats(activeCategory.id, defenseSubtype)
        : [];
    return getInflatingRuneStatsForHolisticMode(
      statLookupIndex,
      holisticResult.mode,
      activeDefenseStats
    );
  }, [
    holisticResult.isActive,
    holisticResult.mode,
    holisticResult.kind,
    activeCategory.id,
    defenseSubtype,
    statLookupIndex,
  ]);

  // Merge inflating-rune NOT filters into Trade payload without altering user `notModCount` or Selected Mods
  const effectiveNotFilters = useMemo(() => {
    if (
      !holisticResult.isActive ||
      holisticTarget.excludeInflatingRunes !== true ||
      excludedHolisticRuneStats.length === 0
    ) {
      return constraintGroupData.notFilters;
    }
    return [
      ...constraintGroupData.notFilters,
      ...excludedHolisticRuneStats.map((r) => ({ statId: r.id })),
    ];
  }, [
    constraintGroupData.notFilters,
    holisticResult.isActive,
    holisticTarget.excludeInflatingRunes,
    excludedHolisticRuneStats,
  ]);

  // Continuous average roll tier estimate for the active Weighted Sum Min threshold
  const weightedSumTierEstimate = useMemo(
    () =>
      estimateWeightedSumTier({
        weightedEntries: mappedSelectedEntries.map((entry) => ({
          mod: entry.item.mod,
          multiplier: entry.item.multiplier,
        })),
        categoryMods,
        maxIlvl,
        vmaxOverrides,
        topNMax: thresholdCalc.maxScoreN,
        targetScore: thresholdCalc.effectiveMin,
        isMinCleared: thresholdSettings.isMinCleared,
      }),
    [
      mappedSelectedEntries,
      categoryMods,
      maxIlvl,
      vmaxOverrides,
      thresholdCalc.maxScoreN,
      thresholdCalc.effectiveMin,
      thresholdSettings.isMinCleared,
    ]
  );

  // === UNIQUE MODE O(1) INDEXING, DELTA NORMALIZATION & TRADE PAYLOAD ===
  const allUniques = useMemo(() => {
    const dbUniques = database.uniques ?? [];
    if (customDay1Uniques.length === 0) return dbUniques;
    const seen = new Set(dbUniques.map((u) => u.id));
    const extras = customDay1Uniques.filter((u) => !seen.has(u.id));
    return extras.length > 0 ? [...extras, ...dbUniques] : dbUniques;
  }, [database.uniques, customDay1Uniques]);

  const uniqueNameIndex = useMemo(() => buildUniqueNameIndex(allUniques), [allUniques]);
  uniqueNameIndexRef.current = uniqueNameIndex;

  const totalDbUniques = allUniques.length;

  const baseTypeCategoryMap = useMemo(
    () => buildBaseTypeCategoryMap(database.basesByCategory),
    [database.basesByCategory]
  );

  const selectedUnique = useMemo(
    () => (selectedUniqueId ? allUniques.find((u) => u.id === selectedUniqueId) ?? null : null),
    [allUniques, selectedUniqueId]
  );

  const activeUniqueBaseType = useMemo(() => {
    if (!selectedUnique) return '';
    return getActiveUniqueBaseType(selectedUnique, selectedUniqueVariant);
  }, [selectedUnique, selectedUniqueVariant]);

  const uniqueActiveCategory: ItemCategoryMeta = useMemo(() => {
    if (!selectedUnique) return activeCategory;
    const resolvedCat =
      activeUniqueBaseType && activeUniqueBaseType !== selectedUnique.baseType
        ? resolveUniqueCategory(
            activeUniqueBaseType,
            selectedUnique.sourceFile,
            baseTypeCategoryMap
          )
        : {
            categoryId: selectedUnique.categoryId,
            categoryLabel: selectedUnique.categoryLabel,
          };
    const found =
      database.categories.find((c) => c.id === resolvedCat.categoryId) ??
      POE2_CATEGORIES.find((c) => c.id === resolvedCat.categoryId);
    if (found) return found;
    return {
      id: resolvedCat.categoryId,
      label: resolvedCat.categoryLabel,
      group: 'jewellery',
      hasDefenseSubtypes: false,
      isWeapon: false,
      defaultTags: [],
    };
  }, [selectedUnique, activeUniqueBaseType, baseTypeCategoryMap, database.categories, activeCategory]);

  const rawActiveUniqueLines = useMemo(() => {
    if (!selectedUnique) {
      return {
        rollableImplicits: [] as UniqueStatLine[],
        rollableExplicits: [] as UniqueStatLine[],
        fixedLines: [] as UniqueStatLine[],
      };
    }
    return getActiveUniqueLines(selectedUnique, selectedUniqueVariant);
  }, [selectedUnique, selectedUniqueVariant]);

  // Memoized O(1) category BASE MODS map so Local vs Global Trade stat IDs resolve accurately
  const uniqueCategoryBaseModLookup = useMemo(
    () =>
      buildCategoryBaseModLookup(
        selectedUnique ? database.modsByCategory[uniqueActiveCategory.id] : undefined
      ),
    [database.modsByCategory, selectedUnique, uniqueActiveCategory.id]
  );

  const resolvedUniqueStatByLineId = useMemo(() => {
    const map = new Map<string, ResolvedUniqueStatTradeResult>();
    if (!selectedUnique) return map;
    for (const stat of [
      ...rawActiveUniqueLines.rollableImplicits,
      ...rawActiveUniqueLines.rollableExplicits,
    ]) {
      map.set(
        stat.id,
        resolveUniqueStatTradeId(
          stat,
          uniqueActiveCategory.id,
          uniqueCategoryBaseModLookup,
          statLookupIndex,
          manualMappings
        )
      );
    }
    return map;
  }, [
    selectedUnique,
    uniqueActiveCategory.id,
    rawActiveUniqueLines,
    uniqueCategoryBaseModLookup,
    statLookupIndex,
    manualMappings,
  ]);

  const activeUniqueLines = useMemo(() => {
    if (!selectedUnique) return rawActiveUniqueLines;
    return {
      rollableImplicits: deduplicateUniqueLinesByTradeId(
        rawActiveUniqueLines.rollableImplicits,
        resolvedUniqueStatByLineId
      ),
      rollableExplicits: deduplicateUniqueLinesByTradeId(
        rawActiveUniqueLines.rollableExplicits,
        resolvedUniqueStatByLineId
      ),
      fixedLines: rawActiveUniqueLines.fixedLines,
    };
  }, [selectedUnique, rawActiveUniqueLines, resolvedUniqueStatByLineId]);

  const allActiveRollableUniqueStats = useMemo(
    () => [...activeUniqueLines.rollableImplicits, ...activeUniqueLines.rollableExplicits],
    [activeUniqueLines]
  );

  const selectedUniqueStatMap = useMemo(() => {
    const map = new Map<string, SelectedUniqueStatConfig>();
    for (const sel of selectedUniqueStats) {
      map.set(sel.statLineId, sel);
    }
    return map;
  }, [selectedUniqueStats]);

  // Vaal Implicits for the selected Unique's active variant category
  const uniqueCategoryVaalMods = useMemo(() => {
    if (!selectedUnique) return [] as ModDefinition[];
    return (database.modsByCategory[uniqueActiveCategory.id] ?? []).filter(
      (m) => m.pool === 'corrupted'
    );
  }, [database.modsByCategory, selectedUnique, uniqueActiveCategory.id]);

  const uniqueSelectedVaalMap = useMemo(() => {
    const map = new Map<string, SelectedModConfig>();
    for (const sel of uniqueVaalMods) {
      map.set(sel.modId, sel);
    }
    return map;
  }, [uniqueVaalMods]);

  const uniqueVaalResolvedTradeByModId = useMemo(() => {
    const map = new Map<string, ResolvedTradeStatResult>();
    for (const mod of uniqueCategoryVaalMods) {
      map.set(mod.id, resolveModTradeStat(mod, statLookupIndex, manualMappings));
    }
    return map;
  }, [uniqueCategoryVaalMods, statLookupIndex, manualMappings]);

  const uniqueVaalStatIdByModId = useMemo(() => {
    const map = new Map<string, string | undefined>();
    for (const [id, res] of uniqueVaalResolvedTradeByModId.entries()) {
      map.set(id, res.statId);
    }
    return map;
  }, [uniqueVaalResolvedTradeByModId]);

  const uniqueDeltaCalc = useMemo(
    () =>
      calculateUniqueDeltaWeights({
        rollableStats: allActiveRollableUniqueStats,
        selectedStatMap: selectedUniqueStatMap,
        resolvedStatByLineId: resolvedUniqueStatByLineId,
        vaalMods: uniqueCategoryVaalMods,
        selectedVaalMods: uniqueVaalMods,
        vaalCountGroupMins: uniqueVaalCountGroupMins,
        vaalStatIdByModId: uniqueVaalStatIdByModId,
        maxIlvl: DEFAULT_MAX_ILVL,
        vmaxOverrides,
        perfectionPct: uniquePerfectionPct,
        manualMinOverride: uniqueManualMinOverride,
        isMinCleared: uniqueIsMinCleared,
        variableModPool: Boolean(selectedUnique?.variableModPool),
        maxRolledMods: selectedUnique?.maxRolledMods,
        targetMatchedMods: uniqueTargetMatchedMods,
      }),
    [
      allActiveRollableUniqueStats,
      selectedUniqueStatMap,
      resolvedUniqueStatByLineId,
      uniqueCategoryVaalMods,
      uniqueVaalMods,
      uniqueVaalCountGroupMins,
      uniqueVaalStatIdByModId,
      vmaxOverrides,
      uniquePerfectionPct,
      uniqueManualMinOverride,
      uniqueIsMinCleared,
      selectedUnique?.variableModPool,
      selectedUnique?.maxRolledMods,
      uniqueTargetMatchedMods,
    ]
  );

  // === CUSTOM MODE MEMOIZED ENGINE ===
  // Indexed strictly on `database` so toggling/editing rows stays O(1) (< 1ms)
  const customDbSearchIndex = useMemo(
    () => buildCustomDatabaseSearchIndex(database),
    [database]
  );

  const customSummary = useMemo(
    () => calculateCustomSummary(customConfig),
    [customConfig]
  );

  const customActiveCategory = useMemo(
    () =>
      customConfig.categoryId
        ? database.categories.find((c) => c.id === customConfig.categoryId) ?? null
        : null,
    [customConfig.categoryId, database.categories]
  );

  // === META-PRESET (BUILD MOD POOL) MEMOIZED ENGINE ===
  // CRITICAL: aggregatedMetaPool MUST NEVER depend on metaSelectedMods so row clicks stay < 2ms
  const aggregatedMetaPool = useMemo(
    () =>
      aggregateMetaModPool({
        gearScopeCategories: metaGearScopeCategories,
        defenseBases: metaDefenseBases,
        maxIlvl: metaMaxIlvl,
        database,
        customMods,
        essenceExclusiveOnly: metaEssenceExclusiveOnly,
        statIndex: statLookupIndex,
      }),
    [
      metaGearScopeCategories,
      metaDefenseBases,
      metaMaxIlvl,
      database,
      customMods,
      metaEssenceExclusiveOnly,
      statLookupIndex,
    ]
  );
  aggregatedMetaPoolRef.current = aggregatedMetaPool;

  const metaSelectedMap = useMemo(() => {
    const map = new Map<string, SelectedMetaModConfig>();
    for (const sel of metaSelectedMods) {
      map.set(sel.poolKey, sel);
    }
    return map;
  }, [metaSelectedMods]);

  const metaCounts = useMemo(() => {
    let weightedCount = 0;
    let notCount = 0;
    for (const sel of metaSelectedMods) {
      if (sel.mode === 'not') notCount += 1;
      else weightedCount += 1;
    }
    return { weightedCount, notCount };
  }, [metaSelectedMods]);

  const metaSlotCoverage = useMemo(
    () =>
      computeMetaSlotCoverage({
        gearScopeCategories: metaGearScopeCategories,
        selectedMods: metaSelectedMods,
        slotKeysByCategory: aggregatedMetaPool.slotKeysByCategory,
        categories: database.categories,
      }),
    [
      metaGearScopeCategories,
      metaSelectedMods,
      aggregatedMetaPool.slotKeysByCategory,
      database.categories,
    ]
  );

  const currentMetaConfig = useMemo<SavedMetaPresetConfig>(
    () => ({
      gearScopeCategories: [...metaGearScopeCategories],
      defenseBases: [...metaDefenseBases],
      maxIlvl: metaMaxIlvl,
      autoHolisticArmour: metaAutoHolisticArmour,
      autoHolisticWeapon: metaAutoHolisticWeapon,
      selectedMods: metaSelectedMods.map((m) => ({
        poolKey: m.poolKey,
        section: m.section,
        text: m.text,
        multiplier: m.multiplier,
        mode: m.mode,
      })),
    }),
    [
      metaGearScopeCategories,
      metaDefenseBases,
      metaMaxIlvl,
      metaAutoHolisticArmour,
      metaAutoHolisticWeapon,
      metaSelectedMods,
    ]
  );

  const metaAiPromptContext = useMemo<MetaPresetAiPromptContext>(() => {
    const labelById = new Map<string, string>();
    for (const c of database.categories) labelById.set(c.id, c.label);
    for (const c of POE2_CATEGORIES) {
      if (!labelById.has(c.id)) labelById.set(c.id, c.label);
    }
    return {
      gearScopeLabels: metaGearScopeCategories.map((id) => labelById.get(id) ?? id),
      defenseBasesSummary: formatDefenseBasesSummary(metaDefenseBases, ' · '),
      autoHolisticArmour: metaAutoHolisticArmour,
      autoHolisticWeapon: metaAutoHolisticWeapon,
      maxIlvl: metaMaxIlvl,
      presetName: activeMetaPresetName,
    };
  }, [
    database.categories,
    metaGearScopeCategories,
    metaDefenseBases,
    metaAutoHolisticArmour,
    metaAutoHolisticWeapon,
    metaMaxIlvl,
    activeMetaPresetName,
  ]);

  // Smart Default Preset Name & Note (computed ONLY when opening Save Preset modal for a new preset)
  const defaultPresetMeta = useMemo(() => {
    if (presetModalState?.mode !== 'create') {
      return { defaultName: '', defaultNote: '' };
    }
    const vaalModById = new Map<string, ModDefinition>(
      uniqueCategoryVaalMods.map((m) => [m.id, m])
    );
    const resolvedUniqueVaal = uniqueVaalMods
      .map((cfg) => {
        const mod = vaalModById.get(cfg.modId);
        return mod ? { config: cfg, mod } : null;
      })
      .filter((x): x is { config: SelectedModConfig; mod: ModDefinition } => x !== null);

    return generateDefaultPresetMeta({
      itemMode,
      category: activeCategory,
      defenseSubtype,
      baseType,
      selectedMods: resolvedSelectedMods.map((r) => ({
        config: {
          modId: r.mod.id,
          multiplier: r.multiplier,
          mode: r.mode,
          countGroup: r.countGroup,
          required: r.required,
          reqMin: r.reqMin,
        },
        mod: r.mod,
      })),
      countGroupMins,
      thresholdSettings,
      weightedSumTierEstimate,
      holisticTarget,
      holisticResult,
      unique: selectedUnique,
      uniqueRollableStats: allActiveRollableUniqueStats,
      uniqueSelectedStats: selectedUniqueStats,
      uniqueVaalMods: resolvedUniqueVaal,
      uniqueVaalCountGroupMins,
      uniquePerfectionPct,
      metaConfig: currentMetaConfig,
      customConfig,
      filters:
        itemMode === 'custom'
          ? customQuickFilters
          : itemMode === 'unique'
            ? uniqueQuickFilters
            : effectiveQuickFilters,
    });
  }, [
    presetModalState?.mode,
    itemMode,
    activeCategory,
    defenseSubtype,
    baseType,
    resolvedSelectedMods,
    countGroupMins,
    thresholdSettings,
    weightedSumTierEstimate,
    holisticTarget,
    holisticResult,
    selectedUnique,
    allActiveRollableUniqueStats,
    selectedUniqueStats,
    uniqueCategoryVaalMods,
    uniqueVaalMods,
    uniqueVaalCountGroupMins,
    uniquePerfectionPct,
    currentMetaConfig,
    customConfig,
    customQuickFilters,
    uniqueQuickFilters,
    effectiveQuickFilters,
  ]);

  // O(1) lookup set of recognized rune.* stat IDs for Trade payload sanitization
  const validRuneStatIds = useMemo(() => {
    const set = new Set<string>();
    for (const s of database.tradeStats) {
      if (s.id.startsWith('rune.')) {
        set.add(s.id);
      }
    }
    return set;
  }, [database.tradeStats]);

  // Pareto Sweep (v1.036): disjoint Holistic vs Weighted Sum bands inside the Holistic bar
  const isParetoSweepActive =
    itemMode === 'rare' && holisticResult.isActive && paretoSweep.enabled;

  const paretoBands = useMemo(() => {
    if (!isParetoSweepActive) return [];
    const isDualBoth = holisticResult.mode === 'both' && holisticResult.stats.length >= 2;
    const isWeaponDps = holisticResult.kind === 'weapon';
    const primaryStat = holisticResult.stats[0];
    const secondaryStat = holisticResult.stats[1];
    const holisticMax = isDualBoth
      ? {
          primaryMax: primaryStat?.maxCeiling ?? 0,
          secondaryMax: secondaryStat?.maxCeiling ?? 0,
          primaryField: primaryStat?.key as 'ar' | 'ev' | 'es' | undefined,
          secondaryField: secondaryStat?.key as 'ar' | 'ev' | 'es' | undefined,
        }
      : primaryStat?.maxCeiling ?? 0;

    return generateParetoBands({
      hybridTargetPct: paretoSweep.hybridTargetPct,
      holisticWeightPct: paretoSweep.holisticWeightPct,
      stepPct: paretoSweep.stepPct,
      floorPct: paretoSweep.floorPct,
      holisticMax,
      weightedMax: thresholdCalc.maxScoreN,
      isDualDefenceBoth: isDualBoth,
      isWeaponDps,
      equipField: primaryStat?.key as ParetoEquipField | undefined,
      secondaryEquipField: isDualBoth
        ? (secondaryStat?.key as ParetoEquipField | undefined)
        : undefined,
    });
  }, [
    isParetoSweepActive,
    holisticResult.mode,
    holisticResult.kind,
    holisticResult.stats,
    paretoSweep.hybridTargetPct,
    paretoSweep.holisticWeightPct,
    paretoSweep.stepPct,
    paretoSweep.floorPct,
    thresholdCalc.maxScoreN,
  ]);

  const paretoResetKey = useMemo(() => {
    if (!isParetoSweepActive) return '';
    const modSig = deduplicatedTradeFilters
      .map((f) => `${f.statId}:${f.weight}`)
      .join(',');
    return [
      activeCategory.id,
      defenseSubtype,
      baseType,
      maxIlvl,
      holisticTarget.mode,
      holisticTarget.prefixOverride,
      holisticTarget.asOverride,
      holisticTarget.excludeInflatingRunes ? '1' : '0',
      paretoSweep.hybridTargetPct,
      paretoSweep.holisticWeightPct,
      paretoSweep.stepPct,
      paretoSweep.floorPct,
      thresholdCalc.maxScoreN,
      modSig,
    ].join('|');
  }, [
    isParetoSweepActive,
    activeCategory.id,
    defenseSubtype,
    baseType,
    maxIlvl,
    holisticTarget.mode,
    holisticTarget.prefixOverride,
    holisticTarget.asOverride,
    holisticTarget.excludeInflatingRunes,
    paretoSweep.hybridTargetPct,
    paretoSweep.holisticWeightPct,
    paretoSweep.stepPct,
    paretoSweep.floorPct,
    thresholdCalc.maxScoreN,
    deduplicatedTradeFilters,
  ]);

  useEffect(() => {
    setParetoOpenedIndices((prev) => (prev.size === 0 ? prev : new Set()));
  }, [paretoResetKey]);

  const paretoNextBand = useMemo(() => {
    if (!isParetoSweepActive || paretoBands.length === 0) return null;
    return paretoBands.find((b) => !paretoOpenedIndices.has(b.index)) ?? null;
  }, [isParetoSweepActive, paretoBands, paretoOpenedIndices]);

  const paretoPreviewBand = useMemo(() => {
    if (!isParetoSweepActive || paretoBands.length === 0) return undefined;
    return paretoNextBand ?? paretoBands[paretoBands.length - 1];
  }, [isParetoSweepActive, paretoBands, paretoNextBand]);

  // PoE 2 Trade Payload & Direct URL (Rare / Craft vs Unique)
  const rareTradePayload = useMemo(() => {
    const effectiveMinWeightSum = isWaystoneActive
      ? parseWaystoneMinScore(thresholdSettings.waystoneMinScore)
      : thresholdCalc.effectiveMin;
    return buildTradePayload({
      category: activeCategory,
      baseType,
      allowSignedWeights: isWaystoneActive,
      weightedFilters: deduplicatedTradeFilters,
      requiredFilters: constraintGroupData.requiredFilters,
      extraStatGroups: constraintGroupData.extraStatGroups,
      notFilters: effectiveNotFilters,
      countGroups: constraintGroupData.countGroups,
      minWeightSum: effectiveMinWeightSum,
      filters: effectiveQuickFilters,
      emptyPrefixStatId: database.emptyPrefixStatId,
      emptySuffixStatId: database.emptySuffixStatId,
      modifiersStatId,
      tradeCategories: database.tradeCategories,
      categorySlugOverrides,
      validRuneStatIds,
      paretoBandOverride: paretoPreviewBand,
    });
  }, [
    activeCategory,
    isWaystoneActive,
    baseType,
    deduplicatedTradeFilters,
    constraintGroupData.requiredFilters,
    constraintGroupData.extraStatGroups,
    constraintGroupData.countGroups,
    effectiveNotFilters,
    thresholdSettings.waystoneMinScore,
    thresholdCalc.effectiveMin,
    effectiveQuickFilters,
    database.emptyPrefixStatId,
    database.emptySuffixStatId,
    modifiersStatId,
    database.tradeCategories,
    categorySlugOverrides,
    validRuneStatIds,
    paretoPreviewBand,
  ]);

  const isVariablePoolUnique = Boolean(selectedUnique?.variableModPool);

  const uniqueTradePayload = useMemo(() => {
    return buildTradePayload({
      category: uniqueActiveCategory,
      uniqueName: selectedUnique?.name,
      baseType: activeUniqueBaseType,
      allowSignedWeights: true,
      allowModifiersFilterOnUnique: isVariablePoolUnique,
      modifiersStatId,
      weightedFilters: uniqueDeltaCalc.weightedFilters,
      requiredFilters: uniqueDeltaCalc.requiredFilters,
      notFilters: uniqueDeltaCalc.notFilters,
      countGroups: uniqueDeltaCalc.countGroups,
      minWeightSum: uniqueDeltaCalc.tradeMin,
      filters: {
        ...uniqueQuickFilters,
        rarity: 'unique',
        openPrefix: false,
        openSuffix: false,
        ...(isVariablePoolUnique ? {} : { modifiersMin: '', modifiersMax: '' }),
      },
      tradeCategories: database.tradeCategories,
      categorySlugOverrides,
      validRuneStatIds,
    });
  }, [
    uniqueActiveCategory,
    selectedUnique,
    activeUniqueBaseType,
    isVariablePoolUnique,
    modifiersStatId,
    uniqueDeltaCalc,
    uniqueQuickFilters,
    database.tradeCategories,
    categorySlugOverrides,
    validRuneStatIds,
  ]);

  const customTradePayload = useMemo(() => {
    const cleanName = customConfig.itemNameOrBase.trim();
    const matchedUnique = cleanName
      ? uniqueNameIndex.get(normalizeUniqueNameKey(cleanName))
      : undefined;
    return buildTradePayload({
      category: customActiveCategory,
      ...(matchedUnique
        ? { uniqueName: matchedUnique.name, baseType: matchedUnique.baseType }
        : cleanName
          ? { baseType: cleanName }
          : {}),
      allowSignedWeights: true,
      allowModifiersFilterOnUnique: true,
      weightedFilters: customSummary.weightedFilters,
      requiredFilters: customSummary.requiredFilters,
      notFilters: customSummary.notFilters,
      minWeightSum: customSummary.tradeMin,
      filters: customQuickFilters,
      emptyPrefixStatId: database.emptyPrefixStatId,
      emptySuffixStatId: database.emptySuffixStatId,
      modifiersStatId,
      tradeCategories: database.tradeCategories,
      categorySlugOverrides,
      validRuneStatIds,
    });
  }, [
    customConfig.itemNameOrBase,
    uniqueNameIndex,
    customActiveCategory,
    customSummary,
    customQuickFilters,
    database.emptyPrefixStatId,
    database.emptySuffixStatId,
    modifiersStatId,
    database.tradeCategories,
    categorySlugOverrides,
    validRuneStatIds,
  ]);

  const tradePayload =
    itemMode === 'custom'
      ? customTradePayload
      : itemMode === 'unique'
        ? uniqueTradePayload
        : rareTradePayload;

  const activeLeagueName =
    itemMode === 'custom'
      ? customQuickFilters.league
      : itemMode === 'unique'
        ? uniqueQuickFilters.league
        : effectiveQuickFilters.league;

  const customTradeDisabled = itemMode === 'custom' && customSummary.mappedActiveCount === 0;

  const activeEditorOverlayContext = useMemo(() => {
    if (itemMode === 'custom') {
      return buildCustomTradeOverlayContext({
        label:
          customConfig.itemNameOrBase.trim() ||
          customActiveCategory?.label ||
          'Custom Search',
        useSpanBounds: customSummary.useSpanBounds,
        sMin: customSummary.sMin,
        sMax: customSummary.sMax,
        weightedStatCount: customSummary.weightedActiveCount,
      });
    }
    if (itemMode === 'unique') {
      return buildUniqueTradeOverlayContext({
        label: selectedUnique?.name || uniqueActiveCategory.label,
        uMin: uniqueDeltaCalc.sMin,
        uMax: uniqueDeltaCalc.sMax,
        weightedStatCount: uniqueDeltaCalc.weightedStatCount,
        variableModPool: uniqueDeltaCalc.isVariableModPool,
      });
    }
    const activeLoadedPreset = activePresetId
      ? presets.find((p) => p.id === activePresetId) ?? null
      : null;
    const label =
      activeLoadedPreset &&
      activeLoadedPreset.presetType !== 'meta' &&
      activeLoadedPreset.presetType !== 'unique' &&
      activeLoadedPreset.presetType !== 'custom' &&
      activeLoadedPreset.categoryId === activeCategory.id
        ? activeLoadedPreset.name
        : activeCategory.label;
    return buildRareTradeOverlayContext({
      label,
      weightedMax: thresholdCalc.maxScoreN,
      holisticResult,
      paretoSweep,
      omitWeighted: isWaystoneActive,
    });
  }, [
    itemMode,
    customConfig.itemNameOrBase,
    customActiveCategory?.label,
    customSummary.useSpanBounds,
    customSummary.sMin,
    customSummary.sMax,
    customSummary.weightedActiveCount,
    selectedUnique,
    uniqueActiveCategory.label,
    uniqueDeltaCalc.sMin,
    uniqueDeltaCalc.sMax,
    uniqueDeltaCalc.weightedStatCount,
    uniqueDeltaCalc.isVariableModPool,
    activePresetId,
    presets,
    activeCategory.id,
    activeCategory.label,
    isWaystoneActive,
    thresholdCalc.maxScoreN,
    holisticResult,
    paretoSweep,
  ]);

  const tradeUrl = useMemo(() => {
    if (customTradeDisabled) return '';
    return appendTradeOverlayHash(
      buildTradeUrl(activeLeagueName, tradePayload),
      activeEditorOverlayContext
    );
  }, [customTradeDisabled, activeLeagueName, tradePayload, activeEditorOverlayContext]);

  const showFloatingToast = useCallback((message: string, durationMs = 3200) => {
    setShareToastMessage(message);
    window.setTimeout(() => {
      setShareToastMessage((curr) => (curr === message ? null : curr));
    }, durationMs);
  }, []);

  const paretoNeedsWeightedMods =
    isParetoSweepActive && paretoSweep.holisticWeightPct < 100 && thresholdCalc.maxScoreN <= 0;

  const handleOpenParetoBand = useCallback(
    (band: ParetoBand) => {
      if (paretoNeedsWeightedMods) {
        showFloatingToast('Select ≥1 weighted mod or set Balance to 100% Holistic');
        return;
      }
      const payload = buildTradePayload({
        category: activeCategory,
        baseType,
        weightedFilters: deduplicatedTradeFilters,
        requiredFilters: constraintGroupData.requiredFilters,
        extraStatGroups: constraintGroupData.extraStatGroups,
        notFilters: effectiveNotFilters,
        countGroups: constraintGroupData.countGroups,
        minWeightSum: thresholdCalc.effectiveMin,
        filters: effectiveQuickFilters,
        emptyPrefixStatId: database.emptyPrefixStatId,
        emptySuffixStatId: database.emptySuffixStatId,
        modifiersStatId,
        tradeCategories: database.tradeCategories,
        categorySlugOverrides,
        validRuneStatIds,
        paretoBandOverride: band,
      });
      const url = appendTradeOverlayHash(
        buildTradeUrl(activeLeagueName, payload),
        activeEditorOverlayContext
      );
      window.open(url, '_blank', 'noopener,noreferrer');
      setParetoOpenedIndices((prev) => {
        if (prev.has(band.index)) return prev;
        const next = new Set(prev);
        next.add(band.index);
        return next;
      });
    },
    [
      paretoNeedsWeightedMods,
      showFloatingToast,
      activeCategory,
      baseType,
      deduplicatedTradeFilters,
      constraintGroupData.requiredFilters,
      constraintGroupData.extraStatGroups,
      constraintGroupData.countGroups,
      effectiveNotFilters,
      thresholdCalc.effectiveMin,
      effectiveQuickFilters,
      database.emptyPrefixStatId,
      database.emptySuffixStatId,
      modifiersStatId,
      database.tradeCategories,
      categorySlugOverrides,
      validRuneStatIds,
      activeLeagueName,
      activeEditorOverlayContext,
    ]
  );

  const handleOpenNextParetoBand = useCallback(() => {
    if (paretoNeedsWeightedMods) {
      showFloatingToast('Select ≥1 weighted mod or set Balance to 100% Holistic');
      return;
    }
    if (!paretoNextBand) {
      if (paretoBands.length > 0) {
        showFloatingToast(
          `All ${paretoBands.length} Pareto bands opened — press Reset to sweep again`
        );
      }
      return;
    }
    handleOpenParetoBand(paretoNextBand);
  }, [
    paretoNeedsWeightedMods,
    paretoNextBand,
    paretoBands.length,
    handleOpenParetoBand,
    showFloatingToast,
  ]);

  const anyModalOpen =
    updateModalOpen ||
    Boolean(presetModalState) ||
    addCustomModModalOpen ||
    bulkPasteModalOpen ||
    pasteItemModalOpen ||
    equippedOverviewOpen ||
    metaTextModalOpen ||
    rareTextModalOpen ||
    uniqueTextModalOpen ||
    customTextModalOpen ||
    resistTunerModalOpen ||
    Boolean(mappingMod) ||
    Boolean(pendingImportBackup) ||
    welcomeModalOpen ||
    tradeOverlayModalOpen;

  const globalEnterStateRef = useRef({
    anyModalOpen,
    itemMode,
    isParetoSweepActive,
    customTradeDisabled,
    tradeUrl,
    handleOpenNextParetoBand,
  });
  globalEnterStateRef.current = {
    anyModalOpen,
    itemMode,
    isParetoSweepActive,
    customTradeDisabled,
    tradeUrl,
    handleOpenNextParetoBand,
  };

  useEffect(() => {
    const handleGlobalEnter = (e: KeyboardEvent) => {
      const current = globalEnterStateRef.current;
      const activeEl = document.activeElement as HTMLElement | null;
      const targetEl = e.target as HTMLElement | null;
      let isFocusVisibleInteractive = false;
      if (activeEl && (activeEl.tagName === 'BUTTON' || activeEl.tagName === 'A')) {
        try {
          isFocusVisibleInteractive = activeEl.matches(':focus-visible');
        } catch {
          isFocusVisibleInteractive = false;
        }
      }
      const hasDomDialog = Boolean(document.querySelector('[role="dialog"]'));
      if (
        !shouldTriggerGlobalEnterSearch({
          key: e.key,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          altKey: e.altKey,
          shiftKey: e.shiftKey,
          repeat: e.repeat,
          defaultPrevented: e.defaultPrevented,
          hasOpenModal: current.anyModalOpen || hasDomDialog,
          itemMode: current.itemMode,
          activeTagName: activeEl?.tagName ?? null,
          activeIsContentEditable: Boolean(activeEl?.isContentEditable),
          activeIsFocusVisibleInteractive: isFocusVisibleInteractive,
          targetTagName: targetEl?.tagName ?? null,
          targetIsContentEditable: Boolean(targetEl?.isContentEditable),
        })
      ) {
        return;
      }
      if (current.customTradeDisabled || !current.tradeUrl) {
        return;
      }
      e.preventDefault();
      if (current.isParetoSweepActive) {
        current.handleOpenNextParetoBand();
      } else {
        window.open(current.tradeUrl, '_blank', 'noopener,noreferrer');
      }
    };
    window.addEventListener('keydown', handleGlobalEnter);
    return () => window.removeEventListener('keydown', handleGlobalEnter);
  }, []);

  // Pre-evaluate pinned items on saved presets ONLY when presets/DB/mappings change (ZERO impact on affix click latency!)
  const pinnedEvaluationsByPresetId = useMemo(() => {
    const map = new Map<string, PinnedItemEvaluation>();
    for (const preset of presets) {
      if (!isPresetPinnable(preset) || !preset.pinnedItem?.rawText) continue;
      map.set(
        preset.id,
        evaluatePinnedItemAgainstPreset(preset.pinnedItem.rawText, preset, database, {
          includeSocketedRunes: false,
          customMods,
          manualMappings,
          vmaxOverrides,
          uniqueNameIndex,
        })
      );
    }
    return map;
  }, [presets, database, customMods, manualMappings, vmaxOverrides, uniqueNameIndex]);

  // Pre-resolve saved preset Trade URLs with each preset's own fresh `#ew=...` overlay hash
  // ONLY when presets/league/DB/mappings change (ZERO impact on live affix click latency!)
  const savedPresetTradeUrlsById = useMemo(() => {
    const map = new Map<string, string>();
    for (const preset of presets) {
      if (!isPresetPinnable(preset)) continue;
      map.set(
        preset.id,
        resolveSavedPresetTradeUrl(preset, activeLeagueName, database, {
          customMods,
          manualMappings,
          vmaxOverrides,
          uniqueNameIndex,
        })
      );
    }
    return map;
  }, [
    presets,
    activeLeagueName,
    database,
    customMods,
    manualMappings,
    vmaxOverrides,
    uniqueNameIndex,
  ]);

  const hasActiveWaystoneFilters =
    itemMode === 'rare' &&
    isWaystoneCategory(activeCategory) &&
    Boolean(
      (effectiveQuickFilters.waystoneTierMin ?? '').trim() ||
        (effectiveQuickFilters.waystoneTierMax ?? '').trim() ||
        (effectiveQuickFilters.waystoneDropChanceMin ?? '').trim() ||
        (effectiveQuickFilters.waystonePackSizeMin ?? '').trim() ||
        (effectiveQuickFilters.waystoneItemRarityMin ?? '').trim() ||
        (effectiveQuickFilters.waystoneRareMonstersMin ?? '').trim() ||
        (effectiveQuickFilters.waystoneMagicMonstersMin ?? '').trim() ||
        (effectiveQuickFilters.waystoneRevivesMin ?? '').trim()
    );

  const activeMappedCount =
    itemMode === 'unique'
      ? selectedUnique
        ? Math.max(uniqueDeltaCalc.mappedActiveCount, 1)
        : 0
      : mappedSelectedEntries.length + constraintGroupData.filterOnlyCount;

  // Live 4-tier resolution & matching same-text candidates for the currently open Stat ID Mapper modal
  const mappingModResolved = useMemo(() => {
    if (!mappingMod) return null;
    if (mappingMod.id.startsWith('unique::')) {
      const matchingLine = allActiveRollableUniqueStats.find(
        (line) =>
          selectedUnique && getUniqueStatMappingKey(uniqueActiveCategory.id, line) === mappingMod.id
      );
      if (matchingLine) {
        const res = resolvedUniqueStatByLineId.get(matchingLine.id);
        if (res) {
          return {
            statId: res.statId,
            statText: res.statText,
            isManual: res.isManual,
            resolutionTier: res.isManual
              ? ('user_override' as const)
              : res.source === 'category_base'
                ? ('verified_map' as const)
                : res.statId
                  ? ('unique' as const)
                  : ('unmapped' as const),
            allSameTextCandidates: res.allSameTextCandidates,
          };
        }
      }
    }
    return resolveModTradeStat(mappingMod, statLookupIndex, manualMappings);
  }, [
    mappingMod,
    manualMappings,
    statLookupIndex,
    allActiveRollableUniqueStats,
    selectedUnique,
    uniqueActiveCategory.id,
    resolvedUniqueStatByLineId,
  ]);

  // Handlers
  const handleCategoryChange = (newCategoryId: string) => {
    const nextCaps = getCategoryAffixCaps(newCategoryId, database.categories);
    setCategoryId(newCategoryId);
    setBaseType('');
    setSelectedMods([]);
    setCountGroupMins({});
    setSearchQuery('');
    setHolisticTarget((prev) => ({ ...prev, mode: 'off' }));
    setThresholdSettings((prev) => {
      if (isWaystoneCategory(newCategoryId)) {
        return {
          ...prev,
          targetMatchedMods: 4,
          waystoneMinScore: '',
        };
      }
      if (nextCaps.maxExplicitMods <= 2) {
        return prev.targetMatchedMods === nextCaps.maxExplicitMods
          ? prev
          : { ...prev, targetMatchedMods: nextCaps.maxExplicitMods };
      }
      return prev.targetMatchedMods > nextCaps.maxExplicitMods
        ? { ...prev, targetMatchedMods: nextCaps.maxExplicitMods }
        : prev;
    });
    setQuickFilters((prev) => ({
      ...prev,
      sort: adaptSortOptionForContext(prev.sort, newCategoryId, defenseSubtype),
    }));
  };

  const handleDefenseSubtypeChange = (nextDefense: DefenseSubtype) => {
    setDefenseSubtype(nextDefense);
    setHolisticTarget((prev) => ({
      ...prev,
      mode: adaptHolisticModeForContext(prev.mode, activeCategory.id, nextDefense),
    }));
    setQuickFilters((prev) => ({
      ...prev,
      sort: adaptSortOptionForContext(prev.sort, activeCategory.id, nextDefense),
    }));
    if (baseType && nextDefense !== 'all') {
      const matching = filterBaseItemsForCategory(
        database.basesByCategory?.[activeCategory.id],
        activeCategory,
        nextDefense
      );
      if (matching.length > 0 && !matching.some((entry) => entry.name === baseType)) {
        setBaseType('');
      } else if (
        (database.basesByCategory?.[activeCategory.id]?.length ?? 0) > 0 &&
        !matching.some((entry) => entry.name === baseType)
      ) {
        setBaseType('');
      }
    }
  };

  const handleApplyPastedItem = (plan: ItemLoadPlan, parsed: ParsedPoe2Item) => {
    setItemMode('rare');
    setCategoryId(plan.targetCategoryId);
    setDefenseSubtype(plan.targetDefenseSubtype);
    setBaseType(plan.targetBaseType);
    setSelectedMods(plan.selectedMods);
    setCountGroupMins({});
    setHolisticTarget(
      plan.holisticPlan.enabled
        ? { ...plan.holisticPlan.targetState }
        : { ...DEFAULT_HOLISTIC_TARGET, mode: 'off' }
    );
    setQuickFilters((prev) => ({
      ...prev,
      minSockets: plan.targetMinSockets,
      ...(isWaystoneCategory(plan.targetCategoryId) && parsed.waystoneTier != null
        ? { waystoneTierMin: String(parsed.waystoneTier) }
        : {}),
      sort: adaptSortOptionForContext(
        prev.sort,
        plan.targetCategoryId,
        plan.targetDefenseSubtype
      ),
    }));
    const planCaps = getCategoryAffixCaps(plan.targetCategoryId, database.categories);
    setThresholdSettings((prev) => ({
      ...prev,
      targetMatchedMods: Math.min(Math.max(1, plan.targetN), planCaps.maxExplicitMods),
      manualMinOverride: plan.manualMinOverride,
      isMinCleared: false,
    }));
    setSearchQuery('');
    setSharedSetupBannerVisible(false);
    setPasteItemModalOpen(false);

    const holisticSuffix = plan.holisticPlan.enabled
      ? ` + Holistic ${plan.holisticPlan.modeLabel} (${plan.holisticPlan.targetPerfectionPct}%)`
      : '';
    const toastMsg = `Loaded ${parsed.baseType ?? parsed.itemName} (${plan.selectedMods.length} ${
      plan.selectedMods.length === 1 ? 'mod' : 'mods'
    }${holisticSuffix}) into ${plan.targetCategoryMeta.label}.`;
    setShareToastMessage(toastMsg);
    window.setTimeout(() => {
      setShareToastMessage((curr) => (curr === toastMsg ? null : curr));
    }, 4000);
  };

  const handleApplyUniqueLoadPlan = (plan: UniqueLoadPlan) => {
    if (plan.isDay1Synthetic) {
      setCustomDay1Uniques((prev) => [
        plan.unique,
        ...prev.filter((u) => u.id !== plan.unique.id),
      ]);
    }
    setItemMode('unique');
    setSelectedUniqueId(plan.unique.id);
    setSelectedUniqueVariant(plan.variant);
    setSelectedUniqueStats(plan.selectedStats);
    setUniqueVaalMods([]);
    setUniqueVaalCountGroupMins({});
    setUniquePerfectionPct(plan.targetPerfectionPct);
    setUniqueManualMinOverride('');
    setUniqueIsMinCleared(false);
    if (plan.unique.variableModPool) {
      setUniqueTargetMatchedMods(plan.unique.maxRolledMods ?? 4);
    }
    setSharedSetupBannerVisible(false);
    setPasteItemModalOpen(false);

    const day1Suffix = plan.isDay1Synthetic ? ' [Day-1 Custom]' : '';
    const toastMsg = `Loaded ${plan.unique.name}${day1Suffix} into Unique Mode (Target ${plan.targetPerfectionPct}%).`;
    setShareToastMessage(toastMsg);
    window.setTimeout(() => {
      setShareToastMessage((curr) => (curr === toastMsg ? null : curr));
    }, 4000);
  };

  const handleToggleMod = useCallback((modId: string) => {
    setSelectedMods((prev) => {
      if (prev.some((m) => m.modId === modId)) {
        return prev.filter((m) => m.modId !== modId);
      }
      const targetMod = categoryModByIdRef.current.get(modId);
      const conflictingKinds = targetMod?.isPseudo
        ? getConflictingPseudoKinds(targetMod.pseudoKind)
        : [];
      const filteredPrev =
        conflictingKinds.length > 0
          ? prev.filter((m) => {
              const existingMod = categoryModByIdRef.current.get(m.modId);
              if (
                !existingMod?.isPseudo ||
                !existingMod.pseudoKind ||
                !conflictingKinds.includes(existingMod.pseudoKind)
              ) {
                return true;
              }
              // Auto-uncheck conflicting plain-weighted attribute pseudo while preserving REQ / NOT / COUNT
              return resolveModConstraintMode(m).mode !== 'weighted';
            })
          : prev;
      return [
        ...filteredPrev,
        { modId, multiplier: 1.0, mode: 'weighted', required: false, reqMin: '' },
      ];
    });
  }, []);

  const handleMultiplierChange = useCallback((modId: string, rawValue: string) => {
    const parsed = parseLocaleDecimal(rawValue);
    const allowNegative = isWaystoneActiveRef.current;
    const numeric =
      parsed === null
        ? 0
        : allowNegative
          ? Math.max(-100, Math.min(100, parsed))
          : Math.max(0, parsed);

    setSelectedMods((prev) => {
      const exists = prev.some((m) => m.modId === modId);
      if (exists) {
        return prev.map((m) =>
          m.modId === modId ? { ...m, multiplier: numeric, rawMultiplier: rawValue } : m
        );
      }
      const targetMod = categoryModByIdRef.current.get(modId);
      const conflictingKinds =
        numeric > 0 && targetMod?.isPseudo
          ? getConflictingPseudoKinds(targetMod.pseudoKind)
          : [];
      const filteredPrev =
        conflictingKinds.length > 0
          ? prev.filter((m) => {
              const existingMod = categoryModByIdRef.current.get(m.modId);
              if (
                !existingMod?.isPseudo ||
                !existingMod.pseudoKind ||
                !conflictingKinds.includes(existingMod.pseudoKind)
              ) {
                return true;
              }
              return resolveModConstraintMode(m).mode !== 'weighted';
            })
          : prev;
      // Typing a multiplier on an unselected mod automatically selects it for smooth workflow
      return [
        ...filteredPrev,
        { modId, multiplier: numeric, rawMultiplier: rawValue, mode: 'weighted', required: false, reqMin: '' },
      ];
    });
  }, []);

  const handleToggleMultiplierSign = useCallback((modId: string) => {
    if (!isWaystoneActiveRef.current) return;
    setSelectedMods((prev) => {
      const existing = prev.find((m) => m.modId === modId);
      if (!existing) {
        return [
          ...prev,
          {
            modId,
            multiplier: -1.0,
            rawMultiplier: '-1.0',
            mode: 'weighted',
            required: false,
            reqMin: '',
          },
        ];
      }
      const nextMult =
        existing.multiplier === 0
          ? -1.0
          : Math.max(-100, Math.min(100, -existing.multiplier));
      const nextRaw = Number.isInteger(nextMult) ? nextMult.toFixed(1) : String(nextMult);
      return prev.map((m) =>
        m.modId === modId ? { ...m, multiplier: nextMult, rawMultiplier: nextRaw } : m
      );
    });
  }, []);

  const handleCycleModMode = useCallback((modId: string) => {
    setSelectedMods((prev) => {
      const next = getNextModConstraintState(prev, modId);
      return prev.map((m) =>
        m.modId === modId
          ? {
              ...m,
              mode: next.mode,
              countGroup: next.countGroup,
              required: next.mode === 'req',
            }
          : m
      );
    });
  }, []);

  const handleReqMinChange = useCallback((modId: string, rawValue: string) => {
    setSelectedMods((prev) =>
      prev.map((m) => {
        if (m.modId !== modId) return m;
        const resolved = resolveModConstraintMode(m);
        if (resolved.mode === 'count') {
          return {
            ...m,
            mode: 'count',
            countGroup: resolved.countGroup,
            required: false,
            reqMin: rawValue,
          };
        }
        return {
          ...m,
          mode: 'req',
          countGroup: undefined,
          required: true,
          reqMin: rawValue,
        };
      })
    );
  }, []);

  const handleCountGroupMinChange = useCallback((group: number, min: number) => {
    setCountGroupMins((prev) => ({
      ...prev,
      [group]: Math.max(1, Math.floor(min)),
    }));
  }, []);

  const handleOpenMapper = useCallback((mod: ModDefinition) => {
    setMappingMod(mod);
  }, []);

  // === UNIQUE MODE HANDLERS ===
  const buildAutoSelectedStatsForUnique = useCallback(
    (unique: UniqueItemRecord, variantIndex: number): SelectedUniqueStatConfig[] => {
      // Variable-Mod-Pool Uniques (e.g. Heart of the Well with 71 possible mods) start unchecked by default
      if (unique.variableModPool) {
        return [];
      }
      const variantBase = getActiveUniqueBaseType(unique, variantIndex);
      const variantCategoryId =
        variantBase && variantBase !== unique.baseType
          ? resolveUniqueCategory(variantBase, unique.sourceFile, baseTypeCategoryMap).categoryId
          : unique.categoryId;
      const { rollableImplicits, rollableExplicits } = getActiveUniqueLines(unique, variantIndex);
      const baseLookup = buildCategoryBaseModLookup(database.modsByCategory[variantCategoryId]);
      const allRollable = [...rollableImplicits, ...rollableExplicits];
      const next: SelectedUniqueStatConfig[] = [];
      for (const stat of allRollable) {
        const res = resolveUniqueStatTradeId(
          stat,
          variantCategoryId,
          baseLookup,
          statLookupIndex,
          manualMappings
        );
        if (res.statId) {
          next.push({
            statLineId: stat.id,
            multiplier: 1.0,
            direction: stat.defaultDirection,
            required: false,
            reqValue: '',
          });
        }
      }
      return next;
    },
    [database.modsByCategory, baseTypeCategoryMap, statLookupIndex, manualMappings]
  );

  const handleSelectUnique = useCallback(
    (unique: UniqueItemRecord) => {
      const variant = unique.defaultVariant;
      setSelectedUniqueId(unique.id);
      setSelectedUniqueVariant(variant);
      setSelectedUniqueStats(buildAutoSelectedStatsForUnique(unique, variant));
      setUniqueTargetMatchedMods(unique.maxRolledMods ?? 4);
      setUniqueVaalMods([]);
      setUniqueVaalCountGroupMins({});
      setUniqueManualMinOverride('');
      setUniqueIsMinCleared(false);
      setUniqueQuickFilters((prev) => ({
        ...prev,
        rarity: 'unique',
        ...(unique.variableModPool ? {} : { modifiersMin: '', modifiersMax: '' }),
        sort: adaptSortOptionForContext(prev.sort, unique.categoryId, 'all'),
      }));
    },
    [buildAutoSelectedStatsForUnique]
  );

  const handleSelectUniqueVariant = useCallback(
    (variantIndex: number) => {
      if (!selectedUnique) return;
      const variantBase = getActiveUniqueBaseType(selectedUnique, variantIndex);
      const variantCategoryId =
        variantBase && variantBase !== selectedUnique.baseType
          ? resolveUniqueCategory(variantBase, selectedUnique.sourceFile, baseTypeCategoryMap).categoryId
          : selectedUnique.categoryId;
      setSelectedUniqueVariant(variantIndex);
      setSelectedUniqueStats(buildAutoSelectedStatsForUnique(selectedUnique, variantIndex));
      setUniqueManualMinOverride('');
      setUniqueIsMinCleared(false);
      setUniqueQuickFilters((prev) => ({
        ...prev,
        sort: adaptSortOptionForContext(prev.sort, variantCategoryId, 'all'),
      }));
    },
    [selectedUnique, baseTypeCategoryMap, buildAutoSelectedStatsForUnique]
  );

  const handleToggleUniqueStat = useCallback(
    (statLineId: string) => {
      setSelectedUniqueStats((prev) => {
        if (prev.some((s) => s.statLineId === statLineId)) {
          return prev.filter((s) => s.statLineId !== statLineId);
        }
        const line = allActiveRollableUniqueStats.find((l) => l.id === statLineId);
        return [
          ...prev,
          {
            statLineId,
            multiplier: 1.0,
            direction: line?.defaultDirection ?? 'up',
            required: false,
            reqValue: '',
          },
        ];
      });
    },
    [allActiveRollableUniqueStats]
  );

  const handleSelectAllUniqueRollable = useCallback(() => {
    if (!selectedUnique) return;
    setSelectedUniqueStats(
      allActiveRollableUniqueStats.map((stat) => {
        const existing = selectedUniqueStatMap.get(stat.id);
        return (
          existing ?? {
            statLineId: stat.id,
            multiplier: 1.0,
            direction: stat.defaultDirection,
            required: false,
            reqValue: '',
          }
        );
      })
    );
  }, [selectedUnique, allActiveRollableUniqueStats, selectedUniqueStatMap]);

  const handleClearAllUniqueRollable = useCallback(() => {
    setSelectedUniqueStats([]);
  }, []);

  const handleToggleUniqueStatDirection = useCallback(
    (statLineId: string) => {
      setSelectedUniqueStats((prev) => {
        const exists = prev.some((s) => s.statLineId === statLineId);
        if (exists) {
          return prev.map((s) =>
            s.statLineId === statLineId
              ? { ...s, direction: s.direction === 'down' ? 'up' : 'down' }
              : s
          );
        }
        const line = allActiveRollableUniqueStats.find((l) => l.id === statLineId);
        const flipped = (line?.defaultDirection ?? 'up') === 'down' ? 'up' : 'down';
        return [
          ...prev,
          { statLineId, multiplier: 1.0, direction: flipped, required: false, reqValue: '' },
        ];
      });
    },
    [allActiveRollableUniqueStats]
  );

  const handleUniqueStatMultiplierChange = useCallback(
    (statLineId: string, rawValue: string) => {
      const parsed = parseLocaleDecimal(rawValue);
      const numeric = parsed === null ? 0 : Math.max(0, parsed);
      setSelectedUniqueStats((prev) =>
        prev.map((s) =>
          s.statLineId === statLineId
            ? { ...s, multiplier: numeric, rawMultiplier: rawValue }
            : s
        )
      );
    },
    []
  );

  const handleToggleUniqueStatRequired = useCallback((statLineId: string) => {
    setSelectedUniqueStats((prev) =>
      prev.map((s) =>
        s.statLineId === statLineId
          ? { ...s, required: !s.required, excluded: false }
          : s
      )
    );
  }, []);

  const handleToggleUniqueStatExcluded = useCallback(
    (statLineId: string) => {
      setSelectedUniqueStats((prev) => {
        const existing = prev.find((s) => s.statLineId === statLineId);
        if (existing) {
          if (existing.excluded) {
            // Turning off NOT reverts back to weighted
            return prev.map((s) =>
              s.statLineId === statLineId ? { ...s, excluded: false } : s
            );
          }
          return prev.map((s) =>
            s.statLineId === statLineId
              ? { ...s, excluded: true, required: false, reqValue: '' }
              : s
          );
        }
        const line = allActiveRollableUniqueStats.find((l) => l.id === statLineId);
        return [
          ...prev,
          {
            statLineId,
            multiplier: 1.0,
            direction: line?.defaultDirection ?? 'up',
            required: false,
            excluded: true,
            reqValue: '',
          },
        ];
      });
    },
    [allActiveRollableUniqueStats]
  );

  const handleUniqueStatReqValueChange = useCallback((statLineId: string, rawValue: string) => {
    setSelectedUniqueStats((prev) =>
      prev.map((s) =>
        s.statLineId === statLineId
          ? { ...s, required: true, excluded: false, reqValue: rawValue }
          : s
      )
    );
  }, []);

  // === CUSTOM MODE HANDLERS & 1-CLICK CLONE BRIDGES ===
  const handleCustomSettingsChange = useCallback(
    (
      patch: Partial<
        Pick<
          SavedCustomConfig,
          'formula' | 'targetN' | 'perfectionPct' | 'manualMinOverride' | 'isMinCleared'
        >
      >
    ) => {
      setCustomConfig((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const handleAddCustomDbRow = useCallback((item: CustomDatabaseSearchItem) => {
    setCustomConfig((prev) => ({
      ...prev,
      rows: [
        ...prev.rows,
        {
          id: createCustomRowId(),
          enabled: true,
          label: item.text,
          tradeStatId: item.id,
          tradeStatType: extractTradeStatGroup(item.id, item.type),
          min: item.min ?? 0,
          max: item.max ?? 100,
          multiplier: 1,
          mode: 'weighted',
        },
      ],
    }));
  }, []);

  const handleAddCustomManualRow = useCallback(() => {
    setCustomConfig((prev) => ({
      ...prev,
      rows: [
        ...prev.rows,
        {
          id: createCustomRowId(),
          enabled: true,
          label: '',
          min: 0,
          max: 100,
          multiplier: 1,
          mode: 'weighted',
        },
      ],
    }));
  }, []);

  const handleLinkCustomRowToDb = useCallback(
    (rowId: string, item: CustomDatabaseSearchItem) => {
      setCustomConfig((prev) => ({
        ...prev,
        rows: prev.rows.map((r) =>
          r.id === rowId
            ? {
                ...r,
                label: r.label.trim() ? r.label : item.text,
                tradeStatId: item.id,
                tradeStatType: extractTradeStatGroup(item.id, item.type),
                ...(r.min === 0 && r.max === 100 && item.max !== undefined
                  ? {
                      min: item.min ?? 0,
                      max: item.max,
                    }
                  : {}),
              }
            : r
        ),
      }));
    },
    []
  );

  const handleUnlinkCustomRowFromDb = useCallback((rowId: string) => {
    setCustomConfig((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => {
        if (r.id !== rowId) return r;
        const { tradeStatId: _s, tradeStatType: _t, ...rest } = r;
        return rest;
      }),
    }));
  }, []);

  const handleToggleCustomRow = useCallback((rowId: string) => {
    setCustomConfig((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => (r.id === rowId ? { ...r, enabled: !r.enabled } : r)),
    }));
  }, []);

  const handleCustomRowLabelChange = useCallback((rowId: string, val: string) => {
    setCustomConfig((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => (r.id === rowId ? { ...r, label: val } : r)),
    }));
  }, []);

  const handleCustomRowMinChange = useCallback((rowId: string, rawVal: string) => {
    const parsed = parseLocaleDecimal(rawVal);
    setCustomConfig((prev) => ({
      ...prev,
      rows: prev.rows.map((r) =>
        r.id === rowId
          ? { ...r, rawMin: rawVal, min: parsed !== null ? parsed : r.min }
          : r
      ),
    }));
  }, []);

  const handleCustomRowMaxChange = useCallback((rowId: string, rawVal: string) => {
    const parsed = parseLocaleDecimal(rawVal);
    setCustomConfig((prev) => ({
      ...prev,
      rows: prev.rows.map((r) =>
        r.id === rowId
          ? { ...r, rawMax: rawVal, max: parsed !== null ? parsed : r.max }
          : r
      ),
    }));
  }, []);

  const handleCustomRowMultiplierChange = useCallback((rowId: string, rawVal: string) => {
    const parsed = parseLocaleDecimal(rawVal);
    setCustomConfig((prev) => ({
      ...prev,
      rows: prev.rows.map((r) =>
        r.id === rowId
          ? {
              ...r,
              rawMultiplier: rawVal,
              multiplier: parsed !== null ? parsed : r.multiplier,
            }
          : r
      ),
    }));
  }, []);

  const handleCustomRowFlipSign = useCallback((rowId: string) => {
    setCustomConfig((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => {
        if (r.id !== rowId) return r;
        const flipped = r.multiplier === 0 ? -1 : -r.multiplier;
        return { ...r, multiplier: flipped, rawMultiplier: undefined };
      }),
    }));
  }, []);

  const handleCustomRowCycleMode = useCallback((rowId: string) => {
    const order: CustomModMode[] = ['weighted', 'req', 'not'];
    setCustomConfig((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => {
        if (r.id !== rowId) return r;
        const nextMode = order[(order.indexOf(r.mode) + 1) % order.length];
        return {
          ...r,
          mode: nextMode,
          ...(nextMode !== 'req' ? { reqMin: '' } : {}),
        };
      }),
    }));
  }, []);

  const handleCustomRowReqMinChange = useCallback((rowId: string, rawVal: string) => {
    setCustomConfig((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => (r.id === rowId ? { ...r, reqMin: rawVal } : r)),
    }));
  }, []);

  const handleDeleteCustomRow = useCallback((rowId: string) => {
    setCustomConfig((prev) => ({
      ...prev,
      rows: prev.rows.filter((r) => r.id !== rowId),
    }));
  }, []);

  const handleClearAllCustomRows = useCallback(() => {
    setCustomConfig((prev) => ({ ...prev, rows: [] }));
  }, []);

  const handleCloneRareToCustom = useCallback(() => {
    const cloned = cloneRareToCustomConfig({
      categoryId: activeCategory.id,
      baseType,
      maxIlvl,
      targetMatchedMods: thresholdSettings.targetMatchedMods,
      targetPerfectionPct: thresholdSettings.targetPerfectionPct,
      selectedMods,
      availableMods: categoryMods,
      resolvedTradeByModId: resolvedTradeStatByModId,
      vmaxOverrides,
    });
    setCustomConfig(cloned);
    setCustomQuickFilters((prev) => ({
      ...prev,
      league: quickFilters.league,
    }));
    setItemMode('custom');
    showFloatingToast(
      `Cloned ${cloned.rows.length} ${cloned.rows.length === 1 ? 'mod' : 'mods'} from ${activeCategory.label} into Custom Mode.`
    );
  }, [
    activeCategory.id,
    activeCategory.label,
    baseType,
    maxIlvl,
    thresholdSettings.targetMatchedMods,
    thresholdSettings.targetPerfectionPct,
    selectedMods,
    categoryMods,
    resolvedTradeStatByModId,
    vmaxOverrides,
    quickFilters.league,
    showFloatingToast,
  ]);

  const handleCloneUniqueToCustom = useCallback(() => {
    if (!selectedUnique) return;
    const cloned = cloneUniqueToCustomConfig({
      unique: selectedUnique,
      rollableStats: allActiveRollableUniqueStats,
      selectedStats: selectedUniqueStats,
      resolvedStatByLineId: resolvedUniqueStatByLineId,
      vaalMods: uniqueCategoryVaalMods,
      selectedVaalMods: uniqueVaalMods,
      vaalResolvedTradeByModId: uniqueVaalResolvedTradeByModId,
      maxIlvl: DEFAULT_MAX_ILVL,
      vmaxOverrides,
      targetMatchedMods: uniqueTargetMatchedMods,
      perfectionPct: uniquePerfectionPct,
    });
    setCustomConfig(cloned);
    setCustomQuickFilters((prev) => ({
      ...prev,
      league: uniqueQuickFilters.league,
      rarity: 'unique',
    }));
    setItemMode('custom');
    showFloatingToast(
      `Cloned ${cloned.rows.length} ${cloned.rows.length === 1 ? 'stat' : 'stats'} from ${selectedUnique.name} into Custom Mode.`
    );
  }, [
    selectedUnique,
    allActiveRollableUniqueStats,
    selectedUniqueStats,
    resolvedUniqueStatByLineId,
    uniqueCategoryVaalMods,
    uniqueVaalMods,
    uniqueVaalResolvedTradeByModId,
    vmaxOverrides,
    uniqueTargetMatchedMods,
    uniquePerfectionPct,
    uniqueQuickFilters.league,
    showFloatingToast,
  ]);

  const handleOpenUniqueStatMapper = useCallback(
    (stat: UniqueStatLine) => {
      if (!selectedUnique) return;
      const syntheticMod: ModDefinition = {
        id: getUniqueStatMappingKey(uniqueActiveCategory.id, stat),
        group: `Unique::${selectedUnique.id}`,
        categoryId: uniqueActiveCategory.id,
        text: stat.normalizedTemplate,
        affixType: stat.section === 'implicit' ? 'implicit' : 'prefix',
        pool: 'base',
        isRangeMod: stat.isDualRange,
        isLocal: false,
        tiers: [
          {
            id: stat.id,
            name: selectedUnique.name,
            tierNumber: 1,
            requiredLevel: 1,
            values:
              stat.min !== undefined && stat.max !== undefined
                ? [{ min: stat.min, max: stat.max }]
                : [{ min: 1, max: 1 }],
          },
        ],
      };
      setMappingMod(syntheticMod);
    },
    [selectedUnique, uniqueActiveCategory.id]
  );

  const handleToggleUniqueVaalMod = useCallback((modId: string) => {
    setUniqueVaalMods((prev) => {
      if (prev.some((m) => m.modId === modId)) {
        return prev.filter((m) => m.modId !== modId);
      }
      return [...prev, { modId, multiplier: 1.0, mode: 'weighted', required: false, reqMin: '' }];
    });
  }, []);

  const handleUniqueVaalMultiplierChange = useCallback((modId: string, rawValue: string) => {
    const parsed = parseLocaleDecimal(rawValue);
    const numeric = parsed === null ? 0 : Math.max(0, parsed);
    setUniqueVaalMods((prev) => {
      if (prev.some((m) => m.modId === modId)) {
        return prev.map((m) =>
          m.modId === modId ? { ...m, multiplier: numeric, rawMultiplier: rawValue } : m
        );
      }
      return [
        ...prev,
        { modId, multiplier: numeric, rawMultiplier: rawValue, mode: 'weighted', required: false, reqMin: '' },
      ];
    });
  }, []);

  const handleUniqueVaalCycleMode = useCallback((modId: string) => {
    setUniqueVaalMods((prev) => {
      const next = getNextModConstraintState(prev, modId);
      return prev.map((m) =>
        m.modId === modId
          ? {
              ...m,
              mode: next.mode,
              countGroup: next.countGroup,
              required: next.mode === 'req',
            }
          : m
      );
    });
  }, []);

  const handleUniqueVaalReqMinChange = useCallback((modId: string, rawValue: string) => {
    setUniqueVaalMods((prev) =>
      prev.map((m) => {
        if (m.modId !== modId) return m;
        const resolved = resolveModConstraintMode(m);
        if (resolved.mode === 'count') {
          return { ...m, mode: 'count', countGroup: resolved.countGroup, required: false, reqMin: rawValue };
        }
        return { ...m, mode: 'req', countGroup: undefined, required: true, reqMin: rawValue };
      })
    );
  }, []);

  const handleUniqueVaalCountGroupMinChange = useCallback((group: number, min: number) => {
    setUniqueVaalCountGroupMins((prev) => ({
      ...prev,
      [group]: Math.max(1, Math.floor(min)),
    }));
  }, []);

  // === META-PRESET (BUILD MOD POOL) HANDLERS ===
  // Stable callbacks using aggregatedMetaPoolRef so clicking a row never re-renders sibling rows
  const handleToggleMetaMod = useCallback((poolKey: string) => {
    setMetaSelectedMods((prev) => {
      if (prev.some((m) => m.poolKey === poolKey)) {
        return prev.filter((m) => m.poolKey !== poolKey);
      }
      const entry = aggregatedMetaPoolRef.current?.byPoolKey.get(poolKey);
      if (!entry) return prev;
      const conflictingKinds = entry.isPseudo
        ? getConflictingPseudoKinds(entry.pseudoKind)
        : [];
      const filteredPrev =
        conflictingKinds.length > 0
          ? prev.filter((m) => {
              if (m.mode === 'not') return true;
              const existingEntry = aggregatedMetaPoolRef.current?.byPoolKey.get(m.poolKey);
              return !(
                existingEntry?.isPseudo &&
                existingEntry.pseudoKind &&
                conflictingKinds.includes(existingEntry.pseudoKind)
              );
            })
          : prev;
      return [
        ...filteredPrev,
        {
          poolKey: entry.poolKey,
          section: entry.section,
          text: entry.text,
          multiplier: 1.0,
          mode: 'weighted',
        },
      ];
    });
  }, []);

  const handleMetaMultiplierChange = useCallback((poolKey: string, rawValue: string) => {
    const parsed = parseLocaleDecimal(rawValue);
    const numeric = parsed === null ? 0 : Math.max(0, parsed);
    setMetaSelectedMods((prev) => {
      if (prev.some((m) => m.poolKey === poolKey)) {
        return prev.map((m) =>
          m.poolKey === poolKey
            ? { ...m, multiplier: numeric, rawMultiplier: rawValue }
            : m
        );
      }
      const entry = aggregatedMetaPoolRef.current?.byPoolKey.get(poolKey);
      if (!entry) return prev;
      const conflictingKinds =
        numeric > 0 && entry.isPseudo
          ? getConflictingPseudoKinds(entry.pseudoKind)
          : [];
      const filteredPrev =
        conflictingKinds.length > 0
          ? prev.filter((m) => {
              if (m.mode === 'not') return true;
              const existingEntry = aggregatedMetaPoolRef.current?.byPoolKey.get(m.poolKey);
              return !(
                existingEntry?.isPseudo &&
                existingEntry.pseudoKind &&
                conflictingKinds.includes(existingEntry.pseudoKind)
              );
            })
          : prev;
      return [
        ...filteredPrev,
        {
          poolKey: entry.poolKey,
          section: entry.section,
          text: entry.text,
          multiplier: numeric,
          rawMultiplier: rawValue,
          mode: 'weighted',
        },
      ];
    });
  }, []);

  const handleToggleMetaNotMode = useCallback((poolKey: string) => {
    setMetaSelectedMods((prev) => {
      const existing = prev.find((m) => m.poolKey === poolKey);
      if (existing) {
        const nextMode: 'weighted' | 'not' = existing.mode === 'not' ? 'weighted' : 'not';
        const entry = aggregatedMetaPoolRef.current?.byPoolKey.get(poolKey);
        const conflictingKinds =
          nextMode === 'weighted' && entry?.isPseudo
            ? getConflictingPseudoKinds(entry.pseudoKind)
            : [];
        return prev
          .filter((m) => {
            if (m.poolKey === poolKey || conflictingKinds.length === 0 || m.mode === 'not') {
              return true;
            }
            const otherEntry = aggregatedMetaPoolRef.current?.byPoolKey.get(m.poolKey);
            return !(
              otherEntry?.isPseudo &&
              otherEntry.pseudoKind &&
              conflictingKinds.includes(otherEntry.pseudoKind)
            );
          })
          .map((m) => (m.poolKey === poolKey ? { ...m, mode: nextMode } : m));
      }
      const entry = aggregatedMetaPoolRef.current?.byPoolKey.get(poolKey);
      if (!entry) return prev;
      return [
        ...prev,
        {
          poolKey: entry.poolKey,
          section: entry.section,
          text: entry.text,
          multiplier: 1.0,
          mode: 'not',
        },
      ];
    });
  }, []);

  const handleRemoveMetaMod = useCallback((poolKey: string) => {
    setMetaSelectedMods((prev) => prev.filter((m) => m.poolKey !== poolKey));
  }, []);

  const handleClearAllMetaMods = useCallback(() => {
    setMetaSelectedMods([]);
  }, []);

  const handleToggleMetaDefenseBase = useCallback((base: ConcreteDefenseSubtype) => {
    setMetaDefenseBases((prev) => {
      if (isAllDefenseBasesSelected(prev)) {
        return [base];
      }
      if (prev.includes(base)) {
        const next = prev.filter((b) => b !== base);
        return next.length === 0 ? [...ALL_CONCRETE_DEFENSE_BASES] : next;
      }
      const next = ALL_CONCRETE_DEFENSE_BASES.filter((b) => b === base || prev.includes(b));
      return next;
    });
  }, []);

  const handleSelectAllMetaDefenseBases = useCallback(() => {
    setMetaDefenseBases([...ALL_CONCRETE_DEFENSE_BASES]);
  }, []);

  const handleToggleMetaGearScope = useCallback((catId: string) => {
    setMetaGearScopeCategories((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  }, []);

  const showTransientToast = useCallback((message: string, durationMs = 3500) => {
    setShareToastMessage(message);
    window.setTimeout(() => {
      setShareToastMessage((curr) => (curr === message ? null : curr));
    }, durationMs);
  }, []);

  const handleApplyMetaTextImport = useCallback(
    (result: MetaPresetImportResult) => {
      setMetaSelectedMods(result.nextSelectedMods);
      setMetaTextModalOpen(false);
      const breakdown =
        result.notCount > 0
          ? `${result.weightedCount} weighted, ${result.notCount} NOT`
          : `${result.weightedCount} weighted`;
      showTransientToast(
        `Imported ${result.totalActiveCount} ${result.totalActiveCount === 1 ? 'mod' : 'mods'} (${breakdown})`
      );
    },
    [showTransientToast]
  );

  const handleApplyRareTextImport = useCallback(
    (result: RarePresetImportResult) => {
      setSelectedMods(result.nextSelectedMods);
      setRareTextModalOpen(false);
      const parts: string[] = [];
      if (result.penaltyCount > 0) {
        if (result.bonusCount > 0) parts.push(`+${result.bonusCount} bonus`);
        parts.push(`-${result.penaltyCount} penalty`);
      } else if (result.weightedCount > 0) {
        parts.push(`${result.weightedCount} weighted`);
      }
      if (result.reqCount > 0) parts.push(`${result.reqCount} REQ`);
      if (result.notCount > 0) parts.push(`${result.notCount} NOT`);
      if (result.countModeCount > 0) parts.push(`${result.countModeCount} COUNT`);
      const breakdown = parts.length > 0 ? ` (${parts.join(', ')})` : '';
      showTransientToast(
        `Imported ${result.totalActiveCount} ${result.totalActiveCount === 1 ? 'mod' : 'mods'}${breakdown}`
      );
    },
    [showTransientToast]
  );

  const handleApplyUniqueTextImport = useCallback(
    (result: UniquePresetImportResult) => {
      setSelectedUniqueStats(result.nextSelectedUniqueStats);
      setUniqueVaalMods(result.nextSelectedVaalMods);
      setUniqueTextModalOpen(false);
      const parts: string[] = [];
      if (result.weightedCount > 0) parts.push(`${result.weightedCount} weighted`);
      if (result.reqCount > 0) parts.push(`${result.reqCount} REQ`);
      if (result.notCount > 0) parts.push(`${result.notCount} NOT`);
      const breakdown = parts.length > 0 ? ` (${parts.join(', ')})` : '';
      showTransientToast(
        `Imported ${result.totalActiveCount} Unique ${result.totalActiveCount === 1 ? 'mod' : 'mods'}${breakdown}`
      );
    },
    [showTransientToast]
  );

  const handleApplyCustomTextImport = useCallback(
    (result: CustomPresetImportResult) => {
      setCustomConfig((prev) => ({
        ...prev,
        rows: result.nextRows,
      }));
      setCustomTextModalOpen(false);
      showTransientToast(
        `Imported ${result.totalRowCount} custom ${result.totalRowCount === 1 ? 'row' : 'rows'} (${result.linkedCount} DB · ${result.manualCount} Manual)`
      );
    },
    [showTransientToast]
  );

  const applyMetaConfigToSlot = useCallback(
    (metaConfig: SavedMetaPresetConfig, targetCategoryId: string, presetName?: string) => {
      const projected = projectMetaPresetToSlot({
        metaConfig,
        metaPresetName: presetName,
        targetCategoryId,
        currentCategoryId: categoryId,
        currentDefenseSubtype: defenseSubtype,
        currentBaseType: baseType,
        currentHolisticTarget: holisticTarget,
        rareMaxIlvl: maxIlvl,
        database,
        customMods,
        statIndex: statLookupIndex,
      });

      setItemMode('rare');
      setCategoryId(projected.categoryId);
      setDefenseSubtype(projected.defenseSubtype);
      setBaseType(projected.baseType);
      setSelectedMods(projected.selectedMods);
      setCountGroupMins({});
      setHolisticTarget(projected.holisticTarget);
      const projectedCaps = getCategoryAffixCaps(projected.categoryId, database.categories);
      setThresholdSettings((prev) =>
        prev.targetMatchedMods > projectedCaps.maxExplicitMods
          ? { ...prev, targetMatchedMods: projectedCaps.maxExplicitMods }
          : prev
      );
      setQuickFilters((prev) => ({
        ...prev,
        sort: adaptSortOptionForContext(
          prev.sort,
          projected.categoryId,
          projected.defenseSubtype
        ),
      }));
      setSearchQuery('');
      setSharedSetupBannerVisible(false);
      showTransientToast(projected.toastMessage, 3500);
    },
    [
      categoryId,
      defenseSubtype,
      baseType,
      holisticTarget,
      maxIlvl,
      database,
      customMods,
      statLookupIndex,
      showTransientToast,
    ]
  );

  const handleApplyMetaPresetToSlot = useCallback(
    (targetCategoryId: string) => {
      applyMetaConfigToSlot(
        currentMetaConfig,
        targetCategoryId,
        activeMetaPresetName ?? undefined
      );
    },
    [applyMetaConfigToSlot, currentMetaConfig, activeMetaPresetName]
  );

  const handleApplySavedMetaPreset = useCallback(
    (preset: SavedPreset) => {
      if (!preset.metaConfig) return;
      applyMetaConfigToSlot(preset.metaConfig, activeCategory.id, preset.name);
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setSidebarOpen(false);
      }
    },
    [applyMetaConfigToSlot, activeCategory.id]
  );

  const showHydrationWarningToast = useCallback((message: string) => {
    setHydrationWarningToast(message);
    window.setTimeout(() => {
      setHydrationWarningToast((current) => (current === message ? null : current));
    }, 7000);
  }, []);

  const handleEditSavedMetaPreset = useCallback(
    (preset: SavedPreset) => {
      if (!preset.metaConfig) return;
      const hydrated = hydrateMetaPresetAgainstDb({
        presetName: preset.name,
        metaConfig: preset.metaConfig,
        database: databaseRef.current,
        customMods: customModsRef.current,
      });
      const cfg = hydrated.config;
      setItemMode('meta');
      setMetaGearScopeCategories([...cfg.gearScopeCategories]);
      setMetaDefenseBases([...cfg.defenseBases]);
      setMetaMaxIlvl(cfg.maxIlvl);
      setMetaAutoHolisticArmour(cfg.autoHolisticArmour);
      setMetaAutoHolisticWeapon(cfg.autoHolisticWeapon);
      setMetaSelectedMods(cfg.selectedMods.map((m) => ({ ...m })));
      setMetaSearchQuery('');
      setActiveMetaPresetName(preset.name);
      setSharedSetupBannerVisible(false);
      if (hydrated.warningMessage) {
        showHydrationWarningToast(hydrated.warningMessage);
      }
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setSidebarOpen(false);
      }
    },
    [showHydrationWarningToast]
  );

  const handleOpenAddCustomModModal = useCallback(() => {
    setAddCustomModModalOpen(true);
  }, []);

  const handleOpenBulkPasteModal = useCallback(() => {
    setBulkPasteModalOpen(true);
  }, []);

  const handleDatabaseUpdated = async (newDb: ModDatabase, diff?: DatabaseUpdateDiff) => {
    await saveDatabaseToIndexedDB(newDb);
    setDatabase(newDb);
    if (!newDb.modsByCategory[categoryId] && newDb.categories[0]) {
      setCategoryId(newDb.categories[0].id);
      setSelectedMods([]);
    }
    if (diff) {
      const summary = formatDatabaseUpdateDiffSummary(diff);
      setDbUpdateDiffToast(summary);
      window.setTimeout(() => {
        setDbUpdateDiffToast((current) =>
          current?.headline === summary.headline ? null : current
        );
      }, 9000);
    }
  };

  const handleResetToStarter = async () => {
    await clearDatabaseFromIndexedDB();
    const starter = createStarterDatabase();
    setDatabase(starter);
    setCategoryId('armour.gloves');
    setDefenseSubtype('str');
    setBaseType('');
    setMaxIlvl(DEFAULT_MAX_ILVL);
    setSelectedMods([]);
    setCountGroupMins({});
    setThresholdSettings(DEFAULT_THRESHOLD_SETTINGS);
    setHolisticTarget(DEFAULT_HOLISTIC_TARGET);
    setQuickFilters((prev) => ({
      ...DEFAULT_QUICK_FILTERS,
      league: prev.league,
    }));
  };

  const showLeagueToast = (type: 'success' | 'warning', message: string, durationMs = 4500) => {
    setLeagueFeedback({ type, message });
    window.setTimeout(() => {
      setLeagueFeedback((current) => (current?.message === message ? null : current));
    }, durationMs);
  };

  const handleLeaguesUpdated = (fetchedLeagues: string[], sourceLabel: string) => {
    const detection = detectNewChallengeLeague(
      leagueState.fetchedLeagues,
      fetchedLeagues,
      quickFilters.league,
      leagueState.customLeagues
    );
    const result = applyFetchedLeagues(leagueState, quickFilters.league, fetchedLeagues);
    setLeagueState(result.nextState);

    if (detection.previousLeagueMissing && detection.autoFallbackLeague) {
      setQuickFilters((prev) => ({ ...prev, league: detection.autoFallbackLeague! }));
      setUniqueQuickFilters((prev) => ({ ...prev, league: detection.autoFallbackLeague! }));
      setCustomQuickFilters((prev) => ({ ...prev, league: detection.autoFallbackLeague! }));
      setNewLeaguePrompt(null);
      showLeagueToast(
        'success',
        `Previous league ended — switched to ${detection.autoFallbackLeague} (${sourceLabel})`,
        5500
      );
      return;
    }

    if (detection.newTopLeague) {
      setNewLeaguePrompt(detection.newTopLeague);
      showLeagueToast(
        'success',
        `Synced ${fetchedLeagues.length} PoE 2 leagues via ${sourceLabel} · New league: ${detection.newTopLeague}`
      );
      return;
    }

    if (result.nextSelectedLeague !== quickFilters.league) {
      setQuickFilters((prev) => ({ ...prev, league: result.nextSelectedLeague }));
      setUniqueQuickFilters((prev) => ({ ...prev, league: result.nextSelectedLeague }));
      setCustomQuickFilters((prev) => ({ ...prev, league: result.nextSelectedLeague }));
    }
    showLeagueToast(
      'success',
      result.switchedToNewChallenge
        ? `Synced ${fetchedLeagues.length} PoE 2 leagues via ${sourceLabel} · switched to ${result.nextSelectedLeague}`
        : `Synced ${fetchedLeagues.length} PoE 2 leagues via ${sourceLabel}`
    );
  };

  const handleRefreshLeagues = async () => {
    setIsRefreshingLeagues(true);
    setLeagueFeedback(null);
    try {
      const res = await fetchActivePoe2Leagues();
      if (res.leagues && res.leagues.length > 0) {
        handleLeaguesUpdated(res.leagues, res.sourceLabel ?? 'poe.ninja');
      } else {
        console.warn(
          '[ExileWeight] League refresh failed:',
          res.diagnosticDetail ?? res.proxyServerError ?? res.warning
        );
        showLeagueToast(
          'warning',
          'Could not reach league API — using cached list or "+ Custom league..."',
          6000
        );
      }
    } finally {
      setIsRefreshingLeagues(false);
    }
  };

  const handleAddCustomLeague = (leagueName: string) => {
    const clean = leagueName.trim();
    if (!clean) return;
    setLeagueState((prev) => addCustomLeagueToState(prev, clean));
    setQuickFilters((prev) => ({ ...prev, league: clean }));
    setUniqueQuickFilters((prev) => ({ ...prev, league: clean }));
    setCustomQuickFilters((prev) => ({ ...prev, league: clean }));
    showLeagueToast('success', `Added and selected custom league "${clean}".`, 3000);
  };

  const handleAssignManualStat = (mod: ModDefinition, stat: TradeStatEntry) => {
    const primaryRepoeKey = getPrimaryRepoeStatKey(mod);
    const expectedPoolType = getPreferredPoolTypesForMod(mod)[0];
    const statPoolType = (stat.type || (stat.id.includes('.') ? stat.id.split('.')[0] : 'explicit')).toLowerCase();

    setManualMappings((prev) => {
      const next = { ...prev };
      if (mod.isPseudo && mod.pseudoKind) {
        delete next[mod.id];
        next[getPseudoManualMappingKey(mod.pseudoKind)] = {
          statId: stat.id,
          statText: stat.text,
        };
      } else if (primaryRepoeKey && statPoolType === expectedPoolType) {
        // Store overrides keyed by RePoE internal stat_id when mapping within the mod's pool so all 28 categories
        // and hybrids sharing this RePoE stat inherit the fix automatically.
        delete next[mod.id];
        next[getRepoeManualMappingKey(primaryRepoeKey)] = {
          statId: stat.id,
          statText: stat.text,
        };
      } else {
        next[mod.id] = { statId: stat.id, statText: stat.text };
      }
      return next;
    });
  };

  const handleClearManualMapping = (mod: ModDefinition) => {
    const primaryRepoeKey = getPrimaryRepoeStatKey(mod);
    setManualMappings((prev) => {
      const next = { ...prev };
      delete next[mod.id];
      if (mod.isPseudo && mod.pseudoKind) {
        delete next[getPseudoManualMappingKey(mod.pseudoKind)];
      }
      if (primaryRepoeKey) {
        delete next[getRepoeManualMappingKey(primaryRepoeKey)];
      }
      return next;
    });
  };

  const handleResetAllManualMappings = async (): Promise<number> => {
    const clearedCount = Object.keys(manualMappingsRef.current).length;
    clearAllManualMappings();
    setManualMappings({});

    // Immediately re-apply built-in VERIFIED_REPOE_TRADE_MAP + automatic matching to loaded mod pools
    // without touching saved presets, folders, custom Essences, active league, or re-downloading RePoE.
    const remapped = remapAllCategoryMods(database.modsByCategory, database.tradeStats, {});
    const updatedDb: ModDatabase = {
      ...database,
      modsByCategory: remapped.modsByCategory,
    };
    setDatabase(updatedDb);
    if (updatedDb.source === 'repoe') {
      await saveDatabaseToIndexedDB(updatedDb);
    }

    const toastMsg = `Restored factory Trade Stat ID mappings (cleared ${clearedCount} ${
      clearedCount === 1 ? 'override' : 'overrides'
    }).`;
    setShareToastMessage(toastMsg);
    window.setTimeout(() => {
      setShareToastMessage((curr) => (curr === toastMsg ? null : curr));
    }, 4500);

    return clearedCount;
  };

  // Custom / Essence Mod & Inline Vmax Override Handlers
  const handleAddCustomMod = (mod: CustomEssenceMod) => {
    setCustomMods((prev) => [...prev, mod]);
  };

  const handleBulkImportCustomMods = (importedMods: CustomEssenceMod[]) => {
    if (importedMods.length === 0) return;
    setCustomMods((prev) => {
      const next = [...prev];
      for (const mod of importedMods) {
        const existingIdx = next.findIndex(
          (item) =>
            item.categoryId === mod.categoryId &&
            item.affixType === mod.affixType &&
            item.tradeStatId === mod.tradeStatId
        );
        if (existingIdx >= 0) {
          // Preserve existing ID so any active selections/presets stay linked while updating roll values
          next[existingIdx] = {
            ...mod,
            id: next[existingIdx].id,
          };
        } else {
          next.push(mod);
        }
      }
      return next;
    });
  };

  const handleDeleteCustomMod = useCallback((modId: string) => {
    setCustomMods((prev) => prev.filter((m) => m.id !== modId));
    setSelectedMods((prev) => prev.filter((m) => m.modId !== modId));
    setVmaxOverrides((prev) => {
      if (!(modId in prev)) return prev;
      const next = { ...prev };
      delete next[modId];
      return next;
    });
  }, []);

  const handleSetVmaxOverride = useCallback((modId: string, value: number) => {
    if (!Number.isFinite(value) || value <= 0) return;
    setVmaxOverrides((prev) => ({
      ...prev,
      [modId]: Math.round(value * 1000) / 1000,
    }));
  }, []);

  const handleClearVmaxOverride = useCallback((modId: string) => {
    setVmaxOverrides((prev) => {
      if (!(modId in prev)) return prev;
      const next = { ...prev };
      delete next[modId];
      return next;
    });
  }, []);

  // Folder & Preset Handlers
  const showSidebarToast = (type: 'success' | 'error', message: string, durationMs = 3000) => {
    setBackupStatus({ type, message });
    window.setTimeout(() => {
      setBackupStatus((current) => (current?.message === message ? null : current));
    }, durationMs);
  };

  const handleCreateFolder = (name: string, parentId: string | null = null): string => {
    const id = `folder-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    setFolders((prev) => {
      const safeParentId =
        parentId && prev.some((f) => f.id === parentId) && canCreateSubfolder(parentId, prev)
          ? parentId
          : null;
      const siblingCount = getChildFolders(safeParentId, prev).length;
      const newFolder: PresetFolder = {
        id,
        name,
        parentId: safeParentId,
        order: siblingCount,
        icon: 'folder',
        color: 'slate',
        isExpanded: true,
        createdAt: now,
      };
      const withParentExpanded = safeParentId
        ? expandFolderAndAncestors(prev, safeParentId)
        : prev;
      return [...withParentExpanded, newFolder];
    });
    return id;
  };

  const handleUpdateFolder = (
    folderId: string,
    patch: { name?: string; icon?: FolderIconId; color?: FolderColorId }
  ) => {
    setFolders((prev) =>
      prev.map((f) =>
        f.id === folderId
          ? {
              ...f,
              ...(patch.name !== undefined ? { name: patch.name.trim() || f.name } : {}),
              ...(patch.icon !== undefined ? { icon: patch.icon } : {}),
              ...(patch.color !== undefined ? { color: patch.color } : {}),
            }
          : f
      )
    );
  };

  const handleToggleFolder = (folderId: string) => {
    setFolders((prev) =>
      prev.map((f) => (f.id === folderId ? { ...f, isExpanded: !f.isExpanded } : f))
    );
  };

  const handleDeleteFolder = (
    folderId: string,
    strategy: 'move-to-parent' | 'delete-all'
  ) => {
    const result = deleteFolderWithStrategy(folders, presets, folderId, strategy);
    setFolders(result.folders);
    setPresets(result.presets);
  };

  const handleMoveFolder = (sourceId: string, target: FolderDropTarget) => {
    setFolders((prev) => moveFolder(prev, sourceId, target));
  };

  const handleMovePreset = (presetId: string, target: PresetDropTarget) => {
    setPresets((prev) => movePreset(prev, folders, presetId, target));
    if (target.type === 'folder' && target.folderId) {
      setFolders((prev) => expandFolderAndAncestors(prev, target.folderId!));
    }
  };

  const buildCurrentUniqueConfig = (): SavedUniqueConfig | undefined => {
    if (!selectedUnique) return undefined;
    const activeVaalMins: CountGroupMins = {};
    for (const info of uniqueDeltaCalc.activeVaalCountGroups) {
      activeVaalMins[info.group] = info.effectiveMin;
    }
    const cleanVaal = normalizeSavedSelectedMods(uniqueVaalMods);
    return {
      uniqueId: selectedUnique.id,
      uniqueName: selectedUnique.name,
      baseType: activeUniqueBaseType || selectedUnique.baseType,
      variant: selectedUniqueVariant,
      selectedStats: selectedUniqueStats.map((s) => ({
        statLineId: s.statLineId,
        multiplier: s.multiplier,
        direction: s.direction,
        ...(s.required ? { required: true } : {}),
        ...(s.excluded ? { excluded: true } : {}),
        ...(s.required && s.reqValue?.trim() ? { reqValue: s.reqValue.trim() } : {}),
      })),
      ...(cleanVaal.length > 0 ? { vaalMods: cleanVaal } : {}),
      ...(Object.keys(activeVaalMins).length > 0 ? { vaalCountGroupMins: activeVaalMins } : {}),
      perfectionPct: uniquePerfectionPct,
      ...(selectedUnique.variableModPool ? { targetMatchedMods: uniqueTargetMatchedMods } : {}),
      ...(uniqueManualMinOverride.trim() !== ''
        ? { manualMinOverride: uniqueManualMinOverride.trim() }
        : {}),
      ...(uniqueIsMinCleared ? { isMinCleared: true } : {}),
    };
  };

  const buildCleanCustomConfigForSave = (): SavedCustomConfig => ({
    ...customConfig,
    rows: customConfig.rows.map((r) => ({
      id: r.id,
      enabled: r.enabled,
      label: r.label,
      ...(r.tradeStatId ? { tradeStatId: r.tradeStatId } : {}),
      ...(r.tradeStatType ? { tradeStatType: r.tradeStatType } : {}),
      min: r.min,
      max: r.max,
      multiplier: r.multiplier,
      mode: r.mode,
      ...(r.mode === 'req' && r.reqMin?.trim() ? { reqMin: r.reqMin.trim() } : {}),
    })),
  });

  const handleSavePreset = (name: string, folderId: string | null, note: string = '') => {
    const cleanNote = normalizePresetNote(note);
    const now = new Date().toISOString();
    const isSavingMeta = itemMode === 'meta';
    const isSavingCustom = itemMode === 'custom';
    const uniqueConfig = itemMode === 'unique' ? buildCurrentUniqueConfig() : undefined;
    const isSavingUnique = itemMode === 'unique' && Boolean(uniqueConfig);

    const activeCountMins: CountGroupMins = {};
    for (const info of activeCountGroups) {
      activeCountMins[info.group] = info.effectiveMin;
    }

    const newPreset: SavedPreset = isSavingMeta
      ? {
          id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name,
          note: cleanNote,
          folderId,
          order: 0,
          createdAt: now,
          updatedAt: now,
          presetType: 'meta',
          itemMode: 'meta',
          metaConfig: currentMetaConfig,
          categoryId: currentMetaConfig.gearScopeCategories[0] ?? activeCategory.id,
          defenseSubtype: 'all',
          baseType: '',
          maxIlvl: metaMaxIlvl,
          selectedMods: [],
          threshold: { ...DEFAULT_THRESHOLD_SETTINGS },
          filters: { ...quickFilters },
          tradeUrl: '',
        }
      : isSavingCustom
        ? {
            id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name,
            note: cleanNote,
            folderId,
            order: 0,
            createdAt: now,
            updatedAt: now,
            presetType: 'custom',
            itemMode: 'custom',
            customConfig: buildCleanCustomConfigForSave(),
            categoryId: customConfig.categoryId || '',
            defenseSubtype: 'all',
            baseType: customConfig.itemNameOrBase.trim(),
            maxIlvl: DEFAULT_MAX_ILVL,
            selectedMods: [],
            threshold: {
              targetMatchedMods: customConfig.targetN === 'all' ? 6 : customConfig.targetN,
              targetPerfectionPct: customConfig.perfectionPct,
              manualMinOverride: customConfig.manualMinOverride ?? '',
              isMinCleared: Boolean(customConfig.isMinCleared),
            },
            filters: { ...customQuickFilters },
            tradeUrl: customTradeDisabled ? '' : tradeUrl,
          }
        : isSavingUnique
          ? {
              id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name,
              note: cleanNote,
              folderId,
              order: 0,
              createdAt: now,
              updatedAt: now,
              presetType: 'unique',
              itemMode: 'unique',
              uniqueConfig,
              categoryId: uniqueActiveCategory.id,
              defenseSubtype: 'all',
              baseType: activeUniqueBaseType || selectedUnique!.baseType,
              maxIlvl: DEFAULT_MAX_ILVL,
              selectedMods: uniqueConfig!.vaalMods ?? [],
              threshold: {
                targetMatchedMods: isVariablePoolUnique ? uniqueTargetMatchedMods : 1,
                targetPerfectionPct: uniquePerfectionPct,
                manualMinOverride: uniqueManualMinOverride,
                isMinCleared: uniqueIsMinCleared,
              },
              filters: {
                ...uniqueQuickFilters,
                rarity: 'unique',
                openPrefix: false,
                openSuffix: false,
                ...(isVariablePoolUnique ? {} : { modifiersMin: '', modifiersMax: '' }),
              },
              tradeUrl,
            }
          : {
              id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name,
              note: cleanNote,
              folderId,
              order: 0,
              createdAt: now,
              updatedAt: now,
              categoryId: activeCategory.id,
              defenseSubtype,
              baseType,
              maxIlvl,
              selectedMods: normalizeSavedSelectedMods(selectedMods, isWaystoneActive),
              ...(Object.keys(activeCountMins).length > 0 ? { countGroupMins: activeCountMins } : {}),
              threshold: { ...thresholdSettings },
              filters: { ...quickFilters },
              ...(holisticTarget.mode !== 'off' ? { holisticTarget: { ...holisticTarget } } : {}),
              ...(paretoSweep.enabled ? { paretoSweep: { ...paretoSweep } } : {}),
              tradeUrl,
            };
    if (isSavingMeta) {
      setActiveMetaPresetName(name);
      setActivePresetId(null);
    } else {
      setActivePresetId(newPreset.id);
    }
    setPresets((prev) => {
      const existingInFolder = getPresetsInFolder(folderId, prev, folders);
      const shiftedOrderMap = new Map<string, number>();
      existingInFolder.forEach((p, idx) => shiftedOrderMap.set(p.id, idx + 1));
      const updatedPrev = prev.map((p) =>
        shiftedOrderMap.has(p.id) ? { ...p, order: shiftedOrderMap.get(p.id)! } : p
      );
      return [newPreset, ...updatedPrev];
    });
    if (folderId) {
      setFolders((prev) => expandFolderAndAncestors(prev, folderId));
    }
  };

  const handleLoadPreset = (preset: SavedPreset) => {
    if ((preset.presetType === 'meta' || preset.itemMode === 'meta') && preset.metaConfig) {
      setActivePresetId(null);
      handleEditSavedMetaPreset(preset);
      return;
    }

    if ((preset.presetType === 'custom' || preset.itemMode === 'custom') && preset.customConfig) {
      const normalizedCustom =
        normalizeSavedCustomConfig(preset.customConfig) ?? createDefaultCustomConfig();
      const normalizedFilters = normalizeQuickTradeFilters(preset.filters);
      setItemMode('custom');
      setCustomConfig(normalizedCustom);
      setCustomQuickFilters(normalizedFilters);
      setActivePresetId(preset.id);
      setSharedSetupBannerVisible(false);
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setSidebarOpen(false);
      }
      return;
    }

    if (preset.itemMode === 'unique' && preset.uniqueConfig) {
      const cfg = preset.uniqueConfig;
      const hydrated = hydrateUniquePresetAgainstDb({
        presetName: preset.name,
        uniqueConfig: {
          ...cfg,
          vaalMods: normalizeSavedSelectedMods(cfg.vaalMods),
        },
        database,
      });
      const resolvedUniqueId = hydrated.unique?.id ?? cfg.uniqueId;
      const targetCatId = hydrated.unique?.categoryId ?? preset.categoryId;
      const isVariablePool = Boolean(hydrated.unique?.variableModPool);
      const vaalPool = (database.modsByCategory[targetCatId] ?? []).filter(
        (m) => m.pool === 'corrupted'
      );
      const resolvedVaal = resolveSelectedModsForCategory(
        hydrated.config.vaalMods ?? [],
        vaalPool,
        manualMappings
      );
      const normalizedFilters = normalizeQuickTradeFilters(preset.filters);

      setItemMode('unique');
      setSelectedUniqueId(resolvedUniqueId);
      setSelectedUniqueVariant(hydrated.config.variant);
      setSelectedUniqueStats(
        hydrated.config.selectedStats.map((st) => ({
          statLineId: st.statLineId,
          multiplier: st.multiplier,
          direction: st.direction,
          required: Boolean(st.required),
          ...(st.excluded ? { excluded: true } : {}),
          reqValue: st.reqValue ?? '',
        }))
      );
      setUniqueVaalMods(resolvedVaal);
      setUniqueVaalCountGroupMins(normalizeCountGroupMins(cfg.vaalCountGroupMins));
      setUniquePerfectionPct(cfg.perfectionPct);
      setUniqueManualMinOverride(cfg.manualMinOverride ?? '');
      setUniqueIsMinCleared(Boolean(cfg.isMinCleared));
      setUniqueTargetMatchedMods(
        typeof cfg.targetMatchedMods === 'number' && cfg.targetMatchedMods >= 1
          ? Math.min(hydrated.unique?.maxRolledMods ?? 4, Math.floor(cfg.targetMatchedMods))
          : hydrated.unique?.maxRolledMods ?? 4
      );
      setUniqueQuickFilters({
        ...normalizedFilters,
        rarity: 'unique',
        openPrefix: false,
        openSuffix: false,
        ...(isVariablePool ? {} : { modifiersMin: '', modifiersMax: '' }),
        sort: adaptSortOptionForContext(normalizedFilters.sort, targetCatId, 'all', database.categories),
      });
      if (hydrated.warningMessage) {
        showHydrationWarningToast(hydrated.warningMessage);
      }
      setActivePresetId(preset.id);
      setSharedSetupBannerVisible(false);
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setSidebarOpen(false);
      }
      return;
    }

    const normalizedMods = normalizeSavedSelectedMods(
      preset.selectedMods,
      isWaystoneCategory(preset.categoryId)
    );
    const hydratedRare = hydrateRarePresetAgainstDb({
      presetName: preset.name,
      categoryId: preset.categoryId,
      defenseSubtype: preset.defenseSubtype,
      baseType: preset.baseType ?? '',
      maxIlvl: preset.maxIlvl,
      selectedMods: normalizedMods,
      database,
      customMods,
    });
    const snapshotMods = buildCategoryModsSnapshot(
      database,
      hydratedRare.categoryId,
      hydratedRare.defenseSubtype,
      preset.maxIlvl,
      customMods,
      new Set(hydratedRare.selectedMods.map((m) => m.modId))
    );
    const resolvedSelections = resolveSelectedModsForCategory(
      hydratedRare.selectedMods,
      snapshotMods,
      manualMappings
    );

    const restoredHolistic = normalizeHolisticTarget(preset.holisticTarget);
    const normalizedFilters = normalizeQuickTradeFilters(preset.filters);

    const safePresetBase =
      hydratedRare.baseType && isNormalRareDroppableBase({ name: hydratedRare.baseType })
        ? hydratedRare.baseType
        : '';

    setItemMode('rare');
    setCategoryId(hydratedRare.categoryId);
    setDefenseSubtype(hydratedRare.defenseSubtype);
    setBaseType(safePresetBase);
    setMaxIlvl(preset.maxIlvl);
    setSelectedMods(resolvedSelections);
    setCountGroupMins(normalizeCountGroupMins(preset.countGroupMins));
    const loadedCaps = getCategoryAffixCaps(hydratedRare.categoryId, database.categories);
    setThresholdSettings({
      ...DEFAULT_THRESHOLD_SETTINGS,
      ...preset.threshold,
      waystoneMinScore:
        typeof preset.threshold.waystoneMinScore === 'string'
          ? preset.threshold.waystoneMinScore
          : '',
      targetMatchedMods: Math.min(
        Math.max(1, preset.threshold.targetMatchedMods),
        loadedCaps.maxExplicitMods
      ),
    });
    setHolisticTarget({
      ...restoredHolistic,
      mode: adaptHolisticModeForContext(
        restoredHolistic.mode,
        hydratedRare.categoryId,
        hydratedRare.defenseSubtype,
        false,
        database.categories
      ),
    });
    setParetoSweep(normalizeParetoSweepState(preset.paretoSweep));
    setParetoOpenedIndices(new Set());
    setQuickFilters({
      ...normalizedFilters,
      sort: adaptSortOptionForContext(
        normalizedFilters.sort,
        hydratedRare.categoryId,
        hydratedRare.defenseSubtype,
        database.categories
      ),
    });
    if (hydratedRare.warningMessage) {
      showHydrationWarningToast(hydratedRare.warningMessage);
    }
    setActivePresetId(preset.id);
    setSearchQuery('');
    setSharedSetupBannerVisible(false);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  };

  const handleEditPresetSave = (
    presetId: string,
    name: string,
    folderId: string | null,
    note: string
  ) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const cleanNote = normalizePresetNote(note);
    const now = new Date().toISOString();
    setPresets((prev) => {
      const target = prev.find((p) => p.id === presetId);
      if (!target) return prev;
      let next = prev.map((p) =>
        p.id === presetId
          ? {
              ...p,
              name: trimmed,
              note: cleanNote,
              updatedAt: now,
            }
          : p
      );
      if ((target.folderId ?? null) !== (folderId ?? null)) {
        next = movePreset(next, folders, presetId, { type: 'folder', folderId });
      }
      return next;
    });
    if (folderId) {
      setFolders((prev) => expandFolderAndAncestors(prev, folderId));
    }
    showSidebarToast('success', `Saved changes to "${trimmed}".`);
  };

  const handleOverwritePresetSave = (
    presetId: string,
    name: string,
    folderId: string | null,
    note: string
  ) => {
    const target = presets.find((p) => p.id === presetId);
    if (!target) return;
    const trimmed = name.trim() || target.name;
    const cleanNote = normalizePresetNote(note);
    const now = new Date().toISOString();
    const isSavingMeta = itemMode === 'meta';
    const isSavingCustom = itemMode === 'custom';
    const uniqueConfig = itemMode === 'unique' ? buildCurrentUniqueConfig() : undefined;
    const isSavingUnique = itemMode === 'unique' && Boolean(uniqueConfig);

    const activeCountMins: CountGroupMins = {};
    for (const info of activeCountGroups) {
      activeCountMins[info.group] = info.effectiveMin;
    }
    setPresets((prev) => {
      let next = prev.map((p) =>
        p.id === presetId
          ? isSavingMeta
            ? {
                ...p,
                name: trimmed,
                note: cleanNote,
                updatedAt: now,
                presetType: 'meta' as const,
                itemMode: 'meta' as const,
                metaConfig: currentMetaConfig,
                uniqueConfig: undefined,
                customConfig: undefined,
                categoryId: currentMetaConfig.gearScopeCategories[0] ?? activeCategory.id,
                defenseSubtype: 'all' as const,
                baseType: '',
                maxIlvl: metaMaxIlvl,
                selectedMods: [],
                countGroupMins: undefined,
                threshold: { ...DEFAULT_THRESHOLD_SETTINGS },
                filters: { ...quickFilters },
                holisticTarget: undefined,
                paretoSweep: undefined,
                pinnedItem: undefined,
                tradeUrl: '',
              }
            : isSavingCustom
              ? {
                  ...p,
                  name: trimmed,
                  note: cleanNote,
                  updatedAt: now,
                  presetType: 'custom' as const,
                  itemMode: 'custom' as const,
                  customConfig: buildCleanCustomConfigForSave(),
                  uniqueConfig: undefined,
                  metaConfig: undefined,
                  categoryId: customConfig.categoryId || '',
                  defenseSubtype: 'all' as const,
                  baseType: customConfig.itemNameOrBase.trim(),
                  maxIlvl: DEFAULT_MAX_ILVL,
                  selectedMods: [],
                  countGroupMins: undefined,
                  threshold: {
                    targetMatchedMods: customConfig.targetN === 'all' ? 6 : customConfig.targetN,
                    targetPerfectionPct: customConfig.perfectionPct,
                    manualMinOverride: customConfig.manualMinOverride ?? '',
                    isMinCleared: Boolean(customConfig.isMinCleared),
                  },
                  filters: { ...customQuickFilters },
                  holisticTarget: undefined,
                  paretoSweep: undefined,
                  pinnedItem: undefined,
                  tradeUrl: customTradeDisabled ? '' : tradeUrl,
                }
              : isSavingUnique
                ? {
                    ...p,
                    name: trimmed,
                    note: cleanNote,
                    updatedAt: now,
                    presetType: 'unique' as const,
                    itemMode: 'unique' as const,
                    uniqueConfig,
                    metaConfig: undefined,
                    customConfig: undefined,
                    categoryId: uniqueActiveCategory.id,
                    defenseSubtype: 'all' as const,
                    baseType: activeUniqueBaseType || selectedUnique!.baseType,
                    maxIlvl: DEFAULT_MAX_ILVL,
                    selectedMods: uniqueConfig!.vaalMods ?? [],
                    countGroupMins: undefined,
                    threshold: {
                      targetMatchedMods: isVariablePoolUnique ? uniqueTargetMatchedMods : 1,
                      targetPerfectionPct: uniquePerfectionPct,
                      manualMinOverride: uniqueManualMinOverride,
                      isMinCleared: uniqueIsMinCleared,
                    },
                    filters: {
                      ...uniqueQuickFilters,
                      rarity: 'unique' as const,
                      openPrefix: false,
                      openSuffix: false,
                      ...(isVariablePoolUnique ? {} : { modifiersMin: '', modifiersMax: '' }),
                    },
                    holisticTarget: undefined,
                    paretoSweep: undefined,
                    tradeUrl,
                  }
                : {
                    ...p,
                    name: trimmed,
                    note: cleanNote,
                    updatedAt: now,
                    presetType: undefined,
                    itemMode: undefined,
                    uniqueConfig: undefined,
                    metaConfig: undefined,
                    customConfig: undefined,
                    categoryId: activeCategory.id,
                    defenseSubtype,
                    baseType,
                    maxIlvl,
                    selectedMods: normalizeSavedSelectedMods(selectedMods, isWaystoneActive),
                    countGroupMins: Object.keys(activeCountMins).length > 0 ? activeCountMins : undefined,
                    threshold: { ...thresholdSettings },
                    filters: { ...quickFilters },
                    holisticTarget: holisticTarget.mode !== 'off' ? { ...holisticTarget } : undefined,
                    paretoSweep: paretoSweep.enabled ? { ...paretoSweep } : undefined,
                    tradeUrl,
                  }
          : p
      );
      if ((target.folderId ?? null) !== (folderId ?? null)) {
        next = movePreset(next, folders, presetId, { type: 'folder', folderId });
      }
      return next;
    });
    if (isSavingMeta) {
      setActiveMetaPresetName(trimmed);
      setActivePresetId(null);
    } else {
      setActivePresetId(presetId);
    }
    if (folderId) {
      setFolders((prev) => expandFolderAndAncestors(prev, folderId));
    }
    showSidebarToast('success', `Updated "${trimmed}" with current setup.`);
  };

  const handlePinItemToPreset = (presetId: string, rawText: string | null) => {
    const target = presets.find((p) => p.id === presetId);
    if (!target || !isPresetPinnable(target)) return;
    const trimmed = typeof rawText === 'string' ? rawText.trim() : '';
    const now = new Date().toISOString();
    setPresets((prev) =>
      prev.map((p) => {
        if (p.id !== presetId) return p;
        const { pinnedItem: _prevPinned, ...rest } = p;
        return trimmed
          ? {
              ...rest,
              updatedAt: now,
              pinnedItem: { rawText: trimmed, pinnedAt: Date.now() },
            }
          : {
              ...rest,
              updatedAt: now,
            };
      })
    );
    showSidebarToast(
      'success',
      trimmed
        ? `Pinned equipped item to "${target.name}".`
        : `Unpinned equipped item from "${target.name}".`
    );
  };

  const handleOpenOverwritePresetModal = (presetId: string) => {
    const target = presets.find((p) => p.id === presetId);
    if (!target) return;
    setPresetModalState({ mode: 'overwrite', preset: target });
  };

  const handleDuplicatePreset = (
    sourcePresetId: string,
    newName: string,
    targetFolderId: string | null
  ) => {
    const result = duplicatePresetInList(
      presets,
      folders,
      sourcePresetId,
      newName,
      targetFolderId
    );
    if (!result.duplicated) return;
    setPresets(result.presets);
    if (result.duplicated.folderId) {
      setFolders((prev) => expandFolderAndAncestors(prev, result.duplicated!.folderId!));
    }
    showSidebarToast('success', `Duplicated preset as "${result.duplicated.name}".`);
  };

  const handleDeletePreset = (presetId: string) => {
    setPresets((prev) => prev.filter((p) => p.id !== presetId));
    setActivePresetId((prev) => (prev === presetId ? null : prev));
  };

  const handleCopyTradeLink = async () => {
    try {
      await navigator.clipboard.writeText(tradeUrl);
    } catch {
      const el = document.createElement('textarea');
      el.value = tradeUrl;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopiedHeaderLink(true);
    window.setTimeout(() => setCopiedHeaderLink(false), 1800);
  };

  const handleShareSetup = async () => {
    let hash: string;
    if (itemMode === 'meta') {
      hash = encodeSharedSetupToHash({
        itemMode: 'meta',
        metaConfig: currentMetaConfig,
        categoryId: currentMetaConfig.gearScopeCategories[0] ?? activeCategory.id,
        defenseSubtype: 'all',
        baseType: '',
        maxIlvl: metaMaxIlvl,
        selectedMods: [],
        categoryModById: new Map(),
        manualMappings,
        threshold: DEFAULT_THRESHOLD_SETTINGS,
        filters: quickFilters,
      });
    } else if (itemMode === 'custom') {
      hash = encodeSharedSetupToHash({
        itemMode: 'custom',
        customConfig: buildCleanCustomConfigForSave(),
        categoryId: customConfig.categoryId || '',
        defenseSubtype: 'all',
        baseType: customConfig.itemNameOrBase.trim(),
        maxIlvl: DEFAULT_MAX_ILVL,
        selectedMods: [],
        categoryModById: new Map(),
        manualMappings,
        threshold: {
          targetMatchedMods: customConfig.targetN === 'all' ? 6 : customConfig.targetN,
          targetPerfectionPct: customConfig.perfectionPct,
          manualMinOverride: customConfig.manualMinOverride ?? '',
          isMinCleared: Boolean(customConfig.isMinCleared),
        },
        filters: customQuickFilters,
      });
    } else if (itemMode === 'unique' && selectedUnique) {
      const uniqueConfig = buildCurrentUniqueConfig()!;
      const vaalModMap = new Map<string, ModDefinition>(
        uniqueCategoryVaalMods.map((m) => [m.id, m])
      );
      hash = encodeSharedSetupToHash({
        itemMode: 'unique',
        uniqueConfig,
        categoryId: uniqueActiveCategory.id,
        defenseSubtype: 'all',
        baseType: activeUniqueBaseType || selectedUnique.baseType,
        maxIlvl: DEFAULT_MAX_ILVL,
        selectedMods: uniqueVaalMods,
        countGroupMins: uniqueConfig.vaalCountGroupMins,
        categoryModById: vaalModMap,
        manualMappings,
        threshold: {
          targetMatchedMods: isVariablePoolUnique ? uniqueTargetMatchedMods : 1,
          targetPerfectionPct: uniquePerfectionPct,
          manualMinOverride: uniqueManualMinOverride,
          isMinCleared: uniqueIsMinCleared,
        },
        filters: {
          ...uniqueQuickFilters,
          rarity: 'unique',
          openPrefix: false,
          openSuffix: false,
          ...(isVariablePoolUnique ? {} : { modifiersMin: '', modifiersMax: '' }),
        },
      });
    } else {
      const activeCountMins: CountGroupMins = {};
      for (const info of activeCountGroups) {
        activeCountMins[info.group] = info.effectiveMin;
      }
      hash = encodeSharedSetupToHash({
        itemMode: 'rare',
        categoryId: activeCategory.id,
        defenseSubtype,
        baseType,
        maxIlvl,
        selectedMods,
        countGroupMins: activeCountMins,
        categoryModById,
        manualMappings,
        threshold: thresholdSettings,
        filters: quickFilters,
        holisticTarget,
        ...(paretoSweep.enabled ? { paretoSweep } : {}),
      });
    }
    const shareUrl = `${window.location.origin}${window.location.pathname}${hash}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const el = document.createElement('textarea');
      el.value = shareUrl;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setSharedHeaderSetup(true);
    window.setTimeout(() => setSharedHeaderSetup(false), 1800);
    const toastMsg = 'Share setup link copied to clipboard!';
    setShareToastMessage(toastMsg);
    window.setTimeout(() => {
      setShareToastMessage((curr) => (curr === toastMsg ? null : curr));
    }, 3200);
  };

  const triggerJsonDownload = (payload: BackupPayload, filename: string) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSaveCategorySlugOverride = useCallback(
    (catId: string, slug: string | null) => {
      setCategorySlugOverrides((prev) => {
        const next = { ...prev };
        const cleanSlug = slug?.trim() ?? '';
        if (!cleanSlug) {
          delete next[catId];
        } else {
          next[catId] = cleanSlug;
        }
        return next;
      });
    },
    []
  );

  const handleExportBackup = () => {
    const payload = createBackupPayload(
      folders,
      presets,
      manualMappings,
      customMods,
      vmaxOverrides,
      categorySlugOverrides,
      resistTunerProfile
    );
    triggerJsonDownload(
      payload,
      `exileweight-backup-${new Date().toISOString().slice(0, 10)}.json`
    );
    showSidebarToast('success', 'Backup exported (.json).');
  };

  const handleExportFolder = (folderId: string) => {
    const subtree = extractFolderSubtreeForExport(folderId, folders, presets);
    if (!subtree) return;
    const payload = createBackupPayload(subtree.folders, subtree.presets, {}, [], {});
    const slug =
      subtree.rootFolder.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'folder';
    triggerJsonDownload(
      payload,
      `exileweight-folder-${slug}-${new Date().toISOString().slice(0, 10)}.json`
    );
    showSidebarToast(
      'success',
      `Exported "${subtree.rootFolder.name}" (${subtree.folders.length} ${
        subtree.folders.length === 1 ? 'folder' : 'folders'
      }, ${subtree.presets.length} ${subtree.presets.length === 1 ? 'preset' : 'presets'}).`,
      3500
    );
  };

  const applyReplaceBackup = (imported: BackupPayload) => {
    setFolders(imported.folders);
    setPresets(imported.presets);
    setManualMappings(imported.manualMappings);
    if (imported.customMods) {
      setCustomMods(imported.customMods);
    }
    if (imported.vmaxOverrides) {
      setVmaxOverrides(imported.vmaxOverrides);
    }
    if (imported.categorySlugOverrides) {
      setCategorySlugOverrides(imported.categorySlugOverrides);
    }
    if (imported.resistTunerProfile) {
      setResistTunerProfile(imported.resistTunerProfile);
    }
    const customCount = imported.customMods?.length ?? 0;
    const overrideCount = Object.keys(imported.vmaxOverrides ?? {}).length;
    const extras = [
      customCount > 0 ? `${customCount} custom mods` : '',
      overrideCount > 0 ? `${overrideCount} Vmax overrides` : '',
    ].filter(Boolean);
    showSidebarToast(
      'success',
      `Replaced with ${imported.presets.length} presets & ${imported.folders.length} folders${
        extras.length > 0 ? ` (${extras.join(', ')})` : ''
      }.`,
      4000
    );
  };

  const handleImportBackup = (rawJson: string) => {
    try {
      const imported = parseBackupJson(rawJson);
      if (folders.length > 0 || presets.length > 0) {
        setPendingImportBackup(imported);
      } else {
        applyReplaceBackup(imported);
      }
    } catch (err) {
      setBackupStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to import backup file.',
      });
    }
  };

  const handleConfirmImportMerge = () => {
    if (!pendingImportBackup) return;
    const merged = mergeImportedBackup(
      {
        folders,
        presets,
        manualMappings,
        customMods,
        vmaxOverrides,
        categorySlugOverrides,
        resistTunerProfile,
      },
      pendingImportBackup
    );
    setFolders(merged.folders);
    setPresets(merged.presets);
    setManualMappings(merged.manualMappings);
    setCustomMods(merged.customMods);
    setVmaxOverrides(merged.vmaxOverrides);
    setCategorySlugOverrides(merged.categorySlugOverrides);
    if (merged.resistTunerProfile) {
      setResistTunerProfile(merged.resistTunerProfile);
    }
    setPendingImportBackup(null);
    showSidebarToast(
      'success',
      `Merged +${merged.addedPresetCount} ${
        merged.addedPresetCount === 1 ? 'preset' : 'presets'
      } & +${merged.addedFolderCount} ${
        merged.addedFolderCount === 1 ? 'folder' : 'folders'
      } into your workspace.`,
      4000
    );
  };

  const handleConfirmImportReplace = () => {
    if (!pendingImportBackup) return;
    const target = pendingImportBackup;
    setPendingImportBackup(null);
    applyReplaceBackup(target);
  };

  const handleCloseWelcomeModal = (dontShowAgain: boolean) => {
    setWelcomeGuideDismissed(dontShowAgain);
    setWelcomeModalOpen(false);
    setWelcomeOpenedManually(false);
  };

  const metaEligibleCategories = useMemo(
    () => database.categories.filter((c) => isCategoryEligibleForMetaPreset(c)),
    [database.categories]
  );

  const metaApplyTargetCategory = useMemo(() => {
    if (isCategoryEligibleForMetaPreset(activeCategory)) return activeCategory;
    const firstScopedId = metaGearScopeCategories[0];
    if (firstScopedId) {
      const found = database.categories.find((c) => c.id === firstScopedId);
      if (found && isCategoryEligibleForMetaPreset(found)) return found;
    }
    return metaEligibleCategories[0] ?? activeCategory;
  }, [activeCategory, metaGearScopeCategories, database.categories, metaEligibleCategories]);

  // Lazy O(1) lookup over disabled Meta-eligible categories — only computed while the Import/Export modal is open
  // and never depends on metaSelectedMods so row click latency stays < 2ms.
  const metaDisabledScopeLookup = useMemo(() => {
    if (!metaTextModalOpen) return null;
    const activeSet = new Set(metaGearScopeCategories);
    const disabledCategoryIds = metaEligibleCategories
      .filter((c) => !activeSet.has(c.id))
      .map((c) => c.id);
    if (disabledCategoryIds.length === 0) return null;
    const disabledPool = aggregateMetaModPool({
      gearScopeCategories: disabledCategoryIds,
      defenseBases: metaDefenseBases,
      maxIlvl: metaMaxIlvl,
      database,
      customMods,
      essenceExclusiveOnly: metaEssenceExclusiveOnly,
      statIndex: statLookupIndex,
    });
    return buildMetaDisabledScopeLookup(
      disabledPool,
      metaEligibleCategories.map((c) => c.id)
    );
  }, [
    metaTextModalOpen,
    metaGearScopeCategories,
    metaEligibleCategories,
    metaDefenseBases,
    metaMaxIlvl,
    database,
    customMods,
    metaEssenceExclusiveOnly,
    statLookupIndex,
  ]);

  // Lazy narrowed pool for Rare / Craft Export / Import modal — computed ONLY while open
  // so normal affix click latency remains strictly < 2ms.
  const rareTextExportPool = useMemo(() => {
    if (!rareTextModalOpen) return null;
    const holisticStatNames: Record<string, string> = {
      ar: 'Armour',
      ev: 'Evasion',
      es: 'Energy Shield',
      pdps: 'pDPS',
      edps: 'eDPS',
      dps: 'Total DPS',
    };
    const holisticSummaryLabel =
      holisticResult.isActive && holisticResult.stats.length > 0
        ? holisticResult.stats
            .map((s) => holisticStatNames[s.key] ?? s.shortLabel)
            .join(' + ')
        : null;
    return buildRarePresetExportPool({
      category: activeCategory,
      baseType,
      defenseSubtype,
      maxIlvl,
      categoryMods,
      selectedMods,
      vmaxOverrides,
      holisticLocalModIds: holisticResult.isActive ? holisticResult.localModIds : null,
      holisticSummaryLabel,
      allCategoryMods: database.modsByCategory[activeCategory.id] ?? categoryMods,
      categoryBases,
    });
  }, [
    rareTextModalOpen,
    activeCategory,
    baseType,
    defenseSubtype,
    maxIlvl,
    categoryMods,
    selectedMods,
    vmaxOverrides,
    holisticResult.isActive,
    holisticResult.localModIds,
    holisticResult.stats,
    database.modsByCategory,
    categoryBases,
  ]);

  // Lazy export pool for Unique Mode Export / Import modal — computed ONLY while open
  // so normal affix click latency remains strictly < 2ms.
  const uniqueTextExportPool = useMemo(() => {
    if (!uniqueTextModalOpen || !selectedUnique) return null;
    const variantLabel =
      selectedUnique.variants.length >= 2
        ? selectedUnique.variants[selectedUniqueVariant - 1] ?? null
        : null;
    return buildUniquePresetExportPool({
      unique: selectedUnique,
      activeBaseType: activeUniqueBaseType || selectedUnique.baseType,
      activeCategoryLabel: uniqueActiveCategory.label,
      variantLabel,
      rollableImplicits: activeUniqueLines.rollableImplicits,
      rollableExplicits: activeUniqueLines.rollableExplicits,
      fixedLines: activeUniqueLines.fixedLines,
      vaalMods: uniqueCategoryVaalMods,
      maxIlvl,
      vmaxOverrides,
    });
  }, [
    uniqueTextModalOpen,
    selectedUnique,
    selectedUniqueVariant,
    activeUniqueBaseType,
    uniqueActiveCategory.label,
    activeUniqueLines.rollableImplicits,
    activeUniqueLines.rollableExplicits,
    activeUniqueLines.fixedLines,
    uniqueCategoryVaalMods,
    maxIlvl,
    vmaxOverrides,
  ]);

  // Group categories for clean <optgroup> selector (includes Flasks & Charms, Endgame / Farming, and dynamic Patch 1.0 'other' group)
  const groupedCategories = useMemo(() => {
    const groups: Array<{ group: ItemCategoryMeta['group']; label: string; items: ItemCategoryMeta[] }> = [
      { group: 'armour', label: CATEGORY_GROUP_LABELS.armour, items: [] },
      { group: 'offhand', label: CATEGORY_GROUP_LABELS.offhand, items: [] },
      { group: 'jewellery', label: CATEGORY_GROUP_LABELS.jewellery, items: [] },
      { group: 'jewel', label: CATEGORY_GROUP_LABELS.jewel, items: [] },
      { group: 'flask', label: CATEGORY_GROUP_LABELS.flask, items: [] },
      { group: 'endgame', label: CATEGORY_GROUP_LABELS.endgame, items: [] },
      { group: 'weapon', label: CATEGORY_GROUP_LABELS.weapon, items: [] },
      { group: 'other', label: CATEGORY_GROUP_LABELS.other, items: [] },
    ];
    for (const cat of database.categories) {
      const target = groups.find((g) => g.group === cat.group) ?? groups[groups.length - 1];
      if (target) target.items.push(cat);
    }
    return groups.filter((g) => g.items.length > 0);
  }, [database.categories]);

  const totalDbMods = useMemo(
    () => Object.values(database.modsByCategory).reduce((sum, arr) => sum + arr.length, 0),
    [database.modsByCategory]
  );

  const dbBadgeTooltip = useMemo(() => {
    const ts = database.sourceTimestamps;
    const baseLine = `${database.source === 'starter' ? 'Starter Demo' : 'Full RePoE Database'} · ${totalDbMods.toLocaleString()} mods · ${totalDbUniques.toLocaleString()} uniques · ${database.categories.length} classes`;
    const fmt = (iso?: string | null) => (iso ? formatUpdatedTimestamp(iso) : 'not synced');
    const sourceLines = [
      `RePoE: ${fmt(ts?.repoe ?? (database.source === 'repoe' ? database.updatedAt : undefined))}`,
      `Trade Stats: ${fmt(ts?.tradeStats)}`,
      `Trade Slugs: ${database.tradeCategories?.length ? `${database.tradeCategories.length} live (${fmt(ts?.tradeFilters)})` : 'derived'}`,
      `PoB2 Uniques: ${fmt(ts?.pob2Uniques)}`,
      `Leagues: ${fmt(ts?.leagues ?? leagueState.updatedAt ?? undefined)}`,
    ];
    return `${baseLine}\n${sourceLines.join(' | ')}`;
  }, [database, totalDbMods, totalDbUniques, leagueState.updatedAt]);

  const dbIsStale = useMemo(
    () => database.source === 'repoe' && isDatabaseStale(database.updatedAt),
    [database.source, database.updatedAt]
  );

  return (
    <div className="min-h-screen bg-[#0c0c0e] text-[#ecebe6]">
      {/* Global Non-Blocking Status / Diff / Hydration / New League Toasts */}
      <div className="fixed bottom-14 right-5 z-[60] flex flex-col items-end gap-2 max-w-md pointer-events-none">
        {newLeaguePrompt && (
          <div
            role="status"
            data-testid="new-league-toast"
            className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-2 rounded-lg bg-[#161a2e] border border-[#3b82f6]/60 text-xs text-[#dbeafe] shadow-2xl"
          >
            <span>
              New league detected: <strong className="text-[#f8fafc]">{newLeaguePrompt}</strong>
            </span>
            <button
              type="button"
              data-testid="new-league-switch-btn"
              onClick={() => {
                setQuickFilters((prev) => ({ ...prev, league: newLeaguePrompt }));
                setUniqueQuickFilters((prev) => ({ ...prev, league: newLeaguePrompt }));
                setCustomQuickFilters((prev) => ({ ...prev, league: newLeaguePrompt }));
                setNewLeaguePrompt(null);
                showLeagueToast('success', `Switched active league to ${newLeaguePrompt}`, 3500);
              }}
              className="px-2 py-0.5 rounded bg-[#2563eb] hover:bg-[#3b82f6] text-[#ffffff] font-semibold text-[11px] cursor-pointer whitespace-nowrap"
            >
              Switch
            </button>
            <button
              type="button"
              onClick={() => setNewLeaguePrompt(null)}
              aria-label="Dismiss new league alert"
              className="p-0.5 rounded text-[#93c5fd] hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {dbUpdateDiffToast && (
          <div
            role="status"
            data-testid="db-update-diff-toast"
            className={`pointer-events-auto flex items-start gap-2 px-3.5 py-2 rounded-lg border text-xs shadow-2xl ${
              dbUpdateDiffToast.hasCachedFallbacks
                ? 'bg-[#221a0f] border-[#785722] text-[#fde68a]'
                : 'bg-[#11261e] border-[#2c6b50] text-[#bbf7d0]'
            }`}
          >
            <CheckCircle2
              className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                dbUpdateDiffToast.hasCachedFallbacks ? 'text-[#fbbf24]' : 'text-[#34d399]'
              }`}
            />
            <div className="space-y-0.5">
              <div className="font-medium">{dbUpdateDiffToast.headline}</div>
              {dbUpdateDiffToast.cachedNotes.length > 0 && (
                <div className="text-[11px] opacity-90">
                  {dbUpdateDiffToast.cachedNotes.join(' · ')}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setDbUpdateDiffToast(null)}
              aria-label="Dismiss database update summary"
              className="p-0.5 rounded opacity-80 hover:opacity-100 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {hydrationWarningToast && (
          <div
            role="status"
            data-testid="hydration-warning-toast"
            className="pointer-events-auto flex items-start gap-2 px-3.5 py-2 rounded-lg bg-[#241b0e] border border-[#8a5f1f] text-xs font-medium text-[#fde68a] shadow-2xl"
          >
            <AlertCircle className="w-3.5 h-3.5 text-[#fbbf24] mt-0.5 shrink-0" />
            <span>{hydrationWarningToast}</span>
            <button
              type="button"
              onClick={() => setHydrationWarningToast(null)}
              aria-label="Dismiss preset hydration notice"
              className="p-0.5 rounded text-[#fcd34d] hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {shareToastMessage && (
          <div
            role="status"
            data-testid="share-toast"
            className="pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#11261e] border border-[#2c6b50] text-xs font-medium text-[#bbf7d0] shadow-2xl"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
            <span>{shareToastMessage}</span>
          </div>
        )}
      </div>

      {/* True Full-Height 3-Column Shell: Left Sidebar | Center + Sticky Top Bar | Right Sidebar */}
      <div className="min-h-screen w-full max-w-[1920px] mx-auto flex flex-col lg:flex-row">
        {/* Column 1: Left Presets Sidebar (top-0 to bottom-0 on lg+) */}
        <PresetsSidebar
          isOpen={sidebarOpen}
          folders={folders}
          presets={presets}
          categories={database.categories}
          activeLeague={quickFilters.league}
          activeRareCategoryLabel={activeCategory.label}
          activePresetId={activePresetId}
          pinnedEvaluationsByPresetId={pinnedEvaluationsByPresetId}
          presetTradeUrlById={savedPresetTradeUrlsById}
          backupStatus={backupStatus}
          onCloseMobile={() => setSidebarOpen(false)}
          onCollapseDesktop={() => setSidebarOpen(false)}
          onCreateFolder={handleCreateFolder}
          onUpdateFolder={handleUpdateFolder}
          onToggleFolder={handleToggleFolder}
          onDeleteFolder={handleDeleteFolder}
          onMoveFolder={handleMoveFolder}
          onMovePreset={handleMovePreset}
          onLoadPreset={handleLoadPreset}
          onApplyMetaPreset={handleApplySavedMetaPreset}
          onEditMetaPreset={handleEditSavedMetaPreset}
          onEditPreset={(preset) => setPresetModalState({ mode: 'edit', preset })}
          onOverwritePreset={handleOpenOverwritePresetModal}
          onDuplicatePreset={handleDuplicatePreset}
          onDeletePreset={handleDeletePreset}
          onOpenSavePreset={() => setPresetModalState({ mode: 'create' })}
          onOpenEquippedOverview={() => setEquippedOverviewOpen(true)}
          onInspectPinnedPreset={(preset) => {
            if (!preset.pinnedItem?.rawText) return;
            setPastePreselectedPinPresetId(preset.id);
            setPasteItemInitialText(preset.pinnedItem.rawText);
            setPasteItemModalOpen(true);
          }}
          onExportBackup={handleExportBackup}
          onExportFolder={handleExportFolder}
          onImportBackup={handleImportBackup}
        />

        {/* Column 2: Center Column (Sticky 48px Top Action Bar + Banners + Scrollable Main + Footer) */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Center Sticky Top Action Bar (48px — aligned flush with Left Sidebar brand slot) */}
          <header
            data-testid="top-sticky-header"
            className="sticky top-0 z-40 h-[48px] flex items-center justify-between gap-2 px-3 bg-[#111116]/95 backdrop-blur-xs border-b border-[#24242f]"
          >
            {/* Left: Expand Sidebar + EXILEWEIGHT Badge (shown on mobile or when desktop sidebar is collapsed) + Compact DB Status Pill */}
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`items-center gap-1.5 shrink-0 ${
                  sidebarOpen ? 'inline-flex lg:hidden' : 'inline-flex'
                }`}
              >
                <button
                  type="button"
                  data-testid="header-expand-sidebar-btn"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Show Saved Presets sidebar"
                  aria-expanded={sidebarOpen}
                  title="Expand Saved Presets sidebar"
                  className="p-1.5 rounded text-[#a8a49a] hover:text-[#f0e6cc] hover:bg-[#1c1c25] transition-colors cursor-pointer shrink-0"
                >
                  <PanelLeft className="w-4 h-4" />
                </button>
                <span
                  data-testid="header-brand-badge"
                  className="font-display text-[15px] font-bold tracking-wider text-[#f0e6cc] uppercase whitespace-nowrap shrink-0"
                >
                  ExileWeight
                </span>
              </div>

              <div
                data-testid="header-db-badge"
                title={dbBadgeTooltip}
                className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#171720] border border-[#272734] text-[11px] text-[#9c9990] whitespace-nowrap shrink-0"
              >
                <span className={database.source === 'starter' ? 'text-[#e0b455] font-medium' : 'text-[#34d399] font-medium'}>
                  {database.source === 'starter' ? 'Starter Demo' : 'Full RePoE'}
                </span>
                <span aria-hidden="true" className="text-[#54524c]">·</span>
                <span className="font-mono tabular-nums text-[#c4c1b8]">{totalDbMods.toLocaleString()} mods</span>
              </div>
            </div>

            {/* Right: Trade & Preset Action Cluster + Divider + Help & Update DB */}
            <div className="flex items-center gap-1.5 shrink-0">
              {isParetoSweepActive ? (
                <button
                  type="button"
                  data-testid="header-open-trade-btn"
                  disabled={paretoNeedsWeightedMods}
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    if (paretoBands.length > 0 && !paretoNextBand) {
                      setParetoOpenedIndices(new Set());
                    } else {
                      handleOpenNextParetoBand();
                    }
                  }}
                  title={
                    paretoNeedsWeightedMods
                      ? 'Select at least 1 weighted mod or set Balance to 100% Holistic'
                      : paretoBands.length > 0 && !paretoNextBand
                        ? 'All Pareto bands opened — click to reset queue'
                        : 'Open next unopened Pareto band on PoE 2 Trade (Shortcut: Enter)'
                  }
                  className={`h-8 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    paretoNeedsWeightedMods
                      ? 'bg-[#2a2720] text-[#8d8267] border border-[#4a3d24] cursor-not-allowed'
                      : paretoBands.length > 0 && !paretoNextBand
                        ? 'bg-[#34d399]/20 text-[#6ee7b7] border border-[#34d399]/50 hover:bg-[#34d399]/30 cursor-pointer'
                        : 'bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] cursor-pointer'
                  }`}
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {paretoBands.length > 0 && !paretoNextBand
                      ? `All ${paretoBands.length} Opened · Reset`
                      : `Open Next Band (${paretoNextBand?.index ?? 1}/${paretoBands.length}) ↵`}
                  </span>
                </button>
              ) : customTradeDisabled ? (
                <button
                  type="button"
                  disabled
                  data-testid="header-open-trade-btn"
                  title="Add or link at least one Database stat to open a PoE 2 Trade search"
                  className="h-8 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 rounded-md text-xs font-semibold bg-[#1c1c24] text-[#6d6a62] border border-[#2a2a36] cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span>Open in PoE 2 Trade</span>
                </button>
              ) : (
                <a
                  href={tradeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="header-open-trade-btn"
                  title={
                    itemMode === 'meta'
                      ? 'Open in PoE 2 Trade'
                      : 'Open in PoE 2 Trade (Shortcut: Enter)'
                  }
                  className={`h-8 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    (itemMode === 'custom'
                      ? customSummary.mappedActiveCount > 0
                      : itemMode === 'unique'
                        ? uniqueDeltaCalc.mappedActiveCount > 0
                        : activeMappedCount > 0 || hasActiveWaystoneFilters)
                      ? 'bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c]'
                      : 'bg-[#2a2720] text-[#b4a075] border border-[#4a3d24] hover:bg-[#332e24] hover:text-[#e5d8b8]'
                  }`}
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span>Open in PoE 2 Trade</span>
                  {itemMode !== 'meta' && (
                    <span
                      aria-hidden="true"
                      className="text-[10px] font-mono opacity-65 hidden sm:inline"
                    >
                      ↵
                    </span>
                  )}
                </a>
              )}

              <button
                type="button"
                disabled={customTradeDisabled}
                data-testid="header-copy-link-btn"
                onClick={() => {
                  if (!customTradeDisabled) void handleCopyTradeLink();
                }}
                aria-label="Copy Link"
                title={
                  customTradeDisabled
                    ? 'Add or link at least one Database stat to copy a PoE 2 Trade link'
                    : 'Copy PoE 2 Trade search URL'
                }
                className={`h-8 hidden sm:inline-flex items-center justify-center gap-1.5 px-2 xl:px-2.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  customTradeDisabled
                    ? 'bg-[#16161d] border-[#262632] text-[#66645e] cursor-not-allowed'
                    : 'bg-[#1a1a23] border-[#2f2f3c] text-[#ecebe6] hover:bg-[#242430] hover:border-[#424254] cursor-pointer'
                }`}
              >
                {copiedHeaderLink ? (
                  <Check className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#a8a49a] shrink-0" />
                )}
                <span className="hidden xl:inline">{copiedHeaderLink ? 'Copied' : 'Copy Link'}</span>
              </button>

              <button
                type="button"
                data-testid="header-share-setup-btn"
                onClick={() => void handleShareSetup()}
                aria-label="Share Setup"
                title="Copy shareable ExileWeight setup link (#s=...)"
                className="h-8 hidden md:inline-flex items-center justify-center gap-1.5 px-2 xl:px-2.5 rounded-md text-xs font-medium bg-[#1a1a23] border border-[#2f2f3c] text-[#dbeafe] hover:border-[#60a5fa]/60 hover:bg-[#242430] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {sharedHeaderSetup ? (
                  <Check className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
                ) : (
                  <Share2 className="w-3.5 h-3.5 text-[#60a5fa] shrink-0" />
                )}
                <span className="hidden xl:inline">{sharedHeaderSetup ? 'Copied!' : 'Share Setup'}</span>
              </button>

              <button
                type="button"
                data-testid="header-save-preset-btn"
                onClick={() => setPresetModalState({ mode: 'create' })}
                aria-label="Save Preset"
                title="Save current setup to a folder"
                className="h-8 hidden sm:inline-flex items-center justify-center gap-1.5 px-2 xl:px-2.5 rounded-md text-xs font-medium bg-[#1a1a23] border border-[#2f2f3c] text-[#e5d8b8] hover:border-[#c89b3c]/60 hover:bg-[#242430] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <BookmarkPlus className="w-3.5 h-3.5 text-[#c89b3c] shrink-0" />
                <span className="hidden xl:inline">Save Preset</span>
              </button>

              <span aria-hidden="true" className="hidden sm:block h-5 w-px bg-[#282834] mx-0.5 shrink-0" />

              <button
                type="button"
                data-testid="header-trade-overlay-btn"
                onClick={() => setTradeOverlayModalOpen(true)}
                aria-label="Open PoE 2 Trade Overlay Tampermonkey script"
                title="PoE 2 Trade Overlay — Copy bundled Tampermonkey userscript"
                className="h-8 hidden sm:inline-flex items-center justify-center gap-1.5 px-2 rounded-md text-xs font-medium bg-[#1a1a23] border border-[#2f2f3c] text-[#e5d8b8] hover:border-[#c89b3c]/60 hover:bg-[#242430] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Layers className="w-3.5 h-3.5 text-[#e0b455] shrink-0" />
                <span className="hidden xl:inline">Trade Overlay</span>
                <span className="px-1 py-0.2 rounded bg-[#c89b3c]/20 border border-[#c89b3c]/45 text-[9.5px] font-mono font-semibold text-[#f5d07a] leading-tight">
                  TM
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setWelcomeOpenedManually(true);
                  setWelcomeModalOpen(true);
                }}
                aria-label="Open Quick Start Guide"
                title="Quick Start Guide"
                className="h-8 w-8 inline-flex items-center justify-center rounded-md text-[#a8a49a] hover:text-[#f0e6cc] hover:bg-[#1c1c25] border border-transparent hover:border-[#2d2d39] transition-colors cursor-pointer shrink-0"
              >
                <HelpCircle className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setUpdateModalOpen(true)}
                title={
                  dbIsStale
                    ? 'Database is over 7 days old — click to fetch the latest PoE 2 patch data'
                    : 'Update PoE 2 mod database (RePoE + PoB2 + Trade)'
                }
                className="relative h-8 inline-flex items-center gap-1.5 px-2.5 rounded-md text-xs font-semibold bg-[#1c1c25] border border-[#c89b3c]/50 text-[#f0e6cc] hover:bg-[#c89b3c] hover:text-[#0c0c0e] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Database className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xl:inline">Update Database</span>
                <span className="xl:hidden">Update DB</span>
                {dbIsStale && (
                  <span
                    data-testid="stale-db-indicator"
                    aria-label="Database is older than 7 days"
                    className="w-2 h-2 rounded-full bg-[#f59e0b] ring-2 ring-[#f59e0b]/35 shrink-0"
                  />
                )}
              </button>
            </div>
          </header>

      {/* First-Visit Auto-Fetch Progress / Error Banner */}
      {autoFetchState.status === 'loading' && (
        <div
          role="status"
          data-testid="auto-fetch-banner"
          className="px-4 sm:px-6 py-2.5 bg-[#151822] border-b border-[#2b3752] flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-2 text-[#dbeafe] min-w-0">
            <RefreshCw className="w-3.5 h-3.5 text-[#60a5fa] animate-spin shrink-0" />
            <span className="font-medium">
              Loading latest PoE 2 mod database (RePoE + PoB2 + Trade)...
            </span>
          </div>
          <span className="font-mono text-[11px] text-[#93c5fd] truncate">
            {autoFetchState.stepProgress}
            {autoFetchState.stepLabel ? ` — ${autoFetchState.stepLabel}` : ''}
          </span>
        </div>
      )}

      {autoFetchState.status === 'error' && (
        <div
          role="alert"
          data-testid="auto-fetch-error-banner"
          className="px-4 sm:px-6 py-2.5 bg-[#241416] border-b border-[#5e272d] flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-2 text-[#fecaca] min-w-0">
            <AlertCircle className="w-3.5 h-3.5 text-[#f87171] shrink-0" />
            <span className="truncate">
              Auto-fetch failed: {autoFetchState.errorMessage}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void runAutomaticDatabaseFetch(database)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry</span>
            </button>
            <button
              type="button"
              onClick={() => setUpdateModalOpen(true)}
              className="px-2.5 py-1 rounded text-[11px] font-medium bg-[#1f1f29] border border-[#3a3a4a] text-[#ecebe6] hover:border-[#c89b3c]/60 cursor-pointer whitespace-nowrap"
            >
              Update Database
            </button>
            <button
              type="button"
              onClick={() =>
                setAutoFetchState({
                  status: 'idle',
                  stepLabel: '',
                  stepProgress: '',
                  errorMessage: null,
                })
              }
              className="px-2 py-1 rounded text-[11px] text-[#b7b4aa] hover:text-[#ecebe6] cursor-pointer whitespace-nowrap"
            >
              Use Starter Demo
            </button>
          </div>
        </div>
      )}

      {/* Starter Mode Banner (only shown when settled on Starter Demo) */}
      {database.source === 'starter' && dbHydrated && autoFetchState.status === 'idle' && (
        <div className="px-4 sm:px-6 py-2.5 bg-[#1b170f] border-b border-[#4a3918] flex flex-wrap items-center justify-between gap-2 text-xs">
          <p className="text-[#e8d6ad]">
            Starter mode (sample data) — click &lsquo;Update Database&rsquo; to fetch all item types and latest PoE 2 mods.
          </p>
          <button
            type="button"
            onClick={() => setUpdateModalOpen(true)}
            className="font-semibold text-[#e0b455] hover:underline cursor-pointer whitespace-nowrap"
          >
            Open Update Module
          </button>
        </div>
      )}

      {/* Shared Setup Hydrated Banner (#s=...) */}
      {sharedSetupBannerVisible && (
        <div
          role="status"
          data-testid="shared-setup-banner"
          className="px-4 sm:px-6 py-2.5 bg-[#122026] border-b border-[#254e60] flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-2 text-[#bae6fd]">
            <Share2 className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
            <span>Loaded shared setup — click Save Current Setup to keep it.</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPresetModalState({ mode: 'create' })}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] cursor-pointer whitespace-nowrap"
            >
              <BookmarkPlus className="w-3 h-3" />
              <span>Save Current Setup</span>
            </button>
            <button
              type="button"
              onClick={() => setSharedSetupBannerVisible(false)}
              aria-label="Dismiss shared setup banner"
              className="p-1 rounded text-[#93c5fd] hover:text-[#ecebe6] hover:bg-[#1a2f3a] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

          {/* Center Scrollable Mod Builder Workspace */}
          <main className="flex-1 min-w-0 px-3 py-2.5 space-y-2.5">
              {/* Top Item Selection Bar with Mode Switcher (`Rare / Craft` | `Unique` | `Meta-Preset`) */}
              <section
                aria-label="Item Selection Controls"
                className="rounded-lg border border-[#272731] bg-[#131318] p-3 space-y-2.5"
              >
                <div className="flex flex-col xl:flex-row xl:items-end gap-2.5">
                  {/* Segmented Mode Switcher: Rare / Craft | Unique | Meta-Preset */}
                  <div className="shrink-0">
                    <span className="block text-xs text-[#b7b4aa] mb-1">Mode</span>
                    <div
                      role="group"
                      aria-label="Item Mode"
                      data-testid="item-mode-switcher"
                      className="inline-flex items-stretch p-0.5 h-[38px] rounded-md bg-[#0e0e13] border border-[#2a2a36]"
                    >
                      <button
                        type="button"
                        data-testid="mode-btn-rare"
                        aria-pressed={itemMode === 'rare'}
                        onClick={() => setItemMode('rare')}
                        className={`px-2.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                          itemMode === 'rare'
                            ? 'bg-[#262420] text-[#f2e8cf] border border-[#c89b3c]/60 shadow-xs'
                            : 'text-[#8f8c83] hover:text-[#ecebe6] border border-transparent'
                        }`}
                      >
                        Rare / Craft
                      </button>
                      <button
                        type="button"
                        data-testid="mode-btn-unique"
                        aria-pressed={itemMode === 'unique'}
                        onClick={() => setItemMode('unique')}
                        className={`px-2.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                          itemMode === 'unique'
                            ? 'bg-[#2a190e] text-[#f4b06b] border border-[#ea580c]/65 shadow-xs'
                            : 'text-[#8f8c83] hover:text-[#f4b06b] border border-transparent'
                        }`}
                      >
                        Unique
                      </button>
                      <button
                        type="button"
                        data-testid="mode-btn-meta"
                        aria-pressed={itemMode === 'meta'}
                        onClick={() => setItemMode('meta')}
                        className={`px-2.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                          itemMode === 'meta'
                            ? 'bg-[#241a3d] text-[#ede9fe] border border-[#8b5cf6]/70 shadow-xs'
                            : 'text-[#8f8c83] hover:text-[#ddd6fe] border border-transparent'
                        }`}
                      >
                        Meta-Preset
                      </button>
                      <button
                        type="button"
                        data-testid="mode-btn-custom"
                        aria-pressed={itemMode === 'custom'}
                        onClick={() => setItemMode('custom')}
                        className={`px-2.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                          itemMode === 'custom'
                            ? 'bg-[#132238] text-[#dbeafe] border border-[#3b82f6]/75 shadow-xs'
                            : 'text-[#8f8c83] hover:text-[#93c5fd] border border-transparent'
                        }`}
                      >
                        Custom
                      </button>
                    </div>
                  </div>

                  {itemMode === 'rare' ? (
                    <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
                      {/* Item Category */}
                      <div className="lg:col-span-3">
                        <label htmlFor="item-category-select" className="block text-xs text-[#b7b4aa] mb-1">
                          Item Category
                        </label>
                        <select
                          id="item-category-select"
                          value={activeCategory.id}
                          onChange={(e) => handleCategoryChange(e.target.value)}
                          className="w-full px-2.5 py-2 text-sm rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
                        >
                          {groupedCategories.map((grp) => (
                            <optgroup key={grp.group} label={grp.label}>
                              {grp.items.map((cat) => {
                                const count =
                                  (database.modsByCategory[cat.id] ?? []).length +
                                  (customModCountByCategory[cat.id] ?? 0);
                                return (
                                  <option key={cat.id} value={cat.id}>
                                    {cat.label} ({count})
                                  </option>
                                );
                              })}
                            </optgroup>
                          ))}
                        </select>
                      </div>

                      {/* Base Type (Custom PoE 2 Dropdown with Full Hover Tooltip) */}
                      <div className="lg:col-span-3">
                        <label htmlFor="base-type-select" className="block text-xs text-[#b7b4aa] mb-1">
                          Base Type
                        </label>
                        <BaseTypeDropdown
                          id="base-type-select"
                          value={baseType}
                          items={availableBaseItems}
                          categoryLabel={activeCategory.label}
                          showDefenseBadge={Boolean(
                            activeCategory.hasDefenseSubtypes && defenseSubtype === 'all'
                          )}
                          onChange={setBaseType}
                        />
                      </div>

                      {/* Max ilvl Slider + Numeric Input */}
                      <div className="lg:col-span-3">
                        <div className="flex items-center justify-between mb-1">
                          <label htmlFor="max-ilvl-number" className="text-xs text-[#b7b4aa] inline-flex items-center gap-1.5">
                            <SlidersHorizontal className="w-3.5 h-3.5 text-[#c89b3c]" />
                            <span>Max ilvl</span>
                          </label>
                          <input
                            id="max-ilvl-number"
                            type="number"
                            min="1"
                            max="85"
                            value={maxIlvl}
                            onChange={(e) => {
                              const v = Math.max(1, Math.min(85, Number(e.target.value) || 1));
                              setMaxIlvl(v);
                            }}
                            className="w-14 px-2 py-0.5 text-right text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#e0b455] focus:border-[#c89b3c] focus:outline-none"
                          />
                        </div>
                        <input
                          aria-label="Max item level slider"
                          type="range"
                          min="1"
                          max="85"
                          value={maxIlvl}
                          onChange={(e) => setMaxIlvl(Number(e.target.value))}
                          className="w-full h-2 rounded-lg appearance-none bg-[#23232e] accent-[#c89b3c] cursor-pointer"
                        />
                      </div>

                      {/* Quick Mod Search */}
                      <div className="lg:col-span-3">
                        <label htmlFor="mod-search-input" className="block text-xs text-[#b7b4aa] mb-1">
                          Filter Mods
                        </label>
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-[#7a7870] absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            id="mod-search-input"
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search life, res, speed..."
                            className="w-full pl-8 pr-7 py-2 text-xs rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#66645e] focus:border-[#c89b3c] focus:outline-none"
                          />
                          {searchQuery && (
                            <button
                              type="button"
                              onClick={() => setSearchQuery('')}
                              aria-label="Clear mod search"
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#85827a] hover:text-[#ecebe6] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : itemMode === 'meta' ? (
                    <MetaTopRow1Controls
                      defenseBases={metaDefenseBases}
                      maxIlvl={metaMaxIlvl}
                      searchQuery={metaSearchQuery}
                      onToggleDefenseBase={handleToggleMetaDefenseBase}
                      onSelectAllDefenseBases={handleSelectAllMetaDefenseBases}
                      onMaxIlvlChange={setMetaMaxIlvl}
                      onSearchQueryChange={setMetaSearchQuery}
                    />
                  ) : itemMode === 'custom' ? (
                    <div className="flex-1 min-w-0 flex flex-wrap items-center justify-between gap-2 h-[38px] px-2.5 rounded bg-[#0e0e13] border border-[#242432]">
                      <span className="text-xs text-[#9c9990] truncate">
                        Build custom weighted sums from <span className="text-[#93c5fd] font-medium">PoE 2 DB stats</span> (full Trade search) or <span className="text-[#e5d8b8] font-medium">Manual</span> roll ranges.
                      </span>
                      <span className="text-[11px] font-mono text-[#7f7d75] whitespace-nowrap shrink-0">
                        {customSummary.mappedActiveCount} DB · {customSummary.manualActiveCount} Manual
                      </span>
                    </div>
                  ) : (
                    /* Unique Mode Top Controls: Searchable Unique Selector + Optional Variant + Paste Item */
                    <div className="flex-1 min-w-0 flex flex-wrap sm:flex-nowrap items-end gap-2.5">
                      <div className="flex-1 min-w-[220px]">
                        <label htmlFor="unique-item-select" className="block text-xs text-[#b7b4aa] mb-1">
                          Unique Item
                        </label>
                        <UniqueSelectorDropdown
                          id="unique-item-select"
                          uniques={allUniques}
                          selectedUnique={selectedUnique}
                          activeBaseType={activeUniqueBaseType}
                          activeCategoryLabel={uniqueActiveCategory.label}
                          onSelect={handleSelectUnique}
                        />
                      </div>

                      {selectedUnique && selectedUnique.variants.length >= 2 && (
                        <div className="w-full sm:w-44 shrink-0">
                          <label
                            htmlFor="unique-variant-select"
                            className="block text-xs text-[#b7b4aa] mb-1"
                          >
                            Variant
                          </label>
                          <select
                            id="unique-variant-select"
                            data-testid="unique-variant-select"
                            value={selectedUniqueVariant}
                            onChange={(e) => handleSelectUniqueVariant(Number(e.target.value))}
                            className="w-full h-[38px] px-2.5 text-xs rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
                          >
                            {selectedUnique.variants.map((label, idx) => (
                              <option key={idx + 1} value={idx + 1}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <button
                        type="button"
                        data-testid="unique-text-io-btn"
                        disabled={!selectedUnique}
                        onClick={() => setUniqueTextModalOpen(true)}
                        title="Export / Import Text (Excel TSV & Gemini AI Prompt)"
                        className="h-[38px] inline-flex items-center gap-1.5 px-2.5 rounded text-xs font-medium bg-[#171722] border border-[#323246] text-[#dad7ce] hover:bg-[#20202e] hover:border-[#c89b3c]/60 hover:text-[#f5f3ec] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-[#c4b5fd]" />
                        <span>Export / Import</span>
                      </button>

                      <button
                        type="button"
                        data-testid="paste-item-open-btn"
                        onClick={() => {
                          setPasteItemInitialText('');
                          setPasteItemModalOpen(true);
                        }}
                        className="h-[38px] inline-flex items-center gap-1.5 px-2.5 rounded text-xs font-medium bg-[#1b1b25] border border-[#c89b3c]/45 text-[#f0e6cc] hover:bg-[#c89b3c]/20 hover:border-[#c89b3c] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <ClipboardPaste className="w-3.5 h-3.5 text-[#c89b3c]" />
                        <span>Paste Item (Ctrl+C)</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Rare / Craft Mode Row 2: Defense Base + Paste Item (Ctrl+C) Action */}
                {itemMode === 'rare' && (
                  <div className="pt-2.5 border-t border-[#22222c] flex flex-wrap items-center justify-between gap-2">
                    {activeCategory.hasDefenseSubtypes ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-[#9c9990] mr-1">Defense Base:</span>
                        <div className="flex flex-wrap items-center gap-1">
                          {DEFENSE_SUBTYPES.map((def) => {
                            const active = defenseSubtype === def.id;
                            return (
                              <button
                                key={def.id}
                                type="button"
                                onClick={() => handleDefenseSubtypeChange(def.id)}
                                aria-pressed={active}
                                title={def.label}
                                className={`px-2.5 py-1 text-xs font-mono rounded border transition-colors cursor-pointer whitespace-nowrap ${
                                  active
                                    ? 'bg-[#c89b3c]/20 border-[#c89b3c] text-[#f2e8cf] font-semibold'
                                    : 'bg-[#0e0e13] border-[#262632] text-[#9c9990] hover:text-[#ecebe6] hover:border-[#38384a]'
                                }`}
                              >
                                {def.shortLabel}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : isTimeLostJewelCategory(activeCategory) && !baseType ? (
                      <span
                        data-testid="timelost-any-base-note"
                        className="text-[11px] text-[#c8b88a]"
                        title="PoE 2 Trade uses a single 'jewel' category for both standard and Time-Lost Jewels. Pick a Time-Lost base or radius mod to narrow results."
                      >
                        Trade searches all Jewels until a specific <span className="font-mono text-[#e5d8b8]">Time-Lost</span> base or radius mod is picked.
                      </span>
                    ) : (
                      <span className="text-[11px] text-[#7f7d75]">
                        Press <span className="font-mono text-[#b7b4aa]">Ctrl+V</span> anywhere to evaluate or load a copied PoE 2 item
                      </span>
                    )}

                    <div className="flex items-center gap-1.5 ml-auto shrink-0">
                      <button
                        type="button"
                        data-testid="rare-text-io-btn"
                        onClick={() => setRareTextModalOpen(true)}
                        title="Export / Import Text (Excel TSV & AI Prompt)"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium bg-[#171722] border border-[#323246] text-[#dad7ce] hover:bg-[#20202e] hover:border-[#c89b3c]/60 hover:text-[#f5f3ec] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-[#c4b5fd]" />
                        <span>Export / Import</span>
                      </button>

                      <button
                        type="button"
                        data-testid="paste-item-open-btn"
                        onClick={() => {
                          setPasteItemInitialText('');
                          setPasteItemModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium bg-[#1b1b25] border border-[#c89b3c]/45 text-[#f0e6cc] hover:bg-[#c89b3c]/20 hover:border-[#c89b3c] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <ClipboardPaste className="w-3.5 h-3.5 text-[#c89b3c]" />
                        <span>Paste Item (Ctrl+C)</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Meta-Preset Mode Rows 2 & 3: Build Gear Scope + Auto-Holistic on Apply */}
                {itemMode === 'meta' && (
                  <MetaTopSubRows
                    categories={metaEligibleCategories}
                    gearScopeCategories={metaGearScopeCategories}
                    autoHolisticArmour={metaAutoHolisticArmour}
                    autoHolisticWeapon={metaAutoHolisticWeapon}
                    onToggleCategory={handleToggleMetaGearScope}
                    onSelectCoreCategories={() =>
                      setMetaGearScopeCategories([...DEFAULT_META_CORE_CATEGORIES])
                    }
                    onSelectAllCategories={() =>
                      setMetaGearScopeCategories(metaEligibleCategories.map((c) => c.id))
                    }
                    onClearCategories={() => setMetaGearScopeCategories([])}
                    onAutoHolisticArmourChange={setMetaAutoHolisticArmour}
                    onAutoHolisticWeaponChange={setMetaAutoHolisticWeapon}
                  />
                )}
              </section>

              {itemMode === 'custom' ? (
                <CustomWorkspace
                  categories={database.categories}
                  categoryId={customConfig.categoryId}
                  itemNameOrBase={customConfig.itemNameOrBase}
                  formula={customConfig.formula}
                  rows={customConfig.rows}
                  perRowWeightById={customSummary.perRowWeightById}
                  dbSearchIndex={customDbSearchIndex}
                  onCategoryChange={(catId) =>
                    setCustomConfig((prev) => ({ ...prev, categoryId: catId }))
                  }
                  onItemNameOrBaseChange={(val) =>
                    setCustomConfig((prev) => ({ ...prev, itemNameOrBase: val }))
                  }
                  onAddDbRow={handleAddCustomDbRow}
                  onAddManualRow={handleAddCustomManualRow}
                  onLinkRowToDb={handleLinkCustomRowToDb}
                  onUnlinkRowFromDb={handleUnlinkCustomRowFromDb}
                  onToggleRow={handleToggleCustomRow}
                  onLabelChange={handleCustomRowLabelChange}
                  onMinChange={handleCustomRowMinChange}
                  onMaxChange={handleCustomRowMaxChange}
                  onMultiplierChange={handleCustomRowMultiplierChange}
                  onFlipMultiplierSign={handleCustomRowFlipSign}
                  onCycleRowMode={handleCustomRowCycleMode}
                  onReqMinChange={handleCustomRowReqMinChange}
                  onDeleteRow={handleDeleteCustomRow}
                  onClearAllRows={handleClearAllCustomRows}
                  onOpenExportImport={() => setCustomTextModalOpen(true)}
                />
              ) : itemMode === 'unique' ? (
                <UniqueWorkspace
                  uniques={allUniques}
                  selectedUnique={selectedUnique}
                  activeBaseType={activeUniqueBaseType}
                  activeCategoryLabel={uniqueActiveCategory.label}
                  rollableImplicits={activeUniqueLines.rollableImplicits}
                  rollableExplicits={activeUniqueLines.rollableExplicits}
                  fixedLines={activeUniqueLines.fixedLines}
                  selectedStatMap={selectedUniqueStatMap}
                  resolvedStatByLineId={resolvedUniqueStatByLineId}
                  perStatWeightById={uniqueDeltaCalc.perStatWeightById}
                  vaalMods={uniqueCategoryVaalMods}
                  selectedVaalMap={uniqueSelectedVaalMap}
                  vaalResolvedTradeByModId={uniqueVaalResolvedTradeByModId}
                  statIndex={statLookupIndex}
                  manualMappings={manualMappings}
                  vmaxOverrides={vmaxOverrides}
                  maxIlvl={DEFAULT_MAX_ILVL}
                  onSelectUnique={handleSelectUnique}
                  onToggleStat={handleToggleUniqueStat}
                  onSelectAllRollable={handleSelectAllUniqueRollable}
                  onClearAllRollable={handleClearAllUniqueRollable}
                  onDirectionToggle={handleToggleUniqueStatDirection}
                  onMultiplierChange={handleUniqueStatMultiplierChange}
                  onToggleRequired={handleToggleUniqueStatRequired}
                  onToggleExcluded={handleToggleUniqueStatExcluded}
                  onReqValueChange={handleUniqueStatReqValueChange}
                  onOpenUniqueStatMapper={handleOpenUniqueStatMapper}
                  onToggleVaalMod={handleToggleUniqueVaalMod}
                  onVaalMultiplierChange={handleUniqueVaalMultiplierChange}
                  onVaalCycleMode={handleUniqueVaalCycleMode}
                  onVaalReqMinChange={handleUniqueVaalReqMinChange}
                  onOpenVaalMapper={handleOpenMapper}
                  onSetVmaxOverride={handleSetVmaxOverride}
                  onClearVmaxOverride={handleClearVmaxOverride}
                  onCloneToCustom={handleCloneUniqueToCustom}
                />
              ) : itemMode === 'meta' ? (
                <MetaWorkspace
                  pool={aggregatedMetaPool}
                  maxIlvl={metaMaxIlvl}
                  searchQuery={metaSearchQuery}
                  scopedCategoryCount={metaGearScopeCategories.length}
                  essenceExclusiveOnly={metaEssenceExclusiveOnly}
                  onEssenceExclusiveOnlyChange={setMetaEssenceExclusiveOnly}
                  selectedMods={metaSelectedMods}
                  selectedMap={metaSelectedMap}
                  onToggleMod={handleToggleMetaMod}
                  onMultiplierChange={handleMetaMultiplierChange}
                  onToggleNotMode={handleToggleMetaNotMode}
                  onRemoveMod={handleRemoveMetaMod}
                  onClearAll={handleClearAllMetaMods}
                />
              ) : (
                <>
                  {/* Holistic Defence / Weapon DPS Target Bar (between Category/Defense Base card & Selected Mods) */}
                  <HolisticTargetBar
                    state={holisticTarget}
                    result={holisticResult}
                    excludedRuneStats={excludedHolisticRuneStats}
                    onChange={(patch) =>
                      setHolisticTarget((prev) => ({ ...prev, ...patch }))
                    }
                    onExcludeLocalMods={(modIds) => {
                      const toRemove = new Set(modIds);
                      setSelectedMods((prev) => prev.filter((m) => !toRemove.has(m.modId)));
                    }}
                    paretoState={paretoSweep}
                    paretoBands={paretoBands}
                    paretoOpenedIndices={paretoOpenedIndices}
                    paretoNextBand={paretoNextBand}
                    weightedMax={thresholdCalc.maxScoreN}
                    onParetoChange={(patch) =>
                      setParetoSweep((prev) => normalizeParetoSweepState({ ...prev, ...patch }))
                    }
                    onOpenParetoBand={handleOpenParetoBand}
                    onOpenNextParetoBand={handleOpenNextParetoBand}
                    onResetParetoOpened={() => setParetoOpenedIndices(new Set())}
                  />

                  {/* Compact Selected Mods Strip */}
                  <SelectedModsStrip
                    selectedItems={resolvedSelectedMods}
                    maxIlvl={maxIlvl}
                    vmaxOverrides={vmaxOverrides}
                    isWaystone={isWaystoneActive}
                    pseudoCoveredModIds={activePseudoCoverage.coveredModIds}
                    holisticLocalModIds={holisticResult.isActive ? holisticResult.localModIds : undefined}
                    onMultiplierChange={handleMultiplierChange}
                    onToggleSign={handleToggleMultiplierSign}
                    onCycleMode={handleCycleModMode}
                    onReqMinChange={handleReqMinChange}
                    onRemove={handleToggleMod}
                    onClearAll={() => {
                      setSelectedMods([]);
                      setCountGroupMins({});
                    }}
                    onOpenMapper={handleOpenMapper}
                    onCloneToCustom={handleCloneRareToCustom}
                  />

                  {/* Vertically Grouped Mod List (PSEUDO MODS -> BASE MODS -> DESECRATED -> ESSENCE -> VAAL) */}
                  <ModListSections
                    mods={visibleMods}
                    maxIlvl={maxIlvl}
                    searchQuery={searchQuery}
                    totalPseudoAvailable={totalPseudoAvailable}
                    categoryLabel={activeCategory.label}
                    isWaystone={isWaystoneActive}
                    essenceSource={database.essenceSource}
                    statIndex={statLookupIndex}
                    resolvedTradeStatByModId={resolvedTradeStatByModId}
                    selectedMap={selectedMap}
                    manualMappings={manualMappings}
                    vmaxOverrides={vmaxOverrides}
                    holisticLocalModIds={holisticResult.isActive ? holisticResult.localModIds : undefined}
                    pseudoCoveredModIds={activePseudoCoverage.coveredModIds}
                    baseAffinityBadgesByModId={baseAffinityBadgesByModId}
                    redundantPseudoCoveredCount={activePseudoCoverage.redundantCheckedWeightedModIds.length}
                    hasActiveResistDeficits={RESIST_ELEMENTS.some(
                      (el) =>
                        (resistTunerProfile.inputMode === 'manual'
                          ? resistTunerProfile.manualWithoutSlot[el]
                          : resistTunerProfile.sheetResists[el]) < resistTunerProfile.caps[el]
                    )}
                    onOpenResistTuner={
                      hasCategoryPseudoMods(activeCategory)
                        ? () => setResistTunerModalOpen(true)
                        : undefined
                    }
                    onUncheckPseudoCoveredMods={() => {
                      const toRemove = new Set(activePseudoCoverage.redundantCheckedWeightedModIds);
                      setSelectedMods((prev) => prev.filter((m) => !toRemove.has(m.modId)));
                    }}
                    onToggleMod={handleToggleMod}
                    onMultiplierChange={handleMultiplierChange}
                    onToggleSign={handleToggleMultiplierSign}
                    onCycleMode={handleCycleModMode}
                    onReqMinChange={handleReqMinChange}
                    onOpenMapper={handleOpenMapper}
                    onOpenAddCustomMod={handleOpenAddCustomModModal}
                    onOpenBulkPasteModal={handleOpenBulkPasteModal}
                    onSetVmaxOverride={handleSetVmaxOverride}
                    onClearVmaxOverride={handleClearVmaxOverride}
                    onDeleteCustomMod={handleDeleteCustomMod}
                  />
                </>
              )}
          </main>

          {/* Desktop Center-Column Footer (keeps Left & Right Sidebars anchored full-height top-0 to bottom-0) */}
          <div className="hidden lg:block">
            <AppFooter />
          </div>
        </div>

        {/* Column 3: Right Trade Filters & Weighted Sum Sidebar (or Meta-Preset Summary & Slot Coverage) */}
        <div
          className="w-full lg:w-[315px] shrink-0 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto border-t lg:border-t-0 lg:border-l border-[#24242f] bg-[#0f0f14] p-2.5"
          data-testid="right-trade-panel-wrapper"
        >
          {itemMode === 'meta' ? (
            <MetaPresetSidebar
              activeRareCategoryLabel={metaApplyTargetCategory.label}
              activeRareCategoryId={metaApplyTargetCategory.id}
              activeMetaPresetName={activeMetaPresetName}
              weightedCount={metaCounts.weightedCount}
              notCount={metaCounts.notCount}
              scopedSlotCount={metaGearScopeCategories.length}
              defenseBases={metaDefenseBases}
              autoHolisticArmour={metaAutoHolisticArmour}
              autoHolisticWeapon={metaAutoHolisticWeapon}
              slotCoverage={metaSlotCoverage}
              onApplyToSlot={handleApplyMetaPresetToSlot}
              onOpenSaveMetaPreset={() => setPresetModalState({ mode: 'create' })}
              onOpenTextExportImport={() => setMetaTextModalOpen(true)}
            />
          ) : (
            <TradeFiltersPanel
              itemMode={itemMode}
              uniqueCalc={uniqueDeltaCalc}
              uniquePerfectionPct={uniquePerfectionPct}
              uniqueManualMinOverride={uniqueManualMinOverride}
              uniqueIsMinCleared={uniqueIsMinCleared}
              uniqueMaxRolledMods={selectedUnique?.maxRolledMods}
              uniqueTargetMatchedMods={uniqueTargetMatchedMods}
              onUniqueTargetMatchedModsChange={setUniqueTargetMatchedMods}
              onUniquePerfectionChange={(patch) => {
                if (patch.perfectionPct !== undefined) setUniquePerfectionPct(patch.perfectionPct);
                if (patch.manualMinOverride !== undefined)
                  setUniqueManualMinOverride(patch.manualMinOverride);
                if (patch.isMinCleared !== undefined) setUniqueIsMinCleared(patch.isMinCleared);
              }}
              customFormula={customConfig.formula}
              customTargetN={customConfig.targetN}
              customPerfectionPct={customConfig.perfectionPct}
              customManualMinOverride={customConfig.manualMinOverride}
              customIsMinCleared={customConfig.isMinCleared}
              customSummary={customSummary}
              onCustomSettingsChange={handleCustomSettingsChange}
              category={
                itemMode === 'custom'
                  ? customActiveCategory
                  : itemMode === 'unique'
                    ? uniqueActiveCategory
                    : activeCategory
              }
              defenseSubtype={itemMode === 'rare' ? defenseSubtype : 'all'}
              holisticAutoFields={itemMode === 'rare' ? holisticAutoFields : undefined}
              weightedSumTierEstimate={itemMode === 'rare' ? weightedSumTierEstimate : null}
              maxIlvl={itemMode === 'rare' ? maxIlvl : DEFAULT_MAX_ILVL}
              mappedSelectedCount={
                itemMode === 'custom'
                  ? customSummary.mappedActiveCount
                  : itemMode === 'unique'
                    ? uniqueDeltaCalc.mappedActiveCount
                    : activeMappedCount
              }
              weightedModCount={
                itemMode === 'custom'
                  ? customSummary.weightedActiveCount
                  : itemMode === 'unique'
                    ? uniqueDeltaCalc.weightedStatCount
                    : mappedSelectedEntries.length
              }
              waystoneBonusCount={itemMode === 'rare' ? waystoneBonusCount : 0}
              waystonePenaltyCount={itemMode === 'rare' ? waystonePenaltyCount : 0}
              requiredModCount={
                itemMode === 'custom'
                  ? customSummary.reqActiveCount
                  : itemMode === 'unique'
                    ? uniqueDeltaCalc.requiredStatCount
                    : constraintGroupData.requiredModCount
              }
              notModCount={
                itemMode === 'custom'
                  ? customSummary.notActiveCount
                  : itemMode === 'unique'
                    ? uniqueDeltaCalc.notStatCount
                    : constraintGroupData.notModCount
              }
              countModCount={
                itemMode === 'custom'
                  ? 0
                  : itemMode === 'unique'
                    ? uniqueDeltaCalc.countStatCount
                    : constraintGroupData.countModCount
              }
              activeCountGroups={
                itemMode === 'custom'
                  ? []
                  : itemMode === 'unique'
                    ? uniqueDeltaCalc.activeVaalCountGroups
                    : activeCountGroups
              }
              totalSelectedCount={
                itemMode === 'custom'
                  ? customConfig.rows.filter((r) => r.enabled).length
                  : itemMode === 'unique'
                    ? selectedUniqueStats.length + uniqueVaalMods.length
                    : resolvedSelectedMods.length
              }
              thresholdSettings={thresholdSettings}
              thresholdCalc={thresholdCalc}
              filters={
                itemMode === 'custom'
                  ? customQuickFilters
                  : itemMode === 'unique'
                    ? {
                        ...uniqueQuickFilters,
                        rarity: 'unique',
                        openPrefix: false,
                        openSuffix: false,
                        ...(isVariablePoolUnique ? {} : { modifiersMin: '', modifiersMax: '' }),
                      }
                    : effectiveQuickFilters
              }
              availableLeagues={availableLeagues}
              isRefreshingLeagues={isRefreshingLeagues}
              leagueFeedback={leagueFeedback}
              hasEmptyPrefixStat={Boolean(database.emptyPrefixStatId)}
              hasEmptySuffixStat={Boolean(database.emptySuffixStatId)}
              hasModifiersStat={Boolean(modifiersStatId)}
              payload={tradePayload}
              tradeUrl={tradeUrl}
              onThresholdChange={(patch) =>
                setThresholdSettings((prev) => ({ ...prev, ...patch }))
              }
              onCountGroupMinChange={
                itemMode === 'unique'
                  ? handleUniqueVaalCountGroupMinChange
                  : handleCountGroupMinChange
              }
              onFiltersChange={(patch) => {
                if (itemMode === 'custom') {
                  setCustomQuickFilters((prev) => ({ ...prev, ...patch }));
                  if ('league' in patch && patch.league) {
                    setQuickFilters((prev) => ({ ...prev, league: patch.league! }));
                    setUniqueQuickFilters((prev) => ({ ...prev, league: patch.league! }));
                  }
                  return;
                }
                if (itemMode === 'unique') {
                  setUniqueQuickFilters((prev) => ({ ...prev, ...patch, rarity: 'unique' }));
                  if ('league' in patch && patch.league) {
                    setQuickFilters((prev) => ({ ...prev, league: patch.league! }));
                    setCustomQuickFilters((prev) => ({ ...prev, league: patch.league! }));
                  }
                  return;
                }
                // If user manually edits an equipment field driven by Holistic Target, release Holistic cleanly
                const editedAutoField = (Object.keys(patch) as EquipmentFilterField[]).some((k) =>
                  holisticAutoFields.has(k)
                );
                if (editedAutoField) {
                  setHolisticTarget((prev) => ({ ...prev, mode: 'off' }));
                }
                setQuickFilters((prev) => ({ ...prev, ...patch }));
                if ('league' in patch && patch.league) {
                  setUniqueQuickFilters((prev) => ({ ...prev, league: patch.league! }));
                  setCustomQuickFilters((prev) => ({ ...prev, league: patch.league! }));
                }
                if ('maxReqLvl' in patch) {
                  const nextRawLvl = patch.maxReqLvl ?? '';
                  if (nextRawLvl.trim() === '') {
                    setMaxIlvl(DEFAULT_MAX_ILVL);
                  } else {
                    const derived = deriveMaxIlvlFromCharLevel(nextRawLvl);
                    if (derived !== null) {
                      setMaxIlvl(derived);
                    }
                  }
                }
              }}
              onRefreshLeagues={handleRefreshLeagues}
              onAddCustomLeague={handleAddCustomLeague}
            />
          )}
        </div>

        {/* Mobile / Narrow-Screen Footer (below stacked Right Sidebar) */}
        <div className="lg:hidden">
          <AppFooter />
        </div>
      </div>

      {/* Modals */}
      <WelcomeGuideModal
        isOpen={welcomeModalOpen}
        defaultDontShowAgain={welcomeOpenedManually ? isWelcomeGuideDismissed() : true}
        onClose={handleCloseWelcomeModal}
      />

      <TradeOverlayModal
        isOpen={tradeOverlayModalOpen}
        onClose={() => setTradeOverlayModalOpen(false)}
      />

      <ImportBackupModal
        pendingBackup={pendingImportBackup}
        existingFolderCount={folders.length}
        existingPresetCount={presets.length}
        onClose={() => setPendingImportBackup(null)}
        onMerge={handleConfirmImportMerge}
        onReplace={handleConfirmImportReplace}
      />

      <ErrorBoundary
        variant="modal"
        title="Update Database Modal Error"
        onResetView={() => setUpdateModalOpen(false)}
      >
        <UpdateDatabaseModal
          isOpen={updateModalOpen}
          database={database}
          statIndex={statLookupIndex}
          manualMappings={manualMappings}
          categorySlugOverrides={categorySlugOverrides}
          onClose={() => setUpdateModalOpen(false)}
          onDatabaseUpdated={handleDatabaseUpdated}
          onLeaguesUpdated={handleLeaguesUpdated}
          onResetToStarter={handleResetToStarter}
          onResetAllManualMappings={handleResetAllManualMappings}
          onSaveCategorySlugOverride={handleSaveCategorySlugOverride}
        />
      </ErrorBoundary>

      <StatIdMapperModal
        mod={mappingMod}
        currentStatId={mappingModResolved?.statId}
        isManual={Boolean(mappingModResolved?.isManual)}
        resolutionTier={mappingModResolved?.resolutionTier}
        tradeStats={database.tradeStats}
        matchingCandidates={mappingModResolved?.allSameTextCandidates ?? []}
        onClose={() => setMappingMod(null)}
        onSelectStat={handleAssignManualStat}
        onClearManualMapping={handleClearManualMapping}
      />

      <ErrorBoundary
        variant="modal"
        title="Save Preset Modal Error"
        onResetView={() => setPresetModalState(null)}
      >
        <SavePresetModal
          isOpen={Boolean(presetModalState)}
          mode={presetModalState?.mode ?? 'create'}
          targetPreset={presetModalState?.preset ?? null}
          defaultName={defaultPresetMeta.defaultName}
          defaultNote={defaultPresetMeta.defaultNote}
          itemMode={itemMode}
          uniqueSummary={
            itemMode === 'unique' && selectedUnique
              ? {
                  uniqueName: selectedUnique.name,
                  baseType: activeUniqueBaseType || selectedUnique.baseType,
                  statCount: selectedUniqueStats.length,
                  perfectionPct: uniquePerfectionPct,
                }
              : null
          }
          metaSummary={
            itemMode === 'meta'
              ? {
                  modCount: metaSelectedMods.length,
                  weightedCount: metaCounts.weightedCount,
                  notCount: metaCounts.notCount,
                  slotCount: metaGearScopeCategories.length,
                  defenseSummary: formatDefenseBasesSummary(metaDefenseBases, '/'),
                }
              : null
          }
          customSummary={
            itemMode === 'custom'
              ? {
                  subject:
                    customConfig.itemNameOrBase.trim() ||
                    customActiveCategory?.label ||
                    'Custom Sheet',
                  rowCount: customConfig.rows.length,
                  mappedCount: customSummary.mappedActiveCount,
                  manualCount: customSummary.manualActiveCount,
                  formulaLabel:
                    customConfig.formula === 'span'
                      ? 'Span (100/(Max-Min))'
                      : 'Standard (100/Max)',
                }
              : null
          }
          folders={folders}
          category={
            presetModalState?.mode === 'edit' && presetModalState.preset
              ? database.categories.find((c) => c.id === presetModalState.preset!.categoryId) ??
                activeCategory
              : itemMode === 'custom'
                ? customActiveCategory ?? activeCategory
                : itemMode === 'unique'
                  ? uniqueActiveCategory
                  : activeCategory
          }
          defenseSubtype={defenseSubtype}
          baseType={
            itemMode === 'custom'
              ? customConfig.itemNameOrBase.trim()
              : itemMode === 'unique'
                ? activeUniqueBaseType
                : baseType
          }
          maxIlvl={itemMode === 'meta' ? metaMaxIlvl : maxIlvl}
          selectedCount={
            itemMode === 'custom'
              ? customConfig.rows.filter((r) => r.enabled).length
              : itemMode === 'meta'
                ? metaSelectedMods.length
                : itemMode === 'unique'
                  ? selectedUniqueStats.length
                  : resolvedSelectedMods.length
          }
          onClose={() => setPresetModalState(null)}
          onSave={(name, folderId, note) => {
            if (presetModalState?.mode === 'edit' && presetModalState.preset) {
              handleEditPresetSave(presetModalState.preset.id, name, folderId, note);
            } else if (presetModalState?.mode === 'overwrite' && presetModalState.preset) {
              handleOverwritePresetSave(presetModalState.preset.id, name, folderId, note);
            } else {
              handleSavePreset(name, folderId, note);
            }
          }}
          onCreateFolder={handleCreateFolder}
        />
      </ErrorBoundary>

      <AddCustomModModal
        isOpen={addCustomModModalOpen}
        category={activeCategory}
        tradeStats={database.tradeStats}
        onClose={() => setAddCustomModModalOpen(false)}
        onAddCustomMod={handleAddCustomMod}
      />

      <BulkPasteEssenceModal
        isOpen={bulkPasteModalOpen}
        category={activeCategory}
        tradeStats={database.tradeStats}
        onClose={() => setBulkPasteModalOpen(false)}
        onImportCustomMods={handleBulkImportCustomMods}
      />

      <ErrorBoundary
        variant="modal"
        title="Paste Item Modal Error"
        onResetView={() => setPasteItemModalOpen(false)}
      >
        <PasteItemModal
          isOpen={pasteItemModalOpen}
          initialText={pasteItemInitialText}
          database={database}
          customMods={customMods}
          manualMappings={manualMappings}
          activeCategory={activeCategory}
          activeDefenseSubtype={defenseSubtype}
          maxIlvl={maxIlvl}
          vmaxOverrides={vmaxOverrides}
          resolvedSelectedMods={resolvedSelectedMods}
          countGroupMins={countGroupMins}
          thresholdSettings={thresholdSettings}
          thresholdCalc={thresholdCalc}
          activeHolisticTarget={holisticTarget}
          activeHolisticResult={holisticResult}
          itemMode={itemMode === 'unique' ? 'unique' : 'rare'}
          uniqueNameIndex={uniqueNameIndex}
          statLookupIndex={statLookupIndex}
          activeUnique={selectedUnique}
          activeUniqueSelectedStats={selectedUniqueStats}
          activeUniqueDeltaCalc={uniqueDeltaCalc}
          presets={presets}
          activePresetId={activePresetId}
          preselectedPinPresetId={pastePreselectedPinPresetId}
          onPinItemToPreset={handlePinItemToPreset}
          onClose={() => {
            setPasteItemModalOpen(false);
            setPastePreselectedPinPresetId(null);
          }}
          onApplyLoadPlan={handleApplyPastedItem}
          onApplyUniqueLoadPlan={handleApplyUniqueLoadPlan}
        />
      </ErrorBoundary>
      <ErrorBoundary
        variant="modal"
        title="Equipped Overview Error"
        onResetView={() => setEquippedOverviewOpen(false)}
      >
        <EquippedOverviewModal
          isOpen={equippedOverviewOpen}
          presets={presets}
          folders={folders}
          activePresetId={activePresetId}
          activeLeague={activeLeagueName}
          database={database}
          customMods={customMods}
          manualMappings={manualMappings}
          vmaxOverrides={vmaxOverrides}
          categorySlugOverrides={categorySlugOverrides}
          uniqueNameIndex={uniqueNameIndex}
          basePinnedEvaluations={pinnedEvaluationsByPresetId}
          presetTradeUrlById={savedPresetTradeUrlsById}
          onClose={() => setEquippedOverviewOpen(false)}
          onLoadPreset={handleLoadPreset}
          onInspectPinnedItem={(preset) => {
            if (!preset.pinnedItem?.rawText) return;
            setEquippedOverviewOpen(false);
            setPastePreselectedPinPresetId(preset.id);
            setPasteItemInitialText(preset.pinnedItem.rawText);
            setPasteItemModalOpen(true);
          }}
          onPasteAndPin={(preset) => {
            setEquippedOverviewOpen(false);
            setPastePreselectedPinPresetId(preset.id);
            setPasteItemInitialText('');
            setPasteItemModalOpen(true);
          }}
          onUnpinItem={(presetId) => handlePinItemToPreset(presetId, null)}
        />
      </ErrorBoundary>
      <ErrorBoundary
        variant="modal"
        title="Meta-Preset Text Modal Error"
        onResetView={() => setMetaTextModalOpen(false)}
      >
        <MetaPresetTextModal
          isOpen={metaTextModalOpen}
          onClose={() => setMetaTextModalOpen(false)}
          pool={aggregatedMetaPool}
          selectedMods={metaSelectedMods}
          aiContext={metaAiPromptContext}
          disabledScopeLookup={metaDisabledScopeLookup}
          onEnableMissingScopeCategories={(categoryIds) => {
            setMetaGearScopeCategories((prev) => {
              const merged = new Set(prev);
              for (const id of categoryIds) merged.add(id);
              return metaEligibleCategories
                .map((c) => c.id)
                .filter((id) => merged.has(id));
            });
          }}
          onApplyImport={handleApplyMetaTextImport}
        />
      </ErrorBoundary>
      <ErrorBoundary
        variant="modal"
        title="Rare / Craft Text Modal Error"
        onResetView={() => setRareTextModalOpen(false)}
      >
        {rareTextExportPool && (
          <RarePresetTextModal
            isOpen={rareTextModalOpen}
            onClose={() => setRareTextModalOpen(false)}
            pool={rareTextExportPool}
            selectedMods={selectedMods}
            presetName={(() => {
              if (!activePresetId) return null;
              const activePreset = presets.find((p) => p.id === activePresetId);
              if (!activePreset || activePreset.categoryId !== activeCategory.id) return null;
              return activePreset.name;
            })()}
            waystoneTierMin={effectiveQuickFilters.waystoneTierMin}
            waystoneTierMax={effectiveQuickFilters.waystoneTierMax}
            onApplyImport={handleApplyRareTextImport}
          />
        )}
      </ErrorBoundary>
      <ErrorBoundary
        variant="modal"
        title="Unique Text Modal Error"
        onResetView={() => setUniqueTextModalOpen(false)}
      >
        {uniqueTextExportPool && (
          <UniquePresetTextModal
            isOpen={uniqueTextModalOpen}
            onClose={() => setUniqueTextModalOpen(false)}
            pool={uniqueTextExportPool}
            selectedUniqueStats={selectedUniqueStats}
            selectedVaalMods={uniqueVaalMods}
            presetName={(() => {
              if (!activePresetId) return null;
              const activePreset = presets.find((p) => p.id === activePresetId);
              if (!activePreset || activePreset.presetType !== 'unique') return null;
              return activePreset.name;
            })()}
            onApplyImport={handleApplyUniqueTextImport}
          />
        )}
      </ErrorBoundary>
      <ErrorBoundary
        variant="modal"
        title="Custom Text Modal Error"
        onResetView={() => setCustomTextModalOpen(false)}
      >
        <CustomPresetTextModal
          isOpen={customTextModalOpen}
          onClose={() => setCustomTextModalOpen(false)}
          rows={customConfig.rows}
          dbSearchIndex={customDbSearchIndex}
          categoryLabel={customActiveCategory?.label ?? null}
          itemNameOrBase={customConfig.itemNameOrBase}
          formula={customConfig.formula}
          targetN={customConfig.targetN}
          presetName={(() => {
            if (!activePresetId) return null;
            const activePreset = presets.find((p) => p.id === activePresetId);
            if (!activePreset || activePreset.presetType !== 'custom') return null;
            return activePreset.name;
          })()}
          onApplyImport={handleApplyCustomTextImport}
        />
      </ErrorBoundary>
      <ErrorBoundary
        variant="modal"
        title="Resist Tuner Modal Error"
        onResetView={() => setResistTunerModalOpen(false)}
      >
        <ResistTunerModal
          isOpen={resistTunerModalOpen}
          profile={resistTunerProfile}
          pinnedRawText={(() => {
            if (!activePresetId) return null;
            const activePreset = presets.find((p) => p.id === activePresetId);
            if (!activePreset || activePreset.categoryId !== activeCategory.id) return null;
            return activePreset.pinnedItem?.rawText ?? null;
          })()}
          categoryLabel={activeCategory.label}
          categoryMods={categoryMods}
          maxIlvl={maxIlvl}
          database={database}
          customMods={customMods}
          onProfileChange={setResistTunerProfile}
          onApply={(tunerResult: ResistTunerResult, nextProfile: ResistTunerProfile) => {
            setResistTunerProfile(nextProfile);
            const applied = applyResistTunerToSelectedMods({
              selectedMods,
              categoryMods,
              pseudoMods,
              tunerResult,
            });
            setSelectedMods(applied.nextSelectedMods);
            setResistTunerModalOpen(false);
            setShareToastMessage(applied.summaryToast);
            window.setTimeout(() => {
              setShareToastMessage((curr) => (curr === applied.summaryToast ? null : curr));
            }, 4500);
          }}
          onClose={() => setResistTunerModalOpen(false)}
        />
      </ErrorBoundary>
    </div>
  );
}
