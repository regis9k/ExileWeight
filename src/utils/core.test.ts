import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateFinalWeight,
  calculateWeightedSumThreshold,
  computeModRollSummary,
  getModBaseAffinityBadges,
  isModEligibleForBaseType,
  isModEligibleForDefense,
} from './weightCalculator';
import {
  buildTradePayload,
  buildTradeUrl,
  deriveMaxIlvlFromCharLevel,
  parseNonNegativeIntFilter,
  parsePositiveIntFilter,
  replaceTradeUrlLeague,
  resolveModifiersCountStatId,
  sanitizeTradePayload,
} from './tradeUrlBuilder';
import {
  VERIFIED_REPOE_TRADE_MAP,
  buildStatLookupIndex,
  buildUnverifiedAmbiguousAudit,
  cleanPoe2Markup,
  findMatchingTradeCandidates,
  formatAmbiguousAuditText,
  getInflatingRuneStatsForHolisticMode,
  getOrBuildStatLookupIndex,
  getPrimaryRepoeStatKey,
  getPseudoManualMappingKey,
  getRepoeManualMappingKey,
  isAllowedTradeStatIdForPool,
  matchModToTradeStat,
  mergeTradeStatAnnotations,
  normalizeStatTemplate,
  normalizeStemTemplate,
  parseTradeStatsJson,
  remapAllCategoryMods,
  resolveModTradeStat,
} from './statMatcher';
import {
  TierStep,
  estimateWeightedSumTier,
  evalAffixTierCurve,
  formatAverageTier,
  formatTierDescriptor,
  solveContinuousTier,
} from './tierEstimator';
import {
  CURRENT_REPOE_SCHEMA_VERSION,
  applyIndexHandler,
  canModSpawnOnBaseItem,
  checkNormalRareDroppableRepoeBase,
  collectCasterBaseDebugSamples,
  detectExactDefenseSubtypeFromTags,
  discoverCategoriesFromBaseItems,
  extractCategoryBaseItems,
  filterBaseItemsForCategory,
  formatBaseTypeOptionLabel,
  humanizeGrantedEffectId,
  inferKnownStatScaleHandlers,
  isExcludedNonEquippableItemClass,
  isNormalRareDroppableBase,
  isTimeLostJewelRepoeBase,
  parseRepoeModText,
  parseRepoeToDatabase,
  resolveCategoryFromEssenceClass,
  resolveRepoeBaseCategoryId,
  scaleStatRange,
} from './repoeParser';
import {
  buildItemLoadPlan,
  cleanClipboardModLine,
  computeEffectiveSocketedRuneCount,
  evaluateItemInPreset,
  isBondedModLine,
  looksLikePoe2ItemText,
  parsePoe2ItemText,
} from './itemClipboardParser';
import {
  buildSkillDisplayNameMap,
  fetchPob2EssenceLua,
  fetchRepoeEssences,
  fetchRepoeStatTranslations,
  fetchTradeStatsMirror,
  parseTradeCategoryFiltersPayload,
  withCacheBust,
} from './repoeFetcher';
import { parsePob2EssenceLua, stripLuaComments } from './pob2EssenceParser';
import {
  bulkCandidateToCustomMod,
  extractRollAndTemplate,
  parseBulkEssenceTable,
} from './bulkModParser';
import { createStarterDatabase } from '../data/starterDataset';
import {
  POE2_CATEGORIES,
  buildTradeCategorySlugIndex,
  getCategoryAffixCaps,
  hasBaseTypeTagFiltering,
  hasCategoryPseudoMods,
  hasCategoryRequirements,
  hasEquipmentSpiritFilter,
  isArmourDefenseCategory,
  isAttackWeaponCategory,
  isCategoryEligibleForMetaPreset,
  isJewelCategory,
  isSlugInLiveTradeCategories,
  isSocketableCategory,
  isTimeLostJewelCategory,
  resolveTradeCategorySlug,
} from '../data/categories';
import {
  DEFAULT_MAX_ILVL,
  DEFAULT_QUICK_FILTERS,
  DEFAULT_THRESHOLD_SETTINGS,
  MAX_PRESET_NOTE_LENGTH,
  buildEmergencyBackupJsonFromLocalStorage,
  clearAllManualMappings,
  createBackupPayload,
  createExampleBootsPreset,
  customModToModDefinition,
  loadCategorySlugOverrides,
  loadCustomMods,
  loadFolders,
  loadManualMappings,
  loadPresets,
  mergeCategoryModsWithCustom,
  mergeImportedBackup,
  normalizePresetNote,
  normalizeQuickTradeFilters,
  normalizeSavedMetaConfig,
  normalizeSavedSelectedMods,
  normalizeSavedUniqueConfig,
  parseBackupJson,
  saveCategorySlugOverrides,
  saveCustomMods,
  saveFolders,
  saveLeague,
  saveManualMappings,
  savePresets,
  subscribeStorageWarnings,
} from './presetsStorage';
import {
  detectOfficialTradeJsonKind,
  parseManualTradeFiltersJson,
} from './manualTradeImport';
import {
  normalizeDecimalString,
  parseBoundedInt,
  parseLocaleDecimal,
  parseNonNegativeLocaleDecimal,
  parsePositiveLocaleDecimal,
  resolveSafeModifiersRange,
  resolveSafeSocketRange,
} from './numberInput';
import {
  DEFAULT_PARETO_SWEEP_STATE,
  generateParetoBands,
  normalizeParetoSweepState,
  shouldTriggerGlobalEnterSearch,
} from './paretoSweepEngine';
import { isValidModDatabaseShape } from './indexedDb';
import {
  ALL_CONCRETE_DEFENSE_BASES,
  DEFAULT_META_CORE_CATEGORIES,
  aggregateMetaModPool,
  buildMetaModPoolKey,
  computeMetaSlotCoverage,
  createDefaultMetaPresetConfig,
  formatDefenseBasesSummary,
  projectMetaPresetToSlot,
} from './metaPresetEngine';
import { shouldToggleModRowClick } from '../components/ModRow';
import {
  DEFAULT_FALLBACK_LEAGUES,
  LEAGUE_REFRESH_UNAVAILABLE_MESSAGE,
  VERCEL_LEAGUES_PROXY_URL,
  addCustomLeagueToState,
  applyFetchedLeagues,
  buildLeagueDropdownOptions,
  containsPoe1Poison,
  detectNewChallengeLeague,
  fetchActivePoe2Leagues,
  loadInitialSelectedLeague,
  loadLeagueState,
  parseLeaguesPayload,
  pickDefaultLeague,
  pickNewestChallengeLeague,
  sortTradeLeagues,
} from './leagues';
import leaguesProxyHandler, {
  extractPoe2LeaguesFromPoeNinjaPayload,
  extractPoe2LeaguesFromTradePayload,
} from '../../api/leagues.js';
import { extractTradeCategoryOptionsFromFiltersPayload } from '../../api/trade-filters.js';
import { APP_VERSION, formatVersionTooltip } from '../version';
import {
  buildMetaPresetAiPrompt,
  buildMetaPresetTsvFilename,
  exportMetaPresetToTsv,
  formatExportMultiplier,
  getMetaExportSectionCode,
  parseMetaPresetTextImport,
} from './metaPresetTextCodec';
import {
  formatHolisticRawDiffNote,
  formatWeaponDpsBreakdown,
  getDefaultSimulatorSockets,
  simulateItemWithRunes,
} from './itemRuneSimulator';
import {
  buildSavedPresetTradeOverlayContext,
  buildUpgradePlus10TradeUrl,
  compareCandidateAgainstEquipped,
  evaluatePinnedItemAgainstPreset,
  isPresetPinnable,
  resolveSavedPresetTradeUrl,
  sortEquippedOverviewRows,
} from './equippedEvaluator';
import {
  TradeOverlayContext,
  appendTradeOverlayHash,
  buildRareTradeOverlayContext,
  buildTradeOverlayContext,
  buildUniqueTradeOverlayContext,
  decodeTradeOverlayContext,
  encodeTradeOverlayContext,
} from './tradeOverlayContext';
import {
  OVERLAY_ELEMENT_STAT_REGEXES,
  buildTradeOverlayUserscript,
  parseOverlayStatsFromText,
} from './tradeOverlayUserscript';
import {
  MODIFIER_COUNT_PSEUDO_KINDS,
  buildAllPseudoMods,
  buildPseudoModRequiredConstraint,
  buildPseudoResistanceMods,
  buildPseudoResistanceRequiredConstraint,
  detectResistanceDoubleCounting,
  expandPseudoModFilters,
  expandPseudoResistanceFilters,
  getActivePseudoCoverage,
  getConflictingAttributePseudoKinds,
  getConflictingPseudoKinds,
  getModAtomicPseudoDomains,
  isModCoveredByPseudo,
  isModifierCountPseudoKind,
  isRemovedMetaPseudoPoolKey,
  isRemovedPseudoModId,
  resolveNativePseudoStatId,
  resolvePseudoModStatIds,
} from './pseudoResistances';
import {
  DEFAULT_RESIST_TUNER_PROFILE,
  applyResistTunerToSelectedMods,
  computeResistTunerResult,
  extractPinnedItemResistContributions,
  getCategoryMaxSingleElementResistT1,
  normalizeResistTunerProfile,
} from './resistTuner';
import {
  getActiveCountGroups,
  getAvailableCountGroupsForMod,
  getModeButtonLabel,
  getNextModConstraintState,
  normalizeCountGroupMins,
  resolveModConstraintMode,
} from './modConstraintMode';
import {
  DEFAULT_HOLISTIC_TARGET,
  adaptHolisticModeForContext,
  adaptSortOptionForContext,
  applyHolisticEquipmentOverrides,
  calculateHolisticTarget,
  HolisticCalculationResult,
  computeLocalSlotBudget,
  getActiveHolisticLocalModIds,
  getAvailableHolisticModes,
  getAvailableSortOptions,
  getHolisticKind,
  normalizeHolisticTarget,
} from './holisticEngine';
import {
  MAX_FOLDER_DEPTH,
  canCreateSubfolder,
  canDropFolder,
  deleteFolderWithStrategy,
  duplicatePresetInList,
  extractFolderSubtreeForExport,
  flattenFoldersForSelect,
  getChildFolders,
  getFolderDepth,
  getFolderPresetCounts,
  getPresetsInFolder,
  moveFolder,
  movePreset,
  normalizeFolders,
  suggestDuplicatePresetName,
} from './folderTree';
import {
  computeDatabaseUpdateDiff,
  databaseNeedsBaseTypesMigration,
  isDatabaseStale,
  runFullDatabaseAutoFetch,
} from './databaseAutoUpdater';
import {
  SHARE_HASH_PREFIX,
  decodeSharedSetupFromHash,
  encodeSharedSetupToHash,
  resolveSelectedModsForCategory,
} from './shareSetup';
import {
  POB2_UNIQUES_FALLBACK_FILES,
  buildBaseTypeCategoryMap,
  buildCategoryBaseModLookup,
  buildUniqueNameIndex,
  countCorruptedUniqueBaseTypes,
  detectUniqueStatDefaultDirection,
  extractUniqueStatRange,
  formatFixedUniqueLineDisplay,
  getActiveUniqueBaseType,
  getActiveUniqueLines,
  getUniqueStatMappingKey,
  hasCorruptedUniqueBaseTypes,
  isCorruptedUniqueBaseType,
  isForcedFixedUniqueLine,
  parsePob2UniquesLua,
  resolveUniqueStatTradeId,
} from './uniqueParser';
import { calculateUniqueDeltaWeights } from './uniqueMath';
import {
  buildUniqueLoadPlan,
  calculateUniqueStatPerfectionPct,
  computeUniqueUpgradeTargetPct,
  evaluatePastedUnique,
  looksLikePoe2UniqueText,
  parsePastedUniqueItem,
} from './uniqueClipboardParser';
import {
  MAX_DEFAULT_PRESET_NAME_LENGTH,
  MAX_DEFAULT_PRESET_NOTE_LENGTH,
  generateDefaultPresetMeta,
  shortenStatLabelForNote,
} from './presetMetaGenerator';
import {
  formatDatabaseUpdateDiffSummary,
  hydrateMetaPresetAgainstDb,
  hydrateRarePresetAgainstDb,
  hydrateUniquePresetAgainstDb,
} from './presetHydration';
import type {
  ItemCategoryMeta,
  ModDatabase,
  Poe2TradePayload,
  PresetFolder,
  SavedPreset,
  SelectedUniqueStatConfig,
  TradeStatEntry,
  UniqueStatLine,
} from '../types/poe2';
import { CustomEssenceMod, ModDefinition, SelectedMetaModConfig } from '../types/poe2';

test('single-value mod V_max and normalized weight calculation', () => {
  const starter = createStarterDatabase();
  const lifeMod = starter.modsByCategory['armour.gloves'].find((m) => m.id.includes('max_life'))!;
  assert.ok(lifeMod);

  const summary82 = computeModRollSummary(lifeMod, 82);
  assert.equal(summary82.vMax, 139);
  assert.equal(calculateFinalWeight(summary82.vMax, 1.0), 0.719);
  assert.equal(calculateFinalWeight(summary82.vMax, 1.5), 1.079);

  // Lowering Max ilvl to 72 excludes Tier 1 (ilvl 81, max 139), leaving Tier 2 (max 114)
  const summary72 = computeModRollSummary(lifeMod, 72);
  assert.equal(summary72.vMax, 114);
  assert.equal(calculateFinalWeight(summary72.vMax, 1.0), 0.877);
});

test('range mod V_max uses arithmetic mean (X_max + Y_max) / 2', () => {
  const starter = createStarterDatabase();
  const fireRingMod = starter.modsByCategory['accessory.ring'].find((m) =>
    m.id.includes('add_fire_attacks')
  )!;
  assert.ok(fireRingMod);

  // Tier 1: (21-29) to (37-49) => (29 + 49) / 2 = 39
  const summary = computeModRollSummary(fireRingMod, 82);
  assert.equal(summary.vMax, 39);
  assert.equal(calculateFinalWeight(summary.vMax, 1.0), 2.564);
  assert.equal(calculateFinalWeight(summary.vMax, 1.1), 2.821);
});

test('defense subtype filtering excludes non-matching armour mods', () => {
  const starter = createStarterDatabase();
  const mods = starter.modsByCategory['armour.gloves'];
  const armourFlat = mods.find((m) => m.id.includes('flat_armour'))!;
  const esFlat = mods.find((m) => m.id.includes('flat_es'))!;
  const life = mods.find((m) => m.id.includes('max_life'))!;

  assert.equal(isModEligibleForDefense(armourFlat, 'str'), true);
  assert.equal(isModEligibleForDefense(armourFlat, 'int'), false);
  assert.equal(isModEligibleForDefense(esFlat, 'int'), true);
  assert.equal(isModEligibleForDefense(esFlat, 'str'), false);
  assert.equal(isModEligibleForDefense(life, 'str'), true);
  assert.equal(isModEligibleForDefense(life, 'dex'), true);
});

test('weighted sum threshold sums top N multipliers, caps N, and respects manual override / clear', () => {
  const multipliers = [1.5, 1.0, 1.2, 0.5, 1.0];

  // Top 4 multipliers: 1.5 + 1.2 + 1.0 + 1.0 = 4.7 => maxScoreN = 470 => 85% = 399.5
  const calc = calculateWeightedSumThreshold(multipliers, {
    targetMatchedMods: 4,
    targetPerfectionPct: 85,
    manualMinOverride: '',
    isMinCleared: false,
  });
  assert.equal(calc.effectiveN, 4);
  assert.equal(calc.maxScoreN, 470);
  assert.equal(calc.calculatedMin, 399.5);
  assert.equal(calc.effectiveMin, 399.5);

  // Capped at selected mod count (2 mods selected, target 4 => N = 2)
  const capped = calculateWeightedSumThreshold([1.0, 1.5], {
    targetMatchedMods: 4,
    targetPerfectionPct: 90,
    manualMinOverride: '',
    isMinCleared: false,
  });
  assert.equal(capped.effectiveN, 2);
  assert.equal(capped.maxScoreN, 250);
  assert.equal(capped.effectiveMin, 225);

  // Manual override
  const overridden = calculateWeightedSumThreshold(multipliers, {
    targetMatchedMods: 4,
    targetPerfectionPct: 85,
    manualMinOverride: '310',
    isMinCleared: false,
  });
  assert.equal(overridden.effectiveMin, 310);
  assert.equal(overridden.isManualOverride, true);

  // Cleared omits min (returns undefined)
  const cleared = calculateWeightedSumThreshold(multipliers, {
    targetMatchedMods: 4,
    targetPerfectionPct: 85,
    manualMinOverride: '',
    isMinCleared: true,
  });
  assert.equal(cleared.effectiveMin, undefined);
});

test('trade payload builder outputs exact PoE 2 Trade API schema for armour and weapons', () => {
  const starter = createStarterDatabase();
  const glovesCat = starter.categories.find((c) => c.id === 'armour.gloves')!;
  const bowCat = starter.categories.find((c) => c.id === 'weapon.bow')!;

  const glovesPayload = buildTradePayload({
    category: glovesCat,
    weightedFilters: [
      { statId: 'explicit.stat_3299347043', weight: 0.719 },
      { statId: 'explicit.stat_4080418644', weight: 3.03 },
    ],
    minWeightSum: undefined, // cleared
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      league: 'Dawn of the Hunt',
      status: 'securable',
      maxPrice: '15',
      currency: 'divine',
      corrupted: 'false',
      openPrefix: true,
      openSuffix: false,
      minPdps: '500', // Should be ignored for gloves (non-weapon)
      sort: 'weight_desc',
    },
    emptyPrefixStatId: starter.emptyPrefixStatId,
    emptySuffixStatId: starter.emptySuffixStatId,
  });

  assert.equal(glovesPayload.query.status.option, 'securable');
  assert.equal(glovesPayload.query.stats[0].type, 'weight');
  assert.equal('value' in glovesPayload.query.stats[0], false); // min omitted when cleared
  assert.equal(glovesPayload.query.stats.length, 2); // second group for Open Prefix
  assert.equal(glovesPayload.query.stats[1].filters[0].id, 'pseudo.pseudo_number_of_empty_prefix_mods');
  assert.deepEqual(glovesPayload.query.filters.trade_filters?.filters.price, {
    max: 15,
    option: 'divine',
  });
  assert.deepEqual(glovesPayload.query.filters.misc_filters?.filters.corrupted, { option: 'false' });
  assert.equal(glovesPayload.query.filters.equipment_filters, undefined);
  assert.deepEqual(glovesPayload.sort, { 'statgroup.0': 'desc' });

  const url = buildTradeUrl('Dawn of the Hunt', glovesPayload);
  assert.ok(url.startsWith('https://www.pathofexile.com/trade2/search/poe2/Dawn%20of%20the%20Hunt?q='));

  // Weapon payload includes equipment_filters
  const bowPayload = buildTradePayload({
    category: bowCat,
    weightedFilters: [{ statId: 'explicit.stat_1509134228', weight: 0.559 }],
    minWeightSum: 85,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      minDps: '600',
      minPdps: '450',
      minEdps: '',
      sort: 'price_asc',
    },
  });

  assert.deepEqual(bowPayload.query.filters.equipment_filters?.filters, {
    dps: { min: 600 },
    pdps: { min: 450 },
  });
  assert.deepEqual(bowPayload.query.stats[0].value, { min: 85 });
  assert.deepEqual(bowPayload.sort, { price: 'asc' });
});

test('trade stats parser and automatic + manual stat ID matcher handle official JSON, local, and desecrated pools', () => {
  const sampleOfficialJson = JSON.stringify({
    result: [
      {
        id: 'explicit',
        label: 'Explicit',
        entries: [
          { id: 'explicit.stat_3299347043', text: '+# to maximum Life', type: 'explicit' },
          { id: 'explicit.stat_1509134228', text: '#% increased Physical Damage (Local)', type: 'explicit' },
          { id: 'explicit.stat_1509134229', text: '#% increased Physical Damage', type: 'explicit' },
        ],
      },
      {
        id: 'desecrated',
        label: 'Desecrated',
        entries: [
          { id: 'desecrated.stat_3299347043', text: '+# to maximum Life', type: 'desecrated' },
        ],
      },
      {
        id: 'pseudo',
        label: 'Pseudo',
        entries: [
          { id: 'pseudo.pseudo_number_of_empty_prefix_mods', text: '# Empty Prefix Modifiers', type: 'pseudo' },
          { id: 'pseudo.pseudo_number_of_empty_suffix_mods', text: '# Empty Suffix Modifiers', type: 'pseudo' },
        ],
      },
    ],
  });

  const parsed = parseTradeStatsJson(sampleOfficialJson);
  assert.equal(parsed.entries.length, 6);
  assert.equal(parsed.emptyPrefixStatId, 'pseudo.pseudo_number_of_empty_prefix_mods');
  assert.equal(parsed.emptySuffixStatId, 'pseudo.pseudo_number_of_empty_suffix_mods');
  assert.equal(normalizeStatTemplate('+(100-120) to Maximum Life'), '# to maximum life');

  const idx = buildStatLookupIndex(parsed.entries);

  const localPhysMod: ModDefinition = {
    id: 'test::local_phys',
    group: 'LocalPhys',
    categoryId: 'weapon.bow',
    text: '#% increased Physical Damage',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    tiers: [],
  };

  const desecLifeMod: ModDefinition = {
    id: 'test::desec_life',
    group: 'DesecLife',
    categoryId: 'armour.gloves',
    text: '+# to maximum Life',
    affixType: 'prefix',
    pool: 'desecrated',
    isRangeMod: false,
    isLocal: false,
    tiers: [],
  };

  assert.equal(matchModToTradeStat(localPhysMod, idx, {}).statId, 'explicit.stat_1509134228');
  assert.equal(matchModToTradeStat(desecLifeMod, idx, {}).statId, 'desecrated.stat_3299347043');

  // Manual override takes highest precedence
  const manualHit = matchModToTradeStat(desecLifeMod, idx, {
    'test::desec_life': { statId: 'explicit.stat_3299347043', statText: '+# to maximum Life' },
  });
  assert.equal(manualHit.statId, 'explicit.stat_3299347043');
  assert.equal(manualHit.isManual, true);
});

test('RePoE parser indexes categories, defense subtypes, and pools accurately', () => {
  const db = parseRepoeToDatabase({
    baseItems: {
      IronGauntlets: {
        item_class: 'Gloves',
        tags: ['str_armour', 'gloves', 'armour', 'default'],
      },
      SilkGloves: {
        item_class: 'Gloves',
        tags: ['int_armour', 'gloves', 'armour', 'default'],
      },
    },
    mods: {
      IncreasedLife1: {
        name: 'Vigorous',
        domain: 'item',
        generation_type: 'prefix',
        groups: ['IncreasedLife'],
        required_level: 81,
        stats: [{ id: 'base_maximum_life', min: 115, max: 139 }],
        spawn_weights: [
          { tag: 'gloves', weight: 1000 },
          { tag: 'default', weight: 0 },
        ],
      },
      LocalArmour1: {
        name: 'Carapaced',
        domain: 'item',
        generation_type: 'prefix',
        groups: ['BaseLocalDefences'],
        required_level: 78,
        stats: [{ id: 'local_base_physical_damage_reduction_rating', min: 92, max: 120 }],
        spawn_weights: [
          { tag: 'str_armour', weight: 1000 },
          { tag: 'default', weight: 0 },
        ],
      },
      MonsterIgnoredMod: {
        name: 'MonsterBuff',
        domain: 'monster',
        generation_type: 'prefix',
        groups: ['Monster'],
        required_level: 1,
        stats: [{ id: 'base_maximum_life', min: 500, max: 1000 }],
        spawn_weights: [{ tag: 'default', weight: 1000 }],
      },
    },
    statTranslations: [
      {
        ids: ['base_maximum_life'],
        English: [{ string: '{0} to maximum Life', format: ['+#'] }],
      },
      {
        ids: ['local_base_physical_damage_reduction_rating'],
        English: [{ string: '{0} to Armour', format: ['+#'] }],
      },
    ],
    tradeStats: [
      { id: 'explicit.stat_3299347043', text: '+# to maximum Life', type: 'explicit' },
      { id: 'explicit.stat_3484657501', text: '+# to Armour (Local)', type: 'explicit' },
    ],
    manualMappings: {},
    repoeBaseUrl: 'https://repoe-fork.github.io/poe2/',
    tradeStatsSource: 'Test',
  });

  const gloveMods = db.modsByCategory['armour.gloves'];
  assert.equal(gloveMods.length, 2); // Monster mod filtered out
  const life = gloveMods.find((m) => m.group === 'IncreasedLife')!;
  const armour = gloveMods.find((m) => m.group === 'BaseLocalDefences')!;

  assert.equal(life.tradeStatId, 'explicit.stat_3299347043');
  assert.equal(armour.tradeStatId, 'explicit.stat_3484657501');
  assert.deepEqual(armour.defenseSubtypes, ['str']);
});

test('fetchRepoeStatTranslations merges stat_descriptions and advanced_mod_stat_descriptions when top-level 404s', async () => {
  const requested: string[] = [];
  const mockFetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    requested.push(url);
    if (url.endsWith('/stat_translations/stat_descriptions.min.json')) {
      return new Response(
        JSON.stringify([
          { ids: ['base_maximum_life'], English: [{ string: '{0} to maximum Life', format: ['+#'] }] },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.endsWith('/stat_translations/advanced_mod_stat_descriptions.min.json')) {
      return new Response(
        JSON.stringify([
          { ids: ['local_physical_damage_+%'], English: [{ string: '{0}% increased Physical Damage', format: ['#'] }] },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('Not Found', { status: 404 });
  }) as typeof fetch;

  const result = await fetchRepoeStatTranslations('https://repoe-fork.github.io/poe2/', mockFetch);
  assert.equal(result.warning, null);
  assert.ok(result.sourceLabel?.includes('stat_descriptions.min.json'));
  assert.ok(result.sourceLabel?.includes('advanced_mod_stat_descriptions.min.json'));
  assert.equal(result.translations.length, 2);
  assert.ok(requested.includes('https://repoe-fork.github.io/poe2/stat_translations.min.json'));
  assert.ok(requested.includes('https://repoe-fork.github.io/poe2/stat_translations/stat_descriptions.min.json'));
  assert.ok(requested.includes('https://repoe-fork.github.io/poe2/stat_translations/advanced_mod_stat_descriptions.min.json'));
});

test('fetchRepoeStatTranslations discovers stat description files via GitHub Contents API', async () => {
  const fetchedDownloadUrls: string[] = [];
  const mockFetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === 'https://api.github.com/repos/repoe-fork/poe2/contents/data') {
      return new Response(
        JSON.stringify([
          { name: 'base_items.min.json', path: 'data/base_items.min.json', type: 'file', download_url: 'https://raw.example/base_items.min.json' },
          { name: 'stat_translations', path: 'data/stat_translations', type: 'dir' },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url === 'https://api.github.com/repos/repoe-fork/poe2/contents/data/stat_translations') {
      return new Response(
        JSON.stringify([
          {
            name: 'item_stat_descriptions.min.json',
            path: 'poe2/stat_translations/item_stat_descriptions.min.json',
            type: 'file',
            download_url: 'https://raw.example/item_stat_descriptions.min.json',
          },
          {
            name: 'item_stat_descriptions.json',
            path: 'poe2/stat_translations/item_stat_descriptions.json',
            type: 'file',
            download_url: 'https://raw.example/item_stat_descriptions.json',
          },
          {
            name: 'passive_skill_stat_descriptions.min.json',
            path: 'poe2/stat_translations/passive_skill_stat_descriptions.min.json',
            type: 'file',
            download_url: 'https://raw.example/passive_skill_stat_descriptions.min.json',
          },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url === 'https://raw.example/item_stat_descriptions.min.json') {
      fetchedDownloadUrls.push(url);
      return new Response(
        JSON.stringify([
          { ids: ['base_maximum_life'], English: [{ string: '{0} to maximum Life', format: ['+#'] }] },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('Not Found', { status: 404 });
  }) as typeof fetch;

  const result = await fetchRepoeStatTranslations('https://repoe-fork.github.io/poe2/', mockFetch);
  assert.equal(result.warning, null);
  assert.equal(result.translations.length, 1);
  assert.ok(result.sourceLabel?.includes('item_stat_descriptions.min.json'));
  assert.deepEqual(fetchedDownloadUrls, ['https://raw.example/item_stat_descriptions.min.json']);
});

test('partial failure without stat_translations still indexes mods and Plan B remaps + upgrades labels', async () => {
  const always404 = (async () => new Response('Not Found', { status: 404 })) as typeof fetch;
  const translationResult = await fetchRepoeStatTranslations('https://repoe-fork.github.io/poe2/', always404);
  assert.equal(translationResult.translations.length, 0);
  assert.ok(translationResult.warning);

  // Index without stat_translations and without Trade stats mirror
  const db = parseRepoeToDatabase({
    baseItems: {
      IronGloves: {
        item_class: 'Gloves',
        tags: ['str_armour', 'gloves', 'armour', 'default'],
      },
    },
    mods: {
      IncreasedLife1: {
        name: 'Vigorous',
        domain: 'item',
        generation_type: 'prefix',
        groups: ['IncreasedLife'],
        required_level: 81,
        stats: [{ id: 'base_maximum_life', min: 115, max: 139 }],
        spawn_weights: [
          { tag: 'gloves', weight: 1000 },
          { tag: 'default', weight: 0 },
        ],
      },
    },
    statTranslations: translationResult.translations,
    tradeStats: [],
    manualMappings: {},
    repoeBaseUrl: 'https://repoe-fork.github.io/poe2/',
    tradeStatsSource: 'Unavailable',
  });

  const gloveMods = db.modsByCategory['armour.gloves'];
  assert.equal(gloveMods.length, 1);
  assert.equal(gloveMods[0].isFallbackText, true);
  assert.equal(gloveMods[0].tradeStatId, undefined);

  // Plan B: User pastes official Trade Stats JSON and remaps the stored RePoE database
  const officialTradeStats = parseTradeStatsJson(
    JSON.stringify({
      result: [
        {
          id: 'explicit',
          label: 'Explicit',
          entries: [{ id: 'explicit.stat_3299347043', text: '+# to maximum Life', type: 'explicit' }],
        },
      ],
    })
  );

  const remapped = remapAllCategoryMods(db.modsByCategory, officialTradeStats.entries, {});
  const updatedLife = remapped.modsByCategory['armour.gloves'][0];
  assert.equal(remapped.matchedCount, 1);
  assert.equal(updatedLife.tradeStatId, 'explicit.stat_3299347043');
  assert.equal(updatedLife.text, '+# to maximum Life');
  assert.equal(updatedLife.isFallbackText, false);
});

test('parseTradeStatsJson supports Exiled Exchange 2 stats.ndjson ref fallback without matchers', () => {
  const ndjson = [
    JSON.stringify({
      ref: '+# to maximum Life',
      trade: { ids: { explicit: ['explicit.stat_3299347043'] } },
    }),
    JSON.stringify({
      ref: '#% increased Attack Speed',
      matchers: [{ string: '#% increased Attack Speed' }],
      trade: { ids: { explicit: ['explicit.stat_210067635'] } },
    }),
  ].join('\n');

  const parsed = parseTradeStatsJson(ndjson);
  assert.equal(parsed.entries.length, 2);
  assert.equal(parsed.entries[0].id, 'explicit.stat_3299347043');
  assert.equal(parsed.entries[0].text, '+# to maximum Life');
  assert.equal(parsed.entries[1].id, 'explicit.stat_210067635');
});

test('cleanPoe2Markup strips PoE 2 inline tooltip hyperlinks and brackets for display and matching', () => {
  assert.equal(
    cleanPoe2Markup('+#% to [Resistances|Cold Resistance]'),
    '+#% to Cold Resistance'
  );
  assert.equal(
    cleanPoe2Markup('#% increased [ItemRarity|Rarity of Items] found'),
    '#% increased Rarity of Items found'
  );
  assert.equal(
    cleanPoe2Markup('[LifeLeech|Leech] #% of Physical Attack Damage as Life'),
    'Leech #% of Physical Attack Damage as Life'
  );
  assert.equal(
    cleanPoe2Markup('#% increased [Chaos] Damage'),
    '#% increased Chaos Damage'
  );
  assert.equal(
    normalizeStatTemplate('+#% to [Resistances|Cold Resistance]'),
    normalizeStatTemplate('#% to Cold Resistance')
  );
});

test('index_handlers scaling converts all RePoE handler variants and rounds cleanly', () => {
  assert.deepEqual(scaleStatRange(60, 1080, ['per_minute_to_per_second']), { min: 1, max: 18 });
  assert.deepEqual(scaleStatRange(60, 1080, ['per_minute_to_per_second_2dp_if_required']), { min: 1, max: 18 });
  assert.deepEqual(scaleStatRange(600, 790, ['divide_by_one_hundred']), { min: 6, max: 7.9 });
  assert.deepEqual(scaleStatRange(600, 790, ['divide_by_one_hundred_2dp']), { min: 6, max: 7.9 });
  assert.deepEqual(scaleStatRange(100, 250, ['divide_by_one_hundred_and_negate']), { min: -2.5, max: -1 });
  assert.deepEqual(scaleStatRange(15, 30, ['divide_by_ten_1dp']), { min: 1.5, max: 3 });
  assert.deepEqual(scaleStatRange(25, 50, ['deciseconds_to_seconds']), { min: 2.5, max: 5 });
  assert.deepEqual(scaleStatRange(500, 1250, ['milliseconds_to_seconds']), { min: 0.5, max: 1.25 });
  assert.deepEqual(scaleStatRange(500, 1500, ['divide_by_thousand']), { min: 0.5, max: 1.5 });
  assert.deepEqual(scaleStatRange(10, 25, ['divide_by_two_0dp']), { min: 5, max: 12.5 });
  assert.deepEqual(scaleStatRange(8, 20, ['divide_by_four']), { min: 2, max: 5 });
  assert.deepEqual(scaleStatRange(10, 25, ['divide_by_five']), { min: 2, max: 5 });
  assert.deepEqual(scaleStatRange(12, 30, ['divide_by_six']), { min: 2, max: 5 });
  assert.deepEqual(scaleStatRange(12, 36, ['divide_by_twelve']), { min: 1, max: 3 });
  assert.deepEqual(scaleStatRange(15, 45, ['divide_by_fifteen_0dp']), { min: 1, max: 3 });
  assert.deepEqual(scaleStatRange(10, 35, ['divide_by_twenty_then_double_0dp']), { min: 1, max: 3.5 });
  assert.deepEqual(scaleStatRange(5, 12, ['negate']), { min: -12, max: -5 });
  assert.equal(applyIndexHandler(2, 'times_twenty'), 40);
  assert.equal(applyIndexHandler(10, 'times_one_point_five'), 15);
  assert.equal(applyIndexHandler(100, '30%_of_value'), 30);
  assert.equal(applyIndexHandler(100, '60%_of_value'), 60);
});

test('RePoE Ring parser cleans markup, scales index_handlers, merges Essence tiers, indexes Vaal Implicits, and maps pool-specific Trade stat IDs', async () => {
  assert.equal(resolveCategoryFromEssenceClass('Ring'), 'accessory.ring');
  assert.equal(resolveCategoryFromEssenceClass('Body Armour'), 'armour.chest');
  assert.equal(resolveCategoryFromEssenceClass('one_hand_mace'), 'weapon.onemace');

  const mockEssenceFetch = (async (input: RequestInfo | URL) => {
    if (String(input).endsWith('/essences.min.json')) {
      return new Response(
        JSON.stringify({
          EssenceCold1: { name: 'Lesser Essence of Ice', mods: { Ring: 'EssenceRingCold1' } },
          EssenceCold2: { name: 'Greater Essence of Ice', mods: { Ring: 'EssenceRingCold2' } },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('Not Found', { status: 404 });
  }) as typeof fetch;

  const essencesResult = await fetchRepoeEssences('https://repoe-fork.github.io/poe2/', mockEssenceFetch);
  assert.equal(essencesResult.warning, null);
  assert.ok(essencesResult.essences);

  const db = parseRepoeToDatabase({
    baseItems: {
      IronRing: { item_class: 'Rings', tags: ['ring', 'default'] },
    },
    mods: {
      LifeRegen1: {
        name: 'of the Troll',
        domain: 'item',
        generation_type: 'suffix',
        groups: ['LifeRegeneration'],
        required_level: 75,
        stats: [{ id: 'base_life_regeneration_rate_per_minute', min: 60, max: 1080 }],
        spawn_weights: [{ tag: 'ring', weight: 1000 }, { tag: 'default', weight: 0 }],
      },
      LifeLeech1: {
        name: 'of the Remora',
        domain: 'item',
        generation_type: 'suffix',
        groups: ['LifeLeech'],
        required_level: 72,
        stats: [{ id: 'life_leech_from_physical_attack_damage_permyriad', min: 600, max: 790 }],
        spawn_weights: [{ tag: 'ring', weight: 1000 }, { tag: 'default', weight: 0 }],
      },
      DesecratedChaosDmg: {
        name: 'Abyssal',
        domain: 'desecrated',
        generation_type: 'prefix',
        groups: ['ChaosDamage'],
        required_level: 78,
        stats: [{ id: 'chaos_damage_+%', min: 18, max: 30 }],
        spawn_weights: [{ tag: 'ring', weight: 1000 }, { tag: 'default', weight: 0 }],
      },
      EssenceRingCold1: {
        name: 'of the Yeti',
        domain: 'item',
        generation_type: 'suffix',
        groups: ['ColdResistance'],
        required_level: 30,
        stats: [{ id: 'base_cold_damage_resistance_%', min: 20, max: 25 }],
        spawn_weights: [{ tag: 'default', weight: 0 }], // Natural spawn weight is 0!
      },
      EssenceRingCold2: {
        name: 'of the Ice',
        domain: 'item',
        generation_type: 'suffix',
        groups: ['EssenceColdResGroup'], // Different group name to verify cross-tier merge!
        required_level: 70,
        stats: [{ id: 'base_cold_damage_resistance_%', min: 36, max: 45 }],
        spawn_weights: [{ tag: 'default', weight: 0 }],
      },
      VaalRingColdImplicit: {
        name: 'Vaal Cold',
        domain: 'item',
        generation_type: 'corrupted',
        groups: ['VaalImplicitCold'],
        required_level: 1,
        stats: [{ id: 'base_cold_damage_resistance_%', min: 10, max: 15 }],
        spawn_weights: [{ tag: 'ring', weight: 1000 }, { tag: 'default', weight: 0 }],
      },
    },
    statTranslations: [
      {
        ids: ['base_life_regeneration_rate_per_minute'],
        English: [
          {
            string: 'Regenerate {0} Life per second',
            format: ['#'],
            index_handlers: [['per_minute_to_per_second']],
          },
        ],
      },
      {
        ids: ['life_leech_from_physical_attack_damage_permyriad'],
        English: [
          {
            string: '[LifeLeech|Leech] {0} of Physical Attack Damage as Life',
            format: ['#%'],
            index_handlers: [['divide_by_one_hundred']],
          },
        ],
      },
      {
        ids: ['base_cold_damage_resistance_%'],
        English: [{ string: '{0} to [Resistances|Cold Resistance]', format: ['+#%'] }],
      },
      {
        ids: ['chaos_damage_+%'],
        English: [{ string: '{0}% increased [Chaos] Damage', format: ['#'] }],
      },
    ],
    essences: essencesResult.essences,
    tradeStats: [],
    manualMappings: {},
    repoeBaseUrl: 'https://repoe-fork.github.io/poe2/',
    tradeStatsSource: 'None',
  });

  const ringMods = db.modsByCategory['accessory.ring'];
  assert.equal(ringMods.length, 5);

  const regen = ringMods.find((m) => m.text === 'Regenerate # Life per second')!;
  assert.ok(regen);
  const regenSummary = computeModRollSummary(regen, 82);
  assert.equal(regenSummary.rangeDisplay, '1 – 18');
  assert.equal(regenSummary.vMax, 18);
  assert.equal(calculateFinalWeight(regenSummary.vMax, 1.0), 5.556);

  const leech = ringMods.find((m) => m.text === 'Leech #% of Physical Attack Damage as Life')!;
  assert.ok(leech);
  const leechSummary = computeModRollSummary(leech, 82);
  assert.equal(leechSummary.rangeDisplay, '6 – 7.9');
  assert.equal(leechSummary.vMax, 7.9);
  assert.equal(calculateFinalWeight(leechSummary.vMax, 1.0), 12.658);

  const essenceCold = ringMods.find((m) => m.pool === 'essence')!;
  assert.ok(essenceCold);
  assert.equal(essenceCold.text, '+#% to Cold Resistance');
  assert.equal(essenceCold.affixType, 'suffix');
  assert.equal(essenceCold.tiers.length, 2); // Merged across both Essence tiers!
  assert.equal(essenceCold.tiers[0].values[0].max, 45);
  assert.equal(essenceCold.tiers[1].values[0].min, 20);

  const vaalCold = ringMods.find((m) => m.pool === 'corrupted')!;
  assert.ok(vaalCold);
  assert.equal(vaalCold.affixType, 'implicit');
  assert.equal(vaalCold.text, '+#% to Cold Resistance');

  const desecratedChaos = ringMods.find((m) => m.pool === 'desecrated')!;
  assert.ok(desecratedChaos);
  assert.equal(desecratedChaos.text, '#% increased Chaos Damage');

  // Now run Plan B Trade Stats re-mapping across all 4 pools (Base, Desecrated, Essence, Vaal Implicits)
  const officialTradeStats = parseTradeStatsJson(
    JSON.stringify({
      result: [
        {
          id: 'explicit',
          entries: [
            { id: 'explicit.stat_regen', text: 'Regenerate # Life per second', type: 'explicit' },
            { id: 'explicit.stat_leech', text: 'Leech #% of Physical Attack Damage as Life', type: 'explicit' },
            { id: 'explicit.stat_cold', text: '#% to Cold Resistance', type: 'explicit' },
            { id: 'explicit.stat_chaos', text: '#% increased Chaos Damage', type: 'explicit' },
          ],
        },
        {
          id: 'desecrated',
          entries: [
            { id: 'desecrated.stat_chaos', text: '#% increased Chaos Damage', type: 'desecrated' },
          ],
        },
        {
          id: 'implicit',
          entries: [
            { id: 'implicit.stat_cold', text: '+#% to Cold Resistance', type: 'implicit' },
          ],
        },
      ],
    })
  );

  const remapped = remapAllCategoryMods(db.modsByCategory, officialTradeStats.entries, {});
  assert.equal(remapped.matchedCount, 5);
  const remappedRing = remapped.modsByCategory['accessory.ring'];
  assert.equal(remappedRing.find((m) => m.pool === 'corrupted')?.tradeStatId, 'implicit.stat_cold');
  assert.equal(remappedRing.find((m) => m.pool === 'desecrated')?.tradeStatId, 'desecrated.stat_chaos');
  assert.equal(remappedRing.find((m) => m.pool === 'essence')?.tradeStatId, 'explicit.stat_cold');
  assert.equal(remappedRing.find((m) => m.text.includes('Regenerate'))?.tradeStatId, 'explicit.stat_regen');
  assert.equal(remappedRing.find((m) => m.text.includes('Leech'))?.tradeStatId, 'explicit.stat_leech');
});

test('fetchTradeStatsMirror auto-discovers Exiled Exchange 2 stats.ndjson via GitHub Trees API and preserves Local + aliases', async () => {
  const requested: string[] = [];
  const mockFetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    requested.push(url);
    if (url === 'https://api.github.com/repos/Kvan7/Exiled-Exchange-2/git/trees/master?recursive=1') {
      return new Response(
        JSON.stringify({
          tree: [
            { path: 'renderer/public/data/ru/stats.ndjson', type: 'blob' },
            { path: 'renderer/public/data/en/stats.ndjson', type: 'blob' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (
      url ===
        'https://raw.githubusercontent.com/Kvan7/Exiled-Exchange-2/master/renderer/public/data/en/stats.ndjson' &&
      requested.filter((u) => u === url).length > 1
    ) {
      const ndjson = [
        JSON.stringify({
          ref: '#% increased Physical Damage (Local)',
          matchers: [{ string: '#% increased Physical Damage' }],
          trade: { ids: { explicit: ['explicit.stat_1509134228'] } },
        }),
        JSON.stringify({
          ref: '#% increased Physical Damage',
          matchers: [{ string: '#% increased Physical Damage' }],
          trade: { ids: { explicit: ['explicit.stat_global_phys'] } },
        }),
        JSON.stringify({
          ref: '#% increased Spirit Reservation Efficiency of Skills',
          matchers: [{ string: '#% increased Spirit Reservation Efficiency' }],
          trade: {
            ids: {
              explicit: ['explicit.stat_spirit_eff'],
              desecrated: ['desecrated.stat_spirit_eff'],
            },
          },
        }),
        JSON.stringify({
          ref: '# Empty Prefix Modifiers',
          trade: { ids: { pseudo: ['pseudo.pseudo_number_of_empty_prefix_mods'] } },
        }),
      ].join('\n');
      return new Response(ndjson, { status: 200, headers: { 'Content-Type': 'text/plain' } });
    }
    return new Response('Not Found', { status: 404 });
  }) as typeof fetch;

  // Passing a legacy broken directory URL should skip it and still discover stats.ndjson via Trees API
  const res = await fetchTradeStatsMirror(
    'https://raw.githubusercontent.com/Kvan7/Exiled-Exchange-2/main/renderer/public/data/',
    mockFetch
  );
  assert.equal(res.warning, null);
  assert.ok(res.parsed);
  assert.equal(res.parsed!.entries.length, 5);
  assert.equal(res.parsed!.emptyPrefixStatId, 'pseudo.pseudo_number_of_empty_prefix_mods');

  const localEntry = res.parsed!.entries.find((e) => e.id === 'explicit.stat_1509134228')!;
  assert.equal(localEntry.text, '#% increased Physical Damage (Local)');
  const spiritEntry = res.parsed!.entries.find((e) => e.id === 'explicit.stat_spirit_eff')!;
  assert.equal(spiritEntry.text, '#% increased Spirit Reservation Efficiency of Skills');
  assert.ok(spiritEntry.aliases?.includes('#% increased Spirit Reservation Efficiency'));
});

test('Two-Hand Axe parser handles negative negate conditions, Hybrid multi-stat mods, no-guess Essences, and strict Local + plural matching', () => {
  assert.equal(
    normalizeStemTemplate('Attacks with this Weapon Penetrate #% Fire Resistance'),
    normalizeStemTemplate('Attacks with this Weapon Penetrates #% Fire Resistance')
  );

  const db = parseRepoeToDatabase({
    baseItems: {
      SunderingAxe: {
        item_class: 'Two Hand Axes',
        tags: ['two_hand_weapon', 'twohand', 'weapon', 'axe', 'default'],
      },
    },
    mods: {
      LocalPhysPure1: {
        name: 'Merciless',
        domain: 'item',
        generation_type: 'prefix',
        groups: ['LocalPhysicalDamagePercent'],
        required_level: 82,
        stats: [{ id: 'local_physical_damage_+%', min: 15, max: 179 }],
        spawn_weights: [{ tag: 'two_hand_weapon', weight: 1000 }, { tag: 'default', weight: 0 }],
      },
      LocalPhysHybrid1: {
        name: 'Dictator',
        domain: 'item',
        generation_type: 'prefix',
        groups: ['LocalIncreasedPhysicalDamagePercentAndAccuracyRating'],
        required_level: 82,
        stats: [
          { id: 'local_physical_damage_+%', min: 15, max: 79 },
          { id: 'local_accuracy_rating', min: 13, max: 205 },
        ],
        spawn_weights: [{ tag: 'two_hand_weapon', weight: 1000 }, { tag: 'default', weight: 0 }],
      },
      ReducedAttrReq1: {
        name: 'of the Worthy',
        domain: 'item',
        generation_type: 'suffix',
        groups: ['LocalAttributeRequirements'],
        required_level: 60,
        stats: [{ id: 'local_attribute_requirements_+%', min: -32, max: -18 }],
        spawn_weights: [{ tag: 'two_hand_weapon', weight: 1000 }, { tag: 'default', weight: 0 }],
      },
      WeaponFirePen1: {
        name: 'of Penetration',
        domain: 'item',
        generation_type: 'suffix',
        groups: ['WeaponFirePenetration'],
        required_level: 70,
        stats: [{ id: 'local_fire_penetration_%', min: 10, max: 18 }],
        spawn_weights: [{ tag: 'two_hand_weapon', weight: 1000 }, { tag: 'default', weight: 0 }],
      },
      DesecratedSpiritEff: {
        name: 'of Efficiency',
        domain: 'desecrated',
        generation_type: 'suffix',
        groups: ['SpiritReservationEfficiency'],
        required_level: 75,
        stats: [{ id: 'spirit_reservation_efficiency_+%', min: 12, max: 20 }],
        spawn_weights: [{ tag: 'two_hand_weapon', weight: 1000 }, { tag: 'default', weight: 0 }],
      },
      EssenceTwoHandWeaponAttackSpeed: {
        name: 'of the Essence',
        domain: 'item',
        generation_type: 'suffix',
        groups: ['EssenceWeaponAttackSpeed'],
        type: 'EssenceWeaponSpeed',
        is_essence_only: true,
        required_level: 70,
        stats: [{ id: 'attack_speed_+%', min: 20, max: 25 }],
        spawn_weights: [{ tag: 'two_hand_weapon', weight: 0 }, { tag: 'default', weight: 0 }],
      },
    },
    statTranslations: [
      {
        ids: ['local_physical_damage_+%'],
        English: [{ string: '{0}% increased Physical Damage', format: ['#'] }],
      },
      {
        ids: ['local_accuracy_rating'],
        English: [{ string: '{0} to Accuracy Rating', format: ['+#'] }],
      },
      {
        ids: ['local_attribute_requirements_+%'],
        English: [
          {
            string: '{0}% increased Attribute Requirements',
            condition: [{ min: 1 }],
            format: ['#'],
          },
          {
            string: '{0}% reduced Attribute Requirements',
            condition: [{ max: -1 }],
            format: ['#'],
            index_handlers: [['negate']],
          },
        ],
      },
      {
        ids: ['local_fire_penetration_%'],
        English: [{ string: 'Attacks with this Weapon Penetrate {0}% Fire Resistance', format: ['#'] }],
      },
      {
        ids: ['spirit_reservation_efficiency_+%'],
        English: [{ string: '{0}% increased Spirit Reservation Efficiency', format: ['#'] }],
      },
      {
        ids: ['attack_speed_+%'],
        English: [{ string: '{0}% increased Attack Speed', format: ['#'] }],
      },
    ],
    essences: null, // No separate essences.min.json — Pass 3 scans mods.min.json directly!
    tradeStats: [
      { id: 'explicit.stat_phys_global', text: '#% increased Physical Damage', type: 'explicit' },
      { id: 'explicit.stat_phys_local', text: '#% increased Physical Damage (Local)', type: 'explicit' },
      { id: 'explicit.stat_acc_local', text: '+# to Accuracy Rating (Local)', type: 'explicit' },
      { id: 'explicit.stat_reduced_attr_req', text: '#% reduced Attribute Requirements', type: 'explicit' },
      { id: 'explicit.stat_fire_pen', text: 'Attacks with this Weapon Penetrates #% Fire Resistance', type: 'explicit' },
      { id: 'explicit.stat_spirit_eff', text: '#% increased Spirit Reservation Efficiency of Skills', type: 'explicit' },
      { id: 'explicit.stat_as_global', text: '#% increased Attack Speed', type: 'explicit' },
      { id: 'explicit.stat_as_local', text: '#% increased Attack Speed (Local)', type: 'explicit' },
    ],
    manualMappings: {},
    repoeBaseUrl: 'https://repoe-fork.github.io/poe2/',
    tradeStatsSource: 'Test Mirror',
  });

  const axeMods = db.modsByCategory['weapon.twoaxe'];
  assert.ok(axeMods);

  // 1. Pure % Phys strictly picks (Local)
  const purePhys = axeMods.find((m) => m.group === 'LocalPhysicalDamagePercent')!;
  assert.equal(purePhys.text, '#% increased Physical Damage');
  assert.equal(purePhys.isLocal, true);
  assert.equal(purePhys.tradeStatId, 'explicit.stat_phys_local');
  assert.equal(purePhys.tradeStatText, '#% increased Physical Damage (Local)');

  // 2. Hybrid % Phys + Accuracy shows BOTH lines & ranges and is marked isHybrid
  const hybridPhys = axeMods.find((m) => m.group === 'LocalIncreasedPhysicalDamagePercentAndAccuracyRating')!;
  assert.equal(hybridPhys.isHybrid, true);
  assert.equal(hybridPhys.text, '#% increased Physical Damage / +# to Accuracy Rating');
  assert.deepEqual(hybridPhys.statTexts, ['#% increased Physical Damage', '+# to Accuracy Rating']);
  assert.equal(hybridPhys.tradeStatId, 'explicit.stat_phys_local');
  const hybridSummary = computeModRollSummary(hybridPhys, 82);
  assert.equal(hybridSummary.rangeDisplay, '15–79 / 13–205');
  assert.equal(hybridSummary.vMax, 79);

  // 3. Negative condition + negate produces "#% reduced Attribute Requirements" with positive range 18 – 32
  const reducedReq = axeMods.find((m) => m.group === 'LocalAttributeRequirements')!;
  assert.equal(reducedReq.text, '#% reduced Attribute Requirements');
  assert.equal(reducedReq.tradeStatId, 'explicit.stat_reduced_attr_req');
  const reqSummary = computeModRollSummary(reducedReq, 82);
  assert.equal(reqSummary.rangeDisplay, '18 – 32');
  assert.equal(reqSummary.vMax, 32);

  // 4. Pluralization & phrasing edge cases match cleanly (Penetrate <-> Penetrates, Spirit Reservation Efficiency <-> of Skills)
  const firePen = axeMods.find((m) => m.group === 'WeaponFirePenetration')!;
  assert.equal(firePen.tradeStatId, 'explicit.stat_fire_pen');
  const spiritEff = axeMods.find((m) => m.group === 'SpiritReservationEfficiency')!;
  assert.equal(spiritEff.tradeStatId, 'explicit.stat_spirit_eff');

  // 5. Without an official RePoE essence table, parser does NOT guess Essence mods from mods.min.json
  assert.equal(db.essenceSource, 'custom');
  assert.equal(axeMods.filter((m) => m.pool === 'essence').length, 0);

  // 6. buildTradePayload deduplicates duplicate stat_id filters cleanly
  const axeCat = db.categories.find((c) => c.id === 'weapon.twoaxe')!;
  const payload = buildTradePayload({
    category: axeCat,
    weightedFilters: [
      { statId: 'explicit.stat_phys_local', weight: 0.559 },
      { statId: 'explicit.stat_phys_local', weight: 1.266 },
      { statId: 'explicit.stat_reduced_attr_req', weight: 3.125 },
    ],
    minWeightSum: 150,
    filters: DEFAULT_QUICK_FILTERS,
  });
  assert.equal(payload.query.stats[0].filters.length, 2);
  assert.equal(payload.query.stats[0].filters[0].id, 'explicit.stat_phys_local');
  assert.equal(payload.query.stats[0].filters[0].value?.weight, 1.825);
});

test('fetchRepoeEssences inspects RePoE root files for essence/crafting files and reports accurate diagnostics', async () => {
  const mockFetchNoEssence = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === 'https://api.github.com/repos/repoe-fork/poe2/contents/data') {
      return new Response(
        JSON.stringify([
          { name: 'base_items.min.json', path: 'data/base_items.min.json', type: 'file', download_url: 'https://raw.example/base_items.min.json' },
          { name: 'mods.min.json', path: 'data/mods.min.json', type: 'file', download_url: 'https://raw.example/mods.min.json' },
          { name: 'crafting_bench_options.min.json', path: 'data/crafting_bench_options.min.json', type: 'file', download_url: 'https://raw.example/crafting_bench_options.min.json' },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url === 'https://raw.example/crafting_bench_options.min.json') {
      // Not an essence item_class -> mod_id map
      return new Response(JSON.stringify([{ bench_tier: 1, cost: {} }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response('Not Found', { status: 404 });
  }) as typeof fetch;

  const noEssence = await fetchRepoeEssences('https://repoe-fork.github.io/poe2/', mockFetchNoEssence);
  assert.equal(noEssence.essences, null);
  assert.equal(noEssence.diagnostics.rootFilesChecked, true);
  assert.equal(noEssence.diagnostics.totalRootFiles, 3);
  assert.deepEqual(noEssence.diagnostics.matchedEssenceOrCraftingFiles, ['crafting_bench_options.min.json']);
  assert.equal(noEssence.diagnostics.essenceMappingFileUsed, null);

  // Now simulate RePoE exporting a real essences_poe2.min.json file discovered via Contents API
  const mockFetchWithEssence = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === 'https://api.github.com/repos/repoe-fork/poe2/contents/data') {
      return new Response(
        JSON.stringify([
          { name: 'essences_poe2.min.json', path: 'data/essences_poe2.min.json', type: 'file', download_url: 'https://raw.example/essences_poe2.min.json' },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url === 'https://raw.example/essences_poe2.min.json') {
      return new Response(
        JSON.stringify({
          EssenceOfFlames: {
            name: 'Greater Essence of Flames',
            mods: { Spear: 'EssenceExtraFire1H', 'Two Hand Axes': 'EssenceExtraFire2H' },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('Not Found', { status: 404 });
  }) as typeof fetch;

  const withEssence = await fetchRepoeEssences('https://repoe-fork.github.io/poe2/', mockFetchWithEssence);
  assert.ok(withEssence.essences);
  assert.equal(withEssence.diagnostics.essenceMappingFileUsed, 'essences_poe2.min.json');
  assert.deepEqual(withEssence.diagnostics.matchedEssenceOrCraftingFiles, ['essences_poe2.min.json']);
});

test('RePoE parser never guesses Essence mods when essences table is absent, while exact essences table still populates cleanly', () => {
  const baseItems = {
    HuntingSpear: {
      item_class: 'Spears',
      tags: ['spear', 'one_hand_weapon', 'weapon', 'attack_weapon', 'default'],
    },
    SunderingAxe: {
      item_class: 'Two Hand Axes',
      tags: ['axe', 'two_hand_weapon', 'weapon', 'attack_weapon', 'default'],
    },
  };
  const mods = {
    EssenceExtraFire1H: {
      name: 'of Flames',
      domain: 'item',
      generation_type: 'prefix',
      groups: ['EssenceGainExtraFire'],
      is_essence_only: true,
      required_level: 65,
      stats: [{ id: 'gain_extra_fire_damage_%', min: 15, max: 20 }],
      spawn_weights: [{ tag: 'one_hand_weapon', weight: 0 }, { tag: 'default', weight: 0 }],
    },
    EssenceExtraFire2H: {
      name: 'of Flames',
      domain: 'item',
      generation_type: 'prefix',
      groups: ['EssenceGainExtraFire'],
      is_essence_only: true,
      required_level: 65,
      stats: [{ id: 'gain_extra_fire_damage_%', min: 20, max: 30 }],
      spawn_weights: [{ tag: 'two_hand_weapon', weight: 0 }, { tag: 'default', weight: 0 }],
    },
  };
  const statTranslations = [
    {
      ids: ['gain_extra_fire_damage_%'],
      English: [{ string: 'Gain {0}% of Damage as Extra Fire Damage', format: ['#'] }],
    },
  ];
  const tradeStats = [
    { id: 'explicit.stat_extra_fire', text: 'Gain #% of Damage as Extra Fire Damage', type: 'explicit' as const },
  ];

  // Without official essences mapping -> 0 guessed Essence mods, essenceSource = 'custom'
  const dbNoEssence = parseRepoeToDatabase({
    baseItems,
    mods,
    statTranslations,
    essences: null,
    tradeStats,
    manualMappings: {},
    repoeBaseUrl: 'https://repoe-fork.github.io/poe2/',
    tradeStatsSource: 'Test Mirror',
  });
  assert.equal(dbNoEssence.essenceSource, 'custom');
  assert.equal(dbNoEssence.modsByCategory['weapon.spear'].filter((m) => m.pool === 'essence').length, 0);
  assert.equal(dbNoEssence.modsByCategory['weapon.twoaxe'].filter((m) => m.pool === 'essence').length, 0);

  // With official essences mapping -> exact 1H vs 2H separation, essenceSource = 'exact'
  const dbExact = parseRepoeToDatabase({
    baseItems,
    mods,
    statTranslations,
    essences: {
      EssenceFlames: {
        name: 'Greater Essence of Flames',
        mods: { Spear: 'EssenceExtraFire1H', 'Two Hand Axes': 'EssenceExtraFire2H' },
      },
    },
    tradeStats,
    manualMappings: {},
    repoeBaseUrl: 'https://repoe-fork.github.io/poe2/',
    tradeStatsSource: 'Test Mirror',
  });
  assert.equal(dbExact.essenceSource, 'exact');
  const spearEss = dbExact.modsByCategory['weapon.spear'].find((m) => m.pool === 'essence')!;
  const axeEss = dbExact.modsByCategory['weapon.twoaxe'].find((m) => m.pool === 'essence')!;
  assert.equal(computeModRollSummary(spearEss, 82).vMax, 20);
  assert.equal(computeModRollSummary(axeEss, 82).vMax, 30);
});

test('customModToModDefinition, inline Vmax override, and Backup v2 round-trip preserve exact weights and user customizations', () => {
  const customSingle: CustomEssenceMod = {
    id: 'custom-extra-fire-spear',
    categoryId: 'weapon.spear',
    affixType: 'prefix',
    tradeStatId: 'explicit.stat_extra_fire',
    tradeStatText: 'Gain #% of Damage as Extra Fire Damage',
    isRangeMod: false,
    maxRoll: 20,
    label: 'Perfect Essence',
    createdAt: '2026-12-04T00:00:00.000Z',
  };
  const customRange: CustomEssenceMod = {
    id: 'custom-flat-fire-spear',
    categoryId: 'weapon.spear',
    affixType: 'prefix',
    tradeStatId: 'explicit.stat_flat_fire',
    tradeStatText: 'Adds # to # Fire Damage to Attacks',
    isRangeMod: true,
    maxRoll: 39,
    rangeMin: 29,
    rangeMax: 49,
    createdAt: '2026-12-04T00:00:00.000Z',
  };

  const singleDef = customModToModDefinition(customSingle);
  assert.equal(singleDef.isCustom, true);
  assert.equal(singleDef.pool, 'essence');
  assert.equal(singleDef.poolLabel, 'Perfect Essence');
  const singleSummary = computeModRollSummary(singleDef, 82);
  assert.equal(singleSummary.vMax, 20);
  assert.equal(calculateFinalWeight(singleSummary.vMax, 1.0), 5);

  const rangeDef = customModToModDefinition(customRange);
  const rangeSummary = computeModRollSummary(rangeDef, 82);
  assert.equal(rangeSummary.vMax, 39);
  assert.equal(rangeSummary.rangeDisplay, '29 to 49 · avg 39');
  assert.equal(calculateFinalWeight(rangeSummary.vMax, 1.0), 2.564);

  // Inline Vmax override replaces vMax while preserving baseVMax, and resets cleanly when undefined
  const overridden = computeModRollSummary(singleDef, 82, 25);
  assert.equal(overridden.vMax, 25);
  assert.equal(overridden.baseVMax, 20);
  assert.equal(overridden.isVMaxOverridden, true);
  assert.equal(calculateFinalWeight(overridden.vMax, 1.0), 4);

  const reverted = computeModRollSummary(singleDef, 82, undefined);
  assert.equal(reverted.vMax, 20);
  assert.equal(reverted.isVMaxOverridden, false);

  // Backup v2 exports & re-imports customMods + vmaxOverrides
  const backup = createBackupPayload([], [], {}, [customSingle, customRange], {
    'custom-extra-fire-spear': 25,
  });
  assert.ok(backup.schemaVersion >= 2);
  const parsed = parseBackupJson(JSON.stringify(backup));
  assert.equal(parsed.customMods?.length, 2);
  assert.equal(parsed.customMods?.[0].tradeStatId, 'explicit.stat_extra_fire');
  assert.equal(parsed.vmaxOverrides?.['custom-extra-fire-spear'], 25);

  // Backward-compatible v1 backup without customMods/vmaxOverrides still parses cleanly
  const v1 = parseBackupJson(
    JSON.stringify({ schemaVersion: 1, exportedAt: '2026-01-01', folders: [], presets: [], manualMappings: {} })
  );
  assert.deepEqual(v1.customMods, []);
  assert.deepEqual(v1.vmaxOverrides, {});
});

test('Strict Rule A/B/C evaluates ordered spawn_weights per released base item: fixes Wands and INT Gloves without Focus/Attack leakage', () => {
  assert.equal(detectExactDefenseSubtypeFromTags(['int_armour', 'gloves', 'armour']), 'int');
  assert.equal(detectExactDefenseSubtypeFromTags(['str_int_armour', 'gloves', 'armour']), 'str_int');
  assert.equal(detectExactDefenseSubtypeFromTags(['int_armour', 'focus', 'armour']), null); // Focus never enters INT Armour!

  // Ordered spawn_weights check: first matching tag with weight 0 blocks later positive weight
  const wandTags = new Set(['wand', 'one_hand_weapon', 'weapon', 'no_attack_mods', 'default']);
  assert.equal(
    canModSpawnOnBaseItem(
      [
        { tag: 'no_attack_mods', weight: 0 },
        { tag: 'one_hand_weapon', weight: 1000 },
        { tag: 'default', weight: 0 },
      ],
      wandTags
    ),
    false
  );

  const db = parseRepoeToDatabase({
    baseItems: {
      VolatileWand: {
        item_class: 'Wand',
        domain: 'item',
        release_state: 'released',
        tags: ['wand', 'fire_wand', 'one_hand_weapon', 'weapon', 'no_attack_mods', 'default'],
      },
      SiphoningWand: {
        item_class: 'Wand',
        domain: 'item',
        release_state: 'released',
        tags: ['wand', 'cold_wand', 'one_hand_weapon', 'weapon', 'no_attack_mods', 'default'],
      },
      UnreleasedAttackWand: {
        item_class: 'Wand',
        domain: 'item',
        release_state: 'unique_only',
        tags: ['wand', 'one_hand_weapon', 'weapon', 'default'], // Lacks no_attack_mods, but unique_only must be ignored!
      },
      IntGlovesBase: {
        item_class: 'Gloves',
        domain: 'item',
        release_state: 'released',
        tags: ['int_armour', 'gloves', 'armour', 'default'],
      },
      StrIntGlovesBase: {
        item_class: 'Gloves',
        domain: 'item',
        release_state: 'released',
        tags: ['str_int_armour', 'gloves', 'armour', 'default'],
      },
      CrystalFocusBase: {
        item_class: 'Foci',
        domain: 'item',
        release_state: 'released',
        tags: ['focus', 'int_armour', 'armour', 'default'],
      },
    },
    mods: {
      // Attack mod blocked by no_attack_mods before one_hand_weapon
      WeaponAttackSpeed: {
        name: 'of Celebration',
        domain: 'item',
        generation_type: 'suffix',
        groups: ['IncreasedAttackSpeed'],
        required_level: 70,
        stats: [{ id: 'local_attack_speed_+%', min: 15, max: 25 }],
        spawn_weights: [
          { tag: 'no_attack_mods', weight: 0 },
          { tag: 'one_hand_weapon', weight: 1000 },
          { tag: 'default', weight: 0 },
        ],
      },
      // Fire Spell mod allowed on fire_wand, zero-weighted on cold_wand (Rule C union MUST keep it!)
      WandFireSpellDmg: {
        name: 'Incinerating',
        domain: 'item',
        generation_type: 'prefix',
        groups: ['FireDamagePercent'],
        required_level: 75,
        stats: [{ id: 'fire_damage_+%', min: 60, max: 89 }],
        spawn_weights: [
          { tag: 'cold_wand', weight: 0 },
          { tag: 'fire_wand', weight: 1000 },
          { tag: 'wand', weight: 0 },
          { tag: 'default', weight: 0 },
        ],
      },
      // Cold Spell mod allowed on cold_wand, zero-weighted on fire_wand (Rule C union MUST keep it!)
      WandColdSpellDmg: {
        name: 'Glaciated',
        domain: 'item',
        generation_type: 'prefix',
        groups: ['ColdDamagePercent'],
        required_level: 75,
        stats: [{ id: 'cold_damage_+%', min: 60, max: 89 }],
        spawn_weights: [
          { tag: 'fire_wand', weight: 0 },
          { tag: 'cold_wand', weight: 1000 },
          { tag: 'wand', weight: 0 },
          { tag: 'default', weight: 0 },
        ],
      },
      // Focus-only Spell Damage mod (MUST appear on Focus, MUST NOT appear on INT Gloves!)
      FocusSpellDmg: {
        name: 'Runic',
        domain: 'item',
        generation_type: 'prefix',
        groups: ['SpellDamage'],
        required_level: 78,
        stats: [{ id: 'spell_damage_+%', min: 65, max: 79 }],
        spawn_weights: [
          { tag: 'focus', weight: 1000 },
          { tag: 'default', weight: 0 },
        ],
      },
      // Focus-only Cast Speed Desecrated mod (MUST NOT appear on INT Gloves)
      FocusDesecratedCastSpeed: {
        name: 'of Casting',
        domain: 'desecrated',
        generation_type: 'suffix',
        groups: ['CastSpeed'],
        required_level: 78,
        stats: [{ id: 'base_cast_speed_+%', min: 18, max: 25 }],
        spawn_weights: [
          { tag: 'focus', weight: 1000 },
          { tag: 'default', weight: 0 },
        ],
      },
      // Pure INT Armour ES mod (rolls on INT Gloves only, not STR/INT Gloves)
      IntGlovesPureEs: {
        name: 'Unfaltering',
        domain: 'item',
        generation_type: 'prefix',
        groups: ['LocalIncreasedEnergyShieldPercent'],
        required_level: 72,
        stats: [{ id: 'local_energy_shield_+%', min: 80, max: 100 }],
        spawn_weights: [
          { tag: 'int_armour', weight: 1000 },
          { tag: 'default', weight: 0 },
        ],
      },
      // Vaal implicit for Focus only (MUST NOT leak onto INT Gloves)
      FocusVaalSpellLevels: {
        name: 'Vaal Spell',
        domain: 'item',
        generation_type: 'corrupted',
        groups: ['VaalFocusSpell'],
        required_level: 1,
        stats: [{ id: 'all_spell_skill_gem_level_+', min: 1, max: 1 }],
        spawn_weights: [
          { tag: 'focus', weight: 1000 },
          { tag: 'default', weight: 0 },
        ],
      },
      // Vaal implicit for Gloves (MUST appear on INT Gloves)
      GlovesVaalLife: {
        name: 'Vaal Gloves',
        domain: 'item',
        generation_type: 'corrupted',
        groups: ['VaalGlovesLife'],
        required_level: 1,
        stats: [{ id: 'base_maximum_life', min: 20, max: 30 }],
        spawn_weights: [
          { tag: 'gloves', weight: 1000 },
          { tag: 'default', weight: 0 },
        ],
      },
    },
    statTranslations: [
      { ids: ['local_attack_speed_+%'], English: [{ string: '{0}% increased Attack Speed', format: ['#'] }] },
      { ids: ['fire_damage_+%'], English: [{ string: '{0}% increased Fire Damage', format: ['#'] }] },
      { ids: ['cold_damage_+%'], English: [{ string: '{0}% increased Cold Damage', format: ['#'] }] },
      { ids: ['spell_damage_+%'], English: [{ string: '{0}% increased Spell Damage', format: ['#'] }] },
      { ids: ['base_cast_speed_+%'], English: [{ string: '{0}% increased Cast Speed', format: ['#'] }] },
      { ids: ['local_energy_shield_+%'], English: [{ string: '{0}% increased Energy Shield', format: ['#'] }] },
      { ids: ['all_spell_skill_gem_level_+'], English: [{ string: '{0} to Level of all Spell Skills', format: ['+#'] }] },
      { ids: ['base_maximum_life'], English: [{ string: '{0} to maximum Life', format: ['+#'] }] },
    ],
    tradeStats: [],
    manualMappings: {},
    repoeBaseUrl: 'https://repoe-fork.github.io/poe2/',
    tradeStatsSource: 'Test',
  });

  // Wands: BOTH Fire Spell & Cold Spell appear (Rule C union across bases), ZERO Attack Speed!
  const wandMods = db.modsByCategory['weapon.wand'];
  assert.ok(wandMods.some((m) => m.text === '#% increased Fire Damage'));
  assert.ok(wandMods.some((m) => m.text === '#% increased Cold Damage'));
  assert.equal(wandMods.some((m) => m.text.includes('Attack Speed')), false);

  // INT Gloves: Pure ES + Gloves Vaal Life appear; ZERO Focus Spell Damage, Cast Speed, or +Spell Skills!
  const gloveMods = db.modsByCategory['armour.gloves'];
  const intGloveMods = gloveMods.filter((m) => isModEligibleForDefense(m, 'int'));
  const strIntGloveMods = gloveMods.filter((m) => isModEligibleForDefense(m, 'str_int'));
  assert.ok(intGloveMods.some((m) => m.text === '#% increased Energy Shield'));
  assert.ok(intGloveMods.some((m) => m.pool === 'corrupted' && m.text === '+# to maximum Life'));
  assert.equal(intGloveMods.some((m) => m.text.includes('Spell Damage')), false);
  assert.equal(intGloveMods.some((m) => m.text.includes('Cast Speed')), false);
  assert.equal(intGloveMods.some((m) => m.text.includes('Spell Skills')), false);
  // Pure int_armour mod does NOT leak into str_int Gloves
  assert.equal(strIntGloveMods.some((m) => m.text === '#% increased Energy Shield'), false);

  // Focus: receives Focus Spell Damage, Focus Desecrated Cast Speed, and Focus Vaal Implicit!
  const focusMods = db.modsByCategory['armour.focus'];
  assert.ok(focusMods.some((m) => m.pool === 'base' && m.text === '#% increased Spell Damage'));
  assert.ok(focusMods.some((m) => m.pool === 'desecrated' && m.text === '#% increased Cast Speed'));
  assert.ok(focusMods.some((m) => m.pool === 'corrupted' && m.text === '+# to Level of all Spell Skills'));
});

test('Hybrid mod grouping keeps pure 1-stat and hybrid 2-stat mods separate even with shared groups or reversed stat order', () => {
  const db = parseRepoeToDatabase({
    baseItems: {
      SilkGloves: {
        item_class: 'Gloves',
        domain: 'item',
        release_state: 'released',
        tags: ['int_armour', 'gloves', 'armour', 'default'],
      },
    },
    mods: {
      PureEsT1: {
        name: 'Unfaltering',
        domain: 'item',
        generation_type: 'prefix',
        groups: ['EnergyShieldPercent'],
        required_level: 78,
        stats: [{ id: 'local_energy_shield_+%', min: 80, max: 100 }],
        spawn_weights: [{ tag: 'int_armour', weight: 1000 }, { tag: 'default', weight: 0 }],
      },
      HybridEsLifeT1: {
        name: 'Seraphim',
        domain: 'item',
        generation_type: 'prefix',
        groups: ['EnergyShieldPercent'], // Intentionally same group as PureEsT1!
        required_level: 78,
        stats: [
          { id: 'local_energy_shield_+%', min: 33, max: 42 },
          { id: 'base_maximum_life', min: 34, max: 38 },
        ],
        spawn_weights: [{ tag: 'int_armour', weight: 1000 }, { tag: 'default', weight: 0 }],
      },
      HybridEsLifeT2ReversedOrder: {
        name: 'Cherubim',
        domain: 'item',
        generation_type: 'prefix',
        groups: ['EnergyShieldPercentAndLife'],
        required_level: 50,
        // Stats listed in reverse order on T2 — must still group cleanly & align values!
        stats: [
          { id: 'base_maximum_life', min: 18, max: 24 },
          { id: 'local_energy_shield_+%', min: 15, max: 24 },
        ],
        spawn_weights: [{ tag: 'int_armour', weight: 1000 }, { tag: 'default', weight: 0 }],
      },
    },
    statTranslations: [
      { ids: ['local_energy_shield_+%'], English: [{ string: '{0}% increased Energy Shield', format: ['#'] }] },
      { ids: ['base_maximum_life'], English: [{ string: '{0} to maximum Life', format: ['+#'] }] },
    ],
    tradeStats: [
      { id: 'explicit.stat_es_local', text: '#% increased Energy Shield (Local)', type: 'explicit' },
      { id: 'explicit.stat_max_life', text: '+# to maximum Life', type: 'explicit' },
    ],
    manualMappings: {},
    repoeBaseUrl: 'https://repoe-fork.github.io/poe2/',
    tradeStatsSource: 'Test',
  });

  const mods = db.modsByCategory['armour.gloves'];
  assert.equal(mods.length, 2);

  const pureEs = mods.find((m) => !m.isHybrid)!;
  const hybridEsLife = mods.find((m) => m.isHybrid)!;
  assert.ok(pureEs);
  assert.ok(hybridEsLife);

  assert.equal(pureEs.text, '#% increased Energy Shield');
  assert.equal(computeModRollSummary(pureEs, 82).vMax, 100);

  assert.equal(hybridEsLife.text, '#% increased Energy Shield / +# to maximum Life');
  assert.equal(hybridEsLife.tiers.length, 2);
  assert.equal(hybridEsLife.tradeStatId, 'explicit.stat_es_local');
  const hybridSummary = computeModRollSummary(hybridEsLife, 82);
  assert.equal(hybridSummary.vMax, 42);
  assert.equal(hybridSummary.rangeDisplay, '15–42 / 18–38');

  // Plan B remap must preserve the hybrid's two-line text and never overwrite it with single-stat text
  const remapped = remapAllCategoryMods(db.modsByCategory, db.tradeStats, {});
  const remappedHybrid = remapped.modsByCategory['armour.gloves'].find((m) => m.isHybrid)!;
  assert.equal(remappedHybrid.text, '#% increased Energy Shield / +# to maximum Life');
});

test('parseBulkEssenceTable parses PoE2DB and Craft of Exile pasted Essence tables with accurate Vmax and Trade matching', () => {
  const spearCategory = POE2_CATEGORIES.find((c) => c.id === 'weapon.spear')!;

  // Unit test single-line roll extraction
  const rangeLine = extractRollAndTemplate('Adds (29-42) to (52-74) Physical Damage');
  assert.ok(rangeLine);
  assert.equal(rangeLine.isRangeMod, true);
  assert.equal(rangeLine.rangeMin, 42);
  assert.equal(rangeLine.rangeMax, 74);
  assert.equal(rangeLine.vMax, 58);
  assert.equal(rangeLine.templateText, 'Adds # to # Physical Damage');

  const fixedLine = extractRollAndTemplate('+2 to Level of all Attack Skills');
  assert.ok(fixedLine);
  assert.equal(fixedLine.isRangeMod, false);
  assert.equal(fixedLine.vMax, 2);
  assert.equal(fixedLine.templateText, '+# to Level of all Attack Skills');

  const pastedTable = [
    'Name\tStats\tiLvl\tWeight\tTags',
    'Prefix',
    'Lesser Essence of Flames\tGain (10-15)% of Damage as Extra Fire Damage\t1\t1000\tdamage elemental fire',
    'Greater Essence of Flames\tGain (15-20)% of Damage as Extra Fire Damage\t45\t1000\tdamage elemental fire',
    'Greater Essence of Abrasion\tAdds (29-42) to (52-74) Physical Damage\t65\t1000\tdamage physical attack',
    'Suffix',
    'Perfect Essence of Battle\t+2 to Level of all Attack Skills\t80\t1000\tgem attack',
    'Perfect Essence of Haste\tGain Onslaught on Kill\t80\t1000\tspeed',
    'Essence of the Socket\t10% increased Effect of Socketed Augment Items\t70\t500',
  ].join('\n');

  const tradeStats = [
    { id: 'explicit.stat_extra_fire', text: 'Gain #% of Damage as Extra Fire Damage', type: 'explicit' as const },
    { id: 'explicit.stat_flat_phys_local', text: 'Adds # to # Physical Damage (Local)', type: 'explicit' as const },
    { id: 'explicit.stat_flat_phys_global', text: 'Adds # to # Physical Damage', type: 'explicit' as const },
    { id: 'explicit.stat_attack_skills', text: '+# to Level of all Attack Skills', type: 'explicit' as const },
    { id: 'explicit.stat_socket_effect', text: '#% increased Effect of Socketed Augment Items', type: 'explicit' as const },
  ];

  const rows = parseBulkEssenceTable({
    rawText: pastedTable,
    affixMode: 'auto_prefix',
    category: spearCategory,
    tradeStats,
  });

  // Duplicate Lesser/Greater Extra Fire deduplicated keeping highest Vmax (20); non-numeric unmatched Onslaught skipped
  assert.equal(rows.length, 4);

  const extraFire = rows.find((r) => r.matchedStatId === 'explicit.stat_extra_fire')!;
  assert.ok(extraFire);
  assert.equal(extraFire.affixType, 'prefix');
  assert.equal(extraFire.vMax, 20);
  assert.equal(extraFire.sourceNote, 'Greater Essence of Flames');

  const flatPhys = rows.find((r) => r.matchedStatId === 'explicit.stat_flat_phys_local')!;
  assert.ok(flatPhys);
  assert.equal(flatPhys.affixType, 'prefix');
  assert.equal(flatPhys.isRangeMod, true);
  assert.equal(flatPhys.rangeMin, 42);
  assert.equal(flatPhys.rangeMax, 74);
  assert.equal(flatPhys.vMax, 58);

  const attackSkills = rows.find((r) => r.matchedStatId === 'explicit.stat_attack_skills')!;
  assert.ok(attackSkills);
  assert.equal(attackSkills.affixType, 'suffix');
  assert.equal(attackSkills.vMax, 2);

  const socketEff = rows.find((r) => r.matchedStatId === 'explicit.stat_socket_effect')!;
  assert.ok(socketEff);
  assert.equal(socketEff.affixType, 'suffix');
  assert.equal(socketEff.vMax, 10);

  const customMod = bulkCandidateToCustomMod(flatPhys, 'weapon.spear', 0);
  assert.ok(customMod);
  const def = customModToModDefinition(customMod!);
  assert.equal(computeModRollSummary(def, 82).vMax, 58);
});

test('parsePob2EssenceLua parses comments, strings, tiers, single ModIds, and array ModIds cleanly', () => {
  const sampleLua = `
-- This file is automatically generated, do not edit!
--[[ Multi-line block comment
     ignoring ["Fake"] = "IgnoredMod" ]]
return {
  ["Metadata/Items/Currency/CurrencyEssenceFlamesGreater"] = {
    name = "Greater Essence of Flames", -- inline comment
    type = "Flames",
    tier = 2,
    mods = {
      ["Spear"] = "EssenceExtraFire1H",
      ["One Handed Axe"] = "EssenceExtraFire1H",
      ["Two Handed Axe"] = "EssenceExtraFire2H",
      ["Gloves"] = { "EssenceGlovesFireA", "EssenceGlovesFireB" },
    },
  },
  ["Metadata/Items/Currency/CurrencyEssenceBattlePerfect"] = {
    name = "Perfect Essence of Battle -- Special",
    tier = 3,
    mods = {
      ["Spear"] = "essenceattackskills1h", -- lowercase to test CI resolution
      ["Two Handed Mace"] = "EssenceAttackSkills2H",
      ["UnknownFutureSlot"] = "SomeModId",
    },
  },
}
`;

  assert.ok(stripLuaComments(sampleLua).includes('Perfect Essence of Battle -- Special'));
  assert.equal(stripLuaComments(sampleLua).includes('IgnoredMod'), false);

  const parsed = parsePob2EssenceLua(sampleLua);
  assert.equal(parsed.totalEssencesParsed, 2);
  assert.equal(parsed.totalModMappings, 8);

  const flames = parsed.essences['Metadata/Items/Currency/CurrencyEssenceFlamesGreater'];
  assert.ok(flames);
  assert.equal(flames.name, 'Greater Essence of Flames');
  assert.equal(flames.type?.tier, 2);
  assert.equal(flames.mods?.['Spear'], 'EssenceExtraFire1H');
  assert.deepEqual(flames.mods?.['Gloves'], ['EssenceGlovesFireA', 'EssenceGlovesFireB']);
});

test('fetchPob2EssenceLua falls back across branches and discovers default_branch via GitHub Repo API', async () => {
  const requested: string[] = [];
  const sampleLua = `return { ["Ess1"] = { name = "Perfect Essence of Battle", tier = 3, mods = { ["Spear"] = "ModBattle1H" } } }`;

  // Fallback to GitHub Repo API default_branch when dev/master/main all 404
  const mockFetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    requested.push(url);
    if (url === 'https://api.github.com/repos/PathOfBuildingCommunity/PathOfBuilding-PoE2') {
      return new Response(JSON.stringify({ default_branch: 'poe2-release' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (
      url ===
      'https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/poe2-release/src/Data/Essence.lua'
    ) {
      return new Response(sampleLua, { status: 200, headers: { 'Content-Type': 'text/plain' } });
    }
    return new Response('Not Found', { status: 404 });
  }) as typeof fetch;

  const res = await fetchPob2EssenceLua(
    'https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/dev/src/Data/Essence.lua',
    mockFetch
  );
  assert.equal(res.warning, null);
  assert.equal(res.branchUsed, 'poe2-release');
  assert.equal(res.totalEssencesParsed, 1);
  assert.ok(res.essences?.['Ess1']);
  assert.ok(requested.some((u) => u.includes('/master/src/Data/Essence.lua')));
  assert.ok(requested.some((u) => u.includes('/main/src/Data/Essence.lua')));

  // Non-fatal failure returns essences: null + warning
  const always404 = (async () => new Response('Not Found', { status: 404 })) as typeof fetch;
  const failed = await fetchPob2EssenceLua(
    'https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/dev/src/Data/Essence.lua',
    always404
  );
  assert.equal(failed.essences, null);
  assert.ok(failed.warning?.includes('PoB2 Essence.lua'));
});

test('PoB2 Essence resolution maps strict 1H/2H slots, applies Armour essences to all defense bases, marks exclusive essences, and deduplicates custom mods', () => {
  assert.equal(resolveCategoryFromEssenceClass('One Handed Axe'), 'weapon.oneaxe');
  assert.equal(resolveCategoryFromEssenceClass('Two Handed Axe'), 'weapon.twoaxe');
  assert.equal(resolveCategoryFromEssenceClass('One Handed Mace'), 'weapon.onemace');
  assert.equal(resolveCategoryFromEssenceClass('Two Handed Sword'), 'weapon.twosword');
  assert.equal(resolveCategoryFromEssenceClass('Quarterstaff'), 'weapon.warstaff');

  const lua = `
return {
  ["LesserFlames"] = {
    name = "Lesser Essence of Flames",
    tier = 1,
    mods = {
      ["Spear"] = "EssenceExtraFire1HLesser",
      ["Two Handed Axe"] = "EssenceExtraFire2H",
      ["Gloves"] = "EssenceGlovesLife",
    },
  },
  ["GreaterFlames"] = {
    name = "Greater Essence of Flames",
    tier = 2,
    mods = {
      ["Spear"] = "essenceextrafire1hgreater",
      ["Gloves"] = "MissingModIdExample",
      ["FutureSlotXYZ"] = "EssenceGlovesLife",
    },
  },
}
`;
  const parsedLua = parsePob2EssenceLua(lua);

  const db = parseRepoeToDatabase({
    baseItems: {
      HuntingSpear: {
        item_class: 'Spears',
        domain: 'item',
        release_state: 'released',
        tags: ['spear', 'one_hand_weapon', 'weapon', 'default'],
      },
      SunderingAxe: {
        item_class: 'Two Hand Axes',
        domain: 'item',
        release_state: 'released',
        tags: ['axe', 'two_hand_weapon', 'weapon', 'default'],
      },
      SilkGloves: {
        item_class: 'Gloves',
        domain: 'item',
        release_state: 'released',
        tags: ['int_armour', 'gloves', 'armour', 'default'],
      },
      IronGauntlets: {
        item_class: 'Gloves',
        domain: 'item',
        release_state: 'released',
        tags: ['str_armour', 'gloves', 'armour', 'default'],
      },
    },
    mods: {
      BaseGlovesLife: {
        name: 'Vigorous',
        domain: 'item',
        generation_type: 'prefix',
        groups: ['IncreasedLife'],
        required_level: 75,
        stats: [{ id: 'base_maximum_life', min: 80, max: 100 }],
        spawn_weights: [{ tag: 'gloves', weight: 1000 }, { tag: 'default', weight: 0 }],
      },
      EssenceGlovesLife: {
        name: 'of Essence Life',
        domain: 'item',
        generation_type: 'prefix',
        groups: ['EssenceLife'],
        required_level: 60,
        stats: [{ id: 'base_maximum_life', min: 90, max: 110 }],
        spawn_weights: [{ tag: 'default', weight: 0 }],
      },
      EssenceExtraFire1HLesser: {
        name: 'Flames Lesser',
        domain: 'item',
        generation_type: 'prefix',
        groups: ['EssenceFire1H'],
        required_level: 30,
        stats: [{ id: 'gain_extra_fire_damage_%', min: 10, max: 15 }],
        spawn_weights: [{ tag: 'default', weight: 0 }],
      },
      EssenceExtraFire1HGreater: {
        name: 'Flames Greater',
        domain: 'item',
        generation_type: 'prefix',
        groups: ['EssenceFire1H'],
        required_level: 65,
        stats: [{ id: 'gain_extra_fire_damage_%', min: 15, max: 20 }],
        spawn_weights: [{ tag: 'default', weight: 0 }],
      },
      EssenceExtraFire2H: {
        name: 'Flames 2H',
        domain: 'item',
        generation_type: 'prefix',
        groups: ['EssenceFire2H'],
        required_level: 65,
        stats: [{ id: 'gain_extra_fire_damage_%', min: 20, max: 30 }],
        spawn_weights: [{ tag: 'default', weight: 0 }],
      },
    },
    statTranslations: [
      { ids: ['base_maximum_life'], English: [{ string: '{0} to maximum Life', format: ['+#'] }] },
      { ids: ['gain_extra_fire_damage_%'], English: [{ string: 'Gain {0}% of Damage as Extra Fire Damage', format: ['#'] }] },
    ],
    pob2Essences: parsedLua.essences,
    pob2EssenceMeta: {
      sourceUrl: 'https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/dev/src/Data/Essence.lua',
      branchUsed: 'dev',
      totalEssencesParsed: parsedLua.totalEssencesParsed,
      totalModMappings: parsedLua.totalModMappings,
    },
    tradeStats: [
      { id: 'explicit.stat_life', text: '+# to maximum Life', type: 'explicit' },
      { id: 'explicit.stat_extra_fire', text: 'Gain #% of Damage as Extra Fire Damage', type: 'explicit' },
    ],
    manualMappings: {},
    repoeBaseUrl: 'https://repoe-fork.github.io/poe2/',
    tradeStatsSource: 'Test',
  });

  assert.equal(db.essenceSource, 'pob2');

  // Spear gets ONLY 1H tiers (10-15 and 15-20 via case-insensitive match), Vmax=20, exclusive=true!
  const spearEss = db.modsByCategory['weapon.spear'].find((m) => m.pool === 'essence')!;
  assert.ok(spearEss);
  assert.equal(spearEss.essenceOrigin, 'pob2');
  assert.equal(spearEss.isExclusiveEssence, true);
  assert.equal(spearEss.tiers.length, 2);
  assert.equal(spearEss.tiers[0].name, 'Greater Essence of Flames');
  assert.equal(spearEss.tiers[1].name, 'Lesser Essence of Flames');
  assert.equal(computeModRollSummary(spearEss, 82).vMax, 20);
  assert.equal(calculateFinalWeight(computeModRollSummary(spearEss, 82).vMax, 1.0), 5);

  // Two-Hand Axe gets 2H roll (20-30), Vmax=30!
  const axeEss = db.modsByCategory['weapon.twoaxe'].find((m) => m.pool === 'essence')!;
  assert.equal(computeModRollSummary(axeEss, 82).vMax, 30);

  // Gloves Essence Life applies to ALL Defense Subtypes (STR, DEX, INT, STR/DEX, STR/INT, DEX/INT, All)
  // and is NOT marked exclusive since Base Gloves already has maximum Life
  const glovesEss = db.modsByCategory['armour.gloves'].find((m) => m.pool === 'essence')!;
  assert.ok(glovesEss);
  assert.equal(glovesEss.isExclusiveEssence, false);
  for (const subtype of ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int', 'all'] as const) {
    assert.equal(isModEligibleForDefense(glovesEss, subtype), true);
  }

  // PoB2 diagnostics accurately report resolved, unresolved, and unrecognized slot keys
  const diag = db.repoeDiagnostics?.pob2Essence;
  assert.ok(diag);
  assert.equal(diag!.branchUsed, 'dev');
  assert.equal(diag!.totalEssencesParsed, 2);
  assert.equal(diag!.resolvedModCount, 4);
  assert.equal(diag!.unresolvedModCount, 1);
  assert.deepEqual(diag!.sampleUnresolvedModIds, ['MissingModIdExample']);
  assert.deepEqual(diag!.unrecognizedSlotKeys, ['FutureSlotXYZ']);

  // Merging user custom mods preserves non-duplicate custom mods and suppresses duplicate of PoB2 Essence mod
  const duplicateCustom: CustomEssenceMod = {
    id: 'custom-dup-fire',
    categoryId: 'weapon.spear',
    affixType: 'prefix',
    tradeStatId: 'explicit.stat_extra_fire',
    tradeStatText: 'Gain #% of Damage as Extra Fire Damage',
    isRangeMod: false,
    maxRoll: 20,
    createdAt: '2026-12-04T00:00:00.000Z',
  };
  const uniqueCustom: CustomEssenceMod = {
    id: 'custom-unique-socket',
    categoryId: 'weapon.spear',
    affixType: 'suffix',
    tradeStatId: 'explicit.stat_socket_eff',
    tradeStatText: '#% increased Effect of Socketed Augment Items',
    isRangeMod: false,
    maxRoll: 10,
    createdAt: '2026-12-04T00:00:00.000Z',
  };
  const merged = mergeCategoryModsWithCustom(db.modsByCategory['weapon.spear'], [
    duplicateCustom,
    uniqueCustom,
  ]);
  assert.equal(merged.filter((m) => m.pool === 'essence').length, 2); // 1 PoB2 + 1 unique custom (no duplicate!)
  assert.ok(merged.some((m) => m.id === 'custom-unique-socket'));
  assert.equal(merged.some((m) => m.id === 'custom-dup-fire'), false);
});

test('PoB2 Essence: never drops zero-spawn-weight Greater Essence of Battle, merges local+global accuracy tiers, and logs full unresolved/skipped diagnostics', () => {
  const unresolvedLuaBlocks = Array.from({ length: 12 }, (_, idx) => {
    const n = idx + 1;
    return `
  ["Metadata/Items/Currency/EssenceMissing${n}"] = {
    name = "Essence of Mystery ${n}",
    type = "Mystery",
    tier = 1,
    tierLevel = 40,
    mods = { ["Spear"] = "MissingModId_${n}", ["Gloves"] = "MissingModId_${n}" },
  },`;
  }).join('\n');

  const pob2Lua = `
return {
  ["Metadata/Items/Currency/EssenceBattleLesser"] = {
    name = "Lesser Essence of Battle",
    type = "Battle",
    tier = 1,
    tierLevel = 15,
    mods = { ["Spear"] = "LocalIncreasedAccuracyEssence1" },
  },
  ["Metadata/Items/Currency/EssenceBattleNormal"] = {
    name = "Essence of Battle",
    type = "Battle",
    tier = 2,
    tierLevel = 45,
    mods = { ["Spear"] = "LocalIncreasedAccuracyEssence2" },
  },
  ["Metadata/Items/Currency/EssenceBattleGreater"] = {
    name = "Greater Essence of Battle",
    type = "Battle",
    tier = 3,
    tierLevel = 65,
    mods = { ["Spear"] = "IncreasedAccuracy7", ["Gloves"] = "IncreasedAccuracy7" },
  },
  ["Metadata/Items/Currency/EssenceBattlePerfect"] = {
    name = "Perfect Essence of Battle",
    type = "Battle",
    tier = 4,
    tierLevel = 78,
    mods = { ["Spear"] = "SkillLevelsAttackEssenceSpear" },
  },
  ["Metadata/Items/Currency/EssenceZeroStat"] = {
    name = "Essence of Hollow Shell",
    type = "Hollow",
    tier = 1,
    tierLevel = 20,
    mods = { ["Spear"] = "ZeroValueEssenceMod" },
  },
${unresolvedLuaBlocks}
}
`;

  const parsedLua = parsePob2EssenceLua(pob2Lua);
  assert.equal(Object.keys(parsedLua.essences).length, 17);
  const greaterBattle = Object.values(parsedLua.essences).find(
    (e) => e.name === 'Greater Essence of Battle'
  )!;
  assert.equal(greaterBattle.item_level_restriction, 65);
  assert.equal(greaterBattle.mods?.['Spear'], 'IncreasedAccuracy7');

  const baseItems: Record<string, any> = {
    'Metadata/Items/Weapons/OneHandWeapons/Spears/Spear1': {
      item_class: 'Spear',
      domain: 'item',
      name: 'Hardwood Spear',
      tags: ['spear', 'one_hand_weapon', 'weapon', 'default'],
      release_state: 'released',
    },
  };

  const modsJson: Record<string, any> = {
    // Base Spear accuracy mod (so Accuracy is a base duplicate, non-exclusive)
    BaseSpearAccuracy1: {
      domain: 'item',
      generation_type: 'prefix',
      groups: ['LocalAccuracy'],
      name: 'of Precision',
      required_level: 10,
      spawn_weights: [
        { tag: 'spear', weight: 1000 },
        { tag: 'default', weight: 0 },
      ],
      stats: [{ id: 'local_accuracy_rating', min: 150, max: 300 }],
    },
    // Lesser + Normal Essence of Battle use local_accuracy_rating (prefix)
    LocalIncreasedAccuracyEssence1: {
      domain: 'item',
      generation_type: 'prefix',
      groups: ['LocalAccuracy'],
      name: 'of Battle',
      required_level: 1,
      spawn_weights: [{ tag: 'default', weight: 0 }],
      stats: [{ id: 'local_accuracy_rating', min: 41, max: 84 }],
    },
    LocalIncreasedAccuracyEssence2: {
      domain: 'item',
      generation_type: 'prefix',
      groups: ['LocalAccuracy'],
      name: 'of Battle',
      required_level: 1,
      spawn_weights: [{ tag: 'default', weight: 0 }],
      stats: [{ id: 'local_accuracy_rating', min: 124, max: 167 }],
    },
    // Greater Essence of Battle uses GLOBAL accuracy_rating (suffix) and has 0 spawn_weights!
    IncreasedAccuracy7: {
      domain: 'item',
      generation_type: 'suffix',
      groups: ['IncreasedAccuracy'],
      name: 'of the Eagle',
      required_level: 65,
      spawn_weights: [
        { tag: 'spear', weight: 0 },
        { tag: 'default', weight: 0 },
      ],
      stats: [{ id: 'accuracy_rating', min: 237, max: 346 }],
    },
    // Exclusive Perfect Essence mod
    SkillLevelsAttackEssenceSpear: {
      domain: 'item',
      generation_type: 'suffix',
      groups: ['WeaponAttackSkillLevel'],
      name: 'of Mastery',
      required_level: 78,
      spawn_weights: [{ tag: 'default', weight: 0 }],
      stats: [{ id: 'attack_skill_gem_level_+', min: 2, max: 2 }],
    },
    // Resolved mod with 0-value stats -> skipped with explicit reason
    ZeroValueEssenceMod: {
      domain: 'item',
      generation_type: 'suffix',
      groups: ['HollowGroup'],
      name: 'of Nothing',
      required_level: 1,
      spawn_weights: [{ tag: 'default', weight: 0 }],
      stats: [{ id: 'dummy_zero_stat', min: 0, max: 0 }],
    },
  };

  const statTranslations = [
    {
      ids: ['local_accuracy_rating'],
      English: [{ string: '{0} to Accuracy Rating', format: ['+#'], condition: [{ min: 1 }] }],
    },
    {
      ids: ['accuracy_rating'],
      English: [{ string: '{0} to Accuracy Rating', format: ['+#'], condition: [{ min: 1 }] }],
    },
    {
      ids: ['attack_skill_gem_level_+'],
      English: [{ string: '{0} to Level of all Attack Skills', format: ['+#'], condition: [{ min: 1 }] }],
    },
  ];

  const tradeStats = [
    { id: 'explicit.stat_acc_local', text: '+# to Accuracy Rating', type: 'explicit' },
    { id: 'explicit.stat_attack_lvl', text: '+# to Level of all Attack Skills', type: 'explicit' },
  ];

  const db = parseRepoeToDatabase({
    baseItems,
    mods: modsJson,
    statTranslations,
    pob2Essences: parsedLua.essences,
    pob2EssenceMeta: {
      sourceUrl: 'https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/dev/src/Data/Essence.lua',
      branchUsed: 'dev',
      totalEssencesParsed: parsedLua.totalEssencesParsed,
      totalModMappings: parsedLua.totalModMappings,
    },
    tradeStats,
    manualMappings: {},
    repoeBaseUrl: 'https://repoe-fork.github.io/poe2/',
    tradeStatsSource: 'Test',
  });

  const spearEssences = db.modsByCategory['weapon.spear'].filter((m) => m.pool === 'essence');
  assert.equal(spearEssences.length, 2);

  // Merged Accuracy Rating mod must keep ALL 3 tiers (Lesser 41-84, Normal 124-167, Greater 237-346)
  const accEssence = spearEssences.find((m) => m.text === '+# to Accuracy Rating')!;
  assert.ok(accEssence);
  assert.equal(accEssence.tiers.length, 3);
  assert.equal(accEssence.isExclusiveEssence, false);
  const accSummary = computeModRollSummary(accEssence, 82);
  assert.equal(accSummary.vMax, 346);
  assert.ok(accEssence.tiers.some((t) => t.name.includes('Greater Essence of Battle')));
  assert.ok(accEssence.tiers.some((t) => t.name.includes('Essence of Battle')));
  assert.ok(accEssence.tiers.some((t) => t.name.includes('Lesser Essence of Battle')));

  // Perfect Essence of Battle (+2 Attack Skills) is exclusive
  const skillEssence = spearEssences.find((m) => m.text.includes('Level of all Attack Skills'))!;
  assert.ok(skillEssence);
  assert.equal(skillEssence.isExclusiveEssence, true);

  // Diagnostics must list ALL 12 unique unresolved ModIds (not truncated to 10) with essence names + skipped entry
  const diag = db.repoeDiagnostics?.pob2Essence;
  assert.ok(diag);
  const unresolvedEntries = diag!.unresolvedEntries ?? [];
  const skippedEntries = diag!.skippedEntries ?? [];
  assert.equal(unresolvedEntries.length, 12);
  assert.equal(diag!.unresolvedModCount, 24); // 12 unique ModIds × 2 slots (Spear + Gloves)
  assert.ok(
    unresolvedEntries.some(
      (u) => u.modId === 'MissingModId_12' && u.essenceNames.includes('Essence of Mystery 12')
    )
  );
  assert.equal(skippedEntries.length, 1);
  assert.equal(skippedEntries[0].modId, 'ZeroValueEssenceMod');
  assert.ok(skippedEntries[0].reason.includes('values are 0'));
});

test('Pseudo Total Resistances: injection, weights, fallback vs native pseudo Trade expansion, double-count detection, and uncapped N', () => {
  const starter = createStarterDatabase();
  const nonPseudoTradeStats = starter.tradeStats.filter((s) => s.type !== 'pseudo');

  // 1. Gloves have Fire/Cold/Lightning (45%) and Chaos (27%) base suffixes -> injects 2 PSEUDO resistance rows (Ele + Chaos)
  const glovesPseudo = buildPseudoResistanceMods({
    categoryId: 'armour.gloves',
    categoryMods: starter.modsByCategory['armour.gloves'],
    maxIlvl: 82,
    tradeStats: starter.tradeStats,
  });
  assert.equal(glovesPseudo.length, 2);
  const totalEle = glovesPseudo.find((m) => m.pseudoKind === 'total_ele_res')!;
  const totalChaos = glovesPseudo.find((m) => m.pseudoKind === 'total_chaos_res')!;
  assert.equal(totalEle.pseudoMeta?.vMaxEle, 45);
  assert.equal(totalChaos.pseudoMeta?.vMaxChaos, 27);
  assert.equal(calculateFinalWeight(45, 1), 2.222);
  assert.equal(calculateFinalWeight(27, 1), 3.704);

  // 2. Bows cannot roll resistances -> injects 0 PSEUDO resistance rows
  const bowPseudo = buildPseudoResistanceMods({
    categoryId: 'weapon.bow',
    categoryMods: starter.modsByCategory['weapon.bow'],
    maxIlvl: 82,
    tradeStats: starter.tradeStats,
  });
  assert.equal(bowPseudo.length, 0);

  // 3. Fallback expansion (when pseudo.* entries are omitted from Trade stats) expands explicit + implicit + desecrated + hybrid
  const expandedEleFallback = expandPseudoResistanceFilters({
    pseudoKind: 'total_ele_res',
    vMaxEle: 45,
    multiplier: 1,
    tradeStats: [
      ...nonPseudoTradeStats,
      { id: 'desecrated.stat_fire_chaos', text: '+#% to Fire and Chaos Resistances', type: 'desecrated' },
      { id: 'explicit.stat_fire_cold', text: '+#% to Fire and Cold Resistances', type: 'explicit' },
    ],
  });
  const byEleId = new Map(expandedEleFallback.map((f) => [f.statId, f.weight]));
  assert.equal(byEleId.get('explicit.stat_3372524247'), 2.222); // Fire
  assert.equal(byEleId.get('explicit.stat_4220027924'), 2.222); // Cold
  assert.equal(byEleId.get('explicit.stat_1671376347'), 2.222); // Lightning
  assert.equal(byEleId.get('explicit.stat_2901986750'), 6.666); // All Ele (3 * 2.222)
  assert.equal(byEleId.get('implicit.stat_3372524247'), 2.222);
  assert.equal(byEleId.get('implicit.stat_2901986750'), 6.666);
  assert.equal(byEleId.get('explicit.stat_fire_cold'), 4.444); // 2 * 2.222
  assert.equal(byEleId.get('desecrated.stat_fire_chaos'), 2.222); // 1 * ele weight
  assert.equal(byEleId.has('explicit.stat_2923486259'), false); // Chaos excluded from Ele Res

  const expandedChaosFallback = expandPseudoResistanceFilters({
    pseudoKind: 'total_chaos_res',
    vMaxEle: 45,
    vMaxChaos: 27,
    multiplier: 1,
    tradeStats: [
      ...nonPseudoTradeStats,
      { id: 'desecrated.stat_fire_chaos', text: '+#% to Fire and Chaos Resistances', type: 'desecrated' },
    ],
  });
  const byChaosId = new Map(expandedChaosFallback.map((f) => [f.statId, f.weight]));
  assert.equal(byChaosId.get('explicit.stat_2923486259'), 3.704);
  assert.equal(byChaosId.get('implicit.stat_2923486259'), 3.704);
  assert.equal(byChaosId.get('desecrated.stat_fire_chaos'), 3.704);
  assert.equal(byChaosId.has('explicit.stat_3372524247'), false);

  // 4. When official `pseudo.*` entries exist in tradeStats (including starterDataset), prefer them directly
  const expandedEleDirect = expandPseudoResistanceFilters({
    pseudoKind: 'total_ele_res',
    vMaxEle: 45,
    multiplier: 1,
    tradeStats: starter.tradeStats,
  });
  assert.deepEqual(expandedEleDirect, [
    { statId: 'pseudo.pseudo_total_elemental_resistance', weight: 2.222 },
  ]);

  const expandedChaosDirect = expandPseudoResistanceFilters({
    pseudoKind: 'total_chaos_res',
    vMaxEle: 45,
    vMaxChaos: 27,
    multiplier: 1,
    tradeStats: starter.tradeStats,
  });
  assert.deepEqual(expandedChaosDirect, [
    { statId: 'pseudo.pseudo_total_chaos_resistance', weight: 3.704 },
  ]);

  // 5. Double-counting detection catches individual Fire/Chaos Res alongside total_ele_res + total_chaos_res
  const fireResMod = starter.modsByCategory['armour.gloves'].find((m) => m.text.includes('Fire Resistance'))!;
  const chaosResMod = starter.modsByCategory['armour.gloves'].find((m) => m.text.includes('Chaos Resistance'))!;
  const lifeMod = starter.modsByCategory['armour.gloves'].find((m) => m.text.includes('maximum Life'))!;

  const conflictEle = detectResistanceDoubleCounting([{ mod: totalEle }, { mod: chaosResMod }, { mod: lifeMod }]);
  assert.equal(conflictEle.hasConflict, false); // Chaos does NOT overlap with Elemental-only pseudo

  const conflictBoth = detectResistanceDoubleCounting([
    { mod: totalEle },
    { mod: totalChaos },
    { mod: fireResMod },
    { mod: chaosResMod },
    { mod: lifeMod },
  ]);
  assert.equal(conflictBoth.hasConflict, true);
  assert.deepEqual(conflictBoth.overlappingModIds.sort(), [fireResMod.id, chaosResMod.id].sort());

  // 6. Uncapped N when a Pseudo Resistance mod is selected (2 checkboxes, targetMatchedMods = 4 -> 400 pts, min = 340)
  const threshold = calculateWeightedSumThreshold(
    [1, 1],
    { targetMatchedMods: 4, targetPerfectionPct: 85, manualMinOverride: '', isMinCleared: false },
    { pseudoResistanceMultipliers: [1] }
  );
  assert.equal(threshold.effectiveN, 4);
  assert.equal(threshold.isUncappedByPseudo, true);
  assert.equal(threshold.maxScoreN, 400);
  assert.equal(threshold.effectiveMin, 340);
});

test('Armour Defense Filters: category gating, Trade equipment_filters emission, and preset/backup persistence', () => {
  const glovesCat = POE2_CATEGORIES.find((c) => c.id === 'armour.gloves')!;
  const shieldCat = POE2_CATEGORIES.find((c) => c.id === 'armour.shield')!;
  const focusCat = POE2_CATEGORIES.find((c) => c.id === 'armour.focus')!;
  const quiverCat = POE2_CATEGORIES.find((c) => c.id === 'armour.quiver')!;
  const ringCat = POE2_CATEGORIES.find((c) => c.id === 'accessory.ring')!;
  const spearCat = POE2_CATEGORIES.find((c) => c.id === 'weapon.spear')!;

  assert.equal(isArmourDefenseCategory(glovesCat), true);
  assert.equal(isArmourDefenseCategory(shieldCat), true);
  assert.equal(isArmourDefenseCategory(focusCat), true);
  assert.equal(isArmourDefenseCategory(quiverCat), false);
  assert.equal(isArmourDefenseCategory(ringCat), false);
  assert.equal(isArmourDefenseCategory(spearCat), false);

  // Gloves with Min Armour & Min ES -> emits equipment_filters.filters.ar and es, omits ev
  const payloadWithArmour = buildTradePayload({
    category: glovesCat,
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 0.719 }],
    minWeightSum: 85,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      minArmour: '350',
      minEvasion: '',
      minEnergyShield: '120',
    },
  });
  assert.deepEqual(payloadWithArmour.query.filters.equipment_filters, {
    filters: {
      ar: { min: 350 },
      es: { min: 120 },
    },
  });

  // Gloves with all defense inputs empty -> omits equipment_filters completely
  const payloadBlankArmour = buildTradePayload({
    category: glovesCat,
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 0.719 }],
    minWeightSum: 85,
    filters: { ...DEFAULT_QUICK_FILTERS },
  });
  assert.equal(payloadBlankArmour.query.filters.equipment_filters, undefined);

  // Weapons ignore minArmour/minEvasion/minEnergyShield even if populated in state
  const payloadWeapon = buildTradePayload({
    category: spearCat,
    weightedFilters: [{ statId: 'explicit.stat_1509134228', weight: 0.5 }],
    minWeightSum: 85,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      minArmour: '500',
      minEnergyShield: '200',
    },
  });
  assert.equal(payloadWeapon.query.filters.equipment_filters, undefined);

  // Legacy preset normalization backfills empty strings for new armour defense fields
  const normalizedLegacy = normalizeQuickTradeFilters({
    league: 'Standard',
    corrupted: 'false',
  });
  assert.equal(normalizedLegacy.minArmour, '');
  assert.equal(normalizedLegacy.minEvasion, '');
  assert.equal(normalizedLegacy.minEnergyShield, '');

  // Full backup round-trip preserves minArmour / minEvasion / minEnergyShield
  const backup = createBackupPayload(
    [],
    [
      {
        id: 'preset-armour-1',
        folderId: null,
        name: 'ES/AR Gloves',
        categoryId: 'armour.gloves',
        defenseSubtype: 'str_int',
        maxIlvl: 82,
        selectedMods: [],
        threshold: {
          targetMatchedMods: 4,
          targetPerfectionPct: 85,
          manualMinOverride: '',
          isMinCleared: false,
        },
        filters: {
          ...DEFAULT_QUICK_FILTERS,
          minArmour: '350',
          minEvasion: '',
          minEnergyShield: '120',
        },
        tradeUrl: 'https://www.pathofexile.com/trade2/search/poe2/Standard',
        createdAt: '2026-12-04T00:00:00.000Z',
        updatedAt: '2026-12-04T00:00:00.000Z',
      },
    ],
    {}
  );
  const parsedBackup = parseBackupJson(JSON.stringify(backup));
  assert.equal(parsedBackup.presets[0].filters.minArmour, '350');
  assert.equal(parsedBackup.presets[0].filters.minEvasion, '');
  assert.equal(parsedBackup.presets[0].filters.minEnergyShield, '120');
});

test('Item Rarity and Min Spirit equipment filters: smart category gating, Trade payload schema, and preset/backup persistence', () => {
  const sceptreCat = POE2_CATEGORIES.find((c) => c.id === 'weapon.sceptre')!;
  const wandCat = POE2_CATEGORIES.find((c) => c.id === 'weapon.wand')!;
  const staffCat = POE2_CATEGORIES.find((c) => c.id === 'weapon.staff')!;
  const bowCat = POE2_CATEGORIES.find((c) => c.id === 'weapon.bow')!;
  const talismanCat = POE2_CATEGORIES.find((c) => c.id === 'weapon.talisman')!;
  const chestCat = POE2_CATEGORIES.find((c) => c.id === 'armour.chest')!;
  const quiverCat = POE2_CATEGORIES.find((c) => c.id === 'armour.quiver')!;
  const ringCat = POE2_CATEGORIES.find((c) => c.id === 'accessory.ring')!;

  // Category helper gating
  assert.equal(isAttackWeaponCategory(bowCat), true);
  assert.equal(isAttackWeaponCategory(talismanCat), true);
  assert.equal(isAttackWeaponCategory(sceptreCat), false);
  assert.equal(isAttackWeaponCategory(wandCat), false);
  assert.equal(isAttackWeaponCategory(staffCat), false);

  assert.equal(hasEquipmentSpiritFilter(sceptreCat), true);
  assert.equal(hasEquipmentSpiritFilter(chestCat), true);
  assert.equal(hasEquipmentSpiritFilter(wandCat), false);
  assert.equal(hasEquipmentSpiritFilter(staffCat), false);
  assert.equal(hasEquipmentSpiritFilter(bowCat), false);
  assert.equal(hasEquipmentSpiritFilter(quiverCat), false);
  assert.equal(hasEquipmentSpiritFilter(ringCat), false);

  // 1. Item Rarity: 'any' omitted; nonunique/rare/magic/normal/unique emitted in type_filters.filters.rarity
  const anyRarityPayload = buildTradePayload({
    category: sceptreCat,
    weightedFilters: [{ statId: 'explicit.stat_1', weight: 1 }],
    minWeightSum: 85,
    filters: { ...DEFAULT_QUICK_FILTERS, rarity: 'any' },
  });
  assert.equal(anyRarityPayload.query.filters.type_filters.filters.rarity, undefined);

  for (const rarity of ['nonunique', 'rare', 'magic', 'normal', 'unique'] as const) {
    const p = buildTradePayload({
      category: sceptreCat,
      weightedFilters: [{ statId: 'explicit.stat_1', weight: 1 }],
      minWeightSum: 85,
      filters: { ...DEFAULT_QUICK_FILTERS, rarity },
    });
    assert.deepEqual(p.query.filters.type_filters.filters.rarity, { option: rarity });
  }

  // 2. Sceptre: emits equipment_filters.filters.spirit, ignores stale minDps/minArmour
  const sceptrePayload = buildTradePayload({
    category: sceptreCat,
    weightedFilters: [{ statId: 'explicit.stat_1', weight: 1 }],
    minWeightSum: 85,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      rarity: 'rare',
      minSpirit: '160',
      minDps: '500',
      minArmour: '200',
    },
  });
  assert.deepEqual(sceptrePayload.query.filters.equipment_filters, {
    filters: { spirit: { min: 160 } },
  });
  assert.deepEqual(sceptrePayload.query.filters.type_filters.filters.rarity, { option: 'rare' });

  // Sceptre with blank minSpirit -> omits equipment_filters completely
  const sceptreBlankPayload = buildTradePayload({
    category: sceptreCat,
    weightedFilters: [{ statId: 'explicit.stat_1', weight: 1 }],
    minWeightSum: 85,
    filters: { ...DEFAULT_QUICK_FILTERS, minSpirit: '', minDps: '500' },
  });
  assert.equal(sceptreBlankPayload.query.filters.equipment_filters, undefined);

  // 3. Wand & Staff: omit equipment_filters even if minDps/minSpirit are set
  for (const casterCat of [wandCat, staffCat]) {
    const casterPayload = buildTradePayload({
      category: casterCat,
      weightedFilters: [{ statId: 'explicit.stat_1', weight: 1 }],
      minWeightSum: 85,
      filters: { ...DEFAULT_QUICK_FILTERS, minDps: '400', minSpirit: '100' },
    });
    assert.equal(casterPayload.query.filters.equipment_filters, undefined);
  }

  // 4. Body Armour: emits ar + es + spirit together, omits blank ev
  const chestPayload = buildTradePayload({
    category: chestCat,
    weightedFilters: [{ statId: 'explicit.stat_1', weight: 1 }],
    minWeightSum: 85,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      rarity: 'nonunique',
      minArmour: '600',
      minEvasion: '',
      minEnergyShield: '250',
      minSpirit: '50',
    },
  });
  assert.deepEqual(chestPayload.query.filters.equipment_filters, {
    filters: {
      ar: { min: 600 },
      es: { min: 250 },
      spirit: { min: 50 },
    },
  });
  assert.deepEqual(chestPayload.query.filters.type_filters.filters.rarity, { option: 'nonunique' });

  // 5. Legacy normalization & Backup v2 round-trip preserve rarity and minSpirit
  const legacyNorm = normalizeQuickTradeFilters({ league: 'Standard' });
  assert.equal(legacyNorm.rarity, 'any');
  assert.equal(legacyNorm.minSpirit, '');

  const backup = createBackupPayload(
    [],
    [
      {
        id: 'preset-sceptre-1',
        folderId: null,
        name: 'Minion Sceptre',
        categoryId: 'weapon.sceptre',
        defenseSubtype: 'all',
        maxIlvl: 82,
        selectedMods: [],
        threshold: {
          targetMatchedMods: 4,
          targetPerfectionPct: 85,
          manualMinOverride: '',
          isMinCleared: false,
        },
        filters: {
          ...DEFAULT_QUICK_FILTERS,
          rarity: 'rare',
          minSpirit: '180',
        },
        tradeUrl: 'https://www.pathofexile.com/trade2/search/poe2/Standard',
        createdAt: '2026-12-05T00:00:00.000Z',
        updatedAt: '2026-12-05T00:00:00.000Z',
      },
    ],
    {}
  );
  const parsedBackup = parseBackupJson(JSON.stringify(backup));
  assert.equal(parsedBackup.presets[0].filters.rarity, 'rare');
  assert.equal(parsedBackup.presets[0].filters.minSpirit, '180');
});

test('PoB2 Talisman slot key maps cleanly when released in RePoE and avoids unrecognized warnings when absent', () => {
  const pob2Lua = `
return {
  ["Metadata/Items/Currency/EssenceSpeedGreater"] = {
    name = "Greater Essence of Haste",
    type = "Haste",
    tier = 3,
    tierLevel = 65,
    mods = { ["Spear"] = "LocalAttackSpeedEssence1", ["Talisman"] = "LocalAttackSpeedEssence1" },
  },
}
`;
  const parsedLua = parsePob2EssenceLua(pob2Lua);

  const modsJson: Record<string, any> = {
    LocalAttackSpeedEssence1: {
      domain: 'item',
      generation_type: 'suffix',
      groups: ['IncreasedAttackSpeed'],
      name: 'of Haste',
      required_level: 65,
      spawn_weights: [{ tag: 'default', weight: 0 }],
      stats: [{ id: 'local_attack_speed_+%', min: 16, max: 20 }],
    },
    TalismanPhysBase1: {
      domain: 'item',
      generation_type: 'prefix',
      groups: ['LocalPhysicalDamagePercent'],
      name: 'Tyrannical',
      required_level: 73,
      spawn_weights: [
        { tag: 'talisman', weight: 1000 },
        { tag: 'default', weight: 0 },
      ],
      stats: [{ id: 'local_physical_damage_+%', min: 155, max: 169 }],
    },
  };

  const statTranslations = [
    { ids: ['local_attack_speed_+%'], English: [{ string: '{0}% increased Attack Speed', format: ['#'] }] },
    { ids: ['local_physical_damage_+%'], English: [{ string: '{0}% increased Physical Damage', format: ['#'] }] },
  ];

  // Case A: RePoE base_items.min.json has a released Talisman -> maps Base + Essence cleanly with 0 unrecognized slots
  const dbWithTalisman = parseRepoeToDatabase({
    baseItems: {
      Spear1: {
        item_class: 'Spear',
        domain: 'item',
        release_state: 'released',
        tags: ['spear', 'one_hand_weapon', 'weapon', 'default'],
      },
      Talisman1: {
        item_class: 'Talisman',
        domain: 'item',
        release_state: 'released',
        tags: ['talisman', 'two_hand_weapon', 'weapon', 'default'],
      },
    },
    mods: modsJson,
    statTranslations,
    pob2Essences: parsedLua.essences,
    pob2EssenceMeta: {
      sourceUrl: 'https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/dev/src/Data/Essence.lua',
      branchUsed: 'dev',
      totalEssencesParsed: parsedLua.totalEssencesParsed,
      totalModMappings: parsedLua.totalModMappings,
    },
    tradeStats: [],
    manualMappings: {},
    repoeBaseUrl: 'https://repoe-fork.github.io/poe2/',
    tradeStatsSource: 'Test',
  });
  assert.deepEqual(dbWithTalisman.repoeDiagnostics?.pob2Essence?.unrecognizedSlotKeys, []);
  const talismanMods = dbWithTalisman.modsByCategory['weapon.talisman'] ?? [];
  assert.ok(talismanMods.some((m) => m.pool === 'base' && m.text.includes('Physical Damage')));
  assert.ok(talismanMods.some((m) => m.pool === 'essence' && m.text.includes('Attack Speed')));

  // Case B: RePoE base_items.min.json has NO released Talisman -> 0 unrecognized slot keys AND no ghost Talisman category
  const dbWithoutTalisman = parseRepoeToDatabase({
    baseItems: {
      Spear1: {
        item_class: 'Spear',
        domain: 'item',
        release_state: 'released',
        tags: ['spear', 'one_hand_weapon', 'weapon', 'default'],
      },
    },
    mods: modsJson,
    statTranslations,
    pob2Essences: parsedLua.essences,
    pob2EssenceMeta: {
      sourceUrl: 'https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/dev/src/Data/Essence.lua',
      branchUsed: 'dev',
      totalEssencesParsed: parsedLua.totalEssencesParsed,
      totalModMappings: parsedLua.totalModMappings,
    },
    tradeStats: [],
    manualMappings: {},
    repoeBaseUrl: 'https://repoe-fork.github.io/poe2/',
    tradeStatsSource: 'Test',
  });
  assert.deepEqual(dbWithoutTalisman.repoeDiagnostics?.pob2Essence?.unrecognizedSlotKeys, []);
  assert.equal((dbWithoutTalisman.modsByCategory['weapon.talisman'] ?? []).length, 0);
  assert.equal(dbWithoutTalisman.categories.some((c) => c.id === 'weapon.talisman'), false);
});

test('duplicate identical-label Trade stats (#% increased Spirit) preserve all candidates and disambiguate local Sceptre vs global via VERIFIED_REPOE_TRADE_MAP', () => {
  // 1. Official Plan B JSON with TWO identical-text `#% increased Spirit` explicit entries (real PoE 2 IDs, no `(Local)` suffix)
  const officialJson = JSON.stringify({
    result: [
      {
        id: 'explicit',
        label: 'Explicit',
        entries: [
          { id: 'explicit.stat_1416406066', text: '#% increased Spirit', type: 'explicit' },
          { id: 'explicit.stat_3984865854', text: '#% increased Spirit', type: 'explicit' },
          { id: 'explicit.stat_3299347043', text: '+# to maximum Life', type: 'explicit' },
        ],
      },
      {
        id: 'desecrated',
        label: 'Desecrated',
        entries: [
          { id: 'desecrated.stat_3984865854', text: '#% increased Spirit', type: 'desecrated' },
        ],
      },
    ],
  });

  const parsedOfficial = parseTradeStatsJson(officialJson);
  const officialIndex = buildStatLookupIndex(parsedOfficial.entries);
  const dupList = officialIndex.byTypeAndNorm.get('explicit::#% increased spirit');
  assert.ok(dupList);
  assert.equal(dupList.length, 2);
  assert.deepEqual(
    dupList.map((e) => e.id),
    ['explicit.stat_1416406066', 'explicit.stat_3984865854']
  );

  const sceptreLocalSpirit: ModDefinition = {
    id: 'weapon.sceptre::LocalIncreasedSpirit::prefix::base',
    group: 'LocalIncreasedSpirit',
    categoryId: 'weapon.sceptre',
    text: '#% increased Spirit',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    statIds: ['local_spirit_+%'],
    tiers: [{ id: 'T1', name: 'T1', tierNumber: 1, requiredLevel: 80, values: [{ min: 50, max: 60 }] }],
  };

  const amuletGlobalSpirit: ModDefinition = {
    id: 'accessory.amulet::GlobalIncreasedSpirit::prefix::base',
    group: 'GlobalIncreasedSpirit',
    categoryId: 'accessory.amulet',
    text: '#% increased Spirit',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['spirit_+%'],
    tiers: [{ id: 'T1', name: 'T1', tierNumber: 1, requiredLevel: 80, values: [{ min: 15, max: 20 }] }],
  };

  // Verified map resolves Sceptre local_spirit_+% -> stat_3984865854 and Global spirit_+% -> stat_1416406066
  const sceptreMatch = resolveModTradeStat(sceptreLocalSpirit, officialIndex, {});
  assert.equal(sceptreMatch.statId, 'explicit.stat_3984865854');
  assert.equal(sceptreMatch.resolutionTier, 'verified_map');
  assert.equal(sceptreMatch.isAmbiguousUnverified, false);

  const amuletMatch = resolveModTradeStat(amuletGlobalSpirit, officialIndex, {});
  assert.equal(amuletMatch.statId, 'explicit.stat_1416406066');
  assert.equal(amuletMatch.resolutionTier, 'verified_map');
  assert.equal(amuletMatch.isAmbiguousUnverified, false);

  // findMatchingTradeCandidates still exposes all same-text candidates in the modal
  const candidates = findMatchingTradeCandidates(
    sceptreLocalSpirit,
    officialIndex,
    sceptreMatch.statId
  );
  assert.equal(candidates.samePoolCandidates.length, 2);
  assert.deepEqual(
    candidates.samePoolCandidates.map((c) => c.id),
    ['explicit.stat_1416406066', 'explicit.stat_3984865854']
  );
  assert.equal(candidates.allSameTextCandidates.length, 3);
  assert.equal(candidates.allSameTextCandidates[2].id, 'desecrated.stat_3984865854');

  // Legacy per-mod manual override switches 1-click and still wins over verified auto-match
  const manualOverride = {
    [sceptreLocalSpirit.id]: {
      statId: 'explicit.stat_1416406066',
      statText: '#% increased Spirit',
    },
  };
  const overriddenMatch = resolveModTradeStat(sceptreLocalSpirit, officialIndex, manualOverride);
  assert.equal(overriddenMatch.statId, 'explicit.stat_1416406066');
  assert.equal(overriddenMatch.isManual, true);
  assert.equal(overriddenMatch.resolutionTier, 'user_override');

  // 2. Exiled Exchange 2 stats.ndjson: preserves ALL IDs in trade.ids.explicit arrays & preserves raw `ref` metadata
  const ndjson = [
    JSON.stringify({
      ref: '#% increased Spirit',
      matchers: [{ string: '#% increased Spirit' }],
      trade: { ids: { explicit: ['explicit.stat_1416406066', 'explicit.stat_3984865854'] } },
    }),
    JSON.stringify({
      ref: '#% increased Armour (Local)',
      matchers: [{ string: '#% increased Armour' }],
      trade: { ids: { explicit: ['explicit.stat_1062208444'] } },
    }),
    JSON.stringify({
      ref: '#% increased Armour',
      matchers: [{ string: '#% increased Armour' }],
      trade: { ids: { explicit: ['explicit.stat_2866361420'] } },
    }),
  ].join('\n');

  const parsedNdjson = parseTradeStatsJson(ndjson);
  const ndjsonIndex = buildStatLookupIndex(parsedNdjson.entries);
  assert.equal(ndjsonIndex.byTypeAndNorm.get('explicit::#% increased spirit')?.length, 2);
  assert.equal(ndjsonIndex.byId.get('explicit.stat_1416406066')?.ref, '#% increased Spirit');
  assert.equal(ndjsonIndex.byId.get('explicit.stat_1062208444')?.ref, '#% increased Armour (Local)');
  assert.equal(
    matchModToTradeStat(sceptreLocalSpirit, ndjsonIndex, {}).statId,
    'explicit.stat_3984865854'
  );
  const localArmourMod: ModDefinition = {
    id: 'armour.chest::ArmourPct::prefix::base',
    group: 'ArmourPct',
    categoryId: 'armour.chest',
    text: '#% increased Armour',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    statIds: ['local_physical_damage_reduction_rating_+%'],
    tiers: [{ id: 'T1', name: 'T1', tierNumber: 1, requiredLevel: 80, values: [{ min: 90, max: 110 }] }],
  };
  assert.equal(
    matchModToTradeStat(localArmourMod, ndjsonIndex, {}).statId,
    'explicit.stat_1062208444'
  );
});

test('Required (REQ) + Min supports weighted-only, weighted+REQ, and REQ-only (Mult=0) search modes cleanly', () => {
  const glovesCat = POE2_CATEGORIES.find((c) => c.id === 'armour.gloves')!;

  // Mode 2: Weighted + Required (one with min=100, one with blank min) + Open Suffix
  const weightedAndReq = buildTradePayload({
    category: glovesCat,
    weightedFilters: [
      { statId: 'explicit.stat_3299347043', weight: 0.719 },
      { statId: 'explicit.stat_681332047', weight: 6.25 },
    ],
    requiredFilters: [
      { statId: 'explicit.stat_3299347043', min: 100 },
      { statId: 'explicit.stat_681332047' },
    ],
    minWeightSum: 170,
    filters: { ...DEFAULT_QUICK_FILTERS, openSuffix: true },
    emptySuffixStatId: 'pseudo.pseudo_number_of_empty_suffix_mods',
  });

  assert.equal(weightedAndReq.query.stats.length, 2);
  assert.equal(weightedAndReq.query.stats[0].type, 'weight');
  assert.deepEqual(weightedAndReq.query.stats[0].value, { min: 170 });
  assert.equal(weightedAndReq.query.stats[1].type, 'and');
  assert.deepEqual(weightedAndReq.query.stats[1].filters, [
    { id: 'explicit.stat_3299347043', value: { min: 100 } },
    { id: 'explicit.stat_681332047' },
    { id: 'pseudo.pseudo_number_of_empty_suffix_mods', value: { min: 1 } },
  ]);
  assert.deepEqual(weightedAndReq.sort, { 'statgroup.0': 'desc' });

  // Mode 3: Required ONLY (all selected mods have Mult=0 -> weightedFilters is empty)
  // Omits statgroup.0 weight group completely and falls back to price ascending sort
  const reqOnlyPayload = buildTradePayload({
    category: glovesCat,
    weightedFilters: [],
    requiredFilters: [{ statId: 'explicit.stat_3299347043', min: 110 }],
    minWeightSum: undefined,
    filters: { ...DEFAULT_QUICK_FILTERS, sort: 'weight_desc' },
  });

  assert.equal(reqOnlyPayload.query.stats.length, 1);
  assert.equal(reqOnlyPayload.query.stats[0].type, 'and');
  assert.deepEqual(reqOnlyPayload.query.stats[0].filters, [
    { id: 'explicit.stat_3299347043', value: { min: 110 } },
  ]);
  assert.deepEqual(reqOnlyPayload.sort, { price: 'asc' });
});

test('Pseudo Total Resistance REQ safety (native pseudo -> AND, fallback -> separate weight sum group) and preset/backup REQ persistence', () => {
  const starter = createStarterDatabase();
  const nonPseudoTradeStats = starter.tradeStats.filter((s) => s.type !== 'pseudo');
  const glovesCat = POE2_CATEGORIES.find((c) => c.id === 'armour.gloves')!;

  // Case A: Fallback Trade stats (no native pseudo resistance stat) -> separate weight constraint group, NOT AND
  const eleFallbackConstraint = buildPseudoResistanceRequiredConstraint({
    pseudoKind: 'total_ele_res',
    reqMin: 80,
    tradeStats: nonPseudoTradeStats,
  });
  assert.ok(eleFallbackConstraint);
  assert.equal(eleFallbackConstraint.kind, 'group');
  if (eleFallbackConstraint.kind === 'group') {
    assert.equal(eleFallbackConstraint.group.type, 'weight');
    assert.deepEqual(eleFallbackConstraint.group.value, { min: 80 });
    const fireFilter = eleFallbackConstraint.group.filters.find(
      (f) => f.id === 'explicit.stat_3372524247'
    );
    const allEleFilter = eleFallbackConstraint.group.filters.find(
      (f) => f.id === 'explicit.stat_2901986750'
    );
    const chaosFilter = eleFallbackConstraint.group.filters.find(
      (f) => f.id === 'explicit.stat_2923486259'
    );
    assert.deepEqual(fireFilter?.value, { weight: 1 });
    assert.deepEqual(allEleFilter?.value, { weight: 3 });
    assert.equal(chaosFilter, undefined);
  }

  // Blank reqMin defaults constraint min to 1; total_chaos_res fallback includes Chaos with weight 1
  const chaosFallbackBlankMin = buildPseudoResistanceRequiredConstraint({
    pseudoKind: 'total_chaos_res',
    reqMin: undefined,
    tradeStats: nonPseudoTradeStats,
  });
  assert.ok(chaosFallbackBlankMin);
  assert.equal(chaosFallbackBlankMin.kind, 'group');
  if (chaosFallbackBlankMin.kind === 'group') {
    assert.deepEqual(chaosFallbackBlankMin.group.value, { min: 1 });
    const chaosFilter = chaosFallbackBlankMin.group.filters.find(
      (f) => f.id === 'explicit.stat_2923486259'
    );
    assert.deepEqual(chaosFilter?.value, { weight: 1 });
  }

  // Native starter.tradeStats resolves directly to 1-line AND filter
  const chaosNativeConstraint = buildPseudoResistanceRequiredConstraint({
    pseudoKind: 'total_chaos_res',
    reqMin: 25,
    tradeStats: starter.tradeStats,
  });
  assert.deepEqual(chaosNativeConstraint, {
    kind: 'and',
    filter: { statId: 'pseudo.pseudo_total_chaos_resistance', min: 25 },
  });

  // Emitting into buildTradePayload keeps Weighted Sum at stats[0], regular REQ in stats[1] (AND),
  // and Pseudo Res REQ constraint in stats[2] (weight)
  const combinedPayload = buildTradePayload({
    category: glovesCat,
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 0.719 }],
    requiredFilters: [{ statId: 'explicit.stat_3299347043', min: 100 }],
    extraStatGroups:
      eleFallbackConstraint && eleFallbackConstraint.kind === 'group'
        ? [eleFallbackConstraint.group]
        : [],
    minWeightSum: 85,
    filters: { ...DEFAULT_QUICK_FILTERS },
  });
  assert.equal(combinedPayload.query.stats.length, 3);
  assert.equal(combinedPayload.query.stats[0].type, 'weight');
  assert.equal(combinedPayload.query.stats[1].type, 'and');
  assert.equal(combinedPayload.query.stats[2].type, 'weight');
  assert.deepEqual(combinedPayload.query.stats[2].value, { min: 80 });

  // Case B: Native pseudo resistance stat exists -> emitted directly into AND group
  const nativePseudoStats = [
    ...starter.tradeStats,
    {
      id: 'pseudo.pseudo_total_elemental_resistance',
      text: '+#% total Elemental Resistance',
      type: 'pseudo',
    },
  ];
  const eleNativeConstraint = buildPseudoResistanceRequiredConstraint({
    pseudoKind: 'total_ele_res',
    reqMin: 95,
    tradeStats: nativePseudoStats,
  });
  assert.deepEqual(eleNativeConstraint, {
    kind: 'and',
    filter: { statId: 'pseudo.pseudo_total_elemental_resistance', min: 95 },
  });

  // Case C: Preset & JSON Backup persistence for required + reqMin + legacy normalization
  const normalizedSelected = normalizeSavedSelectedMods([
    { modId: 'mod_a', multiplier: 1.5, required: true, reqMin: '25' },
    { modId: 'mod_b', multiplier: 0, required: true, reqMin: '' },
    { modId: 'mod_c', multiplier: 1.0 },
  ]);
  assert.deepEqual(normalizedSelected, [
    { modId: 'mod_a', multiplier: 1.5, mode: 'req', required: true, reqMin: '25' },
    { modId: 'mod_b', multiplier: 0, mode: 'req', required: true },
    { modId: 'mod_c', multiplier: 1.0 },
  ]);

  const backup = createBackupPayload(
    [],
    [
      {
        id: 'preset-req-test',
        name: 'REQ Gloves',
        folderId: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        categoryId: 'armour.gloves',
        defenseSubtype: 'str',
        maxIlvl: 82,
        selectedMods: normalizedSelected,
        threshold: {
          targetMatchedMods: 4,
          targetPerfectionPct: 85,
          manualMinOverride: '',
          isMinCleared: false,
        },
        filters: { ...DEFAULT_QUICK_FILTERS, rarity: 'rare' },
        tradeUrl: 'https://www.pathofexile.com/trade2/search/poe2/Standard?q=%7B%7D',
      },
    ],
    { 'weapon.sceptre::spirit': { statId: 'explicit.stat_1423639565', statText: '#% increased Spirit' } }
  );

  const restored = parseBackupJson(JSON.stringify(backup));
  assert.deepEqual(restored.presets[0].selectedMods, normalizedSelected);
  assert.equal(restored.manualMappings['weapon.sceptre::spirit']?.statId, 'explicit.stat_1423639565');
});

test('Nested folder tree: legacy flat migration, recursive counts, indented select options, and backup round-trip', () => {
  // 1) Legacy flat folders (v1 without parentId/order/icon/color) migrate cleanly
  const legacyFlat = [
    { id: 'f-root-1', name: 'Endgame Upgrades', isExpanded: true, createdAt: '2026-01-01T00:00:00Z' },
    { id: 'f-root-2', name: 'Crafting Bases', isExpanded: false, createdAt: '2026-01-02T00:00:00Z' },
    // Orphaned parentId should auto-heal to root (null)
    { id: 'f-orphan', name: 'Orphaned', parentId: 'missing-id', isExpanded: true, createdAt: '2026-01-03T00:00:00Z' },
  ];
  const migrated = normalizeFolders(legacyFlat);
  assert.equal(migrated.length, 3);
  assert.equal(migrated[0].parentId, null);
  assert.equal(migrated[0].order, 0);
  assert.equal(migrated[0].icon, 'folder');
  assert.equal(migrated[0].color, 'slate');
  assert.equal(migrated[1].order, 1);
  assert.equal(migrated[1].isExpanded, false);
  assert.equal(migrated[2].parentId, null);
  assert.equal(migrated[2].order, 2);

  // 2) Multi-level hierarchy (4 levels deep) + recursive preset counts + indented select labels
  const tree: PresetFolder[] = normalizeFolders([
    { id: 'r1', name: 'Endgame Upgrades', parentId: null, order: 0, icon: 'crown', color: 'gold', isExpanded: true, createdAt: '2026-01-01T00:00:00Z' },
    { id: 'c1', name: 'Boots & Armour', parentId: 'r1', order: 0, icon: 'shield', color: 'crimson', isExpanded: true, createdAt: '2026-01-01T00:01:00Z' },
    { id: 'g1', name: 'Crafting', parentId: 'c1', order: 0, icon: 'hammer', color: 'amber', isExpanded: false, createdAt: '2026-01-01T00:02:00Z' },
    { id: 'gg1', name: 'ES Bases', parentId: 'g1', order: 0, icon: 'gem', color: 'sapphire', isExpanded: true, createdAt: '2026-01-01T00:03:00Z' },
    { id: 'r2', name: 'League Start', parentId: null, order: 1, icon: 'flame', color: 'emerald', isExpanded: true, createdAt: '2026-01-01T00:04:00Z' },
  ]);

  assert.equal(getFolderDepth('r1', tree), 1);
  assert.equal(getFolderDepth('c1', tree), 2);
  assert.equal(getFolderDepth('g1', tree), 3);
  assert.equal(getFolderDepth('gg1', tree), MAX_FOLDER_DEPTH);
  assert.equal(canCreateSubfolder('g1', tree), true);
  assert.equal(canCreateSubfolder('gg1', tree), false);

  const makePreset = (id: string, name: string, folderId: string | null, order: number): SavedPreset => ({
    id,
    name,
    folderId,
    order,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    categoryId: 'armour.gloves',
    defenseSubtype: 'str',
    maxIlvl: 82,
    selectedMods: [],
    threshold: { targetMatchedMods: 4, targetPerfectionPct: 85, manualMinOverride: '', isMinCleared: false },
    filters: { ...DEFAULT_QUICK_FILTERS },
    tradeUrl: 'https://www.pathofexile.com/trade2/search/poe2/Standard?q=%7B%7D',
  });

  const presets: SavedPreset[] = [
    makePreset('p1', 'Root Preset', 'r1', 0),
    makePreset('p2', 'Deep ES Gloves', 'gg1', 0),
    makePreset('p3', 'Mid Crafting Boots', 'g1', 0),
  ];

  const counts = getFolderPresetCounts(tree, presets);
  assert.deepEqual(counts.get('r1'), { direct: 1, nested: 2, total: 3 });
  assert.deepEqual(counts.get('c1'), { direct: 0, nested: 2, total: 2 });
  assert.deepEqual(counts.get('g1'), { direct: 1, nested: 1, total: 2 });
  assert.deepEqual(counts.get('gg1'), { direct: 1, nested: 0, total: 1 });
  assert.deepEqual(counts.get('r2'), { direct: 0, nested: 0, total: 0 });

  const flatSelect = flattenFoldersForSelect(tree);
  assert.deepEqual(
    flatSelect.map((o) => o.displayLabel),
    [
      'Endgame Upgrades',
      '\u00A0\u00A0↳ Boots & Armour',
      '\u00A0\u00A0\u00A0\u00A0↳ Crafting',
      '\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0↳ ES Bases',
      'League Start',
    ]
  );

  // 3) Export & Import .json preserves nested structure, icon, color, isExpanded, and preset order
  const backup = createBackupPayload(tree, presets, {});
  const imported = parseBackupJson(JSON.stringify(backup));
  assert.equal(imported.folders.find((f) => f.id === 'gg1')?.parentId, 'g1');
  assert.equal(imported.folders.find((f) => f.id === 'c1')?.icon, 'shield');
  assert.equal(imported.folders.find((f) => f.id === 'c1')?.color, 'crimson');
  assert.equal(imported.folders.find((f) => f.id === 'g1')?.isExpanded, false);

  // Backwards-compatible v1 backup import migrates flat folders without losing presets
  const v1Json = JSON.stringify({
    schemaVersion: 1,
    exportedAt: '2025-12-01T00:00:00Z',
    folders: [{ id: 'legacy-1', name: 'Old Folder', isExpanded: true, createdAt: '2025-12-01T00:00:00Z' }],
    presets: [makePreset('p-old', 'Old Gloves', 'legacy-1', 0)],
    manualMappings: {},
  });
  const importedV1 = parseBackupJson(v1Json);
  assert.equal(importedV1.folders[0].parentId, null);
  assert.equal(importedV1.folders[0].icon, 'folder');
  assert.equal(importedV1.folders[0].color, 'slate');
  assert.equal(importedV1.presets[0].folderId, 'legacy-1');
});

test('Folder & Preset DnD operations enforce cycle/depth protection, reorder accurately, and support safe folder delete strategies', () => {
  const initialFolders: PresetFolder[] = normalizeFolders([
    { id: 'a', name: 'A', parentId: null, order: 0, isExpanded: true, createdAt: '2026-01-01T00:00:00Z' },
    { id: 'a1', name: 'A1', parentId: 'a', order: 0, isExpanded: true, createdAt: '2026-01-01T00:01:00Z' },
    { id: 'a2', name: 'A2', parentId: 'a1', order: 0, isExpanded: true, createdAt: '2026-01-01T00:02:00Z' },
    { id: 'b', name: 'B', parentId: null, order: 1, isExpanded: false, createdAt: '2026-01-01T00:03:00Z' },
    { id: 'b1', name: 'B1', parentId: 'b', order: 0, isExpanded: true, createdAt: '2026-01-01T00:04:00Z' },
  ]);

  // Cycle protection: cannot drop 'a' into itself or descendants 'a1' / 'a2'
  assert.equal(canDropFolder(initialFolders, 'a', { type: 'inside', targetId: 'a' }), false);
  assert.equal(canDropFolder(initialFolders, 'a', { type: 'inside', targetId: 'a1' }), false);
  assert.equal(canDropFolder(initialFolders, 'a', { type: 'inside', targetId: 'a2' }), false);

  // Depth protection: 'b' has subtree height 2 ('b' -> 'b1'), 'a2' is at depth 3 -> 3 + 2 = 5 > 4 -> BLOCKED!
  assert.equal(canDropFolder(initialFolders, 'b', { type: 'inside', targetId: 'a2' }), false);
  // Leaf 'b1' (height 1) into 'a2' (depth 3) -> 3 + 1 = 4 <= 4 -> ALLOWED!
  assert.equal(canDropFolder(initialFolders, 'b1', { type: 'inside', targetId: 'a2' }), true);
  // 'b' (height 2) into 'a1' (depth 2) -> 2 + 2 = 4 <= 4 -> ALLOWED!
  assert.equal(canDropFolder(initialFolders, 'b', { type: 'inside', targetId: 'a1' }), true);

  // Nesting 'a2' inside collapsed 'b' auto-expands 'b'
  const nestedInB = moveFolder(initialFolders, 'a2', { type: 'inside', targetId: 'b' });
  assert.equal(nestedInB.find((f) => f.id === 'a2')?.parentId, 'b');
  assert.equal(nestedInB.find((f) => f.id === 'b')?.isExpanded, true);

  // Un-nesting 'a2' back to Root (top)
  const backToRoot = moveFolder(nestedInB, 'a2', { type: 'root-top' });
  assert.equal(backToRoot.find((f) => f.id === 'a2')?.parentId, null);
  assert.deepEqual(
    getChildFolders(null, backToRoot).map((f) => f.id),
    ['a2', 'a', 'b']
  );

  // Reordering sibling root folders: move 'a2' after 'b'
  const reorderedRoots = moveFolder(backToRoot, 'a2', { type: 'after', targetId: 'b' });
  assert.deepEqual(
    getChildFolders(null, reorderedRoots).map((f) => f.id),
    ['a', 'b', 'a2']
  );

  // Preset DnD: reorder within same folder and move across folders
  const makePreset = (id: string, folderId: string | null, order: number): SavedPreset => ({
    id,
    name: id,
    folderId,
    order,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    categoryId: 'armour.gloves',
    defenseSubtype: 'str',
    maxIlvl: 82,
    selectedMods: [],
    threshold: { targetMatchedMods: 4, targetPerfectionPct: 85, manualMinOverride: '', isMinCleared: false },
    filters: { ...DEFAULT_QUICK_FILTERS },
    tradeUrl: 'https://www.pathofexile.com/trade2/search/poe2/Standard?q=%7B%7D',
  });

  const initialPresets = [
    makePreset('p1', 'a', 0),
    makePreset('p2', 'a', 1),
    makePreset('p3', 'a', 2),
    makePreset('p4', 'b1', 0),
  ];

  const reorderedPresets = movePreset(initialPresets, initialFolders, 'p3', {
    type: 'before',
    targetPresetId: 'p1',
  });
  assert.deepEqual(
    getPresetsInFolder('a', reorderedPresets, initialFolders).map((p) => p.id),
    ['p3', 'p1', 'p2']
  );

  const movedCrossFolder = movePreset(reorderedPresets, initialFolders, 'p1', {
    type: 'folder',
    folderId: 'b1',
  });
  assert.deepEqual(
    getPresetsInFolder('b1', movedCrossFolder, initialFolders).map((p) => p.id),
    ['p4', 'p1']
  );
  assert.deepEqual(
    getPresetsInFolder('a', movedCrossFolder, initialFolders).map((p) => p.id),
    ['p3', 'p2']
  );

  // Delete folder strategy A: 'move-to-parent' preserves child folder & presets
  const movedUp = deleteFolderWithStrategy(initialFolders, initialPresets, 'b', 'move-to-parent');
  assert.equal(movedUp.folders.some((f) => f.id === 'b'), false);
  assert.equal(movedUp.folders.find((f) => f.id === 'b1')?.parentId, null);
  assert.equal(movedUp.presets.find((p) => p.id === 'p4')?.folderId, 'b1');

  const movedRootPresets = deleteFolderWithStrategy(initialFolders, initialPresets, 'a', 'move-to-parent');
  assert.equal(movedRootPresets.folders.find((f) => f.id === 'a1')?.parentId, null);
  assert.equal(movedRootPresets.presets.find((p) => p.id === 'p1')?.folderId, null);

  // Delete folder strategy B: 'delete-all' removes folder, all descendants, and contained presets
  const wiped = deleteFolderWithStrategy(initialFolders, initialPresets, 'b', 'delete-all');
  assert.equal(wiped.folders.some((f) => f.id === 'b' || f.id === 'b1'), false);
  assert.equal(wiped.presets.some((p) => p.id === 'p4'), false);
  assert.equal(wiped.presets.length, 3);
});

test('36. Initial editor defaults (ilvl 85, N=6, 80%, Online, Non-Unique, active challenge league) & legacy preset preservation', () => {
  assert.equal(DEFAULT_MAX_ILVL, 85);
  assert.equal(DEFAULT_THRESHOLD_SETTINGS.targetMatchedMods, 6);
  assert.equal(DEFAULT_THRESHOLD_SETTINGS.targetPerfectionPct, 80);
  assert.equal(DEFAULT_QUICK_FILTERS.status, 'available');
  assert.equal(DEFAULT_QUICK_FILTERS.currency, '');
  assert.equal(DEFAULT_QUICK_FILTERS.rarity, 'nonunique');
  assert.equal(DEFAULT_QUICK_FILTERS.league, DEFAULT_FALLBACK_LEAGUES[0]);

  // Existing saved presets retain their own saved status & rarity (including legacy presets with omitted rarity)
  const legacyNormalized = normalizeQuickTradeFilters({
    league: 'Standard',
    status: 'securable',
    maxPrice: '10',
    currency: 'divine',
  });
  assert.equal(legacyNormalized.status, 'securable');
  assert.equal(legacyNormalized.rarity, 'any');
  assert.equal(legacyNormalized.league, 'Standard');

  const explicitRareNormalized = normalizeQuickTradeFilters({
    league: 'Forbidden Rites',
    status: 'any',
    rarity: 'rare',
  });
  assert.equal(explicitRareNormalized.status, 'any');
  assert.equal(explicitRareNormalized.rarity, 'rare');
});

test('37. Duplicate Preset smart naming (lowest unused integer) and deep-clone placement', () => {
  const folders = normalizeFolders([
    { id: 'f1', name: 'Endgame', parentId: null, order: 0, isExpanded: true, createdAt: '2026-01-01T00:00:00Z' },
    { id: 'f2', name: 'Crafting', parentId: null, order: 1, isExpanded: true, createdAt: '2026-01-01T00:00:01Z' },
  ]);

  const makePreset = (id: string, name: string, folderId: string | null, order: number): SavedPreset => ({
    id,
    name,
    folderId,
    order,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    categoryId: 'armour.boots',
    defenseSubtype: 'str',
    maxIlvl: 85,
    selectedMods: [{ modId: 'm1', multiplier: 1.5, required: true, reqMin: '30' }],
    threshold: { targetMatchedMods: 6, targetPerfectionPct: 80, manualMinOverride: '', isMinCleared: false },
    filters: { ...DEFAULT_QUICK_FILTERS, maxPrice: '50' },
    tradeUrl: 'https://www.pathofexile.com/trade2/search/poe2/Forbidden%20Rites?q=%7B%7D',
  });

  const pBoots = makePreset('p-boots', 'Boots', 'f1', 0);
  const pOther = makePreset('p-other', 'Gloves', 'f1', 1);

  // "Boots" -> "Boots 1"
  assert.equal(suggestDuplicatePresetName('Boots', 'f1', [pBoots, pOther], folders), 'Boots 1');

  // Duplicate into same folder places clone directly after original ("Boots", "Boots 1", "Gloves")
  const dup1 = duplicatePresetInList([pBoots, pOther], folders, 'p-boots', 'Boots 1', 'f1', 'p-boots-1');
  assert.ok(dup1.duplicated);
  assert.equal(dup1.duplicated!.id, 'p-boots-1');
  assert.deepEqual(
    getPresetsInFolder('f1', dup1.presets, folders).map((p) => p.name),
    ['Boots', 'Boots 1', 'Gloves']
  );

  // Deep clone isolation: mutating duplicate's nested arrays/objects must not mutate original
  dup1.duplicated!.selectedMods[0].multiplier = 9.9;
  dup1.duplicated!.filters.maxPrice = '999';
  assert.equal(pBoots.selectedMods[0].multiplier, 1.5);
  assert.equal(pBoots.filters.maxPrice, '50');

  // When "Boots 1" exists (or when duplicating "Boots 1"), proposes "Boots 2"
  assert.equal(suggestDuplicatePresetName('Boots', 'f1', dup1.presets, folders), 'Boots 2');
  assert.equal(suggestDuplicatePresetName('Boots 1', 'f1', dup1.presets, folders), 'Boots 2');

  // Gap-filling: if "Boots 2" exists but "Boots 1" does not, lowest unused integer is "Boots 1"
  const pBoots2 = makePreset('p-boots-2', 'Boots 2', 'f1', 1);
  assert.equal(suggestDuplicatePresetName('Boots 2', 'f1', [pBoots, pBoots2], folders), 'Boots 1');

  // Duplicate across folders appends to destination folder cleanly
  const dupCross = duplicatePresetInList(dup1.presets, folders, 'p-boots-1', 'Boots 2', 'f2', 'p-boots-2');
  assert.deepEqual(
    getPresetsInFolder('f2', dupCross.presets, folders).map((p) => p.name),
    ['Boots 2']
  );
  assert.equal(getPresetsInFolder('f1', dupCross.presets, folders).length, 3);
});

test('38. Dynamic PoE 2 trade league parsing, SSF filtering, sorting, custom leagues, and Trade URL league substitution', () => {
  // 1. Official PoE API format with SSF + out-of-order entries + startAt timestamps
  const officialApiSample = [
    { id: 'Standard', realm: 'poe2' },
    { id: 'Hardcore', realm: 'poe2' },
    { id: 'SSF Standard', realm: 'poe2', rules: [{ id: 'NoParty', name: 'Solo Self-Found' }] },
    { id: 'HC Dawn of the Hunt', realm: 'poe2', startAt: '2025-04-04T19:00:00Z' },
    { id: 'Dawn of the Hunt', realm: 'poe2', startAt: '2025-04-04T19:00:00Z' },
    { id: 'SSF Forbidden Rites', realm: 'poe2' },
    { id: 'HC Forbidden Rites', realm: 'poe2', startAt: '2026-08-29T19:00:00Z' },
    { id: 'Forbidden Rites', realm: 'poe2', startAt: '2026-08-29T19:00:00Z' },
  ];
  const parsedOfficial = parseLeaguesPayload(officialApiSample);
  assert.deepEqual(parsedOfficial, [
    'Forbidden Rites',
    'HC Forbidden Rites',
    'Dawn of the Hunt',
    'HC Dawn of the Hunt',
    'Standard',
    'Hardcore',
  ]);
  assert.equal(pickDefaultLeague(parsedOfficial), 'Forbidden Rites');

  // 2. Official Trade API /api/trade2/data/leagues format (filters to realm === 'poe2' and strips SSF)
  const tradeApiSample = JSON.stringify({
    result: [
      { id: 'Standard', realm: 'pc', text: 'Standard' },
      { id: 'Standard', realm: 'poe2', text: 'Standard' },
      { id: 'Hardcore', realm: 'poe2', text: 'Hardcore' },
      { id: 'Rise of the Abyssal', realm: 'poe2', text: 'Rise of the Abyssal' },
      { id: 'HC Rise of the Abyssal', realm: 'poe2', text: 'HC Rise of the Abyssal' },
      { id: 'SSF Rise of the Abyssal', realm: 'poe2', text: 'SSF Rise of the Abyssal' },
    ],
  });
  const parsedTradeApi = parseLeaguesPayload(tradeApiSample);
  assert.deepEqual(parsedTradeApi, [
    'Rise of the Abyssal',
    'HC Rise of the Abyssal',
    'Standard',
    'Hardcore',
  ]);

  // 3. poe2scout format (array of objects with `value` or plain strings)
  const scoutParsed = parseLeaguesPayload([
    { value: 'Standard' },
    { value: 'Fate of the Vaal' },
    { value: 'HC Fate of the Vaal' },
    { value: 'SSF Fate of the Vaal' },
    { value: 'Hardcore' },
  ]);
  assert.deepEqual(scoutParsed, [
    'Fate of the Vaal',
    'HC Fate of the Vaal',
    'Standard',
    'Hardcore',
  ]);

  // 4. Fallback to Standard when no challenge league exists
  assert.equal(pickDefaultLeague(sortTradeLeagues([{ name: 'Hardcore' }, { name: 'Standard' }])), 'Standard');

  // 5. Custom league adds to top & newer challenge league auto-switches on fetch update
  let state = {
    fetchedLeagues: ['Dawn of the Hunt', 'HC Dawn of the Hunt', 'Standard', 'Hardcore'],
    customLeagues: [] as string[],
    lastDetectedChallenge: 'Dawn of the Hunt' as string | null,
    updatedAt: null as string | null,
  };
  state = addCustomLeagueToState(state, 'Private Guild League');
  const dropdownWithCustom = buildLeagueDropdownOptions(state.fetchedLeagues, state.customLeagues);
  assert.equal(dropdownWithCustom[0], 'Private Guild League');

  // Same challenge league fetched -> preserves user's manual selection ('Standard')
  const sameRes = applyFetchedLeagues(state, 'Standard', [
    'Dawn of the Hunt',
    'HC Dawn of the Hunt',
    'Standard',
    'Hardcore',
  ]);
  assert.equal(sameRes.nextSelectedLeague, 'Standard');
  assert.equal(sameRes.switchedToNewChallenge, false);

  // Newer challenge league detected -> automatically switches to newest active challenge league
  const newerRes = applyFetchedLeagues(state, 'Standard', [
    'Forbidden Rites',
    'HC Forbidden Rites',
    'Standard',
    'Hardcore',
  ]);
  assert.equal(newerRes.nextSelectedLeague, 'Forbidden Rites');
  assert.equal(newerRes.switchedToNewChallenge, true);

  // 6. Dynamic Trade URL league substitution preserves ?q=... payload cleanly
  const savedUrl =
    'https://www.pathofexile.com/trade2/search/poe2/Standard?q=%7B%22query%22%3A%7B%22status%22%3A%7B%22option%22%3A%22online%22%7D%7D%7D';
  const updatedUrl = replaceTradeUrlLeague(savedUrl, 'Forbidden Rites');
  assert.equal(
    updatedUrl,
    'https://www.pathofexile.com/trade2/search/poe2/Forbidden%20Rites?q=%7B%22query%22%3A%7B%22status%22%3A%7B%22option%22%3A%22online%22%7D%7D%7D'
  );
});

test('Release 1.0: 7-day stale database detector, Example Endgame Boots preset, and cross-DB semantic resolution', () => {
  const nowMs = Date.parse('2026-12-15T12:00:00.000Z');
  // 6 days old -> fresh
  assert.equal(isDatabaseStale('2026-12-09T12:00:01.000Z', nowMs), false);
  // Exactly 7 days old -> fresh
  assert.equal(isDatabaseStale('2026-12-08T12:00:00.000Z', nowMs), false);
  // 7 days + 1 minute old -> stale
  assert.equal(isDatabaseStale('2026-12-08T11:59:00.000Z', nowMs), true);
  // Null / invalid -> false
  assert.equal(isDatabaseStale(null, nowMs), false);
  assert.equal(isDatabaseStale('not-a-date', nowMs), false);

  // Example: Endgame Boots preset structure & starter/RePoE portability
  const preset = createExampleBootsPreset('folder-endgame-upgrades', 'Standard');
  assert.equal(preset.name, 'Example: Endgame Boots');
  assert.equal(preset.categoryId, 'armour.boots');
  assert.equal(preset.maxIlvl, 85);
  assert.equal(preset.filters.rarity, 'nonunique');
  assert.equal(preset.filters.status, 'available');
  assert.equal(preset.threshold.targetMatchedMods, 6);
  assert.equal(preset.threshold.targetPerfectionPct, 80);
  assert.equal(preset.selectedMods.length, 3);
  assert.equal(preset.selectedMods[0].required, true);
  assert.equal(preset.selectedMods[0].reqMin, '25');
  assert.ok(preset.tradeUrl.includes('https://www.pathofexile.com/trade2/search/poe2/Standard?q='));

  // Resolve against Starter Demo Boots mods (including injected pseudo resistance rows)
  const starter = createStarterDatabase();
  const starterBoots = starter.modsByCategory['armour.boots'];
  assert.ok(Array.isArray(starterBoots) && starterBoots.length > 0);
  const pseudoBoots = buildPseudoResistanceMods({
    categoryId: 'armour.boots',
    categoryMods: starterBoots,
    maxIlvl: 85,
    tradeStats: starter.tradeStats,
  });
  const combinedStarterBoots = [...pseudoBoots, ...starterBoots];

  const resolvedOnStarter = resolveSelectedModsForCategory(
    preset.selectedMods,
    combinedStarterBoots,
    {}
  );
  assert.equal(resolvedOnStarter.length, 3);
  assert.equal(resolvedOnStarter[0].modId, 'starter::armour.boots::movement_speed');
  assert.equal(resolvedOnStarter[0].required, true);
  assert.equal(resolvedOnStarter[0].reqMin, '25');
  assert.equal(resolvedOnStarter[1].modId, 'starter::armour.boots::max_life');
  assert.equal(resolvedOnStarter[2].modId, 'armour.boots::pseudo::total_ele_res');

  // Resolve against simulated Full RePoE Boots mods (different mod IDs, same Trade stat IDs)
  const repoeLikeBoots: ModDefinition[] = [
    ...pseudoBoots,
    {
      ...starterBoots[0],
      id: 'armour.boots::MovementVelocity::prefix::base',
      tradeStatId: 'explicit.stat_2250533757',
    },
    {
      ...starterBoots[1],
      id: 'armour.boots::IncreasedLife::prefix::base',
      tradeStatId: 'explicit.stat_3299347043',
    },
  ];
  const resolvedOnRepoe = resolveSelectedModsForCategory(
    preset.selectedMods,
    repoeLikeBoots,
    {}
  );
  assert.equal(resolvedOnRepoe[0].modId, 'armour.boots::MovementVelocity::prefix::base');
  assert.equal(resolvedOnRepoe[1].modId, 'armour.boots::IncreasedLife::prefix::base');
  assert.equal(resolvedOnRepoe[2].modId, 'armour.boots::pseudo::total_ele_res');
});

test('Release 1.0: Share Setup URL hash (#s=...) encode/decode round-trip and malformed hash safety', () => {
  const starter = createStarterDatabase();
  const bootsMods = starter.modsByCategory['armour.boots'];
  const pseudoBoots = buildPseudoResistanceMods({
    categoryId: 'armour.boots',
    categoryMods: bootsMods,
    maxIlvl: 85,
    tradeStats: starter.tradeStats,
  });
  const allBoots = [...pseudoBoots, ...bootsMods];
  const byId = new Map(allBoots.map((m) => [m.id, m]));

  const hash = encodeSharedSetupToHash({
    categoryId: 'armour.boots',
    defenseSubtype: 'dex_int',
    maxIlvl: 82,
    selectedMods: [
      {
        modId: 'starter::armour.boots::movement_speed',
        multiplier: 1.5,
        required: true,
        reqMin: '30',
      },
      {
        modId: 'armour.boots::pseudo::total_ele_res',
        multiplier: 1.0,
        required: false,
        reqMin: '',
      },
    ],
    categoryModById: byId,
    manualMappings: {},
    threshold: {
      targetMatchedMods: 5,
      targetPerfectionPct: 85,
      manualMinOverride: '410',
      isMinCleared: false,
    },
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      league: 'Standard',
      status: 'online',
      rarity: 'rare',
      maxPrice: '15',
      currency: 'divine',
      minEnergyShield: '120',
      openSuffix: true,
    },
  });

  assert.ok(hash.startsWith(SHARE_HASH_PREFIX));
  assert.ok(!hash.includes('+') && !hash.includes('/') && !hash.slice(3).includes('='));

  const decoded = decodeSharedSetupFromHash(hash);
  assert.ok(decoded);
  assert.equal(decoded!.categoryId, 'armour.boots');
  assert.equal(decoded!.defenseSubtype, 'dex_int');
  assert.equal(decoded!.maxIlvl, 82);
  assert.equal(decoded!.selectedMods.length, 2);
  assert.equal(decoded!.selectedMods[0].required, true);
  assert.equal(decoded!.selectedMods[0].reqMin, '30');
  assert.equal(decoded!.selectedMods[0].multiplier, 1.5);
  assert.equal(decoded!.selectedMods[0].tradeStatId, 'explicit.stat_2250533757');
  assert.equal(decoded!.threshold.targetMatchedMods, 5);
  assert.equal(decoded!.threshold.targetPerfectionPct, 85);
  assert.equal(decoded!.threshold.manualMinOverride, '410');
  assert.equal(decoded!.filters.rarity, 'rare');
  assert.equal(decoded!.filters.maxPrice, '15');
  assert.equal(decoded!.filters.currency, 'divine');
  assert.equal(decoded!.filters.minEnergyShield, '120');
  assert.equal(decoded!.filters.openSuffix, true);

  // Malformed / irrelevant hashes return null cleanly without throwing
  assert.equal(decodeSharedSetupFromHash(''), null);
  assert.equal(decodeSharedSetupFromHash('#other=123'), null);
  assert.equal(decodeSharedSetupFromHash('#s=not-valid-base64!!!'), null);
});

test('Release 1.0: Single-folder subtree export and collision-safe Merge backup import', () => {
  const existingFolders: PresetFolder[] = normalizeFolders([
    {
      id: 'f-root',
      name: 'Endgame Upgrades',
      parentId: null,
      order: 0,
      icon: 'crown',
      color: 'gold',
      isExpanded: true,
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'f-sub',
      name: 'Armour',
      parentId: 'f-root',
      order: 0,
      icon: 'shield',
      color: 'sapphire',
      isExpanded: true,
      createdAt: '2026-01-01T00:01:00Z',
    },
    {
      id: 'f-other',
      name: 'Weapons',
      parentId: null,
      order: 1,
      icon: 'sword',
      color: 'crimson',
      isExpanded: true,
      createdAt: '2026-01-01T00:02:00Z',
    },
  ]);

  const makePreset = (id: string, name: string, folderId: string | null): SavedPreset => ({
    id,
    name,
    folderId,
    order: 0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    categoryId: 'armour.boots',
    defenseSubtype: 'all',
    maxIlvl: 85,
    selectedMods: [],
    threshold: { ...DEFAULT_THRESHOLD_SETTINGS },
    filters: { ...DEFAULT_QUICK_FILTERS },
    tradeUrl: 'https://www.pathofexile.com/trade2/search/poe2/Standard?q=%7B%7D',
  });

  const existingPresets: SavedPreset[] = [
    makePreset('p-1', 'Boots Root', 'f-root'),
    makePreset('p-2', 'ES Gloves', 'f-sub'),
    makePreset('p-3', 'Phys Bow', 'f-other'),
  ];

  // 1. Export single folder subtree ('f-root' -> includes 'f-root', 'f-sub', 'p-1', 'p-2'; excludes 'f-other', 'p-3')
  const subtree = extractFolderSubtreeForExport('f-root', existingFolders, existingPresets);
  assert.ok(subtree);
  assert.equal(subtree!.rootFolder.id, 'f-root');
  assert.equal(subtree!.rootFolder.parentId, null);
  assert.deepEqual(
    subtree!.folders.map((f) => f.id).sort(),
    ['f-root', 'f-sub']
  );
  assert.deepEqual(
    subtree!.presets.map((p) => p.id).sort(),
    ['p-1', 'p-2']
  );

  // Also exporting a nested subfolder ('f-sub') promotes it to root (parentId: null) in the export file
  const nestedExport = extractFolderSubtreeForExport('f-sub', existingFolders, existingPresets);
  assert.ok(nestedExport);
  assert.equal(nestedExport!.folders.length, 1);
  assert.equal(nestedExport!.folders[0].parentId, null);
  assert.equal(nestedExport!.presets.length, 1);
  assert.equal(nestedExport!.presets[0].id, 'p-2');

  // 2. Merge an imported backup that has COLLIDING IDs ('f-root', 'f-sub', 'p-1', 'p-2')
  // into existing workspace: must preserve all existing items AND create collision-safe fresh IDs
  // while keeping imported child folder parentId and preset folderIds wired accurately!
  const importedBackup = createBackupPayload(
    subtree!.folders,
    subtree!.presets,
    { modA: { statId: 'explicit.stat_new', statText: 'New Stat' } },
    [
      {
        id: 'cm-1',
        categoryId: 'armour.boots',
        tradeStatId: 'explicit.stat_custom',
        tradeStatText: 'Custom Stat',
        affixType: 'prefix',
        isRangeMod: false,
        maxRoll: 50,
        createdAt: '2026-01-01T00:00:00Z',
      },
    ],
    { modX: 99 }
  );

  const merged = mergeImportedBackup(
    {
      folders: existingFolders,
      presets: existingPresets,
      manualMappings: { modA: { statId: 'explicit.stat_existing', statText: 'Existing Wins' } },
      customMods: [],
      vmaxOverrides: { modX: 77 },
    },
    importedBackup,
    'test'
  );

  assert.equal(merged.addedFolderCount, 2);
  assert.equal(merged.addedPresetCount, 2);
  assert.equal(merged.folders.length, 5);
  assert.equal(merged.presets.length, 5);

  // All IDs must be strictly unique
  assert.equal(new Set(merged.folders.map((f) => f.id)).size, 5);
  assert.equal(new Set(merged.presets.map((p) => p.id)).size, 5);

  // Imported root & child maintain parent-child linkage under new IDs
  const importedRoot = merged.folders.find((f) => f.id !== 'f-root' && f.name === 'Endgame Upgrades')!;
  const importedSub = merged.folders.find((f) => f.id !== 'f-sub' && f.name === 'Armour')!;
  assert.ok(importedRoot && importedSub);
  assert.equal(importedRoot.parentId, null);
  assert.equal(importedSub.parentId, importedRoot.id);

  // Imported presets point to the newly remapped imported folder IDs
  const importedP1 = merged.presets.find((p) => p.id !== 'p-1' && p.name === 'Boots Root')!;
  const importedP2 = merged.presets.find((p) => p.id !== 'p-2' && p.name === 'ES Gloves')!;
  assert.equal(importedP1.folderId, importedRoot.id);
  assert.equal(importedP2.folderId, importedSub.id);

  // Existing mappings & Vmax overrides are preserved over colliding imported keys; new custom mods added
  assert.equal(merged.manualMappings.modA.statId, 'explicit.stat_existing');
  assert.equal(merged.vmaxOverrides.modX, 77);
  assert.equal(merged.customMods.length, 1);
});

test('PoE 2 Leagues Fix: /api/leagues.js proxy filtering, prefix stripping, exclusions, and HTTP headers', async () => {
  const sampleTradePayload = {
    result: [
      { id: 'Covens', realm: 'pc', text: 'Covens' },
      { id: 'Ruthless', realm: 'pc', text: 'Ruthless' },
      { id: 'PoE2 - Forbidden Rites', realm: 'poe2', text: 'PoE2 - Forbidden Rites' },
      { id: 'HC Forbidden Rites', realm: 'poe2', text: 'HC Forbidden Rites' },
      { id: 'SSF Forbidden Rites', realm: 'poe2', text: 'SSF Forbidden Rites' },
      { id: 'Solo Self-Found Runes of Aldur', realm: 'poe2', text: 'Solo Self-Found Runes of Aldur' },
      { id: 'Ruthless Forbidden Rites', realm: 'poe2', text: 'Ruthless Forbidden Rites' },
      { id: 'PoE2 Runes of Aldur', realm: 'poe2', text: 'PoE2 Runes of Aldur' },
      { id: 'HC Runes of Aldur', realm: 'poe2', text: 'HC Runes of Aldur' },
      { id: 'Standard', realm: 'poe2', text: 'Standard' },
      { id: 'Hardcore', realm: 'poe2', text: 'Hardcore' },
    ],
  };

  const extracted = extractPoe2LeaguesFromTradePayload(sampleTradePayload);
  assert.deepEqual(extracted, [
    'Forbidden Rites',
    'HC Forbidden Rites',
    'Runes of Aldur',
    'HC Runes of Aldur',
    'Standard',
    'Hardcore',
  ]);

  // Test serverless handler GET + Cache-Control + 405 on POST
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedUserAgent = '';

  const makeMockRes = () => {
    const headers: Record<string, string> = {};
    let statusCode = 200;
    let body: unknown = null;
    return {
      headers,
      get statusCode() {
        return statusCode;
      },
      get body() {
        return body;
      },
      setHeader(k: string, v: string) {
        headers[k.toLowerCase()] = v;
      },
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        body = payload;
        return this;
      },
    };
  };

  try {
    // 1. Primary: poe.ninja PoE 2 index-state (appends Standard & Hardcore when omitted)
    const samplePoeNinjaPayload = {
      economyLeagues: [
        { name: 'Forbidden Rites', displayName: 'PoE2 - Forbidden Rites' },
        { name: 'HC Forbidden Rites', displayName: 'HC Forbidden Rites' },
        { name: 'SSF Forbidden Rites', displayName: 'SSF Forbidden Rites' },
        { name: 'Runes of Aldur', displayName: 'Runes of Aldur' },
        { name: 'HC Runes of Aldur', displayName: 'HC Runes of Aldur' },
      ],
    };

    assert.deepEqual(extractPoe2LeaguesFromPoeNinjaPayload(samplePoeNinjaPayload), [
      'Forbidden Rites',
      'HC Forbidden Rites',
      'Runes of Aldur',
      'HC Runes of Aldur',
      'Standard',
      'Hardcore',
    ]);

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      const hdrs = init?.headers as Record<string, string> | undefined;
      capturedUserAgent = hdrs?.['User-Agent'] ?? '';
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json; charset=utf-8' }),
        json: async () => samplePoeNinjaPayload,
      } as unknown as Response;
    }) as typeof fetch;

    const postRes = makeMockRes();
    await leaguesProxyHandler({ method: 'POST' }, postRes);
    assert.equal(postRes.statusCode, 405);

    const getRes = makeMockRes();
    await leaguesProxyHandler({ method: 'GET' }, getRes);
    assert.equal(getRes.statusCode, 200);
    assert.equal(capturedUrl, 'https://poe.ninja/poe2/api/data/index-state');
    assert.equal(capturedUserAgent, 'ExileWeight/1.0 (+https://exileweight.vercel.app)');
    assert.equal(
      getRes.headers['cache-control'],
      'public, s-maxage=3600, stale-while-revalidate=86400'
    );
    assert.deepEqual(getRes.body, {
      leagues: [
        'Forbidden Rites',
        'HC Forbidden Rites',
        'Runes of Aldur',
        'HC Runes of Aldur',
        'Standard',
        'Hardcore',
      ],
      source: 'poe.ninja',
    });

    // 2. Secondary fallback: poe.ninja down -> falls back to official PoE 2 Trade API with OAuth UA
    const proxyUrls: string[] = [];
    let officialUa = '';
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      proxyUrls.push(url);
      if (url.includes('poe.ninja')) {
        return {
          ok: false,
          status: 503,
          headers: new Headers({ 'content-type': 'application/json' }),
        } as unknown as Response;
      }
      const hdrs = init?.headers as Record<string, string> | undefined;
      officialUa = hdrs?.['User-Agent'] ?? '';
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => sampleTradePayload,
      } as unknown as Response;
    }) as typeof fetch;

    const fallbackRes = makeMockRes();
    await leaguesProxyHandler({ method: 'GET' }, fallbackRes);
    assert.equal(fallbackRes.statusCode, 200);
    assert.deepEqual(proxyUrls, [
      'https://poe.ninja/poe2/api/data/index-state',
      'https://www.pathofexile.com/api/trade2/data/leagues',
    ]);
    assert.equal(officialUa, 'OAuth exileweight/1.0 (contact: github.com/regis9k/ExileWeight)');
    assert.deepEqual(fallbackRes.body, {
      leagues: [
        'Forbidden Rites',
        'HC Forbidden Rites',
        'Runes of Aldur',
        'HC Runes of Aldur',
        'Standard',
        'Hardcore',
      ],
      source: 'official',
    });

    // 3. All upstreams fail -> 502 with structured diagnostic details (no poe2scout called)
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('poe.ninja')) {
        return {
          ok: false,
          status: 503,
          headers: new Headers({ 'content-type': 'application/json' }),
        } as unknown as Response;
      }
      return {
        ok: false,
        status: 403,
        headers: new Headers({ 'content-type': 'text/html' }),
      } as unknown as Response;
    }) as typeof fetch;

    const failRes = makeMockRes();
    await leaguesProxyHandler({ method: 'GET' }, failRes);
    assert.equal(failRes.statusCode, 502);
    assert.deepEqual(failRes.body, {
      error: 'Upstream league sources unavailable',
      details: ['poe.ninja: HTTP 503', 'official: HTTP 403 (HTML/blocked)'],
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('PoE 2 Leagues Fix: fetch order (/api/leagues -> poe.ninja), PoE 1 poison rejection, Softcore default, and localStorage auto-purge', async () => {
  // 1. Default fallback list matches exact required order
  assert.deepEqual(DEFAULT_FALLBACK_LEAGUES, [
    'Forbidden Rites',
    'HC Forbidden Rites',
    'Runes of Aldur',
    'HC Runes of Aldur',
    'Standard',
    'Hardcore',
  ]);

  // 2. pickDefaultLeague ALWAYS picks first Softcore challenge league, falling back to Standard (never HC challenge)
  assert.equal(
    pickDefaultLeague(['HC Forbidden Rites', 'Forbidden Rites', 'Standard', 'Hardcore']),
    'Forbidden Rites'
  );
  assert.equal(pickDefaultLeague(['HC Forbidden Rites', 'Standard', 'Hardcore']), 'Standard');
  assert.equal(pickDefaultLeague(['HC Forbidden Rites', 'Hardcore']), 'Standard');
  assert.equal(pickNewestChallengeLeague(['HC Forbidden Rites', 'Hardcore']), null);

  // 3. PoE 1 poison detection catches Ruthless / Covens before filtering
  assert.equal(containsPoe1Poison([{ id: 'Covens' }, { id: 'Ruthless' }, { id: 'Standard' }]), true);
  assert.equal(containsPoe1Poison({ leagues: ['Forbidden Rites', 'Standard'] }), false);

  // 4. fetchActivePoe2Leagues calls /api/leagues cleanly, handles Vite non-JSON preview response
  //    without triggering browser CORS errors, and rejects PoE 1 payloads
  const originalFetch = globalThis.fetch;
  try {
    const calledUrls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      calledUrls.push(url);
      // Simulate Vite dev server returning JS/HTML for /api/leagues
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'text/javascript; charset=utf-8' }),
        json: async () => {
          throw new SyntaxError('Unexpected token c');
        },
      } as unknown as Response;
    }) as typeof fetch;

    const previewRes = await fetchActivePoe2Leagues();
    assert.deepEqual(calledUrls, [VERCEL_LEAGUES_PROXY_URL]);
    assert.equal(previewRes.leagues, null);
    assert.equal(previewRes.proxyUnavailable, true);
    assert.equal(previewRes.warning, LEAGUE_REFRESH_UNAVAILABLE_MESSAGE);

    // Poisoned response on /api/leagues containing Ruthless/Covens is rejected
    calledUrls.length = 0;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calledUrls.push(String(input));
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ leagues: ['Covens', 'Ruthless', 'Standard'] }),
      } as unknown as Response;
    }) as typeof fetch;

    const poisonRejectedRes = await fetchActivePoe2Leagues();
    assert.deepEqual(calledUrls, [VERCEL_LEAGUES_PROXY_URL]);
    assert.equal(poisonRejectedRes.leagues, null);
    assert.ok(poisonRejectedRes.diagnosticDetail?.includes('non-PoE 2'));

    // Also verify parseLeaguesPayload supports poe.ninja economyLeagues format directly
    const parsedNinja = parseLeaguesPayload({
      economyLeagues: [
        { displayName: 'PoE2 - Forbidden Rites' },
        { displayName: 'HC Forbidden Rites' },
        { displayName: 'Runes of Aldur' },
        { displayName: 'HC Runes of Aldur' },
        { displayName: 'SSF Forbidden Rites' },
      ],
    });
    assert.deepEqual(parsedNinja, [
      'Forbidden Rites',
      'HC Forbidden Rites',
      'Runes of Aldur',
      'HC Runes of Aldur',
      'Standard',
      'Hardcore',
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 5. One-time auto-purge of poisoned localStorage cache (Ruthless / Covens)
  const memoryStorage = new Map<string, string>();
  const originalLocalStorage = (globalThis as unknown as { localStorage?: Storage }).localStorage;
  try {
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      get length() {
        return memoryStorage.size;
      },
      clear() {
        memoryStorage.clear();
      },
      getItem(key: string) {
        return memoryStorage.has(key) ? memoryStorage.get(key)! : null;
      },
      key(index: number) {
        return Array.from(memoryStorage.keys())[index] ?? null;
      },
      removeItem(key: string) {
        memoryStorage.delete(key);
      },
      setItem(key: string, value: string) {
        memoryStorage.set(key, String(value));
      },
    };

    memoryStorage.set(
      'exileweight_leagues_state_v1',
      JSON.stringify({
        fetchedLeagues: ['Ruthless', 'Covens', 'HC Covens', 'Standard', 'Hardcore'],
        customLeagues: ['My Guild League', 'Ruthless Custom'],
        lastDetectedChallenge: 'Ruthless',
        updatedAt: '2026-10-01T00:00:00Z',
      })
    );
    memoryStorage.set('exileweight_league_v1', 'Ruthless');

    const cleanedState = loadLeagueState();
    assert.deepEqual(cleanedState.fetchedLeagues, [...DEFAULT_FALLBACK_LEAGUES]);
    assert.deepEqual(cleanedState.customLeagues, ['My Guild League']);
    assert.equal(cleanedState.lastDetectedChallenge, 'Forbidden Rites');
    assert.equal(cleanedState.updatedAt, null);

    const initialLeague = loadInitialSelectedLeague(cleanedState);
    assert.equal(initialLeague, 'Forbidden Rites');
    assert.equal(memoryStorage.get('exileweight_league_v1'), 'Forbidden Rites');

    // Also test case where leagues state was fine, but legacy active league was "Covens"
    memoryStorage.set('exileweight_league_v1', 'Covens');
    const recoveredFromCovens = loadInitialSelectedLeague(cleanedState);
    assert.equal(recoveredFromCovens, 'Forbidden Rites');
    assert.equal(memoryStorage.get('exileweight_league_v1'), 'Forbidden Rites');
  } finally {
    if (originalLocalStorage === undefined) {
      delete (globalThis as unknown as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as unknown as { localStorage: Storage }).localStorage = originalLocalStorage;
    }
  }
});

test('Clean Refresh UX feedback, technical diagnostic logging, and APP_VERSION 1.001 tooltip', async () => {
  const originalFetch = globalThis.fetch;
  try {
    // 1. /api/leagues returns 200 with source: "poe.ninja" -> sourceLabel is "poe.ninja"
    globalThis.fetch = (async () =>
      ({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          leagues: ['Forbidden Rites', 'Standard', 'Hardcore'],
          source: 'poe.ninja',
        }),
      }) as unknown as Response) as typeof fetch;

    const okNinja = await fetchActivePoe2Leagues();
    assert.equal(okNinja.sourceLabel, 'poe.ninja');
    assert.equal(okNinja.warning, null);

    // 2. /api/leagues returns 502 JSON error -> clean short user-facing warning + technical diagnosticDetail
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      if (String(input) === VERCEL_LEAGUES_PROXY_URL) {
        return {
          ok: false,
          status: 502,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            error: 'Upstream league sources unavailable',
            details: ['poe.ninja: HTTP 503', 'official: HTTP 403 (HTML/blocked)'],
          }),
        } as unknown as Response;
      }
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;

    const err502 = await fetchActivePoe2Leagues();
    assert.equal(err502.leagues, null);
    assert.equal(err502.warning, LEAGUE_REFRESH_UNAVAILABLE_MESSAGE);
    assert.ok(err502.diagnosticDetail?.includes('poe.ninja: HTTP 503'));
    assert.ok(err502.diagnosticDetail?.includes('official: HTTP 403'));
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 3. APP_VERSION bumped to 1.044 and footer hover tooltip formatting
  assert.equal(APP_VERSION, '1.046');
  assert.equal(
    formatVersionTooltip('1.006', '2026-12-05T18:05:00.000Z', 'a1b2c3d'),
    'ExileWeight v1.006 · Build: 2026-12-05 18:05 UTC · a1b2c3d'
  );
});

test('4-tier RePoE-keyed stat resolution: all 21 verified mappings including local_block_chance_+% (0 ambiguous), pool prefix swapping, EE2 (Local) signal, and deduplicated Audit', () => {
  // Verify all 21 built-in dictionary entries (including Shields & Bucklers local_block_chance_+%)
  assert.equal(VERIFIED_REPOE_TRADE_MAP['local_physical_damage_reduction_rating_+%'], 'stat_1062208444');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['physical_damage_reduction_rating_+%'], 'stat_2866361420');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['local_spirit_+%'], 'stat_3984865854');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['spirit_+%'], 'stat_1416406066');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['local_accuracy_rating'], 'stat_691932474');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['accuracy_rating'], 'stat_803737631');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['local_attack_speed_+%'], 'stat_210067635');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['attack_speed_+%'], 'stat_681332047');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['local_base_physical_damage_reduction_rating'], 'stat_3484657501');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['base_physical_damage_reduction_rating'], 'stat_809229260');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['local_base_evasion_rating'], 'stat_53045048');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['base_evasion_rating'], 'stat_2144192055');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['local_evasion_rating_+%'], 'stat_124859000');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['evasion_rating_+%'], 'stat_2106365538');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['local_energy_shield'], 'stat_4052037485');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['base_maximum_energy_shield'], 'stat_3489782002');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['additional_all_attributes'], 'stat_1379411836');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['base_item_found_rarity_+%'], 'stat_3917489142');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['base_spirit_from_equipment'], 'stat_3981240776');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['local_block_chance_+%'], 'stat_2481353198');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['block_chance_+%'], 'stat_4147897060');

  // Build realistic EE2 stats.ndjson payload (matching real PoE 2 candidate ordering!)
  const ndjson = [
    JSON.stringify({
      ref: '#% increased Armour',
      matchers: [{ string: '#% increased Armour' }],
      trade: {
        ids: {
          explicit: ['explicit.stat_1062208444', 'explicit.stat_2866361420'],
          desecrated: ['desecrated.stat_1062208444', 'desecrated.stat_2866361420'],
          implicit: ['implicit.stat_1062208444', 'implicit.stat_2866361420'],
          fractured: ['fractured.stat_1062208444', 'fractured.stat_2866361420'],
        },
      },
    }),
    JSON.stringify({
      ref: '#% increased Armour and Energy Shield',
      matchers: [{ string: '#% increased Armour and Energy Shield' }],
      trade: { ids: { explicit: ['explicit.stat_3321629045'] } },
    }),
    JSON.stringify({
      ref: '+# to Spirit',
      matchers: [{ string: '+# to Spirit' }],
      trade: {
        ids: {
          explicit: ['explicit.stat_1111111111', 'explicit.stat_3981240776'],
          desecrated: ['desecrated.stat_1111111111', 'desecrated.stat_3981240776'],
        },
      },
    }),
    JSON.stringify({
      ref: '#% increased Evasion Rating',
      matchers: [{ string: '#% increased Evasion Rating' }],
      trade: {
        ids: {
          explicit: ['explicit.stat_124859000', 'explicit.stat_2106365538'],
          desecrated: ['desecrated.stat_124859000', 'desecrated.stat_2106365538'],
        },
      },
    }),
    JSON.stringify({
      ref: '#% increased Attack Speed',
      matchers: [{ string: '#% increased Attack Speed' }],
      trade: {
        ids: {
          explicit: ['explicit.stat_210067635', 'explicit.stat_681332047'],
        },
      },
    }),
    JSON.stringify({
      ref: '#% increased Block chance',
      matchers: [{ string: '#% increased Block chance' }],
      trade: {
        ids: {
          explicit: ['explicit.stat_2481353198', 'explicit.stat_4147897060'],
          desecrated: ['desecrated.stat_2481353198', 'desecrated.stat_4147897060'],
        },
      },
    }),
    JSON.stringify({
      ref: '#% increased Critical Hit Chance (Local)',
      matchers: [{ string: '#% increased Critical Hit Chance' }],
      trade: { ids: { explicit: ['explicit.stat_crit_local'] } },
    }),
    JSON.stringify({
      ref: '#% increased Critical Hit Chance',
      matchers: [{ string: '#% increased Critical Hit Chance' }],
      trade: { ids: { explicit: ['explicit.stat_crit_global'] } },
    }),
    JSON.stringify({
      ref: '#% increased Future Test Stat',
      matchers: [{ string: '#% increased Future Test Stat' }],
      trade: {
        ids: {
          explicit: ['explicit.stat_9000001', 'explicit.stat_9000002'],
          desecrated: ['desecrated.stat_9000001', 'desecrated.stat_9000002'],
        },
      },
    }),
  ].join('\n');

  const parsed = parseTradeStatsJson(ndjson);
  const index = buildStatLookupIndex(parsed.entries);

  // Confirm raw EE2 `ref` preserved on all entries
  assert.equal(index.byId.get('explicit.stat_1062208444')?.ref, '#% increased Armour');
  assert.equal(index.byId.get('explicit.stat_crit_local')?.ref, '#% increased Critical Hit Chance (Local)');

  const glovesArmour: ModDefinition = {
    id: 'armour.gloves::DefencesPercent::prefix::base',
    group: 'DefencesPercent',
    categoryId: 'armour.gloves',
    text: '#% increased Armour',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    statIds: ['local_physical_damage_reduction_rating_+%'],
    tiers: [{ id: 'T1', name: 'T1', tierNumber: 1, requiredLevel: 72, values: [{ min: 80, max: 100 }] }],
  };
  const chestArmourLifeHybrid: ModDefinition = {
    id: 'armour.chest::BaseLocalDefencesAndLife::prefix::base',
    group: 'BaseLocalDefencesAndLife',
    categoryId: 'armour.chest',
    text: '#% increased Armour / +# to maximum Life',
    statTexts: ['#% increased Armour', '+# to maximum Life'],
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isHybrid: true,
    isLocal: true,
    statIds: ['local_physical_damage_reduction_rating_+%', 'base_maximum_life'],
    tiers: [
      {
        id: 'T1',
        name: 'T1',
        tierNumber: 1,
        requiredLevel: 75,
        values: [
          { min: 35, max: 45 },
          { min: 30, max: 40 },
        ],
      },
    ],
  };
  const desecratedArmour: ModDefinition = {
    id: 'armour.chest::DesecratedArmour::prefix::desecrated',
    group: 'DesecratedArmour',
    categoryId: 'armour.chest',
    text: '#% increased Armour',
    affixType: 'prefix',
    pool: 'desecrated',
    isRangeMod: false,
    isLocal: true,
    statIds: ['local_physical_damage_reduction_rating_+%'],
    tiers: [{ id: 'T1', name: 'T1', tierNumber: 1, requiredLevel: 75, values: [{ min: 50, max: 70 }] }],
  };
  const corruptedArmour: ModDefinition = {
    ...glovesArmour,
    id: 'armour.gloves::CorruptedArmour::implicit::corrupted',
    affixType: 'implicit',
    pool: 'corrupted',
  };
  const fracturedArmour: ModDefinition = {
    ...glovesArmour,
    id: 'armour.gloves::FracturedArmour::prefix::special',
    pool: 'special',
    poolLabel: 'Fractured',
  };
  const amuletGlobalArmour: ModDefinition = {
    id: 'accessory.amulet::GlobalArmour::prefix::base',
    group: 'GlobalArmour',
    categoryId: 'accessory.amulet',
    text: '#% increased Armour',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['physical_damage_reduction_rating_+%'],
    tiers: [{ id: 'T1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 20, max: 30 }] }],
  };
  const chestSpirit: ModDefinition = {
    id: 'armour.chest::Spirit::prefix::base',
    group: 'Spirit',
    categoryId: 'armour.chest',
    text: '+# to Spirit',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['base_spirit_from_equipment'],
    tiers: [{ id: 'T1', name: 'T1', tierNumber: 1, requiredLevel: 75, values: [{ min: 51, max: 60 }] }],
  };
  const glovesGlobalAs: ModDefinition = {
    id: 'armour.gloves::GlobalAS::suffix::base',
    group: 'GlobalAS',
    categoryId: 'armour.gloves',
    text: '#% increased Attack Speed',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['attack_speed_+%'],
    tiers: [{ id: 'T1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 10, max: 14 }] }],
  };
  const amuletGlobalEvasion: ModDefinition = {
    id: 'accessory.amulet::GlobalEvasion::prefix::base',
    group: 'GlobalEvasion',
    categoryId: 'accessory.amulet',
    text: '#% increased Evasion Rating',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['evasion_rating_+%'],
    tiers: [{ id: 'T1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 25, max: 35 }] }],
  };
  const shieldLocalBlock: ModDefinition = {
    id: 'armour.shield::LocalBlock::prefix::base',
    group: 'LocalBlock',
    categoryId: 'armour.shield',
    text: '#% increased Block chance',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    statIds: ['local_block_chance_+%'],
    tiers: [{ id: 'T1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 20, max: 25 }] }],
  };
  const bucklerLocalBlock: ModDefinition = {
    ...shieldLocalBlock,
    id: 'armour.buckler::LocalBlock::prefix::base',
    categoryId: 'armour.buckler',
  };
  const desecratedLocalBlock: ModDefinition = {
    ...shieldLocalBlock,
    id: 'armour.shield::LocalBlock::prefix::desecrated',
    pool: 'desecrated',
  };
  const globalBlock: ModDefinition = {
    id: 'accessory.amulet::GlobalBlock::suffix::base',
    group: 'GlobalBlock',
    categoryId: 'accessory.amulet',
    text: '#% increased Block chance',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['block_chance_+%'],
    tiers: [{ id: 'T1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 10, max: 15 }] }],
  };
  const combinedArmourEs: ModDefinition = {
    id: 'armour.chest::ArmourES::prefix::base',
    group: 'ArmourES',
    categoryId: 'armour.chest',
    text: '#% increased Armour and Energy Shield',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isHybrid: false,
    isLocal: true,
    statIds: ['local_physical_damage_reduction_rating_+%', 'local_energy_shield_+%'],
    tiers: [{ id: 'T1', name: 'T1', tierNumber: 1, requiredLevel: 75, values: [{ min: 80, max: 100 }] }],
  };

  // Tier 2 Verified Map resolves Armour, Spirit, Attack Speed, Evasion, AND Shield/Buckler/Global Block Chance — hiding `2 IDs`!
  const resGlovesArmour = resolveModTradeStat(glovesArmour, index, {});
  assert.equal(resGlovesArmour.statId, 'explicit.stat_1062208444');
  assert.equal(resGlovesArmour.resolutionTier, 'verified_map');
  assert.equal(resGlovesArmour.isAmbiguousUnverified, false);

  const resHybridArmour = resolveModTradeStat(chestArmourLifeHybrid, index, {});
  assert.equal(resHybridArmour.statId, 'explicit.stat_1062208444');
  assert.equal(resHybridArmour.resolutionTier, 'verified_map');
  assert.equal(resHybridArmour.isAmbiguousUnverified, false);

  assert.equal(resolveModTradeStat(desecratedArmour, index, {}).statId, 'desecrated.stat_1062208444');
  assert.equal(resolveModTradeStat(corruptedArmour, index, {}).statId, 'implicit.stat_1062208444');
  assert.equal(resolveModTradeStat(fracturedArmour, index, {}).statId, 'fractured.stat_1062208444');
  assert.equal(resolveModTradeStat(amuletGlobalArmour, index, {}).statId, 'explicit.stat_2866361420');
  assert.equal(resolveModTradeStat(chestSpirit, index, {}).statId, 'explicit.stat_3981240776');
  assert.equal(resolveModTradeStat(glovesGlobalAs, index, {}).statId, 'explicit.stat_681332047');
  assert.equal(resolveModTradeStat(amuletGlobalEvasion, index, {}).statId, 'explicit.stat_2106365538');

  const resShieldBlock = resolveModTradeStat(shieldLocalBlock, index, {});
  assert.equal(resShieldBlock.statId, 'explicit.stat_2481353198');
  assert.equal(resShieldBlock.resolutionTier, 'verified_map');
  assert.equal(resShieldBlock.isAmbiguousUnverified, false);

  const resBucklerBlock = resolveModTradeStat(bucklerLocalBlock, index, {});
  assert.equal(resBucklerBlock.statId, 'explicit.stat_2481353198');
  assert.equal(resBucklerBlock.resolutionTier, 'verified_map');
  assert.equal(resBucklerBlock.isAmbiguousUnverified, false);

  const resDesecratedBlock = resolveModTradeStat(desecratedLocalBlock, index, {});
  assert.equal(resDesecratedBlock.statId, 'desecrated.stat_2481353198');
  assert.equal(resDesecratedBlock.resolutionTier, 'verified_map');
  assert.equal(resDesecratedBlock.isAmbiguousUnverified, false);

  const resGlobalBlock = resolveModTradeStat(globalBlock, index, {});
  assert.equal(resGlobalBlock.statId, 'explicit.stat_4147897060');
  assert.equal(resGlobalBlock.resolutionTier, 'verified_map');
  assert.equal(resGlobalBlock.isAmbiguousUnverified, false);

  // Combined single-line multi-stat mod (`Armour and Energy Shield`) must NOT be hijacked by `local_physical_damage_reduction_rating_+%`
  assert.equal(
    getPrimaryRepoeStatKey(combinedArmourEs),
    'local_energy_shield_+%+local_physical_damage_reduction_rating_+%'
  );
  const resCombined = resolveModTradeStat(combinedArmourEs, index, {});
  assert.equal(resCombined.statId, 'explicit.stat_3321629045');
  assert.equal(resCombined.resolutionTier, 'unique');
  assert.equal(resCombined.isAmbiguousUnverified, false);

  // Tier 3 EE2 `(Local)` signal disambiguates unverified local vs global mods and hides `2 IDs` badge
  const weaponLocalCrit: ModDefinition = {
    id: 'weapon.bow::LocalCrit::suffix::base',
    group: 'LocalCrit',
    categoryId: 'weapon.bow',
    text: '#% increased Critical Hit Chance',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    statIds: ['local_unverified_crit_test_+%'],
    tiers: [{ id: 'T1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 25, max: 35 }] }],
  };
  const amuletGlobalCrit: ModDefinition = {
    id: 'accessory.amulet::GlobalCrit::suffix::base',
    group: 'GlobalCrit',
    categoryId: 'accessory.amulet',
    text: '#% increased Critical Hit Chance',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['global_unverified_crit_test_+%'],
    tiers: [{ id: 'T1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 25, max: 35 }] }],
  };
  assert.equal(resolveModTradeStat(weaponLocalCrit, index, {}).statId, 'explicit.stat_crit_local');
  assert.equal(resolveModTradeStat(weaponLocalCrit, index, {}).resolutionTier, 'ee2_local_hint');
  assert.equal(resolveModTradeStat(amuletGlobalCrit, index, {}).statId, 'explicit.stat_crit_global');
  assert.equal(resolveModTradeStat(amuletGlobalCrit, index, {}).resolutionTier, 'ee2_local_hint');

  // With all real PoE 2 stats verified (including local_block_chance_+%), audit returns 0 ambiguous!
  const zeroAudit = buildUnverifiedAmbiguousAudit(
    {
      'armour.gloves': [glovesArmour, glovesGlobalAs],
      'armour.chest': [chestArmourLifeHybrid, desecratedArmour, combinedArmourEs, chestSpirit],
      'armour.shield': [shieldLocalBlock, desecratedLocalBlock],
      'armour.buckler': [bucklerLocalBlock],
      'weapon.bow': [weaponLocalCrit],
      'accessory.amulet': [amuletGlobalArmour, amuletGlobalEvasion, amuletGlobalCrit, globalBlock],
    },
    index,
    {}
  );
  assert.equal(zeroAudit.length, 0);

  // Tier 4 Safe fallback on a synthetic future unverified stat defaults safely to candidate #1 and populates Audit
  const futureLocal1: ModDefinition = {
    id: 'armour.shield::FutureStat::prefix::base',
    group: 'FutureStat',
    categoryId: 'armour.shield',
    text: '#% increased Future Test Stat',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    statIds: ['local_future_test_stat_+%'],
    tiers: [{ id: 'T1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 10, max: 20 }] }],
  };
  const futureLocal2: ModDefinition = {
    ...futureLocal1,
    id: 'armour.buckler::FutureStat::prefix::base',
    categoryId: 'armour.buckler',
  };
  const futureDesecrated: ModDefinition = {
    ...futureLocal1,
    id: 'armour.shield::FutureStat::prefix::desecrated',
    pool: 'desecrated',
  };
  const resUnverified = resolveModTradeStat(futureLocal1, index, {});
  assert.equal(resUnverified.statId, 'explicit.stat_9000001');
  assert.equal(resUnverified.resolutionTier, 'unverified_ambiguous');
  assert.equal(resUnverified.isAmbiguousUnverified, true);

  const auditBeforeOverride = buildUnverifiedAmbiguousAudit(
    {
      'armour.shield': [shieldLocalBlock, futureLocal1, futureDesecrated],
      'armour.buckler': [bucklerLocalBlock, futureLocal2],
    },
    index,
    {}
  );
  assert.equal(auditBeforeOverride.length, 1);
  assert.equal(auditBeforeOverride[0].repoeStatId, 'local_future_test_stat_+%');
  assert.deepEqual(auditBeforeOverride[0].categories, ['armour.buckler', 'armour.shield']);
  assert.ok(
    formatAmbiguousAuditText(auditBeforeOverride).includes(
      'explicit.stat_9000001 | ref: #% increased Future Test Stat'
    )
  );

  // Tier 1 RePoE-keyed override fixes all categories & pools and clears the Audit list to 0
  const repoeOverride = {
    [getRepoeManualMappingKey('local_future_test_stat_+%')]: {
      statId: 'explicit.stat_9000002',
      statText: '#% increased Future Test Stat',
    },
  };
  assert.equal(resolveModTradeStat(futureLocal1, index, repoeOverride).statId, 'explicit.stat_9000002');
  assert.equal(resolveModTradeStat(futureDesecrated, index, repoeOverride).statId, 'desecrated.stat_9000002');
  assert.equal(
    buildUnverifiedAmbiguousAudit(
      {
        'armour.shield': [futureLocal1, futureDesecrated],
        'armour.buckler': [futureLocal2],
      },
      index,
      repoeOverride
    ).length,
    0
  );
});

test('Reset All Stat ID Overrides clears both repoe:: and legacy mod.id overrides, re-applies VERIFIED_REPOE_TRADE_MAP, and strictly preserves folders, presets, custom mods & league', () => {
  const originalLocalStorage = (globalThis as unknown as { localStorage?: Storage }).localStorage;
  const memoryStorage = new Map<string, string>();
  try {
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      get length() {
        return memoryStorage.size;
      },
      clear() {
        memoryStorage.clear();
      },
      getItem(key: string) {
        return memoryStorage.has(key) ? memoryStorage.get(key)! : null;
      },
      key(index: number) {
        return Array.from(memoryStorage.keys())[index] ?? null;
      },
      removeItem(key: string) {
        memoryStorage.delete(key);
      },
      setItem(key: string, value: string) {
        memoryStorage.set(key, String(value));
      },
    };

    // Populate folders, presets, custom mods, league, AND both repoe:: + legacy mod.id overrides
    saveFolders([
      {
        id: 'f-root',
        name: 'League Start',
        parentId: null,
        order: 0,
        icon: 'shield',
        color: 'amber',
        isExpanded: true,
        createdAt: '2026-12-05T00:00:00Z',
      },
      {
        id: 'f-sub',
        name: 'Shields',
        parentId: 'f-root',
        order: 0,
        icon: 'sword',
        color: 'emerald',
        isExpanded: true,
        createdAt: '2026-12-05T00:00:00Z',
      },
    ]);
    const examplePreset = createExampleBootsPreset('f-sub', 'Forbidden Rites');
    savePresets([examplePreset]);
    saveCustomMods([
      {
        id: 'custom-1',
        categoryId: 'armour.shield',
        affixType: 'prefix',
        tradeStatId: 'explicit.stat_2481353198',
        tradeStatText: '#% increased Block chance',
        isRangeMod: false,
        maxRoll: 25,
        createdAt: '2026-12-05T00:00:00Z',
      },
    ]);
    saveLeague('Forbidden Rites');
    saveManualMappings({
      [getRepoeManualMappingKey('local_block_chance_+%')]: {
        statId: 'explicit.stat_4147897060',
        statText: '#% increased Block chance',
      },
      'armour.chest::Spirit::prefix::base': {
        statId: 'explicit.stat_1111111111',
        statText: '+# to Spirit',
      },
    });
    assert.equal(Object.keys(loadManualMappings()).length, 2);

    // Clear all manual stat_id overrides
    clearAllManualMappings();
    assert.deepEqual(loadManualMappings(), {});

    // Strictly verify folders, presets, custom mods, and league were untouched!
    const foldersAfter = loadFolders();
    assert.equal(foldersAfter.length, 2);
    assert.equal(foldersAfter[1].parentId, 'f-root');
    assert.equal(foldersAfter[1].color, 'emerald');
    assert.equal(loadPresets().length, 1);
    assert.equal(loadPresets()[0].id, examplePreset.id);
    assert.equal(loadCustomMods().length, 1);
    assert.equal(memoryStorage.get('exileweight_league_v1'), 'Forbidden Rites');

    // Re-applying factory mappings restores VERIFIED_REPOE_TRADE_MAP immediately
    const tradeStats = [
      { id: 'explicit.stat_2481353198', text: '#% increased Block chance', type: 'explicit' },
      { id: 'explicit.stat_4147897060', text: '#% increased Block chance', type: 'explicit' },
      { id: 'explicit.stat_1111111111', text: '+# to Spirit', type: 'explicit' },
      { id: 'explicit.stat_3981240776', text: '+# to Spirit', type: 'explicit' },
    ];
    const modsByCategory: Record<string, ModDefinition[]> = {
      'armour.shield': [
        {
          id: 'armour.shield::LocalBlock::prefix::base',
          group: 'LocalBlock',
          categoryId: 'armour.shield',
          text: '#% increased Block chance',
          affixType: 'prefix',
          pool: 'base',
          isRangeMod: false,
          isLocal: true,
          statIds: ['local_block_chance_+%'],
          tradeStatId: 'explicit.stat_4147897060', // previously overridden wrong ID
          tiers: [{ id: 'T1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 20, max: 25 }] }],
        },
      ],
      'armour.chest': [
        {
          id: 'armour.chest::Spirit::prefix::base',
          group: 'Spirit',
          categoryId: 'armour.chest',
          text: '+# to Spirit',
          affixType: 'prefix',
          pool: 'base',
          isRangeMod: false,
          isLocal: false,
          statIds: ['base_spirit_from_equipment'],
          tradeStatId: 'explicit.stat_1111111111', // previously overridden wrong ID
          tiers: [{ id: 'T1', name: 'T1', tierNumber: 1, requiredLevel: 75, values: [{ min: 51, max: 60 }] }],
        },
      ],
    };

    const remapped = remapAllCategoryMods(modsByCategory, tradeStats, {});
    assert.equal(remapped.modsByCategory['armour.shield'][0].tradeStatId, 'explicit.stat_2481353198');
    assert.equal(remapped.modsByCategory['armour.chest'][0].tradeStatId, 'explicit.stat_3981240776');
  } finally {
    if (originalLocalStorage === undefined) {
      delete (globalThis as unknown as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as unknown as { localStorage: Storage }).localStorage = originalLocalStorage;
    }
  }
});

test('Requirements (Max) filters: 80% affix rule Max ilvl derivation, req_filters payload emission without type_filters.ilvl, legacy defaults, and backup/share round-trips', () => {
  // 1. Character level -> Max ilvl 80% affix rule math: floor((5 * L + 4) / 4), clamped to [1, 85]
  assert.equal(deriveMaxIlvlFromCharLevel('1'), 2);
  assert.equal(deriveMaxIlvlFromCharLevel('30'), 38); // floor(0.8 * 38) = 30, floor(0.8 * 39) = 31
  assert.equal(deriveMaxIlvlFromCharLevel('50'), 63); // floor(0.8 * 63) = 50
  assert.equal(deriveMaxIlvlFromCharLevel('68'), 85); // floor(344 / 4) = 86 -> clamped to 85
  assert.equal(deriveMaxIlvlFromCharLevel('80'), 85);
  assert.equal(deriveMaxIlvlFromCharLevel('100'), 85);
  assert.equal(deriveMaxIlvlFromCharLevel(''), null);
  assert.equal(deriveMaxIlvlFromCharLevel('0'), null);
  assert.equal(deriveMaxIlvlFromCharLevel('-5'), null);
  assert.equal(deriveMaxIlvlFromCharLevel('30.5'), null);
  assert.equal(deriveMaxIlvlFromCharLevel('101'), null);
  assert.equal(deriveMaxIlvlFromCharLevel('abc'), null);
  assert.equal(parsePositiveIntFilter('120'), 120);
  assert.equal(parsePositiveIntFilter('0'), null);

  const bootsCat = POE2_CATEGORIES.find((c) => c.id === 'armour.boots')!;

  // 2. When all 4 requirement inputs are empty, req_filters is completely omitted
  const emptyReqPayload = buildTradePayload({
    category: bootsCat,
    weightedFilters: [{ statId: 'explicit.stat_2250533757', weight: 2.857 }],
    minWeightSum: 80,
    filters: DEFAULT_QUICK_FILTERS,
  });
  assert.equal(emptyReqPayload.query.filters.req_filters, undefined);
  assert.equal('req_filters' in emptyReqPayload.query.filters, false);
  assert.equal('ilvl' in emptyReqPayload.query.filters.type_filters.filters, false);

  // 3. Single Max Lvl emits req_filters.filters.lvl.max and NEVER adds ilvl to type_filters
  const lvlOnlyPayload = buildTradePayload({
    category: bootsCat,
    weightedFilters: [{ statId: 'explicit.stat_2250533757', weight: 2.857 }],
    minWeightSum: 80,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      maxReqLvl: '30',
    },
  });
  assert.deepEqual(lvlOnlyPayload.query.filters.req_filters, {
    filters: {
      lvl: { max: 30 },
    },
  });
  assert.equal('ilvl' in lvlOnlyPayload.query.filters.type_filters.filters, false);

  // 4. All 4 requirement filters emit exact max objects; invalid/zero values are ignored
  const allReqPayload = buildTradePayload({
    category: bootsCat,
    weightedFilters: [{ statId: 'explicit.stat_2250533757', weight: 2.857 }],
    minWeightSum: 80,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      maxReqLvl: '45',
      maxReqStr: '55',
      maxReqDex: '40',
      maxReqInt: '65',
    },
  });
  assert.deepEqual(allReqPayload.query.filters.req_filters, {
    filters: {
      lvl: { max: 45 },
      str: { max: 55 },
      dex: { max: 40 },
      int: { max: 65 },
    },
  });

  const invalidReqPayload = buildTradePayload({
    category: bootsCat,
    weightedFilters: [{ statId: 'explicit.stat_2250533757', weight: 2.857 }],
    minWeightSum: 80,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      maxReqLvl: '0',
      maxReqStr: '-10',
      maxReqDex: '12.5',
      maxReqInt: '',
    },
  });
  assert.equal(invalidReqPayload.query.filters.req_filters, undefined);

  // 5. Legacy preset migration defaults missing maxReq* fields to ''
  const legacyNormalized = normalizeQuickTradeFilters({
    league: 'Standard',
    status: 'online',
    rarity: 'rare',
  });
  assert.equal(legacyNormalized.maxReqLvl, '');
  assert.equal(legacyNormalized.maxReqStr, '');
  assert.equal(legacyNormalized.maxReqDex, '');
  assert.equal(legacyNormalized.maxReqInt, '');

  // 6. Backup JSON export/import preserves maxReq* filters on SavedPresets
  const examplePreset = createExampleBootsPreset(undefined, 'Standard');
  const levelingPreset = {
    ...examplePreset,
    maxIlvl: 38,
    filters: {
      ...examplePreset.filters,
      maxReqLvl: '30',
      maxReqStr: '42',
      maxReqDex: '35',
      maxReqInt: '28',
    },
  };
  const backup = createBackupPayload([], [levelingPreset], {});
  const reparsed = parseBackupJson(JSON.stringify(backup));
  assert.equal(reparsed.presets[0].maxIlvl, 38);
  assert.equal(reparsed.presets[0].filters.maxReqLvl, '30');
  assert.equal(reparsed.presets[0].filters.maxReqStr, '42');
  assert.equal(reparsed.presets[0].filters.maxReqDex, '35');
  assert.equal(reparsed.presets[0].filters.maxReqInt, '28');

  // 7. Share Setup Link (#s=...) round-trip preserves maxReq* filters and omits them when empty
  const starterDb = createStarterDatabase();
  const bootsMods = starterDb.modsByCategory['armour.boots'] ?? [];
  const modById = new Map(bootsMods.map((m) => [m.id, m]));
  const hashWithReqs = encodeSharedSetupToHash({
    categoryId: 'armour.boots',
    defenseSubtype: 'str',
    maxIlvl: 38,
    selectedMods: bootsMods[0] ? [{ modId: bootsMods[0].id, multiplier: 1.0 }] : [],
    categoryModById: modById,
    manualMappings: {},
    threshold: DEFAULT_THRESHOLD_SETTINGS,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      maxReqLvl: '30',
      maxReqStr: '55',
      maxReqDex: '',
      maxReqInt: '40',
    },
  });
  const decodedWithReqs = decodeSharedSetupFromHash(hashWithReqs);
  assert.ok(decodedWithReqs);
  assert.equal(decodedWithReqs!.maxIlvl, 38);
  assert.equal(decodedWithReqs!.filters.maxReqLvl, '30');
  assert.equal(decodedWithReqs!.filters.maxReqStr, '55');
  assert.equal(decodedWithReqs!.filters.maxReqDex, '');
  assert.equal(decodedWithReqs!.filters.maxReqInt, '40');
});

test('Base Type indexing from RePoE base_items, progression sorting, defense filtering, Min Sockets (rune_sockets), migration check, and persistence round-trips', () => {
  // 1. RePoE base_items extraction: strict released filtering, dedup by name, defense subtype, progression sort
  const extracted = extractCategoryBaseItems({
    'Metadata/Items/Armours/BodyArmours/BodyStr3': {
      name: 'Expert Steel Plate',
      item_class: 'Body Armour',
      domain: 'item',
      release_state: 'released',
      drop_level: 65,
      tags: ['body_armour', 'str_armour', 'armour'],
      properties: { armour: { min: 230, max: 260 } },
    },
    'Metadata/Items/Armours/BodyArmours/BodyStr1': {
      name: 'Rusted Cuirass',
      item_class: 'Body Armour',
      domain: 'item',
      release_state: 'released',
      drop_level: 1,
      tags: ['body_armour', 'str_armour', 'armour'],
      properties: { armour: 35 },
    },
    'Metadata/Items/Armours/BodyArmours/BodyStr1Higher': {
      name: 'Fur Plate',
      item_class: 'Body Armour',
      domain: 'item',
      release_state: 'released',
      drop_level: 1,
      tags: ['body_armour', 'str_armour', 'armour'],
      properties: { armour: 48 },
    },
    'Metadata/Items/Armours/BodyArmours/BodyHybridDexInt': {
      name: 'Expert Waxed Jacket',
      item_class: 'Body Armour',
      domain: 'item',
      release_state: 'released',
      drop_level: 52,
      tags: ['body_armour', 'dex_int_armour', 'armour'],
      properties: { evasion: 110, energy_shield: 45 },
    },
    'Metadata/Items/Armours/BodyArmours/BodyStr3Duplicate': {
      name: 'Expert Steel Plate',
      item_class: 'Body Armour',
      domain: 'item',
      release_state: 'released',
      drop_level: 65,
      tags: ['body_armour', 'str_armour', 'armour'],
      properties: { armour: 200 },
    },
    'Metadata/Items/Armours/BodyArmours/UnreleasedBody': {
      name: 'Ghostly Plate',
      item_class: 'Body Armour',
      domain: 'item',
      release_state: 'unreleased',
      drop_level: 70,
      tags: ['body_armour', 'str_armour', 'armour'],
      properties: { armour: 400 },
    },
    'Metadata/Items/Armours/BodyArmours/UniqueOnlyBody': {
      name: 'Unique-Only Plate',
      item_class: 'Body Armour',
      domain: 'item',
      release_state: 'unique_only',
      drop_level: 60,
      tags: ['body_armour', 'str_armour', 'armour'],
      properties: { armour: 300 },
    },
    'Metadata/Items/Armours/BodyArmours/QuestBody': {
      name: 'Quest Relic Armour',
      item_class: 'Body Armour',
      domain: 'item',
      release_state: 'released',
      drop_level: 10,
      tags: ['body_armour', 'quest_item'],
      properties: { armour: 50 },
    },
    'Metadata/Items/Armours/BodyArmours/DntBody': {
      name: '[DNT] Test Armour',
      item_class: 'Body Armour',
      domain: 'item',
      release_state: 'released',
      drop_level: 10,
      tags: ['body_armour', 'str_armour'],
      properties: { armour: 50 },
    },
    'Metadata/Items/Weapons/OneHandWeapons/Sceptres/Sceptre1': {
      name: 'Rattling Sceptre',
      item_class: 'Sceptre',
      domain: 'item',
      release_state: 'released',
      drop_level: 1,
      tags: ['sceptre', 'weapon'],
      properties: { spirit: 100 },
    },
    'Metadata/Items/Weapons/TwoHandWeapons/Bows/BowHigh': {
      name: 'Expert Dualstring Bow',
      item_class: 'Bow',
      domain: 'item',
      release_state: 'released',
      drop_level: 78,
      tags: ['bow', 'weapon'],
      properties: { physical_damage_min: 50, physical_damage_max: 90, attack_time: 850 },
    },
    'Metadata/Items/Weapons/TwoHandWeapons/Bows/BowLow': {
      name: 'Crude Bow',
      item_class: 'Bow',
      domain: 'item',
      release_state: 'released',
      requirements: { level: 1 },
      tags: ['bow', 'weapon'],
      properties: { physical_damage_min: 6, physical_damage_max: 12, attack_time: 850 },
    },
    'Metadata/Items/Rings/RingRuby': {
      name: 'Ruby Ring',
      item_class: 'Ring',
      domain: 'item',
      release_state: 'released',
      drop_level: 8,
      tags: ['ring'],
    },
    'Metadata/Items/Rings/RingIron': {
      name: 'Iron Ring',
      item_class: 'Ring',
      domain: 'item',
      release_state: 'released',
      drop_level: 1,
      tags: ['ring'],
    },
  });

  const chestBases = extracted['armour.chest'] ?? [];
  // Excludes unreleased, unique_only, quest_item, [DNT], and deduplicates Expert Steel Plate (keeping higher 245 AR)
  assert.deepEqual(
    chestBases.map((b) => b.name),
    ['Rusted Cuirass', 'Fur Plate', 'Expert Waxed Jacket', 'Expert Steel Plate']
  );
  assert.equal(chestBases[0].summary, 'Lvl 1 · 35 AR');
  assert.equal(chestBases[2].defenseSubtype, 'dex_int');
  assert.equal(chestBases[2].summary, 'Lvl 52 · 110 EV / 45 ES');
  assert.equal(chestBases[3].sortPower, 245);
  assert.equal(chestBases[3].summary, 'Lvl 65 · 230-260 AR');

  const sceptreBases = extracted['weapon.sceptre'] ?? [];
  assert.equal(sceptreBases.length, 1);
  assert.equal(sceptreBases[0].summary, 'Lvl 1 · 100 Spirit');

  const bowBases = extracted['weapon.bow'] ?? [];
  assert.deepEqual(
    bowBases.map((b) => b.name),
    ['Crude Bow', 'Expert Dualstring Bow']
  );
  assert.equal(bowBases[1].summary, 'Lvl 78 · 50-90 dmg · 1.18 APS');

  const ringBases = extracted['accessory.ring'] ?? [];
  assert.deepEqual(
    ringBases.map((b) => b.name),
    ['Iron Ring', 'Ruby Ring']
  );
  assert.equal(ringBases[0].summary, 'Lvl 1');

  // 2. Defense Base filtering + option label formatting
  const chestCat = POE2_CATEGORIES.find((c) => c.id === 'armour.chest')!;
  const strChestBases = filterBaseItemsForCategory(chestBases, chestCat, 'str');
  assert.deepEqual(
    strChestBases.map((b) => b.name),
    ['Rusted Cuirass', 'Fur Plate', 'Expert Steel Plate']
  );
  const dexIntChestBases = filterBaseItemsForCategory(chestBases, chestCat, 'dex_int');
  assert.deepEqual(
    dexIntChestBases.map((b) => b.name),
    ['Expert Waxed Jacket']
  );
  const allChestBases = filterBaseItemsForCategory(chestBases, chestCat, 'all');
  assert.equal(allChestBases.length, 4);
  assert.equal(
    formatBaseTypeOptionLabel(chestBases[3], false),
    'Expert Steel Plate (Lvl 65 · 230-260 AR)'
  );
  assert.equal(
    formatBaseTypeOptionLabel(chestBases[2], true),
    'Expert Waxed Jacket [DEX/INT] (Lvl 52 · 110 EV / 45 ES)'
  );

  // 3. IndexedDB schema migration detector
  const starterDb = createStarterDatabase();
  assert.equal(databaseNeedsBaseTypesMigration(starterDb), false);
  assert.ok((starterDb.basesByCategory?.['armour.gloves']?.length ?? 0) > 0);
  const legacyRepoeDb = { ...starterDb, source: 'repoe' as const, basesByCategory: undefined };
  assert.equal(databaseNeedsBaseTypesMigration(legacyRepoeDb), true);
  const v1RepoeDb = { ...starterDb, version: 1, source: 'repoe' as const, basesByCategory: extracted };
  assert.equal(databaseNeedsBaseTypesMigration(v1RepoeDb), true);
  const migratedRepoeDb = {
    ...starterDb,
    version: CURRENT_REPOE_SCHEMA_VERSION,
    source: 'repoe' as const,
    basesByCategory: extracted,
  };
  assert.equal(databaseNeedsBaseTypesMigration(migratedRepoeDb), false);

  // 4. Socketable vs non-socketable categories & Trade Payload emission (`query.type` + `rune_sockets`)
  const glovesCat = POE2_CATEGORIES.find((c) => c.id === 'armour.gloves')!;
  const bowCat = POE2_CATEGORIES.find((c) => c.id === 'weapon.bow')!;
  const wandCat = POE2_CATEGORIES.find((c) => c.id === 'weapon.wand')!;
  const staffCat = POE2_CATEGORIES.find((c) => c.id === 'weapon.staff')!;
  const sceptreCat = POE2_CATEGORIES.find((c) => c.id === 'weapon.sceptre')!;
  const shieldCat = POE2_CATEGORIES.find((c) => c.id === 'armour.shield')!;
  const focusCat = POE2_CATEGORIES.find((c) => c.id === 'armour.focus')!;
  const ringCat = POE2_CATEGORIES.find((c) => c.id === 'accessory.ring')!;
  const amuletCat = POE2_CATEGORIES.find((c) => c.id === 'accessory.amulet')!;
  const beltCat = POE2_CATEGORIES.find((c) => c.id === 'accessory.belt')!;
  const quiverCat = POE2_CATEGORIES.find((c) => c.id === 'armour.quiver')!;

  for (const cat of [glovesCat, chestCat, shieldCat, focusCat, bowCat, wandCat, staffCat, sceptreCat]) {
    assert.equal(isSocketableCategory(cat), true, `${cat.id} should be socketable`);
  }
  for (const cat of [ringCat, amuletCat, beltCat, quiverCat]) {
    assert.equal(isSocketableCategory(cat), false, `${cat.id} should NOT be socketable`);
  }

  // Empty baseType & blank minSockets -> omits `type` and omits `equipment_filters`
  const blankPayload = buildTradePayload({
    category: glovesCat,
    baseType: '',
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 0.719 }],
    minWeightSum: 80,
    filters: { ...DEFAULT_QUICK_FILTERS, minSockets: '' },
  });
  assert.equal('type' in blankPayload.query, false);
  assert.equal(blankPayload.query.filters.equipment_filters, undefined);

  // Gloves with selected baseType + minSockets=2
  const glovesBaseSocketPayload = buildTradePayload({
    category: glovesCat,
    baseType: 'Expert Moulded Mitts',
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 0.719 }],
    minWeightSum: 80,
    filters: { ...DEFAULT_QUICK_FILTERS, minArmour: '150', minSockets: '2' },
  });
  assert.equal(glovesBaseSocketPayload.query.type, 'Expert Moulded Mitts');
  assert.deepEqual(glovesBaseSocketPayload.query.filters.equipment_filters, {
    filters: {
      ar: { min: 150 },
      rune_sockets: { min: 2 },
    },
  });

  // Wand (caster weapon) with minSockets=1 emits equipment_filters.filters.rune_sockets
  const wandSocketPayload = buildTradePayload({
    category: wandCat,
    baseType: 'Siphoning Wand',
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 1 }],
    minWeightSum: 80,
    filters: { ...DEFAULT_QUICK_FILTERS, minSockets: '1' },
  });
  assert.equal(wandSocketPayload.query.type, 'Siphoning Wand');
  assert.deepEqual(wandSocketPayload.query.filters.equipment_filters, {
    filters: {
      rune_sockets: { min: 1 },
    },
  });

  // Ring & Quiver ignore stale minSockets even if populated, while still emitting query.type
  const ringPayload = buildTradePayload({
    category: ringCat,
    baseType: 'Breach Ring',
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 1 }],
    minWeightSum: 80,
    filters: { ...DEFAULT_QUICK_FILTERS, minSockets: '2' },
  });
  assert.equal(ringPayload.query.type, 'Breach Ring');
  assert.equal(ringPayload.query.filters.equipment_filters, undefined);

  // Invalid minSockets (0, 7, negative, decimal) are safely ignored
  const invalidSocketPayload = buildTradePayload({
    category: bowCat,
    weightedFilters: [{ statId: 'explicit.stat_1509134228', weight: 1 }],
    minWeightSum: 80,
    filters: { ...DEFAULT_QUICK_FILTERS, minSockets: '7' },
  });
  assert.equal(invalidSocketPayload.query.filters.equipment_filters, undefined);

  // 5. Persistence & Sharing round-trips (legacy preset default, Backup JSON, Duplicate, Share Setup Link)
  const legacyFilters = normalizeQuickTradeFilters({ league: 'Standard' });
  assert.equal(legacyFilters.minSockets, '');

  const presetWithBaseAndSockets: SavedPreset = {
    ...createExampleBootsPreset('f-1', 'Standard'),
    baseType: 'Expert Stone Greaves',
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      minSockets: '2',
    },
  };
  const backup = createBackupPayload(
    [
      {
        id: 'f-1',
        name: 'Boots',
        parentId: null,
        order: 0,
        icon: 'folder',
        color: 'slate',
        isExpanded: true,
        createdAt: '2026-12-05T00:00:00Z',
      },
    ],
    [presetWithBaseAndSockets],
    {}
  );
  const parsedBackup = parseBackupJson(JSON.stringify(backup));
  assert.equal(parsedBackup.presets[0].baseType, 'Expert Stone Greaves');
  assert.equal(parsedBackup.presets[0].filters.minSockets, '2');

  // Legacy preset JSON lacking `baseType` safely defaults to ''
  const legacyBackupJson = JSON.stringify({
    ...backup,
    presets: [{ ...presetWithBaseAndSockets, baseType: undefined }],
  });
  const parsedLegacyBackup = parseBackupJson(legacyBackupJson);
  assert.equal(parsedLegacyBackup.presets[0].baseType, '');

  // Duplicate preset clones baseType & minSockets cleanly
  const dupRes = duplicatePresetInList(
    [presetWithBaseAndSockets],
    backup.folders,
    presetWithBaseAndSockets.id,
    'Example: Endgame Boots 1',
    'f-1',
    'dup-base-1'
  );
  assert.equal(dupRes.duplicated?.baseType, 'Expert Stone Greaves');
  assert.equal(dupRes.duplicated?.filters.minSockets, '2');

  // Share Setup Link (#s=...) round-trip preserves baseType & minSockets
  const bootsMods = starterDb.modsByCategory['armour.boots'] ?? [];
  const bootsModById = new Map(bootsMods.map((m) => [m.id, m]));
  const shareHash = encodeSharedSetupToHash({
    categoryId: 'armour.boots',
    defenseSubtype: 'str',
    baseType: 'Expert Stone Greaves',
    maxIlvl: 85,
    selectedMods: bootsMods[0] ? [{ modId: bootsMods[0].id, multiplier: 1.0 }] : [],
    categoryModById: bootsModById,
    manualMappings: {},
    threshold: DEFAULT_THRESHOLD_SETTINGS,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      minSockets: '2',
    },
  });
  const decodedShare = decodeSharedSetupFromHash(shareHash);
  assert.ok(decodedShare);
  assert.equal(decodedShare!.baseType, 'Expert Stone Greaves');
  assert.equal(decodedShare!.filters.minSockets, '2');
});

test('Enriched Base Type summaries for Sceptres, Wands, Staves, Rings, Amulets, Belts and schema v2 migration', () => {
  const baseItems: Record<string, any> = {
    RattlingSceptre: {
      name: 'Rattling Sceptre',
      item_class: 'Sceptre',
      domain: 'item',
      release_state: 'released',
      drop_level: 1,
      tags: ['sceptre', 'one_hand_weapon', 'weapon', 'default'],
      properties: { spirit: 100 },
      implicits: ['ImplicitSceptreSkeletalWarrior'],
    },
    OmenSceptre: {
      name: 'Omen Sceptre',
      item_class: 'Sceptre',
      domain: 'item',
      release_state: 'released',
      drop_level: 1,
      tags: ['sceptre', 'one_hand_weapon', 'weapon', 'default'],
      properties: { spirit: 100 },
      implicits: ['ImplicitSceptreMalice'],
    },
    StoicSceptre: {
      name: 'Stoic Sceptre',
      item_class: 'Sceptre',
      domain: 'item',
      release_state: 'released',
      drop_level: 1,
      tags: ['sceptre', 'one_hand_weapon', 'weapon', 'default'],
      properties: { spirit: 100 },
      implicits: ['ImplicitSceptreDiscipline'],
    },
    WitheredWand: {
      name: 'Withered Wand',
      item_class: 'Wand',
      domain: 'item',
      release_state: 'released',
      drop_level: 1,
      tags: ['wand', 'one_hand_weapon', 'weapon', 'default'],
      implicits: ['ImplicitWandChaosBolt'],
    },
    RubyRing: {
      name: 'Ruby Ring',
      item_class: 'Ring',
      domain: 'item',
      release_state: 'released',
      drop_level: 8,
      tags: ['ring', 'default'],
      implicits: ['ImplicitRingFireRes'],
    },
    LazuliRing: {
      name: 'Lazuli Ring',
      item_class: 'Ring',
      domain: 'item',
      release_state: 'released',
      drop_level: 1,
      tags: ['ring', 'default'],
      implicits: ['ImplicitRingMana'],
    },
    AmberAmulet: {
      name: 'Amber Amulet',
      item_class: 'Amulet',
      domain: 'item',
      release_state: 'released',
      drop_level: 5,
      tags: ['amulet', 'default'],
      implicits: ['ImplicitAmuletLongText'],
    },
  };

  const mods: Record<string, any> = {
    ImplicitSceptreSkeletalWarrior: {
      stats: [{ id: 'local_display_grants_skill_skeletal_warrior', min: 1, max: 1 }],
    },
    ImplicitSceptreMalice: {
      stats: [{ id: 'local_display_grants_skill_malice', min: 1, max: 1 }],
    },
    ImplicitSceptreDiscipline: {
      grants_effects: [{ granted_effect_id: 'AuraDisciplinePlayer', level: 1 }],
    },
    ImplicitWandChaosBolt: {
      stats: [{ id: 'local_display_grants_skill_chaos_bolt', min: 1, max: 1 }],
    },
    ImplicitRingFireRes: {
      stats: [{ id: 'base_fire_damage_resistance_%', min: 20, max: 30 }],
    },
    ImplicitRingMana: {
      stats: [{ id: 'base_maximum_mana', min: 20, max: 30 }],
    },
    ImplicitAmuletLongText: {
      stats: [{ id: 'very_long_implicit_stat', min: 10, max: 20 }],
    },
  };

  const statTranslations = [
    {
      ids: ['local_display_grants_skill_skeletal_warrior'],
      English: [{ string: 'Grants Skill: Level {0} Skeletal Warrior', format: ['#'] }],
    },
    {
      ids: ['local_display_grants_skill_malice'],
      English: [{ string: 'Grants Skill: Malice', format: ['#'] }],
    },
    {
      ids: ['local_display_grants_skill_chaos_bolt'],
      English: [{ string: 'Grants Skill: Level {0} Chaos Bolt', format: ['#'] }],
    },
    {
      ids: ['base_fire_damage_resistance_%'],
      English: [{ string: '{0}% to Fire Resistance', format: ['+#'] }],
    },
    {
      ids: ['base_maximum_mana'],
      English: [{ string: '{0} to maximum Mana', format: ['+#'] }],
    },
    {
      ids: ['very_long_implicit_stat'],
      English: [{ string: '{0}% increased Elemental Ailment Threshold While Moving', format: ['#'] }],
    },
  ];

  const extracted = extractCategoryBaseItems(baseItems, { mods, statTranslations });

  const sceptres = extracted['weapon.sceptre'] ?? [];
  assert.equal(sceptres.length, 3);
  assert.equal(
    sceptres.find((s) => s.name === 'Rattling Sceptre')?.summary,
    'Lvl 1 · 100 Spirit · Skeletal Warrior'
  );
  assert.equal(
    sceptres.find((s) => s.name === 'Omen Sceptre')?.summary,
    'Lvl 1 · 100 Spirit · Malice'
  );
  assert.equal(
    sceptres.find((s) => s.name === 'Stoic Sceptre')?.summary,
    'Lvl 1 · 100 Spirit · Discipline'
  );

  const wands = extracted['weapon.wand'] ?? [];
  assert.equal(wands[0].summary, 'Lvl 1 · Chaos Bolt');

  const rings = extracted['accessory.ring'] ?? [];
  assert.equal(rings.find((r) => r.name === 'Ruby Ring')?.summary, 'Lvl 8 · Fire Res');
  assert.equal(rings.find((r) => r.name === 'Lazuli Ring')?.summary, 'Lvl 1 · +Mana');

  // Long generic implicit text is truncated cleanly to <= 22 chars for the hint
  const amulets = extracted['accessory.amulet'] ?? [];
  assert.ok(amulets[0].summary.startsWith('Lvl 5 · '));
  assert.ok(amulets[0].summary.endsWith('…'));
  assert.ok(amulets[0].summary.length <= 'Lvl 5 · '.length + 22);

  // Full parseRepoeToDatabase emits version === CURRENT_REPOE_SCHEMA_VERSION (2)
  const parsedDb = parseRepoeToDatabase({
    baseItems,
    mods,
    statTranslations,
    tradeStats: [],
    manualMappings: {},
    repoeBaseUrl: 'https://repoe-fork.github.io/poe2/',
    tradeStatsSource: 'Test',
  });
  assert.equal(parsedDb.version, CURRENT_REPOE_SCHEMA_VERSION);
  assert.equal(databaseNeedsBaseTypesMigration(parsedDb), false);
});

test('PoE 2 Clipboard Item Parser (Ctrl+C & Ctrl+Alt+C): headers, base detection, runes/enchants/implicits/desecrated, and range averaging', () => {
  const starterDb = createStarterDatabase();

  assert.equal(looksLikePoe2ItemText('Just some random text'), false);
  assert.equal(looksLikePoe2ItemText('Item Class: Gloves\nRarity: Rare\nTest'), true);

  // Ctrl+Alt+C line cleaning
  assert.equal(cleanClipboardModLine('{ Prefix Modifier "Vigorous" (Tier: 1) — Life }').isAdvancedMetaLine, true);
  assert.equal(cleanClipboardModLine('+118(115-139) to maximum Life').cleaned, '+118 to maximum Life');
  assert.equal(
    cleanClipboardModLine('Adds 18(17-24) to 36(30-42) Fire Damage to Attacks').cleaned,
    'Adds 18 to 36 Fire Damage to Attacks'
  );
  assert.equal(cleanClipboardModLine('+12% to Fire Resistance (rune)').tag, 'rune');
  assert.equal(cleanClipboardModLine('+16% increased Attack Speed (desecrated)').tag, 'desecrated');

  // Rare Gloves with Ctrl+Alt+C ranges, sockets, rune, enchant, desecrated, and explicit mods
  const rareGlovesClipboard = [
    'Item Class: Gloves',
    'Rarity: Rare',
    'Grim Grip',
    'Expert Riveted Mitts',
    '--------',
    'Quality: +20% (augmented)',
    'Armour: 248 (augmented)',
    '--------',
    'Requirements:',
    'Level: 54',
    'Str: 78',
    '--------',
    'Sockets: S S',
    '--------',
    'Item Level: 81',
    '--------',
    '+12% to Fire Resistance (rune)',
    '--------',
    '10% increased Light Radius (enchant)',
    '--------',
    '{ Prefix Modifier "Vigorous" (Tier: 1) — Life }',
    '+115(115-139) to maximum Life',
    '{ Prefix Modifier "Carbonising" (Tier: 1) — Damage, Elemental, Fire, Attack }',
    'Adds 20(17-24) to 40(30-42) Fire Damage to Attacks',
    '{ Suffix Modifier "of Tzteosh" (Tier: 1) — Elemental, Fire, Resistance }',
    '+40(41-45)% to Fire Resistance',
    '{ Suffix Modifier "of Haast" (Tier: 1) — Elemental, Cold, Resistance }',
    '+36% to Cold Resistance',
    '{ Suffix Modifier "of the Abyssal Hand" (Tier: 1) — Attack, Speed }',
    '16(15-18)% increased Attack Speed (desecrated)',
    'Some unrecognized custom line +5 to Luck',
  ].join('\n');

  const parsed = parsePoe2ItemText(rareGlovesClipboard, starterDb);
  assert.equal(parsed.isValid, true);
  assert.equal(parsed.categoryId, 'armour.gloves');
  assert.equal(parsed.itemName, 'Grim Grip');
  assert.equal(parsed.baseType, 'Expert Riveted Mitts');
  assert.equal(parsed.defenseSubtype, 'str');
  assert.equal(parsed.itemLevel, 81);
  assert.equal(parsed.sockets, 2);
  assert.equal(parsed.isCorrupted, false);

  // 5 explicit/desecrated mods matched (Life, Adds Fire Dmg, Fire Res, Cold Res, Desecrated Attack Speed)
  assert.equal(parsed.matchedMods.length, 5);
  const lifeMod = parsed.matchedMods.find((m) => m.mod.id === 'starter::armour.gloves::max_life')!;
  assert.equal(lifeMod.rolledValue, 115);

  // Range mod averaged: (20 + 40) / 2 = 30
  const fireDmgMod = parsed.matchedMods.find((m) => m.mod.id === 'starter::armour.gloves::add_fire_attacks')!;
  assert.equal(fireDmgMod.rolledValue, 30);

  // Desecrated tag matched to desecrated pool mod
  const desecIas = parsed.matchedMods.find((m) => m.mod.id === 'starter::armour.gloves::desecrated_ias')!;
  assert.ok(desecIas);
  assert.equal(desecIas.rolledValue, 16);

  // Rune (+12% Fire Res) is EXCLUDED from resistance totals & explicit matches!
  assert.equal(parsed.resistances.explicitEleRes, 76); // 40 + 36, NOT 88
  assert.equal(parsed.resistances.totalEleRes, 76);

  // Ignored drawer captures rune, enchant, and unrecognized line with clear reasons
  assert.equal(parsed.ignoredLines.length, 3);
  assert.equal(parsed.ignoredLines.filter((l) => l.reason === 'rune').length, 1);
  assert.equal(parsed.ignoredLines.filter((l) => l.reason === 'enchant').length, 1);
  assert.equal(parsed.ignoredLines.filter((l) => l.reason === 'unmatched').length, 1);

  // Magic Ruby Ring with implicit Fire Res + explicit All Ele Res
  const magicRingClipboard = [
    'Item Class: Rings',
    'Rarity: Magic',
    'Vigorous Ruby Ring of the Rainbow',
    '--------',
    'Item Level: 82',
    '--------',
    '+28% to Fire Resistance (implicit)',
    '--------',
    '+120 to maximum Life',
    '+15% to all Elemental Resistances',
  ].join('\n');

  const parsedRing = parsePoe2ItemText(magicRingClipboard, starterDb);
  assert.equal(parsedRing.categoryId, 'accessory.ring');
  assert.equal(parsedRing.baseType, 'Ruby Ring');
  // Implicit Fire Res (28%) is counted in Pseudo totalEleRes (28 + 3*15 = 73%) without polluting explicit mods
  assert.equal(parsedRing.resistances.implicitEleRes, 28);
  assert.equal(parsedRing.resistances.explicitEleRes, 45);
  assert.equal(parsedRing.resistances.totalEleRes, 73);
  assert.equal(parsedRing.matchedMods.length, 2); // Life + All Ele Res (implicit not in explicit list)
});

test('Paste Item Tab 1 (Evaluate in Current Preset) and Tab 2 (Load Item, Base & Stats with Pseudo Res & Upgrade Thresholds)', () => {
  const starterDb = createStarterDatabase();
  const glovesMods = starterDb.modsByCategory['armour.gloves'];
  const pseudoMods = buildPseudoResistanceMods({
    categoryId: 'armour.gloves',
    categoryMods: glovesMods,
    maxIlvl: 82,
    tradeStats: starterDb.tradeStats,
  });
  const totalEleResMod = pseudoMods.find((m) => m.pseudoKind === 'total_ele_res')!;
  const totalChaosResMod = pseudoMods.find((m) => m.pseudoKind === 'total_chaos_res')!;
  const lifeMod = glovesMods.find((m) => m.id === 'starter::armour.gloves::max_life')!;
  const iasMod = glovesMods.find((m) => m.id === 'starter::armour.gloves::attack_speed')!;

  const glovesClipboard = [
    'Item Class: Gloves',
    'Rarity: Rare',
    'Storm Knuckle',
    'Expert Moulded Mitts',
    '--------',
    'Sockets: S S',
    '--------',
    'Item Level: 82',
    '--------',
    '+139 to maximum Life',
    '16% increased Attack Speed',
    '+45% to Fire Resistance',
    '+27% to Chaos Resistance',
  ].join('\n');

  const parsed = parsePoe2ItemText(glovesClipboard, starterDb);

  // Tab 1: Active preset has Life (REQ min 120), Attack Speed, Pseudo Total Ele Res (REQ 40), and Pseudo Total Chaos Res (REQ 20)
  const thresholdCalc = calculateWeightedSumThreshold(
    [1, 1, 1, 1],
    { targetMatchedMods: 4, targetPerfectionPct: 85, manualMinOverride: '', isMinCleared: false },
    { pseudoResistanceMultipliers: [1, 1] }
  );

  const evalPass = evaluateItemInPreset({
    parsed,
    activeCategoryId: 'armour.gloves',
    activeCategoryLabel: 'Gloves',
    resolvedSelectedMods: [
      { mod: lifeMod, multiplier: 1.0, required: true, reqMin: '120', resolvedStatId: lifeMod.tradeStatId },
      { mod: iasMod, multiplier: 1.0, required: false, reqMin: '', resolvedStatId: iasMod.tradeStatId },
      { mod: totalEleResMod, multiplier: 1.0, required: true, reqMin: '40', resolvedStatId: totalEleResMod.tradeStatId },
      { mod: totalChaosResMod, multiplier: 1.0, required: true, reqMin: '20', resolvedStatId: totalChaosResMod.tradeStatId },
    ],
    maxIlvl: 82,
    vmaxOverrides: {},
    thresholdCalc,
    database: starterDb,
    manualMappings: {},
  });

  // Perfect T1 rolls on Life (139 * 0.719 = 99.9), IAS (16 * 6.25 = 100), Fire Res (45 * 2.222 = 100), Chaos Res (27 * 3.704 = 100)
  // Total ~= 399.9 pts out of 400 max -> ~100.0% perfection, passes Min 340 & all REQs!
  assert.equal(evalPass.categoryMismatch, false);
  assert.ok(evalPass.itemScore >= 399 && evalPass.itemScore <= 400.2);
  assert.ok(evalPass.perfectionPct >= 99.8);
  assert.equal(evalPass.passesThreshold, true);
  assert.equal(evalPass.allReqsPassed, true);
  assert.equal(evalPass.overallPassed, true);

  // Failing REQ check when Life min is set above item's roll (140 > 139)
  const evalFailReq = evaluateItemInPreset({
    parsed,
    activeCategoryId: 'armour.gloves',
    activeCategoryLabel: 'Gloves',
    resolvedSelectedMods: [
      { mod: lifeMod, multiplier: 1.0, required: true, reqMin: '140', resolvedStatId: lifeMod.tradeStatId },
    ],
    maxIlvl: 82,
    vmaxOverrides: {},
    thresholdCalc: calculateWeightedSumThreshold([1], DEFAULT_THRESHOLD_SETTINGS),
    database: starterDb,
    manualMappings: {},
  });
  assert.equal(evalFailReq.allReqsPassed, false);
  assert.equal(evalFailReq.overallPassed, false);

  // Category mismatch detection when active preset is Ring but pasted item is Gloves
  const evalMismatch = evaluateItemInPreset({
    parsed,
    activeCategoryId: 'accessory.ring',
    activeCategoryLabel: 'Ring',
    resolvedSelectedMods: [],
    maxIlvl: 82,
    vmaxOverrides: {},
    thresholdCalc: calculateWeightedSumThreshold([], DEFAULT_THRESHOLD_SETTINGS),
    database: starterDb,
    manualMappings: {},
  });
  assert.equal(evalMismatch.categoryMismatch, true);

  // Tab 2: Build load plan with Pseudo Resistance grouping + Base Type + Min Sockets + Upgrade (+10%)
  const loadPlanPlus10 = buildItemLoadPlan({
    parsed,
    fallbackCategoryId: 'accessory.ring',
    fallbackDefenseSubtype: 'all',
    database: starterDb,
    customMods: [],
    maxIlvl: 82,
    vmaxOverrides: {},
    currentThresholdSettings: DEFAULT_THRESHOLD_SETTINGS,
    options: {
      groupResistancesIntoPseudo: true,
      setBaseType: true,
      includeMinSockets: true,
      upgradeMode: 'plus10',
    },
  });

  assert.equal(loadPlanPlus10.targetCategoryId, 'armour.gloves');
  assert.equal(loadPlanPlus10.targetDefenseSubtype, 'str');
  assert.equal(loadPlanPlus10.targetBaseType, 'Expert Moulded Mitts');
  assert.equal(loadPlanPlus10.targetMinSockets, '2');
  assert.equal(loadPlanPlus10.groupedPseudoKind, 'total_ele_res');
  // 4 rows: Pseudo Total Ele Res + Life + Attack Speed + individual Chaos Res
  assert.equal(loadPlanPlus10.rows.length, 4);
  assert.equal(loadPlanPlus10.targetN, 4); // 3 non-pseudo + 1 ele resistance affix
  assert.equal(loadPlanPlus10.manualMinOverride, String(Math.round(loadPlanPlus10.itemScore * 1.1)));

  // Tab 2 without Pseudo grouping keeps all 4 individual mods & Upgrade (+20%)
  const loadPlanRawPlus20 = buildItemLoadPlan({
    parsed,
    fallbackCategoryId: 'armour.gloves',
    fallbackDefenseSubtype: 'str',
    database: starterDb,
    customMods: [],
    maxIlvl: 82,
    vmaxOverrides: {},
    currentThresholdSettings: DEFAULT_THRESHOLD_SETTINGS,
    options: {
      groupResistancesIntoPseudo: false,
      setBaseType: false,
      includeMinSockets: false,
      upgradeMode: 'plus20',
    },
  });
  assert.equal(loadPlanRawPlus20.rows.length, 4);
  assert.equal(loadPlanRawPlus20.targetBaseType, '');
  assert.equal(loadPlanRawPlus20.targetMinSockets, '');
  assert.equal(loadPlanRawPlus20.manualMinOverride, String(Math.round(loadPlanRawPlus20.itemScore * 1.2)));
});

test('v1.009 Caster Base Type Summaries: Wand, Staff & Sceptre skills_granted, grants_effects, Spirit properties, Shrine Sceptre variants, debug samples & schema migration', () => {
  assert.equal(CURRENT_REPOE_SCHEMA_VERSION, 15);
  assert.equal(humanizeGrantedEffectId('SkillGemSkeletalWarriorWeaponSkill'), 'Skeletal Warrior');
  assert.equal(humanizeGrantedEffectId('WeaponSkillSkeletalWarrior'), 'Skeletal Warrior');
  assert.equal(humanizeGrantedEffectId('PlayerChaosBolt'), 'Chaos Bolt');
  assert.equal(humanizeGrantedEffectId('ImplicitSkillFreezingShards'), 'Freezing Shards');

  const skillDisplayNames = buildSkillDisplayNameMap({
    'Metadata/Items/Gems/SkillGemChaosbolt': {
      base_item: { display_name: 'Chaos Bolt' },
      grants_skills: ['ChaosBoltPlayer'],
    },
    'Metadata/Items/Gems/SkillGemFirebolt': {
      base_item: { display_name: 'Firebolt' },
      grants_skills: ['FireboltPlayer'],
    },
  });
  assert.equal(skillDisplayNames['Metadata/Items/Gems/SkillGemChaosbolt'], 'Chaos Bolt');
  assert.equal(skillDisplayNames['ChaosBoltPlayer'], 'Chaos Bolt');

  const baseItems: Record<string, any> = {
    // Gem entries inside base_items.min.json (real RePoE PoE 2 pattern)
    'Metadata/Items/Gems/SkillGemSkeletalWarriorWeaponSkill': {
      item_class: 'Active Skill Gem',
      name: 'Skeletal Warrior',
      release_state: 'released',
      tags: [],
    },
    'Metadata/Items/Gems/SkillGemPurityOfFire': {
      item_class: 'Active Skill Gem',
      name: 'Purity of Fire',
      release_state: 'released',
      tags: [],
    },
    'Metadata/Items/Gems/SkillGemPurityOfIce': {
      item_class: 'Active Skill Gem',
      name: 'Purity of Ice',
      release_state: 'released',
      tags: [],
    },
    // Real RePoE PoE 2 Sceptre with skills_granted + min_spirit property
    'Metadata/Items/Weapons/OneHandWeapons/Sceptres/Sceptre1': {
      item_class: 'Sceptre',
      domain: 'item',
      name: 'Rattling Sceptre',
      drop_level: 1,
      release_state: 'released',
      properties: { min_spirit: 100 },
      implicits: [],
      skills_granted: ['Metadata/Items/Gems/SkillGemSkeletalWarriorWeaponSkill'],
      tags: ['sceptre', 'one_hand_weapon', 'weapon', 'default'],
    },
    // Sceptre via grants_effects implicit mod (empty stats array) + base_spirit
    'Metadata/Items/Weapons/OneHandWeapons/Sceptres/Sceptre2': {
      item_class: 'Sceptre',
      domain: 'item',
      name: 'Omen Sceptre',
      drop_level: 16,
      release_state: 'released',
      properties: { base_spirit: 100 },
      implicits: ['ImplicitSceptreMalice'],
      tags: ['sceptre', 'one_hand_weapon', 'weapon', 'default'],
    },
    // Duplicate-named Shrine Sceptre variants (Purity of Fire + Purity of Ice)
    'Metadata/Items/Weapons/OneHandWeapons/Sceptres/ShrineFire': {
      item_class: 'Sceptre',
      domain: 'item',
      name: 'Shrine Sceptre',
      drop_level: 26,
      release_state: 'released',
      properties: { spirit: 100 },
      implicits: [],
      skills_granted: ['Metadata/Items/Gems/SkillGemPurityOfFire'],
      tags: ['sceptre', 'one_hand_weapon', 'weapon', 'default'],
    },
    'Metadata/Items/Weapons/OneHandWeapons/Sceptres/ShrineIce': {
      item_class: 'Sceptre',
      domain: 'item',
      name: 'Shrine Sceptre',
      drop_level: 26,
      release_state: 'released',
      properties: { spirit: 100 },
      implicits: [],
      skills_granted: ['Metadata/Items/Gems/SkillGemPurityOfIce'],
      tags: ['sceptre', 'one_hand_weapon', 'weapon', 'default'],
    },
    // Wand using skills_granted resolved via skill_gems map
    'Metadata/Items/Weapons/OneHandWeapons/Wands/Wand1': {
      item_class: 'Wand',
      domain: 'item',
      name: 'Withered Wand',
      drop_level: 1,
      release_state: 'released',
      properties: {},
      implicits: [],
      skills_granted: ['Metadata/Items/Gems/SkillGemChaosbolt'],
      tags: ['wand', 'one_hand_weapon', 'weapon', 'default'],
    },
    // Wand using grants_effects with granted_effect_id
    'Metadata/Items/Weapons/OneHandWeapons/Wands/Wand2': {
      item_class: 'Wand',
      domain: 'item',
      name: 'Volatile Wand',
      drop_level: 16,
      release_state: 'released',
      properties: {},
      implicits: ['ImplicitWandVolatileDead'],
      tags: ['wand', 'one_hand_weapon', 'weapon', 'default'],
    },
    // Staff using skills_granted resolved via skill_gems map
    'Metadata/Items/Weapons/TwoHandWeapons/Staves/Staff1': {
      item_class: 'Staff',
      domain: 'item',
      name: 'Ashen Staff',
      drop_level: 1,
      release_state: 'released',
      properties: {},
      implicits: [],
      skills_granted: ['Metadata/Items/Gems/SkillGemFirebolt'],
      tags: ['staff', 'two_hand_weapon', 'weapon', 'default'],
    },
  };

  const mods: Record<string, any> = {
    ImplicitSceptreMalice: {
      name: '',
      domain: 'item',
      generation_type: 'implicit',
      groups: ['SceptreSkill'],
      required_level: 1,
      stats: [],
      grants_effects: [{ granted_effect_id: 'AuraMalice', level: 1 }],
      spawn_weights: [],
    },
    ImplicitWandVolatileDead: {
      name: '',
      domain: 'item',
      generation_type: 'implicit',
      groups: ['WandSkill'],
      required_level: 1,
      stats: [],
      grants_effects: [{ granted_effect_id: 'WeaponSkillVolatileDead', level: 1 }],
      spawn_weights: [],
    },
  };

  const extracted = extractCategoryBaseItems(baseItems, {
    mods,
    statTranslations: [],
    skillDisplayNames,
  });
  const sceptres = extracted['weapon.sceptre'] ?? [];
  const wands = extracted['weapon.wand'] ?? [];
  const staves = extracted['weapon.staff'] ?? [];

  assert.equal(sceptres.find((s) => s.name === 'Rattling Sceptre')?.summary, 'Lvl 1 · 100 Spirit · Skeletal Warrior');
  assert.equal(sceptres.find((s) => s.name === 'Omen Sceptre')?.summary, 'Lvl 16 · 100 Spirit · Malice');
  assert.equal(sceptres.find((s) => s.name === 'Shrine Sceptre')?.summary, 'Lvl 26 · 100 Spirit · Purity of Fire (+1)');
  assert.equal(wands.find((w) => w.name === 'Withered Wand')?.summary, 'Lvl 1 · Chaos Bolt');
  assert.equal(wands.find((w) => w.name === 'Volatile Wand')?.summary, 'Lvl 16 · Volatile Dead');
  assert.equal(staves.find((s) => s.name === 'Ashen Staff')?.summary, 'Lvl 1 · Firebolt');

  // Debug samples cover Sceptre, Wand, and Staff cleanly (3 lines)
  const samples = collectCasterBaseDebugSamples(baseItems, extracted);
  assert.equal(samples.length, 3);
  assert.deepEqual(samples.map((s) => s.categoryLabel), ['Sceptre', 'Wand', 'Staff']);
  assert.equal(samples[0].baseName, 'Rattling Sceptre');
  assert.equal(samples[0].resolvedSummary, 'Lvl 1 · 100 Spirit · Skeletal Warrior');
  assert.equal(samples[1].baseName, 'Withered Wand');
  assert.equal(samples[1].resolvedSummary, 'Lvl 1 · Chaos Bolt');
  assert.equal(samples[2].baseName, 'Ashen Staff');
  assert.equal(samples[2].resolvedSummary, 'Lvl 1 · Firebolt');

  // parseRepoeToDatabase attaches casterBaseSamples into repoeDiagnostics
  const db = parseRepoeToDatabase({
    baseItems,
    mods,
    statTranslations: [],
    skillDisplayNames,
    tradeStats: [],
    manualMappings: {},
    repoeBaseUrl: 'https://repoe-fork.github.io/poe2/',
    tradeStatsSource: 'Test',
  });
  assert.equal(db.version, CURRENT_REPOE_SCHEMA_VERSION);
  assert.equal(db.repoeDiagnostics?.casterBaseSamples?.length, 3);
  assert.equal(db.repoeDiagnostics?.casterBaseSamples?.[0].resolvedSummary, 'Lvl 1 · 100 Spirit · Skeletal Warrior');
});

test('v1.009 Paste Item: single-line Requires: header ignored cleanly, and Tab 1 & Tab 2 interactive checkboxes + custom Mult live recalculation', () => {
  const starterDb = createStarterDatabase();
  const glovesMods = starterDb.modsByCategory['armour.gloves'];
  const lifeMod = glovesMods.find((m) => m.id === 'starter::armour.gloves::max_life')!;
  const iasMod = glovesMods.find((m) => m.id === 'starter::armour.gloves::attack_speed')!;
  const fireResMod = glovesMods.find((m) => m.id === 'starter::armour.gloves::fire_res')!;
  const coldResMod = glovesMods.find((m) => m.id === 'starter::armour.gloves::cold_res')!;

  const clipboardWithSingleLineRequires = [
    'Item Class: Gloves',
    'Rarity: Rare',
    'Viper Fist',
    'Expert Riveted Mitts',
    '--------',
    'Armour: 248 (augmented)',
    '--------',
    'Requires: Level 54, 78 Str',
    '--------',
    'Item Level: 82',
    '--------',
    '+139 to maximum Life',
    '16% increased Attack Speed',
    '+45% to Fire Resistance',
    '+45% to Cold Resistance',
  ].join('\n');

  const parsed = parsePoe2ItemText(clipboardWithSingleLineRequires, starterDb);
  assert.equal(parsed.isValid, true);
  assert.equal(parsed.matchedMods.length, 4);
  // Single-line "Requires: Level 54, 78 Str" must NOT appear as an unmatched line!
  assert.equal(parsed.ignoredLines.filter((l) => l.reason === 'unmatched').length, 0);
  assert.equal(parsed.ignoredLines.length, 0);

  // --- Tab 2: Load Item, Base & Stats interactive checkboxes & Mult ---
  const basePlan = buildItemLoadPlan({
    parsed,
    fallbackCategoryId: 'armour.gloves',
    fallbackDefenseSubtype: 'str',
    database: starterDb,
    customMods: [],
    maxIlvl: 82,
    vmaxOverrides: {},
    currentThresholdSettings: DEFAULT_THRESHOLD_SETTINGS,
    options: {
      groupResistancesIntoPseudo: false,
      setBaseType: true,
      includeMinSockets: false,
      upgradeMode: 'plus10',
    },
  });
  assert.equal(basePlan.checkedCount, 4);
  assert.equal(basePlan.hasWeightTweaks, false);
  assert.equal(basePlan.selectedMods.length, 4);
  assert.ok(basePlan.itemScore >= 399 && basePlan.itemScore <= 400.2);

  // Uncheck Cold Res & raise Life Mult to 1.2
  const tweakedPlan = buildItemLoadPlan({
    parsed,
    fallbackCategoryId: 'armour.gloves',
    fallbackDefenseSubtype: 'str',
    database: starterDb,
    customMods: [],
    maxIlvl: 82,
    vmaxOverrides: {},
    currentThresholdSettings: DEFAULT_THRESHOLD_SETTINGS,
    options: {
      groupResistancesIntoPseudo: false,
      setBaseType: true,
      includeMinSockets: false,
      upgradeMode: 'plus10',
      rowOverrides: {
        [coldResMod.id]: { checked: false, multiplier: 1.0 },
        [lifeMod.id]: { checked: true, multiplier: 1.2 },
      },
    },
  });

  assert.equal(tweakedPlan.checkedCount, 3);
  assert.equal(tweakedPlan.hasWeightTweaks, true);
  assert.equal(tweakedPlan.selectedMods.length, 3);
  // Cold Res excluded from selectedMods, points = 0 on its row
  assert.equal(tweakedPlan.selectedMods.some((m) => m.modId === coldResMod.id), false);
  const coldRow = tweakedPlan.rows.find((r) => r.mod.id === coldResMod.id)!;
  assert.equal(coldRow.checked, false);
  assert.equal(coldRow.points, 0);
  // Life has multiplier 1.2 -> ~120 pts, carried directly into selectedMods!
  const lifeRow = tweakedPlan.rows.find((r) => r.mod.id === lifeMod.id)!;
  assert.equal(lifeRow.multiplier, 1.2);
  assert.ok(lifeRow.points >= 119.8 && lifeRow.points <= 120.2);
  assert.equal(tweakedPlan.selectedMods.find((m) => m.modId === lifeMod.id)?.multiplier, 1.2);
  // Top-3 max = 120 + 100 + 100 = 320, Item Score ~= 320, Upgrade (+10%) ~= 352
  assert.equal(tweakedPlan.targetN, 3);
  assert.equal(tweakedPlan.topNMax, 320);
  assert.ok(tweakedPlan.itemScore >= 319.5 && tweakedPlan.itemScore <= 320.5);
  assert.equal(tweakedPlan.manualMinOverride, String(Math.round(tweakedPlan.itemScore * 1.1)));

  // --- Tab 1: Evaluate in Current Preset non-destructive What-If checkboxes & Mult ---
  const thresholdSettings = {
    targetMatchedMods: 4,
    targetPerfectionPct: 85,
    manualMinOverride: '',
    isMinCleared: false,
  };
  const baseThresholdCalc = calculateWeightedSumThreshold([1, 1, 1, 1], thresholdSettings);

  const evalWhatIf = evaluateItemInPreset({
    parsed,
    activeCategoryId: 'armour.gloves',
    activeCategoryLabel: 'Gloves',
    resolvedSelectedMods: [
      { mod: lifeMod, multiplier: 1.0, required: true, reqMin: '140', resolvedStatId: lifeMod.tradeStatId }, // fails REQ (139 < 140)
      { mod: iasMod, multiplier: 1.0, required: false, reqMin: '', resolvedStatId: iasMod.tradeStatId },
      { mod: fireResMod, multiplier: 1.0, required: false, reqMin: '', resolvedStatId: fireResMod.tradeStatId },
      { mod: coldResMod, multiplier: 1.0, required: false, reqMin: '', resolvedStatId: coldResMod.tradeStatId },
    ],
    maxIlvl: 82,
    vmaxOverrides: {},
    thresholdCalc: baseThresholdCalc,
    thresholdSettings,
    database: starterDb,
    manualMappings: {},
    rowOverrides: {
      // Uncheck the failing Life REQ and boost IAS Mult to 1.5
      [lifeMod.id]: { checked: false, multiplier: 1.0 },
      [iasMod.id]: { checked: true, multiplier: 1.5 },
    },
  });

  assert.equal(evalWhatIf.hasLocalTweaks, true);
  assert.equal(evalWhatIf.effectiveN, 3);
  assert.equal(evalWhatIf.topNMax, 350); // 150 + 100 + 100
  assert.ok(evalWhatIf.itemScore >= 349.5 && evalWhatIf.itemScore <= 350.5);
  assert.ok(evalWhatIf.perfectionPct >= 99.8);
  // Unchecking the failing REQ mod ignores its REQ in What-If evaluation
  assert.equal(evalWhatIf.allReqsPassed, true);
  assert.equal(evalWhatIf.overallPassed, true);
  const evalLifeRow = evalWhatIf.rows.find((r) => r.mod.id === lifeMod.id)!;
  assert.equal(evalLifeRow.checked, false);
  assert.equal(evalLifeRow.points, 0);
  const evalIasRow = evalWhatIf.rows.find((r) => r.mod.id === iasMod.id)!;
  assert.equal(evalIasRow.multiplier, 1.5);
  assert.equal(evalIasRow.presetMultiplier, 1.0);
  assert.ok(evalIasRow.points >= 149.8 && evalIasRow.points <= 150.2);
});

test('v1.010 Full Base Item Properties: requirements, defences (AR/EV/ES/Block/MS), weapon (dmg/Crit/APS/Range/Reload), Spirit, untruncated implicitsFull & v3->v4 auto-reindex', () => {
  const baseItems: Record<string, any> = {
    'Metadata/Items/Armours/BodyArmours/BodyStrEndgame': {
      name: 'Expert Steel Plate',
      item_class: 'Body Armours',
      release_state: 'released',
      drop_level: 65,
      requirements: { level: 65, strength: 148, dexterity: 0, intelligence: 0 },
      properties: {
        armour: { min: 340, max: 392 },
        movement_speed: -500, // basis points -> -5%
      },
      implicits: ['BodyArmourMovementPenaltyImplicit'],
      tags: ['body_armour', 'str_armour', 'default'],
    },
    'Metadata/Items/Armours/Shields/ShieldStrDex1': {
      name: 'Expert Crest Shield',
      item_class: 'Shields',
      release_state: 'released',
      drop_level: 72,
      requirements: { level: 72, strength: 88, dexterity: 88 },
      properties: {
        armour: { min: 185, max: 215 },
        evasion: { min: 170, max: 198 },
        block: 26,
        movement_speed: -150, // -1.5%
      },
      skills_granted: ['SkillGemShieldBlock'],
      tags: ['shield', 'str_dex_armour', 'default'],
    },
    'Metadata/Items/Weapons/TwoHandWeapons/Crossbows/CrossbowEndgame': {
      name: 'Expert Bombard Crossbow',
      item_class: 'Crossbows',
      release_state: 'released',
      drop_level: 77,
      requirements: { level: 77, strength: 102, dexterity: 102 },
      properties: {
        physical_damage_min: 52,
        physical_damage_max: 118,
        critical_strike_chance: 650, // basis points -> 6.5%
        attack_time: 690, // ms -> 1.45 APS
        range: 120, // decimetres -> 12m
        reload_time: 750, // ms -> 0.75s
      },
      implicits: ['CrossbowExtraGrenadeImplicit'],
      tags: ['crossbow', 'two_hand_weapon', 'default'],
    },
    'Metadata/Items/Weapons/OneHandWeapons/Sceptres/ShrineFire': {
      name: 'Shrine Sceptre',
      item_class: 'Sceptres',
      release_state: 'released',
      drop_level: 28,
      requirements: { level: 28, strength: 30, intelligence: 48 },
      properties: { spirit: 100 },
      skills_granted: ['SkillGemPurityOfFire'],
      tags: ['sceptre', 'default'],
    },
    'Metadata/Items/Weapons/OneHandWeapons/Sceptres/ShrineIce': {
      name: 'Shrine Sceptre',
      item_class: 'Sceptres',
      release_state: 'released',
      drop_level: 28,
      requirements: { level: 28, strength: 30, intelligence: 48 },
      properties: { spirit: 100 },
      skills_granted: ['SkillGemPurityOfIce'],
      tags: ['sceptre', 'default'],
    },
  };

  const mods: Record<string, any> = {
    BodyArmourMovementPenaltyImplicit: {
      generation_type: 'implicit',
      stats: [{ id: 'base_movement_velocity_+%', min: -5, max: -5 }],
    },
    CrossbowExtraGrenadeImplicit: {
      generation_type: 'implicit',
      stats: [{ id: 'crossbow_fires_extra_grenade', min: 1, max: 1 }],
    },
  };

  const statTranslations: any[] = [
    {
      ids: ['base_movement_velocity_+%'],
      English: [
        {
          condition: [{ max: -1 }],
          string: '{0}% reduced Movement Speed',
          format: ['#'],
          index_handlers: [['negate']],
        },
      ],
    },
    {
      ids: ['crossbow_fires_extra_grenade'],
      English: [
        {
          condition: [{}],
          string: 'Loads an additional Bolt and fires +{0} Grenade Projectile',
          format: ['#'],
        },
      ],
    },
  ];

  const skillDisplayNames = buildSkillDisplayNameMap({
    'Metadata/Items/Gems/SkillGemShieldBlock': {
      base_item: { display_name: 'Raise Shield' },
      grants_skills: ['SkillGemShieldBlock'],
    },
    'Metadata/Items/Gems/SkillGemPurityOfFire': {
      base_item: { display_name: 'Purity of Fire' },
      grants_skills: ['SkillGemPurityOfFire'],
    },
    'Metadata/Items/Gems/SkillGemPurityOfIce': {
      base_item: { display_name: 'Purity of Ice' },
      grants_skills: ['SkillGemPurityOfIce'],
    },
  });

  const extracted = extractCategoryBaseItems(baseItems, {
    mods,
    statTranslations,
    skillDisplayNames,
  });

  // 1. Body Armour: AR range + -5% MS penalty + requirements + untruncated implicit
  const chest = extracted['armour.chest']?.[0];
  assert.ok(chest);
  assert.equal(chest.name, 'Expert Steel Plate');
  assert.deepEqual(chest.requirements, { level: 65, str: 148 });
  assert.deepEqual(chest.defences, {
    armour: { min: 340, max: 392 },
    movementPenalty: -5,
  });
  assert.ok(chest.summary.includes('340-392 AR'));
  assert.ok(chest.summary.includes('-5% MS'));
  assert.ok(chest.implicitsFull?.some((line) => line.includes('5% reduced Movement Speed')));

  // 2. Shield: AR + EV + Block % + MS penalty + Granted Skill
  const shield = extracted['armour.shield']?.[0];
  assert.ok(shield);
  assert.equal(shield.defenseSubtype, 'str_dex');
  assert.deepEqual(shield.requirements, { level: 72, str: 88, dex: 88 });
  assert.equal(shield.defences?.blockChance, 26);
  assert.equal(shield.defences?.movementPenalty, -1.5);
  assert.ok(shield.summary.includes('26% Block'));
  assert.ok(shield.implicitsFull?.includes('Grants Skill: Raise Shield'));

  // 3. Crossbow: Phys dmg + Crit % + APS + Range + Reload Time + full untruncated implicit
  const xbow = extracted['weapon.crossbow']?.[0];
  assert.ok(xbow);
  assert.deepEqual(xbow.requirements, { level: 77, str: 102, dex: 102 });
  assert.equal(xbow.weapon?.physMin, 52);
  assert.equal(xbow.weapon?.physMax, 118);
  assert.equal(xbow.weapon?.critChance, 6.5);
  assert.equal(xbow.weapon?.attacksPerSecond, 1.45);
  assert.equal(xbow.weapon?.range, 12);
  assert.equal(xbow.weapon?.reloadTime, 0.75);
  assert.equal(xbow.summary, 'Lvl 77 · 52-118 dmg · 1.45 APS · 6.5% Crit');
  assert.deepEqual(xbow.implicitsFull, [
    'Loads an additional Bolt and fires +1 Grenade Projectile',
  ]);

  // 4. Shrine Sceptre: merges granted skills cleanly into implicitsFull without duplicates
  const sceptre = extracted['weapon.sceptre']?.[0];
  assert.ok(sceptre);
  assert.equal(sceptre.spirit, 100);
  assert.deepEqual(sceptre.implicitsFull, [
    'Grants Skill: Purity of Fire',
    'Grants Skill: Purity of Ice',
  ]);

  // 5. Older schema caches (v3/v4) trigger one-time automatic migration to CURRENT_REPOE_SCHEMA_VERSION (v5)
  const oldV4Db = { ...createStarterDatabase(), source: 'repoe' as const, version: 4 };
  assert.equal(databaseNeedsBaseTypesMigration(oldV4Db), true);
  const freshV5Db = {
    ...createStarterDatabase(),
    source: 'repoe' as const,
    version: CURRENT_REPOE_SCHEMA_VERSION,
  };
  assert.equal(databaseNeedsBaseTypesMigration(freshV5Db), false);
});

test('v1.011 Usability: ModRow click-isolation guard and SavedPreset note persistence (backup, merge, duplicate, folder export)', () => {
  // 1. Click-isolation guard for full clickable affix rows
  const makeMockTarget = (matchedSelectors: string[]) =>
    ({
      closest(selector: string) {
        const parts = selector.split(',').map((s) => s.trim());
        return parts.some((p) => matchedSelectors.includes(p)) ? ({} as Element) : null;
      },
    }) as unknown as EventTarget;

  // Clicking empty row area, badges, or weight column toggles selection
  assert.equal(shouldToggleModRowClick(makeMockTarget([]), '', true), true);
  // Disabled (no available tiers) never toggles
  assert.equal(shouldToggleModRowClick(makeMockTarget([]), '', false), false);
  // Active drag text selection skips toggle
  assert.equal(shouldToggleModRowClick(makeMockTarget([]), 'maximum Life', true), false);
  // Interactive controls inside row never trigger duplicate/accidental row toggle
  for (const interactive of ['input', 'button', 'label', 'a', 'select', 'textarea', '[data-row-interactive="true"]']) {
    assert.equal(
      shouldToggleModRowClick(makeMockTarget([interactive]), '', true),
      false,
      `Expected ${interactive} clicks to be isolated from row toggle`
    );
  }

  // 2. normalizePresetNote trimming, clamping to 280 chars, and safe defaults
  assert.equal(normalizePresetNote(undefined), '');
  assert.equal(normalizePresetNote(null), '');
  assert.equal(normalizePresetNote(123), '');
  assert.equal(normalizePresetNote('   Swap after amulet upgrade, watch Int cap.  '), 'Swap after amulet upgrade, watch Int cap.');
  const longNote = 'A'.repeat(MAX_PRESET_NOTE_LENGTH + 45);
  assert.equal(normalizePresetNote(longNote).length, MAX_PRESET_NOTE_LENGTH);

  // 3. Preset note persistence across backup export/import, merge, duplicate, and folder subtree export
  const folder = {
    id: 'f-notes-1',
    name: 'Leveling & Upgrades',
    parentId: null,
    order: 0,
    icon: 'folder' as const,
    color: 'gold' as const,
    isExpanded: true,
    createdAt: '2026-12-06T00:00:00Z',
  };
  const notedPreset: SavedPreset = {
    ...createExampleBootsPreset(folder.id, 'Standard'),
    id: 'preset-noted-1',
    name: 'Endgame ES Boots',
    note: 'Swap after amulet upgrade, watch Int cap',
  };
  const legacyPresetNoNote = {
    ...createExampleBootsPreset(folder.id, 'Standard'),
    id: 'preset-legacy-no-note',
    name: 'Legacy Boots',
  };
  delete (legacyPresetNoNote as Partial<SavedPreset>).note;

  // Backup export -> parseBackupJson round-trip preserves note & defaults missing note to ''
  const backup = createBackupPayload([folder], [notedPreset, legacyPresetNoNote], {});
  const parsed = parseBackupJson(JSON.stringify(backup));
  assert.equal(parsed.presets[0].note, 'Swap after amulet upgrade, watch Int cap');
  assert.equal(parsed.presets[1].note, '');

  // Merge imported backup preserves note on remapped presets
  const merged = mergeImportedBackup(
    { folders: [], presets: [], manualMappings: {}, customMods: [], vmaxOverrides: {} },
    parsed,
    'test-merge'
  );
  assert.equal(merged.presets[0].note, 'Swap after amulet upgrade, watch Int cap');
  assert.equal(merged.presets[1].note, '');

  // Duplicate preset preserves note verbatim
  const dup = duplicatePresetInList(
    [notedPreset],
    [folder],
    notedPreset.id,
    'Endgame ES Boots 1',
    folder.id,
    'preset-noted-dup'
  );
  assert.equal(dup.duplicated?.note, 'Swap after amulet upgrade, watch Int cap');

  // Single-folder export preserves note
  const subtree = extractFolderSubtreeForExport(folder.id, [folder], [notedPreset]);
  assert.ok(subtree);
  assert.equal(subtree!.presets[0].note, 'Swap after amulet upgrade, watch Int cap');
});

test('v1.012 Complete 12-Pseudo-Mod Engine: category eligibility, exact weights, stat-ID summing, raw REQ Min, and Ctrl+C evaluation', () => {
  const starterDb = createStarterDatabase();
  const tradeStats = starterDb.tradeStats;

  // 1. Gloves: gets Resistances, Attributes/Strength, Effective Life, Effective Mana, Rarity, Global Flat Ele Attack Dmg; NO Spirit & NO Extra Ele
  const glovesMods = starterDb.modsByCategory['armour.gloves'] ?? [];
  const glovesPseudos = buildAllPseudoMods({
    categoryId: 'armour.gloves',
    categoryMods: glovesMods,
    categoryBaseItems: starterDb.basesByCategory?.['armour.gloves'],
    maxIlvl: 82,
    tradeStats,
  });
  const glovesKinds = new Set(glovesPseudos.map((m) => m.pseudoKind));
  assert.equal(glovesKinds.has('total_ele_res'), true);
  assert.equal(glovesKinds.has('total_chaos_res'), true);
  assert.equal(glovesKinds.has('total_attributes'), true);
  assert.equal(glovesKinds.has('total_strength'), true);
  assert.equal(glovesKinds.has('total_max_life'), true);
  assert.equal(glovesKinds.has('total_max_mana'), true);
  assert.equal(glovesKinds.has('total_rarity'), true);
  assert.equal(glovesKinds.has('total_ele_attack_dmg'), true);
  assert.equal(glovesKinds.has('total_extra_ele_dmg'), false);
  for (const countKind of MODIFIER_COUNT_PSEUDO_KINDS) {
    assert.equal(glovesKinds.has(countKind), true);
  }

  // Exact IDs preserved
  assert.ok(glovesPseudos.some((m) => m.id === 'armour.gloves::pseudo::total_ele_res'));
  assert.ok(glovesPseudos.some((m) => m.id === 'armour.gloves::pseudo::total_chaos_res'));

  // Gloves total_ele_attack_dmg uses GLOBAL Attack flat Ele stat IDs (not local weapon IDs)
  const glovesEleAtk = glovesPseudos.find((m) => m.pseudoKind === 'total_ele_attack_dmg')!;
  const glovesEleAtkFilters = expandPseudoModFilters({
    mod: glovesEleAtk,
    multiplier: 1.0,
    tradeStats,
  });
  const glovesEleAtkIds = new Set(glovesEleAtkFilters.map((f) => f.statId));
  assert.equal(glovesEleAtkIds.has('explicit.stat_1573130764'), true);
  assert.equal(glovesEleAtkIds.has('explicit.stat_4067062424'), true);
  assert.equal(glovesEleAtkIds.has('explicit.stat_1754445556'), true);
  assert.equal(glovesEleAtkIds.has('explicit.stat_709508406'), false);

  // 2. Bow: total_ele_attack_dmg uses LOCAL Weapon flat Ele stat IDs & still includes all 6 modifier-count pseudos
  const bowMods = starterDb.modsByCategory['weapon.bow'] ?? [];
  const bowPseudos = buildAllPseudoMods({
    categoryId: 'weapon.bow',
    categoryMods: bowMods,
    categoryBaseItems: starterDb.basesByCategory?.['weapon.bow'],
    maxIlvl: 82,
    tradeStats,
  });
  const bowEleAtk = bowPseudos.find((m) => m.pseudoKind === 'total_ele_attack_dmg')!;
  assert.ok(bowEleAtk);
  assert.equal(bowEleAtk.pseudoMeta?.isLocalWeapon, true);
  const bowEleAtkIds = new Set(
    expandPseudoModFilters({ mod: bowEleAtk, multiplier: 1.0, tradeStats }).map((f) => f.statId)
  );
  assert.equal(bowEleAtkIds.has('explicit.stat_709508406'), true);
  assert.equal(bowEleAtkIds.has('explicit.stat_1037193709'), true);
  assert.equal(bowEleAtkIds.has('explicit.stat_3336890334'), true);
  assert.equal(bowEleAtkIds.has('explicit.stat_1573130764'), false);
  for (const countKind of MODIFIER_COUNT_PSEUDO_KINDS) {
    assert.equal(bowPseudos.some((m) => m.pseudoKind === countKind), true);
  }

  // 3. Removed pseudos (total_spirit & total_all_res) are NEVER emitted on any category (Chest, Sceptre, Solar Amulet)
  const flatSpiritMod: ModDefinition = {
    id: 'test::flat_spirit',
    group: 'Spirit',
    categoryId: 'armour.chest',
    text: '+# to Spirit',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_3981240776',
    tiers: [{ id: 'Sp1', name: 'T1', tierNumber: 1, requiredLevel: 78, values: [{ min: 45, max: 60 }] }],
  };
  const chestPseudos = buildAllPseudoMods({
    categoryId: 'armour.chest',
    categoryMods: [flatSpiritMod],
    maxIlvl: 82,
    tradeStats,
  });
  assert.equal(chestPseudos.some((m) => (m.pseudoKind as string) === 'total_spirit'), false);
  assert.equal(chestPseudos.some((m) => (m.pseudoKind as string) === 'total_all_res'), false);

  const amuletPseudos = buildAllPseudoMods({
    categoryId: 'accessory.amulet',
    categoryMods: [],
    categoryBaseItems: [
      { name: 'Solar Amulet', dropLevel: 20, sortPower: 0, summary: 'Lvl 20 · +Spirit', implicitsFull: ['+(10-15) to Spirit'] },
    ],
    maxIlvl: 82,
    tradeStats,
  });
  assert.equal(amuletPseudos.some((m) => (m.pseudoKind as string) === 'total_spirit'), false);

  // 4. Gain Extra Elemental Damage (only on categories whose base/desecrated pool contains Extra Ele)
  const extraFireMod: ModDefinition = {
    id: 'test::wand::extra_fire',
    group: 'ExtraFire',
    categoryId: 'weapon.wand',
    text: 'Gain #% of Damage as Extra Fire Damage',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_3015669065',
    tiers: [{ id: 'EF1', name: 'T1', tierNumber: 1, requiredLevel: 78, values: [{ min: 25, max: 30 }] }],
  };
  const wandPseudos = buildAllPseudoMods({
    categoryId: 'weapon.wand',
    categoryMods: [extraFireMod],
    maxIlvl: 82,
    tradeStats,
  });
  const extraElePseudo = wandPseudos.find((m) => m.pseudoKind === 'total_extra_ele_dmg')!;
  assert.ok(extraElePseudo);
  assert.equal(extraElePseudo.pseudoMeta?.vMaxPrimary, 30);
  const extraEleExpanded = expandPseudoModFilters({ mod: extraElePseudo, multiplier: 1.0, tradeStats });
  assert.equal(extraEleExpanded.length, 3);
  for (const f of extraEleExpanded) {
    assert.equal(f.weight, 3.333);
  }

  // 5. Exact fallback weighting math & Stat-ID SUMMING across overlapping Pseudo Mods (when native pseudo.* is absent)
  const nonPseudoTradeStats = tradeStats.filter((s) => s.type !== 'pseudo');
  const fallbackGlovesPseudos = buildAllPseudoMods({
    categoryId: 'armour.gloves',
    categoryMods: glovesMods,
    categoryBaseItems: starterDb.basesByCategory?.['armour.gloves'],
    maxIlvl: 82,
    tradeStats: nonPseudoTradeStats,
  });
  const lifePseudo = fallbackGlovesPseudos.find((m) => m.pseudoKind === 'total_max_life')!;
  const strPseudo = fallbackGlovesPseudos.find((m) => m.pseudoKind === 'total_strength')!;
  const attrPseudo = fallbackGlovesPseudos.find((m) => m.pseudoKind === 'total_attributes')!;

  const lifeExpanded = expandPseudoModFilters({ mod: lifePseudo, multiplier: 1.0, tradeStats: nonPseudoTradeStats });
  const strExpanded = expandPseudoModFilters({ mod: strPseudo, multiplier: 1.0, tradeStats: nonPseudoTradeStats });
  const attrExpanded = expandPseudoModFilters({ mod: attrPseudo, multiplier: 1.0, tradeStats: nonPseudoTradeStats });

  // T1 Life on Gloves = 139 -> w_life = 0.719; Strength gets 2 * w_life = 1.438
  const lifeOnLife = lifeExpanded.find((f) => f.statId === 'explicit.stat_3299347043')!;
  const strOnLife = lifeExpanded.find((f) => f.statId === 'explicit.stat_4080418644')!;
  const allAttrOnLife = lifeExpanded.find((f) => f.statId === 'explicit.stat_1379411836')!;
  assert.equal(lifeOnLife.weight, 0.719);
  assert.equal(strOnLife.weight, 1.438);
  assert.equal(allAttrOnLife.weight, 1.438);

  // T1 Strength on Gloves = 33 -> w_str = 3.03; All Attributes on Total Strength is 1x (3.03), NOT 3x!
  const strOnStr = strExpanded.find((f) => f.statId === 'explicit.stat_4080418644')!;
  const allAttrOnStr = strExpanded.find((f) => f.statId === 'explicit.stat_1379411836')!;
  assert.equal(strOnStr.weight, 3.03);
  assert.equal(allAttrOnStr.weight, 3.03);

  // Total Attributes: Single = 1x (3.03), Dual = 2x (6.06), All Attributes = 3x (9.09)
  assert.equal(attrExpanded.find((f) => f.statId === 'explicit.stat_4080418644')!.weight, 3.03);
  assert.equal(attrExpanded.find((f) => f.statId === 'explicit.stat_2264523604')!.weight, 6.06);
  assert.equal(attrExpanded.find((f) => f.statId === 'explicit.stat_1379411836')!.weight, 9.09);

  // Combine via buildTradePayload -> explicit.stat_4080418644 summed cleanly (1.438 + 3.03 = 4.468) with ZERO duplicates
  const glovesCat = starterDb.categories.find((c) => c.id === 'armour.gloves')!;
  const combinedPayload = buildTradePayload({
    category: glovesCat,
    weightedFilters: [...lifeExpanded, ...strExpanded],
    minWeightSum: 150,
    filters: DEFAULT_QUICK_FILTERS,
  });
  const combinedFilters = combinedPayload.query.stats[0].filters;
  const uniqueIds = new Set(combinedFilters.map((f) => f.id));
  assert.equal(uniqueIds.size, combinedFilters.length);
  const summedStrFilter = combinedFilters.find((f) => f.id === 'explicit.stat_4080418644')!;
  assert.equal(summedStrFilter.value?.weight, 4.468);

  // 6. Fallback Raw REQ + Min constraint on Effective Life (`Min: 150` -> flat Life weight 1, Strength/Dual-Str/All-Attr weight 2)
  const lifeReq = buildPseudoModRequiredConstraint({
    mod: lifePseudo,
    reqMin: 150,
    tradeStats: nonPseudoTradeStats,
  });
  assert.ok(lifeReq && lifeReq.kind === 'group');
  assert.equal(lifeReq.group.type, 'weight');
  assert.equal(lifeReq.group.value?.min, 150);
  assert.equal(
    lifeReq.group.filters.find((f) => f.id === 'explicit.stat_3299347043')?.value?.weight,
    1
  );
  assert.equal(
    lifeReq.group.filters.find((f) => f.id === 'explicit.stat_4080418644')?.value?.weight,
    2
  );
  assert.equal(
    lifeReq.group.filters.find((f) => f.id === 'explicit.stat_1379411836')?.value?.weight,
    2
  );

  // 7. Ctrl+C Paste Item Evaluation across Effective Life, Total Strength, Total Attributes & Resistances (Runes excluded!)
  const copiedGloves = `Item Class: Gloves
Rarity: Rare
Titan Grip
Expert Riveted Mitts
--------
Armour: 164
--------
Item Level: 81
--------
+20 to Strength (rune)
--------
+90 to maximum Life
+25 to Strength
+10 to Strength and Intelligence
+5 to all Attributes
+40% to Fire Resistance
+12% to all Elemental Resistances
20% increased Rarity of Items found`;

  const parsed = parsePoe2ItemText(copiedGloves, starterDb);
  // Rune Strength (+20) MUST be excluded!
  // Str = 25 + 10 + 5 = 40; Int = 10 + 5 = 15; Dex = 5; Total Attr = 60
  // Effective Life = 90 + 2 * 40 = 170
  assert.equal(parsed.pseudoTotals.totalStrength, 40);
  assert.equal(parsed.pseudoTotals.totalIntelligence, 15);
  assert.equal(parsed.pseudoTotals.totalDexterity, 5);
  assert.equal(parsed.pseudoTotals.totalAttributes, 60);
  assert.equal(parsed.pseudoTotals.flatMaxLife, 90);
  assert.equal(parsed.pseudoTotals.effectiveMaxLife, 170);
  assert.equal(parsed.pseudoTotals.totalEleRes, 76); // 40 + 12*3
  assert.equal(parsed.pseudoTotals.totalRarity, 20);

  const evalRes = evaluateItemInPreset({
    parsed,
    activeCategoryId: 'armour.gloves',
    activeCategoryLabel: 'Gloves',
    resolvedSelectedMods: [
      { mod: lifePseudo, multiplier: 1.0, required: true, reqMin: '150' },
      { mod: strPseudo, multiplier: 1.0, required: true, reqMin: '45' },
    ],
    maxIlvl: 82,
    vmaxOverrides: {},
    thresholdCalc: calculateWeightedSumThreshold([1.0, 1.0], {
      targetMatchedMods: 2,
      targetPerfectionPct: 85,
      manualMinOverride: '',
      isMinCleared: false,
    }),
    database: starterDb,
    manualMappings: {},
  });

  const lifeEvalRow = evalRes.rows.find((r) => r.mod.pseudoKind === 'total_max_life')!;
  const strEvalRow = evalRes.rows.find((r) => r.mod.pseudoKind === 'total_strength')!;
  assert.equal(lifeEvalRow.rolledValue, 170);
  assert.equal(lifeEvalRow.reqPassed, true); // 170 >= 150
  assert.equal(strEvalRow.rolledValue, 40);
  assert.equal(strEvalRow.reqPassed, false); // 40 < 45
  assert.equal(evalRes.allReqsPassed, false);
});

test('v1.014 O(1) StatLookupIndex maps, WeakMap caching, and fast buildAllPseudoMods on 5,000+ Trade stats', () => {
  const coreStats: TradeStatEntry[] = [
    { id: 'explicit.stat_3299347043', text: '+# to maximum Life', type: 'explicit' },
    { id: 'implicit.stat_3299347043', text: '+# to maximum Life', type: 'implicit' },
    { id: 'desecrated.stat_3299347043', text: '+# to maximum Life', type: 'desecrated' },
    { id: 'explicit.stat_1050105434', text: '+# to maximum Mana', type: 'explicit' },
    { id: 'explicit.stat_4080418644', text: '+# to Strength', type: 'explicit' },
    { id: 'explicit.stat_3261801346', text: '+# to Dexterity', type: 'explicit' },
    { id: 'explicit.stat_328541901', text: '+# to Intelligence', type: 'explicit' },
    { id: 'explicit.stat_1379411836', text: '+# to all Attributes', type: 'explicit' },
    { id: 'explicit.stat_3372524247', text: '+#% to Fire Resistance', type: 'explicit' },
    { id: 'explicit.stat_4220027924', text: '+#% to Cold Resistance', type: 'explicit' },
    { id: 'explicit.stat_1671376347', text: '+#% to Lightning Resistance', type: 'explicit' },
    { id: 'explicit.stat_2923486259', text: '+#% to Chaos Resistance', type: 'explicit' },
    { id: 'explicit.stat_2901986750', text: '+#% to all Elemental Resistances', type: 'explicit' },
    { id: 'explicit.stat_3917489142', text: '#% increased Rarity of Items found', type: 'explicit' },
    { id: 'explicit.stat_3981240776', text: '+# to Spirit', type: 'explicit' },
    { id: 'explicit.stat_1573130764', text: 'Adds # to # Fire Damage to Attacks', type: 'explicit' },
    { id: 'explicit.stat_4067062424', text: 'Adds # to # Cold Damage to Attacks', type: 'explicit' },
    { id: 'explicit.stat_1754445556', text: 'Adds # to # Lightning Damage to Attacks', type: 'explicit' },
    { id: 'explicit.stat_extra_fire', text: 'Gain #% of Damage as Extra Fire Damage', type: 'explicit' },
    { id: 'explicit.stat_extra_cold', text: 'Gain #% of Damage as Extra Cold Damage', type: 'explicit' },
    { id: 'explicit.stat_extra_light', text: 'Gain #% of Damage as Extra Lightning Damage', type: 'explicit' },
  ];

  const fillerStats: TradeStatEntry[] = [];
  const types = ['explicit', 'implicit', 'desecrated', 'enchant', 'fractured', 'crafted'];
  for (let i = 0; i < 5000; i++) {
    const t = types[i % types.length];
    fillerStats.push({
      id: `${t}.stat_filler_${i}`,
      text: `+#% increased Synthetic Filler Metric Alpha ${i} while Active`,
      type: t,
    });
  }
  const largeTradeStats: TradeStatEntry[] = [...fillerStats, ...coreStats];

  // 1. O(1) index maps (`byId`, `byNormalizedText`, `byTypeAndNormalizedText`)
  const idx1 = getOrBuildStatLookupIndex(largeTradeStats);
  const idx2 = getOrBuildStatLookupIndex(largeTradeStats);
  assert.strictEqual(idx1, idx2, 'WeakMap cache must return identical StatLookupIndex for same tradeStats ref');

  assert.equal(idx1.byId.get('explicit.stat_3299347043')?.text, '+# to maximum Life');
  assert.equal(idx1.byNormalizedText.get('# to maximum life')?.length, 3);
  assert.equal(
    idx1.byTypeAndNormalizedText.get('explicit::# to maximum life')?.[0]?.id,
    'explicit.stat_3299347043'
  );
  assert.equal(
    idx1.byTypeAndNormalizedText.get('implicit::# to maximum life')?.[0]?.id,
    'implicit.stat_3299347043'
  );
  assert.equal(
    idx1.byTypeAndNormalizedText.get('desecrated::# to maximum life')?.[0]?.id,
    'desecrated.stat_3299347043'
  );

  // 2. Build all pseudo mods 10 consecutive times against 5,021 stats using the indexed path
  const starterDb = createStarterDatabase();
  const gloveMods = starterDb.modsByCategory['armour.gloves'] ?? [];

  const t0 = performance.now();
  let lastResult: ModDefinition[] = [];
  for (let run = 0; run < 10; run++) {
    lastResult = buildAllPseudoMods({
      categoryId: 'armour.gloves',
      categoryMods: gloveMods,
      maxIlvl: 82,
      tradeStats: largeTradeStats,
      statIndex: idx1,
    });
  }
  const elapsedMs = performance.now() - t0;

  assert.ok(lastResult.length >= 6, 'Should build normalized pseudo mods for gloves');
  assert.ok(
    elapsedMs < 250,
    `Expected 10 indexed buildAllPseudoMods runs on 5,021 stats to finish in <250ms, took ${elapsedMs.toFixed(1)}ms`
  );

  // 3. Exact parity check: calling without explicit statIndex (via WeakMap) yields identical components
  const viaWeakMap = buildAllPseudoMods({
    categoryId: 'armour.gloves',
    categoryMods: gloveMods,
    maxIlvl: 82,
    tradeStats: largeTradeStats,
  });
  assert.deepEqual(
    viaWeakMap.map((m) => ({
      kind: m.pseudoKind,
      components: m.pseudoMeta?.components,
    })),
    lastResult.map((m) => ({
      kind: m.pseudoKind,
      components: m.pseudoMeta?.components,
    }))
  );
});

test('v1.015 dynamic multi-group COUNT click cycle prevents orphan empty groups and clamps group Mins', () => {
  // Single selected mod: Off -> REQ -> NOT -> COUNT 1 -> Off (never creates orphan COUNT 2!)
  let mods: Array<{
    modId: string;
    multiplier: number;
    mode: 'weighted' | 'req' | 'not' | 'count';
    countGroup?: number;
    required: boolean;
    reqMin: string;
  }> = [{ modId: 'a', multiplier: 1, mode: 'weighted', required: false, reqMin: '' }];
  assert.deepEqual(getAvailableCountGroupsForMod(mods, 'a'), [1]);

  let step = getNextModConstraintState(mods, 'a');
  assert.deepEqual(step, { mode: 'req' });
  mods = [{ ...mods[0], mode: step.mode, countGroup: step.countGroup, required: true }];

  step = getNextModConstraintState(mods, 'a');
  assert.deepEqual(step, { mode: 'not' });
  mods = [{ ...mods[0], mode: step.mode, countGroup: step.countGroup, required: false }];

  step = getNextModConstraintState(mods, 'a');
  assert.deepEqual(step, { mode: 'count', countGroup: 1 });
  assert.equal(getModeButtonLabel(step.mode, step.countGroup), 'COUNT 1');
  mods = [{ ...mods[0], mode: step.mode, countGroup: step.countGroup, required: false }];

  // Sole member in COUNT 1 wraps directly back to Off
  step = getNextModConstraintState(mods, 'a');
  assert.deepEqual(step, { mode: 'weighted' });

  // Multi-mod scenario: Mod A is in COUNT 1 -> Mod B gets available [1, 2]
  const multiMods = [
    { modId: 'a', multiplier: 1, mode: 'count' as const, countGroup: 1, required: false, reqMin: '' },
    { modId: 'b', multiplier: 1, mode: 'not' as const, required: false, reqMin: '' },
    { modId: 'c', multiplier: 1, mode: 'weighted' as const, required: false, reqMin: '' },
  ];
  assert.deepEqual(getAvailableCountGroupsForMod(multiMods, 'b'), [1, 2]);
  assert.deepEqual(getNextModConstraintState(multiMods, 'b'), { mode: 'count', countGroup: 1 });

  const bothInC1 = [
    multiMods[0],
    { modId: 'b', multiplier: 1, mode: 'count' as const, countGroup: 1, required: false, reqMin: '' },
    multiMods[2],
  ];
  // With Mod A still in COUNT 1, clicking Mod B advances to COUNT 2
  assert.deepEqual(getNextModConstraintState(bothInC1, 'b'), { mode: 'count', countGroup: 2 });

  const c1AndC2 = [
    multiMods[0],
    { modId: 'b', multiplier: 1, mode: 'count' as const, countGroup: 2, required: false, reqMin: '' },
    multiMods[2],
  ];
  // Clicking Mod B in COUNT 2 wraps back to Off; Mod C sees [1, 2, 3]
  assert.deepEqual(getNextModConstraintState(c1AndC2, 'b'), { mode: 'weighted' });
  assert.deepEqual(getAvailableCountGroupsForMod(c1AndC2, 'c'), [1, 2, 3]);

  // Active COUNT group clamping (effectiveMin clamped to [1, memberCount])
  const activeGroups = getActiveCountGroups(bothInC1, { 1: 5, 2: 2 });
  assert.equal(activeGroups.length, 1);
  assert.deepEqual(activeGroups[0], { group: 1, memberCount: 2, effectiveMin: 2, rawMin: 5 });

  // Legacy required: true migrates to mode: 'req'
  assert.deepEqual(resolveModConstraintMode({ required: true }), { mode: 'req' });
  assert.deepEqual(resolveModConstraintMode({ mode: 'count', countGroup: 99 }), {
    mode: 'count',
    countGroup: 6,
  });
});

test('v1.015 buildTradePayload emits weight, and, not, and multiple count groups with Pseudo expansion and Mult=0 omission', () => {
  const starterDb = createStarterDatabase();
  const glovesCat = starterDb.categories.find((c) => c.id === 'armour.gloves')!;
  const gloveMods = starterDb.modsByCategory['armour.gloves'] ?? [];
  const pseudos = buildAllPseudoMods({
    categoryId: 'armour.gloves',
    categoryMods: gloveMods,
    maxIlvl: 82,
    tradeStats: starterDb.tradeStats,
  });
  const totalEleRes = pseudos.find((m) => m.pseudoKind === 'total_ele_res')!;
  assert.ok(totalEleRes);

  // Native Pseudo NOT / COUNT emits 1 single native `pseudo.*` ID; fallback (no pseudo.*) expands deduplicated constituent IDs
  const nativeEleStatIds = resolvePseudoModStatIds({
    mod: totalEleRes,
    tradeStats: starterDb.tradeStats,
  });
  assert.deepEqual(nativeEleStatIds, ['pseudo.pseudo_total_elemental_resistance']);

  const nonPseudoStats = starterDb.tradeStats.filter((s) => s.type !== 'pseudo');
  const fallbackPseudos = buildAllPseudoMods({
    categoryId: 'armour.gloves',
    categoryMods: gloveMods,
    maxIlvl: 82,
    tradeStats: nonPseudoStats,
  });
  const fallbackTotalEleRes = fallbackPseudos.find((m) => m.pseudoKind === 'total_ele_res')!;

  const eleStatIds = resolvePseudoModStatIds({
    mod: fallbackTotalEleRes,
    tradeStats: nonPseudoStats,
  });
  assert.ok(eleStatIds.length >= 3);
  assert.equal(new Set(eleStatIds).size, eleStatIds.length);

  // Build payload combining Weighted + REQ + NOT (with Pseudo) + COUNT 1 + COUNT 2
  const payload = buildTradePayload({
    category: glovesCat,
    weightedFilters: [
      { statId: 'explicit.stat_life', weight: 0.719 },
      { statId: 'explicit.stat_atk_spd', weight: 6.25 },
    ],
    requiredFilters: [{ statId: 'explicit.stat_life', min: 100 }],
    notFilters: [
      { statId: 'explicit.stat_thorns' },
      { statId: 'explicit.stat_thorns' }, // duplicate must be deduplicated
      ...eleStatIds.map((statId) => ({ statId })),
    ],
    countGroups: [
      {
        group: 1,
        min: 2,
        filters: [
          { statId: 'explicit.stat_fire_res', min: 30 },
          { statId: 'explicit.stat_cold_res', min: 30 },
          { statId: 'explicit.stat_light_res' },
        ],
      },
      {
        group: 2,
        min: 1,
        filters: [
          { statId: 'explicit.stat_str' },
          { statId: 'explicit.stat_dex' },
        ],
      },
    ],
    minWeightSum: 150,
    filters: DEFAULT_QUICK_FILTERS,
  });

  const weightGroup = payload.query.stats.find((g) => g.type === 'weight')!;
  const andGroup = payload.query.stats.find((g) => g.type === 'and')!;
  const notGroup = payload.query.stats.find((g) => g.type === 'not')!;
  const countGroups = payload.query.stats.filter((g) => g.type === 'count');

  assert.ok(weightGroup);
  assert.equal(weightGroup.value?.min, 150);
  assert.equal(weightGroup.filters.length, 2);

  assert.ok(andGroup);
  assert.deepEqual(andGroup.filters, [{ id: 'explicit.stat_life', value: { min: 100 } }]);

  assert.ok(notGroup);
  assert.equal(notGroup.filters.length, 1 + eleStatIds.length);
  assert.equal(notGroup.filters[0].id, 'explicit.stat_thorns');

  assert.equal(countGroups.length, 2);
  assert.equal(countGroups[0].value?.min, 2);
  assert.equal(countGroups[0].filters.length, 3);
  assert.deepEqual(countGroups[0].filters[0], { id: 'explicit.stat_fire_res', value: { min: 30 } });
  assert.deepEqual(countGroups[0].filters[2], { id: 'explicit.stat_light_res' });
  assert.equal(countGroups[1].value?.min, 1);
  assert.equal(countGroups[1].filters.length, 2);
});

test('v1.015 Paste Item evaluator enforces NOT exclusion (excludes from score & Top-N Max) and COUNT group minimums', () => {
  const starterDb = createStarterDatabase();
  const gloveMods = starterDb.modsByCategory['armour.gloves'] ?? [];
  const lifeMod = gloveMods.find((m) => m.id.includes('max_life'))!;
  const fireResMod = gloveMods.find((m) => m.id.includes('fire_res'))!;
  const coldResMod = gloveMods.find((m) => m.id.includes('cold_res'))!;
  const lightResMod = gloveMods.find((m) => m.id.includes('lightning_res'))!;
  assert.ok(lifeMod && fireResMod && coldResMod && lightResMod);

  const itemText = `Item Class: Gloves
Rarity: Rare
Brimstone Fist
Expert Riveted Mitts
--------
Item Level: 81
--------
+110 to maximum Life
+40% to Fire Resistance
+35% to Cold Resistance`;

  const parsed = parsePoe2ItemText(itemText, starterDb);
  assert.equal(parsed.isValid, true);

  // Case A: Fire Res is marked NOT, Cold + Lightning are in COUNT 1 (min 1)
  // Item HAS Fire Res -> must fail NOT check & overallPassed=false; NOT mod excluded from score & Top-N Max
  const evalFailNot = evaluateItemInPreset({
    parsed,
    activeCategoryId: 'armour.gloves',
    activeCategoryLabel: 'Gloves',
    resolvedSelectedMods: [
      { mod: lifeMod, multiplier: 1.0, mode: 'weighted', required: false, reqMin: '' },
      { mod: fireResMod, multiplier: 1.0, mode: 'not', required: false, reqMin: '' },
      { mod: coldResMod, multiplier: 1.0, mode: 'count', countGroup: 1, required: false, reqMin: '30' },
      { mod: lightResMod, multiplier: 1.0, mode: 'count', countGroup: 1, required: false, reqMin: '30' },
    ],
    countGroupMins: { 1: 1 },
    maxIlvl: 82,
    vmaxOverrides: {},
    thresholdCalc: calculateWeightedSumThreshold([1.0, 1.0, 1.0], {
      targetMatchedMods: 2,
      targetPerfectionPct: 50,
      manualMinOverride: '50',
      isMinCleared: false,
    }),
    database: starterDb,
    manualMappings: {},
  });

  const fireRow = evalFailNot.rows.find((r) => r.mod.id === fireResMod.id)!;
  assert.equal(fireRow.mode, 'not');
  assert.equal(fireRow.points, 0);
  assert.equal(fireRow.notViolated, true);
  assert.equal(evalFailNot.allNotsPassed, false);
  assert.equal(evalFailNot.allCountsPassed, true);
  assert.equal(evalFailNot.countGroupResults.length, 1);
  assert.deepEqual(evalFailNot.countGroupResults[0], {
    group: 1,
    memberCount: 2,
    matchedCount: 1,
    requiredMin: 1,
    passed: true,
  });
  assert.equal(evalFailNot.overallPassed, false);

  // Case B: Lightning Res is marked NOT (absent -> OK), Cold + Fire are in COUNT 1 with min 2 (both hit -> PASS)
  const evalPassAll = evaluateItemInPreset({
    parsed,
    activeCategoryId: 'armour.gloves',
    activeCategoryLabel: 'Gloves',
    resolvedSelectedMods: [
      { mod: lifeMod, multiplier: 1.0, mode: 'weighted', required: false, reqMin: '' },
      { mod: lightResMod, multiplier: 1.0, mode: 'not', required: false, reqMin: '' },
      { mod: fireResMod, multiplier: 1.0, mode: 'count', countGroup: 1, required: false, reqMin: '35' },
      { mod: coldResMod, multiplier: 1.0, mode: 'count', countGroup: 1, required: false, reqMin: '30' },
    ],
    countGroupMins: { 1: 2 },
    maxIlvl: 82,
    vmaxOverrides: {},
    thresholdCalc: calculateWeightedSumThreshold([1.0, 1.0, 1.0], {
      targetMatchedMods: 2,
      targetPerfectionPct: 50,
      manualMinOverride: '50',
      isMinCleared: false,
    }),
    database: starterDb,
    manualMappings: {},
  });

  assert.equal(evalPassAll.allNotsPassed, true);
  assert.equal(evalPassAll.allCountsPassed, true);
  assert.equal(evalPassAll.countGroupResults[0].matchedCount, 2);
  assert.equal(evalPassAll.overallPassed, true);

  // Case C: COUNT 1 requires min 2, but Cold min is 40 (item has 35 -> only 1/2 hit -> FAIL)
  const evalFailCount = evaluateItemInPreset({
    parsed,
    activeCategoryId: 'armour.gloves',
    activeCategoryLabel: 'Gloves',
    resolvedSelectedMods: [
      { mod: lifeMod, multiplier: 1.0, mode: 'weighted', required: false, reqMin: '' },
      { mod: fireResMod, multiplier: 1.0, mode: 'count', countGroup: 1, required: false, reqMin: '35' },
      { mod: coldResMod, multiplier: 1.0, mode: 'count', countGroup: 1, required: false, reqMin: '40' },
    ],
    countGroupMins: { 1: 2 },
    maxIlvl: 82,
    vmaxOverrides: {},
    thresholdCalc: calculateWeightedSumThreshold([1.0, 1.0, 1.0], {
      targetMatchedMods: 2,
      targetPerfectionPct: 50,
      manualMinOverride: '50',
      isMinCleared: false,
    }),
    database: starterDb,
    manualMappings: {},
  });

  assert.equal(evalFailCount.allCountsPassed, false);
  assert.equal(evalFailCount.countGroupResults[0].matchedCount, 1);
  assert.equal(evalFailCount.countGroupResults[0].requiredMin, 2);
  assert.equal(evalFailCount.overallPassed, false);
});

test('v1.015 persistence, migration, backup JSON, duplicate preset, and Share Setup (#s=...) preserve REQ, NOT, COUNT, and countGroupMins', () => {
  const starterDb = createStarterDatabase();
  const gloveMods = starterDb.modsByCategory['armour.gloves'] ?? [];
  const lifeMod = gloveMods.find((m) => m.id.includes('max_life'))!;
  const fireResMod = gloveMods.find((m) => m.id.includes('fire_res'))!;
  const coldResMod = gloveMods.find((m) => m.id.includes('cold_res'))!;
  const lightResMod = gloveMods.find((m) => m.id.includes('lightning_res'))!;

  // 1. Legacy migration (required: true without mode -> mode: 'req')
  const migrated = normalizeSavedSelectedMods([
    { modId: lifeMod.id, multiplier: 1.5, required: true, reqMin: '100' },
    { modId: fireResMod.id, multiplier: 1.0, mode: 'not', required: false, reqMin: '' },
    { modId: coldResMod.id, multiplier: 1.0, mode: 'count', countGroup: 1, required: false, reqMin: '30' },
    { modId: lightResMod.id, multiplier: 0.5, mode: 'count', countGroup: 2, required: false, reqMin: '' },
  ]);
  assert.equal(migrated[0].mode, 'req');
  assert.equal(migrated[0].required, true);
  assert.equal(migrated[0].reqMin, '100');
  assert.equal(migrated[1].mode, 'not');
  assert.equal(Boolean(migrated[1].required), false);
  assert.equal(migrated[2].mode, 'count');
  assert.equal(migrated[2].countGroup, 1);
  assert.equal(migrated[2].reqMin, '30');
  assert.equal(migrated[3].mode, 'count');
  assert.equal(migrated[3].countGroup, 2);

  // 2. Backup JSON & Duplicate Preset round-trip
  const preset: SavedPreset = {
    id: 'preset-v1015',
    name: 'Count & Not Test',
    folderId: null,
    order: 0,
    createdAt: '2026-12-06T00:00:00.000Z',
    updatedAt: '2026-12-06T00:00:00.000Z',
    categoryId: 'armour.gloves',
    defenseSubtype: 'str',
    baseType: '',
    maxIlvl: 82,
    selectedMods: migrated,
    countGroupMins: normalizeCountGroupMins({ 1: 1, 2: 1 }),
    threshold: DEFAULT_THRESHOLD_SETTINGS,
    filters: DEFAULT_QUICK_FILTERS,
    tradeUrl: 'https://www.pathofexile.com/trade2/search/poe2/Standard',
  };

  const backup = createBackupPayload([], [preset], {}, [], {});
  const parsedBackup = parseBackupJson(JSON.stringify(backup));
  assert.deepEqual(parsedBackup.presets[0].countGroupMins, { 1: 1, 2: 1 });
  assert.equal(parsedBackup.presets[0].selectedMods[1].mode, 'not');
  assert.equal(parsedBackup.presets[0].selectedMods[2].mode, 'count');
  assert.equal(parsedBackup.presets[0].selectedMods[2].countGroup, 1);

  const dup = duplicatePresetInList([preset], [], preset.id, 'Count & Not Copy', null);
  assert.ok(dup.duplicated);
  assert.deepEqual(dup.duplicated!.countGroupMins, { 1: 1, 2: 1 });
  assert.notEqual(dup.duplicated!.countGroupMins, preset.countGroupMins);

  // 3. Share Setup (#s=...) round-trip
  const modMap = new Map(gloveMods.map((m) => [m.id, m]));
  const hash = encodeSharedSetupToHash({
    categoryId: 'armour.gloves',
    defenseSubtype: 'str',
    baseType: '',
    maxIlvl: 82,
    selectedMods: migrated,
    countGroupMins: { 1: 2, 2: 1 },
    categoryModById: modMap,
    manualMappings: {},
    threshold: DEFAULT_THRESHOLD_SETTINGS,
    filters: DEFAULT_QUICK_FILTERS,
  });
  const decoded = decodeSharedSetupFromHash(hash);
  assert.ok(decoded);
  assert.deepEqual(decoded!.countGroupMins, { 1: 2, 2: 1 });
  assert.equal(decoded!.selectedMods[0].mode, 'req');
  assert.equal(decoded!.selectedMods[0].reqMin, '100');
  assert.equal(decoded!.selectedMods[1].mode, 'not');
  assert.equal(decoded!.selectedMods[2].mode, 'count');
  assert.equal(decoded!.selectedMods[2].countGroup, 1);
  assert.equal(decoded!.selectedMods[2].reqMin, '30');
  assert.equal(decoded!.selectedMods[3].mode, 'count');
  assert.equal(decoded!.selectedMods[3].countGroup, 2);

  // Resolve back into category mods cleanly
  const rehydrated = resolveSelectedModsForCategory(decoded!.selectedMods, gloveMods, {});
  assert.equal(rehydrated.length, 4);
  assert.equal(rehydrated[1].mode, 'not');
  assert.equal(rehydrated[2].mode, 'count');
  assert.equal(rehydrated[2].countGroup, 1);
});

test('v1.016 Holistic Defence ceiling math: 20% Q 0-rune formula, ignores Life/Mana/Stun hybrids, handles hybrid Both mode & maxReqLvl base filtering', () => {
  const bases = [
    {
      name: 'Low Plate',
      dropLevel: 20,
      defenseSubtype: 'str' as const,
      sortPower: 200,
      summary: 'Lvl 20 · 200 AR',
      requirements: { level: 20 },
      defences: { armour: { min: 200, max: 200 } },
    },
    {
      name: 'Expert Steel Plate',
      dropLevel: 78,
      defenseSubtype: 'str' as const,
      sortPower: 500,
      summary: 'Lvl 78 · 500 AR',
      requirements: { level: 78 },
      defences: { armour: { min: 500, max: 500 } },
    },
    {
      name: 'Expert Hybrid Vest',
      dropLevel: 78,
      defenseSubtype: 'str_int' as const,
      sortPower: 450,
      summary: 'Lvl 78 · 300 AR · 120 ES',
      requirements: { level: 78 },
      defences: {
        armour: { min: 300, max: 300 },
        energyShield: { min: 120, max: 120 },
      },
    },
  ];

  const mods: ModDefinition[] = [
    {
      id: 'flat_ar',
      group: 'BaseLocalDefences',
      categoryId: 'armour.chest',
      text: '+# to Armour (Local)',
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: false,
      isLocal: true,
      defenseSubtypes: ['str', 'str_int'],
      tiers: [{ id: 't1', name: 'Carapaced', tierNumber: 1, requiredLevel: 80, values: [{ min: 150, max: 200 }] }],
    },
    {
      id: 'inc_ar',
      group: 'DefencesPercent',
      categoryId: 'armour.chest',
      text: '#% increased Armour (Local)',
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: false,
      isLocal: true,
      defenseSubtypes: ['str'],
      tiers: [{ id: 't1', name: 'Unassailable', tierNumber: 1, requiredLevel: 82, values: [{ min: 100, max: 110 }] }],
    },
    // Life hybrid MUST be ignored for 100% pure defence ceiling!
    {
      id: 'hybrid_ar_life',
      group: 'DefencesPercentAndLife',
      categoryId: 'armour.chest',
      text: '#% increased Armour / +# to maximum Life',
      statTexts: ['#% increased Armour', '+# to maximum Life'],
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: false,
      isHybrid: true,
      isLocal: true,
      defenseSubtypes: ['str'],
      tiers: [{ id: 't1', name: 'Mammoth', tierNumber: 1, requiredLevel: 78, values: [{ min: 38, max: 42 }, { min: 30, max: 38 }] }],
    },
    // Stun hybrid MUST be ignored!
    {
      id: 'hybrid_ar_stun',
      group: 'DefencesPercentAndStun',
      categoryId: 'armour.chest',
      text: '#% increased Armour / #% increased Stun Threshold',
      statTexts: ['#% increased Armour', '#% increased Stun Threshold'],
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: false,
      isHybrid: true,
      isLocal: true,
      defenseSubtypes: ['str'],
      tiers: [{ id: 't1', name: 'Unbreakable', tierNumber: 1, requiredLevel: 78, values: [{ min: 38, max: 42 }, { min: 15, max: 20 }] }],
    },
    // Hybrid STR/INT dual prefixes
    {
      id: 'dual_flat_ar_es',
      group: 'BaseLocalArmourAndES',
      categoryId: 'armour.chest',
      text: '+# to Armour / +# to maximum Energy Shield',
      statTexts: ['+# to Armour', '+# to maximum Energy Shield'],
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: false,
      isHybrid: true,
      isLocal: true,
      defenseSubtypes: ['str_int'],
      tiers: [{ id: 't1', name: 'Bastion', tierNumber: 1, requiredLevel: 80, values: [{ min: 80, max: 100 }, { min: 40, max: 50 }] }],
    },
    {
      id: 'dual_inc_ar_es',
      group: 'ArmourAndESPercent',
      categoryId: 'armour.chest',
      text: '#% increased Armour and Energy Shield (Local)',
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: false,
      isLocal: true,
      defenseSubtypes: ['str_int'],
      tiers: [{ id: 't1', name: 'Aegis', tierNumber: 1, requiredLevel: 82, values: [{ min: 90, max: 100 }] }],
    },
  ];
  const modMap = new Map(mods.map((m) => [m.id, m]));

  // Pure STR: includes single best local defence hybrid (+42% AR / +Life or +Stun) with mutual exclusivity:
  // floor((500 + 200) * (1 + (110 + 42)/100) * 1.2) = floor(700 * 2.52 * 1.2) = 2116 (never stacks both hybrids!)
  const strRes = calculateHolisticTarget({
    categoryId: 'armour.chest',
    defenseSubtype: 'str',
    selectedBaseType: '',
    maxIlvl: 85,
    maxReqLvl: '',
    categoryBases: bases,
    categoryMods: mods,
    selectedMods: [{ modId: 'flat_ar', multiplier: 1.0 }],
    modMap,
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 4,
    state: { mode: 'ar', perfectionPct: 70, prefixOverride: 'auto', asOverride: 'auto' },
  });
  assert.equal(strRes.referenceBaseName, 'Expert Steel Plate');
  assert.equal(strRes.stats[0].maxCeiling, 2116);
  assert.equal(strRes.stats[0].targetFloor, Math.round(2116 * 0.7)); // 1481
  assert.equal(strRes.equipmentOverrides.minArmour, '1481');
  assert.match(strRes.rollQualityLabel, /^(?:≈ T|> T)/);
  assert.deepEqual(strRes.overlappingSelectedModIds, ['flat_ar']);
  assert.equal(strRes.localModIds.has('hybrid_ar_life'), true);
  assert.equal(strRes.localModIds.has('hybrid_ar_stun'), true);

  // Target <= white base at 20% Q (floor(500 * 1.2) = 600) -> "≤ white base (0% rolls)"
  const lowPctRes = calculateHolisticTarget({
    categoryId: 'armour.chest',
    defenseSubtype: 'str',
    selectedBaseType: '',
    maxIlvl: 85,
    maxReqLvl: '',
    categoryBases: bases,
    categoryMods: mods,
    selectedMods: [],
    modMap,
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 4,
    state: { mode: 'ar', perfectionPct: 25, prefixOverride: 'auto', asOverride: 'auto' },
  });
  assert.equal(lowPctRes.rollQualityLabel, '≤ white base');

  // maxReqLvl = 40 restricts reference base to Low Plate (Lvl 20, 200 AR)
  const lvlRestricted = calculateHolisticTarget({
    categoryId: 'armour.chest',
    defenseSubtype: 'str',
    selectedBaseType: '',
    maxIlvl: 85,
    maxReqLvl: '40',
    categoryBases: bases,
    categoryMods: mods,
    selectedMods: [],
    modMap,
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 4,
    state: { mode: 'ar', perfectionPct: 70, prefixOverride: 'auto', asOverride: 'auto' },
  });
  assert.equal(lvlRestricted.referenceBaseName, 'Low Plate');
  assert.equal(lvlRestricted.stats[0].maxCeiling, Math.floor((200 + 200) * 2.52 * 1.2));

  // Hybrid STR/INT in 'both' mode evaluates BOTH AR & ES on Expert Hybrid Vest
  const bothRes = calculateHolisticTarget({
    categoryId: 'armour.chest',
    defenseSubtype: 'str_int',
    selectedBaseType: '',
    maxIlvl: 85,
    maxReqLvl: '',
    categoryBases: bases,
    categoryMods: mods,
    selectedMods: [],
    modMap,
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 4,
    state: { mode: 'both', perfectionPct: 70, prefixOverride: 2, asOverride: 'auto' },
  });
  assert.equal(bothRes.referenceBaseName, 'Expert Hybrid Vest');
  assert.equal(bothRes.stats.length, 2);
  // Dual flat (+100 AR / +50 ES) + Dual inc (+100% AR+ES) @ 20% Q:
  // AR = floor((300 + 100) * 2.0 * 1.2) = 960, ES = floor((120 + 50) * 2.0 * 1.2) = 408
  assert.equal(bothRes.stats[0].maxCeiling, 960);
  assert.equal(bothRes.stats[1].maxCeiling, 408);
  assert.equal(bothRes.equipmentOverrides.minArmour, String(Math.round(960 * 0.7)));
  assert.equal(bothRes.equipmentOverrides.minEnergyShield, String(Math.round(408 * 0.7)));
});

test('v1.016 Holistic Weapon DPS math: 20% Quality multiplies ONLY Physical Damage (never elemental) + AS suffix toggle', () => {
  const bases = [
    {
      name: 'Expert Dualstring Bow',
      dropLevel: 78,
      sortPower: 100,
      summary: 'Lvl 78',
      requirements: { level: 78 },
      weapon: { physMin: 60, physMax: 100, attacksPerSecond: 1.2, critChance: 5 },
    },
  ];
  const mods: ModDefinition[] = [
    {
      id: 'w_flat_phys',
      group: 'LocalAddedPhysicalDamage',
      categoryId: 'weapon.bow',
      text: 'Adds # to # Physical Damage (Local)',
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: true,
      isLocal: true,
      tiers: [{ id: 't1', name: 'Flaring', tierNumber: 1, requiredLevel: 77, values: [{ min: 30, max: 40 }, { min: 70, max: 80 }] }], // avg 60
    },
    {
      id: 'w_inc_phys',
      group: 'LocalPhysicalDamagePercent',
      categoryId: 'weapon.bow',
      text: '#% increased Physical Damage (Local)',
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: false,
      isLocal: true,
      tiers: [{ id: 't1', name: 'Merciless', tierNumber: 1, requiredLevel: 82, values: [{ min: 170, max: 175 }] }],
    },
    {
      id: 'w_hyb_phys',
      group: 'LocalPhysicalDamagePercentAndAccuracy',
      categoryId: 'weapon.bow',
      text: '#% increased Physical Damage / +# to Accuracy Rating',
      statTexts: ['#% increased Physical Damage', '+# to Accuracy Rating'],
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: false,
      isHybrid: true,
      isLocal: true,
      tiers: [{ id: 't1', name: 'Dictator', tierNumber: 1, requiredLevel: 82, values: [{ min: 70, max: 75 }, { min: 150, max: 200 }] }],
    },
    {
      id: 'w_flat_fire',
      group: 'LocalAddedFireDamage',
      categoryId: 'weapon.bow',
      text: 'Adds # to # Fire Damage (Local)',
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: true,
      isLocal: true,
      tiers: [{ id: 't1', name: 'Incinerating', tierNumber: 1, requiredLevel: 82, values: [{ min: 80, max: 100 }, { min: 160, max: 200 }] }], // avg 150
    },
    {
      id: 'w_flat_cold',
      group: 'LocalAddedColdDamage',
      categoryId: 'weapon.bow',
      text: 'Adds # to # Cold Damage (Local)',
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: true,
      isLocal: true,
      tiers: [{ id: 't1', name: 'Crystallising', tierNumber: 1, requiredLevel: 82, values: [{ min: 60, max: 80 }, { min: 140, max: 160 }] }], // avg 120
    },
    {
      id: 'w_flat_light',
      group: 'LocalAddedLightningDamage',
      categoryId: 'weapon.bow',
      text: 'Adds # to # Lightning Damage (Local)',
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: true,
      isLocal: true,
      tiers: [{ id: 't1', name: 'Vaporising', tierNumber: 1, requiredLevel: 82, values: [{ min: 10, max: 20 }, { min: 220, max: 280 }] }], // avg 150
    },
    {
      id: 'w_ias',
      group: 'LocalIncreasedAttackSpeed',
      categoryId: 'weapon.bow',
      text: '#% increased Attack Speed (Local)',
      affixType: 'suffix',
      pool: 'base',
      isRangeMod: false,
      isLocal: true,
      tiers: [{ id: 't1', name: 'of Celebration', tierNumber: 1, requiredLevel: 82, values: [{ min: 24, max: 25 }] }],
    },
  ];
  const modMap = new Map(mods.map((m) => [m.id, m]));

  // pDPS with P=3, AS=On: ((80 + 60) * (1 + (175 + 75)/100) * 1.2) * (1.2 * 1.25) = (140 * 3.5 * 1.2) * 1.5 = 588 * 1.5 = 882
  const pdpsRes = calculateHolisticTarget({
    categoryId: 'weapon.bow',
    defenseSubtype: 'all',
    selectedBaseType: '',
    maxIlvl: 85,
    maxReqLvl: '',
    categoryBases: bases,
    categoryMods: mods,
    selectedMods: [],
    modMap,
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 4,
    state: { mode: 'pdps', perfectionPct: 70, prefixOverride: 3, asOverride: 'on' },
  });
  assert.equal(pdpsRes.stats[0].maxCeiling, 882);
  assert.equal(pdpsRes.stats[0].targetFloor, Math.round(882 * 0.7)); // 617
  assert.equal(pdpsRes.equipmentOverrides.minPdps, '617');

  // eDPS with P=3, AS=Off: (150 + 120 + 150) * 1.2 = 420 * 1.2 = 504 (STRICTLY NO * 1.2 quality multiplier!)
  const edpsNoAs = calculateHolisticTarget({
    categoryId: 'weapon.bow',
    defenseSubtype: 'all',
    selectedBaseType: '',
    maxIlvl: 85,
    maxReqLvl: '',
    categoryBases: bases,
    categoryMods: mods,
    selectedMods: [],
    modMap,
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 4,
    state: { mode: 'edps', perfectionPct: 80, prefixOverride: 3, asOverride: 'off' },
  });
  assert.equal(edpsNoAs.stats[0].maxCeiling, 504);
  assert.equal(edpsNoAs.stats[0].targetFloor, Math.round(504 * 0.8)); // 403
  assert.equal(edpsNoAs.equipmentOverrides.minEdps, '403');
  assert.equal(edpsNoAs.localModIds.has('w_ias'), false);

  // Total DPS with P=3, AS=On picks optimal 3 across all 6 prefixes:
  // flatPhys(60) + incPhys(175%) + flatFire(150): (((80+60)*2.75*1.2) + 150) * 1.5 = (462 + 150) * 1.5 = 918 (> 882 all-phys!)
  const totalRes = calculateHolisticTarget({
    categoryId: 'weapon.bow',
    defenseSubtype: 'all',
    selectedBaseType: '',
    maxIlvl: 85,
    maxReqLvl: '',
    categoryBases: bases,
    categoryMods: mods,
    selectedMods: [],
    modMap,
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 4,
    state: { mode: 'dps', perfectionPct: 70, prefixOverride: 3, asOverride: 'on' },
  });
  assert.equal(totalRes.stats[0].maxCeiling, 918);
  assert.equal(totalRes.equipmentOverrides.minDps, String(Math.round(918 * 0.7))); // 643
});

test('v1.016 Conservative Local Slot Budget: Open Prefix/Suffix, REQ, COUNT forced vs mixed, NOT=0, soft weighted clamp >= 1', () => {
  const mkMod = (id: string, affixType: 'prefix' | 'suffix'): ModDefinition => ({
    id,
    group: id,
    categoryId: 'armour.gloves',
    text: id,
    affixType,
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 1, values: [{ min: 10, max: 10 }] }],
  });
  const modMap = new Map<string, ModDefinition>([
    ['p1', mkMod('p1', 'prefix')],
    ['p2', mkMod('p2', 'prefix')],
    ['p3', mkMod('p3', 'prefix')],
    ['s1', mkMod('s1', 'suffix')],
    ['s2', mkMod('s2', 'suffix')],
    ['s3', mkMod('s3', 'suffix')],
    ['local_p', mkMod('local_p', 'prefix')],
  ]);
  const localModIds = new Set(['local_p']);

  // 1. Open Prefix + 1 REQ prefix + 1 NOT prefix (NOT reserves 0!) -> hardPre = 2, autoPrefixBudget = 1
  const r1 = computeLocalSlotBudget({
    selectedMods: [
      { modId: 'p1', multiplier: 1, mode: 'req' },
      { modId: 'p2', multiplier: 0, mode: 'not' },
      { modId: 'local_p', multiplier: 1, mode: 'req' }, // local mod ignored
    ],
    modMap,
    localModIds,
    countGroupMins: {},
    openPrefix: true,
    openSuffix: false,
    targetMatchedMods: 4,
    prefixOverride: 'auto',
    asOverride: 'auto',
  });
  assert.equal(r1.hardPre, 2);
  assert.equal(r1.autoPrefixBudget, 1);

  // 2. COUNT group with 2 prefixes + 0 suffixes, min=2 -> forces 2 prefixes; mixed COUNT group with 2 prefixes + 2 suffixes, min=2 -> forces 0 prefixes!
  const rCountForced = computeLocalSlotBudget({
    selectedMods: [
      { modId: 'p1', multiplier: 1, mode: 'count', countGroup: 1 },
      { modId: 'p2', multiplier: 1, mode: 'count', countGroup: 1 },
    ],
    modMap,
    localModIds,
    countGroupMins: { 1: 2 },
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 4,
    prefixOverride: 'auto',
    asOverride: 'auto',
  });
  assert.equal(rCountForced.hardPre, 2);
  assert.equal(rCountForced.autoPrefixBudget, 1);

  const rCountMixed = computeLocalSlotBudget({
    selectedMods: [
      { modId: 'p1', multiplier: 1, mode: 'count', countGroup: 1 },
      { modId: 'p2', multiplier: 1, mode: 'count', countGroup: 1 },
      { modId: 's1', multiplier: 1, mode: 'count', countGroup: 1 },
      { modId: 's2', multiplier: 1, mode: 'count', countGroup: 1 },
    ],
    modMap,
    localModIds,
    countGroupMins: { 1: 2 },
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 2,
    prefixOverride: 'auto',
    asOverride: 'auto',
  });
  assert.equal(rCountMixed.hardPre, 0);
  assert.equal(rCountMixed.autoPrefixBudget, 3);

  // 3. Soft weighted prefixes: 3 weighted suffixes + 1 weighted prefix, targetN=4 -> softPre=1 -> autoPrefixBudget=2
  const rSoft = computeLocalSlotBudget({
    selectedMods: [
      { modId: 'p1', multiplier: 1, mode: 'weighted' },
      { modId: 's1', multiplier: 1, mode: 'weighted' },
      { modId: 's2', multiplier: 1, mode: 'weighted' },
      { modId: 's3', multiplier: 1, mode: 'weighted' },
    ],
    modMap,
    localModIds,
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 4,
    prefixOverride: 'auto',
    asOverride: 'auto',
  });
  assert.equal(rSoft.softPre, 1);
  assert.equal(rSoft.autoPrefixBudget, 2);

  // 4. Hard reserved prefixes >= 3 -> autoPrefixBudget = 0; hard reserved suffixes >= 3 -> autoAsBudget = 0
  const rFull = computeLocalSlotBudget({
    selectedMods: [
      { modId: 'p1', multiplier: 1, mode: 'req' },
      { modId: 'p2', multiplier: 1, mode: 'req' },
      { modId: 's1', multiplier: 1, mode: 'req' },
      { modId: 's2', multiplier: 1, mode: 'req' },
    ],
    modMap,
    localModIds,
    countGroupMins: {},
    openPrefix: true,
    openSuffix: true,
    targetMatchedMods: 4,
    prefixOverride: 'auto',
    asOverride: 'auto',
  });
  assert.equal(rFull.hardPre, 3);
  assert.equal(rFull.autoPrefixBudget, 0);
  assert.equal(rFull.hardSuf, 3);
  assert.equal(rFull.autoAsBudget, 0);
  assert.equal(rFull.effectiveAsBudget, 0);
});

test('v1.016 Dynamic Sort Order payloads, category/defense adaptation, and Holistic preset/backup/Share Setup persistence', () => {
  // 1. Category gating & dynamic sort options
  assert.equal(getHolisticKind('armour.gloves'), 'defence');
  assert.equal(getHolisticKind('armour.focus'), 'defence');
  assert.equal(getHolisticKind('weapon.bow'), 'weapon');
  assert.equal(getHolisticKind('accessory.ring'), null);
  assert.equal(getHolisticKind('weapon.wand'), null);
  assert.equal(getHolisticKind('weapon.sceptre'), null);

  assert.deepEqual(getAvailableHolisticModes('armour.gloves', 'str_int'), ['both', 'ar', 'es']);
  assert.deepEqual(getAvailableHolisticModes('armour.focus', 'all'), ['es']);
  assert.deepEqual(getAvailableHolisticModes('armour.buckler', 'all'), ['ev']);
  assert.deepEqual(getAvailableHolisticModes('weapon.bow', 'all'), ['pdps', 'edps', 'dps']);
  assert.deepEqual(getAvailableHolisticModes('accessory.ring', 'all'), []);

  assert.deepEqual(getAvailableSortOptions('armour.gloves', 'str_int'), [
    'weight_desc',
    'price_asc',
    'ar_desc',
    'es_desc',
  ]);
  assert.deepEqual(getAvailableSortOptions('weapon.bow', 'all'), [
    'weight_desc',
    'price_asc',
    'pdps_desc',
    'edps_desc',
    'dps_desc',
  ]);
  assert.deepEqual(getAvailableSortOptions('accessory.ring', 'all'), ['weight_desc', 'price_asc']);

  // Adaptation on defense/category switch
  assert.equal(adaptHolisticModeForContext('ar', 'armour.gloves', 'dex'), 'ev');
  assert.equal(adaptHolisticModeForContext('ar', 'armour.gloves', 'str_int'), 'ar');
  assert.equal(adaptHolisticModeForContext('ar', 'accessory.ring', 'all'), 'off');
  assert.equal(adaptSortOptionForContext('ar_desc', 'armour.gloves', 'dex'), 'weight_desc');
  assert.equal(adaptSortOptionForContext('pdps_desc', 'accessory.ring', 'all'), 'weight_desc');

  // 2. Trade API payload sort keys (even with 0 weighted filters!) & auto-synced equipment_filters
  const glovesCat = POE2_CATEGORIES.find((c) => c.id === 'armour.gloves')!;
  const bowCat = POE2_CATEGORIES.find((c) => c.id === 'weapon.bow')!;
  const ringCat = POE2_CATEGORIES.find((c) => c.id === 'accessory.ring')!;

  const syncedArmourFilters = applyHolisticEquipmentOverrides(
    { ...DEFAULT_QUICK_FILTERS, sort: 'ar_desc' },
    { minArmour: '420' }
  );
  const arPayload = buildTradePayload({
    category: glovesCat,
    weightedFilters: [],
    minWeightSum: undefined,
    filters: syncedArmourFilters,
  });
  assert.deepEqual(arPayload.sort, { ar: 'desc' });
  assert.deepEqual(arPayload.query.filters.equipment_filters, { filters: { ar: { min: 420 } } });

  const pdpsPayload = buildTradePayload({
    category: bowCat,
    weightedFilters: [],
    minWeightSum: undefined,
    filters: { ...DEFAULT_QUICK_FILTERS, sort: 'pdps_desc', minPdps: '610' },
  });
  assert.deepEqual(pdpsPayload.sort, { pdps: 'desc' });
  assert.deepEqual(pdpsPayload.query.filters.equipment_filters, { filters: { pdps: { min: 610 } } });

  // Invalid equipment sort on Ring falls back safely
  const ringPayload = buildTradePayload({
    category: ringCat,
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 1 }],
    minWeightSum: 80,
    filters: { ...DEFAULT_QUICK_FILTERS, sort: 'ar_desc' },
  });
  assert.deepEqual(ringPayload.sort, { 'statgroup.0': 'desc' });

  // 3. Persistence round-trip: SavedPreset, duplicate, backup JSON, legacy fallback, and Share Setup (#s=...)
  const holisticState = {
    mode: 'both' as const,
    perfectionPct: 75,
    prefixOverride: 2 as const,
    asOverride: 'auto' as const,
    excludeInflatingRunes: true,
  };
  const preset: SavedPreset = {
    id: 'p-holistic-1',
    name: 'Hybrid Chest Target',
    note: '',
    folderId: null,
    order: 0,
    createdAt: '2026-12-06T00:00:00.000Z',
    updatedAt: '2026-12-06T00:00:00.000Z',
    categoryId: 'armour.chest',
    defenseSubtype: 'str_int',
    baseType: '',
    maxIlvl: 85,
    selectedMods: [],
    threshold: DEFAULT_THRESHOLD_SETTINGS,
    filters: { ...DEFAULT_QUICK_FILTERS, sort: 'es_desc' },
    holisticTarget: holisticState,
    tradeUrl: 'https://www.pathofexile.com/trade2/search/poe2/Standard',
  };

  const backup = createBackupPayload([], [preset], {});
  const parsed = parseBackupJson(JSON.stringify(backup));
  assert.deepEqual(parsed.presets[0].holisticTarget, holisticState);
  assert.equal(parsed.presets[0].filters.sort, 'es_desc');

  // Legacy preset without holisticTarget defaults safely to mode: 'off'
  assert.deepEqual(normalizeHolisticTarget(undefined), DEFAULT_HOLISTIC_TARGET);

  const dup = duplicatePresetInList([preset], [], preset.id, 'Hybrid Copy', null);
  assert.deepEqual(dup.duplicated?.holisticTarget, holisticState);
  assert.notEqual(dup.duplicated?.holisticTarget, preset.holisticTarget);

  // Share Setup (#s=...) round-trip
  const hash = encodeSharedSetupToHash({
    categoryId: 'armour.chest',
    defenseSubtype: 'str_int',
    baseType: '',
    maxIlvl: 85,
    selectedMods: [],
    categoryModById: new Map(),
    manualMappings: {},
    threshold: DEFAULT_THRESHOLD_SETTINGS,
    filters: { ...DEFAULT_QUICK_FILTERS, sort: 'ar_desc' },
    holisticTarget: holisticState,
  });
  const decoded = decodeSharedSetupFromHash(hash);
  assert.ok(decoded);
  assert.deepEqual(decoded!.holisticTarget, holisticState);
  assert.equal(decoded!.filters.sort, 'ar_desc');
});

test('v1.017 Strip non-rare & unique-only bases (Runeforged/Runemastered/unique_only/domain/tags), diagnostics samples & schema v7', () => {
  assert.equal(CURRENT_REPOE_SCHEMA_VERSION, 15);
  assert.equal(isNormalRareDroppableBase({ name: 'Conqueror Plate' }), true);
  assert.equal(isNormalRareDroppableBase({ name: 'Runeforged Conqueror Plate' }), false);
  assert.equal(isNormalRareDroppableBase({ name: 'Runemastered Stocky Mitts' }), false);

  const rawBases: Record<string, any> = {
    'Metadata/Items/Armours/BodyArmours/BodyStrEndgame': {
      name: 'Conqueror Plate',
      item_class: 'Body Armour',
      domain: 'item',
      release_state: 'released',
      drop_level: 78,
      tags: ['body_armour', 'str_armour', 'armour'],
      properties: { armour: 520 },
    },
    'Metadata/Items/Armours/BodyArmours/BodyStrRuneforged': {
      name: 'Runeforged Conqueror Plate',
      item_class: 'Body Armour',
      domain: 'item',
      release_state: 'released',
      drop_level: 78,
      tags: ['body_armour', 'str_armour', 'armour'],
      properties: { armour: 950 },
    },
    'Metadata/Items/Armours/Gloves/GlovesStrRunemastered': {
      name: 'Runemastered Stocky Mitts',
      item_class: 'Gloves',
      domain: 'item',
      release_state: 'released',
      drop_level: 75,
      tags: ['gloves', 'str_armour', 'armour'],
      properties: { armour: 380 },
    },
    'Metadata/Items/Armours/Gloves/GlovesStrEndgame': {
      name: 'Stocky Mitts',
      item_class: 'Gloves',
      domain: 'item',
      release_state: 'released',
      drop_level: 75,
      tags: ['gloves', 'str_armour', 'armour'],
      properties: { armour: 190 },
    },
    'Metadata/Items/Armours/BodyArmours/BodyUniqueOnly': {
      name: 'Astral Garb',
      item_class: 'Body Armour',
      domain: 'item',
      release_state: 'unique_only',
      drop_level: 75,
      tags: ['body_armour', 'str_armour'],
      properties: { armour: 800 },
    },
    'Metadata/Items/Armours/BodyArmours/BodyNoDrop': {
      name: 'Forbidden Plate',
      item_class: 'Body Armour',
      domain: 'item',
      release_state: 'released',
      drop_level: 75,
      tags: ['body_armour', 'str_armour', 'no_drop'],
      properties: { armour: 700 },
    },
  };

  assert.equal(
    checkNormalRareDroppableRepoeBase(
      'Metadata/Items/Armours/BodyArmours/BodyStrRuneforged',
      rawBases['Metadata/Items/Armours/BodyArmours/BodyStrRuneforged']
    ).ok,
    false
  );

  const db = parseRepoeToDatabase({
    baseItems: rawBases,
    mods: {},
    statTranslations: [],
    tradeStats: [],
    manualMappings: {},
    repoeBaseUrl: 'https://test.local/',
    tradeStatsSource: 'live',
  });

  assert.equal(db.version, CURRENT_REPOE_SCHEMA_VERSION);
  assert.deepEqual(
    (db.basesByCategory?.['armour.chest'] ?? []).map((b) => b.name),
    ['Conqueror Plate']
  );
  assert.deepEqual(
    (db.basesByCategory?.['armour.gloves'] ?? []).map((b) => b.name),
    ['Stocky Mitts']
  );

  // Diagnostics captures count and prioritizes Runeforged / Runemastered examples
  const strippedDiag = db.repoeDiagnostics?.strippedNonRareBases;
  assert.ok(strippedDiag);
  assert.equal(strippedDiag!.count, 4);
  assert.equal(strippedDiag!.samples.length, 3);
  assert.equal(strippedDiag!.samples[0].name, 'Runeforged Conqueror Plate');
  assert.equal(strippedDiag!.samples[1].name, 'Runemastered Stocky Mitts');

  // Defensive filter in filterBaseItemsForCategory strips legacy cached Runeforged bases too
  const chestMeta = POE2_CATEGORIES.find((c) => c.id === 'armour.chest')!;
  const filtered = filterBaseItemsForCategory(
    [
      { name: 'Conqueror Plate', dropLevel: 78, defenseSubtype: 'str', sortPower: 520, summary: 'Lvl 78 · 520 AR' },
      { name: 'Runeforged Conqueror Plate', dropLevel: 78, defenseSubtype: 'str', sortPower: 950, summary: 'Lvl 78 · 950 AR' },
    ],
    chestMeta,
    'str'
  );
  assert.deepEqual(filtered.map((b) => b.name), ['Conqueror Plate']);
});

test('v1.017 Holistic Defence hybrid prefix pool (Gloves 3-prefix with %AR/+Life, Body Armour pure hybrid preference, REQ +Life still reserves slot)', () => {
  const gloveBases = [
    {
      name: 'Stocky Mitts',
      dropLevel: 75,
      defenseSubtype: 'str' as const,
      sortPower: 200,
      summary: 'Lvl 75 · 200 AR',
      requirements: { level: 75 },
      defences: { armour: { min: 200, max: 200 } },
    },
    // Even if injected into bases array, Runeforged must be ignored by Holistic engine
    {
      name: 'Runeforged Stocky Mitts',
      dropLevel: 75,
      defenseSubtype: 'str' as const,
      sortPower: 999,
      summary: 'Lvl 75 · 999 AR',
      requirements: { level: 75 },
      defences: { armour: { min: 999, max: 999 } },
    },
  ];

  const gloveMods: ModDefinition[] = [
    {
      id: 'glv_flat_ar',
      group: 'BaseLocalDefences',
      categoryId: 'armour.gloves',
      text: '+# to Armour (Local)',
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: false,
      isLocal: true,
      defenseSubtypes: ['str'],
      tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 78, values: [{ min: 80, max: 100 }] }],
    },
    {
      id: 'glv_inc_ar',
      group: 'DefencesPercent',
      categoryId: 'armour.gloves',
      text: '#% increased Armour (Local)',
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: false,
      isLocal: true,
      defenseSubtypes: ['str'],
      tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 78, values: [{ min: 80, max: 100 }] }],
    },
    {
      id: 'glv_hybrid_ar_life',
      group: 'DefencesPercentAndLife',
      categoryId: 'armour.gloves',
      text: '#% increased Armour / +# to maximum Life',
      statTexts: ['#% increased Armour', '+# to maximum Life'],
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: false,
      isHybrid: true,
      isLocal: true,
      defenseSubtypes: ['str'],
      tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 78, values: [{ min: 36, max: 42 }, { min: 25, max: 35 }] }],
    },
    {
      id: 'glv_life',
      group: 'IncreasedLife',
      categoryId: 'armour.gloves',
      text: '+# to maximum Life',
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: false,
      isLocal: false,
      tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 78, values: [{ min: 60, max: 79 }] }],
    },
  ];
  const modMap = new Map(gloveMods.map((m) => [m.id, m]));

  // 3 Pre: Flat AR (+100) + % AR (+100%) + Hybrid % AR/+Life (+42%) on Stocky Mitts (200 base AR)
  // floor((200 + 100) * (1 + 142/100) * 1.2) = floor(300 * 2.42 * 1.2) = 871
  const res3Pre = calculateHolisticTarget({
    categoryId: 'armour.gloves',
    defenseSubtype: 'str',
    selectedBaseType: '',
    maxIlvl: 82,
    maxReqLvl: '',
    categoryBases: gloveBases,
    categoryMods: gloveMods,
    selectedMods: [],
    modMap,
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 3,
    state: { mode: 'ar', perfectionPct: 70, prefixOverride: 'auto', asOverride: 'auto' },
  });
  assert.equal(res3Pre.referenceBaseName, 'Stocky Mitts');
  assert.equal(res3Pre.budget.effectivePrefixBudget, 3);
  assert.equal(res3Pre.stats[0].maxCeiling, 871);
  assert.equal(res3Pre.localModIds.has('glv_hybrid_ar_life'), true);
  assert.equal(res3Pre.localModIds.has('glv_life'), false);

  // REQ +# to maximum Life STILL reserves 1 non-local prefix slot -> budget drops from 3 Pre to 2 Pre!
  // 2 Pre picks Flat AR (+100) + % AR (+100%) -> floor(300 * 2.0 * 1.2) = 720
  const resReqLife = calculateHolisticTarget({
    categoryId: 'armour.gloves',
    defenseSubtype: 'str',
    selectedBaseType: '',
    maxIlvl: 82,
    maxReqLvl: '',
    categoryBases: gloveBases,
    categoryMods: gloveMods,
    selectedMods: [{ modId: 'glv_life', multiplier: 1.0, mode: 'req', required: true, reqMin: '60' }],
    modMap,
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 3,
    state: { mode: 'ar', perfectionPct: 70, prefixOverride: 'auto', asOverride: 'auto' },
  });
  assert.equal(resReqLife.budget.effectivePrefixBudget, 2);
  assert.equal(resReqLife.stats[0].maxCeiling, 720);
});

test('v1.017 Paste Item (Ctrl+C) Holistic 20% Q 0-Rune Normalization, Tab 1 Benchmark & Tab 2 Auto-Uncheck Local Mods', () => {
  const starterDb = createStarterDatabase();
  const testDb: ModDatabase = {
    ...starterDb,
    basesByCategory: {
      ...starterDb.basesByCategory,
      'armour.gloves': [
        {
          name: 'Stocky Mitts',
          dropLevel: 75,
          defenseSubtype: 'str',
          sortPower: 200,
          summary: 'Lvl 75 · 200 AR',
          requirements: { level: 75 },
          defences: { armour: { min: 200, max: 200 } },
        },
      ],
      'weapon.bow': [
        {
          name: 'Expert Dualstring Bow',
          dropLevel: 78,
          sortPower: 150,
          summary: 'Lvl 78 · 50-100 dmg · 1.2 APS',
          weapon: { physMin: 50, physMax: 100, attacksPerSecond: 1.2, critChance: 5 },
        },
      ],
    },
    modsByCategory: {
      ...starterDb.modsByCategory,
      'armour.gloves': [
        {
          id: 'glv_flat_ar',
          group: 'BaseLocalDefences',
          categoryId: 'armour.gloves',
          text: '+# to Armour (Local)',
          affixType: 'prefix',
          pool: 'base',
          isRangeMod: false,
          isLocal: true,
          defenseSubtypes: ['str'],
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 78, values: [{ min: 80, max: 100 }] }],
        },
        {
          id: 'glv_inc_ar',
          group: 'DefencesPercent',
          categoryId: 'armour.gloves',
          text: '#% increased Armour (Local)',
          affixType: 'prefix',
          pool: 'base',
          isRangeMod: false,
          isLocal: true,
          defenseSubtypes: ['str'],
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 78, values: [{ min: 80, max: 100 }] }],
        },
        {
          id: 'glv_life',
          group: 'IncreasedLife',
          categoryId: 'armour.gloves',
          text: '+# to maximum Life',
          affixType: 'prefix',
          pool: 'base',
          isRangeMod: false,
          isLocal: false,
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 78, values: [{ min: 60, max: 80 }] }],
        },
        {
          id: 'glv_fire_res',
          group: 'FireResistance',
          categoryId: 'armour.gloves',
          text: '+#% to Fire Resistance',
          affixType: 'suffix',
          pool: 'base',
          isRangeMod: false,
          isLocal: false,
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 75, values: [{ min: 36, max: 45 }] }],
        },
      ],
      'weapon.bow': [
        {
          id: 'bow_inc_phys',
          group: 'LocalPhysicalDamagePercent',
          categoryId: 'weapon.bow',
          text: '#% increased Physical Damage (Local)',
          affixType: 'prefix',
          pool: 'base',
          isRangeMod: false,
          isLocal: true,
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 82, values: [{ min: 155, max: 179 }] }],
        },
        {
          id: 'bow_flat_fire',
          group: 'AddedFireDamage',
          categoryId: 'weapon.bow',
          text: 'Adds # to # Fire Damage (Local)',
          affixType: 'prefix',
          pool: 'base',
          isRangeMod: true,
          isLocal: true,
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 82, values: [{ min: 40, max: 50 }, { min: 90, max: 110 }] }],
        },
        {
          id: 'bow_as',
          group: 'IncreasedAttackSpeed',
          categoryId: 'weapon.bow',
          text: '#% increased Attack Speed (Local)',
          affixType: 'suffix',
          pool: 'base',
          isRangeMod: false,
          isLocal: true,
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 82, values: [{ min: 23, max: 25 }] }],
        },
      ],
    },
  };

  // 1. Defence item with 13% Quality + Iron Rune (20% increased Armour (rune))
  const pastedGloves = [
    'Item Class: Gloves',
    'Rarity: Rare',
    'Titan Grasp',
    'Stocky Mitts',
    '--------',
    'Quality: +13% (augmented)',
    'Armour: 660 (augmented)',
    '--------',
    'Item Level: 80',
    '--------',
    '20% increased Armour, Evasion and Energy Shield (rune)',
    '--------',
    '+80 to Armour',
    '80% increased Armour',
    '+70 to maximum Life',
    '+40% to Fire Resistance',
  ].join('\n');

  const parsedGloves = parsePoe2ItemText(pastedGloves, testDb);
  // v1.032 exact header de-normalization: 660 / (1.13 * 2.0) * 1.8 * 1.2 = 630.8 -> 631
  assert.equal(parsedGloves.holisticStats.quality, 13);
  assert.equal(parsedGloves.holisticStats.rawArmour, 660);
  assert.equal(parsedGloves.holisticStats.hasRuneLocalMods, true);
  assert.equal(parsedGloves.holisticStats.normalizedArmour, 631);
  assert.ok(parsedGloves.holisticStats.diffNote?.includes('13% Q'));
  assert.ok(parsedGloves.holisticStats.diffNote?.includes('runes excluded'));

  // 2. Weapon normalization: 20% Quality multiplies ONLY Physical Damage (NEVER Elemental!)
  const pastedBow = [
    'Item Class: Bows',
    'Rarity: Rare',
    'Doom Fletcher',
    'Expert Dualstring Bow',
    '--------',
    'Quality: +0%',
    'Physical Damage: 100-200 (augmented)',
    'Elemental Damage: 40-100 (augmented)',
    'Attacks per Second: 1.44 (augmented)',
    '--------',
    'Item Level: 82',
    '--------',
    '100% increased Physical Damage',
    'Adds 40 to 100 Fire Damage',
    '20% increased Attack Speed',
  ].join('\n');

  const parsedBow = parsePoe2ItemText(pastedBow, testDb);
  // Header phys 100-200 @ 0% Q -> 20% Q: 120-240 (avg 180)
  // Ele hit = (40+100)/2 = 70 (NOT multiplied by 1.2!)
  // effAPS = 1.44 -> normPdps = 259.2, normEdps = 100.8, normTotalDps = 360
  assert.equal(parsedBow.holisticStats.normalizedPdps, 259.2);
  assert.equal(parsedBow.holisticStats.normalizedEdps, 100.8);
  assert.equal(parsedBow.holisticStats.normalizedTotalDps, 360);

  // 3. Tab 1 Benchmark: Holistic floor pass/fail factored into overallPassed
  const gloveMods = testDb.modsByCategory['armour.gloves'];
  const gloveModMap = new Map(gloveMods.map((m) => [m.id, m]));
  const activeHolisticHigh = calculateHolisticTarget({
    categoryId: 'armour.gloves',
    defenseSubtype: 'str',
    selectedBaseType: '',
    maxIlvl: 82,
    maxReqLvl: '',
    categoryBases: testDb.basesByCategory!['armour.gloves'],
    categoryMods: gloveMods,
    selectedMods: [{ modId: 'glv_life', multiplier: 1.0 }],
    modMap: gloveModMap,
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 1,
    state: { mode: 'ar', perfectionPct: 90, prefixOverride: 'auto', asOverride: 'auto' },
  });
  // 2 Pre maxCeiling = floor((200+100)*2.0*1.2) = 720, 90% floor = 648 > 604 -> FAIL
  const evalFail = evaluateItemInPreset({
    parsed: parsedGloves,
    activeCategoryId: 'armour.gloves',
    activeCategoryLabel: 'Gloves',
    resolvedSelectedMods: [
      { mod: gloveMods[2], multiplier: 1.0, mode: 'weighted', required: false, reqMin: '' },
    ],
    maxIlvl: 82,
    vmaxOverrides: {},
    thresholdCalc: calculateWeightedSumThreshold([1.0], {
      targetMatchedMods: 1,
      targetPerfectionPct: 50,
      manualMinOverride: '',
      isMinCleared: false,
    }),
    activeHolisticResult: activeHolisticHigh,
    database: testDb,
    manualMappings: {},
  });
  assert.ok(evalFail.holisticBenchmark);
  assert.equal(evalFail.passesThreshold, true); // Life passes weighted sum
  assert.equal(evalFail.holisticPassed, false); // 604 < 648 fails Holistic
  assert.equal(evalFail.overallPassed, false);
  assert.match(evalFail.holisticBenchmark!.rollQualityLabel, /^(?:≈ T|> T)/);

  // Holistic-only preset (0 Weighted Sum mods) at 70% (floor 504 <= 604) -> PASS!
  const activeHolisticPass = calculateHolisticTarget({
    categoryId: 'armour.gloves',
    defenseSubtype: 'str',
    selectedBaseType: '',
    maxIlvl: 82,
    maxReqLvl: '',
    categoryBases: testDb.basesByCategory!['armour.gloves'],
    categoryMods: gloveMods,
    selectedMods: [],
    modMap: gloveModMap,
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 1,
    state: { mode: 'ar', perfectionPct: 70, prefixOverride: 'auto', asOverride: 'auto' },
  });
  const evalHolisticOnly = evaluateItemInPreset({
    parsed: parsedGloves,
    activeCategoryId: 'armour.gloves',
    activeCategoryLabel: 'Gloves',
    resolvedSelectedMods: [],
    maxIlvl: 82,
    vmaxOverrides: {},
    thresholdCalc: calculateWeightedSumThreshold([], DEFAULT_THRESHOLD_SETTINGS),
    activeHolisticResult: activeHolisticPass,
    database: testDb,
    manualMappings: {},
  });
  assert.equal(evalHolisticOnly.holisticPassed, true);
  assert.equal(evalHolisticOnly.overallPassed, true);

  // 4. Tab 2 Load Plan with `useHolisticTarget: true`: auto-unchecks local AR mods, tags inHolistic, sets +5% upgrade
  const loadWithHolistic = buildItemLoadPlan({
    parsed: parsedGloves,
    fallbackCategoryId: 'armour.gloves',
    fallbackDefenseSubtype: 'str',
    database: testDb,
    customMods: [],
    maxIlvl: 82,
    vmaxOverrides: {},
    currentThresholdSettings: DEFAULT_THRESHOLD_SETTINGS,
    options: {
      groupResistancesIntoPseudo: false,
      setBaseType: true,
      includeMinSockets: false,
      upgradeMode: 'auto',
      useHolisticTarget: true,
      holisticUpgradeOffset: 5,
    },
  });
  assert.equal(loadWithHolistic.holisticPlan.supported, true);
  assert.equal(loadWithHolistic.holisticPlan.enabled, true);
  assert.equal(loadWithHolistic.holisticPlan.mode, 'ar');

  const flatArRow = loadWithHolistic.rows.find((r) => r.mod.id === 'glv_flat_ar');
  const incArRow = loadWithHolistic.rows.find((r) => r.mod.id === 'glv_inc_ar');
  const lifeRow = loadWithHolistic.rows.find((r) => r.mod.id === 'glv_life');
  assert.equal(flatArRow?.inHolistic, true);
  assert.equal(flatArRow?.checked, false);
  assert.equal(incArRow?.inHolistic, true);
  assert.equal(incArRow?.checked, false);
  assert.equal(lifeRow?.inHolistic, false);
  assert.equal(lifeRow?.checked, true);
  assert.equal(loadWithHolistic.selectedMods.some((s) => s.modId === 'glv_flat_ar'), false);
  assert.equal(loadWithHolistic.selectedMods.some((s) => s.modId === 'glv_life'), true);
  // Upgrade (+5%) increases targetPerfectionPct over Match (+0%)
  assert.equal(
    loadWithHolistic.holisticPlan.previewFloorsByOffset[5].pct,
    Math.min(100, loadWithHolistic.holisticPlan.previewFloorsByOffset[0].pct + 5)
  );
  assert.equal(
    loadWithHolistic.holisticPlan.targetState.perfectionPct,
    loadWithHolistic.holisticPlan.previewFloorsByOffset[5].pct
  );
});

test('v1.018/v1.019 Continuous Per-Tier [0%..100%] Estimator curve math, formatting & Holistic tier tooltips', () => {
  const steps: TierStep[] = [
    { tierNumber: 1, min: 100, max: 120, mid: 110 },
    { tierNumber: 2, min: 80, max: 98, mid: 89 },
    { tierNumber: 3, min: 60, max: 78, mid: 69 },
  ];
  // Boundaries: b0 = 120, b1 = (100+98)/2 = 99, b2 = (80+78)/2 = 79, b3 = 60

  // Exact piecewise linear per-tier curve v_i(u) for u in [0, M]
  assert.equal(evalAffixTierCurve(steps, 0), 120);
  assert.equal(evalAffixTierCurve(steps, 0.22), 99 + 0.78 * (120 - 99)); // 115.38
  assert.equal(evalAffixTierCurve(steps, 0.5), (120 + 99) / 2); // 109.5
  assert.equal(evalAffixTierCurve(steps, 1.0), 99);
  assert.equal(evalAffixTierCurve(steps, 1.5), (99 + 79) / 2); // 89
  assert.equal(evalAffixTierCurve(steps, 2.0), 79);
  assert.equal(evalAffixTierCurve(steps, 2.5), (79 + 60) / 2); // 69.5
  assert.equal(evalAffixTierCurve(steps, 3.0), 60);
  assert.equal(evalAffixTierCurve(steps, 5.0), 60);

  // Unified format rules (never decimal tiers like T2.16 rolls)
  assert.equal(formatAverageTier(0, 3), '≈ T1 (high, 100%)');
  assert.equal(formatAverageTier(0.22, 3), '≈ T1 (high, 78%)');
  assert.equal(formatAverageTier(0.5, 3), '≈ T1 (mid, 50%)');
  assert.equal(formatAverageTier(0.8, 3), '≈ T1 (low, 20%)');
  assert.equal(formatAverageTier(1.22, 6), '≈ T2 (high, 78%)');
  assert.equal(formatAverageTier(1.5, 6), '≈ T2 (mid, 50%)');
  assert.equal(formatAverageTier(2.8, 6), '≈ T3 (low, 20%)');
  assert.equal(formatAverageTier(3.0, 3), '≈ T3 (low, 0%)');
  assert.equal(formatAverageTier(3.0, 3, { belowLowestTier: true }), '> T3');
  assert.equal(formatAverageTier(null, 3, { isAtOrBelowBase: true }), '≤ white base');

  // Solver recovers exact tier within 18-step binary-search tolerance
  const solvedMidT2 = solveContinuousTier({
    targetValue: 89,
    maxTier: 3,
    evalAtTier: (u) => evalAffixTierCurve(steps, u),
  });
  assert.ok(solvedMidT2.tier !== null && Math.abs(solvedMidT2.tier - 1.5) < 0.001);
  assert.equal(solvedMidT2.label, '≈ T2 (mid, 50%)');

  const solvedLow = solveContinuousTier({
    targetValue: 59,
    maxTier: 3,
    evalAtTier: (u) => evalAffixTierCurve(steps, u),
  });
  assert.equal(solvedLow.belowLowestTier, true);
  assert.equal(solvedLow.label, '> T3');

  // Exact bottom of lowest tier (60) is T3 (low, 0%), NOT > T3
  const solvedExactFloor = solveContinuousTier({
    targetValue: 60,
    maxTier: 3,
    evalAtTier: (u) => evalAffixTierCurve(steps, u),
  });
  assert.equal(solvedExactFloor.belowLowestTier, false);
  assert.equal(solvedExactFloor.label, '≈ T3 (low, 0%)');

  // Holistic Defence & Weapon DPS emit unified tier label & concrete rolled tooltip
  const starterDb = createStarterDatabase();
  const gloveMods = starterDb.modsByCategory['armour.gloves'] ?? [];
  const gloveBases = starterDb.basesByCategory?.['armour.gloves'] ?? [];
  const gloveModMap = new Map(gloveMods.map((m) => [m.id, m]));

  const unifiedTierRe = /^(?:≈ T\d+ \((?:low|mid|high), \d+%\)|> T\d+|≤ white base)$/;

  const holDef = calculateHolisticTarget({
    categoryId: 'armour.gloves',
    defenseSubtype: 'str',
    selectedBaseType: '',
    maxIlvl: 85,
    maxReqLvl: '',
    categoryBases: gloveBases,
    categoryMods: gloveMods,
    selectedMods: [],
    modMap: gloveModMap,
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 4,
    state: { mode: 'ar', perfectionPct: 75, prefixOverride: 'auto', asOverride: 'auto', excludeInflatingRunes: true },
  });
  assert.ok(
    unifiedTierRe.test(holDef.rollQualityLabel),
    `Expected unified tier label, got: ${holDef.rollQualityLabel}`
  );
  assert.ok(!holDef.rollQualityLabel.includes('rolls'));
  assert.ok(holDef.rollQualityTooltip && holDef.rollQualityTooltip.includes('AR'));

  const bowMods = starterDb.modsByCategory['weapon.bow'] ?? [];
  const bowBases = starterDb.basesByCategory?.['weapon.bow'] ?? [];
  const bowModMap = new Map(bowMods.map((m) => [m.id, m]));
  const holBow = calculateHolisticTarget({
    categoryId: 'weapon.bow',
    defenseSubtype: 'all',
    selectedBaseType: '',
    maxIlvl: 85,
    maxReqLvl: '',
    categoryBases: bowBases,
    categoryMods: bowMods,
    selectedMods: [],
    modMap: bowModMap,
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 4,
    state: { mode: 'pdps', perfectionPct: 75, prefixOverride: 'auto', asOverride: 'auto', excludeInflatingRunes: true },
  });
  assert.ok(
    unifiedTierRe.test(holBow.rollQualityLabel),
    `Expected unified bow tier label, got: ${holBow.rollQualityLabel}`
  );
  assert.ok(!holBow.rollQualityLabel.includes('rolls'));
  assert.ok(holBow.rollQualityTooltip && /Phys|AS/.test(holBow.rollQualityTooltip));
});

test('v1.018 Weighted Sum Continuous Tier Estimator supports regular & Pseudo mods', () => {
  const starterDb = createStarterDatabase();
  const gloveMods = starterDb.modsByCategory['armour.gloves'] ?? [];
  const lifeMod = gloveMods.find((m) => m.id === 'starter::armour.gloves::max_life')!;
  const fireResMod = gloveMods.find((m) => /fire resistance/i.test(m.text))!;
  assert.ok(lifeMod && fireResMod);

  const pseudoMods = buildAllPseudoMods({
    categoryId: 'armour.gloves',
    categoryMods: gloveMods,
    maxIlvl: 85,
    tradeStats: starterDb.tradeStats,
  });
  const totalEleResPseudo = pseudoMods.find((p) => p.pseudoKind === 'total_ele_res')!;
  assert.ok(totalEleResPseudo);

  // At 80% of 300 max (= 240 pts), should solve to a valid tier between T1 and lowest tier
  const est80 = estimateWeightedSumTier({
    weightedEntries: [
      { mod: lifeMod, multiplier: 1.0 },
      { mod: totalEleResPseudo, multiplier: 1.0 },
      { mod: fireResMod, multiplier: 1.0 },
    ],
    categoryMods: gloveMods,
    maxIlvl: 85,
    topNMax: 300,
    targetScore: 240,
    isMinCleared: false,
  });
  assert.ok(est80 !== null);
  assert.ok(est80.label.startsWith('≈ T'), `Unexpected label: ${est80.label}`);
  assert.ok(est80.tooltip.includes('maximum Life'));
  assert.ok(est80.tooltip.includes('total Elemental Resistance'));

  // At 95% of 300 max (= 285 pts), should solve inside high T1
  const est95 = estimateWeightedSumTier({
    weightedEntries: [{ mod: lifeMod, multiplier: 1.0 }],
    categoryMods: gloveMods,
    maxIlvl: 85,
    topNMax: 100,
    targetScore: 95,
    isMinCleared: false,
  });
  assert.ok(est95 !== null);
  assert.ok(est95.label.startsWith('≈ T1 (high,'), `Expected T1 high, got: ${est95.label}`);

  // When Min is cleared, returns null
  const estCleared = estimateWeightedSumTier({
    weightedEntries: [{ mod: lifeMod, multiplier: 1.0 }],
    categoryMods: gloveMods,
    maxIlvl: 85,
    topNMax: 100,
    targetScore: 80,
    isMinCleared: true,
  });
  assert.equal(estCleared, null);
});

test('v1.018 Sockets Min/Max (0..6) Trade payload emission & persistence across Presets, Backup & Share links', () => {
  const glovesCat = POE2_CATEGORIES.find((c) => c.id === 'armour.gloves')!;
  const ringCat = POE2_CATEGORIES.find((c) => c.id === 'accessory.ring')!;

  // parseNonNegativeIntFilter accepts 0..6 and rejects negative/overflow/decimal/blank
  assert.equal(parseNonNegativeIntFilter('0', 6), 0);
  assert.equal(parseNonNegativeIntFilter('6', 6), 6);
  assert.equal(parseNonNegativeIntFilter('7', 6), null);
  assert.equal(parseNonNegativeIntFilter('-1', 6), null);
  assert.equal(parseNonNegativeIntFilter('1.5', 6), null);
  assert.equal(parseNonNegativeIntFilter('', 6), null);

  // Min=0, Max=0 (exact 0-socket items)
  const zeroPayload = buildTradePayload({
    category: glovesCat,
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 1 }],
    minWeightSum: 80,
    filters: { ...DEFAULT_QUICK_FILTERS, minSockets: '0', maxSockets: '0' },
  });
  assert.deepEqual(zeroPayload.query.filters.equipment_filters?.filters.rune_sockets, {
    min: 0,
    max: 0,
  });

  // Max=1 only (omits min)
  const maxOnlyPayload = buildTradePayload({
    category: glovesCat,
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 1 }],
    minWeightSum: 80,
    filters: { ...DEFAULT_QUICK_FILTERS, minSockets: '', maxSockets: '1' },
  });
  assert.deepEqual(maxOnlyPayload.query.filters.equipment_filters?.filters.rune_sockets, {
    max: 1,
  });

  // Min=1, Max=2
  const rangePayload = buildTradePayload({
    category: glovesCat,
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 1 }],
    minWeightSum: 80,
    filters: { ...DEFAULT_QUICK_FILTERS, minSockets: '1', maxSockets: '2' },
  });
  assert.deepEqual(rangePayload.query.filters.equipment_filters?.filters.rune_sockets, {
    min: 1,
    max: 2,
  });

  // Non-socketable category (Ring) ignores both minSockets and maxSockets
  const ringPayload = buildTradePayload({
    category: ringCat,
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 1 }],
    minWeightSum: 80,
    filters: { ...DEFAULT_QUICK_FILTERS, minSockets: '0', maxSockets: '2' },
  });
  assert.equal(ringPayload.query.filters.equipment_filters, undefined);

  // Legacy preset normalization defaults maxSockets to ''
  assert.equal(normalizeQuickTradeFilters({ league: 'Standard' }).maxSockets, '');

  // Backup JSON & Share Setup (#s=...) round-trip preserves maxSockets
  const preset: SavedPreset = {
    ...createExampleBootsPreset('f-1', 'Standard'),
    filters: { ...DEFAULT_QUICK_FILTERS, minSockets: '1', maxSockets: '2' },
  };
  const backup = createBackupPayload(
    [{ id: 'f-1', name: 'Test', parentId: null, order: 0, isExpanded: true, createdAt: '' }],
    [preset],
    {}
  );
  const parsedBackup = parseBackupJson(JSON.stringify(backup));
  assert.equal(parsedBackup.presets[0].filters.minSockets, '1');
  assert.equal(parsedBackup.presets[0].filters.maxSockets, '2');

  const hash = encodeSharedSetupToHash({
    categoryId: 'armour.gloves',
    defenseSubtype: 'str',
    maxIlvl: 85,
    selectedMods: [],
    categoryModById: new Map(),
    manualMappings: {},
    threshold: DEFAULT_THRESHOLD_SETTINGS,
    filters: { ...DEFAULT_QUICK_FILTERS, minSockets: '0', maxSockets: '1' },
  });
  const decoded = decodeSharedSetupFromHash(hash);
  assert.equal(decoded?.filters.minSockets, '0');
  assert.equal(decoded?.filters.maxSockets, '1');
});

test('v1.018 Pre-indexed inflating rune.* buckets, Trade NOT merging & excludeInflatingRunes persistence', () => {
  const tradeStats: TradeStatEntry[] = [
    { id: 'rune.stat_3321629045', text: '#% increased Armour, Evasion and Energy Shield', type: 'rune' },
    { id: 'rune.stat_1062208444', text: '#% increased Armour', type: 'rune' },
    { id: 'rune.stat_124859000', text: '#% increased Evasion Rating', type: 'rune' },
    { id: 'rune.stat_4015621042', text: '#% increased Energy Shield', type: 'rune' },
    { id: 'rune.stat_1509134228', text: '#% increased Physical Damage', type: 'rune' },
    { id: 'rune.stat_1940865751', text: 'Adds # to # Physical Damage', type: 'rune' },
    { id: 'rune.stat_709508406', text: 'Adds # to # Fire Damage', type: 'rune' },
    { id: 'rune.stat_210067635', text: '#% increased Attack Speed', type: 'rune' },
    // Non-inflating or disqualified runes that MUST NEVER appear in any bucket:
    { id: 'rune.stat_3372524247', text: '+#% to Fire Resistance', type: 'rune' },
    { id: 'rune.stat_spell_fire', text: 'Adds # to # Fire Damage to Spells', type: 'rune' },
    { id: 'rune.stat_minion_as', text: 'Minions have #% increased Attack Speed', type: 'rune' },
    { id: 'rune.stat_global_phys', text: '#% increased Physical Damage', type: 'rune', ref: '#% increased Physical Damage (Global)' },
    { id: 'explicit.stat_1062208444', text: '#% increased Armour (Local)', type: 'explicit' },
  ];

  const idx = buildStatLookupIndex(tradeStats);

  // Armour mode excludes Iron Rune (All Def) + Armour rune, never EV/ES/Fire Res/explicit
  const arRunes = getInflatingRuneStatsForHolisticMode(idx, 'ar', ['ar']);
  assert.deepEqual(
    arRunes.map((r) => r.id).sort(),
    ['rune.stat_1062208444', 'rune.stat_3321629045']
  );

  // Hybrid Both (AR + ES) deduplicates Iron Rune across buckets
  const arEsRunes = getInflatingRuneStatsForHolisticMode(idx, 'both', ['ar', 'es']);
  assert.deepEqual(
    arEsRunes.map((r) => r.id).sort(),
    ['rune.stat_1062208444', 'rune.stat_3321629045', 'rune.stat_4015621042']
  );

  // Weapon pDPS excludes local Phys%, Flat Phys, AS — excludes Fire Flat, Spell, Minion, Global Phys
  const pdpsRunes = getInflatingRuneStatsForHolisticMode(idx, 'pdps');
  assert.deepEqual(
    pdpsRunes.map((r) => r.id).sort(),
    ['rune.stat_1509134228', 'rune.stat_1940865751', 'rune.stat_210067635']
  );

  // Weapon eDPS excludes Flat Fire + AS (not Phys)
  const edpsRunes = getInflatingRuneStatsForHolisticMode(idx, 'edps');
  assert.deepEqual(
    edpsRunes.map((r) => r.id).sort(),
    ['rune.stat_210067635', 'rune.stat_709508406']
  );

  // Trade payload merges inflating runes with user NOT mods cleanly and deduplicates
  const bowCat = POE2_CATEGORIES.find((c) => c.id === 'weapon.bow')!;
  const payload = buildTradePayload({
    category: bowCat,
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 1 }],
    notFilters: [
      { statId: 'explicit.stat_803737631' }, // User NOT mod
      ...pdpsRunes.map((r) => ({ statId: r.id })),
      { statId: 'rune.stat_210067635' }, // Duplicate to verify dedupe
    ],
    minWeightSum: 80,
    filters: DEFAULT_QUICK_FILTERS,
  });
  const notGroup = payload.query.stats.find((g) => g.type === 'not');
  assert.ok(notGroup);
  assert.deepEqual(
    notGroup.filters.map((f) => f.id).sort(),
    ['explicit.stat_803737631', 'rune.stat_1509134228', 'rune.stat_1940865751', 'rune.stat_210067635']
  );

  // Persistence: older presets without excludeInflatingRunes default to false; explicit true/false persist across Share #s=...
  assert.equal(
    normalizeHolisticTarget({ mode: 'ar', perfectionPct: 70, prefixOverride: 'auto', asOverride: 'auto' })
      .excludeInflatingRunes,
    false
  );
  assert.equal(
    normalizeHolisticTarget({ mode: 'ar', perfectionPct: 70, prefixOverride: 'auto', asOverride: 'auto', excludeInflatingRunes: true })
      .excludeInflatingRunes,
    true
  );
  assert.equal(
    normalizeHolisticTarget({ mode: 'ar', perfectionPct: 70, prefixOverride: 'auto', asOverride: 'auto', excludeInflatingRunes: false })
      .excludeInflatingRunes,
    false
  );

  const hashFalse = encodeSharedSetupToHash({
    categoryId: 'armour.gloves',
    defenseSubtype: 'str',
    maxIlvl: 85,
    selectedMods: [],
    categoryModById: new Map(),
    manualMappings: {},
    threshold: DEFAULT_THRESHOLD_SETTINGS,
    filters: DEFAULT_QUICK_FILTERS,
    holisticTarget: {
      mode: 'ar',
      perfectionPct: 75,
      prefixOverride: 'auto',
      asOverride: 'auto',
      excludeInflatingRunes: false,
    },
  });
  const decodedFalse = decodeSharedSetupFromHash(hashFalse);
  assert.equal(decodedFalse?.holisticTarget.excludeInflatingRunes, false);

  const hashTrue = encodeSharedSetupToHash({
    categoryId: 'armour.gloves',
    defenseSubtype: 'str',
    maxIlvl: 85,
    selectedMods: [],
    categoryModById: new Map(),
    manualMappings: {},
    threshold: DEFAULT_THRESHOLD_SETTINGS,
    filters: DEFAULT_QUICK_FILTERS,
    holisticTarget: {
      mode: 'ar',
      perfectionPct: 75,
      prefixOverride: 'auto',
      asOverride: 'auto',
      excludeInflatingRunes: true,
    },
  });
  const decodedTrue = decodeSharedSetupFromHash(hashTrue);
  assert.equal(decodedTrue?.holisticTarget.excludeInflatingRunes, true);
});

test('v1.019 Per-Tier [0%..100%] edge cases (1-tier, discrete tiers, band boundaries) & 0% slider handling', () => {
  // 1. Single-tier affix (M = 1)
  const singleTier: TierStep[] = [{ tierNumber: 1, min: 20, max: 30, mid: 25 }];
  assert.equal(evalAffixTierCurve(singleTier, 0), 30);
  assert.equal(evalAffixTierCurve(singleTier, 0.5), 25);
  assert.equal(evalAffixTierCurve(singleTier, 1), 20);

  // 2. Discrete multi-tier affix (e.g. +2 / +1 Skill Levels)
  const discreteTiers: TierStep[] = [
    { tierNumber: 1, min: 2, max: 2, mid: 2 },
    { tierNumber: 2, min: 1, max: 1, mid: 1 },
  ];
  assert.equal(evalAffixTierCurve(discreteTiers, 0), 2);
  assert.equal(evalAffixTierCurve(discreteTiers, 0.5), 1.75);
  assert.equal(evalAffixTierCurve(discreteTiers, 1), 1.5);
  assert.equal(evalAffixTierCurve(discreteTiers, 1.5), 1.25);
  assert.equal(evalAffixTierCurve(discreteTiers, 2), 1);

  // 3. Band threshold boundaries: high >= 67, mid 34..66, low <= 33
  assert.equal(formatTierDescriptor(0.33, 5), 'T1 (high, 67%)');
  assert.equal(formatTierDescriptor(0.34, 5), 'T1 (mid, 66%)');
  assert.equal(formatTierDescriptor(0.66, 5), 'T1 (mid, 34%)');
  assert.equal(formatTierDescriptor(0.67, 5), 'T1 (low, 33%)');

  // 4. Holistic 0% edge handling: preserves 0 in normalizeHolisticTarget, emits 0 floor, ≤ white base, and empty equipmentOverrides
  const normZero = normalizeHolisticTarget({
    mode: 'ar',
    perfectionPct: 0,
    prefixOverride: 'auto',
    asOverride: 'auto',
  });
  assert.equal(normZero.perfectionPct, 0);

  const starterDb = createStarterDatabase();
  const gloveMods = starterDb.modsByCategory['armour.gloves'] ?? [];
  const gloveBases = starterDb.basesByCategory?.['armour.gloves'] ?? [];
  const gloveModMap = new Map(gloveMods.map((m) => [m.id, m]));

  const holZero = calculateHolisticTarget({
    categoryId: 'armour.gloves',
    defenseSubtype: 'str',
    selectedBaseType: '',
    maxIlvl: 85,
    maxReqLvl: '',
    categoryBases: gloveBases,
    categoryMods: gloveMods,
    selectedMods: [],
    modMap: gloveModMap,
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 4,
    state: normZero,
  });
  assert.equal(holZero.stats[0]?.targetFloor, 0);
  assert.equal(holZero.rollQualityLabel, '≤ white base');
  assert.deepEqual(holZero.equipmentOverrides, {});

  // 5. Weighted Sum 0% edge handling: calculatedMin = 0 (no NaN), payload omits value.min, tier estimate = null
  const calcZero = calculateWeightedSumThreshold([100, 100, 100], {
    targetMatchedMods: 3,
    targetPerfectionPct: 0,
    manualMinOverride: '',
    isMinCleared: false,
  });
  assert.equal(calcZero.calculatedMin, 0);
  assert.equal(calcZero.effectiveMin, 0);

  const glovesCat = POE2_CATEGORIES.find((c) => c.id === 'armour.gloves')!;
  const zeroWeightPayload = buildTradePayload({
    category: glovesCat,
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 1 }],
    minWeightSum: calcZero.effectiveMin,
    filters: DEFAULT_QUICK_FILTERS,
  });
  assert.equal(zeroWeightPayload.query.stats[0].type, 'weight');
  assert.equal(zeroWeightPayload.query.stats[0].value, undefined);

  const lifeMod = gloveMods.find((m) => m.id === 'starter::armour.gloves::max_life')!;
  const estZero = estimateWeightedSumTier({
    weightedEntries: [{ mod: lifeMod, multiplier: 1.0 }],
    categoryMods: gloveMods,
    maxIlvl: 85,
    topNMax: 100,
    targetScore: 0,
    isMinCleared: false,
  });
  assert.equal(estZero, null);

  // 6. Verify Weighted Sum tier readout never produces decimal tiers across 1..100%
  const unifiedTierRe = /^(?:≈ T\d+ \((?:low|mid|high), \d+%\)|> T\d+)$/;
  for (const pct of [100, 92, 80, 65, 50, 30, 10]) {
    const est = estimateWeightedSumTier({
      weightedEntries: [{ mod: lifeMod, multiplier: 1.0 }],
      categoryMods: gloveMods,
      maxIlvl: 85,
      topNMax: 100,
      targetScore: pct,
      isMinCleared: false,
    });
    assert.ok(est !== null && unifiedTierRe.test(est.label), `Invalid label at ${pct}%: ${est?.label}`);
    assert.ok(!est.tooltip.includes('rolls'), `Unexpected decimal rolls in tooltip: ${est.tooltip}`);
  }
});

test('v1.020 PoB2 Uniques Lua parser: variants, Implicits: N, dual/negative/decimal ranges, fixed stats, and smart ↑/↓ direction', () => {
  const sampleLua = `
return {
[[
Horror's Flight
Gauze Wraps
Variant: Pre 0.2.0
Variant: Current
Implicits: 0
(200-300)% increased Evasion Rating
{range:0.5}Adds (19-23) to (31-37) Chaos Damage to Attacks
(10-20)% increased Attack Speed
Cannot be Poisoned
{variant:1}+(10-20) to Dexterity
{variant:2}+(20-35) to Dexterity
]],
[[
Ventor's Gamble
Gold Ring
Requires Level 40
Implicits: 1
(6-15)% increased Rarity of Items found
+(0-80) to maximum Life
(-25-40)% to Fire Resistance
(10-20)% increased Damage taken
(5-15)% reduced Mana Cost of Skills
(10-20)% reduced Attack Speed
]],
[[
Decimal Edge Unique
Rawhide Belt
Implicits: 1
Has (1-2) Charm Slots
Regenerate (1.5-3.5)% of Life per second
-(10-20)% to Cold Resistance
]],
}
`;

  const starterDb = createStarterDatabase();
  const baseMap = buildBaseTypeCategoryMap(starterDb.basesByCategory ?? {});
  const parsed = parsePob2UniquesLua(sampleLua, 'gloves.lua', baseMap);
  assert.equal(parsed.length, 3);

  // 1. Horror's Flight: 2 variants, defaults to latest variant (2)
  const horrors = parsed.find((u) => u.name === "Horror's Flight")!;
  assert.ok(horrors);
  assert.equal(horrors.baseType, 'Gauze Wraps');
  assert.equal(horrors.categoryId, 'armour.gloves');
  assert.equal(horrors.variants.length, 2);
  assert.equal(horrors.defaultVariant, 2);

  const activeV2 = getActiveUniqueLines(horrors, 2);
  assert.equal(activeV2.rollableImplicits.length, 0);
  const evasionLine = activeV2.rollableExplicits.find((l) => /Evasion Rating/i.test(l.normalizedTemplate))!;
  assert.equal(evasionLine.min, 200);
  assert.equal(evasionLine.max, 300);
  assert.equal(evasionLine.defaultDirection, 'up');

  // Dual range: Adds (19-23) to (31-37) Chaos Damage -> min = (19+31)/2 = 25, max = (23+37)/2 = 30
  const chaosLine = activeV2.rollableExplicits.find((l) => /Chaos Damage/i.test(l.normalizedTemplate))!;
  assert.equal(chaosLine.isDualRange, true);
  assert.equal(chaosLine.min, 25);
  assert.equal(chaosLine.max, 30);
  assert.equal(chaosLine.normalizedTemplate, 'Adds # to # Chaos Damage to Attacks');

  // Fixed stat
  const fixedLine = activeV2.fixedLines.find((l) => l.rawText === 'Cannot be Poisoned')!;
  assert.equal(fixedLine.isFixed, true);

  // Variant switching: V2 has +(20-35) Dex, V1 has +(10-20) Dex
  const dexV2 = activeV2.rollableExplicits.find((l) => /Dexterity/i.test(l.normalizedTemplate))!;
  assert.equal(dexV2.min, 20);
  assert.equal(dexV2.max, 35);
  const activeV1 = getActiveUniqueLines(horrors, 1);
  const dexV1 = activeV1.rollableExplicits.find((l) => /Dexterity/i.test(l.normalizedTemplate))!;
  assert.equal(dexV1.min, 10);
  assert.equal(dexV1.max, 20);

  // 2. Ventor's Gamble: Implicits: 1, negative-to-positive resistance, smart ↑/↓ direction
  const ventors = parsed.find((u) => u.name === "Ventor's Gamble")!;
  const ventorActive = getActiveUniqueLines(ventors, ventors.defaultVariant);
  assert.equal(ventorActive.rollableImplicits.length, 1);
  assert.equal(ventorActive.rollableImplicits[0].min, 6);
  assert.equal(ventorActive.rollableImplicits[0].max, 15);
  assert.equal(ventorActive.rollableImplicits[0].section, 'implicit');

  const fireRes = ventorActive.rollableExplicits.find((l) => /Fire Resistance/i.test(l.normalizedTemplate))!;
  assert.equal(fireRes.min, -25);
  assert.equal(fireRes.max, 40);
  assert.equal(fireRes.defaultDirection, 'up'); // +40% better than -25%

  const dmgTaken = ventorActive.rollableExplicits.find((l) => /Damage taken/i.test(l.normalizedTemplate))!;
  assert.equal(dmgTaken.defaultDirection, 'down');

  const reducedAs = ventorActive.rollableExplicits.find((l) => /reduced Attack Speed/i.test(l.normalizedTemplate))!;
  assert.equal(reducedAs.defaultDirection, 'down');

  const reducedManaCost = ventorActive.rollableExplicits.find((l) => /reduced Mana Cost/i.test(l.normalizedTemplate))!;
  assert.equal(reducedManaCost.defaultDirection, 'up'); // Lower mana cost is beneficial!

  // 3. Decimal & negative range extraction
  const dec = parsed.find((u) => u.name === 'Decimal Edge Unique')!;
  const decActive = getActiveUniqueLines(dec, 1);
  const regen = decActive.rollableExplicits.find((l) => /Regenerate/i.test(l.normalizedTemplate))!;
  assert.equal(regen.min, 1.5);
  assert.equal(regen.max, 3.5);

  const negCold = decActive.rollableExplicits.find((l) => /Cold Resistance/i.test(l.normalizedTemplate))!;
  assert.equal(negCold.min, -20);
  assert.equal(negCold.max, -10);
  assert.equal(negCold.defaultDirection, 'up');

  assert.equal(detectUniqueStatDefaultDirection('#% reduced Attribute Requirements'), 'up');
  assert.equal(detectUniqueStatDefaultDirection('#% increased Damage taken'), 'down');
  const dualExtracted = extractUniqueStatRange('Adds (19-23) to (31-37) Chaos Damage to Attacks');
  assert.equal(dualExtracted.min, 25);
  assert.equal(dualExtracted.max, 30);
});

test('v1.020 O(1) Local vs Global Unique stat resolution and manual override priority', () => {
  const starterDb = createStarterDatabase();
  const tradeStatsWithGlobalDecoy: TradeStatEntry[] = [
    ...starterDb.tradeStats,
    // Global decoy with identical text (without Local) to prove category BASE MODS picks LOCAL!
    { id: 'explicit.stat_999999999', text: '#% increased Evasion Rating', type: 'explicit' },
  ];
  const lookupIndex = buildStatLookupIndex(tradeStatsWithGlobalDecoy);
  const glovesMods: ModDefinition[] = [
    ...(starterDb.modsByCategory['armour.gloves'] ?? []),
    {
      id: 'glv_inc_ev_local',
      group: 'LocalEvasionPercent',
      categoryId: 'armour.gloves',
      text: '#% increased Evasion Rating (Local)',
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: false,
      isLocal: true,
      tradeStatId: 'explicit.stat_124859000',
      tradeStatText: '#% increased Evasion Rating (Local)',
      tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 75, values: [{ min: 80, max: 100 }] }],
    },
  ];
  const glovesBaseLookup = buildCategoryBaseModLookup(glovesMods);

  const horrors = (starterDb.uniques ?? []).find((u) => u.name === "Horror's Flight")!;
  assert.ok(horrors);
  const active = getActiveUniqueLines(horrors, horrors.defaultVariant);

  const evasionStat = active.rollableExplicits.find((s) => /Evasion Rating/i.test(s.normalizedTemplate))!;
  const asStat = active.rollableExplicits.find((s) => /Attack Speed/i.test(s.normalizedTemplate))!;
  const chaosStat = active.rollableExplicits.find((s) => /Chaos Damage/i.test(s.normalizedTemplate))!;

  // On Gloves, Evasion Rating MUST resolve to LOCAL explicit.stat_124859000 via BASE MODS pool (beating global decoy)
  const resolvedEv = resolveUniqueStatTradeId(
    evasionStat,
    'armour.gloves',
    glovesBaseLookup,
    lookupIndex,
    {}
  );
  assert.equal(resolvedEv.statId, 'explicit.stat_124859000');
  assert.equal(resolvedEv.source, 'category_base');

  // On Gloves, Attack Speed MUST resolve to GLOBAL explicit.stat_681332047 (not local weapon AS)
  const resolvedAs = resolveUniqueStatTradeId(
    asStat,
    'armour.gloves',
    glovesBaseLookup,
    lookupIndex,
    {}
  );
  assert.equal(resolvedAs.statId, 'explicit.stat_681332047');

  // Chaos Damage resolves cleanly to explicit.stat_1570770415
  const resolvedChaos = resolveUniqueStatTradeId(
    chaosStat,
    'armour.gloves',
    glovesBaseLookup,
    lookupIndex,
    {}
  );
  assert.equal(resolvedChaos.statId, 'explicit.stat_1570770415');

  // Manual override via getUniqueStatMappingKey takes strict priority
  const overrideKey = getUniqueStatMappingKey('armour.gloves', evasionStat);
  const resolvedOverride = resolveUniqueStatTradeId(
    evasionStat,
    'armour.gloves',
    glovesBaseLookup,
    lookupIndex,
    { [overrideKey]: { statId: 'explicit.stat_custom_override', statText: 'Custom Override' } }
  );
  assert.equal(resolvedOverride.statId, 'explicit.stat_custom_override');
  assert.equal(resolvedOverride.source, 'manual');
});

test('v1.020 Exact Delta Normalization Math (↑/↓, Vaal Implicits, 0% omit, negative thresholds) & Unique Trade API Payload', () => {
  const starterDb = createStarterDatabase();
  const lookupIndex = buildStatLookupIndex(starterDb.tradeStats);
  const glovesMods = starterDb.modsByCategory['armour.gloves'] ?? [];
  const glovesBaseLookup = buildCategoryBaseModLookup(glovesMods);

  const horrors = (starterDb.uniques ?? []).find((u) => u.name === "Horror's Flight")!;
  const active = getActiveUniqueLines(horrors, horrors.defaultVariant);
  const rollable = [...active.rollableImplicits, ...active.rollableExplicits];

  const resolvedMap = new Map(
    rollable.map((s) => [
      s.id,
      resolveUniqueStatTradeId(
        s,
        horrors.categoryId,
        glovesBaseLookup,
        lookupIndex,
        {}
      ),
    ])
  );

  // Select Evasion (200-300, Mult 1, up) + Chaos (avg 25-30, Mult 2, up) + Attack Speed (10-20, Mult 1, down to test signed!)
  const ev = rollable.find((s) => /Evasion Rating/i.test(s.normalizedTemplate))!;
  const chaos = rollable.find((s) => /Chaos Damage/i.test(s.normalizedTemplate))!;
  const as = rollable.find((s) => /Attack Speed/i.test(s.normalizedTemplate))!;

  const selectedStatMap = new Map([
    [ev.id, { statLineId: ev.id, multiplier: 1, direction: 'up' as const, required: true, reqValue: '250' }],
    [chaos.id, { statLineId: chaos.id, multiplier: 2, direction: 'up' as const, required: false, reqValue: '' }],
    [as.id, { statLineId: as.id, multiplier: 1, direction: 'down' as const, required: true, reqValue: '14' }],
  ]);

  // Add a Vaal Implicit on Gloves (+12-18 to maximum Life)
  const vaalMod: ModDefinition = {
    id: 'vaal::armour.gloves::life',
    group: 'VaalLife',
    categoryId: 'armour.gloves',
    text: '+# to maximum Life',
    affixType: 'implicit',
    pool: 'corrupted',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'implicit.stat_3299347043',
    tiers: [{ id: 'v1', name: 'Vaal', tierNumber: 1, requiredLevel: 1, values: [{ min: 12, max: 18 }] }],
  };
  const vaalMods = [vaalMod];
  const vaalStatIdByModId = new Map<string, string | undefined>([[vaalMod.id, vaalMod.tradeStatId]]);

  const calc80 = calculateUniqueDeltaWeights({
    rollableStats: rollable,
    selectedStatMap,
    resolvedStatByLineId: resolvedMap,
    vaalMods,
    selectedVaalMods: [{ modId: vaalMod.id, multiplier: 1, mode: 'weighted', required: false, reqMin: '' }],
    vaalCountGroupMins: {},
    vaalStatIdByModId,
    maxIlvl: 85,
    vmaxOverrides: {},
    perfectionPct: 80,
    manualMinOverride: '',
    isMinCleared: false,
  });

  // Verify exact best - worst === 100 * Mult for every stat
  const wEv = calc80.perStatWeightById.get(ev.id)!;
  assert.equal(wEv.roundedWeight, 1); // 100 / (300 - 200) * 1
  assert.equal(wEv.best - wEv.worst, 100);

  const wChaos = calc80.perStatWeightById.get(chaos.id)!;
  assert.equal(wChaos.roundedWeight, 40); // (100 / (30 - 25)) * 2 = 40
  assert.equal(wChaos.best - wChaos.worst, 200);

  const wAs = calc80.perStatWeightById.get(as.id)!;
  assert.equal(wAs.roundedWeight, -10); // -(100 / (20 - 10)) * 1 = -10
  assert.equal(wAs.worst, -200); // at max=20
  assert.equal(wAs.best, -100); // at min=10
  assert.equal(wAs.best - wAs.worst, 100);

  // S_min = 200 + 1000 + (-200) + 0 (Vaal) = 1000
  // S_max = 300 + 1200 + (-100) + 100 (Vaal) = 1500
  assert.equal(calc80.sMin, 1000);
  assert.equal(calc80.sMax, 1500);
  // At 80%: 1000 + 0.8 * (1500 - 1000) = 1400
  assert.equal(calc80.tradeMin, 1400);

  // REQ filters emit { min: 250 } for ↑ and { max: 14 } for ↓
  assert.deepEqual(calc80.requiredFilters, [
    { statId: 'explicit.stat_124859000', min: 250 },
    { statId: 'explicit.stat_681332047', max: 14 },
  ]);

  // At 0% perfection -> omit tradeMin
  const calc0 = calculateUniqueDeltaWeights({
    rollableStats: rollable,
    selectedStatMap,
    resolvedStatByLineId: resolvedMap,
    vaalMods,
    selectedVaalMods: [],
    vaalCountGroupMins: {},
    vaalStatIdByModId,
    maxIlvl: 85,
    vmaxOverrides: {},
    perfectionPct: 0,
    manualMinOverride: '',
    isMinCleared: false,
  });
  assert.equal(calc0.tradeMin, undefined);

  // Downside-only negative threshold: only AS ('down', worst=-200, best=-100) at 80% -> tradeMin = -120
  const calcNeg = calculateUniqueDeltaWeights({
    rollableStats: rollable,
    selectedStatMap: new Map([
      [as.id, { statLineId: as.id, multiplier: 1, direction: 'down' as const, required: false, reqValue: '' }],
    ]),
    resolvedStatByLineId: resolvedMap,
    vaalMods: [],
    selectedVaalMods: [],
    vaalCountGroupMins: {},
    vaalStatIdByModId: new Map(),
    maxIlvl: 85,
    vmaxOverrides: {},
    perfectionPct: 80,
    manualMinOverride: '',
    isMinCleared: false,
  });
  assert.equal(calcNeg.sMin, -200);
  assert.equal(calcNeg.sMax, -100);
  assert.equal(calcNeg.tradeMin, -120);

  // Build Unique Trade Payload
  const glovesCat = POE2_CATEGORIES.find((c) => c.id === 'armour.gloves')!;
  const payload = buildTradePayload({
    category: glovesCat,
    uniqueName: horrors.name,
    baseType: horrors.baseType,
    allowSignedWeights: true,
    weightedFilters: calc80.weightedFilters,
    requiredFilters: calc80.requiredFilters,
    notFilters: calc80.notFilters,
    countGroups: calc80.countGroups,
    minWeightSum: calc80.tradeMin,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      rarity: 'rare', // Must be overridden to 'unique' in Unique Mode!
      openPrefix: true, // Must be omitted in Unique Mode!
      openSuffix: true,
    },
  });

  assert.equal(payload.query.name, "Horror's Flight");
  assert.equal(payload.query.type, 'Spined Bracers');
  assert.deepEqual(payload.query.filters.type_filters.filters, {
    rarity: { option: 'unique' },
  });
  assert.equal(payload.query.filters.type_filters.filters.category, undefined);

  const weightGroup = payload.query.stats.find((g) => g.type === 'weight')!;
  assert.ok(weightGroup);
  assert.equal(weightGroup.value?.min, 1400);
  assert.ok(weightGroup.filters.some((f) => f.id === 'explicit.stat_681332047' && f.value?.weight === -10));

  const andGroup = payload.query.stats.find((g) => g.type === 'and')!;
  assert.ok(andGroup);
  assert.ok(andGroup.filters.some((f) => f.id === 'explicit.stat_124859000' && f.value?.min === 250));
  assert.ok(andGroup.filters.some((f) => f.id === 'explicit.stat_681332047' && f.value?.max === 14));
  // Open Prefix / Open Suffix must NOT appear in Unique Mode `and` group
  assert.equal(andGroup.filters.some((f) => f.id === 'pseudo.pseudo_number_of_empty_prefix_mods'), false);

  // Negative minWeightSum preserved in weightGroup.value.min when allowSignedWeights is true
  const negPayload = buildTradePayload({
    category: glovesCat,
    uniqueName: horrors.name,
    baseType: horrors.baseType,
    allowSignedWeights: true,
    weightedFilters: calcNeg.weightedFilters,
    minWeightSum: calcNeg.tradeMin,
    filters: DEFAULT_QUICK_FILTERS,
  });
  assert.equal(negPayload.query.stats[0].value?.min, -120);
});

test('v1.020 Unique Mode Persistence: Presets, Backup JSON, Share Setup (#s=...) round-trip & Rare backwards compatibility', () => {
  const starterDb = createStarterDatabase();
  const ingenuity = (starterDb.uniques ?? []).find((u) => u.name === 'Ingenuity')!;
  assert.ok(ingenuity);

  const uniqueConfig = normalizeSavedUniqueConfig({
    uniqueId: ingenuity.id,
    uniqueName: ingenuity.name,
    baseType: ingenuity.baseType,
    variant: 2,
    selectedStats: [
      { statLineId: 'imp-0', multiplier: 1, direction: 'up', required: true, reqValue: '2' },
      { statLineId: 'exp-0', multiplier: 1.5, direction: 'up', required: false, reqValue: '' },
    ],
    vaalMods: [{ modId: 'vaal_1', multiplier: 1, mode: 'req', required: true, reqMin: '10' }],
    vaalCountGroupMins: { 1: 1 },
    perfectionPct: 85,
    manualMinOverride: '',
    isMinCleared: false,
  });
  assert.ok(uniqueConfig);
  assert.equal(uniqueConfig!.uniqueName, 'Ingenuity');
  assert.equal(uniqueConfig!.selectedStats.length, 2);
  assert.equal(uniqueConfig!.perfectionPct, 85);

  // Backup JSON round-trip preserves itemMode='unique' and uniqueConfig
  const uniquePreset: SavedPreset = {
    id: 'preset-unique-1',
    folderId: null,
    name: 'High-Roll Ingenuity',
    categoryId: ingenuity.categoryId,
    defenseSubtype: 'all',
    maxIlvl: 85,
    selectedMods: [],
    threshold: DEFAULT_THRESHOLD_SETTINGS,
    filters: { ...DEFAULT_QUICK_FILTERS, corrupted: 'any' },
    itemMode: 'unique',
    uniqueConfig: uniqueConfig!,
    tradeUrl: 'https://www.pathofexile.com/trade2/search/poe2/Standard?q={}',
    createdAt: '2026-12-08T00:00:00.000Z',
    updatedAt: '2026-12-08T00:00:00.000Z',
  };
  const rarePreset = createExampleBootsPreset(undefined, 'Standard');
  const backup = createBackupPayload([], [rarePreset, uniquePreset], {});
  const restored = parseBackupJson(JSON.stringify(backup));
  assert.equal(restored.presets.length, 2);
  assert.notEqual(restored.presets[0].itemMode, 'unique');
  assert.equal(restored.presets[1].itemMode, 'unique');
  assert.equal(restored.presets[1].uniqueConfig?.uniqueName, 'Ingenuity');
  assert.equal(restored.presets[1].uniqueConfig?.selectedStats[0].reqValue, '2');
  assert.equal(restored.presets[1].uniqueConfig?.vaalMods?.[0].modId, 'vaal_1');

  // Share Setup (#s=...) round-trip for Unique Mode
  const uniqueHash = encodeSharedSetupToHash({
    itemMode: 'unique',
    uniqueConfig: uniqueConfig!,
    categoryId: ingenuity.categoryId,
    defenseSubtype: 'all',
    maxIlvl: 85,
    selectedMods: [],
    categoryModById: new Map(),
    manualMappings: {},
    threshold: DEFAULT_THRESHOLD_SETTINGS,
    filters: { ...DEFAULT_QUICK_FILTERS, maxPrice: '50', currency: 'divine' },
  });
  const decodedUnique = decodeSharedSetupFromHash(uniqueHash);
  assert.ok(decodedUnique);
  assert.equal(decodedUnique!.itemMode, 'unique');
  assert.equal(decodedUnique!.uniqueConfig?.uniqueName, 'Ingenuity');
  assert.equal(decodedUnique!.uniqueConfig?.variant, 2);
  assert.equal(decodedUnique!.uniqueConfig?.perfectionPct, 85);
  assert.equal(decodedUnique!.uniqueConfig?.selectedStats.length, 2);
  assert.equal(decodedUnique!.uniqueConfig?.selectedStats[1].multiplier, 1.5);
  assert.equal(decodedUnique!.filters.maxPrice, '50');
  assert.equal(decodedUnique!.filters.currency, 'divine');

  // Rare Mode Share Setup remains 100% backwards-compatible
  const rareHash = encodeSharedSetupToHash({
    categoryId: 'armour.gloves',
    defenseSubtype: 'str',
    maxIlvl: 85,
    selectedMods: [],
    categoryModById: new Map(),
    manualMappings: {},
    threshold: DEFAULT_THRESHOLD_SETTINGS,
    filters: DEFAULT_QUICK_FILTERS,
  });
  const decodedRare = decodeSharedSetupFromHash(rareHash);
  assert.ok(decodedRare);
  assert.equal(decodedRare!.itemMode, 'rare');
  assert.equal(decodedRare!.uniqueConfig, undefined);

  // Older RePoE DB without `uniques` array triggers one-time auto-migration
  const legacyDbWithoutUniques: ModDatabase = {
    ...starterDb,
    source: 'repoe',
    version: CURRENT_REPOE_SCHEMA_VERSION,
    uniques: undefined,
  };
  assert.equal(databaseNeedsBaseTypesMigration(legacyDbWithoutUniques), true);
  assert.equal(
    databaseNeedsBaseTypesMigration({
      ...starterDb,
      source: 'repoe',
      version: CURRENT_REPOE_SCHEMA_VERSION,
    }),
    false
  );
});

test('v1.044 Scalable Grants Skill promoted to rollable (ilvlScaled) while fixed Grants Skill & Unscalable Value remain FIXED', () => {
  assert.equal(isForcedFixedUniqueLine('Grants Skill: Level (1-20) Crushing Fear'), false);
  assert.equal(isForcedFixedUniqueLine('grants skill: level 19 Blink'), true);
  assert.equal(isForcedFixedUniqueLine('Grants Skill: Raise Shield'), true);
  assert.equal(isForcedFixedUniqueLine('100% increased Attribute Requirements — Unscalable Value'), true);
  assert.equal(isForcedFixedUniqueLine('(200-300)% increased Evasion Rating'), false);

  assert.equal(
    formatFixedUniqueLineDisplay('Grants Skill: Level (1-20) Crushing Fear'),
    'Grants Skill: Level (1-20) Crushing Fear'
  );

  // Direct extractUniqueStatRange promotes scalable Grants Skill (1-20) to rollable with ilvlScaled: true
  const gsRange = extractUniqueStatRange('Grants Skill: Level (1-20) Crushing Fear');
  assert.equal(gsRange.isFixed, false);
  assert.equal(gsRange.ilvlScaled, true);
  assert.equal(gsRange.min, 1);
  assert.equal(gsRange.max, 20);
  assert.equal(gsRange.normalizedTemplate, 'Grants Skill: Level # Crushing Fear');

  // Full Lua parse promotes scalable Grants Skill into rollableImplicits while keeping Unscalable Value & fixed lines in fixedLines
  const lua = `
[[
Horror's Flight
Spined Bracers
Implicits: 1
Grants Skill: Level (1-20) Crushing Fear
(200-300)% increased Evasion Rating
+(13-23) to Dexterity
Adds (19-23) to (31-37) Chaos Damage to Attacks
(10-20)% increased Attack Speed
+25 to Spirit — Unscalable Value
Cannot be Poisoned
]]
`;
  const parsed = parsePob2UniquesLua(lua, 'gloves.lua');
  assert.equal(parsed.length, 1);
  const active = getActiveUniqueLines(parsed[0]);
  assert.equal(active.rollableImplicits.length, 1);
  assert.equal(active.rollableImplicits[0].ilvlScaled, true);
  assert.equal(active.rollableImplicits[0].min, 1);
  assert.equal(active.rollableImplicits[0].max, 20);
  assert.equal(active.rollableImplicits[0].normalizedTemplate, 'Grants Skill: Level # Crushing Fear');
  assert.equal(active.rollableExplicits.length, 4);
  assert.equal(active.fixedLines.length, 2);
  assert.ok(active.fixedLines.some((l) => l.rawText.includes('Unscalable Value')));

  // Defensive hydration guard: stale cached IndexedDB record where Grants Skill was stored as fixed `(scales with ilvl)` is auto-promoted
  const staleCachedUnique = {
    ...parsed[0],
    lines: [
      {
        id: 'imp::0::grants skill: level # crushing fear',
        rawText: 'Grants Skill: Level 1–20 Crushing Fear (scales with ilvl)',
        normalizedTemplate: 'Grants Skill: Level # Crushing Fear',
        section: 'implicit' as const,
        isFixed: true,
        isDualRange: false,
        defaultDirection: 'up' as const,
      },
      ...parsed[0].lines.filter((l) => l.section === 'explicit' && !l.isFixed),
    ],
  };
  const promoted = getActiveUniqueLines(staleCachedUnique);
  assert.equal(promoted.rollableImplicits.length, 1);
  assert.equal(promoted.rollableImplicits[0].isFixed, false);
  assert.equal(promoted.rollableImplicits[0].ilvlScaled, true);
  assert.equal(promoted.rollableImplicits[0].min, 1);
  assert.equal(promoted.rollableImplicits[0].max, 20);
  assert.equal(promoted.rollableExplicits.length, 4);
  assert.equal(promoted.fixedLines.length, 0);
});

test('v1.021 Unique Clipboard Parser: Format C raw PoE 2 Trade text, Format A/B Ctrl+Alt+C, dual damage avg, and Day-1 new-league fallback', () => {
  const starterDb = createStarterDatabase();
  const uniqueIndex = buildUniqueNameIndex(starterDb.uniques);
  const statIndex = buildStatLookupIndex(starterDb.tradeStats);

  // 1. Format C — Raw highlighted PoE 2 Trade Website text (NO Rarity:, NO --------, NO (min-max))
  const tradeWebsiteText = `
Horror's Flight
Spined Bracers
Gloves
Evasion Rating: 556 (augmented)
Requires: Level 58, 82 Dex
Item Level: 79
Grants Skill: Level 19 Crushing Fear
271% increased Evasion Rating
+18 to Dexterity
Adds 21 to 36 Chaos Damage to Attacks
16% increased Attack Speed
Cannot be Poisoned
~price 10 exalted
Evasion556
`;
  assert.equal(looksLikePoe2UniqueText(tradeWebsiteText, uniqueIndex), true);
  assert.equal(looksLikePoe2UniqueText('Rarity: Rare\nGrim Grip\nStocky Mitts', uniqueIndex), false);

  const parsedTrade = parsePastedUniqueItem({
    rawText: tradeWebsiteText,
    database: starterDb,
    uniqueNameIndex: uniqueIndex,
    manualMappings: {},
    statLookupIndex: statIndex,
  });

  assert.equal(parsedTrade.isUnique, true);
  assert.equal(parsedTrade.source, 'trade_text');
  assert.equal(parsedTrade.itemName, "Horror's Flight");
  assert.equal(parsedTrade.baseType, 'Spined Bracers');
  assert.equal(parsedTrade.itemLevel, 79);
  assert.equal(parsedTrade.matchedStats.length, 5);
  assert.ok(parsedTrade.matchedStats.every((s) => s.matched));

  // Verify exact stat perfection %:
  // Level 19 Crushing Fear in [1, 20] -> 18/19 = 94.7%
  // 271 in [200, 300] -> 71.0%
  // +18 in [13, 23] -> 50.0%
  // Adds 21 to 36 (avg 28.5) in [25, 30] -> 70.0%
  // 16 in [10, 20] -> 60.0%
  // Average = (94.7368 + 71 + 50 + 70 + 60) / 5 = 69.1%
  const standaloneEval = evaluatePastedUnique({
    parsed: parsedTrade,
    activeItemMode: 'rare',
    activeUnique: null,
    activeSelectedStats: [],
    activeDeltaCalc: null,
  });
  assert.equal(standaloneEval.matchesActiveSetup, false);
  assert.equal(standaloneEval.overallPerfectionPct, 69.1);
  assert.equal(standaloneEval.rows[0].statPerfectionPct, 94.7);
  assert.equal(standaloneEval.rows[1].statPerfectionPct, 71);
  assert.equal(standaloneEval.rows[2].statPerfectionPct, 50);
  assert.equal(standaloneEval.rows[3].statPerfectionPct, 70);
  assert.equal(standaloneEval.rows[4].statPerfectionPct, 60);

  // 2. Format B — In-Game Ctrl+Alt+C with descriptor headers, inline ranges, (rune), (enchant), Corrupted, flavor text
  const inGameAltText = `Item Class: Gloves
Rarity: Unique
Horror's Flight
Spined Bracers
--------
Quality: +20% (augmented)
Evasion Rating: 612 (augmented)
Sockets: S S
--------
Item Level: 82
--------
{ Enchant Modifier }
+12% to Fire Resistance (enchant)
--------
{ Rune }
+25 to maximum Life (rune)
--------
{ Implicit Modifier }
Grants Skill: Level 19 Crushing Fear
--------
{ Unique Modifier — Evasion }
271(200-300)% increased Evasion Rating
{ Unique Modifier — Attribute }
+23(13-23) to Dexterity
{ Unique Modifier — Damage, Chaos, Attack }
Adds 23(19-23) to 33(31-37) Chaos Damage to Attacks
{ Unique Modifier — Attack, Speed }
18(10-20)% increased Attack Speed
Cannot be Poisoned
--------
Fear does not dull the blade; it sharpens the hand.
--------
Corrupted`;

  const parsedInGame = parsePastedUniqueItem({
    rawText: inGameAltText,
    database: starterDb,
    uniqueNameIndex: uniqueIndex,
    manualMappings: {},
    statLookupIndex: statIndex,
  });
  assert.equal(parsedInGame.isUnique, true);
  assert.equal(parsedInGame.source, 'ingame');
  assert.equal(parsedInGame.isCorrupted, true);
  assert.equal(parsedInGame.sockets, 2);
  assert.equal(parsedInGame.detectedVaalImplicits.length, 1);
  assert.equal(parsedInGame.matchedStats.length, 5);
  const chaosMatch = parsedInGame.matchedStats.find((m) =>
    m.statLine.normalizedTemplate.includes('Chaos Damage')
  )!;
  assert.equal(chaosMatch.rolledValue, 28);
  assert.equal(chaosMatch.min, 25);
  assert.equal(chaosMatch.max, 30);
  assert.equal(calculateUniqueStatPerfectionPct(28, 25, 30, 'up'), 60);
  assert.ok(parsedInGame.ignoredLines.some((l) => l.reason === 'rune'));

  // 3. Active Setup Benchmark (matching Horror's Flight with REQ pass/fail & Passes/Fails Setup)
  const horrors = (starterDb.uniques ?? []).find((u) => u.name === "Horror's Flight")!;
  const activeLines = getActiveUniqueLines(horrors);
  const catBaseLookup = buildCategoryBaseModLookup(starterDb.modsByCategory[horrors.categoryId]);
  const resolvedMap = new Map(
    activeLines.rollableExplicits.map((s) => [
      s.id,
      resolveUniqueStatTradeId(s, horrors.categoryId, catBaseLookup, statIndex, {}),
    ])
  );
  const selectedStats = activeLines.rollableExplicits.map((s, idx) => ({
    statLineId: s.id,
    multiplier: idx === 3 ? 2.0 : 1.0,
    direction: s.defaultDirection,
    required: idx === 3,
    reqValue: idx === 3 ? '17' : '',
  }));
  const deltaCalc = calculateUniqueDeltaWeights({
    rollableStats: activeLines.rollableExplicits,
    selectedStatMap: new Map(selectedStats.map((s) => [s.statLineId, s])),
    resolvedStatByLineId: resolvedMap,
    vaalMods: [],
    selectedVaalMods: [],
    vaalCountGroupMins: {},
    vaalStatIdByModId: new Map(),
    maxIlvl: 85,
    vmaxOverrides: {},
    perfectionPct: 75,
    manualMinOverride: '',
    isMinCleared: false,
  });

  const evalPass = evaluatePastedUnique({
    parsed: parsedInGame,
    activeItemMode: 'unique',
    activeUnique: horrors,
    activeSelectedStats: selectedStats,
    activeDeltaCalc: deltaCalc,
  });
  assert.equal(evalPass.matchesActiveSetup, true);
  assert.equal(evalPass.passesSetup, true);
  assert.equal(evalPass.failedReqCount, 0);

  const evalFail = evaluatePastedUnique({
    parsed: parsedTrade,
    activeItemMode: 'unique',
    activeUnique: horrors,
    activeSelectedStats: selectedStats,
    activeDeltaCalc: deltaCalc,
  });
  assert.equal(evalFail.matchesActiveSetup, true);
  assert.equal(evalFail.passesSetup, false);
  assert.equal(evalFail.failedReqCount, 1);

  // 4. Downside direction math & Tab 2 Upgrade target clamping (<= 100%)
  assert.equal(calculateUniqueStatPerfectionPct(6, 5, 15, 'down'), 90);
  assert.equal(calculateUniqueStatPerfectionPct(14, 5, 15, 'down'), 10);
  assert.equal(calculateUniqueStatPerfectionPct(320, 200, 300, 'up'), 120);
  assert.equal(computeUniqueUpgradeTargetPct(94.2, 15), 100);
  assert.equal(computeUniqueUpgradeTargetPct(62.8, 10), 73);

  const loadPlan = buildUniqueLoadPlan({
    parsed: parsedTrade,
    overrides: {
      [activeLines.rollableExplicits[0].id]: { checked: true, multiplier: 2 },
      [activeLines.rollableExplicits[1].id]: { checked: false, multiplier: 1 },
    },
    targetPerfectionPct: 80,
  });
  assert.ok(loadPlan);
  assert.equal(loadPlan!.checkedCount, 4);
  assert.equal(loadPlan!.currentWeightedPerfectionPct, 73.3);
  assert.equal(loadPlan!.targetPerfectionPct, 80);

  // 5. Day-1 New-League Fallback (unseen Unique with Ctrl+Alt+C inline ranges)
  const day1Text = `Item Class: Gloves
Rarity: Unique
Chronomancer's Grasp
Expert Riveted Mitts
--------
Item Level: 84
--------
{ Unique Modifier }
+88(60-100) to maximum Life
16(10-20)% increased Attack Speed
+31(20-40)% to Fire Resistance
--------
Time bends to those who seize it.`;

  assert.equal(looksLikePoe2UniqueText(day1Text, uniqueIndex), true);
  const parsedDay1 = parsePastedUniqueItem({
    rawText: day1Text,
    database: starterDb,
    uniqueNameIndex: uniqueIndex,
    manualMappings: {},
    statLookupIndex: statIndex,
  });
  assert.equal(parsedDay1.isUnique, true);
  assert.equal(parsedDay1.source, 'day1_fallback');
  assert.equal(parsedDay1.isDay1Synthetic, true);
  assert.equal(parsedDay1.unique?.name, "Chronomancer's Grasp");
  assert.equal(parsedDay1.categoryId, 'armour.gloves');
  assert.equal(parsedDay1.matchedStats.length, 3);
  assert.equal(parsedDay1.fixedLines.length, 0);
  assert.ok(parsedDay1.matchedStats[0].tradeStat.statId);
  assert.ok(parsedDay1.matchedStats[1].tradeStat.statId);
  assert.equal(parsedDay1.matchedStats[0].min, 60);
  assert.equal(parsedDay1.matchedStats[0].max, 100);
});

test('v1.022 generateDefaultPresetMeta: Unique mode (%, Any Roll, Vaal, Mult/REQ, filters) & Rare/Craft mode (Holistic, Weighted, Sorted, constraints, <=48/<=280 caps)', () => {
  const starterDb = createStarterDatabase();
  const glovesCat = starterDb.categories.find((c) => c.id === 'armour.gloves')!;
  const ringCat = starterDb.categories.find((c) => c.id === 'accessory.ring')!;
  const horrors = (starterDb.uniques ?? []).find((u) => u.name === "Horror's Flight")!;
  const horrorsLines = getActiveUniqueLines(horrors).rollableExplicits;
  const glovesMods = starterDb.modsByCategory['armour.gloves'];

  // 0. Shorthand label checks
  assert.equal(shortenStatLabelForNote('#% increased Evasion Rating'), 'Evasion');
  assert.equal(shortenStatLabelForNote('#% increased Attack Speed'), 'AS');
  assert.equal(shortenStatLabelForNote('+# to Dexterity'), 'Dex');
  assert.equal(shortenStatLabelForNote('Adds # to # Chaos Damage to Attacks'), 'Chaos Dmg');

  // 1. Unique mode with targetPerfectionPct > 0, custom Mult, REQ threshold, Corrupted: No, Max 5 Div
  const uniqueMeta = generateDefaultPresetMeta({
    itemMode: 'unique',
    category: glovesCat,
    defenseSubtype: 'dex',
    baseType: horrors.baseType,
    selectedMods: [],
    countGroupMins: {},
    thresholdSettings: DEFAULT_THRESHOLD_SETTINGS,
    unique: horrors,
    uniqueRollableStats: horrorsLines,
    uniqueSelectedStats: [
      { statLineId: horrorsLines[0].id, multiplier: 1, direction: 'up', required: false, reqValue: '' },
      { statLineId: horrorsLines[1].id, multiplier: 1, direction: 'up', required: false, reqValue: '' },
      { statLineId: horrorsLines[2].id, multiplier: 1, direction: 'up', required: false, reqValue: '' },
      { statLineId: horrorsLines[3].id, multiplier: 0.5, direction: 'up', required: true, reqValue: '16' },
    ],
    uniqueVaalMods: [],
    uniquePerfectionPct: 74,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      corrupted: 'false',
      maxPrice: '5',
      currency: 'divine',
    },
  });
  assert.equal(uniqueMeta.defaultName, "Horror's Flight (74%+)");
  assert.ok(uniqueMeta.defaultName.length <= MAX_DEFAULT_PRESET_NAME_LENGTH);
  assert.ok(uniqueMeta.defaultNote.includes('Stats: Evasion, Dex, Chaos Dmg, AS (0.5x) >=16'));
  assert.ok(uniqueMeta.defaultNote.includes('Corrupted: No'));
  assert.ok(uniqueMeta.defaultNote.includes('Max 5 Div'));
  assert.ok(uniqueMeta.defaultNote.length <= MAX_DEFAULT_PRESET_NOTE_LENGTH);

  // 2. Unique mode with 0% (Any Roll) + active Vaal Implicit
  const vaalMockMod: ModDefinition = {
    id: 'vaal_crit',
    categoryId: 'armour.gloves',
    pool: 'corrupted',
    text: '#% increased Critical Hit Chance',
    affixType: 'prefix',
    group: 'VaalCrit',
    isRangeMod: false,
    isLocal: false,
    tiers: [
      { id: 'vaal_crit_t1', tierNumber: 1, name: 'Vaal', requiredLevel: 1, values: [{ min: 15, max: 25 }] },
    ],
  };
  const uniqueVaalMeta = generateDefaultPresetMeta({
    itemMode: 'unique',
    category: glovesCat,
    defenseSubtype: 'dex',
    baseType: horrors.baseType,
    selectedMods: [],
    countGroupMins: {},
    thresholdSettings: DEFAULT_THRESHOLD_SETTINGS,
    unique: horrors,
    uniqueRollableStats: horrorsLines,
    uniqueSelectedStats: [{ statLineId: horrorsLines[0].id, multiplier: 1, direction: 'up' }],
    uniqueVaalMods: [
      { config: { modId: vaalMockMod.id, multiplier: 1, mode: 'req', reqMin: '20' }, mod: vaalMockMod },
    ],
    uniquePerfectionPct: 0,
    filters: { ...DEFAULT_QUICK_FILTERS, sort: 'price_asc' },
  });
  assert.equal(uniqueVaalMeta.defaultName, "Horror's Flight (Any Roll, Vaal)");
  assert.ok(uniqueVaalMeta.defaultNote.includes('Vaal: REQ Crit Chance >=20'));
  assert.ok(uniqueVaalMeta.defaultNote.includes('Sort: Price'));

  // 3. Rare / Craft mode: Holistic active + REQ + COUNT + NOT + Open Prefix + weighted threshold
  const lifeMod = glovesMods.find((m) => m.id.includes('max_life'))!;
  const fireResMod = glovesMods.find((m) => m.id.includes('fire_res'))!;
  const coldResMod = glovesMods.find((m) => m.id.includes('cold_res'))!;
  const asMod = glovesMods.find((m) => m.id.includes('attack_speed'))!;

  const rareHolisticMeta = generateDefaultPresetMeta({
    itemMode: 'rare',
    category: glovesCat,
    defenseSubtype: 'str',
    baseType: '',
    selectedMods: [
      { config: { modId: lifeMod.id, multiplier: 1, mode: 'req', reqMin: '90' }, mod: lifeMod },
      { config: { modId: fireResMod.id, multiplier: 1, mode: 'count', countGroup: 1 }, mod: fireResMod },
      { config: { modId: coldResMod.id, multiplier: 1, mode: 'count', countGroup: 1 }, mod: coldResMod },
      { config: { modId: asMod.id, multiplier: 0, mode: 'not' }, mod: asMod },
    ],
    countGroupMins: { 1: 1 },
    thresholdSettings: {
      targetMatchedMods: 3,
      targetPerfectionPct: 80,
      manualMinOverride: '',
      isMinCleared: false,
    },
    weightedSumTierEstimate: { label: '≈ T2 (high, 76%)', tier: 2, maxTier: 6, tooltip: '' },
    holisticTarget: {
      mode: 'ar',
      perfectionPct: 75,
      prefixOverride: 'auto',
      asOverride: 'auto',
      excludeInflatingRunes: true,
    },
    holisticResult: {
      isSupported: true,
      kind: 'defence',
      isActive: true,
      mode: 'ar',
      availableModes: ['ar'],
      referenceBaseName: 'Expert Moulded Mitts',
      isExplicitBase: false,
      budget: {
        hardPre: 1,
        softPre: 0,
        autoPrefixBudget: 2,
        effectivePrefixBudget: 2,
        hardSuf: 0,
        autoAsBudget: 0,
        effectiveAsBudget: 0,
      },
      stats: [
        {
          key: 'ar',
          shortLabel: 'AR',
          filterField: 'minArmour',
          maxCeiling: 980,
          targetFloor: 875,
        },
      ],
      rollQualityLabel: '≈ T1 (mid, 55%)',
      rollQualityPct: 75,
      localModIds: new Set(),
      overlappingSelectedModIds: [],
      equipmentOverrides: { minArmour: '875' },
    },
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      openPrefix: true,
      minSockets: '2',
      maxSockets: '2',
    },
  });
  assert.equal(rareHolisticMeta.defaultName, 'Gloves (STR) · 875+ AR · 80%');
  assert.ok(rareHolisticMeta.defaultName.length <= MAX_DEFAULT_PRESET_NAME_LENGTH);
  assert.ok(rareHolisticMeta.defaultNote.includes('Holistic: 875+ AR (≈ T1 mid, 2 Pre, No Runes)'));
  assert.ok(rareHolisticMeta.defaultNote.includes('REQ: Life >=90'));
  assert.ok(rareHolisticMeta.defaultNote.includes('COUNT 1 (min 1): Fire Res, Cold Res'));
  assert.ok(rareHolisticMeta.defaultNote.includes('NOT: AS'));
  assert.ok(rareHolisticMeta.defaultNote.includes('Top-3 ≈ T2 high'));
  assert.ok(rareHolisticMeta.defaultNote.includes('Open Prefix'));
  assert.ok(rareHolisticMeta.defaultNote.includes('Sockets 2'));
  assert.ok(rareHolisticMeta.defaultNote.length <= MAX_DEFAULT_PRESET_NOTE_LENGTH);

  // 4. Rare / Craft mode: Weighted-only with Base Type & Sorted (0%)
  const rareSortedMeta = generateDefaultPresetMeta({
    itemMode: 'rare',
    category: ringCat,
    defenseSubtype: 'all',
    baseType: 'Breach Ring',
    selectedMods: [
      { config: { modId: lifeMod.id, multiplier: 1, mode: 'weighted' }, mod: lifeMod },
      { config: { modId: fireResMod.id, multiplier: 1, mode: 'weighted' }, mod: fireResMod },
    ],
    countGroupMins: {},
    thresholdSettings: {
      targetMatchedMods: 2,
      targetPerfectionPct: 0,
      manualMinOverride: '',
      isMinCleared: false,
    },
    filters: DEFAULT_QUICK_FILTERS,
  });
  assert.equal(rareSortedMeta.defaultName, 'Breach Ring · Sorted (2m)');

  // 5. Length caps strictly enforced even with very long Unique name & many stats
  const longUnique = {
    ...horrors,
    name: 'The Extraordinarily Verbose Chronomancer Sovereign Gauntlets of Eternity',
  };
  const longMeta = generateDefaultPresetMeta({
    itemMode: 'unique',
    category: glovesCat,
    defenseSubtype: 'dex',
    baseType: horrors.baseType,
    selectedMods: [],
    countGroupMins: {},
    thresholdSettings: DEFAULT_THRESHOLD_SETTINGS,
    unique: longUnique,
    uniqueRollableStats: horrorsLines,
    uniqueSelectedStats: Array.from({ length: 20 }, (_, i) => ({
      statLineId: horrorsLines[i % horrorsLines.length].id,
      multiplier: 1.5,
      direction: 'up' as const,
      required: true,
      reqValue: '100',
    })),
    uniqueVaalMods: [{ config: { modId: vaalMockMod.id, multiplier: 1 }, mod: vaalMockMod }],
    uniquePerfectionPct: 88,
    filters: { ...DEFAULT_QUICK_FILTERS, maxPrice: '50', currency: 'divine', corrupted: 'true' },
  });
  assert.ok(longMeta.defaultName.length <= MAX_DEFAULT_PRESET_NAME_LENGTH);
  assert.ok(longMeta.defaultName.endsWith('(88%+, Vaal)'));
  assert.ok(longMeta.defaultNote.length <= MAX_DEFAULT_PRESET_NOTE_LENGTH);
});

test('v1.023 PoB2 Unique parser: Variant-before-baseType, multi-base {variant:...}, Trade query.type guard, and corrupted cache migration', () => {
  const realWorldLua = `
[[
Hand of Wisdom and Action
Variant: Pre 0.2.0
Variant: Current
Source: Drops from unique{Xesht, We That Are One} in normal{Twisted Domain}
{variant:1}Furtive Wraps
{variant:2}Spiral Wraps
+(15-25) to Dexterity
+(15-25) to Intelligence
{variant:1}3% increased Attack Speed per 20 Dexterity
{variant:2}1% increased Attack Speed per 20 Dexterity
Adds 1 to 10 Lightning Damage to Attacks per 20 Intelligence
]],[[
Oaksworn
Variant: Pre 0.2.0
Variant: Pre 0.3.0
Variant: Current
Sigil Crest Shield
Implicits: 1
Grants Skill: Raise Shield
{variant:1,2}(40-60)% increased Block chance
{variant:3}(20-30)% increased Block chance
(80-120)% increased Armour and Energy Shield
{variant:1}+50 to Spirit
+(17-23)% to Chaos Resistance
{variant:2,3}50% increased Life Regeneration rate
]],[[
Pillar of the Caged God
Variant: Pre 0.2.0
Variant: Current
Long Quarterstaff
Implicits: 1
16% increased Melee Strike Range with this weapon
{variant:1}2% increased Area of Effect for Attacks per 10 Intelligence
{variant:2}1% increased Area of Effect for Attacks per 10 Intelligence
{variant:1}2% increased Attack Speed per 10 Dexterity
{variant:2}1% increased Attack Speed per 10 Dexterity
10% increased Weapon Damage per 10 Strength
]],[[
Seeing Stars
{variant:1,2}Plated Mace
{variant:3}Marching Mace
Variant: Pre 0.1.1
Variant: Pre 0.4.0
Variant: Current
{variant:1}Adds (9-12) to (18-22) Cold Damage
{variant:2}Adds (12-16) to (22-25) Cold Damage
{variant:3}Adds (24-31) to (36-46) Cold Damage
(10-20)% increased Attack Speed
Energy Generation is doubled
]],[[
The Surrender
{variant:1}Stone Tower Shield
{variant:2}Vaal Tower Shield
Variant: Pre 0.4.0
Variant: Current
Implicits: 1
Grants Skill: Raise Shield
(40-60)% increased Block chance
(150-200)% increased Armour
+(150-200) to Stun Threshold
Recover 4% of maximum Life when you Block
]],[[
Voll's Protector
{variant:1}Ironclad Vestments
{variant:2}Plated Vestments
Variant: Pre 0.1.1
Variant: Pre 0.4.0
Variant: Current
{variant:1}(100-150)% increased Armour and Energy Shield
{variant:2}(150-200)% increased Armour and Energy Shield
25% reduced maximum Mana
{variant:2,3}+(13-17)% to Chaos Resistance
25% chance to gain a Power Charge on Critical Hit
]],[[
Goregirdle
Plate Belt
Variant: Pre 0.5.0
Variant: Current
Implicits: 3
{variant:2}+(140-180) to Armour
{variant:1}+(100-140) to Armour
Has (1-3) Charm Slot
+(20-30) to Strength
Defend with 200% of Armour
]],[[
Current Not Last Test
Variant: Current
Variant: Legacy Alt
Gold Ring
Implicits: 0
+(10-20) to maximum Life
]]
`;

  const parsed = parsePob2UniquesLua(realWorldLua, 'special.lua');
  assert.equal(parsed.length, 8);
  assert.equal(countCorruptedUniqueBaseTypes(parsed), 0);
  assert.equal(hasCorruptedUniqueBaseTypes(parsed), false);

  // 1. Hand of Wisdom and Action: Variant: on line 2 + Source: + multi-base without Implicits:
  const howa = parsed.find((u) => u.name === 'Hand of Wisdom and Action')!;
  assert.ok(howa);
  assert.deepEqual(howa.variants, ['Pre 0.2.0', 'Current']);
  assert.equal(howa.defaultVariant, 2);
  assert.equal(howa.baseType, 'Spiral Wraps');
  assert.deepEqual(howa.baseTypeByVariant, { 1: 'Furtive Wraps', 2: 'Spiral Wraps' });
  assert.equal(getActiveUniqueBaseType(howa, 1), 'Furtive Wraps');
  assert.equal(getActiveUniqueBaseType(howa, 2), 'Spiral Wraps');
  assert.equal(howa.categoryId, 'armour.gloves');
  const howaV2 = getActiveUniqueLines(howa, 2);
  assert.equal(howaV2.rollableExplicits.length, 2);
  assert.ok(howaV2.fixedLines.every((l) => !/Wraps/i.test(l.rawText)));
  assert.ok(howaV2.fixedLines.some((l) => l.rawText.includes('1% increased Attack Speed per 20 Dexterity')));
  const howaV1 = getActiveUniqueLines(howa, 1);
  assert.ok(howaV1.fixedLines.some((l) => l.rawText.includes('3% increased Attack Speed per 20 Dexterity')));

  // 2. Oaksworn: 3 variants before baseType + Implicits: 1
  const oak = parsed.find((u) => u.name === 'Oaksworn')!;
  assert.deepEqual(oak.variants, ['Pre 0.2.0', 'Pre 0.3.0', 'Current']);
  assert.equal(oak.defaultVariant, 3);
  assert.equal(oak.baseType, 'Sigil Crest Shield');
  assert.equal(oak.categoryId, 'armour.shield');
  const oakV3 = getActiveUniqueLines(oak, 3);
  assert.equal(oakV3.rollableExplicits.length, 3);
  assert.ok(oakV3.fixedLines.every((l) => !/Sigil Crest Shield/i.test(l.rawText)));

  // 3. Pillar of the Caged God: 2 variants before baseType + Implicits: 1
  const pillar = parsed.find((u) => u.name === 'Pillar of the Caged God')!;
  assert.deepEqual(pillar.variants, ['Pre 0.2.0', 'Current']);
  assert.equal(pillar.defaultVariant, 2);
  assert.equal(pillar.baseType, 'Long Quarterstaff');
  assert.equal(pillar.categoryId, 'weapon.warstaff');

  // 4. Seeing Stars: {variant:1,2}Plated Mace + {variant:3}Marching Mace
  const stars = parsed.find((u) => u.name === 'Seeing Stars')!;
  assert.deepEqual(stars.variants, ['Pre 0.1.1', 'Pre 0.4.0', 'Current']);
  assert.equal(stars.defaultVariant, 3);
  assert.equal(stars.baseType, 'Marching Mace');
  assert.deepEqual(stars.baseTypeByVariant, {
    1: 'Plated Mace',
    2: 'Plated Mace',
    3: 'Marching Mace',
  });
  assert.equal(getActiveUniqueBaseType(stars, 1), 'Plated Mace');
  assert.equal(getActiveUniqueBaseType(stars, 3), 'Marching Mace');
  assert.ok(getActiveUniqueLines(stars, 3).fixedLines.every((l) => !/Mace/i.test(l.rawText)));

  // 5. The Surrender: {variant:1}Stone Tower Shield + {variant:2}Vaal Tower Shield + Implicits: 1
  const surrender = parsed.find((u) => u.name === 'The Surrender')!;
  assert.equal(surrender.baseType, 'Vaal Tower Shield');
  assert.deepEqual(surrender.baseTypeByVariant, {
    1: 'Stone Tower Shield',
    2: 'Vaal Tower Shield',
  });
  assert.equal(getActiveUniqueBaseType(surrender, 1), 'Stone Tower Shield');
  assert.equal(getActiveUniqueLines(surrender, 2).rollableExplicits.length, 3);

  // 6. Voll's Protector: 3 variants where PoB2 tagged {variant:1} and {variant:2} -> variant 3 inherits Plated Vestments
  const volls = parsed.find((u) => u.name === "Voll's Protector")!;
  assert.equal(volls.defaultVariant, 3);
  assert.equal(volls.baseType, 'Plated Vestments');
  assert.deepEqual(volls.baseTypeByVariant, {
    1: 'Ironclad Vestments',
    2: 'Plated Vestments',
    3: 'Plated Vestments',
  });

  // 7. Goregirdle: variant-aware Implicits: 3 slicing
  const gore = parsed.find((u) => u.name === 'Goregirdle')!;
  const goreV2 = getActiveUniqueLines(gore, 2);
  assert.equal(goreV2.rollableImplicits.length, 2);
  assert.ok(goreV2.rollableImplicits.some((l) => l.rawText === '+(140-180) to Armour'));
  assert.equal(goreV2.rollableExplicits.length, 1);
  const goreV1 = getActiveUniqueLines(gore, 1);
  assert.equal(goreV1.rollableImplicits.length, 2);
  assert.ok(goreV1.rollableImplicits.some((l) => l.rawText === '+(100-140) to Armour'));

  // 8. "Current" variant takes priority even if not last
  const currentFirst = parsed.find((u) => u.name === 'Current Not Last Test')!;
  assert.equal(currentFirst.defaultVariant, 1);

  // 9. Defensive PoE 2 Trade payload guard: omit query.type when baseType matches /[:{}]/ or is empty
  const starterDb = createStarterDatabase();
  const glovesCat = starterDb.categories.find((c) => c.id === 'armour.gloves')!;

  const cleanPayload = buildTradePayload({
    category: glovesCat,
    uniqueName: 'Hand of Wisdom and Action',
    baseType: 'Spiral Wraps',
    allowSignedWeights: true,
    weightedFilters: [],
    minWeightSum: undefined,
    filters: { ...DEFAULT_QUICK_FILTERS, rarity: 'unique' },
  });
  assert.equal(cleanPayload.query.name, 'Hand of Wisdom and Action');
  assert.equal(cleanPayload.query.type, 'Spiral Wraps');
  assert.equal(cleanPayload.query.filters.type_filters.filters.rarity?.option, 'unique');

  const corruptedColonPayload = buildTradePayload({
    category: glovesCat,
    uniqueName: 'Hand of Wisdom and Action',
    baseType: 'Variant: Pre 0.2.0',
    allowSignedWeights: true,
    weightedFilters: [],
    minWeightSum: undefined,
    filters: { ...DEFAULT_QUICK_FILTERS, rarity: 'unique' },
  });
  assert.equal(corruptedColonPayload.query.name, 'Hand of Wisdom and Action');
  assert.equal(corruptedColonPayload.query.type, undefined);
  assert.equal(corruptedColonPayload.query.filters.type_filters.filters.rarity?.option, 'unique');

  const corruptedBracesPayload = buildTradePayload({
    category: glovesCat,
    uniqueName: 'The Surrender',
    baseType: '{variant:1}Stone Tower Shield',
    allowSignedWeights: true,
    weightedFilters: [],
    minWeightSum: undefined,
    filters: { ...DEFAULT_QUICK_FILTERS, rarity: 'unique' },
  });
  assert.equal(corruptedBracesPayload.query.type, undefined);

  // 10. Startup corrupted-base detector triggers automatic background re-parse even on current schema version
  assert.equal(isCorruptedUniqueBaseType('Variant: Pre 0.2.0'), true);
  assert.equal(isCorruptedUniqueBaseType('{variant:1}Stone Tower Shield'), true);
  assert.equal(isCorruptedUniqueBaseType('Spiral Wraps'), false);

  const corruptedCachedDb: ModDatabase = {
    ...starterDb,
    source: 'repoe',
    version: CURRENT_REPOE_SCHEMA_VERSION,
    uniques: [
      ...parsed,
      {
        ...howa,
        id: 'hand of wisdom and action::variant: pre 0.2.0',
        baseType: 'Variant: Pre 0.2.0',
      },
    ],
  };
  assert.equal(countCorruptedUniqueBaseTypes(corruptedCachedDb.uniques), 1);
  assert.equal(databaseNeedsBaseTypesMigration(corruptedCachedDb), true);

  const cleanCachedDb: ModDatabase = {
    ...starterDb,
    source: 'repoe',
    version: CURRENT_REPOE_SCHEMA_VERSION,
    uniques: parsed,
  };
  assert.equal(countCorruptedUniqueBaseTypes(cleanCachedDb.uniques), 0);
  assert.equal(databaseNeedsBaseTypesMigration(cleanCachedDb), false);
});

test('v1.024 Meta-Preset: pool aggregation/deduplication, defense base filtering, coverage, 1-click projection with Auto-Holistic, smart naming, and backup/share round-trips', () => {
  const starter = createStarterDatabase();

  // Build a controlled multi-category synthetic database covering Gloves, Boots, Ring, and Bow
  // across all 5 sections (Pseudo, Base, Desecrated, Essence, Vaal) + local/global deduplication
  const synthDb: ModDatabase = {
    ...starter,
    basesByCategory: {
      ...starter.basesByCategory,
      'armour.gloves': [
        {
          name: 'Sirenscale Gloves',
          dropLevel: 75,
          defenseSubtype: 'dex_int',
          sortPower: 170,
          summary: 'EV 120 · ES 50',
          defences: { evasion: { min: 120, max: 120 }, energyShield: { min: 50, max: 50 } },
        },
        {
          name: 'Titan Mitts',
          dropLevel: 75,
          defenseSubtype: 'str',
          sortPower: 160,
          summary: 'AR 160',
          defences: { armour: { min: 160, max: 160 } },
        },
      ],
      'weapon.bow': [
        {
          name: 'Gemini Bow',
          dropLevel: 78,
          sortPower: 106,
          summary: '60-110 Phys · 1.25 APS',
          weapon: { physMin: 60, physMax: 110, attacksPerSecond: 1.25 },
        },
      ],
    },
    modsByCategory: {
      ...starter.modsByCategory,
      'armour.gloves': [
        {
          id: 'gloves::life',
          group: 'IncreasedLife',
          categoryId: 'armour.gloves',
          text: '+# to maximum Life',
          affixType: 'prefix',
          pool: 'base',
          isRangeMod: false,
          isLocal: false,
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 80, max: 99 }] }],
        },
        {
          id: 'gloves::str_ar',
          group: 'LocalArmourPct',
          categoryId: 'armour.gloves',
          text: '#% increased Armour',
          affixType: 'prefix',
          pool: 'base',
          isRangeMod: false,
          isLocal: true,
          defenseSubtypes: ['str', 'str_dex', 'str_int'],
          statIds: ['local_physical_damage_reduction_rating_+%'],
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 70, max: 90 }] }],
        },
        {
          id: 'gloves::ev_es',
          group: 'LocalEvEsPct',
          categoryId: 'armour.gloves',
          text: '#% increased Evasion and Energy Shield',
          affixType: 'prefix',
          pool: 'base',
          isRangeMod: false,
          isLocal: true,
          defenseSubtypes: ['dex_int'],
          statIds: ['local_evasion_and_energy_shield_+%'],
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 80, max: 100 }] }],
        },
        {
          id: 'gloves::crit_local',
          group: 'CritChance',
          categoryId: 'armour.gloves',
          text: '#% increased Critical Hit Chance (local)',
          affixType: 'suffix',
          pool: 'base',
          isRangeMod: false,
          isLocal: true,
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 65, values: [{ min: 15, max: 25 }] }],
        },
        {
          id: 'gloves::fire_res',
          group: 'FireRes',
          categoryId: 'armour.gloves',
          text: '+#% to Fire Resistance',
          affixType: 'suffix',
          pool: 'base',
          isRangeMod: false,
          isLocal: false,
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 36, max: 45 }] }],
        },
        {
          id: 'gloves::cold_res',
          group: 'ColdRes',
          categoryId: 'armour.gloves',
          text: '+#% to Cold Resistance',
          affixType: 'suffix',
          pool: 'base',
          isRangeMod: false,
          isLocal: false,
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 36, max: 45 }] }],
        },
        {
          id: 'gloves::desecrated_proj',
          group: 'DesProj',
          categoryId: 'armour.gloves',
          text: '#% increased Projectile Speed',
          affixType: 'suffix',
          pool: 'desecrated',
          isRangeMod: false,
          isLocal: false,
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 15, max: 22 }] }],
        },
        {
          id: 'gloves::essence_dup_life',
          group: 'EssLife',
          categoryId: 'armour.gloves',
          text: '+# to maximum Life',
          affixType: 'prefix',
          pool: 'essence',
          isRangeMod: false,
          isLocal: false,
          isExclusiveEssence: false,
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 1, values: [{ min: 70, max: 85 }] }],
        },
        {
          id: 'gloves::essence_exclusive',
          group: 'EssMark',
          categoryId: 'armour.gloves',
          text: '#% increased Mark Effect',
          affixType: 'suffix',
          pool: 'essence',
          isRangeMod: false,
          isLocal: false,
          isExclusiveEssence: true,
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 1, values: [{ min: 12, max: 18 }] }],
        },
        {
          id: 'gloves::vaal_as',
          group: 'VaalAS',
          categoryId: 'armour.gloves',
          text: '#% increased Attack Speed',
          affixType: 'implicit',
          pool: 'corrupted',
          isRangeMod: false,
          isLocal: false,
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 1, values: [{ min: 5, max: 8 }] }],
        },
      ],
      'accessory.ring': [
        {
          id: 'ring::life',
          group: 'IncreasedLife',
          categoryId: 'accessory.ring',
          text: '+# to maximum Life',
          affixType: 'prefix',
          pool: 'base',
          isRangeMod: false,
          isLocal: false,
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 75, values: [{ min: 60, max: 129 }] }],
        },
        {
          id: 'ring::crit_global',
          group: 'CritChance',
          categoryId: 'accessory.ring',
          text: '#% increased Critical Hit Chance',
          affixType: 'prefix',
          pool: 'base',
          isRangeMod: false,
          isLocal: false,
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 20, max: 35 }] }],
        },
        {
          id: 'ring::fire_res',
          group: 'FireRes',
          categoryId: 'accessory.ring',
          text: '+#% to Fire Resistance',
          affixType: 'suffix',
          pool: 'base',
          isRangeMod: false,
          isLocal: false,
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 36, max: 45 }] }],
        },
      ],
      'weapon.bow': [
        {
          id: 'bow::local_phys_pct',
          group: 'LocalPhysPct',
          categoryId: 'weapon.bow',
          text: '#% increased Physical Damage',
          affixType: 'prefix',
          pool: 'base',
          isRangeMod: false,
          isLocal: true,
          statIds: ['local_physical_damage_+%'],
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 78, values: [{ min: 155, max: 179 }] }],
        },
        {
          id: 'bow::crit_local',
          group: 'CritChance',
          categoryId: 'weapon.bow',
          text: '#% increased Critical Hit Chance (local)',
          affixType: 'suffix',
          pool: 'base',
          isRangeMod: false,
          isLocal: true,
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 25, max: 38 }] }],
        },
        {
          id: 'bow::proj_speed',
          group: 'ProjSpeed',
          categoryId: 'weapon.bow',
          text: '#% increased Projectile Speed',
          affixType: 'suffix',
          pool: 'base',
          isRangeMod: false,
          isLocal: false,
          tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 30, max: 40 }] }],
        },
      ],
    },
  };

  // 1. Aggregation, deduplication, defense base filtering, prefix/suffix majority tie-breaking, and essenceExclusiveOnly
  const poolDexInt = aggregateMetaModPool({
    gearScopeCategories: ['armour.gloves', 'accessory.ring', 'weapon.bow'],
    defenseBases: ['dex_int'],
    maxIlvl: 85,
    database: synthDb,
    customMods: [],
    essenceExclusiveOnly: false,
  });

  // Pure STR Armour mod on Gloves MUST be filtered out when defenseBases = ['dex_int']
  assert.equal(poolDexInt.byPoolKey.has(buildMetaModPoolKey('base', '#% increased Armour')), false);
  // DEX/INT Evasion + ES mod MUST be present
  assert.equal(
    poolDexInt.byPoolKey.has(buildMetaModPoolKey('base', '#% increased Evasion and Energy Shield')),
    true
  );

  // `+# to maximum Life` appears on Gloves (80..99) + Ring (60..129) -> single deduplicated row with global range 60..129 and slotCount = 2
  const lifeKey = buildMetaModPoolKey('base', '+# to maximum Life');
  const lifeEntry = poolDexInt.byPoolKey.get(lifeKey)!;
  assert.ok(lifeEntry);
  assert.equal(lifeEntry.slotCount, 2);
  assert.equal(lifeEntry.globalMin, 60);
  assert.equal(lifeEntry.globalMax, 129);
  assert.equal(lifeEntry.displayAffixType, 'prefix');

  // Local vs global Critical Hit Chance across Gloves (suffix local), Ring (prefix global), Bow (suffix local)
  // Deduplicates to ONE row; 2 suffixes vs 1 prefix -> placed in Suffix column!
  const critKey = buildMetaModPoolKey('base', '#% increased Critical Hit Chance');
  const critEntry = poolDexInt.byPoolKey.get(critKey)!;
  assert.ok(critEntry);
  assert.equal(critEntry.slotCount, 3);
  assert.equal(critEntry.globalMin, 15);
  assert.equal(critEntry.globalMax, 38);
  assert.equal(critEntry.displayAffixType, 'suffix');

  // Essence Exclusive only hides non-exclusive Essence Life while keeping Exclusive Mark Effect
  const poolExclusive = aggregateMetaModPool({
    gearScopeCategories: ['armour.gloves'],
    defenseBases: ['dex_int'],
    maxIlvl: 85,
    database: synthDb,
    customMods: [],
    essenceExclusiveOnly: true,
  });
  assert.equal(
    poolExclusive.essencePrefixes.some(
      (e) => e.poolKey === buildMetaModPoolKey('essence', '+# to maximum Life')
    ),
    false
  );
  assert.equal(
    poolExclusive.essenceSuffixes.some(
      (e) => e.poolKey === buildMetaModPoolKey('essence', '#% increased Mark Effect')
    ),
    true
  );
  assert.equal(poolExclusive.hiddenEssenceCount, 1);

  // 2. Slot Coverage accuracy
  const pseudoEleKey = buildMetaModPoolKey('pseudo', '+#% total Elemental Resistance');
  const evEsKey = buildMetaModPoolKey('base', '#% increased Evasion and Energy Shield');
  const physKey = buildMetaModPoolKey('base', '#% increased Physical Damage');
  const desProjKey = buildMetaModPoolKey('desecrated', '#% increased Projectile Speed');
  const essMarkKey = buildMetaModPoolKey('essence', '#% increased Mark Effect');
  const vaalAsKey = buildMetaModPoolKey('corrupted', '#% increased Attack Speed');

  const metaConfig = {
    ...createDefaultMetaPresetConfig(85),
    gearScopeCategories: ['armour.gloves', 'accessory.ring', 'weapon.bow'],
    defenseBases: ['dex_int'] as typeof ALL_CONCRETE_DEFENSE_BASES,
    autoHolisticArmour: 'on' as const,
    autoHolisticWeapon: 'pdps' as const,
    selectedMods: [
      { poolKey: pseudoEleKey, section: 'pseudo' as const, text: '+#% total Elemental Resistance', multiplier: 1.5, mode: 'weighted' as const },
      { poolKey: lifeKey, section: 'base' as const, text: '+# to maximum Life', multiplier: 2.0, mode: 'weighted' as const },
      { poolKey: evEsKey, section: 'base' as const, text: '#% increased Evasion and Energy Shield', multiplier: 1.2, mode: 'weighted' as const },
      { poolKey: critKey, section: 'base' as const, text: '#% increased Critical Hit Chance', multiplier: 1.0, mode: 'not' as const },
      { poolKey: physKey, section: 'base' as const, text: '#% increased Physical Damage', multiplier: 1.5, mode: 'weighted' as const },
      { poolKey: desProjKey, section: 'desecrated' as const, text: '#% increased Projectile Speed', multiplier: 1.0, mode: 'weighted' as const },
      { poolKey: essMarkKey, section: 'essence' as const, text: '#% increased Mark Effect', multiplier: 1.3, mode: 'weighted' as const },
      { poolKey: vaalAsKey, section: 'corrupted' as const, text: '#% increased Attack Speed', multiplier: 1.0, mode: 'weighted' as const },
    ],
  };

  const coverage = computeMetaSlotCoverage({
    gearScopeCategories: metaConfig.gearScopeCategories,
    selectedMods: metaConfig.selectedMods,
    slotKeysByCategory: poolDexInt.slotKeysByCategory,
    categories: synthDb.categories,
  });
  const glovesCov = coverage.find((c) => c.categoryId === 'armour.gloves')!;
  const ringCov = coverage.find((c) => c.categoryId === 'accessory.ring')!;
  const bowCov = coverage.find((c) => c.categoryId === 'weapon.bow')!;
  assert.equal(glovesCov.matchedCount, 7); // pseudo ele, life, evEs, crit(NOT), desProj, essMark, vaalAs
  assert.equal(glovesCov.notCount, 1);
  assert.equal(ringCov.matchedCount, 3); // pseudo ele, life, crit(NOT)
  assert.equal(bowCov.matchedCount, 2); // phys, crit(NOT)

  // 3. Explicit 1-click Apply Projection onto Gloves (currently STR -> smartly overrides to DEX/INT + Holistic Both, skips local EV/ES weighted, keeps NOT crit)
  const glovesProj = projectMetaPresetToSlot({
    metaConfig,
    metaPresetName: 'Ranger Build Pool',
    targetCategoryId: 'armour.gloves',
    currentCategoryId: 'armour.gloves',
    currentDefenseSubtype: 'str',
    currentBaseType: 'Titan Mitts',
    currentHolisticTarget: { ...DEFAULT_HOLISTIC_TARGET, mode: 'off' },
    rareMaxIlvl: 85,
    database: synthDb,
    customMods: [],
  });
  assert.equal(glovesProj.categoryId, 'armour.gloves');
  assert.equal(glovesProj.defenseSubtype, 'dex_int');
  assert.equal(glovesProj.baseType, ''); // incompatible STR base cleared
  assert.equal(glovesProj.holisticTarget.mode, 'both');
  assert.equal(glovesProj.holisticTarget.perfectionPct, 60);
  assert.equal(glovesProj.skippedHolisticLocalCount, 1); // local EV/ES weighted skipped
  assert.equal(glovesProj.selectedMods.some((m) => m.modId === 'gloves::ev_es'), false);
  assert.equal(glovesProj.selectedMods.some((m) => m.modId === 'gloves::life' && m.multiplier === 2.0), true);
  assert.equal(glovesProj.selectedMods.some((m) => m.modId === 'gloves::crit_local' && m.mode === 'not'), true);
  assert.equal(glovesProj.selectedMods.some((m) => m.modId === 'gloves::desecrated_proj'), true);
  assert.equal(glovesProj.selectedMods.some((m) => m.modId === 'gloves::essence_exclusive'), true);
  assert.equal(glovesProj.selectedMods.some((m) => m.modId === 'gloves::vaal_as'), true);
  assert.equal(glovesProj.selectedMods.some((m) => m.modId.includes('pseudo::total_ele_res')), true);
  assert.ok(glovesProj.toastMessage.includes('Ranger Build Pool'));
  assert.ok(glovesProj.toastMessage.includes('DEX/INT'));
  assert.ok(glovesProj.toastMessage.includes('Holistic Both'));

  // 4. Projection onto Bow -> Auto-Holistic Weapon pDPS active, skips local % Phys weighted, keeps NOT local Crit!
  const bowProj = projectMetaPresetToSlot({
    metaConfig,
    metaPresetName: 'Ranger Build Pool',
    targetCategoryId: 'weapon.bow',
    currentCategoryId: 'armour.gloves',
    currentDefenseSubtype: 'dex_int',
    currentBaseType: '',
    currentHolisticTarget: { ...DEFAULT_HOLISTIC_TARGET, mode: 'both', perfectionPct: 75 },
    rareMaxIlvl: 85,
    database: synthDb,
    customMods: [],
  });
  assert.equal(bowProj.holisticTarget.mode, 'pdps');
  assert.equal(bowProj.holisticTarget.perfectionPct, 75); // preserves active Holistic %
  assert.equal(bowProj.selectedMods.some((m) => m.modId === 'bow::local_phys_pct'), false);
  assert.equal(bowProj.selectedMods.some((m) => m.modId === 'bow::crit_local' && m.mode === 'not'), true);

  // 5. Projection onto Ring -> non-holistic category turns Holistic off & matches Prefix Crit regardless of Suffix column
  const ringProj = projectMetaPresetToSlot({
    metaConfig,
    targetCategoryId: 'accessory.ring',
    currentCategoryId: 'weapon.bow',
    currentDefenseSubtype: 'all',
    currentBaseType: '',
    currentHolisticTarget: { ...DEFAULT_HOLISTIC_TARGET, mode: 'pdps', perfectionPct: 75 },
    rareMaxIlvl: 85,
    database: synthDb,
    customMods: [],
  });
  assert.equal(ringProj.holisticTarget.mode, 'off');
  assert.equal(ringProj.selectedMods.some((m) => m.modId === 'ring::crit_global' && m.mode === 'not'), true);
  assert.equal(ringProj.selectedMods.some((m) => m.modId === 'ring::life' && m.multiplier === 2.0), true);

  // 6. Smart Preset Name & Note Generator for Meta-Preset Mode
  const smartMeta = generateDefaultPresetMeta({
    itemMode: 'meta',
    category: synthDb.categories[0],
    defenseSubtype: 'all',
    baseType: '',
    selectedMods: [],
    countGroupMins: {},
    thresholdSettings: DEFAULT_THRESHOLD_SETTINGS,
    metaConfig,
    filters: DEFAULT_QUICK_FILTERS,
  });
  assert.ok(smartMeta.defaultName.length > 0 && smartMeta.defaultName.length <= 48);
  assert.ok(smartMeta.defaultName.includes('DEX/INT'));
  assert.ok(smartMeta.defaultName.includes('(8m)'));
  assert.ok(smartMeta.defaultNote.length > 0 && smartMeta.defaultNote.length <= MAX_PRESET_NOTE_LENGTH);
  assert.ok(smartMeta.defaultNote.includes('Scope: 3 slots'));
  assert.ok(smartMeta.defaultNote.includes('Auto-Holistic: Armour + pDPS'));
  assert.ok(smartMeta.defaultNote.includes('NOT:'));
  assert.equal(formatDefenseBasesSummary(ALL_CONCRETE_DEFENSE_BASES), 'ALL');
  assert.equal(DEFAULT_META_CORE_CATEGORIES.length, 7);

  // 7. Persistence (.json backup + merge) & #s=... Share Link round-trip for Meta-Preset
  const metaPreset: SavedPreset = {
    id: 'preset-meta-1',
    name: smartMeta.defaultName,
    note: smartMeta.defaultNote,
    folderId: null,
    order: 0,
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
    presetType: 'meta',
    itemMode: 'meta',
    metaConfig,
    categoryId: 'armour.gloves',
    defenseSubtype: 'all',
    baseType: '',
    maxIlvl: 85,
    selectedMods: [],
    threshold: { ...DEFAULT_THRESHOLD_SETTINGS },
    filters: { ...DEFAULT_QUICK_FILTERS },
    tradeUrl: '',
  };

  const backupJson = JSON.stringify(createBackupPayload([], [metaPreset], {}));
  const parsedBackup = parseBackupJson(backupJson);
  assert.equal(parsedBackup.presets.length, 1);
  assert.equal(parsedBackup.presets[0].presetType, 'meta');
  assert.equal(parsedBackup.presets[0].itemMode, 'meta');
  assert.deepEqual(parsedBackup.presets[0].metaConfig?.defenseBases, ['dex_int']);
  assert.equal(parsedBackup.presets[0].metaConfig?.autoHolisticArmour, 'on');
  assert.equal(parsedBackup.presets[0].metaConfig?.autoHolisticWeapon, 'pdps');
  assert.equal(parsedBackup.presets[0].metaConfig?.selectedMods.length, 8);

  const merged = mergeImportedBackup(
    { folders: [], presets: [], manualMappings: {}, customMods: [], vmaxOverrides: {} },
    parsedBackup
  );
  assert.equal(merged.addedPresetCount, 1);
  assert.equal(merged.presets[0].metaConfig?.selectedMods.length, 8);

  const normalizedMeta = normalizeSavedMetaConfig(metaConfig);
  assert.ok(normalizedMeta);
  assert.equal(normalizedMeta?.selectedMods.length, 8);

  // Share link (#s=...) round-trip
  const hash = encodeSharedSetupToHash({
    itemMode: 'meta',
    metaConfig,
    categoryId: 'armour.gloves',
    defenseSubtype: 'all',
    baseType: '',
    maxIlvl: 85,
    selectedMods: [],
    categoryModById: new Map(),
    manualMappings: {},
    threshold: DEFAULT_THRESHOLD_SETTINGS,
    filters: DEFAULT_QUICK_FILTERS,
  });
  assert.ok(hash.startsWith('#s='));
  const decoded = decodeSharedSetupFromHash(hash);
  assert.ok(decoded);
  assert.equal(decoded?.itemMode, 'meta');
  assert.deepEqual(decoded?.metaConfig?.defenseBases, ['dex_int']);
  assert.deepEqual(decoded?.metaConfig?.gearScopeCategories, ['armour.gloves', 'accessory.ring', 'weapon.bow']);
  assert.equal(decoded?.metaConfig?.autoHolisticArmour, 'on');
  assert.equal(decoded?.metaConfig?.autoHolisticWeapon, 'pdps');
  assert.equal(decoded?.metaConfig?.selectedMods.length, 8);
  assert.equal(
    decoded?.metaConfig?.selectedMods.find((m) => m.poolKey === critKey)?.mode,
    'not'
  );
});

test('v1.025 Native PoE 2 pseudo.* Stat Resolution: exact mapping, all-attributes guard, 1-line Weight/REQ/NOT/COUNT, user override, fallback, and Paste Item accuracy', () => {
  const starterDb = createStarterDatabase();
  const nonPseudoStarterStats = starterDb.tradeStats.filter((s) => s.type !== 'pseudo');

  // Construct a Trade stats catalog containing official PoE 2 `pseudo.*` entries,
  // deliberately placing `+# total to all Attributes` BEFORE `+# total to Attributes` to prove exact matching.
  const nativePseudoStats: TradeStatEntry[] = [
    ...nonPseudoStarterStats,
    { id: 'explicit.stat_1379411836', text: '+# to all Attributes', type: 'explicit' },
    { id: 'explicit.stat_2264523604', text: '+# to Strength and Dexterity', type: 'explicit' },
    { id: 'explicit.stat_1535626285', text: '+# to Strength and Intelligence', type: 'explicit' },
    // Deliberate traps placed BEFORE exact entries (matching live PoE 2 stats.ndjson):
    { id: 'pseudo.pseudo_total_all_attributes', text: '+# total to all Attributes', type: 'pseudo' },
    { id: 'pseudo.pseudo_count_elemental_resistances', text: '# total Elemental Resistances', type: 'pseudo' },
    { id: 'pseudo.pseudo_count_resistances', text: '# total Resistances', type: 'pseudo' },
    { id: 'pseudo.pseudo_total_attributes', text: '+# total to Attributes', type: 'pseudo' },
    { id: 'pseudo.pseudo_total_strength', text: '+# total to Strength', type: 'pseudo' },
    { id: 'pseudo.pseudo_total_dexterity', text: '+# total to Dexterity', type: 'pseudo' },
    { id: 'pseudo.pseudo_total_intelligence', text: '+# total to Intelligence', type: 'pseudo' },
    // Exact live PoE 2 Trade phrasing (without "to"):
    { id: 'pseudo.pseudo_total_life', text: '+# total maximum Life', type: 'pseudo' },
    { id: 'pseudo.pseudo_total_elemental_resistance', text: '#% total Elemental Resistance', type: 'pseudo' },
    { id: 'pseudo.pseudo_total_chaos_resistance', text: '#% total Chaos Resistance', type: 'pseudo' },
    // Intentionally omit `+# total maximum Mana` here to test automatic fallback on total_max_mana!
  ];

  const statIndex = buildStatLookupIndex(nativePseudoStats);

  // 1. Pre-indexed `pseudoByNormalizedText` resolves exact native IDs in O(1)
  assert.equal(statIndex.pseudoByNormalizedText.get('+# total to attributes'), 'pseudo.pseudo_total_attributes');
  assert.equal(statIndex.pseudoByNormalizedText.get('# total to attributes'), 'pseudo.pseudo_total_attributes');
  assert.equal(statIndex.pseudoByNormalizedText.get('+# total to all attributes'), 'pseudo.pseudo_total_all_attributes');

  // 2. Exact mapping for supported PseudoModKinds (and CRITICAL guard against `all attributes`)
  assert.equal(resolveNativePseudoStatId('total_attributes', statIndex), 'pseudo.pseudo_total_attributes');
  assert.notEqual(resolveNativePseudoStatId('total_attributes', statIndex), 'pseudo.pseudo_total_all_attributes');
  assert.equal(resolveNativePseudoStatId('total_strength', statIndex), 'pseudo.pseudo_total_strength');
  assert.equal(resolveNativePseudoStatId('total_dexterity', statIndex), 'pseudo.pseudo_total_dexterity');
  assert.equal(resolveNativePseudoStatId('total_intelligence', statIndex), 'pseudo.pseudo_total_intelligence');
  assert.equal(resolveNativePseudoStatId('total_max_life', statIndex), 'pseudo.pseudo_total_life');
  assert.equal(resolveNativePseudoStatId('total_ele_res', statIndex), 'pseudo.pseudo_total_elemental_resistance');
  assert.equal(resolveNativePseudoStatId('total_chaos_res', statIndex), 'pseudo.pseudo_total_chaos_resistance');
  assert.equal(resolveNativePseudoStatId('total_max_mana', statIndex), undefined);

  // Even when ONLY `+# total to all Attributes` exists in tradeStats, `total_attributes` MUST NOT match it
  const trapOnlyIndex = buildStatLookupIndex([
    ...nonPseudoStarterStats,
    { id: 'pseudo.pseudo_total_all_attributes', text: '+# total to all Attributes', type: 'pseudo' },
  ]);
  assert.equal(resolveNativePseudoStatId('total_attributes', trapOnlyIndex), undefined);

  // 3. Build pseudo mods on Gloves
  const glovesMods: ModDefinition[] = starterDb.modsByCategory['armour.gloves'];

  const pseudos = buildAllPseudoMods({
    categoryId: 'armour.gloves',
    categoryMods: glovesMods,
    maxIlvl: 82,
    tradeStats: nativePseudoStats,
    statIndex,
  });

  const attrMod = pseudos.find((m) => m.pseudoKind === 'total_attributes')!;
  const lifeMod = pseudos.find((m) => m.pseudoKind === 'total_max_life')!;
  const manaMod = pseudos.find((m) => m.pseudoKind === 'total_max_mana')!;
  const chaosResMod = pseudos.find((m) => m.pseudoKind === 'total_chaos_res')!;
  const eleResMod = pseudos.find((m) => m.pseudoKind === 'total_ele_res')!;

  assert.equal(attrMod.tradeStatId, 'pseudo.pseudo_total_attributes');
  assert.equal(attrMod.pseudoMeta?.nativePseudoStatId, 'pseudo.pseudo_total_attributes');
  assert.equal(lifeMod.tradeStatId, 'pseudo.pseudo_total_life');
  assert.equal(chaosResMod.tradeStatId, 'pseudo.pseudo_total_chaos_resistance');
  assert.equal(eleResMod.tradeStatId, 'pseudo.pseudo_total_elemental_resistance');
  // Mana has no native pseudo in this custom catalog -> falls back cleanly
  assert.equal(manaMod.pseudoMeta?.nativePseudoStatId, undefined);
  assert.equal(manaMod.tradeStatId, 'pseudo::total_max_mana');

  // 4. Weighted Sum emits ONE single filter line per native pseudo mod
  const attrWeighted = expandPseudoModFilters({
    mod: attrMod,
    multiplier: 1.0,
    tradeStats: nativePseudoStats,
    statIndex,
  });
  assert.deepEqual(attrWeighted, [
    { statId: 'pseudo.pseudo_total_attributes', weight: calculateFinalWeight(attrMod.pseudoMeta!.vMaxPrimary, 1.0) },
  ]);

  const lifeWeighted = expandPseudoModFilters({
    mod: lifeMod,
    multiplier: 1.5,
    tradeStats: nativePseudoStats,
    statIndex,
  });
  assert.deepEqual(lifeWeighted, [
    { statId: 'pseudo.pseudo_total_life', weight: calculateFinalWeight(lifeMod.pseudoMeta!.vMaxPrimary, 1.5) },
  ]);

  const chaosResWeighted = expandPseudoModFilters({
    mod: chaosResMod,
    multiplier: 1.0,
    tradeStats: nativePseudoStats,
    statIndex,
  });
  assert.deepEqual(chaosResWeighted, [
    { statId: 'pseudo.pseudo_total_chaos_resistance', weight: calculateFinalWeight(chaosResMod.pseudoMeta!.vMaxPrimary, 1.0) },
  ]);

  // 5. REQ emits ONE single filter directly inside `and` (NO separate raw-multiplier weight group!)
  const lifeReq = buildPseudoModRequiredConstraint({
    mod: lifeMod,
    reqMin: 140,
    tradeStats: nativePseudoStats,
    statIndex,
  });
  assert.deepEqual(lifeReq, {
    kind: 'and',
    filter: { statId: 'pseudo.pseudo_total_life', min: 140 },
  });

  const attrReqAny = buildPseudoModRequiredConstraint({
    mod: attrMod,
    tradeStats: nativePseudoStats,
    statIndex,
  });
  assert.deepEqual(attrReqAny, {
    kind: 'and',
    filter: { statId: 'pseudo.pseudo_total_attributes' },
  });

  // 6. NOT and COUNT k emit ONE single filter ID per native pseudo mod
  assert.deepEqual(
    resolvePseudoModStatIds({ mod: attrMod, tradeStats: nativePseudoStats, statIndex }),
    ['pseudo.pseudo_total_attributes']
  );
  assert.deepEqual(
    resolvePseudoModStatIds({ mod: lifeMod, tradeStats: nativePseudoStats, statIndex }),
    ['pseudo.pseudo_total_life']
  );

  // Full Trade API payload check: Weight + REQ + NOT + COUNT all stay 1-line clean
  const glovesCat = starterDb.categories.find((c) => c.id === 'armour.gloves')!;
  const payload = buildTradePayload({
    category: glovesCat,
    weightedFilters: [...attrWeighted, ...lifeWeighted],
    requiredFilters: lifeReq.kind === 'and' ? [lifeReq.filter] : [],
    notFilters: resolvePseudoModStatIds({ mod: eleResMod, tradeStats: nativePseudoStats, statIndex }).map((statId) => ({ statId })),
    countGroups: [
      {
        group: 1,
        min: 1,
        filters: resolvePseudoModStatIds({ mod: attrMod, tradeStats: nativePseudoStats, statIndex }).map((statId) => ({
          statId,
          min: 50,
        })),
      },
    ],
    minWeightSum: 150,
    filters: DEFAULT_QUICK_FILTERS,
  });

  const weightGroup = payload.query.stats.find((g) => g.type === 'weight')!;
  const andGroup = payload.query.stats.find((g) => g.type === 'and')!;
  const notGroup = payload.query.stats.find((g) => g.type === 'not')!;
  const countGroup = payload.query.stats.find((g) => g.type === 'count')!;

  assert.equal(weightGroup.filters.length, 2);
  assert.deepEqual(
    weightGroup.filters.map((f) => f.id),
    ['pseudo.pseudo_total_attributes', 'pseudo.pseudo_total_life']
  );
  assert.deepEqual(andGroup.filters, [{ id: 'pseudo.pseudo_total_life', value: { min: 140 } }]);
  assert.deepEqual(notGroup.filters, [{ id: 'pseudo.pseudo_total_elemental_resistance' }]);
  assert.deepEqual(countGroup.filters, [{ id: 'pseudo.pseudo_total_attributes', value: { min: 50 } }]);

  // 7. Fallback safety: `total_max_mana` (omitted in nativePseudoStats) falls back to explicit + implicit + desecrated expansion
  const manaExpanded = expandPseudoModFilters({
    mod: manaMod,
    multiplier: 1.0,
    tradeStats: nativePseudoStats,
    statIndex,
  });
  assert.ok(manaExpanded.length >= 3);
  assert.ok(manaExpanded.some((f) => f.statId === 'explicit.stat_1050105434'));
  const manaReq = buildPseudoModRequiredConstraint({
    mod: manaMod,
    reqMin: 80,
    tradeStats: nativePseudoStats,
    statIndex,
  });
  assert.ok(manaReq && manaReq.kind === 'group');
  assert.equal(manaReq.group.type, 'weight');
  assert.equal(manaReq.group.value?.min, 80);

  // When `+# total maximum Mana` IS present, `total_max_mana` uses the single native pseudo ID
  const withNativeMana = [
    ...nativePseudoStats,
    { id: 'pseudo.pseudo_total_mana', text: '+# total maximum Mana', type: 'pseudo' },
  ];
  const withManaIndex = buildStatLookupIndex(withNativeMana);
  assert.equal(resolveNativePseudoStatId('total_max_mana', withManaIndex), 'pseudo.pseudo_total_mana');
  assert.deepEqual(
    expandPseudoModFilters({ mod: manaMod, multiplier: 1.0, tradeStats: withNativeMana, statIndex: withManaIndex }),
    [{ statId: 'pseudo.pseudo_total_mana', weight: calculateFinalWeight(manaMod.pseudoMeta!.vMaxPrimary, 1.0) }]
  );

  // 8. User `manualMappings` override takes precedence over native `pseudo.*` across Weight/REQ/NOT/COUNT
  const customOverride = {
    [getPseudoManualMappingKey('total_attributes')]: {
      statId: 'pseudo.custom_user_attributes',
      statText: '+# custom Attributes',
    },
  };
  const resolvedAttr = matchModToTradeStat(attrMod, statIndex, customOverride);
  assert.equal(resolvedAttr.statId, 'pseudo.custom_user_attributes');
  assert.equal(resolvedAttr.isManual, true);
  assert.equal(resolvedAttr.resolutionTier, 'user_override');

  assert.deepEqual(
    expandPseudoModFilters({
      mod: attrMod,
      multiplier: 1.0,
      tradeStats: nativePseudoStats,
      statIndex,
      manualMappings: customOverride,
    }),
    [{ statId: 'pseudo.custom_user_attributes', weight: calculateFinalWeight(attrMod.pseudoMeta!.vMaxPrimary, 1.0) }]
  );
  assert.deepEqual(
    buildPseudoModRequiredConstraint({
      mod: attrMod,
      reqMin: 60,
      tradeStats: nativePseudoStats,
      statIndex,
      manualMappings: customOverride,
    }),
    { kind: 'and', filter: { statId: 'pseudo.custom_user_attributes', min: 60 } }
  );
  assert.deepEqual(
    resolvePseudoModStatIds({
      mod: attrMod,
      tradeStats: nativePseudoStats,
      statIndex,
      manualMappings: customOverride,
    }),
    ['pseudo.custom_user_attributes']
  );

  // 9. Paste Item (Ctrl+C) local evaluation remains 100% accurate with native pseudo.* mods
  const copiedGloves = `Item Class: Gloves
Rarity: Rare
Titan Grip
Expert Riveted Mitts
--------
Armour: 164
--------
Item Level: 81
--------
+90 to maximum Life
+25 to Strength
+10 to Strength and Intelligence
+5 to all Attributes`;
  const parsed = parsePoe2ItemText(copiedGloves, starterDb);
  const evalRes = evaluateItemInPreset({
    parsed,
    activeCategoryId: 'armour.gloves',
    activeCategoryLabel: 'Gloves',
    resolvedSelectedMods: [
      { mod: lifeMod, multiplier: 1.0, required: true, reqMin: '150' },
      { mod: attrMod, multiplier: 1.0, required: true, reqMin: '55' },
    ],
    maxIlvl: 82,
    vmaxOverrides: {},
    thresholdCalc: calculateWeightedSumThreshold([1.0, 1.0], {
      targetMatchedMods: 2,
      targetPerfectionPct: 85,
      manualMinOverride: '',
      isMinCleared: false,
    }),
    database: starterDb,
    manualMappings: {},
  });
  const lifeRow = evalRes.rows.find((r) => r.mod.pseudoKind === 'total_max_life')!;
  const attrRow = evalRes.rows.find((r) => r.mod.pseudoKind === 'total_attributes')!;
  assert.equal(lifeRow.rolledValue, 170); // 90 + 2 * (25 + 10 + 5)
  assert.equal(lifeRow.reqPassed, true);
  assert.equal(attrRow.rolledValue, 60); // 40 Str + 15 Int + 5 Dex
  assert.equal(attrRow.reqPassed, true);
  assert.equal(evalRes.allReqsPassed, true);
});

test('v1.026 Native PSEUDO Catalog, Modifier-Count Option A Scoring, Automatic IN PSEUDO Suppression, Attribute Mutual Exclusion, Meta-Preset & Paste Item Sync', () => {
  const starterDb = createStarterDatabase();
  const statIndex = buildStatLookupIndex(starterDb.tradeStats);

  // 1. Removed pseudos (`total_spirit`, `total_all_res`) are strictly absent across all categories & silently stripped on load
  for (const cat of starterDb.categories) {
    const pseudos = buildAllPseudoMods({
      categoryId: cat.id,
      categoryMods: starterDb.modsByCategory[cat.id] ?? [],
      categoryBaseItems: starterDb.basesByCategory?.[cat.id],
      maxIlvl: 82,
      tradeStats: starterDb.tradeStats,
      statIndex,
    });
    assert.equal(pseudos.some((m) => (m.pseudoKind as string) === 'total_spirit'), false, `${cat.id} must not emit total_spirit`);
    assert.equal(pseudos.some((m) => (m.pseudoKind as string) === 'total_all_res'), false, `${cat.id} must not emit total_all_res`);
    // Every pseudo-enabled category emits all 6 modifier-count pseudos; Flasks/Charms/Tablets/Relics emit 0 pseudos
    if (hasCategoryPseudoMods(cat)) {
      for (const countKind of MODIFIER_COUNT_PSEUDO_KINDS) {
        assert.equal(pseudos.some((m) => m.pseudoKind === countKind), true, `${cat.id} must emit ${countKind}`);
      }
    } else {
      assert.equal(pseudos.length, 0, `${cat.id} must emit 0 pseudos`);
    }
  }

  assert.equal(isRemovedPseudoModId('armour.gloves::pseudo::total_all_res'), true);
  assert.equal(isRemovedPseudoModId('armour.chest::pseudo::total_spirit'), true);
  assert.equal(isRemovedPseudoModId('armour.gloves::pseudo::total_chaos_res'), false);
  assert.equal(isRemovedMetaPseudoPoolKey('pseudo::total_all_res'), true);
  assert.equal(isRemovedMetaPseudoPoolKey('pseudo::total_spirit'), true);
  assert.equal(isRemovedMetaPseudoPoolKey('pseudo::count_empty_mods'), false);

  const cleanedSavedMods = normalizeSavedSelectedMods([
    { modId: 'armour.boots::pseudo::total_all_res', multiplier: 1, required: false, reqMin: '' },
    { modId: 'armour.boots::pseudo::total_spirit', multiplier: 1, required: false, reqMin: '' },
    { modId: 'armour.boots::pseudo::total_ele_res', multiplier: 1, required: false, reqMin: '' },
  ]);
  assert.equal(cleanedSavedMods.length, 1);
  assert.equal(cleanedSavedMods[0].modId, 'armour.boots::pseudo::total_ele_res');

  const cleanedMetaConfig = normalizeSavedMetaConfig({
    gearScopeCategories: ['armour.gloves'],
    defenseBases: ['str'],
    maxIlvl: 82,
    selectedMods: [
      { poolKey: buildMetaModPoolKey('pseudo', '+#% total All Resistances (+ Chaos)'), section: 'pseudo', text: '+#% total All Resistances (+ Chaos)', multiplier: 1, mode: 'weighted' },
      { poolKey: buildMetaModPoolKey('pseudo', '+# total Spirit'), section: 'pseudo', text: '+# total Spirit', multiplier: 1, mode: 'weighted' },
      { poolKey: buildMetaModPoolKey('pseudo', '+#% total Chaos Resistance'), section: 'pseudo', text: '+#% total Chaos Resistance', multiplier: 1.2, mode: 'weighted' },
    ],
    autoHolisticArmour: 'on',
    autoHolisticWeapon: 'off',
  });
  assert.ok(cleanedMetaConfig);
  assert.deepEqual(cleanedMetaConfig!.selectedMods.map((m) => m.poolKey), [
    buildMetaModPoolKey('pseudo', '+#% total Chaos Resistance'),
  ]);

  // Legacy share-link decode silently strips removed pseudo IDs without throwing
  const legacyPayload = {
    v: 1,
    c: 'armour.boots',
    d: 'all',
    i: 82,
    m: [
      ['armour.boots::pseudo::total_all_res', 1, 0, ''],
      ['armour.boots::pseudo::total_spirit', 1, 0, ''],
      ['armour.boots::pseudo::total_ele_res', 1, 0, ''],
    ],
    t: [4, 85, '', 0],
    f: {},
  };
  const encodedLegacy =
    SHARE_HASH_PREFIX +
    Buffer.from(JSON.stringify(legacyPayload), 'utf8')
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  const decodedLegacy = decodeSharedSetupFromHash(encodedLegacy);
  assert.ok(decodedLegacy);
  assert.deepEqual(
    decodedLegacy!.selectedMods.map((m) => m.modId),
    ['armour.boots::pseudo::total_ele_res']
  );

  // 2. Exact native PoE 2 `pseudo.*` IDs for `total_chaos_res` and all 6 modifier-count pseudos
  assert.equal(resolveNativePseudoStatId('total_chaos_res', statIndex), 'pseudo.pseudo_total_chaos_resistance');
  assert.equal(resolveNativePseudoStatId('count_implicit_mods', statIndex), 'pseudo.pseudo_number_of_implicit_mods');
  assert.equal(resolveNativePseudoStatId('count_prefix_mods', statIndex), 'pseudo.pseudo_number_of_prefix_mods');
  assert.equal(resolveNativePseudoStatId('count_suffix_mods', statIndex), 'pseudo.pseudo_number_of_suffix_mods');
  assert.equal(resolveNativePseudoStatId('count_empty_prefix_mods', statIndex), 'pseudo.pseudo_number_of_empty_prefix_mods');
  assert.equal(resolveNativePseudoStatId('count_empty_suffix_mods', statIndex), 'pseudo.pseudo_number_of_empty_suffix_mods');
  assert.equal(resolveNativePseudoStatId('count_empty_mods', statIndex), 'pseudo.pseudo_number_of_empty_affix_mods');

  // 3. Option A scoring for modifier-count pseudos: w = 100 * Mult, 1-slot max (not uncapped), excluded from tier estimation
  const glovesMods = starterDb.modsByCategory['armour.gloves'];
  const glovesPseudos = buildAllPseudoMods({
    categoryId: 'armour.gloves',
    categoryMods: glovesMods,
    maxIlvl: 82,
    tradeStats: starterDb.tradeStats,
    statIndex,
  });
  const emptyPrefixMod = glovesPseudos.find((m) => m.pseudoKind === 'count_empty_prefix_mods')!;
  assert.equal(isModifierCountPseudoKind(emptyPrefixMod.pseudoKind), true);
  assert.equal(emptyPrefixMod.pseudoMeta?.isModifierCount, true);
  assert.equal(emptyPrefixMod.pseudoMeta?.vMaxPrimary, 1);
  assert.equal(calculateFinalWeight(emptyPrefixMod.pseudoMeta!.vMaxPrimary, 1.0), 100);
  assert.equal(calculateFinalWeight(emptyPrefixMod.pseudoMeta!.vMaxPrimary, 1.5), 150);

  const expandedEmptyPrefix = expandPseudoModFilters({
    mod: emptyPrefixMod,
    multiplier: 1.5,
    tradeStats: starterDb.tradeStats,
    statIndex,
  });
  assert.deepEqual(expandedEmptyPrefix, [
    { statId: 'pseudo.pseudo_number_of_empty_prefix_mods', weight: 150 },
  ]);

  // Top-N Theoretical Max: 100 * Mult (1 slot) when excluded from pseudoResistanceMultipliers
  const countOnlyThreshold = calculateWeightedSumThreshold(
    [1.5],
    { targetMatchedMods: 4, targetPerfectionPct: 85, manualMinOverride: '', isMinCleared: false },
    { pseudoResistanceMultipliers: [] }
  );
  assert.equal(countOnlyThreshold.effectiveN, 1);
  assert.equal(countOnlyThreshold.maxScoreN, 150);
  assert.equal(countOnlyThreshold.isUncappedByPseudo, false);

  // Excluded from continuous average tier estimator
  const tierEstimateCountOnly = estimateWeightedSumTier({
    weightedEntries: [{ mod: emptyPrefixMod, multiplier: 1.0 }],
    categoryMods: glovesMods,
    maxIlvl: 82,
    topNMax: 100,
    targetScore: 80,
  });
  assert.equal(tierEstimateCountOnly, null);

  // 4. Strict All-Components `IN PSEUDO` suppression rules
  const totalLifeMod = glovesPseudos.find((m) => m.pseudoKind === 'total_max_life')!;
  const totalEleMod = glovesPseudos.find((m) => m.pseudoKind === 'total_ele_res')!;
  const totalChaosMod = glovesPseudos.find((m) => m.pseudoKind === 'total_chaos_res')!;
  const totalStrMod = glovesPseudos.find((m) => m.pseudoKind === 'total_strength')!;
  const totalDexMod =
    glovesPseudos.find((m) => m.pseudoKind === 'total_dexterity') ??
    ({ isPseudo: true, pseudoKind: 'total_dexterity' as const, text: '+# to total Dexterity' });
  const totalAttrMod = glovesPseudos.find((m) => m.pseudoKind === 'total_attributes')!;

  const lifeSubMod = glovesMods.find((m) => m.id === 'starter::armour.gloves::max_life')!;
  const fireResSubMod = glovesMods.find((m) => m.text.includes('Fire Resistance'))!;
  const chaosResSubMod = glovesMods.find((m) => m.text.includes('Chaos Resistance'))!;
  const strSubMod = glovesMods.find((m) => m.text === '+# to Strength')!;

  const hybridArmourLifeMod: ModDefinition = {
    id: 'test::hybrid_ar_life',
    group: 'HybridArLife',
    categoryId: 'armour.gloves',
    text: '#% increased Armour / +# to maximum Life',
    statTexts: ['#% increased Armour', '+# to maximum Life'],
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    tiers: [{ id: 'H1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 35, max: 42 }, { min: 30, max: 39 }] }],
  };
  const hybridStrDexMod: ModDefinition = {
    id: 'test::str_dex',
    group: 'StrDex',
    categoryId: 'armour.gloves',
    text: '+# to Strength and Dexterity',
    affixType: 'suffix',
    pool: 'desecrated',
    isRangeMod: false,
    isLocal: false,
    tiers: [{ id: 'SD1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 18, max: 22 }] }],
  };
  const hybridFireChaosMod: ModDefinition = {
    id: 'test::fire_chaos',
    group: 'FireChaos',
    categoryId: 'armour.gloves',
    text: '+#% to Fire and Chaos Resistances',
    affixType: 'suffix',
    pool: 'desecrated',
    isRangeMod: false,
    isLocal: false,
    tiers: [{ id: 'FC1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 15, max: 20 }] }],
  };
  const allEleResMod: ModDefinition = {
    id: 'test::all_ele',
    group: 'AllEle',
    categoryId: 'armour.gloves',
    text: '+#% to all Elemental Resistances',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tiers: [{ id: 'AE1', name: 'T1', tierNumber: 1, requiredLevel: 70, values: [{ min: 12, max: 16 }] }],
  };

  assert.deepEqual(getModAtomicPseudoDomains(hybridArmourLifeMod), null);
  assert.deepEqual(getModAtomicPseudoDomains(hybridStrDexMod), ['str', 'dex']);
  assert.deepEqual(getModAtomicPseudoDomains(hybridFireChaosMod), ['fire_res', 'chaos_res']);
  assert.deepEqual(getModAtomicPseudoDomains(allEleResMod), ['fire_res', 'cold_res', 'lightning_res']);

  // Active: total_max_life + total_ele_res (weighted)
  const covLifeEle = getActivePseudoCoverage([
    { mod: totalLifeMod, multiplier: 1.0, mode: 'weighted' },
    { mod: totalEleMod, multiplier: 1.0, mode: 'weighted' },
  ]);
  assert.equal(isModCoveredByPseudo(lifeSubMod, covLifeEle.coveredDomains, covLifeEle.activeWeightedPseudoKinds), true);
  assert.equal(isModCoveredByPseudo(fireResSubMod, covLifeEle.coveredDomains, covLifeEle.activeWeightedPseudoKinds), true);
  assert.equal(isModCoveredByPseudo(allEleResMod, covLifeEle.coveredDomains, covLifeEle.activeWeightedPseudoKinds), true);
  // NEVER suppress hybrids with uncovered components or Str under total_max_life alone
  assert.equal(isModCoveredByPseudo(hybridArmourLifeMod, covLifeEle.coveredDomains, covLifeEle.activeWeightedPseudoKinds), false);
  assert.equal(isModCoveredByPseudo(strSubMod, covLifeEle.coveredDomains, covLifeEle.activeWeightedPseudoKinds), false);
  assert.equal(isModCoveredByPseudo(chaosResSubMod, covLifeEle.coveredDomains, covLifeEle.activeWeightedPseudoKinds), false);
  assert.equal(isModCoveredByPseudo(hybridFireChaosMod, covLifeEle.coveredDomains, covLifeEle.activeWeightedPseudoKinds), false);

  // When BOTH total_ele_res AND total_chaos_res are active -> hybrid Fire+Chaos IS covered!
  const covEleChaos = getActivePseudoCoverage([
    { mod: totalEleMod, multiplier: 1.0, mode: 'weighted' },
    { mod: totalChaosMod, multiplier: 1.0, mode: 'weighted' },
  ]);
  assert.equal(isModCoveredByPseudo(hybridFireChaosMod, covEleChaos.coveredDomains, covEleChaos.activeWeightedPseudoKinds), true);
  assert.equal(isModCoveredByPseudo(chaosResSubMod, covEleChaos.coveredDomains, covEleChaos.activeWeightedPseudoKinds), true);

  // Strength + Dexterity hybrid: NOT covered by total_strength alone, IS covered by total_strength + total_dexterity or total_attributes
  const covStrOnly = getActivePseudoCoverage([{ mod: totalStrMod, multiplier: 1.0, mode: 'weighted' }]);
  assert.equal(isModCoveredByPseudo(strSubMod, covStrOnly.coveredDomains, covStrOnly.activeWeightedPseudoKinds), true);
  assert.equal(isModCoveredByPseudo(hybridStrDexMod, covStrOnly.coveredDomains, covStrOnly.activeWeightedPseudoKinds), false);

  const covStrDex = getActivePseudoCoverage([
    { mod: totalStrMod, multiplier: 1.0, mode: 'weighted' },
    { mod: totalDexMod, multiplier: 1.0, mode: 'weighted' },
  ]);
  assert.equal(isModCoveredByPseudo(hybridStrDexMod, covStrDex.coveredDomains, covStrDex.activeWeightedPseudoKinds), true);

  // NOT-excluded or Mult=0 pseudo does NOT create coverage
  const covInactive = getActivePseudoCoverage([
    { mod: totalLifeMod, multiplier: 0, mode: 'req' },
    { mod: totalEleMod, multiplier: 1.0, mode: 'not' },
  ]);
  assert.equal(isModCoveredByPseudo(lifeSubMod, covInactive.coveredDomains, covInactive.activeWeightedPseudoKinds), false);
  assert.equal(isModCoveredByPseudo(fireResSubMod, covInactive.coveredDomains, covInactive.activeWeightedPseudoKinds), false);

  // 5. Mutual Exclusion & Defensive Dominance between `total_attributes` and `total_strength`/`total_dexterity`/`total_intelligence`
  assert.deepEqual(
    getConflictingAttributePseudoKinds('total_attributes'),
    ['total_strength', 'total_dexterity', 'total_intelligence']
  );
  assert.deepEqual(getConflictingAttributePseudoKinds('total_strength'), ['total_attributes']);
  assert.deepEqual(getConflictingAttributePseudoKinds('total_dexterity'), ['total_attributes']);
  assert.deepEqual(getConflictingAttributePseudoKinds('total_intelligence'), ['total_attributes']);
  assert.deepEqual(getConflictingAttributePseudoKinds('total_max_life'), []);

  const covTotalAttr = getActivePseudoCoverage([
    { mod: totalAttrMod, multiplier: 1.0, mode: 'weighted' },
    { mod: totalStrMod, multiplier: 1.0, mode: 'weighted' },
  ]);
  assert.equal(covTotalAttr.activeWeightedPseudoKinds.has('total_attributes'), true);
  assert.equal(isModCoveredByPseudo(totalStrMod, covTotalAttr.coveredDomains, covTotalAttr.activeWeightedPseudoKinds), true);
  assert.equal(isModCoveredByPseudo(totalDexMod, covTotalAttr.coveredDomains, covTotalAttr.activeWeightedPseudoKinds), true);
  assert.equal(isModCoveredByPseudo(totalAttrMod, covTotalAttr.coveredDomains, covTotalAttr.activeWeightedPseudoKinds), false);
  assert.equal(isModCoveredByPseudo(hybridStrDexMod, covTotalAttr.coveredDomains, covTotalAttr.activeWeightedPseudoKinds), true);

  // 6. Meta-Preset projection skips plain-weighted `IN PSEUDO` sub-mods while preserving `NOT` exclusions
  const metaPool = aggregateMetaModPool({
    gearScopeCategories: ['armour.gloves'],
    defenseBases: ['str'],
    maxIlvl: 82,
    database: starterDb,
    customMods: [],
    essenceExclusiveOnly: true,
    statIndex,
  });
  const pseudoLifeMetaEntry = metaPool.pseudoMods.find((e) => e.pseudoKind === 'total_max_life')!;
  const pseudoEleMetaEntry = metaPool.pseudoMods.find((e) => e.pseudoKind === 'total_ele_res')!;
  const lifeMetaEntry = metaPool.basePrefixes.find((e) => e.text === '+# to maximum Life')!;
  const fireMetaEntry = metaPool.baseSuffixes.find((e) => e.text === '+#% to Fire Resistance')!;
  const projected = projectMetaPresetToSlot({
    metaConfig: {
      gearScopeCategories: ['armour.gloves'],
      defenseBases: ['str'],
      maxIlvl: 82,
      selectedMods: [
        { poolKey: pseudoLifeMetaEntry.poolKey, section: 'pseudo', text: pseudoLifeMetaEntry.text, multiplier: 1.0, mode: 'weighted' },
        { poolKey: lifeMetaEntry.poolKey, section: 'base', text: lifeMetaEntry.text, multiplier: 1.0, mode: 'weighted' }, // covered -> skipped!
        { poolKey: pseudoEleMetaEntry.poolKey, section: 'pseudo', text: pseudoEleMetaEntry.text, multiplier: 1.0, mode: 'weighted' },
        { poolKey: fireMetaEntry.poolKey, section: 'base', text: fireMetaEntry.text, multiplier: 1.0, mode: 'not' }, // NOT constraint -> preserved!
      ],
      autoHolisticArmour: 'off',
      autoHolisticWeapon: 'off',
    },
    metaPresetName: 'Test Meta',
    targetCategoryId: 'armour.gloves',
    currentCategoryId: 'armour.gloves',
    currentDefenseSubtype: 'str',
    currentBaseType: '',
    currentHolisticTarget: { ...DEFAULT_HOLISTIC_TARGET, mode: 'off' },
    rareMaxIlvl: 82,
    database: starterDb,
    customMods: [],
    statIndex,
  });
  assert.equal(projected.skippedPseudoCoveredCount, 1);
  assert.equal(projected.selectedMods.some((m) => m.modId === 'armour.gloves::pseudo::total_max_life'), true);
  assert.equal(projected.selectedMods.some((m) => m.modId === lifeSubMod.id), false);
  const keptFireNot = projected.selectedMods.find((m) => m.modId === fireResSubMod.id);
  assert.ok(keptFireNot);
  assert.equal(keptFireNot!.mode, 'not');

  // 7. Paste Item (Ctrl+C): modifier-count pseudos + `total_chaos_res` + automatic `IN PSEUDO` suppression
  const rareItemWithImplicitsAndEmptySlots = [
    'Item Class: Gloves',
    'Rarity: Rare',
    'Viper Grasp',
    'Expert Moulded Mitts',
    '--------',
    'Item Level: 82',
    '--------',
    '+20 to maximum Life (implicit)',
    '--------',
    '+100 to maximum Life',
    '+45% to Fire Resistance',
    '+27% to Chaos Resistance',
  ].join('\n');
  const parsedItem = parsePoe2ItemText(rareItemWithImplicitsAndEmptySlots, starterDb);
  assert.equal(parsedItem.pseudoTotals.implicitCount, 1);
  assert.equal(parsedItem.pseudoTotals.prefixCount, 1); // +100 Life
  assert.equal(parsedItem.pseudoTotals.suffixCount, 2); // Fire Res + Chaos Res
  assert.equal(parsedItem.pseudoTotals.emptyPrefixCount, 2); // 3 - 1
  assert.equal(parsedItem.pseudoTotals.emptySuffixCount, 1); // 3 - 2
  assert.equal(parsedItem.pseudoTotals.emptyModCount, 3); // 6 - 3

  const countEmptyMod = glovesPseudos.find((m) => m.pseudoKind === 'count_empty_mods')!;
  const evalWithSuppressed = evaluateItemInPreset({
    parsed: parsedItem,
    activeCategoryId: 'armour.gloves',
    activeCategoryLabel: 'Gloves',
    resolvedSelectedMods: [
      { mod: totalLifeMod, multiplier: 1.0, required: false, reqMin: '' },
      { mod: lifeSubMod, multiplier: 1.0, required: true, reqMin: '90' }, // IN PSEUDO + REQ -> suppressed from score, REQ still checked!
      { mod: totalChaosMod, multiplier: 1.0, required: false, reqMin: '' },
      { mod: countEmptyMod, multiplier: 1.0, required: true, reqMin: '2' }, // 3 empty mods -> 300 pts & passes REQ >= 2
    ],
    maxIlvl: 82,
    vmaxOverrides: {},
    thresholdCalc: calculateWeightedSumThreshold(
      [1.0, 1.0, 1.0],
      { targetMatchedMods: 3, targetPerfectionPct: 85, manualMinOverride: '', isMinCleared: false },
      { pseudoResistanceMultipliers: [1.0] }
    ),
    database: starterDb,
    manualMappings: {},
  });

  const suppressedLifeRow = evalWithSuppressed.rows.find((r) => r.mod.id === lifeSubMod.id)!;
  const pseudoLifeRow = evalWithSuppressed.rows.find((r) => r.mod.pseudoKind === 'total_max_life')!;
  const pseudoChaosRow = evalWithSuppressed.rows.find((r) => r.mod.pseudoKind === 'total_chaos_res')!;
  const emptyModsRow = evalWithSuppressed.rows.find((r) => r.mod.pseudoKind === 'count_empty_mods')!;

  assert.equal(suppressedLifeRow.isCoveredByPseudo, true);
  assert.equal(suppressedLifeRow.points, 0); // NO double-counting!
  assert.equal(suppressedLifeRow.reqPassed, true); // REQ min 90 still enforced!
  assert.equal(pseudoLifeRow.rolledValue, 120); // 100 explicit + 20 implicit
  assert.equal(pseudoChaosRow.rolledValue, 27);
  assert.ok(Math.abs(pseudoChaosRow.points - 100) < 0.2);
  assert.equal(emptyModsRow.rolledValue, 3);
  assert.equal(emptyModsRow.points, 300);
  assert.equal(emptyModsRow.reqPassed, true);
  assert.equal(evalWithSuppressed.allReqsPassed, true);
});

test('v1.027 Dynamic Category Discovery (Traps & Patch 1.0 Classes), Live Trade Category Slugs, Paste Fallback & Holistic Capabilities', () => {
  // 1. Non-equipment clutter classes are strictly excluded while Traps & new equippable classes pass
  assert.equal(isExcludedNonEquippableItemClass('Currency'), true);
  assert.equal(isExcludedNonEquippableItemClass('Waystone'), false);
  assert.equal(isExcludedNonEquippableItemClass('StackableCurrency'), true);
  assert.equal(isExcludedNonEquippableItemClass('SoulCore'), true);
  assert.equal(isExcludedNonEquippableItemClass('Rune'), true);
  assert.equal(isExcludedNonEquippableItemClass('QuestItem'), true);
  assert.equal(isExcludedNonEquippableItemClass('LifeFlask'), false);
  assert.equal(isExcludedNonEquippableItemClass('Charm'), false);
  assert.equal(isExcludedNonEquippableItemClass('Jewel'), false);
  assert.equal(isExcludedNonEquippableItemClass('AbyssJewel'), true);
  assert.equal(isExcludedNonEquippableItemClass('Hidden Item'), true);
  assert.equal(isExcludedNonEquippableItemClass('HiddenItem'), true);
  assert.equal(isExcludedNonEquippableItemClass('Trap'), false);
  assert.equal(isExcludedNonEquippableItemClass('Traps'), false);
  assert.equal(isExcludedNonEquippableItemClass('Trap Tool'), false);

  // 2. Discover brand-new Patch 1.0 "Trap" class dynamically from RePoE base_items + mods
  const syntheticBases: Record<string, any> = {
    'Metadata/Items/Traps/TrapIronEndgame': {
      name: 'Clockwork Detonator',
      item_class: 'Trap',
      domain: 'item',
      release_state: 'released',
      drop_level: 78,
      tags: ['trap', 'one_hand_weapon', 'weapon', 'default'],
      properties: {
        spirit: 30,
      },
      requirements: { level: 78, dex: 120, int: 120 },
    },
    'Metadata/Items/Traps/TrapUtilityEndgame': {
      name: 'Snare Mechanism',
      item_class: 'Trap',
      domain: 'item',
      release_state: 'released',
      drop_level: 65,
      tags: ['trap', 'default'],
      properties: {},
      requirements: { level: 65, dex: 95 },
    },
    'Metadata/Items/Currency/ChaosOrb': {
      name: 'Chaos Orb',
      item_class: 'StackableCurrency',
      domain: 'currency',
      release_state: 'released',
      tags: ['currency'],
    },
    'Metadata/Items/Waystones/WaystoneTier15': {
      name: 'Waystone (Tier 15)',
      item_class: 'Map',
      domain: 'area',
      release_state: 'released',
      tags: ['map', 'waystone'],
    },
  };

  const syntheticMods: Record<string, any> = {
    TrapDamageIncreased1: {
      name: 'Saboteur',
      domain: 'item',
      generation_type: 'prefix',
      groups: ['TrapDamage'],
      required_level: 72,
      spawn_weights: [
        { tag: 'trap', weight: 1000 },
        { tag: 'default', weight: 0 },
      ],
      stats: [{ id: 'trap_damage_+%', min: 35, max: 50 }],
    },
    TrapCooldownRecovery1: {
      name: 'of Readiness',
      domain: 'item',
      generation_type: 'suffix',
      groups: ['TrapCooldown'],
      required_level: 75,
      spawn_weights: [
        { tag: 'trap', weight: 1000 },
        { tag: 'default', weight: 0 },
      ],
      stats: [{ id: 'trap_cooldown_speed_+%', min: 15, max: 25 }],
    },
  };

  const discovered = discoverCategoriesFromBaseItems(syntheticBases);
  const trapCat = discovered.categories.find((c) => c.itemClass === 'Trap');
  assert.ok(trapCat, 'Expected dynamic Trap category to be discovered from base_items');
  assert.equal(trapCat!.isDynamic, true);
  assert.equal(trapCat!.hasArmourDefense, false);
  assert.equal(trapCat!.hasWeaponDamage, false); // No physical_damage_min/max on these trap bases
  assert.equal(trapCat!.hasSpirit, true); // Clockwork Detonator has properties.spirit
  assert.equal(isArmourDefenseCategory(trapCat!), false);
  assert.equal(isAttackWeaponCategory(trapCat!), false);
  assert.equal(hasEquipmentSpiritFilter(trapCat!), true);
  assert.equal(getHolisticKind(trapCat!), null);

  // Verify clutter classes were NOT dynamically discovered (built-in `map.tablet` is expected)
  assert.equal(
    discovered.categories.some(
      (c) =>
        c.isDynamic &&
        (/currency|map|waystone/i.test(c.id) || /currency|map|waystone/i.test(c.itemClass ?? ''))
    ),
    false
  );

  // 3. Full parseRepoeToDatabase ingests Trap bases + Trap mods + live Trade category filters
  const liveFiltersPayload = {
    result: [
      {
        id: 'type_filters',
        title: 'Type Filters',
        filters: [
          {
            id: 'category',
            text: 'Item Category',
            option: {
              options: [
                { id: null, text: 'Any' },
                { id: 'armour.chest', text: 'Body Armour' },
                { id: 'weapon.trap_tool', text: 'Trap' },
              ],
            },
          },
        ],
      },
    ],
  };

  const apiExtracted = extractTradeCategoryOptionsFromFiltersPayload(liveFiltersPayload);
  assert.equal(apiExtracted.length, 2);
  assert.deepEqual(apiExtracted[1], { id: 'weapon.trap_tool', text: 'Trap' });

  const clientExtracted = parseTradeCategoryFiltersPayload({
    categories: apiExtracted,
    source: 'official',
  });
  assert.equal(clientExtracted.length, 2);

  const parsedDb = parseRepoeToDatabase({
    mods: syntheticMods,
    baseItems: syntheticBases,
    statTranslations: [],
    tradeStats: [
      { id: 'explicit.stat_trap_dmg', text: '#% increased Trap Damage', type: 'explicit' },
      { id: 'explicit.stat_trap_cdr', text: '#% increased Trap Cooldown Recovery Rate', type: 'explicit' },
    ],
    tradeCategories: clientExtracted,
    manualMappings: {},
    repoeBaseUrl: 'https://repoe-fork.github.io/poe2/',
    tradeStatsSource: 'test',
  });

  const dbTrapCat = parsedDb.categories.find((c) => c.itemClass === 'Trap')!;
  assert.ok(dbTrapCat);
  assert.equal((parsedDb.basesByCategory?.[dbTrapCat.id] ?? []).length, 2);
  assert.equal((parsedDb.modsByCategory[dbTrapCat.id] ?? []).length, 2);
  assert.equal(parsedDb.repoeDiagnostics?.tradeCategoriesCount, 2);
  assert.ok(
    parsedDb.repoeDiagnostics?.discoveredCategories?.some(
      (d) => d.id === dbTrapCat.id && d.isDynamic === true && d.baseCount === 2 && d.modCount === 2
    )
  );

  // 4. O(1) live Trade category slug resolution & Trade payload emission
  const slugIndex = buildTradeCategorySlugIndex(parsedDb.tradeCategories);
  assert.equal(slugIndex.byNormalizedLabel.get('trap'), 'weapon.trap_tool');
  assert.equal(resolveTradeCategorySlug(dbTrapCat, parsedDb.tradeCategories), 'weapon.trap_tool');

  const tradePayload = buildTradePayload({
    category: dbTrapCat,
    tradeCategories: parsedDb.tradeCategories,
    baseType: 'Clockwork Detonator',
    weightedFilters: [{ statId: 'explicit.stat_trap_dmg', weight: 2.0 }],
    minWeightSum: 80,
    filters: { ...DEFAULT_QUICK_FILTERS, minSpirit: '25' },
  });
  assert.equal(tradePayload.query.filters.type_filters.filters.category?.option, 'weapon.trap_tool');
  assert.equal(tradePayload.query.type, 'Clockwork Detonator');
  assert.equal(tradePayload.query.filters.equipment_filters?.filters?.spirit?.min, 25);

  // 5. Cross-app dynamic class wiring: PoB2 Uniques fallback list, Paste Item (direct + baseType fallback), Meta-Preset normalization
  assert.equal(POB2_UNIQUES_FALLBACK_FILES.includes('trap.lua'), true);
  assert.equal(POB2_UNIQUES_FALLBACK_FILES.includes('traps.lua'), true);

  const pastedTrapDirect = [
    'Item Class: Traps',
    'Rarity: Rare',
    'Doom Trigger',
    'Clockwork Detonator',
    '--------',
    'Item Level: 80',
  ].join('\n');
  const parsedTrapDirect = parsePoe2ItemText(pastedTrapDirect, parsedDb);
  assert.equal(parsedTrapDirect.categoryId, dbTrapCat.id);
  assert.equal(parsedTrapDirect.baseType, 'Clockwork Detonator');

  // Secondary fallback via baseType when Item Class is brand-new / renamed
  const pastedTrapByBaseOnly = [
    'Item Class: Exotic Contraptions',
    'Rarity: Rare',
    'Gilded Snare',
    'Snare Mechanism',
    '--------',
    'Item Level: 76',
  ].join('\n');
  const parsedTrapFallback = parsePoe2ItemText(pastedTrapByBaseOnly, parsedDb);
  assert.equal(parsedTrapFallback.categoryId, dbTrapCat.id);
  assert.equal(parsedTrapFallback.baseType, 'Snare Mechanism');

  // Meta-Preset preserves dynamic category IDs in gearScopeCategories
  const normalizedMeta = normalizeSavedMetaConfig({
    gearScopeCategories: ['armour.chest', dbTrapCat.id],
    defenseBases: [],
    maxIlvl: 82,
    autoHolisticArmour: 'on',
    autoHolisticWeapon: 'off',
    selectedMods: [],
  });
  assert.ok(normalizedMeta);
  assert.equal(normalizedMeta!.gearScopeCategories.includes(dbTrapCat.id), true);
});

test('v1.027 Bulletproof Update Database: Partial-Failure Cache Preservation, Sanity Checks, CORS-Safe Cache Bust & League Detection', async () => {
  // 1. CORS-safe ?t= cache busting helper
  const busted = withCacheBust('https://repoe-fork.github.io/poe2/mods.min.json', 1700000000000);
  assert.equal(busted, 'https://repoe-fork.github.io/poe2/mods.min.json?t=1700000000000');
  const bustedWithQuery = withCacheBust('https://example.com/data?v=1', 1700000000000);
  assert.equal(bustedWithQuery, 'https://example.com/data?v=1&t=1700000000000');

  // 2. Build a realistic cached DB (source: 'repoe') with existing mods, bases, tradeStats, uniques
  const existingDb = createStarterDatabase();
  existingDb.source = 'repoe';
  existingDb.updatedAt = '2026-12-01T00:00:00.000Z';
  existingDb.sourceTimestamps = {
    repoe: '2026-12-01T00:00:00.000Z',
    tradeStats: '2026-12-01T00:00:00.000Z',
    pob2Uniques: '2026-12-01T00:00:00.000Z',
    leagues: '2026-12-01T00:00:00.000Z',
  };
  existingDb.uniques = [
    {
      id: 'cached unique::iron ring',
      name: 'Cached Unique',
      baseType: 'Iron Ring',
      categoryId: 'accessory.ring',
      categoryLabel: 'Ring',
      sourceFile: 'ring.lua',
      variants: [],
      defaultVariant: 1,
      lines: [],
    },
  ];

  // Construct valid RePoE payload (> 100 mods, > 50 bases) and Trade Stats payload (> 500 entries)
  const bigModsJson: Record<string, any> = {};
  for (let i = 0; i < 120; i += 1) {
    bigModsJson[`TestMod_${i}`] = {
      name: `Mod ${i}`,
      domain: 'item',
      generation_type: i % 2 === 0 ? 'prefix' : 'suffix',
      groups: [`Group_${i}`],
      required_level: 1 + (i % 80),
      spawn_weights: [
        { tag: 'gloves', weight: 1000 },
        { tag: 'default', weight: 0 },
      ],
      stats: [{ id: `test_stat_${i}`, min: 10, max: 20 }],
    };
  }
  const bigBasesJson: Record<string, any> = {};
  for (let i = 0; i < 60; i += 1) {
    bigBasesJson[`Metadata/Items/Armours/Gloves/GloveBase_${i}`] = {
      name: `Test Gloves ${i}`,
      item_class: 'Gloves',
      domain: 'item',
      release_state: 'released',
      drop_level: 10 + i,
      tags: ['gloves', 'str_armour', 'armour', 'default'],
      properties: { armour: { min: 50 + i, max: 70 + i } },
      requirements: { level: 10 + i, str: 20 + i },
    };
  }
  const bigTradeStatsEntries: Array<{ id: string; text: string; type: string }> = [];
  for (let i = 0; i < 520; i += 1) {
    bigTradeStatsEntries.push({
      id: `explicit.stat_${100000 + i}`,
      text: `+# to Test Stat ${i}`,
      type: 'explicit',
    });
  }

  // Track request headers to assert ZERO non-CORS-safelisted headers on third-party fetches
  const observedThirdPartyHeaders: Array<{ url: string; headers: HeadersInit | undefined }> = [];

  // Scenario A: RePoE + Trade Stats + Trade Filters succeed, while PoB2 Uniques returns HTTP 403 (rate-limited)
  const mockFetchPartialFailure: typeof fetch = async (input, init) => {
    const url = String(input);
    if (!url.startsWith('/api/')) {
      observedThirdPartyHeaders.push({ url, headers: init?.headers });
    }
    const jsonResp = (data: unknown, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });

    if (url.includes('mods.min.json')) return jsonResp(bigModsJson);
    if (url.includes('base_items.min.json')) return jsonResp(bigBasesJson);
    if (url.includes('stat_translations')) return jsonResp([]);
    if (url.includes('/api/trade-filters')) {
      return jsonResp({
        categories: [
          { id: 'armour.gloves', text: 'Gloves' },
          { id: 'weapon.trap', text: 'Trap' },
        ],
        source: 'official',
      });
    }
    if (url.includes('/api/stats') || url.includes('stats.ndjson') || url.includes('stats.json')) {
      return jsonResp({ result: [{ id: 'explicit', label: 'Explicit', entries: bigTradeStatsEntries }] });
    }
    if (url.includes('Uniques') || url.includes('uniques')) {
      return new Response('rate limit exceeded', { status: 403 });
    }
    if (url.includes('/api/leagues')) {
      return jsonResp({
        leagues: ['Patch 1.0 Launch', 'Hardcore Patch 1.0 Launch', 'Standard', 'Hardcore'],
      });
    }
    return new Response('not found', { status: 404 });
  };

  const partialResult = await runFullDatabaseAutoFetch({
    existingDb,
    manualMappings: {},
    forceRefresh: true,
    fetchFn: mockFetchPartialFailure,
    skipIndexedDbSave: true,
    timeoutMs: 5000,
  });

  // Verify third-party requests had NO Cache-Control / Pragma headers and data file URLs included ?t= cache bust
  assert.ok(observedThirdPartyHeaders.length > 0);
  let sawCacheBustedDataUrl = false;
  for (const req of observedThirdPartyHeaders) {
    const hdrs = new Headers(req.headers);
    assert.equal(hdrs.has('cache-control'), false, `Unexpected Cache-Control header on ${req.url}`);
    assert.equal(hdrs.has('pragma'), false, `Unexpected Pragma header on ${req.url}`);
    if (req.url.includes('repoe-fork.github.io') || req.url.includes('raw.githubusercontent.com')) {
      assert.ok(req.url.includes('t='), `Expected ?t= cache bust on ${req.url}`);
      sawCacheBustedDataUrl = true;
    }
  }
  assert.equal(sawCacheBustedDataUrl, true);

  // RePoE + Trade Stats updated; PoB2 Uniques kept from cache without wiping existing uniques!
  assert.equal(partialResult.diff.sources.repoe.status, 'updated');
  assert.equal(partialResult.diff.sources.tradeStats.status, 'updated');
  assert.equal(partialResult.diff.sources.pob2Uniques.status, 'cached');
  assert.equal(partialResult.database.uniques?.length, 1);
  assert.equal(partialResult.database.uniques?.[0].name, 'Cached Unique');
  assert.equal(partialResult.database.sourceTimestamps?.pob2Uniques, '2026-12-01T00:00:00.000Z');
  assert.notEqual(partialResult.database.sourceTimestamps?.repoe, '2026-12-01T00:00:00.000Z');

  const diffSummary = formatDatabaseUpdateDiffSummary(partialResult.diff);
  assert.equal(diffSummary.hasCachedFallbacks, true);
  assert.ok(diffSummary.cachedNotes.includes('PoB2 Uniques kept from cache'));

  // Scenario B: RePoE returns truncated/corrupt JSON (< 100 mods) -> sanity check rejects overwrite and preserves cached RePoE!
  const mockFetchCorruptRepoe: typeof fetch = async (input) => {
    const url = String(input);
    const jsonResp = (data: unknown, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    if (url.includes('mods.min.json')) return jsonResp({ OnlyOneMod: bigModsJson.TestMod_0 });
    if (url.includes('base_items.min.json')) return jsonResp({ OnlyOneBase: bigBasesJson['Metadata/Items/Armours/Gloves/GloveBase_0'] });
    if (url.includes('/api/stats') || url.includes('stats.json')) {
      return jsonResp({ result: [{ id: 'explicit', label: 'Explicit', entries: bigTradeStatsEntries }] });
    }
    if (url.includes('/api/trade-filters')) {
      return jsonResp({ categories: [{ id: 'armour.gloves', text: 'Gloves' }], source: 'official' });
    }
    return new Response('not found', { status: 404 });
  };

  const corruptResult = await runFullDatabaseAutoFetch({
    existingDb: partialResult.database,
    manualMappings: {},
    forceRefresh: true,
    fetchFn: mockFetchCorruptRepoe,
    skipIndexedDbSave: true,
    timeoutMs: 5000,
  });
  assert.equal(corruptResult.diff.sources.repoe.status, 'cached');
  assert.equal(
    (corruptResult.database.modsByCategory['armour.gloves'] ?? []).length,
    (partialResult.database.modsByCategory['armour.gloves'] ?? []).length
  );

  // 3. Automatic new challenge league detection & vanished league auto-fallback
  const leagueAlert = detectNewChallengeLeague(
    ['Fate of the Vaal', 'HC Fate of the Vaal', 'Standard', 'Hardcore'],
    ['Dawn of 1.0', 'HC Dawn of 1.0', 'Fate of the Vaal', 'Standard', 'Hardcore'],
    'Fate of the Vaal',
    []
  );
  assert.equal(leagueAlert.newTopLeague, 'Dawn of 1.0');
  assert.equal(leagueAlert.previousLeagueMissing, false);
  assert.equal(leagueAlert.autoFallbackLeague, null);

  const leagueVanished = detectNewChallengeLeague(
    ['Fate of the Vaal', 'Standard', 'Hardcore'],
    ['Dawn of 1.0', 'HC Dawn of 1.0', 'Standard', 'Hardcore'],
    'Fate of the Vaal',
    []
  );
  assert.equal(leagueVanished.previousLeagueMissing, true);
  assert.equal(leagueVanished.autoFallbackLeague, 'Dawn of 1.0');

  // Already on newest league -> no false alert
  const alreadyLatest = detectNewChallengeLeague(
    ['Dawn of 1.0', 'Standard'],
    ['Dawn of 1.0', 'Standard'],
    'Dawn of 1.0',
    []
  );
  assert.equal(alreadyLatest.newTopLeague, null);
  assert.equal(alreadyLatest.previousLeagueMissing, false);
});

test('v1.027 Post-Patch Preset Hydration & Stale manualMappings Safety', () => {
  const db = createStarterDatabase();
  const validGloveMod = db.modsByCategory['armour.gloves'][0];

  // 1. Rare preset hydration prunes removed mod IDs, resets removed baseType, and builds clean amber warning
  const hydratedRare = hydrateRarePresetAgainstDb({
    presetName: 'Legacy 0.4 Gloves',
    categoryId: 'armour.gloves',
    defenseSubtype: 'str',
    baseType: 'Removed Patch 0.4 Base',
    maxIlvl: 82,
    selectedMods: [
      { modId: validGloveMod.id, multiplier: 1.0 },
      { modId: 'removed_patch_04_mod_id', multiplier: 1.5 },
    ],
    database: {
      ...db,
      basesByCategory: {
        ...db.basesByCategory,
        'armour.gloves': [
          {
            name: 'Expert Moulded Mitts',
            dropLevel: 75,
            defenseSubtype: 'str',
            sortPower: 150,
            summary: '150 AR',
          },
        ],
      },
    },
    customMods: [],
  });

  assert.equal(hydratedRare.baseReset, true);
  assert.equal(hydratedRare.baseType, '');
  assert.equal(hydratedRare.skippedModCount, 1);
  assert.equal(hydratedRare.selectedMods.length, 1);
  assert.equal(hydratedRare.selectedMods[0].modId, validGloveMod.id);
  assert.ok(hydratedRare.warningMessage?.includes('Removed Patch 0.4 Base'));
  assert.ok(hydratedRare.warningMessage?.includes('skipped 1 legacy mod'));

  // 2. Unique preset hydration prunes removed stat lines without crashing
  const sampleUnique = {
    id: 'test unique::spiral wraps',
    name: 'Test Unique',
    baseType: 'Spiral Wraps',
    categoryId: 'armour.gloves',
    categoryLabel: 'Gloves',
    sourceFile: 'gloves.lua',
    variants: [],
    defaultVariant: 1,
    lines: [
      {
        id: 'exp::0::+# to maximum Life',
        rawText: '+(50-80) to maximum Life',
        normalizedTemplate: '+# to maximum Life',
        section: 'explicit' as const,
        isFixed: false,
        isDualRange: false,
        min: 50,
        max: 80,
        defaultDirection: 'up' as const,
      },
    ],
  };
  const dbWithUnique: ModDatabase = { ...db, uniques: [sampleUnique] };

  const hydratedUnique = hydrateUniquePresetAgainstDb({
    presetName: 'Old Unique',
    uniqueConfig: {
      uniqueId: sampleUnique.id,
      uniqueName: sampleUnique.name,
      baseType: sampleUnique.baseType,
      variant: 3, // out-of-bounds -> clamped to 1
      selectedStats: [
        { statLineId: 'exp::0::+# to maximum Life', multiplier: 1.0, direction: 'up' },
        { statLineId: 'exp::1::removed_stat_line', multiplier: 1.0, direction: 'up' },
      ],
      perfectionPct: 75,
    },
    database: dbWithUnique,
  });
  assert.equal(hydratedUnique.uniqueMissing, false);
  assert.equal(hydratedUnique.config.variant, 1);
  assert.equal(hydratedUnique.skippedStatCount, 1);
  assert.equal(hydratedUnique.config.selectedStats.length, 1);
  assert.ok(hydratedUnique.warningMessage?.includes('skipped 1 legacy roll line'));

  // 3. Meta-Preset hydration prunes removed poolKeys & unavailable categories
  const hydratedMeta = hydrateMetaPresetAgainstDb({
    presetName: 'Old Build Pool',
    metaConfig: {
      gearScopeCategories: ['armour.gloves', 'removed.slot_xyz'],
      defenseBases: [],
      maxIlvl: 82,
      autoHolisticArmour: 'on',
      autoHolisticWeapon: 'off',
      selectedMods: [
        {
          poolKey: 'base::removed legacy stat text',
          section: 'base',
          text: 'Removed Legacy Stat Text',
          multiplier: 1.0,
          mode: 'weighted',
        },
      ],
    },
    database: db,
    customMods: [],
  });
  assert.equal(hydratedMeta.skippedCategoryCount, 1);
  assert.equal(hydratedMeta.skippedModCount, 1);
  assert.deepEqual(hydratedMeta.config.gearScopeCategories, ['armour.gloves']);
  assert.equal(hydratedMeta.config.selectedMods.length, 0);
  assert.ok(hydratedMeta.warningMessage?.includes('skipped 1 unavailable slot'));

  // 4. Stale manualMappings safety: if GGG removed/renamed a manual statId in a full Trade Stats catalog (>= 500), fall back cleanly to fresh O(1) resolution
  const freshTradeStats: TradeStatEntry[] = [
    { id: 'explicit.stat_3299347043', text: '+# to maximum Life', type: 'explicit' },
  ];
  for (let i = 0; i < 510; i += 1) {
    freshTradeStats.push({
      id: `explicit.stat_filler_${i}`,
      text: `+# to Filler Stat ${i}`,
      type: 'explicit',
    });
  }
  const freshStatIndex = buildStatLookupIndex(freshTradeStats);
  const lifeMod = db.modsByCategory['armour.gloves'].find((m) =>
    (m.tradeStatText ?? '').toLowerCase().includes('maximum life')
  )!;
  const staleManualMap = {
    ...(getPrimaryRepoeStatKey(lifeMod)
      ? {
          [getRepoeManualMappingKey(getPrimaryRepoeStatKey(lifeMod)!)]: {
            statId: 'explicit.stat_9999999999_DELETED_BY_GGG',
            statText: 'Deleted Stat',
          },
        }
      : {}),
    [lifeMod.id]: {
      statId: 'explicit.stat_9999999999_DELETED_BY_GGG',
      statText: 'Deleted Stat',
    },
  };
  const resolvedRare = matchModToTradeStat(lifeMod, freshStatIndex, staleManualMap);
  assert.equal(resolvedRare.statId, 'explicit.stat_3299347043');
  assert.equal(resolvedRare.isManual, false);

  const uniqueMappingKey = getUniqueStatMappingKey(sampleUnique.categoryId, sampleUnique.lines[0]);
  const staleUniqueManualMap = {
    [uniqueMappingKey]: {
      statId: 'explicit.stat_9999999999_DELETED_BY_GGG',
      statText: 'Deleted Stat',
    },
  };
  const glovesBaseLookup = buildCategoryBaseModLookup(db.modsByCategory['armour.gloves']);
  const resolvedUniqueStat = resolveUniqueStatTradeId(
    sampleUnique.lines[0],
    sampleUnique.categoryId,
    glovesBaseLookup,
    freshStatIndex,
    staleUniqueManualMap
  );
  assert.equal(resolvedUniqueStat.statId, 'explicit.stat_3299347043');
  assert.equal(resolvedUniqueStat.isManual, false);
});

test('v1.028 Plan B Manual Trade Filters JSON, Auto-Detect (stats/filters/leagues) & Inline Category Slug Overrides', () => {
  const sampleStatsJson = JSON.stringify({
    result: [
      {
        id: 'explicit',
        label: 'Explicit',
        entries: [{ id: 'explicit.stat_3299347043', text: '+# to maximum Life', type: 'explicit' }],
      },
    ],
  });
  const sampleFiltersJson = JSON.stringify({
    result: [
      {
        id: 'type_filters',
        title: 'Type Filters',
        filters: [
          {
            id: 'category',
            option: {
              options: [
                { id: null, text: 'Any' },
                { id: 'weapon.trap', text: 'Trap Tool' },
                { id: 'armour.boots', text: 'Boots' },
              ],
            },
          },
        ],
      },
    ],
  });
  const sampleLeaguesJson = JSON.stringify({
    result: [
      { id: 'PoE2 - Patch 1.0', realm: 'poe2', text: 'Patch 1.0' },
      { id: 'Standard', realm: 'poe2', text: 'Standard' },
    ],
  });

  // 1. Auto-detect handles official stats, filters, leagues, and unknown payloads cleanly
  assert.equal(detectOfficialTradeJsonKind(sampleStatsJson).kind, 'stats');
  assert.equal(detectOfficialTradeJsonKind(sampleFiltersJson).kind, 'filters');
  assert.equal(detectOfficialTradeJsonKind(sampleLeaguesJson).kind, 'leagues');
  assert.equal(detectOfficialTradeJsonKind('not json at all').kind, 'unknown');
  assert.equal(detectOfficialTradeJsonKind('{}').kind, 'unknown');

  // 2. Manual Trade Filters JSON parser extracts official PoE 2 category slugs cleanly
  const parsedFilters = parseManualTradeFiltersJson(sampleFiltersJson);
  assert.equal(parsedFilters.length, 2);
  assert.equal(parsedFilters[0].id, 'weapon.trap');
  assert.equal(parsedFilters[0].text, 'Trap Tool');
  assert.throws(() => parseManualTradeFiltersJson('{bad json'), /Invalid JSON/);
  assert.throws(() => parseManualTradeFiltersJson('{"result": []}'), /No Trade item categories/);

  // 3. Priority 0 manual categorySlugOverrides wins over synced tradeCategories & derived slugs
  const trapCat: ItemCategoryMeta = {
    id: 'weapon.traptool',
    label: 'Trap Tool',
    group: 'weapon',
    itemClass: 'TrapTool',
    tradeCategorySlug: 'weapon.traptool',
    isWeapon: true,
    hasDefenseSubtypes: false,
    defaultTags: ['traptool'],
    isDynamic: true,
  };
  // Without override, synced Trade filters map Trap Tool -> weapon.trap
  assert.equal(resolveTradeCategorySlug(trapCat, parsedFilters), 'weapon.trap');
  // With user inline override, Priority 0 wins cleanly
  assert.equal(
    resolveTradeCategorySlug(trapCat, parsedFilters, {
      'weapon.traptool': 'weapon.custom_trap',
    }),
    'weapon.custom_trap'
  );
  // Built trade payload uses Priority 0 override immediately
  const trapPayload = buildTradePayload({
    category: trapCat,
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 1 }],
    minWeightSum: 50,
    filters: { ...DEFAULT_QUICK_FILTERS, league: 'Standard' },
    tradeCategories: parsedFilters,
    categorySlugOverrides: { 'weapon.traptool': 'weapon.custom_trap' },
  });
  assert.equal(
    (trapPayload.query.filters as Record<string, Record<string, Record<string, { option?: string }>>>)
      ?.type_filters?.filters?.category?.option,
    'weapon.custom_trap'
  );
});

test('v1.028 Locale Decimal Parsing, Socket Min/Max Conflict Handling & Deterministic sanitizeTradePayload Gate', () => {
  // 1. European comma & dot decimal support without NaN or zero-resets
  assert.equal(normalizeDecimalString('0,5'), '0.5');
  assert.equal(parseLocaleDecimal('0,5'), 0.5);
  assert.equal(parseLocaleDecimal('1,25'), 1.25);
  assert.equal(parseLocaleDecimal(' 2.75 '), 2.75);
  assert.equal(parseLocaleDecimal('-10,5'), -10.5);
  assert.equal(parseLocaleDecimal(''), null);
  assert.equal(parseLocaleDecimal('abc'), null);
  assert.equal(parseLocaleDecimal('Infinity'), null);
  assert.equal(parsePositiveLocaleDecimal('0,5'), 0.5);
  assert.equal(parsePositiveLocaleDecimal('0'), null);
  assert.equal(parsePositiveLocaleDecimal('-1,5'), null);
  assert.equal(parseNonNegativeLocaleDecimal('0'), 0);
  assert.equal(parseNonNegativeLocaleDecimal('0,0'), 0);
  assert.equal(parseBoundedInt('4', 0, 6), 4);
  assert.equal(parseBoundedInt('99', 0, 6), null);
  assert.equal(parseBoundedInt('-2', 0, 6), null);

  // 2. Socket range Min > Max conflict omits impossible max cleanly
  const conflictRange = resolveSafeSocketRange('4', '2');
  assert.equal(conflictRange.min, 4);
  assert.equal(conflictRange.max, undefined);
  assert.equal(conflictRange.hasConflict, true);

  const okRange = resolveSafeSocketRange('2', '4');
  assert.equal(okRange.min, 2);
  assert.equal(okRange.max, 4);
  assert.equal(okRange.hasConflict, false);

  // 3. Weight calculator & uniqueMath accept comma decimals cleanly
  const starter = createStarterDatabase();
  const boots = starter.categories.find((c) => c.id === 'armour.boots')!;
  const threshold = calculateWeightedSumThreshold([100, 100], {
    targetMatchedMods: 2,
    targetPerfectionPct: 80,
    manualMinOverride: '150,5',
    isMinCleared: false,
  });
  assert.equal(threshold.isManualOverride, true);
  assert.equal(threshold.effectiveMin, 150.5);

  const uniqueSampleStats: UniqueStatLine[] = [
    {
      id: 'u1',
      section: 'explicit',
      rawText: '+(50-100) to maximum Life',
      normalizedTemplate: '+# to maximum Life',
      min: 50,
      max: 100,
      isFixed: false,
      isDualRange: false,
      defaultDirection: 'up',
    },
  ];
  const selectedUniqueMap = new Map<string, SelectedUniqueStatConfig>([
    ['u1', { statLineId: 'u1', multiplier: 1.5, direction: 'up', required: true, reqValue: '75,5' }],
  ]);
  const uniqueMathRes = calculateUniqueDeltaWeights({
    rollableStats: uniqueSampleStats,
    selectedStatMap: selectedUniqueMap,
    resolvedStatByLineId: new Map([
      [
        'u1',
        {
          statId: 'explicit.stat_3299347043',
          statText: '+# to maximum Life',
          isManual: false,
          source: 'trade_index',
          allSameTextCandidates: [],
        },
      ],
    ]),
    vaalMods: [],
    selectedVaalMods: [],
    vaalCountGroupMins: {},
    vaalStatIdByModId: new Map(),
    maxIlvl: 85,
    vmaxOverrides: {},
    perfectionPct: 80,
    manualMinOverride: '210,5',
    isMinCleared: false,
  });
  assert.equal(uniqueMathRes.isManualOverride, true);
  assert.equal(uniqueMathRes.tradeMin, 210.5);
  assert.equal(uniqueMathRes.requiredFilters[0]?.min, 75.5);

  // 4. Trade payload accepts comma decimals for maxPrice/equipment & handles socket conflict
  const builtPayload = buildTradePayload({
    category: boots,
    weightedFilters: [
      { statId: 'explicit.stat_3299347043', weight: 1.25 },
      { statId: 'explicit.stat_3299347043', weight: 1.25 }, // duplicate should be deduped!
      { statId: 'explicit.stat_bad_nan', weight: Number.NaN },
      { statId: 'explicit.stat_zero', weight: 0 },
    ],
    minWeightSum: 120,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      league: 'Standard',
      maxPrice: '1,5',
      currency: 'divine',
      minArmour: '250,5',
      minSockets: '4',
      maxSockets: '2',
    },
    validRuneStatIds: new Set(['rune.stat_valid_only']),
  });
  const weightGroup = builtPayload.query.stats.find((g) => g.type === 'weight')!;
  assert.equal(weightGroup.filters.length, 1);
  assert.equal(weightGroup.filters[0].id, 'explicit.stat_3299347043');
  const filtersRec = builtPayload.query.filters as Record<string, { filters?: Record<string, unknown> }>;
  assert.equal((filtersRec.trade_filters?.filters?.price as { max?: number })?.max, 1.5);
  assert.equal((filtersRec.equipment_filters?.filters?.ar as { min?: number })?.min, 250.5);
  assert.deepEqual(filtersRec.equipment_filters?.filters?.rune_sockets, { min: 4 });

  // 5. Direct sanitizeTradePayload gate strips corrupted Unique query.type, NaN/Infinity, empty {}, and unknown rune.* IDs
  const dirtyPayload: Poe2TradePayload = {
    query: {
      status: { option: 'online' },
      name: 'Hand of Wisdom and Action',
      type: 'Variant: Pre 0.2.0',
      stats: [
        {
          type: 'weight',
          value: { min: Number.NaN },
          filters: [
            { id: 'explicit.stat_1', value: { weight: 2.3456 } },
            { id: 'explicit.stat_1', value: { weight: 9.9 } },
            { id: 'explicit.stat_inf', value: { weight: Number.POSITIVE_INFINITY } },
          ],
        },
        {
          type: 'not',
          filters: [
            { id: 'rune.stat_unknown_removed' },
            { id: 'rune.stat_valid_only' },
            { id: 'rune.stat_valid_only' },
          ],
        },
        {
          type: 'and',
          filters: [],
        },
      ],
      filters: {
        type_filters: {
          filters: {
            rarity: { option: 'unique' },
          },
        },
        equipment_filters: {
          filters: {
            ar: { min: Number.NaN },
            rune_sockets: { min: 5, max: 2 },
          },
        },
      },
    },
    sort: { 'statgroup.0': 'desc' },
  };
  const clean = sanitizeTradePayload(dirtyPayload, {
    validRuneStatIds: new Set(['rune.stat_valid_only']),
  });
  assert.equal(clean.query.type, undefined);
  assert.equal(clean.query.stats.length, 2);
  assert.equal(clean.query.stats[0].value, undefined);
  assert.equal(clean.query.stats[0].filters.length, 1);
  assert.equal(clean.query.stats[0].filters[0].value?.weight, 2.346);
  assert.equal(clean.query.stats[1].filters.length, 1);
  assert.equal(clean.query.stats[1].filters[0].id, 'rune.stat_valid_only');
  assert.deepEqual(
    (clean.query.filters as Record<string, { filters?: Record<string, unknown> }>)?.equipment_filters
      ?.filters,
    { rune_sockets: { min: 5 } }
  );
  // Valid JSON serialization without NaN/Infinity
  assert.ok(!JSON.stringify(clean).includes('NaN'));
});

test('v1.028 Storage Corruption Armor, QuotaExceededError Toast, IndexedDB Validator & Oversized Share Hash Rejection', () => {
  // 1. IndexedDB structural validator catches corrupted/truncated records
  const starter = createStarterDatabase();
  assert.equal(isValidModDatabaseShape(starter), true);
  assert.equal(isValidModDatabaseShape(null), false);
  assert.equal(isValidModDatabaseShape({}), false);
  assert.equal(isValidModDatabaseShape({ ...starter, categories: [] }), false);
  assert.equal(isValidModDatabaseShape({ ...starter, modsByCategory: null }), false);

  // 2. Oversized, malformed, or wrong-shape #s=... share hashes return null safely without throwing
  assert.equal(decodeSharedSetupFromHash(`#s=${'A'.repeat(40000)}`), null);
  assert.equal(decodeSharedSetupFromHash('#s=$$invalid_chars$$'), null);
  const badJsonB64 = Buffer.from('{"v":1,"c":12345,"m":"not-an-array"}').toString('base64url');
  assert.equal(decodeSharedSetupFromHash(`#s=${badJsonB64}`), null);
  const badModeB64 = Buffer.from(
    JSON.stringify({
      v: 1,
      im: 'hacked_mode',
      c: 'armour.boots',
      d: 'all',
      i: 82,
      m: [],
      t: [6, 80, '', 0],
      f: {},
    })
  ).toString('base64url');
  assert.equal(decodeSharedSetupFromHash(`#s=${badModeB64}`), null);

  const clampedRareB64 = Buffer.from(
    JSON.stringify({
      v: 1,
      c: 'armour.boots',
      d: 'all',
      i: 999999,
      m: [],
      t: [99, -50, '', 0],
      f: {},
    })
  ).toString('base64url');
  const sanitizedDecoded = decodeSharedSetupFromHash(`#s=${clampedRareB64}`);
  assert.ok(sanitizedDecoded);
  assert.equal(sanitizedDecoded!.itemMode, 'rare');
  assert.equal(sanitizedDecoded!.maxIlvl, 85);
  assert.equal(sanitizedDecoded!.threshold.targetMatchedMods, 6);
  assert.equal(sanitizedDecoded!.threshold.targetPerfectionPct, 80);

  // 3. Corrupt localStorage + QuotaExceededError emit warning without throwing + Emergency Backup export works
  const originalLocalStorage = (globalThis as unknown as { localStorage?: Storage }).localStorage;
  const warnings: string[] = [];
  const unsubscribe = subscribeStorageWarnings((msg) => warnings.push(msg));
  try {
    const store = new Map<string, string>();
    let throwQuota = false;
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      get length() {
        return store.size;
      },
      clear() {
        store.clear();
      },
      getItem(key: string) {
        return store.has(key) ? store.get(key)! : null;
      },
      key(i: number) {
        return Array.from(store.keys())[i] ?? null;
      },
      removeItem(key: string) {
        store.delete(key);
      },
      setItem(key: string, value: string) {
        if (throwQuota) {
          const err = new Error('QuotaExceededError');
          err.name = 'QuotaExceededError';
          throw err;
        }
        store.set(key, String(value));
      },
    };

    // Corrupt JSON in localStorage never crashes loaders
    store.set('exileweight_presets_v1', '{broken json!!!');
    store.set('exileweight_folders_v1', 'not-an-array');
    store.set('exileweight_category_slug_overrides_v1', '[]');
    assert.deepEqual(loadPresets(), []);
    assert.ok(Array.isArray(loadFolders()));
    assert.deepEqual(loadCategorySlugOverrides(), {});

    // Valid slug override save/load round-trip
    saveCategorySlugOverrides({ 'weapon.traptool': 'weapon.trap' });
    assert.deepEqual(loadCategorySlugOverrides(), { 'weapon.traptool': 'weapon.trap' });

    // Emergency backup directly from localStorage succeeds cleanly
    const emergencyJson = buildEmergencyBackupJsonFromLocalStorage();
    const parsedEmergency = parseBackupJson(emergencyJson);
    assert.deepEqual(parsedEmergency.categorySlugOverrides, { 'weapon.traptool': 'weapon.trap' });

    // QuotaExceededError emits user-friendly warning instead of throwing
    throwQuota = true;
    savePresets([]);
    assert.ok(warnings.some((w) => w.toLowerCase().includes('quota')));
  } finally {
    unsubscribe();
    if (originalLocalStorage === undefined) {
      delete (globalThis as unknown as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as unknown as { localStorage: Storage }).localStorage = originalLocalStorage;
    }
  }
});

test('v1.028 Deep Math Edge-Case Safety (tierEstimator, holisticEngine, weightCalculator NaN/0/Infinity guards)', () => {
  // tierEstimator guards against NaN, 0, Infinity, and empty tier curves
  assert.equal(evalAffixTierCurve([], 0.5), 0);
  assert.equal(evalAffixTierCurve([{ tierNumber: 1, min: 10, max: 20, mid: 15 }], Number.NaN), 20);
  const nanSolve = solveContinuousTier({
    targetValue: Number.NaN,
    maxTier: 5,
    evalAtTier: () => 50,
  });
  assert.equal(nanSolve.belowLowestTier, true);
  assert.equal(formatTierDescriptor(Number.NaN, Number.NaN), 'T1 (low, 0%)');

  // weightCalculator handles Vmax = 0, negative, NaN, Infinity cleanly
  assert.equal(calculateFinalWeight(0, 1), 0);
  assert.equal(calculateFinalWeight(-10, 1), 0);
  assert.equal(calculateFinalWeight(Number.NaN, 1), 0);
  assert.equal(calculateFinalWeight(100, Number.NaN), 0);
  assert.equal(calculateFinalWeight(100, Number.POSITIVE_INFINITY), 0);

  // holisticEngine guards NaN perfectionPct / extreme budgets without producing NaN ceilings
  const starter = createStarterDatabase();
  const chestMods = starter.modsByCategory['armour.chest'] ?? [];
  const res = calculateHolisticTarget({
    categoryId: 'armour.chest',
    defenseSubtype: 'str',
    selectedBaseType: '',
    maxIlvl: 85,
    maxReqLvl: '',
    categoryBases: starter.basesByCategory?.['armour.chest'] ?? [],
    categoryMods: chestMods,
    selectedMods: [],
    modMap: new Map(chestMods.map((m) => [m.id, m])),
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 6,
    state: {
      mode: 'ar',
      perfectionPct: Number.NaN,
      prefixOverride: 'auto',
      asOverride: 'auto',
      excludeInflatingRunes: true,
    },
    categories: starter.categories,
  });
  assert.equal(res.isActive, true);
  for (const s of res.stats) {
    assert.ok(Number.isFinite(s.maxCeiling));
    assert.ok(Number.isFinite(s.targetFloor));
  }
});

test('v1.029 RePoE Patch 1.0 mods.min.json pre-rendered text recovery & per_minute scaling when stat_translations English is empty', () => {
  assert.equal(CURRENT_REPOE_SCHEMA_VERSION, 15);

  // 1. Direct parseRepoeModText unit cases
  const fireRes = parseRepoeModText('+(6-10)% to [Resistances|Fire Resistance]', [
    { id: 'base_fire_damage_resistance_%', min: 6, max: 10 },
  ]);
  assert.ok(fireRes);
  assert.equal(fireRes.text, '+#% to Fire Resistance');
  assert.deepEqual(fireRes.values, [{ min: 6, max: 10 }]);
  assert.equal(fireRes.isHybrid, false);
  assert.equal(fireRes.isRangeMod, false);

  // Life regen already scaled in mod.text (60-120 per minute -> 1-2 per second)
  const lifeRegen = parseRepoeModText('(1-2) Life Regeneration per second', [
    { id: 'base_life_regeneration_rate_per_minute', min: 60, max: 120 },
  ]);
  assert.ok(lifeRegen);
  assert.equal(lifeRegen.text, '# Life Regeneration per second');
  assert.deepEqual(lifeRegen.values, [{ min: 1, max: 2 }]);

  // Dual-endpoint damage range with fixed min and ranged max
  const flatCold = parseRepoeModText('Adds 1 to (2-3) [Cold] damage to [Attack|Attacks]', [
    { id: 'attack_minimum_added_cold_damage', min: 1, max: 1 },
    { id: 'attack_maximum_added_cold_damage', min: 2, max: 3 },
  ]);
  assert.ok(flatCold);
  assert.equal(flatCold.text, 'Adds # to # Cold damage to Attacks');
  assert.equal(flatCold.isRangeMod, true);
  assert.equal(flatCold.isHybrid, false);
  assert.deepEqual(flatCold.values, [
    { min: 1, max: 1 },
    { min: 2, max: 3 },
  ]);

  // Fixed single roll (+1 Trap Limit) & negative reduced roll (15% reduced Attribute Requirements)
  const trapLimit = parseRepoeModText('+1 to [Trap] [Limit]', [
    { id: 'base_number_of_traps_allowed', min: 1, max: 1 },
  ]);
  assert.ok(trapLimit);
  assert.equal(trapLimit.text, '+# to Trap Limit');
  assert.deepEqual(trapLimit.values, [{ min: 1, max: 1 }]);

  const redAttr = parseRepoeModText('15% reduced [Attributes|Attribute] Requirements', [
    { id: 'local_attribute_requirements_+%', min: -15, max: -15 },
  ]);
  assert.ok(redAttr);
  assert.equal(redAttr.text, '#% reduced Attribute Requirements');
  assert.deepEqual(redAttr.values, [{ min: 15, max: 15 }]);

  // Reversed range + constant number preservation (`per 10 Dexterity`)
  const reversed = parseRepoeModText('(25-21)% reduced [Slow|Slowing] Potency of [Debuff|Debuffs] on You', [
    { id: 'base_slow_potency_+%', min: -25, max: -21 },
  ]);
  assert.ok(reversed);
  assert.equal(reversed.text, '#% reduced Slowing Potency of Debuffs on You');
  assert.deepEqual(reversed.values, [{ min: 21, max: 25 }]);

  const withConstant = parseRepoeModText('(3-5)% increased Attack Speed per 10 Dexterity', [
    { id: 'attack_speed_+%_per_10_dex', min: 3, max: 5 },
  ]);
  assert.ok(withConstant);
  assert.equal(withConstant.text, '#% increased Attack Speed per 10 Dexterity');
  assert.deepEqual(withConstant.values, [{ min: 3, max: 5 }]);

  // Multi-line hybrid mod (`\n`)
  const hybridArmourLife = parseRepoeModText(
    '(6-13)% increased [Armour|Armour]\n+(7-10) to maximum Life',
    [
      { id: 'local_physical_damage_reduction_rating_+%', min: 6, max: 13 },
      { id: 'base_maximum_life', min: 7, max: 10 },
    ]
  );
  assert.ok(hybridArmourLife);
  assert.equal(hybridArmourLife.isHybrid, true);
  assert.deepEqual(hybridArmourLife.statTexts, ['#% increased Armour', '+# to maximum Life']);
  assert.equal(hybridArmourLife.text, '#% increased Armour / +# to maximum Life');
  assert.deepEqual(hybridArmourLife.values, [
    { min: 6, max: 13 },
    { min: 7, max: 10 },
  ]);

  // Known stat ID handler fallback
  assert.deepEqual(inferKnownStatScaleHandlers('base_life_regeneration_rate_per_minute'), [
    'per_minute_to_per_second',
  ]);
  assert.deepEqual(inferKnownStatScaleHandlers('leech_permyriad'), ['divide_by_one_hundred']);

  // 2. End-to-end parseRepoeToDatabase with empty-English Patch 1.0 stat_translations recovers clean text & scaled values
  const db = parseRepoeToDatabase({
    baseItems: {
      'Metadata/Items/Armours/BodyArmours/BodyStr1': {
        name: 'Plate Vest',
        item_class: 'Body Armour',
        domain: 'item',
        release_state: 'released',
        tags: ['str_armour', 'body_armour', 'armour', 'default'],
        properties: { armour: 100 },
      },
    },
    mods: {
      LifeRegenT1: {
        domain: 'item',
        generation_type: 'suffix',
        groups: ['LifeRegeneration'],
        name: 'of the Troll',
        required_level: 78,
        spawn_weights: [
          { tag: 'body_armour', weight: 1000 },
          { tag: 'default', weight: 0 },
        ],
        stats: [{ id: 'base_life_regeneration_rate_per_minute', min: 1986, max: 2160 }],
        text: '(33.1-36) Life Regeneration per second',
      },
      FireResT1: {
        domain: 'item',
        generation_type: 'suffix',
        groups: ['FireResistance'],
        name: 'of the Furnace',
        required_level: 75,
        spawn_weights: [
          { tag: 'body_armour', weight: 1000 },
          { tag: 'default', weight: 0 },
        ],
        stats: [{ id: 'base_fire_damage_resistance_%', min: 41, max: 45 }],
        text: '+(41-45)% to [Resistances|Fire Resistance]',
      },
    },
    // Patch 1.0 broken stat_translations with empty English arrays
    statTranslations: [
      { ids: ['base_life_regeneration_rate_per_minute'], English: [] },
      { ids: ['base_fire_damage_resistance_%'], English: [] },
    ],
    tradeStats: [
      {
        id: 'explicit.stat_3325883026',
        text: '# Life Regeneration per second',
        type: 'explicit',
        repoeStatId: 'base_life_regeneration_rate_per_minute',
      },
      {
        id: 'explicit.stat_3372524247',
        text: '+#% to Fire Resistance',
        type: 'explicit',
        repoeStatId: 'base_fire_damage_resistance_%',
      },
    ],
    manualMappings: {},
    repoeBaseUrl: 'https://repoe-fork.github.io/poe2/',
    tradeStatsSource: 'Test',
  });

  const chestMods = db.modsByCategory['armour.chest'] ?? [];
  const regenMod = chestMods.find((m) => m.statIds?.[0] === 'base_life_regeneration_rate_per_minute');
  assert.ok(regenMod);
  assert.equal(regenMod.text, '# Life Regeneration per second');
  assert.equal(regenMod.isFallbackText, false);
  assert.deepEqual(regenMod.tiers[0].values[0], { min: 33.1, max: 36 });
  assert.equal(regenMod.tradeStatId, 'explicit.stat_3325883026');

  const fireMod = chestMods.find((m) => m.statIds?.[0] === 'base_fire_damage_resistance_%');
  assert.ok(fireMod);
  assert.equal(fireMod.text, '+#% to Fire Resistance');
  assert.equal(fireMod.isFallbackText, false);
  assert.equal(fireMod.tradeStatId, 'explicit.stat_3372524247');
});

test('v1.029 Exiled Exchange 2 Patch 1.0 resolve/stats NDJSON unwrapping, byRepoeId O(1) matching, verified fallback & Plan B annotation merge', () => {
  // Real Patch 1.0 EE2 NDJSON wrapper lines for Armour & Attack Speed + single-line Crit Damage Bonus
  const ee2Ndjson = [
    JSON.stringify({
      resolve: { strat: 'select', test: ['ARMOUR', null] },
      stats: [
        {
          ref: '# to Armour',
          matchers: [{ string: '# to Armour' }],
          trade: { ids: { explicit: ['explicit.stat_3484657501'], desecrated: ['desecrated.stat_3484657501'] } },
          id: 'local_base_physical_damage_reduction_rating',
        },
        {
          ref: '# to Armour',
          matchers: [{ string: '# to Armour' }],
          trade: { ids: { explicit: ['explicit.stat_809229260'] } },
          id: 'base_physical_damage_reduction_rating',
        },
      ],
    }),
    JSON.stringify({
      resolve: { strat: 'select', test: ['WEAPON', null] },
      stats: [
        {
          ref: '#% increased Attack Speed',
          matchers: [{ string: '#% increased Attack Speed' }],
          trade: { ids: { explicit: ['explicit.stat_210067635'] } },
          id: 'local_attack_speed_+%',
        },
        {
          ref: '#% increased Attack Speed',
          matchers: [{ string: '#% increased Attack Speed' }],
          trade: { ids: { explicit: ['explicit.stat_681332047'] } },
          id: 'attack_speed_+%',
        },
      ],
    }),
    JSON.stringify({
      ref: '#% increased Critical Damage Bonus',
      matchers: [{ string: '#% increased Critical Damage Bonus' }],
      trade: { ids: { explicit: ['explicit.stat_3556824919'] } },
      id: 'base_critical_strike_multiplier_+',
    }),
  ].join('\n');

  const parsedEe2 = parseTradeStatsJson(ee2Ndjson);
  const index = buildStatLookupIndex(parsedEe2.entries);

  // Wrapped entries must be unpacked with repoeStatId + `(Local)` ref annotation on ARMOUR/WEAPON children
  assert.equal(index.byId.get('explicit.stat_3484657501')?.repoeStatId, 'local_base_physical_damage_reduction_rating');
  assert.match(index.byId.get('explicit.stat_3484657501')?.ref ?? '', /\(Local\)/);
  assert.equal(index.byId.get('explicit.stat_809229260')?.repoeStatId, 'base_physical_damage_reduction_rating');
  assert.equal(index.byId.get('explicit.stat_210067635')?.repoeStatId, 'local_attack_speed_+%');
  assert.equal(index.byId.get('explicit.stat_681332047')?.repoeStatId, 'attack_speed_+%');
  assert.equal(index.byRepoeId.get('base_critical_strike_multiplier_+')?.[0]?.id, 'explicit.stat_3556824919');

  // Local Armour matches local stat_3484657501; Global Gloves Attack Speed matches stat_681332047; Weapon Attack Speed matches local stat_210067635
  const localArmourMod: ModDefinition = {
    id: 'armour.chest::FlatArmour::prefix::base',
    group: 'FlatArmour',
    categoryId: 'armour.chest',
    text: '+# to Armour',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    statIds: ['local_base_physical_damage_reduction_rating'],
    tiers: [{ id: 'T1', name: 'T1', tierNumber: 1, requiredLevel: 80, values: [{ min: 100, max: 140 }] }],
  };
  assert.equal(matchModToTradeStat(localArmourMod, index, {}).statId, 'explicit.stat_3484657501');

  const glovesAsMod: ModDefinition = {
    id: 'armour.gloves::AS::suffix::base',
    group: 'AS',
    categoryId: 'armour.gloves',
    text: '#% increased Attack Speed',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['attack_speed_+%'],
    tiers: [{ id: 'T1', name: 'T1', tierNumber: 1, requiredLevel: 80, values: [{ min: 14, max: 16 }] }],
  };
  assert.equal(matchModToTradeStat(glovesAsMod, index, {}).statId, 'explicit.stat_681332047');

  // Verified fallback synthesis: even if an upstream mirror omits `local_physical_damage_reduction_rating_+%` (stat_1062208444),
  // matchModToTradeStat still resolves `explicit.stat_1062208444` instead of unmapped `Map ID`.
  const armourPctMod: ModDefinition = {
    id: 'armour.chest::ArmourPct::prefix::base',
    group: 'ArmourPct',
    categoryId: 'armour.chest',
    text: '#% increased Armour',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    statIds: ['local_physical_damage_reduction_rating_+%'],
    tiers: [{ id: 'T1', name: 'T1', tierNumber: 1, requiredLevel: 80, values: [{ min: 101, max: 110 }] }],
  };
  assert.equal(matchModToTradeStat(armourPctMod, index, {}).statId, 'explicit.stat_1062208444');

  // Plan B official Trade stats enrichment preserves EE2 `repoeStatId` & `(Local)` annotations by exact ID
  const officialStats = parseTradeStatsJson(
    JSON.stringify({
      result: [
        {
          id: 'explicit',
          entries: [
            { id: 'explicit.stat_3484657501', text: '+# to Armour', type: 'explicit' },
            { id: 'explicit.stat_3556824919', text: '#% increased Critical Damage Bonus', type: 'explicit' },
          ],
        },
      ],
    })
  ).entries;
  const enriched = mergeTradeStatAnnotations(officialStats, parsedEe2.entries);
  assert.equal(enriched[0].repoeStatId, 'local_base_physical_damage_reduction_rating');
  assert.match(enriched[0].ref ?? '', /\(Local\)/);
  assert.equal(enriched[1].repoeStatId, 'base_critical_strike_multiplier_+');
});

test('v1.029 Patch 1.0 Trade category slug resolution (TrapTool, TowerShield, Targe, CrestShield) & isSlugInLiveTradeCategories', () => {
  const liveFiltersWithoutSubclasses = [
    { id: 'armour.shield', text: 'Shield' },
    { id: 'armour.buckler', text: 'Buckler' },
    { id: 'armour.focus', text: 'Focus' },
    { id: 'weapon.trap', text: 'Traps' },
    { id: 'weapon.onemace', text: 'One-Handed Mace' },
  ];

  // TrapTool / Trap Tool strips trailing "Tool" and matches live "Traps" -> weapon.trap
  assert.equal(resolveTradeCategorySlug('TrapTool', liveFiltersWithoutSubclasses), 'weapon.trap');
  assert.equal(resolveTradeCategorySlug('Trap Tool', liveFiltersWithoutSubclasses), 'weapon.trap');
  assert.equal(
    resolveTradeCategorySlug(
      { id: 'weapon.traptool', label: 'Trap Tool', itemClass: 'TrapTool', tradeCategorySlug: 'weapon.traptool' },
      liveFiltersWithoutSubclasses
    ),
    'weapon.trap'
  );

  // Shield subclasses without dedicated live filters fall back to live `armour.shield`
  assert.equal(resolveTradeCategorySlug('TowerShield', liveFiltersWithoutSubclasses), 'armour.shield');
  assert.equal(resolveTradeCategorySlug('Tower Shield', liveFiltersWithoutSubclasses), 'armour.shield');
  assert.equal(resolveTradeCategorySlug('Targe', liveFiltersWithoutSubclasses), 'armour.shield');
  assert.equal(resolveTradeCategorySlug('CrestShield', liveFiltersWithoutSubclasses), 'armour.shield');
  assert.equal(
    resolveTradeCategorySlug(
      { id: 'armour.towershield', label: 'Tower Shield', itemClass: 'TowerShield', tradeCategorySlug: 'armour.towershield' },
      liveFiltersWithoutSubclasses
    ),
    'armour.shield'
  );

  // Shield subclasses WITH dedicated live filters pick the exact dedicated live slug first
  const liveFiltersWithSubclasses = [
    ...liveFiltersWithoutSubclasses,
    { id: 'armour.towershield', text: 'Tower Shields' },
    { id: 'armour.targe', text: 'Targes' },
    { id: 'armour.crestshield', text: 'Crest Shields' },
  ];
  assert.equal(resolveTradeCategorySlug('TowerShield', liveFiltersWithSubclasses), 'armour.towershield');
  assert.equal(resolveTradeCategorySlug('Targe', liveFiltersWithSubclasses), 'armour.targe');
  assert.equal(resolveTradeCategorySlug('CrestShield', liveFiltersWithSubclasses), 'armour.crestshield');

  // isSlugInLiveTradeCategories cleanly distinguishes live vs derived slugs
  assert.equal(isSlugInLiveTradeCategories('armour.shield', liveFiltersWithoutSubclasses), true);
  assert.equal(isSlugInLiveTradeCategories('weapon.trap', liveFiltersWithoutSubclasses), true);
  assert.equal(isSlugInLiveTradeCategories('weapon.traptool', liveFiltersWithoutSubclasses), false);
  assert.equal(isSlugInLiveTradeCategories('armour.targe', liveFiltersWithoutSubclasses), false);
});

test('v1.030 Default Listing Status (available), Exalted Orb Equivalent price omission, opt-in Holistic runes, and verified local/global Crit Chance mapping', () => {
  const glovesCat = POE2_CATEGORIES.find((c) => c.id === 'armour.gloves')!;
  // 1. Default listingStatus is 'available' and all 5 official statuses normalize & emit cleanly
  assert.equal(DEFAULT_QUICK_FILTERS.status, 'available');
  assert.equal(normalizeQuickTradeFilters({}).status, 'available');
  for (const status of ['available', 'securable', 'onlineleague', 'online', 'any'] as const) {
    assert.equal(normalizeQuickTradeFilters({ status }).status, status);
    const payload = buildTradePayload({
      category: glovesCat,
      weightedFilters: [],
      minWeightSum: undefined,
      filters: { ...DEFAULT_QUICK_FILTERS, status },
    });
    assert.equal(payload.query.status.option, status);
  }
  // Legacy share link omitting status defaults to 'available'; explicit 'online' / 'securable' preserved
  const hashDefault = encodeSharedSetupToHash({
    categoryId: 'armour.gloves',
    defenseSubtype: 'str',
    maxIlvl: 85,
    selectedMods: [],
    categoryModById: new Map(),
    manualMappings: {},
    threshold: DEFAULT_THRESHOLD_SETTINGS,
    filters: DEFAULT_QUICK_FILTERS,
  });
  assert.equal(decodeSharedSetupFromHash(hashDefault)?.filters.status, 'available');
  const hashSecurable = encodeSharedSetupToHash({
    categoryId: 'armour.gloves',
    defenseSubtype: 'str',
    maxIlvl: 85,
    selectedMods: [],
    categoryModById: new Map(),
    manualMappings: {},
    threshold: DEFAULT_THRESHOLD_SETTINGS,
    filters: { ...DEFAULT_QUICK_FILTERS, status: 'securable' },
  });
  assert.equal(decodeSharedSetupFromHash(hashSecurable)?.filters.status, 'securable');

  // 2. Default currency is '' (Exalted Orb Equivalent) and omits `option` from trade_filters.filters.price
  assert.equal(DEFAULT_QUICK_FILTERS.currency, '');
  assert.equal(
    normalizeQuickTradeFilters({ currency: 'relative' as unknown as typeof DEFAULT_QUICK_FILTERS.currency }).currency,
    ''
  );
  assert.equal(normalizeQuickTradeFilters({ currency: 'divine' }).currency, 'divine');
  const eqPricePayload = buildTradePayload({
    category: glovesCat,
    weightedFilters: [],
    minWeightSum: undefined,
    filters: { ...DEFAULT_QUICK_FILTERS, maxPrice: '50', currency: '' },
  });
  assert.deepEqual(eqPricePayload.query.filters.trade_filters?.filters.price, { max: 50 });
  assert.equal('option' in (eqPricePayload.query.filters.trade_filters?.filters.price ?? {}), false);

  const explicitExaltedPayload = buildTradePayload({
    category: glovesCat,
    weightedFilters: [],
    minWeightSum: undefined,
    filters: { ...DEFAULT_QUICK_FILTERS, maxPrice: '50', currency: 'exalted' },
  });
  assert.deepEqual(explicitExaltedPayload.query.filters.trade_filters?.filters.price, {
    max: 50,
    option: 'exalted',
  });

  const explicitDivinePayload = buildTradePayload({
    category: glovesCat,
    weightedFilters: [],
    minWeightSum: undefined,
    filters: { ...DEFAULT_QUICK_FILTERS, maxPrice: '3.5', currency: 'divine' },
  });
  assert.deepEqual(explicitDivinePayload.query.filters.trade_filters?.filters.price, {
    max: 3.5,
    option: 'divine',
  });

  // 3. Holistic excludeInflatingRunes defaults to false across DEFAULT_HOLISTIC_TARGET, hydration, and Meta-Preset projection
  assert.equal(DEFAULT_HOLISTIC_TARGET.excludeInflatingRunes, false);
  assert.equal(
    normalizeHolisticTarget({ mode: 'ar', perfectionPct: 75, prefixOverride: 'auto', asOverride: 'auto' })
      .excludeInflatingRunes,
    false
  );
  assert.equal(
    normalizeHolisticTarget({
      mode: 'ar',
      perfectionPct: 75,
      prefixOverride: 'auto',
      asOverride: 'auto',
      excludeInflatingRunes: true,
    }).excludeInflatingRunes,
    true
  );

  const starter = createStarterDatabase();
  const projectedArmour = projectMetaPresetToSlot({
    metaConfig: {
      gearScopeCategories: ['armour.gloves', 'weapon.bow'],
      defenseBases: ['str'],
      maxIlvl: 85,
      autoHolisticArmour: 'on',
      autoHolisticWeapon: 'pdps',
      selectedMods: [],
    },
    targetCategoryId: 'armour.gloves',
    currentCategoryId: 'armour.gloves',
    currentDefenseSubtype: 'str',
    currentBaseType: '',
    currentHolisticTarget: { ...DEFAULT_HOLISTIC_TARGET },
    rareMaxIlvl: 85,
    database: starter,
    customMods: [],
  });
  assert.equal(projectedArmour.holisticTarget.mode, 'ar');
  assert.equal(projectedArmour.holisticTarget.excludeInflatingRunes, false);

  const projectedWeapon = projectMetaPresetToSlot({
    metaConfig: {
      gearScopeCategories: ['armour.gloves', 'weapon.bow'],
      defenseBases: ['str'],
      maxIlvl: 85,
      autoHolisticArmour: 'on',
      autoHolisticWeapon: 'pdps',
      selectedMods: [],
    },
    targetCategoryId: 'weapon.bow',
    currentCategoryId: 'armour.gloves',
    currentDefenseSubtype: 'all',
    currentBaseType: '',
    currentHolisticTarget: { ...DEFAULT_HOLISTIC_TARGET },
    rareMaxIlvl: 85,
    database: starter,
    customMods: [],
  });
  assert.equal(projectedWeapon.holisticTarget.mode, 'pdps');
  assert.equal(projectedWeapon.holisticTarget.excludeInflatingRunes, false);

  // 4. Verified local_critical_strike_chance_+% -> explicit.stat_2375316951 & global critical_strike_chance_+% -> explicit.stat_587431675
  assert.equal(VERIFIED_REPOE_TRADE_MAP['local_critical_strike_chance_+%'], 'stat_2375316951');
  assert.equal(VERIFIED_REPOE_TRADE_MAP['critical_strike_chance_+%'], 'stat_587431675');

  // Even when official Trade JSON has two identical texts without (Local) or repoeStatId, Tier 2 resolves deterministically with 0 ambiguity
  const rawOfficialCritStats: TradeStatEntry[] = [
    { id: 'explicit.stat_587431675', text: '#% increased Critical Hit Chance', type: 'explicit' },
    { id: 'explicit.stat_2375316951', text: '#% increased Critical Hit Chance', type: 'explicit' },
    { id: 'desecrated.stat_587431675', text: '#% increased Critical Hit Chance', type: 'desecrated' },
    { id: 'desecrated.stat_2375316951', text: '#% increased Critical Hit Chance', type: 'desecrated' },
  ];
  const critIndex = buildStatLookupIndex(rawOfficialCritStats);

  const trapLocalCrit: ModDefinition = {
    id: 'weapon.trap::LocalCriticalStrikeChance::suffix::base',
    group: 'LocalCriticalStrikeChance',
    categoryId: 'weapon.trap',
    text: '#% increased Critical Hit Chance',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    statIds: ['local_critical_strike_chance_+%'],
    tiers: [{ id: 'T1', name: 'of Incision', tierNumber: 1, requiredLevel: 78, values: [{ min: 30, max: 38 }] }],
  };
  const ringGlobalCrit: ModDefinition = {
    id: 'accessory.ring::CriticalStrikeChance::suffix::base',
    group: 'CriticalStrikeChance',
    categoryId: 'accessory.ring',
    text: '#% increased Critical Hit Chance',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['critical_strike_chance_+%'],
    tiers: [{ id: 'T1', name: 'of Precision', tierNumber: 1, requiredLevel: 72, values: [{ min: 20, max: 30 }] }],
  };

  const resolvedTrapCrit = resolveModTradeStat(trapLocalCrit, critIndex, {});
  assert.equal(resolvedTrapCrit.statId, 'explicit.stat_2375316951');
  assert.equal(resolvedTrapCrit.resolutionTier, 'verified_map');
  assert.equal(resolvedTrapCrit.isAmbiguousUnverified, false);

  const resolvedRingCrit = resolveModTradeStat(ringGlobalCrit, critIndex, {});
  assert.equal(resolvedRingCrit.statId, 'explicit.stat_587431675');
  assert.equal(resolvedRingCrit.resolutionTier, 'verified_map');
  assert.equal(resolvedRingCrit.isAmbiguousUnverified, false);

  const critAudit = buildUnverifiedAmbiguousAudit(
    { 'weapon.trap': [trapLocalCrit], 'accessory.ring': [ringGlobalCrit] },
    critIndex,
    {}
  );
  assert.equal(critAudit.length, 0);
});

test('v1.031 Meta-Preset text export (Full Pool at 0 selected, Selected Only, dot/comma decimals, AI Prompt & slug)', () => {
  const starter = createStarterDatabase();
  const pool = aggregateMetaModPool({
    gearScopeCategories: ['armour.helmet', 'armour.chest', 'armour.gloves', 'armour.boots', 'accessory.ring'],
    defenseBases: ['int', 'dex_int'],
    maxIlvl: 85,
    database: starter,
    customMods: [],
    essenceExclusiveOnly: false,
  });

  assert.ok(pool.allEntries.length > 20, 'Starter Meta-Preset pool should have > 20 entries');
  assert.ok(pool.pseudoMods.length > 0, 'Starter Meta-Preset pool should include PSEUDO entries');

  // 1. Full Pool export works cleanly even when 0 mods are selected
  const emptyExport = exportMetaPresetToTsv({
    pool,
    selectedMods: [],
    scope: 'full',
    decimalSeparator: '.',
  });
  const emptyLines = emptyExport.tsvText.split('\n');
  assert.equal(emptyLines[0], 'Section\tMod\tMult\tMode\tSlots\tRange');
  assert.equal(emptyExport.rowCount, pool.allEntries.length);
  assert.equal(emptyExport.selectedCount, 0);
  assert.equal(emptyLines.length, pool.allEntries.length + 1);
  // Every data line must have exactly 6 tab-separated columns and blank Mult/Mode when 0 selected
  for (const rowLine of emptyLines.slice(1)) {
    const cols = rowLine.split('\t');
    assert.equal(cols.length, 6, `Expected 6 TSV columns in "${rowLine}"`);
    assert.equal(cols[2], '');
    assert.equal(cols[3], '');
  }

  // 2. Selected Only with 0 selected returns header only
  const zeroSelectedExport = exportMetaPresetToTsv({
    pool,
    selectedMods: [],
    scope: 'selected',
    decimalSeparator: '.',
  });
  assert.equal(zeroSelectedExport.rowCount, 0);
  assert.equal(zeroSelectedExport.tsvText, 'Section\tMod\tMult\tMode\tSlots\tRange');

  // 3. Selected Only with weighted + NOT mods and comma vs dot decimals
  const pseudoLife = pool.pseudoMods.find((e) => e.pseudoKind === 'total_max_life');
  const firstBasePre = pool.basePrefixes[0];
  const firstBaseSuf = pool.baseSuffixes[0];
  assert.ok(pseudoLife && firstBasePre && firstBaseSuf);

  const sampleSelections: SelectedMetaModConfig[] = [
    { poolKey: pseudoLife.poolKey, section: pseudoLife.section, text: pseudoLife.text, multiplier: 1.5, mode: 'weighted' },
    { poolKey: firstBasePre.poolKey, section: firstBasePre.section, text: firstBasePre.text, multiplier: 0.75, mode: 'weighted' },
    { poolKey: firstBaseSuf.poolKey, section: firstBaseSuf.section, text: firstBaseSuf.text, multiplier: 1.0, mode: 'not' },
  ];

  const dotSelected = exportMetaPresetToTsv({
    pool,
    selectedMods: sampleSelections,
    scope: 'selected',
    decimalSeparator: '.',
  });
  assert.equal(dotSelected.rowCount, 3);
  assert.equal(dotSelected.selectedCount, 3);
  assert.ok(dotSelected.tsvText.includes(`PSEUDO\t${pseudoLife.text}\t1.5\t\t`));
  assert.ok(dotSelected.tsvText.includes(`${getMetaExportSectionCode(firstBasePre)}\t${firstBasePre.text}\t0.75\t\t`));
  assert.ok(dotSelected.tsvText.includes(`${getMetaExportSectionCode(firstBaseSuf)}\t${firstBaseSuf.text}\t\tNOT\t`));

  const commaSelected = exportMetaPresetToTsv({
    pool,
    selectedMods: sampleSelections,
    scope: 'selected',
    decimalSeparator: ',',
  });
  assert.ok(commaSelected.tsvText.includes(`PSEUDO\t${pseudoLife.text}\t1,5\t\t`));
  assert.ok(commaSelected.tsvText.includes(`${getMetaExportSectionCode(firstBasePre)}\t${firstBasePre.text}\t0,75\t\t`));
  assert.equal(formatExportMultiplier(2, ','), '2,0');
  assert.equal(formatExportMultiplier(1.25, '.'), '1.25');

  // 4. AI Prompt wrapper injects live context + holistic advice + verbatim rules + fenced TSV block
  const aiPrompt = buildMetaPresetAiPrompt(dotSelected.tsvText, {
    gearScopeLabels: ['Helmet', 'Body Armour', 'Ring'],
    defenseBasesSummary: 'ES · EV/ES',
    autoHolisticArmour: 'on',
    autoHolisticWeapon: 'pdps',
    maxIlvl: 85,
    presetName: 'Spark Archmage ES',
  });
  assert.ok(aiPrompt.includes('Gear Scope: Helmet, Body Armour, Ring'));
  assert.ok(aiPrompt.includes('Defense Base: ES · EV/ES'));
  assert.ok(aiPrompt.includes('Auto-Holistic: Armour: On · Weapon: pDPS'));
  assert.ok(aiPrompt.includes('skip local Armour, Evasion Rating, and Energy Shield mods'));
  assert.ok(aiPrompt.includes('skip local weapon damage and weapon-only Attack Speed mods'));
  assert.ok(aiPrompt.includes('NEVER translate, rephrase, or modify'));
  assert.ok(aiPrompt.includes('```tsv\nSection\tMod\tMult\tMode\tSlots\tRange'));

  // 5. TSV filename slug helper
  assert.equal(buildMetaPresetTsvFilename('Spark Archmage (ES / Crit)!'), 'spark-archmage-es-crit.tsv');
  assert.equal(buildMetaPresetTsvFilename(null), 'exileweight-meta-preset.tsv');
});

test('v1.031 Meta-Preset omnivorous import parser (TSV, PL comma decimals, Gemini Markdown + prose, CSV quotes, Replace vs Merge, mutual exclusion & warnings)', () => {
  const starter = createStarterDatabase();
  const pool = aggregateMetaModPool({
    gearScopeCategories: ['armour.helmet', 'armour.chest', 'armour.gloves', 'armour.boots', 'accessory.ring'],
    defenseBases: ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int'],
    maxIlvl: 85,
    database: starter,
    customMods: [],
    essenceExclusiveOnly: false,
  });

  const pseudoLife = pool.pseudoMods.find((e) => e.pseudoKind === 'total_max_life')!;
  const pseudoAllAttr = pool.pseudoMods.find((e) => e.pseudoKind === 'total_attributes')!;
  const pseudoStr = pool.pseudoMods.find((e) => e.pseudoKind === 'total_strength')!;
  const basePre = pool.basePrefixes[0]!;
  const baseSuf = pool.baseSuffixes[0]!;
  assert.ok(pseudoLife && pseudoAllAttr && pseudoStr && basePre && baseSuf);

  // 1. Round-trip Polish comma-decimal TSV export -> Replace import
  const exportedComma = [
    'Section\tMod\tMult\tMode\tSlots\tRange',
    `PSEUDO\t${pseudoLife.text}\t1,5\t\tAll\t1-200`,
    `${getMetaExportSectionCode(basePre)}\t${basePre.text}\t0,5\t\tHelmet\t10-50`,
    `${getMetaExportSectionCode(baseSuf)}\t${baseSuf.text}\t\tNOT\tRing\t5-20`,
  ].join('\n');

  const resTsv = parseMetaPresetTextImport(exportedComma, pool, 'replace', []);
  assert.equal(resTsv.detectedFormat, 'tsv');
  assert.equal(resTsv.hasTableData, true);
  assert.equal(resTsv.weightedCount, 2);
  assert.equal(resTsv.notCount, 1);
  assert.equal(resTsv.totalActiveCount, 3);
  assert.equal(resTsv.warnings.length, 0);
  const importedLife = resTsv.nextSelectedMods.find((m) => m.poolKey === pseudoLife.poolKey);
  const importedPre = resTsv.nextSelectedMods.find((m) => m.poolKey === basePre.poolKey);
  const importedSuf = resTsv.nextSelectedMods.find((m) => m.poolKey === baseSuf.poolKey);
  assert.equal(importedLife?.multiplier, 1.5);
  assert.equal(importedPre?.multiplier, 0.5);
  assert.equal(importedSuf?.mode, 'not');

  // 2. Gemini Markdown pipe table wrapped in conversational prose + fenced block, `1.5x`, `**NOT**`,
  //    section-family fallback (`BASE` -> `BASE_PRE`), Total Attributes + Total Strength conflict, and 2 bad rows
  const geminiResponse = [
    'Here is your weighted Meta-Preset table for a Crit Caster build:',
    '',
    '```markdown',
    '| Section | Mod | Mult | Mode |',
    '| :--- | :--- | ---: | :---: |',
    `| PSEUDO | ${pseudoAllAttr.text} | 1.5x | |`,
    `| PSEUDO | ${pseudoStr.text} | 1,2 | |`,
    `| BASE | ${basePre.text} | 2.0 | |`,
    `| BASE_SUF | ${baseSuf.text} | | **NOT** |`,
    `| BASE_PRE | +# to Fake Nonexistent Stat | 1.0 | |`,
    `| PSEUDO | ${pseudoLife.text} | -0.5 | |`,
    '```',
    '',
    'Let me know if you want to adjust resistances!',
  ].join('\n');

  const resMd = parseMetaPresetTextImport(geminiResponse, pool, 'replace', resTsv.nextSelectedMods);
  assert.equal(resMd.detectedFormat, 'markdown');
  assert.equal(resMd.hasTableData, true);
  // Active should be: pseudoAllAttr (1.5), basePre (2.0), baseSuf (NOT). pseudoStr skipped due to Total Attributes conflict!
  assert.equal(resMd.weightedCount, 2);
  assert.equal(resMd.notCount, 1);
  assert.equal(resMd.totalActiveCount, 3);
  assert.ok(resMd.nextSelectedMods.some((m) => m.poolKey === pseudoAllAttr.poolKey && m.multiplier === 1.5));
  assert.ok(!resMd.nextSelectedMods.some((m) => m.poolKey === pseudoStr.poolKey));
  assert.ok(resMd.nextSelectedMods.some((m) => m.poolKey === basePre.poolKey && m.multiplier === 2));
  assert.ok(resMd.nextSelectedMods.some((m) => m.poolKey === baseSuf.poolKey && m.mode === 'not'));
  // Warnings: Fake stat (warning), Negative mult (warning), Total Attributes conflict (info)
  assert.equal(resMd.warnings.length, 3);
  assert.ok(resMd.warnings.some((w) => w.severity === 'info' && w.reason.includes('Total Attributes')));
  assert.ok(resMd.warnings.some((w) => w.severity === 'warning' && w.reason.includes('Negative Mult')));
  assert.ok(resMd.warnings.some((w) => w.severity === 'warning' && w.reason.includes('not found')));

  // 3. Merge / Update mode preserves untouched mods, updates weights, and clears rows with 0 or blank Mult
  const mergeTsv = [
    'Section\tMod\tMult\tMode',
    `PSEUDO\t${pseudoLife.text}\t0\t`, // clears pseudoLife from resTsv
    `PSEUDO\t${pseudoAllAttr.text}\t1.25\t`, // adds new mod while preserving basePre & baseSuf
  ].join('\n');

  const resMerge = parseMetaPresetTextImport(mergeTsv, pool, 'merge', resTsv.nextSelectedMods);
  assert.equal(resMerge.clearedCount, 1);
  assert.equal(resMerge.unchangedCount, 2); // basePre & baseSuf preserved untouched
  assert.equal(resMerge.totalActiveCount, 3); // pseudoAllAttr + basePre + baseSuf
  assert.ok(!resMerge.nextSelectedMods.some((m) => m.poolKey === pseudoLife.poolKey));
  assert.ok(resMerge.nextSelectedMods.some((m) => m.poolKey === pseudoAllAttr.poolKey && m.multiplier === 1.25));
  assert.ok(resMerge.nextSelectedMods.some((m) => m.poolKey === basePre.poolKey && m.multiplier === 0.5));
  assert.ok(resMerge.nextSelectedMods.some((m) => m.poolKey === baseSuf.poolKey && m.mode === 'not'));

  // 4. Quoted CSV (handles commas inside mod names like "#% increased Armour, Evasion and Energy Shield" if present, or any quoted mod)
  const quotedMod =
    pool.allEntries.find((e) => e.text.includes(',')) ?? basePre;
  const csvText = [
    'Section,Mod,Mult,Mode',
    `${getMetaExportSectionCode(quotedMod)},"${quotedMod.text.replace(/"/g, '""')}",1.75,`,
  ].join('\n');

  const resCsv = parseMetaPresetTextImport(csvText, pool, 'replace', []);
  assert.equal(resCsv.detectedFormat, 'csv');
  assert.equal(resCsv.totalActiveCount, 1);
  assert.equal(resCsv.nextSelectedMods[0].poolKey, quotedMod.poolKey);
  assert.equal(resCsv.nextSelectedMods[0].multiplier, 1.75);
});

test('v1.032 Sorrow Gear (Voltaic Trap) exact header 20% Q / 0 Runes normalization & metric-matched raw readout', () => {
  const starter = createStarterDatabase();
  // Deliberately seed a mismatched Voltaic Trap base entry in the DB (with inflated RePoE phys)
  // to prove header de-normalization ALWAYS trusts the pasted item header, never overwriting with 540 pDPS!
  const testDb: ModDatabase = {
    ...starter,
    categories: [
      ...starter.categories,
      {
        id: 'weapon.traptool',
        label: 'Trap Tool',
        group: 'weapon',
        hasDefenseSubtypes: false,
        isWeapon: true,
        defaultTags: ['trap_tool'],
        itemClass: 'TrapTool',
        tradeCategorySlug: 'weapon.traptool',
        hasWeaponDamage: true,
        hasSockets: true,
      },
    ],
    basesByCategory: {
      ...(starter.basesByCategory ?? {}),
      'weapon.traptool': [
        {
          name: 'Voltaic Trap',
          dropLevel: 78,
          sortPower: 148,
          summary: '60-110 Phys · 1.75 APS',
          weapon: { physMin: 60, physMax: 110, attacksPerSecond: 1.75 },
        },
      ],
    },
    modsByCategory: {
      ...starter.modsByCategory,
      'weapon.traptool': starter.modsByCategory['weapon.bow'] ?? [],
    },
  };

  const sorrowGearClipboard = [
    'Item Class: Trap Tools',
    'Rarity: Rare',
    'Sorrow Gear',
    'Voltaic Trap',
    '--------',
    'Physical Damage: 125-253',
    'Lightning Damage: 8-25',
    'Critical Hit Chance: 5.00%',
    'Attacks per Second: 2.02',
    '--------',
    'Requirements:',
    'Level: 78',
    'Dex: 135',
    'Int: 70',
    '--------',
    'Item Level: 81',
    '--------',
    '81% increased Physical Damage',
    'Adds 39 to 53 Physical Damage',
    '15% increased Attack Speed',
    '15% increased Physical Damage (desecrated)',
  ].join('\n');

  const parsed = parsePoe2ItemText(sorrowGearClipboard, testDb);
  const hs = parsed.holisticStats;

  // Raw (0% Q, 0 Runes): 381.78 pDPS -> 381.8, 33.33 eDPS -> 33.3, 415.11 Total -> 415.1
  assert.equal(hs.quality, 0);
  assert.equal(hs.rawPdps, 381.8);
  assert.equal(hs.rawEdps, 33.3);
  assert.equal(hs.rawTotalDps, 415.1);

  // Normalized (20% Q, 0 Runes): Phys 150-304 (avg 227) * 2.02 = 458.54 -> 458.5 pDPS; Ele unchanged 33.3 eDPS; Total 491.9
  assert.equal(hs.normalizedPdps, 458.5);
  assert.equal(hs.normalizedEdps, 33.3);
  assert.equal(hs.normalizedTotalDps, 491.9);
  assert.equal(hs.usedBaseFormula, false);
  assert.equal(hs.simBase?.explicitIncPhys, 96); // 81% + 15% (desecrated)
  assert.equal(hs.simBase?.explicitIncAs, 15);
  assert.equal(hs.simBase?.normPhysMin, 150);
  assert.equal(hs.simBase?.normPhysMax, 304);

  // Metric-matched raw readout labels (pDPS card shows pDPS, NOT Total DPS!)
  assert.equal(formatHolisticRawDiffNote(hs, 'pdps'), 'raw: 382 pDPS @ 0% Q');
  assert.equal(formatHolisticRawDiffNote(hs, 'edps'), 'raw: 33 eDPS @ 0% Q');
  assert.equal(formatHolisticRawDiffNote(hs, 'dps'), 'raw: 415 DPS @ 0% Q');
  assert.equal(
    formatWeaponDpsBreakdown(hs.normalizedPdps, hs.normalizedEdps, hs.normalizedTotalDps),
    '458.5 pDPS · 33.3 eDPS · 491.9 Total'
  );
  assert.equal(getDefaultSimulatorSockets(parsed.sockets, parsed.categoryId), 1);

  // Simulator: 20% Q + 2x Iron Rune (+20% Phys each = +40% additive on top of 96% = 136%)
  const sim2xIron = simulateItemWithRunes(hs, 20, [{ presetId: 'iron' }, { presetId: 'iron' }]);
  assert.equal(sim2xIron.simPhysMin, 181);
  assert.equal(sim2xIron.simPhysMax, 366);
  assert.equal(sim2xIron.simPdps, 552.5);
  assert.equal(sim2xIron.simEdps, 33.3); // Elemental untouched!
  assert.equal(sim2xIron.deltaPdpsVsBase, 94);
  assert.ok(sim2xIron.deltaPdpsPctVsBase >= 20 && sim2xIron.deltaPdpsPctVsBase <= 21);

  // Simulator: 20% Q + 2x Greater Iron Rune (+25% Phys each = +50%)
  const sim2xGreaterIron = simulateItemWithRunes(hs, 20, [
    { presetId: 'greater_iron' },
    { presetId: 'greater_iron' },
  ]);
  assert.ok(sim2xGreaterIron.simPdps >= 574 && sim2xGreaterIron.simPdps <= 576);
  assert.equal(sim2xGreaterIron.simEdps, 33.3);

  // Simulator: 20% Q + 2x Attack Speed (+5% Local AS each = +10% additive on top of 15% = 25%)
  const sim2xAs = simulateItemWithRunes(hs, 20, [{ presetId: 'as_5' }, { presetId: 'as_5' }]);
  assert.ok(Math.abs(sim2xAs.simAps - (2.02 / 1.15) * 1.25) < 0.001);
  assert.ok(sim2xAs.simPdps > 498 && sim2xAs.simPdps < 499);
  assert.ok(sim2xAs.simEdps > 36 && sim2xAs.simEdps < 36.5);

  // Simulator: Corrupted 23% Quality (scales ONLY Phys, NOT Ele)
  const sim23Q = simulateItemWithRunes(hs, 23, []);
  assert.equal(sim23Q.simEdps, 33.3);
  assert.ok(sim23Q.simPdps > hs.normalizedPdps);

  // Simulator: Mix sockets (1x Iron Rune + 1x Storm Rune)
  const simMixed = simulateItemWithRunes(hs, 20, [{ presetId: 'iron' }, { presetId: 'storm' }]);
  assert.ok(simMixed.simPdps > 500 && simMixed.simPdps < 510);
  assert.equal(simMixed.simEleMin, 9); // 8 + 1
  assert.equal(simMixed.simEleMax, 45); // 25 + 20
  assert.equal(simMixed.simEdps, 54.5); // ((9+45)/2)*2.02 = 54.54 -> 54.5

  // Simulator: Custom Rune (+10% Phys, Adds 10-20 Phys, +4% AS)
  const simCustom = simulateItemWithRunes(hs, 20, [
    {
      presetId: 'custom',
      custom: { incPhys: 10, flatMin: 10, flatMax: 20, flatDamageType: 'phys', incAs: 4 },
    },
  ]);
  assert.ok(simCustom.simPdps > 530);
  assert.ok(simCustom.simAps > 2.02);
});

test('v1.032 Already-socketed (rune) weapons & armours strip existing runes cleanly without double-counting, and Unique weapons support simulator', () => {
  const starter = createStarterDatabase();

  // Weapon already has 20% Q + 2x Iron Rune (40% inc Phys rune) + Storm Rune (1-20 Lightning rune)
  // Base+flat phys = 100-200, explicit incPhys = 100%, rune incPhys = 40% -> total 240% = 2.4x, 20% Q = 1.2x
  // Raw header Phys = 100 * 2.4 * 1.2 = 288, 200 * 2.4 * 1.2 = 576; APS = 1.50
  const alreadyRunedBow = [
    'Item Class: Bows',
    'Rarity: Rare',
    'Rune Test Bow',
    'Expert Dualstring Bow',
    '--------',
    'Quality: +20% (augmented)',
    'Physical Damage: 288-576 (augmented)',
    'Lightning Damage: 11-40 (augmented)',
    'Attacks per Second: 1.50',
    '--------',
    'Sockets: S S',
    '--------',
    'Item Level: 82',
    '--------',
    '20% increased Physical Damage (rune)',
    '20% increased Physical Damage (rune)',
    'Adds 1 to 20 Lightning Damage (rune)',
    '--------',
    '100% increased Physical Damage',
    'Adds 10 to 20 Lightning Damage',
  ].join('\n');

  const parsedBow = parsePoe2ItemText(alreadyRunedBow, starter);
  assert.equal(parsedBow.holisticStats.hasRuneLocalMods, true);
  // Stripped 0-rune 20% Q baseline: 100-200 * 2.0 * 1.2 = 240-480 (avg 360) * 1.5 = 540.0 pDPS
  // Stripped Ele: 11-40 minus 1-20 = 10-20 (avg 15) * 1.5 = 22.5 eDPS
  assert.equal(parsedBow.holisticStats.normalizedPdps, 540);
  assert.equal(parsedBow.holisticStats.normalizedEdps, 22.5);
  assert.equal(getDefaultSimulatorSockets(parsedBow.sockets, parsedBow.categoryId), 2);

  // Re-applying 2x Iron Rune in simulator must recover exact 288-576 (avg 432 * 1.5 = 648.0 pDPS), NEVER double-counting!
  const simSameRunes = simulateItemWithRunes(parsedBow.holisticStats, 20, [
    { presetId: 'iron' },
    { presetId: 'iron' },
  ]);
  assert.equal(simSameRunes.simPhysMin, 288);
  assert.equal(simSameRunes.simPhysMax, 576);
  assert.equal(simSameRunes.simPdps, 648);
  assert.equal(simSameRunes.simEdps, 22.5);

  // Armour with 0% Q, (desecrated) % inc ES, and existing Iron Rune (+20% rune)
  // Unscaled ES = 200; explicit = 80% + 20% (desecrated) = 100%; rune = 20% -> total 2.2x @ 0% Q => raw ES = 440
  const armourClipboard = [
    'Item Class: Body Armours',
    'Rarity: Rare',
    'Gloom Shroud',
    'Expert Hexer Robe',
    '--------',
    'Energy Shield: 440 (augmented)',
    '--------',
    'Sockets: S S',
    '--------',
    'Item Level: 82',
    '--------',
    '20% increased Armour, Evasion, and Energy Shield (rune)',
    '--------',
    '80% increased Energy Shield',
    '20% increased Energy Shield (desecrated)',
  ].join('\n');

  const parsedArmour = parsePoe2ItemText(armourClipboard, starter);
  // 0-rune 20% Q baseline: 200 * 2.0 * 1.2 = 480 ES
  assert.equal(parsedArmour.holisticStats.normalizedEnergyShield, 480);
  // Simulator: 20% Q + 2x Greater Iron (+50% ES): 200 * 2.5 * 1.2 = 600 ES (+120 ES, +25%)
  const simArmour = simulateItemWithRunes(parsedArmour.holisticStats, 20, [
    { presetId: 'armour_greater_iron' },
    { presetId: 'armour_greater_iron' },
  ]);
  assert.equal(simArmour.simEnergyShield, 600);
  assert.equal(simArmour.deltaEnergyShieldVsBase, 120);
  assert.equal(simArmour.deltaEnergyShieldPctVsBase, 25);

  // Unique weapon clipboard also populates holisticStats + simBase for the Quality & Runes Simulator
  const uniqueWeaponClipboard = [
    'Item Class: Bows',
    'Rarity: Unique',
    'Widowhail',
    'Crude Bow',
    '--------',
    'Physical Damage: 50-100',
    'Attacks per Second: 1.50',
    '--------',
    'Item Level: 75',
    '--------',
    '100(80-120)% increased Physical Damage',
    '250(150-250)% increased bonuses gained from Equipped Quiver',
  ].join('\n');

  const parsedUnique = parsePastedUniqueItem({
    rawText: uniqueWeaponClipboard,
    uniqueNameIndex: buildUniqueNameIndex(starter.uniques ?? []),
    database: starter,
    manualMappings: {},
  });
  assert.ok(parsedUnique.holisticStats);
  assert.equal(parsedUnique.holisticStats!.rawPdps, 112.5);
  assert.equal(parsedUnique.holisticStats!.normalizedPdps, 135); // 60-120 avg 90 * 1.5 = 135
  const simUnique = simulateItemWithRunes(parsedUnique.holisticStats!, 20, [
    { presetId: 'iron' },
    { presetId: 'iron' },
  ]);
  assert.equal(simUnique.simPdps, 162); // 50-100 / 2.0 * 2.4 * 1.2 = 72-144 avg 108 * 1.5 = 162
});

test('v1.033 evaluatePinnedItemAgainstPreset on Sorrow Gear (20% Q, 0 Runes) vs Include Socketed Runes & per-element resists', () => {
  const starter = createStarterDatabase();
  const bowCat = starter.categories.find((c) => c.id === 'weapon.bow')!;
  const bowMods = starter.modsByCategory['weapon.bow'] ?? [];

  // Add a synthetic Trap Tool category reusing Bow's attack weapon mods + Voltaic Trap base
  const trapCat: ItemCategoryMeta = {
    ...bowCat,
    id: 'weapon.trap',
    label: 'Trap Tool',
    tradeCategorySlug: 'weapon.trap',
    isWeapon: true,
  };
  const dbWithTrap: ModDatabase = {
    ...starter,
    categories: [...starter.categories, trapCat],
    modsByCategory: {
      ...starter.modsByCategory,
      'weapon.trap': bowMods,
    },
    basesByCategory: {
      ...starter.basesByCategory,
      'weapon.trap': [
        {
          name: 'Voltaic Trap',
          dropLevel: 72,
          sortPower: 140,
          summary: '55-105 Phys, 1.75 APS',
          weapon: { physMin: 55, physMax: 105, attacksPerSecond: 1.75 },
        },
      ],
    },
  };

  // Pick a non-local weighted mod (e.g., Critical Strike Chance or Critical Damage Bonus) so both W.Sum and Holistic are active
  const critMod = bowMods.find((m) => /critical/i.test(m.text) && m.pool === 'base') ?? bowMods[0];
  assert.ok(critMod);

  const trapPreset: SavedPreset = {
    id: 'preset-trap-1',
    name: 'Endgame Phys Trap',
    folderId: 'folder-build-1',
    order: 0,
    createdAt: '2026-12-17T00:00:00.000Z',
    updatedAt: '2026-12-17T00:00:00.000Z',
    categoryId: 'weapon.trap',
    defenseSubtype: 'all',
    baseType: 'Voltaic Trap',
    maxIlvl: 82,
    selectedMods: [{ modId: critMod.id, multiplier: 1.0 }],
    threshold: {
      targetMatchedMods: 1,
      targetPerfectionPct: 75,
      manualMinOverride: '',
      isMinCleared: false,
    },
    filters: { ...DEFAULT_QUICK_FILTERS },
    holisticTarget: {
      mode: 'pdps',
      perfectionPct: 70,
      prefixOverride: 'auto',
      asOverride: 'auto',
      excludeInflatingRunes: false,
    },
    tradeUrl: '',
  };

  const sorrowGearText = [
    'Item Class: Trap Tool',
    'Rarity: Rare',
    'Sorrow Gear',
    'Voltaic Trap',
    '--------',
    'Physical Damage: 125-253',
    'Lightning Damage: 8-25',
    'Attacks per Second: 2.02',
    '--------',
    'Item Level: 79',
    '--------',
    '81% increased Physical Damage',
    'Adds 39 to 53 Physical Damage',
    '15% increased Attack Speed',
    '15% increased Physical Damage (desecrated)',
  ].join('\n');

  const sorrowEval = evaluatePinnedItemAgainstPreset(sorrowGearText, trapPreset, dbWithTrap, {
    includeSocketedRunes: false,
  });
  assert.equal(sorrowEval.isValid, true);
  assert.equal(sorrowEval.itemSummary.name, 'Sorrow Gear');
  assert.equal(sorrowEval.itemSummary.baseType, 'Voltaic Trap');
  assert.equal(sorrowEval.itemSummary.ilvl, 79);
  assert.equal(sorrowEval.socketedRuneCount, 0);
  assert.equal(sorrowEval.hasHolistic, true);
  assert.equal(sorrowEval.holisticLabel, 'pDPS');
  // True PoE 2 20% Q, 0 Runes normalized pDPS: round(125*1.2)=150, round(253*1.2)=304 -> avg 227 * 2.02 = 458.54 (displayed as 459)
  assert.ok(Math.abs((sorrowEval.parsedRare?.holisticStats?.normalizedPdps ?? 0) - 458.54) < 0.05);
  assert.equal(sorrowEval.holisticValue, 459);
  assert.ok(sorrowEval.holisticPerfectionPct !== null && sorrowEval.holisticPerfectionPct > 0);

  // Now test a Bow WITH 2 socketed Iron Runes (+40% inc phys) + 1 Fire Resistance rune (+12% Fire Res)
  const runeWeaponText = [
    'Item Class: Trap Tool',
    'Rarity: Rare',
    'Storm Trap',
    'Voltaic Trap',
    '--------',
    'Quality: +20% (augmented)',
    'Physical Damage: 192-384 (augmented)',
    'Attacks per Second: 2.00',
    '--------',
    'Sockets: S S',
    '--------',
    'Item Level: 81',
    '--------',
    '40% increased Physical Damage (rune)',
    '+12% to Fire Resistance (rune)',
    '--------',
    '100% increased Physical Damage',
    '+30% to Fire Resistance',
    '+20% to all Elemental Resistances',
    '+17% to Chaos Resistance',
  ].join('\n');

  const evalZeroRunes = evaluatePinnedItemAgainstPreset(runeWeaponText, trapPreset, dbWithTrap, {
    includeSocketedRunes: false,
  });
  const evalWithRunes = evaluatePinnedItemAgainstPreset(runeWeaponText, trapPreset, dbWithTrap, {
    includeSocketedRunes: true,
  });

  assert.equal(evalZeroRunes.socketedRuneCount, 2);
  assert.equal(evalWithRunes.socketedRuneCount, 2);
  // 0-Rune mode strips the +40% Iron Runes: 192 / 2.4 * 2.0 = 160, 384 / 2.4 * 2.0 = 320 -> avg 240 * 2.0 = 480 pDPS
  assert.equal(evalZeroRunes.holisticValue, 480);
  // Include-Runes mode keeps the +40% Iron Runes at 20% Q: avg 288 * 2.0 = 576 pDPS
  assert.equal(evalWithRunes.holisticValue, 576);
  assert.ok(evalWithRunes.holisticValue! > evalZeroRunes.holisticValue!);

  // Per-element resist totals (with +30% Fire, +20% All Ele, +17% Chaos; +12% Fire rune added only when includeSocketedRunes=true)
  assert.deepEqual(evalZeroRunes.itemSummary.totalResists, {
    fire: 50,
    cold: 20,
    lightning: 20,
    chaos: 17,
  });
  assert.deepEqual(evalWithRunes.itemSummary.totalResists, {
    fire: 62,
    cold: 20,
    lightning: 20,
    chaos: 17,
  });
});

test('v1.033 Candidate vs Equipped comparison computes W.Sum delta, Holistic delta, and per-mod NEW/LOST/+/- diffs', () => {
  const starter = createStarterDatabase();
  const bootsMods = starter.modsByCategory['armour.boots'] ?? [];
  const lifeMod = bootsMods.find((m) => /^\+# to maximum Life$/i.test(m.text) && m.pool === 'base')!;
  const msMod = bootsMods.find((m) => /^#% increased Movement Speed$/i.test(m.text) && m.pool === 'base')!;
  const fireResMod = bootsMods.find((m) => /^\+#% to Fire Resistance$/i.test(m.text) && m.pool === 'base')!;
  const coldResMod = bootsMods.find((m) => /^\+#% to Cold Resistance$/i.test(m.text) && m.pool === 'base')!;
  assert.ok(lifeMod && msMod && fireResMod && coldResMod);

  const bootsPreset: SavedPreset = {
    id: 'preset-boots-vs',
    name: 'Endgame ES Boots',
    folderId: null,
    order: 0,
    createdAt: '2026-12-17T00:00:00.000Z',
    updatedAt: '2026-12-17T00:00:00.000Z',
    categoryId: 'armour.boots',
    defenseSubtype: 'int',
    baseType: '',
    maxIlvl: 82,
    selectedMods: [
      { modId: msMod.id, multiplier: 2.0 },
      { modId: lifeMod.id, multiplier: 1.0 },
      { modId: fireResMod.id, multiplier: 1.0 },
      { modId: coldResMod.id, multiplier: 1.0 },
    ],
    threshold: {
      targetMatchedMods: 4,
      targetPerfectionPct: 75,
      manualMinOverride: '',
      isMinCleared: false,
    },
    filters: { ...DEFAULT_QUICK_FILTERS },
    holisticTarget: {
      mode: 'es',
      perfectionPct: 70,
      prefixOverride: 'auto',
      asOverride: 'auto',
      excludeInflatingRunes: false,
    },
    tradeUrl: '',
  };

  const equippedBoots = [
    'Item Class: Boots',
    'Rarity: Rare',
    'Old Treads',
    'Expert Silk Slippers',
    '--------',
    'Quality: +20% (augmented)',
    'Energy Shield: 120 (augmented)',
    '--------',
    'Item Level: 80',
    '--------',
    '25% increased Movement Speed',
    '+60 to maximum Life',
    '+30% to Fire Resistance',
  ].join('\n');

  const candidateBoots = [
    'Item Class: Boots',
    'Rarity: Rare',
    'Better Treads',
    'Expert Silk Slippers',
    '--------',
    'Quality: +20% (augmented)',
    'Energy Shield: 180 (augmented)',
    '--------',
    'Item Level: 82',
    '--------',
    '35% increased Movement Speed',
    '+49 to maximum Life',
    '+38% to Cold Resistance',
  ].join('\n');

  const eqEval = evaluatePinnedItemAgainstPreset(equippedBoots, bootsPreset, starter);
  const candEval = evaluatePinnedItemAgainstPreset(candidateBoots, bootsPreset, starter);
  const diff = compareCandidateAgainstEquipped(candEval, eqEval);

  assert.equal(diff.equippedName, 'Old Treads');
  assert.equal(diff.hasAnyRunes, false);
  assert.ok(diff.weightedScoreDelta !== null && diff.weightedScoreDelta > 0);
  assert.ok(diff.weightedPctDelta !== null && diff.weightedPctDelta > 0);
  assert.equal(diff.holisticLabel, 'ES');
  assert.equal(diff.holisticValueDelta, 60); // 180 - 120 ES
  assert.ok(diff.holisticPctDelta !== null && diff.holisticPctDelta > 0);

  // Per-mod diffs: MS +10%, Life -11, Fire Res LOST, Cold Res NEW
  assert.equal(diff.perModDiffByModId.get(msMod.id)?.status, 'up');
  assert.equal(diff.perModDiffByModId.get(msMod.id)?.label, '+10%');
  assert.equal(diff.perModDiffByModId.get(lifeMod.id)?.status, 'down');
  assert.equal(diff.perModDiffByModId.get(lifeMod.id)?.label, '-11');
  assert.equal(diff.perModDiffByModId.get(fireResMod.id)?.status, 'lost');
  assert.equal(diff.perModDiffByModId.get(fireResMod.id)?.label, 'LOST');
  assert.equal(diff.perModDiffByModId.get(coldResMod.id)?.status, 'new');
  assert.equal(diff.perModDiffByModId.get(coldResMod.id)?.label, 'NEW');
});

test('v1.033 buildUpgradePlus10TradeUrl computes max(presetMin, pinned * 1.10) for W.Sum & Holistic without mutating preset', () => {
  const starter = createStarterDatabase();
  const bootsMods = starter.modsByCategory['armour.boots'] ?? [];
  const msMod = bootsMods.find((m) => /^#% increased Movement Speed$/i.test(m.text) && m.pool === 'base')!;
  const lifeMod = bootsMods.find((m) => /^\+# to maximum Life$/i.test(m.text) && m.pool === 'base')!;
  assert.ok(msMod && lifeMod);

  const originalPreset: SavedPreset = {
    id: 'preset-upgrade-10',
    name: 'ES Boots Upgrade Test',
    folderId: null,
    order: 0,
    createdAt: '2026-12-17T00:00:00.000Z',
    updatedAt: '2026-12-17T00:00:00.000Z',
    categoryId: 'armour.boots',
    defenseSubtype: 'int',
    baseType: '',
    maxIlvl: 82,
    selectedMods: [
      { modId: msMod.id, multiplier: 1.0 },
      { modId: lifeMod.id, multiplier: 1.0 },
    ],
    threshold: {
      targetMatchedMods: 2,
      targetPerfectionPct: 50,
      manualMinOverride: '',
      isMinCleared: false,
    },
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      league: 'Fate of the Vaal',
      minEnergyShield: '',
    },
    holisticTarget: {
      mode: 'es',
      perfectionPct: 30,
      prefixOverride: 'auto',
      asOverride: 'auto',
      excludeInflatingRunes: false,
    },
    tradeUrl: '',
  };

  const presetSnapshotBefore = JSON.stringify(originalPreset);

  const highRollBoots = [
    'Item Class: Boots',
    'Rarity: Rare',
    'High Roll Slippers',
    'Expert Silk Slippers',
    '--------',
    'Quality: +20% (augmented)',
    'Energy Shield: 300 (augmented)',
    '--------',
    'Item Level: 82',
    '--------',
    '35% increased Movement Speed',
    '+95 to maximum Life',
  ].join('\n');

  const evalRes = evaluatePinnedItemAgainstPreset(highRollBoots, originalPreset, starter);
  const upgrade = buildUpgradePlus10TradeUrl(originalPreset, evalRes, starter, {
    league: 'Fate of the Vaal',
  });

  // Preset object must NEVER be mutated
  assert.equal(JSON.stringify(originalPreset), presetSnapshotBefore);
  assert.ok(upgrade.url.includes('Fate%20of%20the%20Vaal'));

  // Weighted Sum Min >= pinnedScore * 1.10 (and >= presetMin)
  const expectedMinWeight = Math.round(
    Math.max(evalRes.weightedMin ?? 0, evalRes.weightedScore * 1.1) * 10
  ) / 10;
  assert.equal(upgrade.upgradedWeightedMin, expectedMinWeight);
  const weightGroup = upgrade.payload.query.stats.find((s) => s.type === 'weight');
  assert.equal(weightGroup?.value?.min, expectedMinWeight);

  // Holistic ES Min = max(presetHolisticMin, round(300 * 1.10) = 330)
  const expectedMinEs = Math.max(Math.round(evalRes.holisticMin ?? 0), 330);
  assert.equal(upgrade.upgradedHolisticMins.es, expectedMinEs);
  assert.equal(upgrade.payload.query.filters.equipment_filters?.filters.es?.min, expectedMinEs);
});

test('v1.033 pinnedItem persistence: Duplicate omits pinnedItem, Export/Import & folder subtree round-trip pinnedItem, legacy JSON stays compatible', () => {
  const sampleRaw = 'Item Class: Boots\nRarity: Rare\nPinned Step\nExpert Silk Slippers\n--------\nItem Level: 80\n--------\n30% increased Movement Speed';
  const folder: PresetFolder = {
    id: 'folder-p1',
    name: 'Main Build',
    parentId: null,
    order: 0,
    isExpanded: true,
    createdAt: '2026-12-17T00:00:00.000Z',
  };

  const pinnedPreset: SavedPreset = {
    id: 'preset-pinned-1',
    name: 'Build Boots',
    folderId: folder.id,
    order: 0,
    createdAt: '2026-12-17T00:00:00.000Z',
    updatedAt: '2026-12-17T00:00:00.000Z',
    categoryId: 'armour.boots',
    defenseSubtype: 'int',
    baseType: '',
    maxIlvl: 82,
    selectedMods: [],
    threshold: { ...DEFAULT_THRESHOLD_SETTINGS },
    filters: { ...DEFAULT_QUICK_FILTERS },
    pinnedItem: { rawText: sampleRaw, pinnedAt: 1765980000000 },
    tradeUrl: '',
  };

  const metaPreset: SavedPreset = {
    ...pinnedPreset,
    id: 'preset-meta-1',
    name: 'Build Meta',
    presetType: 'meta',
    itemMode: 'meta',
    metaConfig: createDefaultMetaPresetConfig(),
    // Even if malformed input had pinnedItem on a Meta-Preset, normalization must strip it
    pinnedItem: { rawText: sampleRaw, pinnedAt: 1765980000000 },
  };
  assert.equal(isPresetPinnable(pinnedPreset), true);
  assert.equal(isPresetPinnable(metaPreset), false);

  // 1. Duplicate omits pinnedItem cleanly
  const dupRes = duplicatePresetInList([pinnedPreset], [folder], pinnedPreset.id, 'Build Boots Copy', folder.id);
  assert.ok(dupRes.duplicated);
  assert.equal(dupRes.duplicated!.pinnedItem, undefined);
  // Original still retains pinnedItem
  const originalAfterDup = dupRes.presets.find((p) => p.id === pinnedPreset.id)!;
  assert.equal(originalAfterDup.pinnedItem?.rawText, sampleRaw);

  // 2. Folder subtree export clones pinnedItem
  const subtree = extractFolderSubtreeForExport(folder.id, [folder], [pinnedPreset]);
  assert.ok(subtree);
  assert.equal(subtree!.presets[0].pinnedItem?.rawText, sampleRaw);
  assert.notEqual(subtree!.presets[0].pinnedItem, pinnedPreset.pinnedItem);

  // 3. Full JSON backup Export / Parse / Merge round-trips pinnedItem on Rare/Unique and strips it on Meta-Preset
  const backup = createBackupPayload([folder], [pinnedPreset, metaPreset], {});
  const parsed = parseBackupJson(JSON.stringify(backup));
  const roundTrippedRare = parsed.presets.find((p) => p.id === pinnedPreset.id)!;
  const roundTrippedMeta = parsed.presets.find((p) => p.id === metaPreset.id)!;
  assert.deepEqual(roundTrippedRare.pinnedItem, { rawText: sampleRaw, pinnedAt: 1765980000000 });
  assert.equal(roundTrippedMeta.pinnedItem, undefined);

  const merged = mergeImportedBackup(
    {
      folders: [],
      presets: [],
      manualMappings: {},
      customMods: [],
      vmaxOverrides: {},
      categorySlugOverrides: {},
    },
    parsed
  );
  const mergedRare = merged.presets.find((p) => p.name === 'Build Boots')!;
  assert.equal(mergedRare.pinnedItem?.rawText, sampleRaw);

  // 4. Legacy backup JSON without pinnedItem parses cleanly with pinnedItem === undefined
  const { pinnedItem: _omit, ...legacyPreset } = pinnedPreset;
  const legacyBackup = createBackupPayload([folder], [legacyPreset], {});
  const parsedLegacy = parseBackupJson(JSON.stringify(legacyBackup));
  assert.equal(parsedLegacy.presets[0].pinnedItem, undefined);
});

test('v1.033 sortEquippedOverviewRows sorts Weakest Overall, Lowest W.Sum %, Lowest Holistic %, and Folder Order accurately', () => {
  const makeRow = (
    id: string,
    folderOrderIndex: number,
    wPct: number | null,
    hPct: number | null,
    isPinned = true
  ) => {
    const combinedPct =
      wPct !== null && hPct !== null
        ? Math.round(((wPct + hPct) / 2) * 10) / 10
        : wPct ?? hPct;
    return {
      preset: {
        id,
        name: id,
        folderId: null,
        order: folderOrderIndex,
        createdAt: '2026-12-17T00:00:00.000Z',
        updatedAt: '2026-12-17T00:00:00.000Z',
        categoryId: 'armour.boots',
        defenseSubtype: 'all' as const,
        maxIlvl: 82,
        selectedMods: [],
        threshold: { ...DEFAULT_THRESHOLD_SETTINGS },
        filters: { ...DEFAULT_QUICK_FILTERS },
        tradeUrl: '',
      },
      folderOrderIndex,
      evaluation: isPinned
        ? {
            presetId: id,
            presetType: 'rare' as const,
            isValid: true,
            includeSocketedRunes: false,
            socketedRuneCount: 0,
            itemSummary: {
              name: id,
              baseType: 'Base',
              ilvl: 80,
              isUnique: false,
              totalResists: { fire: 0, cold: 0, lightning: 0, chaos: 0 },
            },
            hasWeighted: wPct !== null,
            weightedScore: 100,
            weightedMax: 200,
            weightedPerfectionPct: wPct,
            weightedMin: undefined,
            weightedPasses: true,
            hasHolistic: hPct !== null,
            holisticLabel: hPct !== null ? 'pDPS' : null,
            holisticValue: hPct !== null ? 400 : null,
            holisticMax: hPct !== null ? 800 : null,
            holisticPerfectionPct: hPct,
            holisticMin: null,
            holisticPasses: true,
            holisticStatsDetail: [],
            combinedPct,
            overallPasses: true,
          }
        : null,
    };
  };

  const rows = [
    makeRow('ring-unpinned', 0, null, null, false),
    makeRow('chest-strong', 1, 88, 92, true),       // combined 90
    makeRow('weapon-weak-hol', 2, 75, 45, true),    // combined 60
    makeRow('boots-weak-wsum', 3, 40, 84, true),    // combined 62
    makeRow('amulet-wsum-only', 4, 52, null, true), // combined 52
  ];

  // Weakest Overall: amulet (52) -> weapon (60) -> boots (62) -> chest (90) -> unpinned ring
  assert.deepEqual(
    sortEquippedOverviewRows(rows, 'weakest_overall').map((r) => r.preset.id),
    ['amulet-wsum-only', 'weapon-weak-hol', 'boots-weak-wsum', 'chest-strong', 'ring-unpinned']
  );

  // Lowest W.Sum %: boots (40) -> amulet (52) -> weapon (75) -> chest (88) -> unpinned ring
  assert.deepEqual(
    sortEquippedOverviewRows(rows, 'lowest_wsum').map((r) => r.preset.id),
    ['boots-weak-wsum', 'amulet-wsum-only', 'weapon-weak-hol', 'chest-strong', 'ring-unpinned']
  );

  // Lowest Holistic %: weapon (45) -> boots (84) -> chest (92) -> amulet (no holistic, tier 1) -> unpinned ring (tier 2)
  assert.deepEqual(
    sortEquippedOverviewRows(rows, 'lowest_holistic').map((r) => r.preset.id),
    ['weapon-weak-hol', 'boots-weak-wsum', 'chest-strong', 'amulet-wsum-only', 'ring-unpinned']
  );

  // Folder Order: preserves exact original order
  assert.deepEqual(
    sortEquippedOverviewRows(rows, 'folder_order').map((r) => r.preset.id),
    ['ring-unpinned', 'chest-strong', 'weapon-weak-hol', 'boots-weak-wsum', 'amulet-wsum-only']
  );
});

const DREAD_MANTLE_CLIPBOARD = `Item Class: Body Armours
Rarity: Rare
Dread Mantle
Exquisite Vest
--------
Quality: +20% (augmented)
Evasion Rating: 1218 (augmented)
--------
Requirements:
Level: 65
Dex: 145
--------
Sockets: S S 
--------
Item Level: 81
--------
+13% to Cold Resistance (implicit)
--------
+36% to Cold Resistance (rune)
Bonded: +40 to maximum Life (rune)
Bonded: +40 to maximum Mana (rune)
--------
+112 to maximum Life
+248 to Evasion Rating
114% increased Evasion Rating
+24 to Dexterity
`;

test('v1.034 Bonded: rune parsing ignores conditional Bonded lines, computes accurate 2R socketedRuneCount, and protects Holistic/Unique stats', () => {
  const baseDb = createStarterDatabase();
  const chestFixtureMods = [...(baseDb.modsByCategory['armour.boots'] ?? [])];
  const db = {
    ...baseDb,
    modsByCategory: {
      ...baseDb.modsByCategory,
      'armour.chest': chestFixtureMods,
    },
  };

  // Direct helper checks
  assert.equal(isBondedModLine('Bonded: +40 to maximum Life (rune)'), true);
  assert.equal(isBondedModLine('  bonded: +40 to maximum Mana (rune)  '), true);
  assert.equal(isBondedModLine('+36% to Cold Resistance (rune)'), false);

  assert.equal(computeEffectiveSocketedRuneCount(2, 0), 0);
  assert.equal(computeEffectiveSocketedRuneCount(2, 1), 2); // 2 sockets with merged single rune line -> 2R
  assert.equal(computeEffectiveSocketedRuneCount(2, 3), 2); // multi-line runes never exceed socket count
  assert.equal(computeEffectiveSocketedRuneCount(0, 2), 2); // fallback if sockets header missing

  // 1. Dread Mantle parsed with includeSocketedRunes: false
  const parsedNoRunes = parsePoe2ItemText(DREAD_MANTLE_CLIPBOARD, db, [], {
    includeSocketedRunes: false,
  });
  assert.equal(parsedNoRunes.isValid, true);
  assert.equal(parsedNoRunes.categoryId, 'armour.chest');
  assert.equal(parsedNoRunes.sockets, 2);
  assert.equal(parsedNoRunes.socketedRuneCount, 2); // 2R, NOT 3R and NOT 1R!
  assert.equal(parsedNoRunes.resistances.coldRes, 13); // implicit only
  assert.equal(parsedNoRunes.resistances.fireRes, 0);
  assert.equal(parsedNoRunes.resistances.lightningRes, 0);

  const bondedIgnoredNoRunes = parsedNoRunes.ignoredLines.filter((l) => l.reason === 'bonded');
  assert.equal(bondedIgnoredNoRunes.length, 2);
  assert.ok(bondedIgnoredNoRunes.every((l) => l.note === 'Bonded rune bonus (conditional, ignored)'));
  assert.ok(bondedIgnoredNoRunes.some((l) => l.rawText.includes('+40 to maximum Life')));
  assert.ok(bondedIgnoredNoRunes.some((l) => l.rawText.includes('+40 to maximum Mana')));

  // Non-bonded rune line is ignored as 'rune' when includeSocketedRunes is false
  const nonBondedRuneIgnored = parsedNoRunes.ignoredLines.filter((l) => l.reason === 'rune');
  assert.equal(nonBondedRuneIgnored.length, 1);
  assert.ok(nonBondedRuneIgnored[0].rawText.includes('+36% to Cold Resistance'));

  // 2. Dread Mantle parsed with includeSocketedRunes: true
  const parsedWithRunes = parsePoe2ItemText(DREAD_MANTLE_CLIPBOARD, db, [], {
    includeSocketedRunes: true,
  });
  assert.equal(parsedWithRunes.socketedRuneCount, 2);
  assert.equal(parsedWithRunes.resistances.coldRes, 49); // 13% implicit + 36% rune
  // Bonded lines STILL ignored even with includeSocketedRunes: true!
  const bondedIgnoredWithRunes = parsedWithRunes.ignoredLines.filter((l) => l.reason === 'bonded');
  assert.equal(bondedIgnoredWithRunes.length, 2);
  // Maximum Life must remain 112 (NOT 152 from Bonded: +40 to maximum Life)
  const lifeEntry = parsedWithRunes.matchedMods.find((m) =>
    m.mod.text.toLowerCase().includes('to maximum life') && !m.mod.text.toLowerCase().includes('%')
  );
  assert.ok(lifeEntry);
  assert.equal(lifeEntry!.rolledValue, 112);
  assert.equal(parsedWithRunes.matchedMods.filter((m) => m.mod.text.toLowerCase().includes('to maximum life')).length, 1);

  // 3. Pinned evaluator also preserves 2R and accurate Cold res with/without runes
  const chestPreset = {
    id: 'chest-bonded-test',
    name: 'Evasion Chest',
    folderId: null,
    order: 0,
    createdAt: '2026-12-17T00:00:00.000Z',
    updatedAt: '2026-12-17T00:00:00.000Z',
    categoryId: 'armour.chest',
    defenseSubtype: 'dex' as const,
    maxIlvl: 82,
    selectedMods: [],
    threshold: { ...DEFAULT_THRESHOLD_SETTINGS },
    filters: { ...DEFAULT_QUICK_FILTERS },
    tradeUrl: '',
    pinnedItem: { rawText: DREAD_MANTLE_CLIPBOARD, pinnedAt: 1700000000000 },
  };
  const evalOff = evaluatePinnedItemAgainstPreset(DREAD_MANTLE_CLIPBOARD, chestPreset, db, {
    includeSocketedRunes: false,
  });
  assert.equal(evalOff?.socketedRuneCount, 2);
  assert.equal(evalOff?.itemSummary.totalResists.cold, 13);

  const evalOn = evaluatePinnedItemAgainstPreset(DREAD_MANTLE_CLIPBOARD, chestPreset, db, {
    includeSocketedRunes: true,
  });
  assert.equal(evalOn?.socketedRuneCount, 2);
  assert.equal(evalOn?.itemSummary.totalResists.cold, 49);

  // 4. Unique clipboard parser also catches Bonded: lines with reason 'bonded'
  const uniqueBondedClip = `Item Class: Body Armours
Rarity: Unique
Skin of the Loyal
Simple Robe
--------
Sockets: S S
--------
Item Level: 80
--------
+36% to Cold Resistance (rune)
Bonded: +40 to maximum Life (rune)
--------
100% increased Global Defences
`;
  const parsedUnique = parsePastedUniqueItem({
    rawText: uniqueBondedClip,
    database: db,
    uniqueNameIndex: buildUniqueNameIndex(db.uniques ?? []),
    manualMappings: {},
  });
  assert.equal(parsedUnique.isUnique, true);
  assert.ok(parsedUnique.ignoredLines.some((l) => l.reason === 'bonded' && l.rawText.includes('Bonded: +40')));
  assert.ok(parsedUnique.ignoredLines.some((l) => l.reason === 'rune' && l.rawText.includes('+36% to Cold')));
});

test('v1.034 Native per-element resistance PSEUDO mods: O(1) resolution, T1 scaling, atomic IN PSEUDO coverage, mutual exclusion, and clipboard evaluation', () => {
  const baseDb = createStarterDatabase();
  const chestMods = [...(baseDb.modsByCategory['armour.boots'] ?? [])];
  const db = {
    ...baseDb,
    modsByCategory: {
      ...baseDb.modsByCategory,
      'armour.chest': chestMods,
    },
  };
  const pseudos = buildAllPseudoMods({
    categoryId: 'armour.chest',
    categoryMods: chestMods,
    maxIlvl: 82,
    tradeStats: db.tradeStats,
  });

  const elePseudo = pseudos.find((p) => p.pseudoKind === 'total_ele_res')!;
  const firePseudo = pseudos.find((p) => p.pseudoKind === 'total_fire_res')!;
  const coldPseudo = pseudos.find((p) => p.pseudoKind === 'total_cold_res')!;
  const lightningPseudo = pseudos.find((p) => p.pseudoKind === 'total_lightning_res')!;
  const chaosPseudo = pseudos.find((p) => p.pseudoKind === 'total_chaos_res')!;

  assert.ok(elePseudo && firePseudo && coldPseudo && lightningPseudo && chaosPseudo);

  // 1. Order: Fire, Cold, Lightning immediately after total Elemental Resistance and before Chaos
  const idxEle = pseudos.findIndex((p) => p.pseudoKind === 'total_ele_res');
  const idxFire = pseudos.findIndex((p) => p.pseudoKind === 'total_fire_res');
  const idxCold = pseudos.findIndex((p) => p.pseudoKind === 'total_cold_res');
  const idxLightning = pseudos.findIndex((p) => p.pseudoKind === 'total_lightning_res');
  const idxChaos = pseudos.findIndex((p) => p.pseudoKind === 'total_chaos_res');
  assert.equal(idxFire, idxEle + 1);
  assert.equal(idxCold, idxEle + 2);
  assert.equal(idxLightning, idxEle + 3);
  assert.equal(idxChaos, idxEle + 4);

  // 2. Native O(1) Trade pseudo IDs resolved cleanly from starterDataset
  assert.equal(firePseudo.pseudoMeta?.nativePseudoStatId, 'pseudo.pseudo_total_fire_resistance');
  assert.equal(coldPseudo.pseudoMeta?.nativePseudoStatId, 'pseudo.pseudo_total_cold_resistance');
  assert.equal(lightningPseudo.pseudoMeta?.nativePseudoStatId, 'pseudo.pseudo_total_lightning_resistance');

  // 3. Expansion emits single native pseudo filter with weight = (100 / T1_max) * Mult
  const t1ColdMax = coldPseudo.pseudoMeta!.vMaxEle;
  const expandedCold = expandPseudoModFilters({
    mod: coldPseudo,
    multiplier: 1.5,
    tradeStats: db.tradeStats,
  });
  assert.equal(expandedCold.length, 1);
  assert.equal(expandedCold[0].statId, 'pseudo.pseudo_total_cold_resistance');
  assert.equal(
    expandedCold[0].weight,
    Number(((100 / t1ColdMax) * 1.5).toFixed(3))
  );

  // 4. Fallback constituent expansion when native pseudo.* is missing from tradeStats
  const tradeStatsWithoutNative = db.tradeStats.filter(
    (s) => s.id !== 'pseudo.pseudo_total_cold_resistance'
  );
  const pseudosFallback = buildAllPseudoMods({
    categoryId: 'armour.chest',
    categoryMods: chestMods,
    maxIlvl: 82,
    tradeStats: tradeStatsWithoutNative,
  });
  const coldFallback = pseudosFallback.find((p) => p.pseudoKind === 'total_cold_res')!;
  assert.equal(coldFallback.pseudoMeta?.nativePseudoStatId, undefined);
  const expandedFallback = expandPseudoModFilters({
    mod: coldFallback,
    multiplier: 1.0,
    tradeStats: tradeStatsWithoutNative,
  });
  assert.ok(expandedFallback.length >= 1);
  assert.ok(expandedFallback.every((f) => f.statId !== 'pseudo.pseudo_total_cold_resistance'));

  // 5. Atomic IN PSEUDO coverage (strict ALL-components hybrid rule)
  const coldBaseMod = chestMods.find((m) => m.text === '+#% to Cold Resistance')!;
  const fireBaseMod = chestMods.find((m) => m.text === '+#% to Fire Resistance')!;
  const dualFireColdMod = {
    ...coldBaseMod,
    id: 'test_dual_fire_cold',
    text: '+#% to Fire and Cold Resistances',
    isHybrid: true,
  };
  const allEleMod = {
    ...coldBaseMod,
    id: 'test_all_ele',
    text: '+#% to all Elemental Resistances',
    isHybrid: true,
  };
  const dualColdChaosMod = {
    ...coldBaseMod,
    id: 'test_dual_cold_chaos',
    text: '+#% to Cold and Chaos Resistances',
    isHybrid: true,
  };

  // Only total_cold_res active: covers Cold ONLY, NOT Fire, NOT Fire+Cold, NOT All Ele
  const covColdOnly = getActivePseudoCoverage([{ mod: coldPseudo, multiplier: 1 }]);
  assert.equal(isModCoveredByPseudo(coldBaseMod, covColdOnly.coveredDomains, covColdOnly.activeWeightedPseudoKinds), true);
  assert.equal(isModCoveredByPseudo(fireBaseMod, covColdOnly.coveredDomains, covColdOnly.activeWeightedPseudoKinds), false);
  assert.equal(isModCoveredByPseudo(dualFireColdMod, covColdOnly.coveredDomains, covColdOnly.activeWeightedPseudoKinds), false);
  assert.equal(isModCoveredByPseudo(allEleMod, covColdOnly.coveredDomains, covColdOnly.activeWeightedPseudoKinds), false);
  assert.equal(isModCoveredByPseudo(dualColdChaosMod, covColdOnly.coveredDomains, covColdOnly.activeWeightedPseudoKinds), false);

  // total_fire_res + total_cold_res active: covers Fire+Cold, NOT All Ele
  const covFireCold = getActivePseudoCoverage([
    { mod: firePseudo, multiplier: 1 },
    { mod: coldPseudo, multiplier: 1 },
  ]);
  assert.equal(isModCoveredByPseudo(dualFireColdMod, covFireCold.coveredDomains, covFireCold.activeWeightedPseudoKinds), true);
  assert.equal(isModCoveredByPseudo(allEleMod, covFireCold.coveredDomains, covFireCold.activeWeightedPseudoKinds), false);

  // total_cold_res + total_chaos_res active: covers Cold+Chaos
  const covColdChaos = getActivePseudoCoverage([
    { mod: coldPseudo, multiplier: 1 },
    { mod: chaosPseudo, multiplier: 1 },
  ]);
  assert.equal(isModCoveredByPseudo(dualColdChaosMod, covColdChaos.coveredDomains, covColdChaos.activeWeightedPseudoKinds), true);

  // 6. Mutual exclusion & defensive dominance
  assert.deepEqual(getConflictingPseudoKinds('total_ele_res'), [
    'total_fire_res',
    'total_cold_res',
    'total_lightning_res',
  ]);
  assert.deepEqual(getConflictingPseudoKinds('total_cold_res'), ['total_ele_res']);
  assert.deepEqual(getConflictingPseudoKinds('total_fire_res'), ['total_ele_res']);
  assert.deepEqual(getConflictingPseudoKinds('total_lightning_res'), ['total_ele_res']);
  assert.deepEqual(getConflictingPseudoKinds('total_chaos_res'), []);

  const covAllEle = getActivePseudoCoverage([{ mod: elePseudo, multiplier: 1 }]);
  assert.equal(isModCoveredByPseudo(coldPseudo, covAllEle.coveredDomains, covAllEle.activeWeightedPseudoKinds), true);
  assert.equal(isModCoveredByPseudo(firePseudo, covAllEle.coveredDomains, covAllEle.activeWeightedPseudoKinds), true);
  assert.equal(isModCoveredByPseudo(lightningPseudo, covAllEle.coveredDomains, covAllEle.activeWeightedPseudoKinds), true);
  assert.equal(isModCoveredByPseudo(chaosPseudo, covAllEle.coveredDomains, covAllEle.activeWeightedPseudoKinds), false);

  // 7. Meta-Preset text import enforces total_ele_res <-> individual ele res mutual exclusion
  const metaPool = aggregateMetaModPool({
    gearScopeCategories: ['armour.chest', 'armour.boots'],
    defenseBases: [...ALL_CONCRETE_DEFENSE_BASES],
    maxIlvl: 82,
    database: db,
    customMods: [],
    essenceExclusiveOnly: false,
  });
  const tsvConflict = [
    'Section\tMod\tMult\tMode\tSlots\tRange',
    'PSEUDO\t+#% total Elemental Resistance\t1.0\t\t2\t1 - 45',
    'PSEUDO\t+#% total Cold Resistance\t1.2\t\t2\t1 - 45',
  ].join('\n');
  const metaImport = parseMetaPresetTextImport(tsvConflict, metaPool, 'replace', []);
  const importedKinds = metaImport.nextSelectedMods.map(
    (e) => metaPool.byPoolKey.get(e.poolKey)?.pseudoKind
  );
  // Aggregate-wins with info warning (matches Total Attributes vs Str/Dex/Int policy)
  assert.ok(importedKinds.includes('total_ele_res'));
  assert.ok(!importedKinds.includes('total_cold_res'));
  assert.ok(metaImport.warnings.length >= 1);

  // 8. evaluateItemInPreset scores total_cold_res accurately on Dread Mantle (13% off, 49% on)
  const resolvedSelectedCold = [
    {
      mod: coldPseudo,
      multiplier: 1.0,
      mode: 'weighted' as const,
      required: false,
      reqMin: '',
      resolvedStatId: coldPseudo.pseudoMeta?.nativePseudoStatId,
    },
  ];
  const thresholdCalc = calculateWeightedSumThreshold(
    resolvedSelectedCold.map((e) => e.multiplier),
    DEFAULT_THRESHOLD_SETTINGS
  );

  const parsedNoRunes = parsePoe2ItemText(DREAD_MANTLE_CLIPBOARD, db, [], { includeSocketedRunes: false });
  const evalNoRunes = evaluateItemInPreset({
    parsed: parsedNoRunes,
    activeCategoryId: 'armour.chest',
    activeCategoryLabel: 'Body Armour',
    resolvedSelectedMods: resolvedSelectedCold,
    maxIlvl: 82,
    vmaxOverrides: {},
    thresholdCalc,
    thresholdSettings: DEFAULT_THRESHOLD_SETTINGS,
    database: db,
    manualMappings: {},
  });
  const coldEvalOff = evalNoRunes.rows.find((r) => r.mod.pseudoKind === 'total_cold_res')!;
  assert.equal(coldEvalOff.rolledValue, 13);

  const parsedWithRunes = parsePoe2ItemText(DREAD_MANTLE_CLIPBOARD, db, [], { includeSocketedRunes: true });
  const evalWithRunes = evaluateItemInPreset({
    parsed: parsedWithRunes,
    activeCategoryId: 'armour.chest',
    activeCategoryLabel: 'Body Armour',
    resolvedSelectedMods: resolvedSelectedCold,
    maxIlvl: 82,
    vmaxOverrides: {},
    thresholdCalc,
    thresholdSettings: DEFAULT_THRESHOLD_SETTINGS,
    database: db,
    manualMappings: {},
  });
  const coldEvalOn = evalWithRunes.rows.find((r) => r.mod.pseudoKind === 'total_cold_res')!;
  assert.equal(coldEvalOn.rolledValue, 49);
});

test('v1.034 Resist Tuner engine: Option A math, pinned subtraction with/without runes, clamping, smart Apply (pruning & REQ/NOT/COUNT preservation), and backup round-trip', () => {
  const baseDb = createStarterDatabase();
  const chestMods = [...(baseDb.modsByCategory['armour.boots'] ?? [])];
  const db = {
    ...baseDb,
    modsByCategory: {
      ...baseDb.modsByCategory,
      'armour.chest': chestMods,
    },
  };
  const pseudos = buildAllPseudoMods({
    categoryId: 'armour.chest',
    categoryMods: chestMods,
    maxIlvl: 82,
    tradeStats: db.tradeStats,
  });
  const t1Max = getCategoryMaxSingleElementResistT1(chestMods, 82);
  assert.ok(t1Max.cold > 0 && t1Max.chaos > 0);

  // 1. Pinned subtraction from Dread Mantle (+13% implicit Cold, +36% rune Cold; Bonded ignored)
  const pinnedWithRunes = extractPinnedItemResistContributions(DREAD_MANTLE_CLIPBOARD, db, true);
  assert.equal(pinnedWithRunes.hasItem, true);
  assert.equal(pinnedWithRunes.socketedRuneCount, 2);
  assert.equal(pinnedWithRunes.resists.cold, 49);
  assert.equal(pinnedWithRunes.resistsWithoutRunes.cold, 13);
  assert.equal(pinnedWithRunes.runeResists.cold, 36);

  const pinnedWithoutRunes = extractPinnedItemResistContributions(DREAD_MANTLE_CLIPBOARD, db, false);
  assert.equal(pinnedWithoutRunes.resists.cold, 13);

  // 2. Option A math with exact T1 = 45 ele / 27 chaos
  const stdT1 = { fire: 45, cold: 45, lightning: 45, chaos: 27 };
  const profileSheet = normalizeResistTunerProfile({
    ...DEFAULT_RESIST_TUNER_PROFILE,
    caps: { fire: 75, cold: 75, lightning: 75, chaos: 75 },
    sheetResists: { fire: 80, cold: 75, lightning: 75, chaos: 30 },
    inputMode: 'sheet',
    subtractPinnedRunes: true,
    baseResMult: 1.0,
  });

  // With runes ON: Cold withoutSlot = 75 - 49 = 26 -> deficit = 49 -> 49/45 = 1.09
  // Chaos: withoutSlot = 30 -> deficit = 45 -> 45/27 = 1.67 -> clamped to 1.50 ('high')
  // Fire (80 >= 75) & Lightning (75 >= 75): deficit = 0 -> mult = 0 ('capped')
  const resWithRunes = computeResistTunerResult({
    profile: profileSheet,
    pinnedContribution: pinnedWithRunes,
    t1Max: stdT1,
  });
  assert.equal(resWithRunes.effectiveMode, 'sheet');
  assert.equal(resWithRunes.rows.fire.status, 'capped');
  assert.equal(resWithRunes.rows.fire.mult, 0);
  assert.equal(resWithRunes.rows.cold.withoutSlot, 26);
  assert.equal(resWithRunes.rows.cold.deficit, 49);
  assert.equal(resWithRunes.rows.cold.mult, 1.09);
  assert.equal(resWithRunes.rows.cold.status, 'needed');
  assert.equal(resWithRunes.rows.lightning.status, 'capped');
  assert.equal(resWithRunes.rows.chaos.deficit, 45);
  assert.equal(resWithRunes.rows.chaos.mult, 1.5);
  assert.equal(resWithRunes.rows.chaos.status, 'high');
  assert.equal(resWithRunes.useAggregateElePseudo, false);

  // With runes OFF: Cold withoutSlot = 75 - 13 = 62 -> deficit = 13 -> 13/45 = 0.29
  const resWithoutRunes = computeResistTunerResult({
    profile: { ...profileSheet, subtractPinnedRunes: false },
    pinnedContribution: pinnedWithoutRunes,
    t1Max: stdT1,
  });
  assert.equal(resWithoutRunes.rows.cold.withoutSlot, 62);
  assert.equal(resWithoutRunes.rows.cold.deficit, 13);
  assert.equal(resWithoutRunes.rows.cold.mult, 0.29);

  // Clamping floor check: 3% deficit -> 3/45 = 0.067 -> clamps up to 0.15 * baseResMult (0.8 => 0.12)
  const floorRes = computeResistTunerResult({
    profile: {
      ...DEFAULT_RESIST_TUNER_PROFILE,
      inputMode: 'manual',
      manualWithoutSlot: { fire: 72, cold: 75, lightning: 75, chaos: 75 },
      baseResMult: 0.8,
    },
    pinnedContribution: null,
    t1Max: stdT1,
  });
  assert.equal(floorRes.rows.fire.clampedScale, 0.15);
  assert.equal(floorRes.rows.fire.mult, 0.12);

  // 3. applyResistTunerToSelectedMods: unequal ele deficits + pruning capped plain mods + preserving REQ/NOT/COUNT
  const elePseudo = pseudos.find((p) => p.pseudoKind === 'total_ele_res')!;
  const coldPseudo = pseudos.find((p) => p.pseudoKind === 'total_cold_res')!;
  const chaosPseudo = pseudos.find((p) => p.pseudoKind === 'total_chaos_res')!;
  const fireBaseMod = chestMods.find((m) => m.text === '+#% to Fire Resistance')!;
  const lightningBaseMod = chestMods.find((m) => m.text === '+#% to Lightning Resistance')!;
  const lifeBaseMod = chestMods.find((m) => m.text === '+# to maximum Life')!;

  const initialSelection = [
    { modId: elePseudo.id, multiplier: 1.0, mode: 'weighted' as const, required: false, reqMin: '' },
    // Plain-weighted capped Fire base mod -> MUST be pruned
    { modId: fireBaseMod.id, multiplier: 0.8, mode: 'weighted' as const, required: false, reqMin: '' },
    // REQ capped Lightning base mod -> MUST be preserved!
    { modId: lightningBaseMod.id, multiplier: 1.0, mode: 'req' as const, required: true, reqMin: '30' },
    // Unrelated Life mod -> MUST be preserved!
    { modId: lifeBaseMod.id, multiplier: 1.5, mode: 'weighted' as const, required: false, reqMin: '' },
  ];

  const appliedUnequal = applyResistTunerToSelectedMods({
    selectedMods: initialSelection,
    categoryMods: chestMods,
    pseudoMods: pseudos,
    tunerResult: resWithRunes,
  });
  assert.equal(appliedUnequal.usedAggregateEle, false);
  assert.equal(appliedUnequal.prunedCappedModCount, 1);
  assert.ok(!appliedUnequal.nextSelectedMods.some((s) => s.modId === elePseudo.id));
  assert.ok(!appliedUnequal.nextSelectedMods.some((s) => s.modId === fireBaseMod.id));
  assert.ok(appliedUnequal.nextSelectedMods.some((s) => s.modId === lightningBaseMod.id && s.mode === 'req'));
  assert.ok(appliedUnequal.nextSelectedMods.some((s) => s.modId === lifeBaseMod.id));
  assert.equal(
    appliedUnequal.nextSelectedMods.find((s) => s.modId === coldPseudo.id)?.multiplier,
    1.09
  );
  assert.equal(
    appliedUnequal.nextSelectedMods.find((s) => s.modId === chaosPseudo.id)?.multiplier,
    1.5
  );
  assert.ok(appliedUnequal.summaryToast.includes('Cold 1.09x'));
  assert.ok(appliedUnequal.summaryToast.includes('Chaos 1.5x'));

  // 4. applyResistTunerToSelectedMods: all 3 ele deficits within 0.05 -> uses aggregate total_ele_res
  const equalRes = computeResistTunerResult({
    profile: {
      ...DEFAULT_RESIST_TUNER_PROFILE,
      inputMode: 'manual',
      manualWithoutSlot: { fire: 35, cold: 34, lightning: 36, chaos: 75 }, // deficits 40, 41, 39 -> mults 0.89, 0.91, 0.87 (spread 0.04 <= 0.05)
      baseResMult: 1.0,
    },
    pinnedContribution: null,
    t1Max: stdT1,
  });
  assert.equal(equalRes.useAggregateElePseudo, true);
  assert.equal(equalRes.aggregateEleMult, 0.89);

  const appliedEqual = applyResistTunerToSelectedMods({
    selectedMods: [
      { modId: coldPseudo.id, multiplier: 1.09, mode: 'weighted', required: false, reqMin: '' },
      { modId: chaosPseudo.id, multiplier: 1.5, mode: 'weighted', required: false, reqMin: '' },
    ],
    categoryMods: chestMods,
    pseudoMods: pseudos,
    tunerResult: equalRes,
  });
  assert.equal(appliedEqual.usedAggregateEle, true);
  assert.equal(
    appliedEqual.nextSelectedMods.find((s) => s.modId === elePseudo.id)?.multiplier,
    0.89
  );
  assert.ok(!appliedEqual.nextSelectedMods.some((s) => s.modId === coldPseudo.id));
  assert.ok(!appliedEqual.nextSelectedMods.some((s) => s.modId === chaosPseudo.id));

  // 5. Full Export/Import backup round-trip for resistTunerProfile + legacy compatibility
  const customProfile = normalizeResistTunerProfile({
    caps: { fire: 80, cold: 78, lightning: 75, chaos: 75 },
    sheetResists: { fire: 82, cold: 61, lightning: 75, chaos: 42 },
    manualWithoutSlot: { fire: 60, cold: 30, lightning: 75, chaos: 42 },
    inputMode: 'sheet',
    subtractPinnedRunes: false,
    baseResMult: 1.25,
  });
  const backup = createBackupPayload([], [], {}, undefined, undefined, undefined, customProfile);
  const parsedBackup = parseBackupJson(JSON.stringify(backup));
  assert.deepEqual(parsedBackup.resistTunerProfile, customProfile);

  const merged = mergeImportedBackup(
    {
      folders: [],
      presets: [],
      manualMappings: {},
      customMods: [],
      vmaxOverrides: {},
      categorySlugOverrides: {},
      resistTunerProfile: DEFAULT_RESIST_TUNER_PROFILE,
    },
    parsedBackup
  );
  assert.deepEqual(merged.resistTunerProfile, customProfile);

  // Legacy backup without resistTunerProfile keeps existing profile cleanly
  const legacyBackup = createBackupPayload([], [], {});
  const parsedLegacy = parseBackupJson(JSON.stringify(legacyBackup));
  assert.equal(parsedLegacy.resistTunerProfile, undefined);
  const mergedLegacy = mergeImportedBackup(
    {
      folders: [],
      presets: [],
      manualMappings: {},
      customMods: [],
      vmaxOverrides: {},
      categorySlugOverrides: {},
      resistTunerProfile: customProfile,
    },
    parsedLegacy
  );
  assert.deepEqual(mergedLegacy.resistTunerProfile, customProfile);
});

test('v1.035 Modifiers (Min/Max) Quick Trade Filter: O(1) stat lookup, Trade payload emission, conflict safety, Holistic budget immunity, Share/Backup persistence & auto-note', () => {
  const starterDb = createStarterDatabase();
  const statIndex = getOrBuildStatLookupIndex(starterDb.tradeStats);
  const chestCategory = POE2_CATEGORIES.find((c) => c.id === 'armour.chest')!;
  const bowCategory = POE2_CATEGORIES.find((c) => c.id === 'weapon.bow')!;

  // 1. O(1) resolution of `# Modifiers` from StatLookupIndex.pseudoByNormalizedText
  const starterModifiersId = resolveModifiersCountStatId(statIndex);
  assert.equal(starterModifiersId, 'pseudo.pseudo_number_of_affix_mods');

  const customLiveIndex = buildStatLookupIndex([
    { id: 'pseudo.pseudo_total_affix_count_live', text: '# Modifiers', type: 'pseudo' },
  ]);
  assert.equal(resolveModifiersCountStatId(customLiveIndex), 'pseudo.pseudo_total_affix_count_live');
  assert.equal(resolveModifiersCountStatId(buildStatLookupIndex([])), undefined);

  // 2. Range parser & conflict guard (0..12)
  assert.deepEqual(resolveSafeModifiersRange('', '5'), {
    min: undefined,
    max: 5,
    hasConflict: false,
  });
  assert.deepEqual(resolveSafeModifiersRange('4', ''), {
    min: 4,
    max: undefined,
    hasConflict: false,
  });
  assert.deepEqual(resolveSafeModifiersRange('4', '5'), {
    min: 4,
    max: 5,
    hasConflict: false,
  });
  assert.deepEqual(resolveSafeModifiersRange('0', '12'), {
    min: 0,
    max: 12,
    hasConflict: false,
  });
  assert.deepEqual(resolveSafeModifiersRange('6', '4'), {
    min: 6,
    max: undefined,
    hasConflict: true,
  });
  assert.deepEqual(resolveSafeModifiersRange('-1', '15'), {
    min: undefined,
    max: undefined,
    hasConflict: false,
  });

  // 3. Trade payload emission: Max: 5 only (no min property)
  const payloadMaxOnly = buildTradePayload({
    category: chestCategory,
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 1.5 }],
    minWeightSum: 100,
    filters: { ...DEFAULT_QUICK_FILTERS, modifiersMax: '5' },
    modifiersStatId: starterModifiersId,
  });
  const andGroupMax = payloadMaxOnly.query.stats.find((g) => g.type === 'and');
  assert.ok(andGroupMax, 'Expected type: "and" group for Modifiers Max: 5');
  assert.deepEqual(andGroupMax.filters, [
    { id: 'pseudo.pseudo_number_of_affix_mods', value: { max: 5 } },
  ]);
  assert.equal('min' in (andGroupMax.filters[0].value ?? {}), false);

  // 4. Min: 4 only (no max property)
  const payloadMinOnly = buildTradePayload({
    category: chestCategory,
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 1.5 }],
    minWeightSum: 100,
    filters: { ...DEFAULT_QUICK_FILTERS, modifiersMin: '4' },
    tradeStatIndex: statIndex,
  });
  const andGroupMin = payloadMinOnly.query.stats.find((g) => g.type === 'and');
  assert.ok(andGroupMin);
  assert.deepEqual(andGroupMin.filters, [
    { id: 'pseudo.pseudo_number_of_affix_mods', value: { min: 4 } },
  ]);
  assert.equal('max' in (andGroupMin.filters[0].value ?? {}), false);

  // 5. Min: 4 & Max: 5 together
  const payloadBoth = buildTradePayload({
    category: chestCategory,
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 1.5 }],
    minWeightSum: 100,
    filters: { ...DEFAULT_QUICK_FILTERS, modifiersMin: '4', modifiersMax: '5' },
    modifiersStatId: starterModifiersId,
  });
  const andGroupBoth = payloadBoth.query.stats.find((g) => g.type === 'and');
  assert.ok(andGroupBoth);
  assert.deepEqual(andGroupBoth.filters, [
    { id: 'pseudo.pseudo_number_of_affix_mods', value: { min: 4, max: 5 } },
  ]);

  // 6. Conflict Min: 6 > Max: 4 omits impossible max
  const payloadConflict = buildTradePayload({
    category: chestCategory,
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 1.5 }],
    minWeightSum: 100,
    filters: { ...DEFAULT_QUICK_FILTERS, modifiersMin: '6', modifiersMax: '4' },
    modifiersStatId: starterModifiersId,
  });
  const andGroupConflict = payloadConflict.query.stats.find((g) => g.type === 'and');
  assert.ok(andGroupConflict);
  assert.deepEqual(andGroupConflict.filters, [
    { id: 'pseudo.pseudo_number_of_affix_mods', value: { min: 6 } },
  ]);

  // 7. Coexists cleanly with Open Prefix, Open Suffix, and REQ filter in the same `and` group (zero duplicates)
  const payloadCoexist = buildTradePayload({
    category: chestCategory,
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 1.5 }],
    requiredFilters: [{ statId: 'explicit.stat_3299347043', min: 100 }],
    minWeightSum: 100,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      openPrefix: true,
      openSuffix: true,
      modifiersMin: '3',
      modifiersMax: '5',
    },
    emptyPrefixStatId: starterDb.emptyPrefixStatId,
    emptySuffixStatId: starterDb.emptySuffixStatId,
    modifiersStatId: starterModifiersId,
  });
  const andGroupCoexist = payloadCoexist.query.stats.find((g) => g.type === 'and');
  assert.ok(andGroupCoexist);
  const andIds = andGroupCoexist.filters.map((f) => f.id);
  assert.equal(new Set(andIds).size, andIds.length, 'No duplicate stat IDs in type: "and" group');
  assert.ok(andIds.includes('explicit.stat_3299347043'));
  assert.ok(andIds.includes(starterDb.emptyPrefixStatId!));
  assert.ok(andIds.includes(starterDb.emptySuffixStatId!));
  assert.ok(andIds.includes('pseudo.pseudo_number_of_affix_mods'));
  const sanitized = sanitizeTradePayload(payloadCoexist);
  const sanitizedAnd = sanitized.query.stats.find((g) => g.type === 'and');
  assert.ok(
    sanitizedAnd?.filters.some(
      (f) => f.id === 'pseudo.pseudo_number_of_affix_mods' && f.value?.min === 3 && f.value?.max === 5
    )
  );

  // 8. Unique mode omits `# Modifiers` even if filter fields are populated
  const payloadUnique = buildTradePayload({
    category: chestCategory,
    uniqueName: "Kaom's Heart",
    baseType: 'Conqueror Plate',
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 1 }],
    minWeightSum: undefined,
    filters: { ...DEFAULT_QUICK_FILTERS, rarity: 'unique', modifiersMax: '5' },
    modifiersStatId: starterModifiersId,
  });
  const uniqueHasModifiers = payloadUnique.query.stats.some((g) =>
    g.filters.some((f) => f.id === 'pseudo.pseudo_number_of_affix_mods')
  );
  assert.equal(uniqueHasModifiers, false, 'Unique mode must not emit # Modifiers');

  // 9. Holistic Prefix Budget Rule: Modifiers Max: 5 NEVER shrinks Auto 3-prefix budget
  const chestMods = starterDb.modsByCategory['armour.chest'] ?? [];
  const chestBases = starterDb.basesByCategory?.['armour.chest'] ?? [];
  const chestModMap = new Map(chestMods.map((m) => [m.id, m]));
  const holisticWithModifiersMax = calculateHolisticTarget({
    categoryId: chestCategory.id,
    defenseSubtype: 'str',
    selectedBaseType: '',
    categoryBases: chestBases,
    categoryMods: chestMods,
    maxIlvl: 82,
    maxReqLvl: '',
    selectedMods: [],
    modMap: chestModMap,
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 2,
    state: { ...DEFAULT_HOLISTIC_TARGET, mode: 'ar', prefixOverride: 'auto' },
  });
  const holisticWithOpenPrefix = calculateHolisticTarget({
    categoryId: chestCategory.id,
    defenseSubtype: 'str',
    selectedBaseType: '',
    categoryBases: chestBases,
    categoryMods: chestMods,
    maxIlvl: 82,
    maxReqLvl: '',
    selectedMods: [],
    modMap: chestModMap,
    countGroupMins: {},
    openPrefix: true,
    openSuffix: false,
    targetMatchedMods: 2,
    state: { ...DEFAULT_HOLISTIC_TARGET, mode: 'ar', prefixOverride: 'auto' },
  });
  assert.equal(holisticWithModifiersMax.budget.effectivePrefixBudget, 3);
  assert.equal(holisticWithOpenPrefix.budget.effectivePrefixBudget, 2);
  assert.equal(
    computeLocalSlotBudget({
      selectedMods: [],
      modMap: chestModMap,
      localModIds: new Set<string>(),
      countGroupMins: {},
      openPrefix: false,
      openSuffix: false,
      targetMatchedMods: 2,
      prefixOverride: 'auto',
      asOverride: 'auto',
    }).effectivePrefixBudget,
    3
  );
  assert.equal(bowCategory.id, 'weapon.bow');

  // 10. Preset normalization, legacy default, JSON backup round-trip
  const legacyNormalized = normalizeQuickTradeFilters({
    league: 'Standard',
    openPrefix: true,
  } as Partial<typeof DEFAULT_QUICK_FILTERS>);
  assert.equal(legacyNormalized.modifiersMin, '');
  assert.equal(legacyNormalized.modifiersMax, '');

  const presetWithModifiers = {
    ...createExampleBootsPreset(),
    id: 'preset-v1035-mods',
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      modifiersMin: '4',
      modifiersMax: '5',
    },
  };
  const backup = createBackupPayload([], [presetWithModifiers], {});
  const parsedBackup = parseBackupJson(JSON.stringify(backup));
  assert.equal(parsedBackup.presets[0].filters.modifiersMin, '4');
  assert.equal(parsedBackup.presets[0].filters.modifiersMax, '5');

  // 11. Share Setup (#s=...) round-trip and strict sanitization
  const modMap = new Map(chestMods.map((m) => [m.id, m]));
  const encodedShare = encodeSharedSetupToHash({
    itemMode: 'rare',
    categoryId: 'armour.chest',
    defenseSubtype: 'str',
    baseType: '',
    maxIlvl: 82,
    selectedMods: [],
    categoryModById: modMap,
    manualMappings: {},
    threshold: DEFAULT_THRESHOLD_SETTINGS,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      modifiersMin: '4',
      modifiersMax: '5',
    },
  });
  const decodedShare = decodeSharedSetupFromHash(encodedShare);
  assert.ok(decodedShare);
  assert.equal(decodedShare.filters.modifiersMin, '4');
  assert.equal(decodedShare.filters.modifiersMax, '5');

  // Malicious / invalid share inputs sanitized to ""
  const encodedInvalidShare = encodeSharedSetupToHash({
    itemMode: 'rare',
    categoryId: 'armour.chest',
    defenseSubtype: 'str',
    baseType: '',
    maxIlvl: 82,
    selectedMods: [],
    categoryModById: modMap,
    manualMappings: {},
    threshold: DEFAULT_THRESHOLD_SETTINGS,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      modifiersMin: '-2',
      modifiersMax: '99',
    },
  });
  const decodedInvalidShare = decodeSharedSetupFromHash(encodedInvalidShare);
  assert.ok(decodedInvalidShare);
  assert.equal(decodedInvalidShare.filters.modifiersMin, '');
  assert.equal(decodedInvalidShare.filters.modifiersMax, '');

  // 12. Smart Save Preset auto-generated Note mentions Modifiers range concisely
  const noteMax5 = generateDefaultPresetMeta({
    itemMode: 'rare',
    category: chestCategory,
    defenseSubtype: 'str',
    baseType: '',
    selectedMods: [],
    countGroupMins: {},
    thresholdSettings: DEFAULT_THRESHOLD_SETTINGS,
    filters: { ...DEFAULT_QUICK_FILTERS, modifiersMax: '5' },
    holisticTarget: DEFAULT_HOLISTIC_TARGET,
    holisticResult: null,
    weightedSumTierEstimate: null,
  });
  assert.ok(noteMax5.defaultNote.includes('≤5 mods'), `Got note: ${noteMax5.defaultNote}`);

  const noteMin4 = generateDefaultPresetMeta({
    itemMode: 'rare',
    category: chestCategory,
    defenseSubtype: 'str',
    baseType: '',
    selectedMods: [],
    countGroupMins: {},
    thresholdSettings: DEFAULT_THRESHOLD_SETTINGS,
    filters: { ...DEFAULT_QUICK_FILTERS, modifiersMin: '4' },
    holisticTarget: DEFAULT_HOLISTIC_TARGET,
    holisticResult: null,
    weightedSumTierEstimate: null,
  });
  assert.ok(noteMin4.defaultNote.includes('≥4 mods'), `Got note: ${noteMin4.defaultNote}`);

  const noteRange = generateDefaultPresetMeta({
    itemMode: 'rare',
    category: chestCategory,
    defenseSubtype: 'str',
    baseType: '',
    selectedMods: [],
    countGroupMins: {},
    thresholdSettings: DEFAULT_THRESHOLD_SETTINGS,
    filters: { ...DEFAULT_QUICK_FILTERS, modifiersMin: '4', modifiersMax: '5' },
    holisticTarget: DEFAULT_HOLISTIC_TARGET,
    holisticResult: null,
    weightedSumTierEstimate: null,
  });
  assert.ok(noteRange.defaultNote.includes('4–5 mods'), `Got note: ${noteRange.defaultNote}`);

  const noteExact = generateDefaultPresetMeta({
    itemMode: 'rare',
    category: chestCategory,
    defenseSubtype: 'str',
    baseType: '',
    selectedMods: [],
    countGroupMins: {},
    thresholdSettings: DEFAULT_THRESHOLD_SETTINGS,
    filters: { ...DEFAULT_QUICK_FILTERS, modifiersMin: '5', modifiersMax: '5' },
    holisticTarget: DEFAULT_HOLISTIC_TARGET,
    holisticResult: null,
    weightedSumTierEstimate: null,
  });
  assert.ok(noteExact.defaultNote.includes('5 mods'), `Got note: ${noteExact.defaultNote}`);

  // 13. Upgrade +10% Trade URL preserves preset's modifiersMax
  const bootsSampleRaw = [
    'Item Class: Boots',
    'Rarity: Rare',
    'Test Striders',
    'Sekhema Sandals',
    '--------',
    'Energy Shield: 80',
    '--------',
    'Item Level: 82',
    '--------',
    '30% increased Movement Speed',
    '+90 to maximum Life',
    '+35% to Fire Resistance',
  ].join('\n');
  const pinnedEval = evaluatePinnedItemAgainstPreset(
    bootsSampleRaw,
    presetWithModifiers,
    starterDb,
    { manualMappings: {}, customMods: [] }
  );
  assert.ok(pinnedEval);
  const upgradeLink = buildUpgradePlus10TradeUrl(
    presetWithModifiers,
    pinnedEval,
    starterDb,
    { manualMappings: {}, customMods: [], league: 'Standard' }
  );
  assert.ok(upgradeLink);
  const upgradeAndGroup = upgradeLink.payload.query.stats.find((g) => g.type === 'and');
  assert.ok(
    upgradeAndGroup?.filters.some(
      (f) => f.id === 'pseudo.pseudo_number_of_affix_mods' && f.value?.min === 4 && f.value?.max === 5
    ),
    'Upgrade +10% Trade URL must preserve Modifiers Min/Max'
  );
});

test('v1.036 Pareto Sweep Engine: exact 5 disjoint bands, 49% H / 80% W catch, integer vs DPS disjoint max, Dual-Defence Both, slider extremes, 60/40 & 70/30 weights', () => {
  // 1. Canonical Sanity Check: T=50%, 50/50, step=10%, floor=30% on 1000 AR / 500 W.Sum
  const arBands = generateParetoBands({
    hybridTargetPct: 50,
    holisticWeightPct: 50,
    stepPct: 10,
    floorPct: 30,
    holisticMax: 1000,
    weightedMax: 500,
    isDualDefenceBoth: false,
    isWeaponDps: false,
    equipField: 'ar',
  });
  assert.equal(arBands.length, 5);
  assert.deepEqual(
    arBands.map((b) => ({
      i: b.index,
      hMin: b.holisticPctMin,
      hMax: b.holisticPctMax,
      wMin: b.weightedPctMin,
      vMin: b.holisticValMin,
      vMax: b.holisticValMax,
      wT: b.weightedThreshold,
    })),
    [
      { i: 1, hMin: 70, hMax: null, wMin: 30, vMin: 700, vMax: null, wT: 150 },
      { i: 2, hMin: 60, hMax: 70, wMin: 40, vMin: 600, vMax: 699, wT: 200 },
      { i: 3, hMin: 50, hMax: 60, wMin: 50, vMin: 500, vMax: 599, wT: 250 },
      { i: 4, hMin: 40, hMax: 50, wMin: 60, vMin: 400, vMax: 499, wT: 300 },
      { i: 5, hMin: 30, hMax: 40, wMin: 70, vMin: 300, vMax: 399, wT: 350 },
    ]
  );

  // Verify 49% Holistic (490 AR) / 80% Mods (400 W.Sum) falls strictly inside Band 4 with zero overlap against Band 3
  const itemAr = 490;
  const itemW = 400;
  const matchingBands = arBands.filter((b) => {
    const arOk =
      (b.holisticValMin === null || itemAr >= b.holisticValMin) &&
      (b.holisticValMax === null || itemAr <= b.holisticValMax);
    const wOk = b.weightedThreshold === null || itemW >= b.weightedThreshold;
    return arOk && wOk;
  });
  assert.equal(matchingBands.length, 1);
  assert.equal(matchingBands[0].index, 4);
  assert.equal(arBands.every((b) => b.overlapPossible === false), true);

  // 2. Weapon DPS strictly disjoint decimal max = prevMin - 0.1
  const dpsBands = generateParetoBands({
    hybridTargetPct: 50,
    holisticWeightPct: 50,
    stepPct: 10,
    floorPct: 30,
    holisticMax: 1240,
    weightedMax: 470,
    isDualDefenceBoth: false,
    isWeaponDps: true,
    equipField: 'pdps',
  });
  assert.equal(dpsBands.length, 5);
  assert.equal(dpsBands[0].holisticValMin, 868);
  assert.equal(dpsBands[0].holisticValMax, null);
  assert.equal(dpsBands[1].holisticValMin, 744);
  assert.equal(dpsBands[1].holisticValMax, 867.9);
  assert.equal(dpsBands[2].holisticValMin, 620);
  assert.equal(dpsBands[2].holisticValMax, 743.9);
  assert.equal(dpsBands[3].holisticValMax, 619.9);
  assert.equal(dpsBands[4].holisticValMax, 495.9);

  // 3. Dual-Defence `Both` omits upper max & sets overlapPossible = true
  const bothBands = generateParetoBands({
    hybridTargetPct: 50,
    holisticWeightPct: 50,
    stepPct: 10,
    floorPct: 30,
    holisticMax: { primaryMax: 1000, secondaryMax: 600, primaryField: 'ar', secondaryField: 'ev' },
    weightedMax: 400,
    isDualDefenceBoth: true,
    isWeaponDps: false,
  });
  assert.equal(bothBands.length, 5);
  for (const b of bothBands) {
    assert.equal(b.holisticValMax, null);
    assert.equal(b.overlapPossible, true);
    assert.equal(b.equipField, 'ar');
    assert.equal(b.secondaryEquipField, 'ev');
    assert.ok(b.secondaryHolisticValMin !== null && b.secondaryHolisticValMin > 0);
  }
  assert.equal(bothBands[0].holisticValMin, 700);
  assert.equal(bothBands[0].secondaryHolisticValMin, 420);

  // 4. Slider Extreme 1 (w_H === 100): collapses to 1 Holistic-only band (W.Sum unconstrained)
  const holisticOnly = generateParetoBands({
    hybridTargetPct: 65,
    holisticWeightPct: 100,
    stepPct: 10,
    floorPct: 30,
    holisticMax: 1200,
    weightedMax: 500,
    isDualDefenceBoth: false,
    isWeaponDps: true,
    equipField: 'pdps',
  });
  assert.equal(holisticOnly.length, 1);
  assert.equal(holisticOnly[0].isHolisticOnly, true);
  assert.equal(holisticOnly[0].isModsOnly, false);
  assert.equal(holisticOnly[0].holisticPctMin, 65);
  assert.equal(holisticOnly[0].holisticValMin, 780);
  assert.equal(holisticOnly[0].holisticValMax, null);
  assert.equal(holisticOnly[0].weightedPctMin, null);
  assert.equal(holisticOnly[0].weightedThreshold, null);

  // 5. Slider Extreme 2 (w_H === 0): collapses to 1 Mods-only band (Holistic unconstrained)
  const modsOnly = generateParetoBands({
    hybridTargetPct: 65,
    holisticWeightPct: 0,
    stepPct: 10,
    floorPct: 30,
    holisticMax: 1200,
    weightedMax: 500,
    isDualDefenceBoth: false,
    isWeaponDps: true,
    equipField: 'pdps',
  });
  assert.equal(modsOnly.length, 1);
  assert.equal(modsOnly[0].isModsOnly, true);
  assert.equal(modsOnly[0].isHolisticOnly, false);
  assert.equal(modsOnly[0].holisticPctMin, null);
  assert.equal(modsOnly[0].holisticValMin, null);
  assert.equal(modsOnly[0].weightedPctMin, 65);
  assert.equal(modsOnly[0].weightedThreshold, 325);

  // 6. Weighted balance 60/40 and 70/30 shift hMax & W% thresholds accurately
  const bands6040 = generateParetoBands({
    hybridTargetPct: 50,
    holisticWeightPct: 60,
    stepPct: 10,
    floorPct: 30,
    holisticMax: 1000,
    weightedMax: 500,
    isDualDefenceBoth: false,
    isWeaponDps: false,
    equipField: 'ar',
  });
  // hMax = floor((50 - 0.4 * 30) / 0.6) = floor(63.333) = 63; hMin = max(30, ceil((50 - 40)/0.6)) = 30
  assert.equal(bands6040[0].holisticPctMin, 63);
  assert.equal(bands6040[bands6040.length - 1].holisticPctMin, 30);
  // At h=30: W% = (50 - 0.6 * 30) / 0.4 = 32 / 0.4 = 80%
  assert.equal(bands6040[bands6040.length - 1].weightedPctMin, 80);

  const bands7030 = generateParetoBands({
    hybridTargetPct: 50,
    holisticWeightPct: 70,
    stepPct: 10,
    floorPct: 30,
    holisticMax: 1000,
    weightedMax: 500,
    isDualDefenceBoth: false,
    isWeaponDps: false,
    equipField: 'ar',
  });
  // hMax = floor((50 - 0.3 * 30) / 0.7) = floor(58.57) = 58; at h=30: W% = (50 - 21)/0.3 = 96.7%
  assert.equal(bands7030[0].holisticPctMin, 58);
  assert.equal(bands7030[bands7030.length - 1].holisticPctMin, 30);
  assert.equal(bands7030[bands7030.length - 1].weightedPctMin, 96.7);

  // 7. Edge case: floorPct > hybridTargetPct clamps effectiveFloor = hybridTargetPct so bands are never empty
  const highFloorBands = generateParetoBands({
    hybridTargetPct: 25,
    holisticWeightPct: 50,
    stepPct: 10,
    floorPct: 60,
    holisticMax: 1000,
    weightedMax: 500,
    isDualDefenceBoth: false,
    isWeaponDps: false,
    equipField: 'ar',
  });
  assert.equal(highFloorBands.length, 1);
  assert.equal(highFloorBands[0].holisticPctMin, 25);
  assert.equal(highFloorBands[0].weightedPctMin, 25);
});

test('v1.036 Trade payload Pareto override (min + max + sort), global Enter shortcut guards, and preset/JSON/Share persistence', () => {
  const starterDb = createStarterDatabase();
  const bowCategory = POE2_CATEGORIES.find((c) => c.id === 'weapon.bow')!;
  const chestCategory = POE2_CATEGORIES.find((c) => c.id === 'armour.chest')!;

  const dpsBands = generateParetoBands({
    hybridTargetPct: 50,
    holisticWeightPct: 50,
    stepPct: 10,
    floorPct: 30,
    holisticMax: 1240,
    weightedMax: 470,
    isDualDefenceBoth: false,
    isWeaponDps: true,
    equipField: 'pdps',
  });

  // 1. Non-top Pareto band emits both `min` and disjoint `max` on `pdps`, band `weightedThreshold`, and `statgroup.0: desc` sort
  const band2Payload = buildTradePayload({
    category: bowCategory,
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 1.5 }],
    minWeightSum: 399, // overridden by band2.weightedThreshold (188)
    filters: { ...DEFAULT_QUICK_FILTERS, minPdps: '900', sort: 'price_asc' },
    paretoBandOverride: dpsBands[1],
  });
  assert.deepEqual(band2Payload.query.filters.equipment_filters?.filters.pdps, {
    min: 744,
    max: 867.9,
  });
  assert.equal(band2Payload.query.stats[0].value?.min, 188);
  assert.deepEqual(band2Payload.sort, { 'statgroup.0': 'desc' });

  // 2. Holistic-only band (w_H === 100) omits weight.value.min and sorts by active Holistic metric (`pdps: desc`)
  const holisticOnlyBand = generateParetoBands({
    hybridTargetPct: 70,
    holisticWeightPct: 100,
    stepPct: 10,
    floorPct: 30,
    holisticMax: 1240,
    weightedMax: 470,
    isDualDefenceBoth: false,
    isWeaponDps: true,
    equipField: 'pdps',
  })[0];
  const holisticOnlyPayload = buildTradePayload({
    category: bowCategory,
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 1.5 }],
    minWeightSum: 399,
    filters: { ...DEFAULT_QUICK_FILTERS, sort: 'weight_desc' },
    paretoBandOverride: holisticOnlyBand,
  });
  assert.deepEqual(holisticOnlyPayload.query.filters.equipment_filters?.filters.pdps, {
    min: 868,
  });
  assert.equal(holisticOnlyPayload.query.stats[0].value, undefined);
  assert.deepEqual(holisticOnlyPayload.sort, { pdps: 'desc' });

  // 3. Mods-only band (w_H === 0) clears Holistic equipment filter and sorts by Weighted Sum Desc
  const modsOnlyBand = generateParetoBands({
    hybridTargetPct: 60,
    holisticWeightPct: 0,
    stepPct: 10,
    floorPct: 30,
    holisticMax: 1240,
    weightedMax: 500,
    isDualDefenceBoth: false,
    isWeaponDps: true,
    equipField: 'pdps',
  })[0];
  const modsOnlyPayload = buildTradePayload({
    category: bowCategory,
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 1.5 }],
    minWeightSum: 100,
    filters: { ...DEFAULT_QUICK_FILTERS, minPdps: '800', sort: 'pdps_desc' },
    paretoBandOverride: modsOnlyBand,
  });
  assert.equal(modsOnlyPayload.query.filters.equipment_filters?.filters.pdps, undefined);
  assert.equal(modsOnlyPayload.query.stats[0].value?.min, 300);
  assert.deepEqual(modsOnlyPayload.sort, { 'statgroup.0': 'desc' });

  // 4. Dual-Defence `Both` emits `ar` + `ev` mins with NO upper max
  const bothBand = generateParetoBands({
    hybridTargetPct: 50,
    holisticWeightPct: 50,
    stepPct: 10,
    floorPct: 30,
    holisticMax: { primaryMax: 1000, secondaryMax: 600, primaryField: 'ar', secondaryField: 'ev' },
    weightedMax: 400,
    isDualDefenceBoth: true,
    isWeaponDps: false,
  })[2];
  const bothPayload = buildTradePayload({
    category: chestCategory,
    weightedFilters: [{ statId: 'explicit.stat_3299347043', weight: 1.5 }],
    minWeightSum: 100,
    filters: { ...DEFAULT_QUICK_FILTERS },
    paretoBandOverride: bothBand,
  });
  assert.deepEqual(bothPayload.query.filters.equipment_filters?.filters.ar, { min: 500 });
  assert.deepEqual(bothPayload.query.filters.equipment_filters?.filters.ev, { min: 300 });
  assert.equal(bothPayload.query.stats[0].value?.min, 200);

  // 5. sanitizeTradePayload drops impossible equipment min > max
  const corruptedEquip = sanitizeTradePayload({
    ...band2Payload,
    query: {
      ...band2Payload.query,
      filters: {
        ...band2Payload.query.filters,
        equipment_filters: { filters: { pdps: { min: 900, max: 500 } } },
      },
    },
  });
  assert.deepEqual(corruptedEquip.query.filters.equipment_filters?.filters.pdps, { min: 900 });

  // 6. Global Enter shortcut safety guards
  const baseEnter = {
    key: 'Enter',
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    repeat: false,
    hasOpenModal: false,
    itemMode: 'rare' as const,
    activeTagName: 'BODY',
    activeIsContentEditable: false,
    activeIsFocusVisibleInteractive: false,
  };
  assert.equal(shouldTriggerGlobalEnterSearch(baseEnter), true);
  assert.equal(shouldTriggerGlobalEnterSearch({ ...baseEnter, itemMode: 'unique' }), true);
  assert.equal(shouldTriggerGlobalEnterSearch({ ...baseEnter, itemMode: 'meta' }), false);
  assert.equal(shouldTriggerGlobalEnterSearch({ ...baseEnter, hasOpenModal: true }), false);
  assert.equal(shouldTriggerGlobalEnterSearch({ ...baseEnter, repeat: true }), false);
  assert.equal(shouldTriggerGlobalEnterSearch({ ...baseEnter, ctrlKey: true }), false);
  assert.equal(shouldTriggerGlobalEnterSearch({ ...baseEnter, shiftKey: true }), false);
  assert.equal(shouldTriggerGlobalEnterSearch({ ...baseEnter, activeTagName: 'INPUT' }), false);
  assert.equal(shouldTriggerGlobalEnterSearch({ ...baseEnter, activeTagName: 'TEXTAREA' }), false);
  assert.equal(shouldTriggerGlobalEnterSearch({ ...baseEnter, activeTagName: 'SELECT' }), false);
  assert.equal(
    shouldTriggerGlobalEnterSearch({ ...baseEnter, activeIsContentEditable: true }),
    false
  );
  // Keyboard-focused button (:focus-visible) is ignored; mouse-clicked non-focus-visible button allows Enter
  assert.equal(
    shouldTriggerGlobalEnterSearch({
      ...baseEnter,
      activeTagName: 'BUTTON',
      activeIsFocusVisibleInteractive: true,
    }),
    false
  );
  assert.equal(
    shouldTriggerGlobalEnterSearch({
      ...baseEnter,
      activeTagName: 'BUTTON',
      activeIsFocusVisibleInteractive: false,
    }),
    true
  );
  // Input that blurred synchronously inside React onKeyDown before bubbling to window
  assert.equal(
    shouldTriggerGlobalEnterSearch({
      ...baseEnter,
      activeTagName: 'BODY',
      targetTagName: 'INPUT',
    }),
    false
  );
  assert.equal(
    shouldTriggerGlobalEnterSearch({
      ...baseEnter,
      defaultPrevented: true,
    }),
    false
  );

  // 7. Preset persistence, JSON backup round-trip, legacy default, and Share Setup (#s=...) round-trip
  assert.deepEqual(normalizeParetoSweepState(undefined), DEFAULT_PARETO_SWEEP_STATE);
  const presetWithPareto = {
    ...createExampleBootsPreset(),
    id: 'preset-v1036-pareto',
    holisticTarget: { ...DEFAULT_HOLISTIC_TARGET, mode: 'es' as const },
    paretoSweep: {
      enabled: true,
      hybridTargetPct: 55,
      holisticWeightPct: 60,
      stepPct: 5 as const,
      floorPct: 25,
    },
  };
  const backup = createBackupPayload([], [presetWithPareto], {});
  const parsedBackup = parseBackupJson(JSON.stringify(backup));
  assert.deepEqual(parsedBackup.presets[0].paretoSweep, {
    enabled: true,
    hybridTargetPct: 55,
    holisticWeightPct: 60,
    stepPct: 5,
    floorPct: 25,
  });

  // Legacy preset without paretoSweep stays clean & defaults to enabled: false on load
  const legacyPreset = createExampleBootsPreset();
  const parsedLegacyBackup = parseBackupJson(JSON.stringify(createBackupPayload([], [legacyPreset], {})));
  assert.equal(parsedLegacyBackup.presets[0].paretoSweep, undefined);
  assert.equal(normalizeParetoSweepState(parsedLegacyBackup.presets[0].paretoSweep).enabled, false);

  // Share Setup round-trip for paretoSweep
  const chestMods = starterDb.modsByCategory['armour.chest'] ?? [];
  const encodedShare = encodeSharedSetupToHash({
    itemMode: 'rare',
    categoryId: 'armour.chest',
    defenseSubtype: 'str',
    baseType: '',
    maxIlvl: 82,
    selectedMods: [],
    categoryModById: new Map(chestMods.map((m) => [m.id, m])),
    manualMappings: {},
    threshold: DEFAULT_THRESHOLD_SETTINGS,
    filters: DEFAULT_QUICK_FILTERS,
    holisticTarget: { ...DEFAULT_HOLISTIC_TARGET, mode: 'ar' },
    paretoSweep: {
      enabled: true,
      hybridTargetPct: 55,
      holisticWeightPct: 65,
      stepPct: 15,
      floorPct: 20,
    },
  });
  const decodedShare = decodeSharedSetupFromHash(encodedShare);
  assert.ok(decodedShare);
  assert.deepEqual(decodedShare.paretoSweep, {
    enabled: true,
    hybridTargetPct: 55,
    holisticWeightPct: 65,
    stepPct: 15,
    floorPct: 20,
  });
});

test('v1.037 Trade Overlay Context (#ew=): UTF-8 Base64URL, Rare/Dual/Pareto/Unique builders, appendTradeOverlayHash & Saved Preset isolation', () => {
  // 1. UTF-8 Base64URL round-trip with Polish diacritics & middle dots
  const polishLabel = 'Body Armour · 1367+ EV · łóś';
  const polishCtx: TradeOverlayContext = {
    v: 1,
    m: 'r',
    n: polishLabel,
    wMax: 470.44,
    hm: 'ev',
    hMax: 1367.26,
    hw: 50,
  };
  const encodedPolish = encodeTradeOverlayContext(polishCtx);
  assert.ok(/^[A-Za-z0-9_-]+$/.test(encodedPolish), 'must use strict Base64URL alphabet without padding');
  assert.equal(encodedPolish.includes('='), false);
  assert.equal(encodedPolish.includes('+'), false);
  assert.equal(encodedPolish.includes('/'), false);
  const decodedPolish = decodeTradeOverlayContext(encodedPolish);
  assert.deepEqual(decodedPolish, {
    v: 1,
    m: 'r',
    n: polishLabel,
    wMax: 470.4,
    hm: 'ev',
    hMax: 1367.3,
    hw: 50,
  });
  // Also supports decoding with leading #ew= or ew=
  assert.deepEqual(decodeTradeOverlayContext(`#ew=${encodedPolish}`), decodedPolish);
  assert.equal(decodeTradeOverlayContext('not valid base64!!'), null);

  // Label trimming to max 36 chars
  const longLabelCtx = decodeTradeOverlayContext(
    encodeTradeOverlayContext({
      v: 1,
      m: 'r',
      n: '1234567890123456789012345678901234567890-EXTRA',
      wMax: 200,
      hw: 50,
    })
  );
  assert.equal(longLabelCtx?.n?.length, 36);

  // 2. Rare / Craft single Holistic (ev, pdps), Dual Holistic Both (ev_es, ar_ev, ar_es), Pareto extremes & Holistic Off
  const mkHolistic = (
    mode: HolisticCalculationResult['mode'],
    stats: Array<{ key: 'ar' | 'ev' | 'es' | 'pdps' | 'edps' | 'dps'; maxCeiling: number }>
  ): HolisticCalculationResult => ({
    isSupported: true,
    kind: mode === 'pdps' || mode === 'edps' || mode === 'dps' ? 'weapon' : 'defence',
    isActive: mode !== 'off',
    mode,
    availableModes: [],
    referenceBaseName: 'Test Base',
    isExplicitBase: false,
    budget: {
      hardPre: 0,
      softPre: 0,
      autoPrefixBudget: 3,
      effectivePrefixBudget: 3,
      hardSuf: 0,
      autoAsBudget: 1,
      effectiveAsBudget: 1,
    },
    stats: stats.map((s) => ({
      key: s.key,
      shortLabel: s.key.toUpperCase(),
      filterField: 'minArmour',
      maxCeiling: s.maxCeiling,
      targetFloor: Math.round(s.maxCeiling * 0.7),
    })),
    rollQualityLabel: '≈ T2',
    rollQualityPct: 70,
    localModIds: new Set<string>(),
    overlappingSelectedModIds: [],
    equipmentOverrides: {},
  });

  // 2a. Single EV (normal mode -> hw = 50)
  const rareEv = buildRareTradeOverlayContext({
    label: 'Endgame Gloves',
    weightedMax: 300,
    holisticResult: mkHolistic('ev', [{ key: 'ev', maxCeiling: 841.4 }]),
    paretoSweep: { ...DEFAULT_PARETO_SWEEP_STATE, enabled: false, holisticWeightPct: 70 },
  });
  assert.deepEqual(rareEv, {
    v: 1,
    m: 'r',
    n: 'Endgame Gloves',
    wMax: 300,
    hm: 'ev',
    hMax: 841.4,
    hw: 50,
  });

  // 2b. Single pDPS (normal mode -> hw = 50)
  const rarePdps = buildRareTradeOverlayContext({
    label: 'Voltaic Trap',
    weightedMax: 420.55,
    holisticResult: mkHolistic('pdps', [{ key: 'pdps', maxCeiling: 712.84 }]),
  });
  assert.deepEqual(rarePdps, {
    v: 1,
    m: 'r',
    n: 'Voltaic Trap',
    wMax: 420.6,
    hm: 'pdps',
    hMax: 712.8,
    hw: 50,
  });

  // 2c. Dual Holistic Both (`ev_es` with exact order hMax = EV, hMax2 = ES even if stats array order differs)
  const rareDualEvEs = buildRareTradeOverlayContext({
    label: 'Hybrid Chest',
    weightedMax: 350,
    holisticResult: mkHolistic('both', [
      { key: 'es', maxCeiling: 410.2 },
      { key: 'ev', maxCeiling: 1280.6 },
    ]),
  });
  assert.deepEqual(rareDualEvEs, {
    v: 1,
    m: 'r',
    n: 'Hybrid Chest',
    wMax: 350,
    hm: 'ev_es',
    hMax: 1280.6,
    hMax2: 410.2,
    hw: 50,
  });

  // 2d. Pareto Sweep: hw = 60, hw = 100 (omits wMax), hw = 0 (omits hm/hMax/hMax2)
  const pareto60 = buildRareTradeOverlayContext({
    label: 'Chest Pareto',
    weightedMax: 470,
    holisticResult: mkHolistic('ev', [{ key: 'ev', maxCeiling: 1950 }]),
    paretoSweep: { ...DEFAULT_PARETO_SWEEP_STATE, enabled: true, holisticWeightPct: 60 },
  });
  assert.deepEqual(pareto60, {
    v: 1,
    m: 'r',
    n: 'Chest Pareto',
    wMax: 470,
    hm: 'ev',
    hMax: 1950,
    hw: 60,
  });

  const pareto100 = buildRareTradeOverlayContext({
    label: 'Chest 100H',
    weightedMax: 470,
    holisticResult: mkHolistic('ev', [{ key: 'ev', maxCeiling: 1950 }]),
    paretoSweep: { ...DEFAULT_PARETO_SWEEP_STATE, enabled: true, holisticWeightPct: 100 },
  });
  assert.deepEqual(pareto100, {
    v: 1,
    m: 'r',
    n: 'Chest 100H',
    hm: 'ev',
    hMax: 1950,
    hw: 100,
  });
  assert.equal('wMax' in (pareto100 ?? {}), false);

  const pareto0 = buildRareTradeOverlayContext({
    label: 'Chest 0H',
    weightedMax: 470,
    holisticResult: mkHolistic('ev', [{ key: 'ev', maxCeiling: 1950 }]),
    paretoSweep: { ...DEFAULT_PARETO_SWEEP_STATE, enabled: true, holisticWeightPct: 0 },
  });
  assert.deepEqual(pareto0, {
    v: 1,
    m: 'r',
    n: 'Chest 0H',
    wMax: 470,
    hw: 0,
  });
  assert.equal('hm' in (pareto0 ?? {}), false);
  assert.equal('hMax' in (pareto0 ?? {}), false);

  // 2e. Holistic Off -> hw = 50, hm omitted
  const holisticOff = buildRareTradeOverlayContext({
    label: 'Ring',
    weightedMax: 520,
    holisticResult: null,
    paretoSweep: { ...DEFAULT_PARETO_SWEEP_STATE, enabled: true, holisticWeightPct: 80 },
  });
  assert.deepEqual(holisticOff, {
    v: 1,
    m: 'r',
    n: 'Ring',
    wMax: 520,
    hw: 50,
  });

  // 2f. Neither wMax nor Holistic -> null
  assert.equal(
    buildRareTradeOverlayContext({ label: 'Empty', weightedMax: 0, holisticResult: null }),
    null
  );

  // 3. Unique mode (`m: "u"`, `uMin`, `uMax`)
  const uniqueCtx = buildUniqueTradeOverlayContext({
    label: 'Ingenuity',
    uMin: 400,
    uMax: 800,
    weightedStatCount: 2,
  });
  assert.deepEqual(uniqueCtx, {
    v: 1,
    m: 'u',
    n: 'Ingenuity',
    uMin: 400,
    uMax: 800,
    hw: 50,
  });
  assert.equal(
    buildUniqueTradeOverlayContext({ label: 'Empty Unique', uMin: 0, uMax: 0, weightedStatCount: 0 }),
    null
  );

  // 4. appendTradeOverlayHash keeps ?q=... untouched, strips prior #..., and skips empty contexts
  const baseTradeUrl =
    'https://www.pathofexile.com/trade2/search/poe2/Forbidden%20Rites?q=%7B%22query%22%3A%7B%7D%7D';
  const withHash = appendTradeOverlayHash(baseTradeUrl, rareEv);
  assert.ok(withHash.startsWith(`${baseTradeUrl}#ew=`));
  const [urlBeforeHash, hashFragment] = withHash.split('#');
  assert.equal(urlBeforeHash, baseTradeUrl);
  assert.deepEqual(decodeTradeOverlayContext(hashFragment), rareEv);

  // Replaces existing fragment cleanly
  const replacedHash = appendTradeOverlayHash(`${baseTradeUrl}#old=123`, uniqueCtx);
  assert.equal(replacedHash.split('#').length, 2);
  assert.deepEqual(decodeTradeOverlayContext(replacedHash.split('#')[1]), uniqueCtx);

  // Empty/invalid context returns tradeUrl unchanged
  assert.equal(appendTradeOverlayHash(baseTradeUrl, null), baseTradeUrl);
  assert.equal(appendTradeOverlayHash(baseTradeUrl, { v: 1, m: 'r', hw: 50 }), baseTradeUrl);
  assert.equal(
    appendTradeOverlayHash(baseTradeUrl, { v: 1, m: 'u', uMin: 0, uMax: 0, hw: 50 }),
    baseTradeUrl
  );

  // replaceTradeUrlLeague preserves #ew=... intact
  const swappedLeagueUrl = replaceTradeUrlLeague(withHash, 'Standard');
  assert.ok(swappedLeagueUrl.includes('/poe2/Standard?q='));
  assert.deepEqual(decodeTradeOverlayContext(swappedLeagueUrl.split('#')[1]), rareEv);

  // 5. Saved preset resolution & +10% Upgrade compute each preset's own `#ew=...` cleanly
  const starterDb = createStarterDatabase();
  const starterBoots = createExampleBootsPreset('Standard');
  assert.ok(starterBoots.tradeUrl.includes('#ew='), 'Starter preset should include #ew= fragment');

  const presetA = {
    ...starterBoots,
    id: 'preset-a-pareto',
    name: 'Preset A · Boots łóś',
    paretoSweep: {
      enabled: true,
      hybridTargetPct: 50,
      holisticWeightPct: 65,
      stepPct: 10 as const,
      floorPct: 30,
    },
    holisticTarget: { ...DEFAULT_HOLISTIC_TARGET, mode: 'ar' as const },
    defenseSubtype: 'str' as const,
    tradeUrl: baseTradeUrl, // simulate legacy saved preset without #ew=
  };
  const resolvedAUrl = resolveSavedPresetTradeUrl(presetA, 'Forbidden Rites', starterDb);
  assert.ok(resolvedAUrl.includes('/poe2/Forbidden%20Rites?q='));
  assert.ok(resolvedAUrl.includes('#ew='));
  const decodedA = decodeTradeOverlayContext(resolvedAUrl.split('#')[1]);
  assert.ok(decodedA);
  assert.equal(decodedA.m, 'r');
  assert.equal(decodedA.n, 'Preset A · Boots łóś');
  assert.equal(decodedA.hw, 65);
  assert.equal(decodedA.hm, 'ar');
  assert.ok((decodedA.hMax ?? 0) > 0);
  assert.ok((decodedA.wMax ?? 0) > 0);

  // Also verify buildSavedPresetTradeOverlayContext & buildUpgradePlus10TradeUrl attach #ew=
  const directCtxA = buildSavedPresetTradeOverlayContext(presetA, starterDb);
  assert.deepEqual(directCtxA, decodedA);

  const samplePinnedText = [
    'Item Class: Boots',
    'Rarity: Rare',
    'Storm Greaves',
    'Expert Iron Greaves',
    '--------',
    'Armour: 240',
    '--------',
    'Item Level: 82',
    '--------',
    '30% increased Movement Speed',
    '+90 to maximum Life',
    '+30% to Fire Resistance',
  ].join('\n');
  const pinnedEval = evaluatePinnedItemAgainstPreset(samplePinnedText, presetA, starterDb);
  const upgradeResult = buildUpgradePlus10TradeUrl(presetA, pinnedEval, starterDb, {
    league: 'Forbidden Rites',
  });
  assert.ok(upgradeResult.url.includes('#ew='), '+10% Upgrade Trade URL must include #ew= fragment');
  assert.deepEqual(decodeTradeOverlayContext(upgradeResult.url.split('#')[1]), decodedA);
});

test('v1.038 Holistic overlay emission across ALL modes (single/dual defence & weapon DPS) + bundled Tampermonkey userscript & CSS ::after colon-optional parsing', () => {
  const starterDb = createStarterDatabase();
  const glovesMods = starterDb.modsByCategory['armour.gloves'] ?? [];
  const glovesModMap = new Map(glovesMods.map((m) => [m.id, m]));
  const glovesBases = starterDb.basesByCategory?.['armour.gloves'] ?? [];

  // 1a. Real calculateHolisticTarget -> Gloves + DEX + Evasion
  const glovesDexEv = calculateHolisticTarget({
    categoryId: 'armour.gloves',
    defenseSubtype: 'dex',
    selectedBaseType: '',
    maxIlvl: 82,
    maxReqLvl: '',
    state: { ...DEFAULT_HOLISTIC_TARGET, mode: 'ev' },
    categoryBases: glovesBases,
    categoryMods: glovesMods,
    selectedMods: [],
    modMap: glovesModMap,
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 6,
  });
  const ctxGlovesEv = buildTradeOverlayContext({
    mode: 'rare',
    label: 'Gloves',
    weightedMax: 800,
    holisticResult: glovesDexEv,
  });
  assert.ok(ctxGlovesEv);
  assert.equal(ctxGlovesEv.hm, 'ev');
  assert.ok((ctxGlovesEv.hMax ?? 0) > 0);
  assert.equal(ctxGlovesEv.wMax, 800);
  assert.equal(ctxGlovesEv.hw, 50);

  // 1b. Real calculateHolisticTarget -> Gloves + DEX/INT + Both (ev_es)
  const glovesDexIntBoth = calculateHolisticTarget({
    categoryId: 'armour.gloves',
    defenseSubtype: 'dex_int',
    selectedBaseType: '',
    maxIlvl: 82,
    maxReqLvl: '',
    state: { ...DEFAULT_HOLISTIC_TARGET, mode: 'both' },
    categoryBases: glovesBases,
    categoryMods: glovesMods,
    selectedMods: [],
    modMap: glovesModMap,
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 6,
  });
  const ctxGlovesEvEs = buildTradeOverlayContext({
    mode: 'rare',
    label: 'Gloves',
    weightedMax: 800,
    holisticResult: glovesDexIntBoth,
  });
  assert.ok(ctxGlovesEvEs);
  assert.equal(ctxGlovesEvEs.hm, 'ev_es');
  assert.ok((ctxGlovesEvEs.hMax ?? 0) > 0);
  assert.ok((ctxGlovesEvEs.hMax2 ?? 0) > 0);
  assert.equal(ctxGlovesEvEs.wMax, 800);
  assert.equal(ctxGlovesEvEs.hw, 50);

  // 1c. All other single & dual defence modes (AR, ES, STR/DEX -> ar_ev, STR/INT -> ar_es)
  const glovesBasesWithHybrids = [
    ...glovesBases,
    {
      name: 'Expert Gauze Wraps',
      defenseSubtype: 'dex_int' as const,
      dropLevel: 72,
      summary: '90 EV / 32 ES',
      sortPower: 122,
      defences: { evasion: { min: 85, max: 95 }, energyShield: { min: 28, max: 34 } },
    },
    {
      name: 'Expert Burnished Gauntlets',
      defenseSubtype: 'str_int' as const,
      dropLevel: 72,
      summary: '95 AR / 32 ES',
      sortPower: 127,
      defences: { armour: { min: 88, max: 98 }, energyShield: { min: 28, max: 34 } },
    },
  ];

  const defenceCases: Array<{
    subtype: 'str' | 'int' | 'str_dex' | 'str_int' | 'dex_int';
    mode: 'ar' | 'es' | 'both';
    expectedHm: 'ar' | 'es' | 'ar_ev' | 'ar_es' | 'ev_es';
    dual: boolean;
  }> = [
    { subtype: 'str', mode: 'ar', expectedHm: 'ar', dual: false },
    { subtype: 'int', mode: 'es', expectedHm: 'es', dual: false },
    { subtype: 'str_dex', mode: 'both', expectedHm: 'ar_ev', dual: true },
    { subtype: 'str_int', mode: 'both', expectedHm: 'ar_es', dual: true },
    { subtype: 'dex_int', mode: 'both', expectedHm: 'ev_es', dual: true },
  ];
  for (const dc of defenceCases) {
    const hol = calculateHolisticTarget({
      categoryId: 'armour.gloves',
      defenseSubtype: dc.subtype,
      selectedBaseType: '',
      maxIlvl: 82,
      maxReqLvl: '',
      state: { ...DEFAULT_HOLISTIC_TARGET, mode: dc.mode },
      categoryBases: glovesBasesWithHybrids,
      categoryMods: glovesMods,
      selectedMods: [],
      modMap: glovesModMap,
      countGroupMins: {},
      openPrefix: false,
      openSuffix: false,
      targetMatchedMods: 6,
    });
    const ctx = buildTradeOverlayContext({
      mode: 'rare',
      label: 'Gloves',
      weightedMax: 500,
      holisticResult: hol,
    });
    assert.ok(ctx, `Expected overlay context for ${dc.expectedHm}`);
    assert.equal(ctx.hm, dc.expectedHm);
    assert.ok((ctx.hMax ?? 0) > 0);
    if (dc.dual) {
      assert.ok((ctx.hMax2 ?? 0) > 0, `Expected hMax2 > 0 for ${dc.expectedHm}`);
    } else {
      assert.equal(ctx.hMax2, undefined);
    }
  }

  // 1d. Weapon DPS modes: pDPS, eDPS, Total DPS
  const bowMods = starterDb.modsByCategory['weapon.bow'] ?? [];
  const bowModMap = new Map(bowMods.map((m) => [m.id, m]));
  const bowBases = starterDb.basesByCategory?.['weapon.bow'] ?? [];
  for (const wMode of ['pdps', 'edps', 'dps'] as const) {
    const hol = calculateHolisticTarget({
      categoryId: 'weapon.bow',
      defenseSubtype: 'all',
      selectedBaseType: '',
      maxIlvl: 82,
      maxReqLvl: '',
      state: { ...DEFAULT_HOLISTIC_TARGET, mode: wMode },
      categoryBases: bowBases,
      categoryMods: bowMods,
      selectedMods: [],
      modMap: bowModMap,
      countGroupMins: {},
      openPrefix: false,
      openSuffix: false,
      targetMatchedMods: 6,
    });
    const ctx = buildTradeOverlayContext({
      mode: 'rare',
      label: 'Bow',
      weightedMax: 450,
      holisticResult: hol,
    });
    assert.ok(ctx, `Expected overlay context for weapon ${wMode}`);
    assert.equal(ctx.hm, wMode);
    assert.ok((ctx.hMax ?? 0) > 0);
    assert.equal(ctx.hw, 50);
  }

  // 1e. Saved Preset Open Trade URL emits exact hm/hMax/hMax2 for Gloves DEX/INT Both
  const savedGlovesDualPreset = {
    ...createExampleBootsPreset('Standard'),
    id: 'preset-gloves-ev-es',
    name: 'Gloves EV/ES',
    categoryId: 'armour.gloves',
    defenseSubtype: 'dex_int' as const,
    selectedMods: [],
    holisticTarget: { ...DEFAULT_HOLISTIC_TARGET, mode: 'both' as const },
    tradeUrl: 'https://www.pathofexile.com/trade2/search/poe2/Standard?q=%7B%7D',
  };
  const resolvedGlovesUrl = resolveSavedPresetTradeUrl(
    savedGlovesDualPreset,
    'Forbidden Rites',
    starterDb
  );
  const decodedSavedGloves = decodeTradeOverlayContext(resolvedGlovesUrl.split('#')[1] ?? '');
  assert.ok(decodedSavedGloves);
  assert.equal(decodedSavedGloves.hm, 'ev_es');
  assert.ok((decodedSavedGloves.hMax ?? 0) > 0);
  assert.ok((decodedSavedGloves.hMax2 ?? 0) > 0);
  assert.equal(decodedSavedGloves.hw, 50);

  // 2. Bundled Tampermonkey Userscript generator validation + JS syntax check
  const script = buildTradeOverlayUserscript(APP_VERSION);
  assert.ok(script.includes('// ==UserScript=='));
  assert.ok(script.includes('// @name         ExileWeight Trade Overlay'));
  assert.ok(script.includes(`// @version      ${APP_VERSION}`));
  assert.ok(script.includes('// @match        https://www.pathofexile.com/trade2*'));
  assert.ok(script.includes('// @match        https://pathofexile.com/trade2*'));
  assert.ok(script.includes('// @run-at       document-start'));
  assert.ok(script.includes('// @grant        none'));
  assert.ok(script.includes('sessionStorage'));
  assert.ok(script.includes('MutationObserver'));
  assert.ok(script.includes('stat not found'));
  // Validate the generated userscript parses cleanly as valid JS with zero syntax errors
  assert.doesNotThrow(() => new Function(script));

  // 3. Colon-present AND CSS ::after colon-stripped stat extraction verification
  assert.equal(OVERLAY_ELEMENT_STAT_REGEXES.ev.exec('Evasion: 271')?.[1], '271');
  assert.equal(OVERLAY_ELEMENT_STAT_REGEXES.ev.exec('Evasion271')?.[1], '271');
  assert.equal(OVERLAY_ELEMENT_STAT_REGEXES.ev.exec('Evasion Rating226')?.[1], '226');
  assert.equal(OVERLAY_ELEMENT_STAT_REGEXES.es.exec('Energy Shield60')?.[1], '60');
  assert.equal(OVERLAY_ELEMENT_STAT_REGEXES.pdps.exec('Physical DPS: 458.54')?.[1], '458.54');
  assert.equal(OVERLAY_ELEMENT_STAT_REGEXES.pdps.exec('Physical DPS458.54')?.[1], '458.54');

  const parsedDualNoColon = parseOverlayStatsFromText(['Evasion271', 'Energy Shield60']);
  assert.deepEqual(parsedDualNoColon, { ev: 271, es: 60 });

  const parsedPropertyNoColon = parseOverlayStatsFromText([
    'Evasion Rating226',
    'Armour: 1,240',
    'Energy Shield: 84',
  ]);
  assert.deepEqual(parsedPropertyNoColon, { ev: 226, ar: 1240, es: 84 });

  // Weapon container fallback strips Physical/Elemental DPS before standalone DPS
  const parsedWeaponNoTotal = parseOverlayStatsFromText(
    'Physical DPS458.54 Elemental DPS33.33'
  );
  assert.equal(parsedWeaponNoTotal.pdps, 458.54);
  assert.equal(parsedWeaponNoTotal.edps, 33.33);
  assert.equal(parsedWeaponNoTotal.dps, undefined);

  const parsedWeaponWithTotal = parseOverlayStatsFromText(
    'Physical DPS: 458.54 Elemental DPS: 33.33 DPS491.87'
  );
  assert.deepEqual(parsedWeaponWithTotal, { pdps: 458.54, edps: 33.33, dps: 491.87 });
});

test('v1.039 PoE 2 Jewels & Time-Lost Jewels: RePoE pipeline, dynamic 2+2=4 affix caps, base-type tag filtering, global vs (Local) stat audit, Trade payload, clipboard, uniques & overlay', () => {
  assert.equal(APP_VERSION, '1.046');
  assert.equal(CURRENT_REPOE_SCHEMA_VERSION, 15);

  // 1. Category registry & dynamic affix caps
  const jewelCat = POE2_CATEGORIES.find((c) => c.id === 'jewel.standard');
  const timeLostCat = POE2_CATEGORIES.find((c) => c.id === 'jewel.timelost');
  const ringCat = POE2_CATEGORIES.find((c) => c.id === 'accessory.ring');
  assert.ok(jewelCat);
  assert.ok(timeLostCat);
  assert.ok(ringCat);
  assert.equal(jewelCat!.group, 'jewel');
  assert.equal(timeLostCat!.group, 'jewel');
  assert.equal(jewelCat!.tradeCategorySlug, 'jewel');
  assert.equal(timeLostCat!.tradeCategorySlug, 'jewel');
  assert.equal(isJewelCategory(jewelCat), true);
  assert.equal(isJewelCategory(timeLostCat), true);
  assert.equal(isTimeLostJewelCategory(jewelCat), false);
  assert.equal(isTimeLostJewelCategory(timeLostCat), true);
  assert.equal(hasCategoryRequirements(jewelCat), false);
  assert.equal(hasCategoryRequirements(timeLostCat), false);
  assert.equal(hasCategoryRequirements(ringCat), true);
  assert.equal(hasBaseTypeTagFiltering(jewelCat), true);
  assert.equal(hasBaseTypeTagFiltering(timeLostCat), true);
  assert.equal(hasBaseTypeTagFiltering(ringCat), false);
  assert.deepEqual(getCategoryAffixCaps(jewelCat), {
    maxPrefixes: 2,
    maxSuffixes: 2,
    maxExplicitMods: 4,
  });
  assert.deepEqual(getCategoryAffixCaps(timeLostCat), {
    maxPrefixes: 2,
    maxSuffixes: 2,
    maxExplicitMods: 4,
  });
  assert.deepEqual(getCategoryAffixCaps(ringCat), {
    maxPrefixes: 3,
    maxSuffixes: 3,
    maxExplicitMods: 6,
  });

  // 2. RePoE Jewel & Time-Lost Jewel ingestion, split & unique-only base exclusion
  assert.equal(
    isTimeLostJewelRepoeBase('Metadata/Items/Jewels/JewelStrRadius', {
      name: 'Time-Lost Ruby',
      tags: ['jewel', 'strjewel', 'radius_jewel'],
    }),
    true
  );
  assert.equal(
    isTimeLostJewelRepoeBase('Metadata/Items/Jewels/JewelStr', {
      name: 'Ruby',
      tags: ['jewel', 'strjewel'],
    }),
    false
  );
  assert.equal(
    resolveRepoeBaseCategoryId('Metadata/Items/Jewels/JewelDex', {
      item_class: 'Jewel',
      name: 'Emerald',
      tags: ['jewel', 'dexjewel'],
    }),
    'jewel.standard'
  );
  assert.equal(
    resolveRepoeBaseCategoryId('Metadata/Items/Jewels/JewelIntRadius', {
      item_class: 'Jewel',
      name: 'Time-Lost Sapphire',
      tags: ['jewel', 'intjewel', 'radius_jewel'],
    }),
    'jewel.timelost'
  );
  assert.equal(
    checkNormalRareDroppableRepoeBase('Metadata/Items/Jewels/JewelStr', {
      name: 'Ruby',
      item_class: 'Jewel',
      domain: 'jewel',
      release_state: 'released',
      tags: ['jewel', 'strjewel'],
    }).ok,
    true
  );
  assert.equal(
    checkNormalRareDroppableRepoeBase('Metadata/Items/Jewels/JewelTimeless', {
      name: 'Timeless Jewel',
      item_class: 'Jewel',
      domain: 'jewel',
      release_state: 'released',
      tags: ['jewel'],
    }).ok,
    false
  );
  assert.equal(
    checkNormalRareDroppableRepoeBase('Metadata/Items/Jewels/JewelPrismatic', {
      name: 'Prismatic Jewel',
      item_class: 'Jewel',
      domain: 'jewel',
      release_state: 'released',
      tags: ['jewel'],
    }).ok,
    false
  );

  // Full synthetic RePoE parse matching real Patch 1.0 RePoE shape (`domain: 'misc'`, `not_for_sale` on Time-Lost,
  // unique-only `Diamond` / `Time-Lost Diamond` carrying str/dex/int tags, and bare Time-Lost mod text wrapped against Trade stats)
  const rawRepoeBases: Record<string, any> = {
    'Metadata/Items/Jewels/JewelStr': {
      name: 'Ruby',
      item_class: 'Jewel',
      domain: 'misc',
      release_state: 'released',
      drop_level: 1,
      tags: ['jewel', 'strjewel', 'default'],
    },
    'Metadata/Items/Jewels/JewelDex': {
      name: 'Emerald',
      item_class: 'Jewel',
      domain: 'misc',
      release_state: 'released',
      drop_level: 1,
      tags: ['jewel', 'dexjewel', 'default'],
    },
    'Metadata/Items/Jewels/JewelInt': {
      name: 'Sapphire',
      item_class: 'Jewel',
      domain: 'misc',
      release_state: 'released',
      drop_level: 1,
      tags: ['jewel', 'intjewel', 'default'],
    },
    'Metadata/Items/Jewels/JewelDiamondUniqueOnly': {
      name: 'Diamond',
      item_class: 'Jewel',
      domain: 'misc',
      release_state: 'released',
      drop_level: 1,
      tags: ['jewel', 'strjewel', 'dexjewel', 'intjewel', 'default'],
    },
    'Metadata/Items/Jewels/JewelTimeLostDiamondUniqueOnly': {
      name: 'Time-Lost Diamond',
      item_class: 'Jewel',
      domain: 'misc',
      release_state: 'released',
      drop_level: 1,
      tags: ['jewel', 'not_for_sale', 'str_radius_jewel', 'dex_radius_jewel', 'int_radius_jewel', 'radius_jewel', 'default'],
    },
    'Metadata/Items/Jewels/JewelStrRadius': {
      name: 'Time-Lost Ruby',
      item_class: 'Jewel',
      domain: 'misc',
      release_state: 'released',
      drop_level: 1,
      tags: ['jewel', 'not_for_sale', 'radius_jewel', 'str_radius_jewel', 'default'],
    },
    'Metadata/Items/Jewels/JewelDexRadius': {
      name: 'Time-Lost Emerald',
      item_class: 'Jewel',
      domain: 'misc',
      release_state: 'released',
      drop_level: 1,
      tags: ['jewel', 'not_for_sale', 'radius_jewel', 'dex_radius_jewel', 'default'],
    },
  };

  const rawRepoeMods: Record<string, any> = {
    JewelArmourPercent: {
      domain: 'misc',
      generation_type: 'prefix',
      name: 'Armoured',
      required_level: 1,
      groups: ['JewelArmour'],
      text: '(7-15)% increased Armour',
      stats: [{ id: 'physical_damage_reduction_rating_+%', min: 7, max: 15 }],
      spawn_weights: [
        { tag: 'strjewel', weight: 1000 },
        { tag: 'radius_jewel', weight: 0 },
        { tag: 'default', weight: 0 },
      ],
    },
    JewelEvasionPercent: {
      domain: 'misc',
      generation_type: 'prefix',
      name: 'Evasive',
      required_level: 1,
      groups: ['JewelEvasion'],
      text: '(7-15)% increased Evasion Rating',
      stats: [{ id: 'evasion_rating_+%', min: 7, max: 15 }],
      spawn_weights: [
        { tag: 'dexjewel', weight: 1000 },
        { tag: 'radius_jewel', weight: 0 },
        { tag: 'default', weight: 0 },
      ],
    },
    JewelCritChanceGlobal: {
      domain: 'misc',
      generation_type: 'suffix',
      name: 'of Precision',
      required_level: 1,
      groups: ['JewelCritChance'],
      text: '(5-15)% increased Critical Hit Chance',
      stats: [{ id: 'critical_strike_chance_+%', min: 5, max: 15 }],
      spawn_weights: [
        { tag: 'dexjewel', weight: 800 },
        { tag: 'intjewel', weight: 800 },
        { tag: 'radius_jewel', weight: 0 },
        { tag: 'default', weight: 0 },
      ],
    },
    JewelAllElemRes: {
      domain: 'misc',
      generation_type: 'suffix',
      name: 'of the Rainbow',
      required_level: 1,
      groups: ['JewelAllRes'],
      text: '+(5-10)% to all Elemental Resistances',
      stats: [{ id: 'base_resist_all_elements_%', min: 5, max: 10 }],
      spawn_weights: [
        { tag: 'strjewel', weight: 600 },
        { tag: 'dexjewel', weight: 600 },
        { tag: 'intjewel', weight: 600 },
        { tag: 'radius_jewel', weight: 0 },
        { tag: 'default', weight: 0 },
      ],
    },
    JewelRadiusArmour: {
      domain: 'misc',
      generation_type: 'prefix',
      name: 'Armoured',
      required_level: 1,
      groups: ['IncreasedPhysicalDamageReductionRatingPercent'],
      // Real Patch 1.0 RePoE omits the "Small Passive Skills in Radius also grant " wrapper and shares raw stat_id!
      text: '(2-3)% increased Armour',
      stats: [{ id: 'physical_damage_reduction_rating_+%', min: 2, max: 3 }],
      spawn_weights: [
        { tag: 'str_radius_jewel', weight: 1 },
        { tag: 'default', weight: 0 },
      ],
    },
    TimeLostSmallPassiveStr: {
      domain: 'misc',
      generation_type: 'prefix',
      name: 'Timeless',
      required_level: 1,
      groups: ['TimeLostSmallStr'],
      text: 'Small Passive Skills in Radius also grant +(2-4) to Strength',
      stats: [{ id: 'radius_small_passive_str', min: 2, max: 4 }],
      spawn_weights: [
        { tag: 'str_radius_jewel', weight: 1000 },
        { tag: 'default', weight: 0 },
      ],
    },
    TimeLostNotableEffect: {
      domain: 'misc',
      generation_type: 'suffix',
      name: 'of Echoes',
      required_level: 1,
      groups: ['TimeLostNotableEff'],
      text: 'Notable Passive Skills in Radius have (5-15)% increased Effect',
      stats: [{ id: 'radius_notable_effect_%', min: 5, max: 15 }],
      spawn_weights: [
        { tag: 'radius_jewel', weight: 1000 },
        { tag: 'default', weight: 0 },
      ],
    },
  };

  const jewelTradeStats = [
    { id: 'explicit.stat_2375316951', text: '#% increased Critical Hit Chance (Local)', type: 'explicit' as const },
    { id: 'explicit.stat_587431675', text: '#% increased Critical Hit Chance', type: 'explicit' as const },
    { id: 'explicit.stat_1062208444', text: '#% increased Armour (Local)', type: 'explicit' as const },
    { id: 'explicit.stat_2866361420', text: '#% increased Armour', type: 'explicit' as const },
    { id: 'explicit.stat_3858398337', text: 'Small Passive Skills in Radius also grant #% increased Armour', type: 'explicit' as const },
    { id: 'explicit.stat_124859000', text: '#% increased Evasion Rating (Local)', type: 'explicit' as const },
    { id: 'explicit.stat_2106365538', text: '#% increased Evasion Rating', type: 'explicit' as const },
    { id: 'explicit.stat_210067635', text: '#% increased Attack Speed (Local)', type: 'explicit' as const },
    { id: 'explicit.stat_681332047', text: '#% increased Attack Speed', type: 'explicit' as const },
    { id: 'explicit.stat_4253454700', text: '#% increased Block chance (Local)', type: 'explicit' as const },
    { id: 'explicit.stat_2901986750', text: '+#% to all Elemental Resistances', type: 'explicit' as const },
  ];

  const parsedRepoe = parseRepoeToDatabase({
    baseItems: rawRepoeBases,
    mods: rawRepoeMods,
    statTranslations: [],
    tradeStats: jewelTradeStats,
    manualMappings: {},
    repoeBaseUrl: 'test://repoe',
    tradeStatsSource: 'test://stats',
  });
  const parsedStdBases = parsedRepoe.basesByCategory?.['jewel.standard'] ?? [];
  const parsedTlBases = parsedRepoe.basesByCategory?.['jewel.timelost'] ?? [];

  // Unique-only Diamond base with zero craftable mods is pruned cleanly
  assert.deepEqual(
    parsedStdBases.map((b) => b.name).sort(),
    ['Emerald', 'Ruby', 'Sapphire']
  );
  assert.deepEqual(
    parsedTlBases.map((b) => b.name).sort(),
    ['Time-Lost Emerald', 'Time-Lost Ruby']
  );
  assert.ok(parsedStdBases.every((b) => Array.isArray(b.tags) && b.tags.length > 0));

  const parsedStdMods = parsedRepoe.modsByCategory['jewel.standard'] ?? [];
  const parsedTlMods = parsedRepoe.modsByCategory['jewel.timelost'] ?? [];
  const armourMod = parsedStdMods.find((m) => m.text === '#% increased Armour');
  const evasionMod = parsedStdMods.find((m) => m.text === '#% increased Evasion Rating');
  const critMod = parsedStdMods.find((m) => m.text === '#% increased Critical Hit Chance');
  const allResMod = parsedStdMods.find((m) => m.text === '+#% to all Elemental Resistances');
  assert.ok(armourMod);
  assert.ok(evasionMod);
  assert.ok(critMod);
  assert.ok(allResMod);

  // 3. Global vs (Local) Trade Stat ID audit: Jewel mods MUST NEVER bind to (Local) stats!
  assert.equal(armourMod!.tradeStatId, 'explicit.stat_2866361420');
  assert.equal(evasionMod!.tradeStatId, 'explicit.stat_2106365538');
  assert.equal(critMod!.tradeStatId, 'explicit.stat_587431675');
  assert.equal(allResMod!.tradeStatId, 'explicit.stat_2901986750');
  // Even when ONLY a (Local) candidate exists in tradeStats, Jewel mod must NOT bind to it!
  const localOnlyBlock = matchModToTradeStat(
    {
      id: 'jewel::block_local_only_test',
      group: 'JewelBlockTest',
      categoryId: 'jewel.standard',
      text: '#% increased Block chance',
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: false,
      isLocal: false,
      tiers: [{ id: 't1', name: 'T1', tierNumber: 1, requiredLevel: 1, values: [{ min: 5, max: 10 }] }],
    },
    buildStatLookupIndex(jewelTradeStats),
    {}
  );
  assert.equal(localOnlyBlock.statId, undefined);

  // 4. Base-Type RePoE tag filtering & compact base-affinity micro-badges
  assert.equal(isModEligibleForBaseType(armourMod!, 'Ruby', parsedStdBases), true);
  assert.equal(isModEligibleForBaseType(armourMod!, 'Emerald', parsedStdBases), false);
  assert.equal(isModEligibleForBaseType(armourMod!, '', parsedStdBases), true);
  assert.equal(isModEligibleForBaseType(evasionMod!, 'Emerald', parsedStdBases), true);
  assert.equal(isModEligibleForBaseType(evasionMod!, 'Ruby', parsedStdBases), false);
  assert.equal(isModEligibleForBaseType(critMod!, 'Emerald', parsedStdBases), true);
  assert.equal(isModEligibleForBaseType(critMod!, 'Sapphire', parsedStdBases), true);
  assert.equal(isModEligibleForBaseType(critMod!, 'Ruby', parsedStdBases), false);

  assert.deepEqual(getModBaseAffinityBadges(armourMod!, parsedStdBases), ['Ruby']);
  assert.deepEqual(getModBaseAffinityBadges(evasionMod!, parsedStdBases), ['Emerald']);
  assert.deepEqual(getModBaseAffinityBadges(critMod!, parsedStdBases), ['Emerald', 'Sapphire']);
  // Shared across ALL bases in the category -> no cluttered badges
  assert.deepEqual(getModBaseAffinityBadges(allResMod!, parsedStdBases), []);

  // Time-Lost Jewel mods stay strictly separated from standard Jewels & auto-wrap bare RePoE radius mods
  const tlArmourMod = parsedTlMods.find((m) => m.text.includes('increased Armour'));
  assert.ok(tlArmourMod);
  assert.equal(tlArmourMod!.text, 'Small Passive Skills in Radius also grant #% increased Armour');
  assert.equal(tlArmourMod!.tradeStatId, 'explicit.stat_3858398337');
  assert.equal(isModEligibleForBaseType(tlArmourMod!, 'Time-Lost Ruby', parsedTlBases), true);
  assert.equal(isModEligibleForBaseType(tlArmourMod!, 'Time-Lost Emerald', parsedTlBases), false);
  const tlStrMod = parsedTlMods.find((m) => m.text.includes('to Strength'));
  const tlNotableMod = parsedTlMods.find((m) => m.text.includes('Notable Passive Skills'));
  assert.ok(tlStrMod);
  assert.ok(tlNotableMod);
  assert.equal(isModEligibleForBaseType(tlStrMod!, 'Time-Lost Ruby', parsedTlBases), true);
  assert.equal(isModEligibleForBaseType(tlStrMod!, 'Time-Lost Emerald', parsedTlBases), false);
  assert.deepEqual(getModBaseAffinityBadges(tlStrMod!, parsedTlBases), ['Ruby']);
  assert.deepEqual(getModBaseAffinityBadges(tlNotableMod!, parsedTlBases), []);

  // 5. Dynamic 2 Pre + 2 Suf = 4 Top-N Threshold Math
  // 5a. Checking 4 prefixes on a Jewel (target N=4) MUST cap at 2 prefixes = 200 pts (NOT 400 pts!)
  const jewel4Prefixes = calculateWeightedSumThreshold(
    [1, 1, 1, 1],
    { targetMatchedMods: 4, targetPerfectionPct: 100, manualMinOverride: '', isMinCleared: false },
    {
      weightedItems: [
        { multiplier: 1, affixType: 'prefix' },
        { multiplier: 1, affixType: 'prefix' },
        { multiplier: 1, affixType: 'prefix' },
        { multiplier: 1, affixType: 'prefix' },
      ],
      maxPrefixes: 2,
      maxSuffixes: 2,
      maxExplicitMods: 4,
    }
  );
  assert.equal(jewel4Prefixes.effectiveN, 2);
  assert.equal(jewel4Prefixes.maxScoreN, 200);
  assert.equal(jewel4Prefixes.calculatedMin, 200);

  // 5b. Checking 3 prefixes (mults 2.0, 1.5, 1.0) + 2 suffixes (mults 1.2, 0.8) on a Jewel (N=4):
  // Must take top 2 prefixes (200 + 150) + top 2 suffixes (120 + 80) = 550 pts!
  const jewel3Pre2Suf = calculateWeightedSumThreshold(
    [2.0, 1.5, 1.0, 1.2, 0.8],
    { targetMatchedMods: 4, targetPerfectionPct: 80, manualMinOverride: '', isMinCleared: false },
    {
      weightedItems: [
        { multiplier: 2.0, affixType: 'prefix' },
        { multiplier: 1.5, affixType: 'prefix' },
        { multiplier: 1.0, affixType: 'prefix' },
        { multiplier: 1.2, affixType: 'suffix' },
        { multiplier: 0.8, affixType: 'suffix' },
      ],
      maxPrefixes: 2,
      maxSuffixes: 2,
      maxExplicitMods: 4,
    }
  );
  assert.equal(jewel3Pre2Suf.effectiveN, 4);
  assert.equal(jewel3Pre2Suf.maxScoreN, 550);
  assert.equal(jewel3Pre2Suf.calculatedMin, 440);

  // 5c. 6-mod gear keeps 3 Pre + 3 Suf = 6 untouched
  const gear4Prefixes = calculateWeightedSumThreshold(
    [1, 1, 1, 1],
    { targetMatchedMods: 4, targetPerfectionPct: 100, manualMinOverride: '', isMinCleared: false },
    {
      weightedItems: [
        { multiplier: 1, affixType: 'prefix' },
        { multiplier: 1, affixType: 'prefix' },
        { multiplier: 1, affixType: 'prefix' },
        { multiplier: 1, affixType: 'prefix' },
      ],
      maxPrefixes: 3,
      maxSuffixes: 3,
      maxExplicitMods: 6,
    }
  );
  assert.equal(gear4Prefixes.effectiveN, 3);
  assert.equal(gear4Prefixes.maxScoreN, 300);

  // 6. Official PoE 2 Trade JSON payload for Jewels
  const jewelPayload = buildTradePayload({
    category: jewelCat!,
    baseType: 'Emerald',
    weightedFilters: [{ statId: 'explicit.stat_2106365538', weight: 6.667 }],
    minWeightSum: 150,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      openPrefix: true,
      modifiersMax: '3',
      maxReqLvl: '80',
      maxReqStr: '100',
      minSockets: '2',
      minEvasion: '300',
    },
    emptyPrefixStatId: 'pseudo.pseudo_number_of_empty_prefix_mods',
    modifiersStatId: 'pseudo.pseudo_number_of_affix_mods',
  });
  assert.equal(jewelPayload.query.type, 'Emerald');
  assert.equal(jewelPayload.query.filters.type_filters?.filters.category?.option, 'jewel');
  assert.equal(jewelPayload.query.filters.req_filters, undefined);
  assert.equal(jewelPayload.query.filters.equipment_filters, undefined);
  const jewelAndFilters = jewelPayload.query.stats.find((s) => s.type === 'and')?.filters ?? [];
  assert.ok(jewelAndFilters.some((f) => f.id === 'pseudo.pseudo_number_of_empty_prefix_mods'));
  assert.ok(jewelAndFilters.some((f) => f.id === 'pseudo.pseudo_number_of_affix_mods' && f.value?.max === 3));

  // 7. Starter dataset + Clipboard Paste + Pin as Equipped + Uniques + Legacy hydration + Meta-Preset + Overlay
  const starterDb = createStarterDatabase();
  const starterStdMods = starterDb.modsByCategory['jewel.standard'] ?? [];
  const starterTlMods = starterDb.modsByCategory['jewel.timelost'] ?? [];
  assert.ok(starterStdMods.length >= 10);
  assert.ok(starterTlMods.length >= 4);
  assert.equal((starterDb.basesByCategory?.['jewel.standard'] ?? []).length, 3);
  assert.equal((starterDb.basesByCategory?.['jewel.timelost'] ?? []).length, 3);

  // Paste Rare Emerald Jewel (2 Prefixes + 1 Suffix -> 0 open prefix, 1 open suffix, 1 open total)
  const rareEmeraldText = [
    'Item Class: Jewels',
    'Rarity: Rare',
    'Gale Shard',
    'Emerald',
    '--------',
    'Item Level: 81',
    '--------',
    '14% increased Evasion Rating',
    '12% increased Projectile Damage',
    '13% increased Critical Hit Chance',
    '--------',
    'Place into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.',
  ].join('\n');
  assert.equal(looksLikePoe2ItemText(rareEmeraldText), true);
  const parsedEmerald = parsePoe2ItemText(rareEmeraldText, starterDb);
  assert.equal(parsedEmerald.isValid, true);
  assert.equal(parsedEmerald.categoryId, 'jewel.standard');
  assert.equal(parsedEmerald.baseType, 'Emerald');
  assert.equal(parsedEmerald.matchedMods.length, 3);
  assert.equal(parsedEmerald.pseudoTotals.emptyPrefixCount, 0);
  assert.equal(parsedEmerald.pseudoTotals.emptySuffixCount, 1);
  assert.equal(parsedEmerald.pseudoTotals.emptyModCount, 1);
  assert.equal(parsedEmerald.ignoredLines.filter((l) => l.reason === 'unmatched').length, 0);

  // Paste Rare Time-Lost Ruby Jewel (1 Prefix + 1 Suffix -> 1 open prefix, 1 open suffix, 2 open total)
  const rareTimeLostText = [
    'Item Class: Jewels',
    'Rarity: Rare',
    'Echo Core',
    'Time-Lost Ruby',
    '--------',
    'Radius: Large',
    '--------',
    'Item Level: 82',
    '--------',
    'Notable Passive Skills in Radius also grant 14% increased Armour',
    'Small Passive Skills in Radius also grant 3% increased Attack Speed',
    '--------',
    'Place into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.',
  ].join('\n');
  const parsedTimeLost = parsePoe2ItemText(rareTimeLostText, starterDb);
  assert.equal(parsedTimeLost.isValid, true);
  assert.equal(parsedTimeLost.categoryId, 'jewel.timelost');
  assert.equal(parsedTimeLost.baseType, 'Time-Lost Ruby');
  assert.equal(parsedTimeLost.matchedMods.length, 2);
  assert.equal(parsedTimeLost.pseudoTotals.emptyPrefixCount, 1);
  assert.equal(parsedTimeLost.pseudoTotals.emptySuffixCount, 1);
  assert.equal(parsedTimeLost.pseudoTotals.emptyModCount, 2);

  // Build load plan for Emerald caps targetN <= 4 and preserves Emerald base
  const emeraldLoadPlan = buildItemLoadPlan({
    parsed: parsedEmerald,
    fallbackCategoryId: 'jewel.standard',
    fallbackDefenseSubtype: 'all',
    database: starterDb,
    maxIlvl: 82,
    currentThresholdSettings: DEFAULT_THRESHOLD_SETTINGS,
    customMods: [],
    vmaxOverrides: {},
    options: {
      groupResistancesIntoPseudo: false,
      setBaseType: true,
      includeMinSockets: false,
      upgradeMode: 'plus10',
    },
  });
  assert.equal(emeraldLoadPlan.targetCategoryId, 'jewel.standard');
  assert.equal(emeraldLoadPlan.targetBaseType, 'Emerald');
  assert.ok(emeraldLoadPlan.targetN >= 1 && emeraldLoadPlan.targetN <= 4);

  // Pin as Equipped evaluation for a Jewel preset uses 2/2/4 caps cleanly
  const emeraldPreset = {
    ...createExampleBootsPreset('Standard'),
    id: 'preset-emerald-jewel',
    name: 'Emerald Crit/EV',
    categoryId: 'jewel.standard',
    defenseSubtype: 'all' as const,
    baseType: 'Emerald',
    selectedMods: emeraldLoadPlan.selectedMods,
    threshold: {
      targetMatchedMods: 4,
      targetPerfectionPct: 80,
      manualMinOverride: '',
      isMinCleared: false,
    },
    pinnedItem: { rawText: rareEmeraldText, pinnedAt: Date.now() },
  };
  const pinnedJewelEval = evaluatePinnedItemAgainstPreset(
    rareEmeraldText,
    emeraldPreset,
    starterDb
  );
  assert.equal(pinnedJewelEval.isValid, true);
  assert.equal(pinnedJewelEval.hasHolistic, false);
  assert.equal(pinnedJewelEval.weightedMax, 300);
  // (14/20 + 12/18 + 13/15) * 100 = 223.33 / 300 = 74.4%
  assert.ok((pinnedJewelEval.weightedPerfectionPct ?? 0) > 70 && (pinnedJewelEval.weightedPerfectionPct ?? 0) < 80);

  // Starter Unique Jewels map to jewel.standard / jewel.timelost (no other.jewel)
  const theAdorned = (starterDb.uniques ?? []).find((u) => u.name === 'The Adorned');
  const againstDarkness = (starterDb.uniques ?? []).find((u) => u.name === 'Against the Darkness');
  assert.ok(theAdorned);
  assert.ok(againstDarkness);
  assert.equal(theAdorned!.categoryId, 'jewel.standard');
  assert.equal(againstDarkness!.categoryId, 'jewel.timelost');

  // Legacy `other.jewel` preset hydrates seamlessly to `jewel.standard`
  const legacyHydrated = hydrateRarePresetAgainstDb({
    presetName: 'Legacy Jewel',
    categoryId: 'other.jewel',
    defenseSubtype: 'all',
    baseType: '',
    maxIlvl: 82,
    selectedMods: [],
    database: starterDb,
    customMods: [],
  });
  assert.equal(legacyHydrated.categoryId, 'jewel.standard');

  // Meta-Preset default core scope leaves Jewels unchecked by default
  assert.equal(DEFAULT_META_CORE_CATEGORIES.includes('jewel.standard'), false);
  assert.equal(DEFAULT_META_CORE_CATEGORIES.includes('jewel.timelost'), false);

  // Trade Overlay context & userscript fallback host when .itemPopupAdditional is absent (Jewels!)
  const jewelOverlayCtx = buildTradeOverlayContext({
    mode: 'rare',
    label: 'Emerald',
    weightedMax: 300,
    holisticResult: null,
  });
  assert.ok(jewelOverlayCtx);
  assert.equal(jewelOverlayCtx.wMax, 300);
  assert.equal(jewelOverlayCtx.hm, undefined);
  const overlayScript = buildTradeOverlayUserscript(APP_VERSION);
  assert.ok(overlayScript.includes('ew-overlay-fallback-bar'));
  assert.doesNotThrow(() => new Function(overlayScript));
});

test('v1.040: Charm, Life Flask, Mana Flask, Precursor Tablet & Relic — caps, RePoE, Sanctum stats, base-tag filtering, clipboard, uniques & Meta-Preset isolation', () => {
  assert.equal(APP_VERSION, '1.046');

  // 1. Category registry, dynamic affix caps, Trade slugs, requirements/sockets/pseudos/Meta isolation
  const charmCat = POE2_CATEGORIES.find((c) => c.id === 'flask.charm')!;
  const lifeFlaskCat = POE2_CATEGORIES.find((c) => c.id === 'flask.life')!;
  const manaFlaskCat = POE2_CATEGORIES.find((c) => c.id === 'flask.mana')!;
  const tabletCat = POE2_CATEGORIES.find((c) => c.id === 'map.tablet')!;
  const relicCat = POE2_CATEGORIES.find((c) => c.id === 'sanctum.relic')!;

  assert.ok(charmCat && lifeFlaskCat && manaFlaskCat && tabletCat && relicCat);
  assert.equal(charmCat.group, 'flask');
  assert.equal(lifeFlaskCat.group, 'flask');
  assert.equal(manaFlaskCat.group, 'flask');
  assert.equal(tabletCat.group, 'endgame');
  assert.equal(relicCat.group, 'endgame');

  assert.deepEqual(getCategoryAffixCaps(charmCat), { maxPrefixes: 1, maxSuffixes: 1, maxExplicitMods: 2 });
  assert.deepEqual(getCategoryAffixCaps(lifeFlaskCat), { maxPrefixes: 1, maxSuffixes: 1, maxExplicitMods: 2 });
  assert.deepEqual(getCategoryAffixCaps(manaFlaskCat), { maxPrefixes: 1, maxSuffixes: 1, maxExplicitMods: 2 });
  assert.deepEqual(getCategoryAffixCaps(relicCat), { maxPrefixes: 1, maxSuffixes: 1, maxExplicitMods: 2 });
  assert.deepEqual(getCategoryAffixCaps(tabletCat), { maxPrefixes: 2, maxSuffixes: 2, maxExplicitMods: 4 });

  for (const cat of [charmCat, lifeFlaskCat, manaFlaskCat, tabletCat, relicCat]) {
    assert.equal(hasBaseTypeTagFiltering(cat), true, `${cat.id} should enable base-tag filtering`);
    assert.equal(hasCategoryRequirements(cat), false, `${cat.id} should hide Requirements (Max)`);
    assert.equal(isSocketableCategory(cat), false, `${cat.id} should not be socketable`);
    assert.equal(hasCategoryPseudoMods(cat), false, `${cat.id} should disable PSEUDO MODS & Resist Tuner`);
    assert.equal(isCategoryEligibleForMetaPreset(cat), false, `${cat.id} must be excluded from Meta-Preset`);
    assert.equal(isArmourDefenseCategory(cat), false);
    assert.equal(isAttackWeaponCategory(cat), false);
  }

  assert.equal(resolveTradeCategorySlug(charmCat, []), 'flask.charm');
  assert.equal(resolveTradeCategorySlug(lifeFlaskCat, []), 'flask.life');
  assert.equal(resolveTradeCategorySlug(manaFlaskCat, []), 'flask.mana');
  assert.equal(resolveTradeCategorySlug(tabletCat, []), 'map.tablet');
  assert.equal(resolveTradeCategorySlug(relicCat, []), 'sanctum.relic');

  // 2. Dynamic Top-N Theoretical Max strictly enforces 1 Pre + 1 Suf (2-mod) and 2 Pre + 2 Suf (4-mod)
  const threeCharmPrefixes = [
    { multiplier: 1.0, affixType: 'prefix' as const },
    { multiplier: 1.0, affixType: 'prefix' as const },
    { multiplier: 1.0, affixType: 'prefix' as const },
  ];
  assert.equal(
    calculateWeightedSumThreshold(
      [1.0, 1.0, 1.0],
      { targetMatchedMods: 2, targetPerfectionPct: 80, manualMinOverride: '', isMinCleared: false },
      {
        maxPrefixes: 1,
        maxSuffixes: 1,
        maxExplicitMods: 2,
        weightedItems: threeCharmPrefixes,
      }
    ).maxScoreN,
    100
  );
  const onePreOneSuf = [
    { multiplier: 1.0, affixType: 'prefix' as const },
    { multiplier: 1.0, affixType: 'suffix' as const },
  ];
  assert.equal(
    calculateWeightedSumThreshold(
      [1.0, 1.0],
      { targetMatchedMods: 2, targetPerfectionPct: 80, manualMinOverride: '', isMinCleared: false },
      {
        maxPrefixes: 1,
        maxSuffixes: 1,
        maxExplicitMods: 2,
        weightedItems: onePreOneSuf,
      }
    ).maxScoreN,
    200
  );
  const threePreOneSufTablet = [
    { multiplier: 1.0, affixType: 'prefix' as const },
    { multiplier: 1.0, affixType: 'prefix' as const },
    { multiplier: 1.0, affixType: 'prefix' as const },
    { multiplier: 1.0, affixType: 'suffix' as const },
  ];
  assert.equal(
    calculateWeightedSumThreshold(
      [1.0, 1.0, 1.0, 1.0],
      { targetMatchedMods: 4, targetPerfectionPct: 80, manualMinOverride: '', isMinCleared: false },
      {
        maxPrefixes: 2,
        maxSuffixes: 2,
        maxExplicitMods: 4,
        weightedItems: threePreOneSufTablet,
      }
    ).maxScoreN,
    300
  );

  // 3. RePoE ingestion: 5 categories, Anemic Flask excluded, Tablet Breach/Ritual mods stay in `base`,
  //    and Relic `#% increased Movement Speed` maps to `sanctum.stat_*` (NEVER `explicit.stat_*`)
  const synthBaseItems = {
    'Metadata/Items/Flasks/CharmThawing': {
      name: 'Thawing Charm',
      item_class: 'UtilityFlask',
      domain: 'flask',
      release_state: 'released',
      drop_level: 12,
      tags: ['utility_flask', 'flask', 'default'],
    },
    'Metadata/Items/Flasks/LifeUltimate': {
      name: 'Ultimate Life Flask',
      item_class: 'LifeFlask',
      domain: 'flask',
      release_state: 'released',
      drop_level: 60,
      tags: ['life_flask', 'flask', 'default'],
    },
    'Metadata/Items/Flasks/ManaUltimate': {
      name: 'Ultimate Mana Flask',
      item_class: 'ManaFlask',
      domain: 'flask',
      release_state: 'released',
      drop_level: 60,
      tags: ['mana_flask', 'flask', 'default'],
    },
    'Metadata/Items/Flasks/ManaAnemic': {
      name: 'Anemic Flask',
      item_class: 'ManaFlask',
      domain: 'flask',
      release_state: 'released',
      drop_level: 60,
      tags: ['mana_flask', 'flask', 'default'],
    },
    'Metadata/Items/TowerAugmentations/BreachTablet': {
      name: 'Breach Tablet',
      item_class: 'TowerAugmentation',
      domain: 'tablet',
      release_state: 'released',
      drop_level: 65,
      tags: ['breach_tablet', 'tablet', 'default'],
    },
    'Metadata/Items/TowerAugmentations/RitualTablet': {
      name: 'Ritual Tablet',
      item_class: 'TowerAugmentation',
      domain: 'tablet',
      release_state: 'released',
      drop_level: 65,
      tags: ['ritual_tablet', 'tablet', 'default'],
    },
    'Metadata/Items/Relics/UrnRelic': {
      name: 'Urn Relic',
      item_class: 'Relic',
      domain: 'sanctum_relic',
      release_state: 'released',
      drop_level: 1,
      tags: ['small_sanctum_relic', 'sanctum_relic', 'default'],
    },
    'Metadata/Items/Relics/VaseRelic': {
      name: 'Vase Relic',
      item_class: 'Relic',
      domain: 'sanctum_relic',
      release_state: 'released',
      drop_level: 1,
      tags: ['large_sanctum_relic', 'sanctum_relic', 'default'],
    },
  };

  const synthMods = {
    CharmCharges1: {
      domain: 'flask',
      generation_type: 'prefix',
      groups: ['FlaskIncreasedCharges'],
      name: 'Ample',
      required_level: 50,
      spawn_weights: [
        { tag: 'utility_flask', weight: 1000 },
        { tag: 'default', weight: 0 },
      ],
      stats: [{ id: 'local_flask_charges_max_+%', min: 35, max: 50 }],
    },
    LifeFlaskInstant1: {
      domain: 'flask',
      generation_type: 'prefix',
      groups: ['FlaskInstantRecovery'],
      name: 'Seething',
      required_level: 50,
      spawn_weights: [
        { tag: 'life_flask', weight: 1000 },
        { tag: 'default', weight: 0 },
      ],
      stats: [{ id: 'local_flask_instant_recovery_%', min: 50, max: 65 }],
    },
    ManaFlaskGain1: {
      domain: 'flask',
      generation_type: 'suffix',
      groups: ['FlaskChargesGained'],
      name: 'of the Font',
      required_level: 50,
      spawn_weights: [
        { tag: 'mana_flask', weight: 1000 },
        { tag: 'default', weight: 0 },
      ],
      stats: [{ id: 'local_flask_charges_gained_+%', min: 30, max: 40 }],
    },
    TabletBreachDensity1: {
      domain: 'tablet',
      generation_type: 'suffix',
      groups: ['BreachTabletMonsterDensity'],
      name: 'of the Swarm',
      required_level: 1,
      spawn_weights: [
        { tag: 'breach_tablet', weight: 800 },
        { tag: 'default', weight: 0 },
      ],
      stats: [{ id: 'map_breach_density_+%', min: 10, max: 20 }],
    },
    TabletRitualReroll1: {
      domain: 'tablet',
      generation_type: 'suffix',
      groups: ['RitualTabletReroll'],
      name: 'of Devotion',
      required_level: 1,
      spawn_weights: [
        { tag: 'ritual_tablet', weight: 800 },
        { tag: 'default', weight: 0 },
      ],
      stats: [{ id: 'map_ritual_reroll_count', min: 1, max: 1 }],
    },
    RelicMoveSpeed1: {
      domain: 'sanctum_relic',
      generation_type: 'suffix',
      groups: ['RelicMovementSpeed'],
      name: 'of the Wind',
      required_level: 1,
      spawn_weights: [
        { tag: 'sanctum_relic', weight: 600 },
        { tag: 'default', weight: 0 },
      ],
      stats: [{ id: 'sanctum_movement_velocity_+%', min: 6, max: 10 }],
    },
    RelicMerchantChoices1: {
      domain: 'sanctum_relic',
      generation_type: 'suffix',
      groups: ['RelicMerchantChoices'],
      name: 'of the Bazaar',
      required_level: 1,
      spawn_weights: [
        { tag: 'large_sanctum_relic', weight: 500 },
        { tag: 'default', weight: 0 },
      ],
      stats: [{ id: 'sanctum_merchant_extra_choices', min: 2, max: 3 }],
    },
  };

  const synthStatTranslations = [
    {
      ids: ['local_flask_charges_max_+%'],
      English: [{ condition: [{}], format: ['#%'], string: '{0} increased Charges' }],
    },
    {
      ids: ['local_flask_instant_recovery_%'],
      English: [{ condition: [{}], format: ['#%'], string: '{0} of Recovery applied Instantly' }],
    },
    {
      ids: ['local_flask_charges_gained_+%'],
      English: [{ condition: [{}], format: ['#%'], string: '{0} increased Charges gained' }],
    },
    {
      ids: ['map_breach_density_+%'],
      English: [{ condition: [{}], format: ['#%'], string: 'Breaches in your Maps have {0} increased Monster density' }],
    },
    {
      ids: ['map_ritual_reroll_count'],
      English: [{ condition: [{}], format: ['#'], string: 'Ritual Altars in your Maps allow rerolling Favours an additional time' }],
    },
    {
      ids: ['sanctum_movement_velocity_+%'],
      English: [{ condition: [{}], format: ['#%'], string: '{0} increased Movement Speed' }],
    },
    {
      ids: ['sanctum_merchant_extra_choices'],
      English: [{ condition: [{}], format: ['#'], string: 'The Merchant has {0} additional Choices' }],
    },
  ];

  const synthTradeStats: TradeStatEntry[] = [
    { id: 'explicit.stat_1423639565', text: '#% increased Charges', type: 'explicit' },
    { id: 'explicit.stat_3196823591', text: '#% of Recovery applied Instantly', type: 'explicit' },
    { id: 'explicit.stat_1676060246', text: '#% increased Charges gained', type: 'explicit' },
    { id: 'explicit.stat_2162097452', text: 'Breaches in your Maps have #% increased Monster density', type: 'explicit' },
    { id: 'explicit.stat_2508044078', text: 'Ritual Altars in your Maps allow rerolling Favours an additional time', type: 'explicit' },
    // Intentionally include BOTH explicit & sanctum Movement Speed to prove Relic resolves strictly to sanctum.*!
    { id: 'explicit.stat_2250533757', text: '#% increased Movement Speed', type: 'explicit' },
    { id: 'sanctum.stat_1583320325', text: '#% increased Movement Speed', type: 'sanctum' },
    { id: 'sanctum.stat_4057192895', text: 'The Merchant has # additional Choices', type: 'sanctum' },
  ];

  const parsedDb = parseRepoeToDatabase({
    baseItems: synthBaseItems,
    mods: synthMods,
    tradeStats: synthTradeStats,
    statTranslations: synthStatTranslations,
    manualMappings: {},
    repoeBaseUrl: 'https://repoe-fork.github.io/poe2/',
    tradeStatsSource: 'test',
  });

  // Anemic Flask excluded from Mana Flask bases
  const manaBases = (parsedDb.basesByCategory?.['flask.mana'] ?? []).map((b) => b.name);
  assert.equal(manaBases.includes('Ultimate Mana Flask'), true);
  assert.equal(manaBases.includes('Anemic Flask'), false);

  // Breach & Ritual tablet mods remain in `pool: 'base'` and filter cleanly by Base Type
  const tabletMods = parsedDb.modsByCategory['map.tablet'] ?? [];
  const breachMod = tabletMods.find((m) => m.text.includes('Monster density'));
  const ritualMod = tabletMods.find((m) => m.text.includes('rerolling Favours'));
  assert.ok(breachMod && ritualMod);
  assert.equal(breachMod!.pool, 'base');
  assert.equal(ritualMod!.pool, 'base');
  const tabletBases = parsedDb.basesByCategory?.['map.tablet'] ?? [];
  assert.equal(isModEligibleForBaseType(breachMod!, 'Breach Tablet', tabletBases), true);
  assert.equal(isModEligibleForBaseType(breachMod!, 'Ritual Tablet', tabletBases), false);
  assert.equal(isModEligibleForBaseType(ritualMod!, 'Ritual Tablet', tabletBases), true);
  assert.deepEqual(getModBaseAffinityBadges(breachMod!, tabletBases), ['Breach']);
  assert.deepEqual(getModBaseAffinityBadges(ritualMod!, tabletBases), ['Ritual']);

  // Relic Movement Speed resolves strictly to `sanctum.stat_1583320325`, NOT `explicit.stat_2250533757`
  const relicMods = parsedDb.modsByCategory['sanctum.relic'] ?? [];
  const relicMoveMod = relicMods.find((m) => m.text === '#% increased Movement Speed');
  const relicMerchMod = relicMods.find((m) => m.text.includes('Merchant'));
  assert.ok(relicMoveMod && relicMerchMod);
  assert.equal(relicMoveMod!.tradeStatId, 'sanctum.stat_1583320325');
  assert.equal(relicMerchMod!.tradeStatId, 'sanctum.stat_4057192895');
  const relicBases = parsedDb.basesByCategory?.['sanctum.relic'] ?? [];
  assert.equal(isModEligibleForBaseType(relicMerchMod!, 'Urn Relic', relicBases), false);
  assert.equal(isModEligibleForBaseType(relicMerchMod!, 'Vase Relic', relicBases), true);
  assert.deepEqual(getModBaseAffinityBadges(relicMerchMod!, relicBases), ['Vase']);
  assert.deepEqual(getModBaseAffinityBadges(relicMoveMod!, relicBases), []); // rolls on ALL relic shapes

  // 4. PSEUDO MODS disabled cleanly for all 5 categories
  const starterDb = createStarterDatabase();
  const statIndex = getOrBuildStatLookupIndex(starterDb.tradeStats);
  for (const catId of ['flask.charm', 'flask.life', 'flask.mana', 'map.tablet', 'sanctum.relic']) {
    const pseudos = buildAllPseudoMods({
      categoryId: catId,
      categoryMods: starterDb.modsByCategory[catId] ?? [],
      categoryBaseItems: starterDb.basesByCategory?.[catId] ?? [],
      maxIlvl: 82,
      tradeStats: starterDb.tradeStats,
      statIndex,
    });
    assert.equal(pseudos.length, 0, `${catId} should produce 0 pseudo mods`);
  }

  // 5. Trade Payload & #ew=... Overlay Context for Relic & Tablet
  const starterRelicMove = starterDb.modsByCategory['sanctum.relic'].find((m) =>
    m.text.includes('Movement Speed')
  )!;
  const relicPayload = buildTradePayload({
    category: relicCat,
    baseType: 'Vase Relic',
    weightedFilters: [{ statId: starterRelicMove.tradeStatId!, weight: 10.0 }],
    minWeightSum: 80,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      maxReqLvl: '70',
      minSockets: '2',
      minArmour: '500',
    },
    emptyPrefixStatId: starterDb.emptyPrefixStatId,
    emptySuffixStatId: starterDb.emptySuffixStatId,
  });
  assert.equal(relicPayload.query.filters.type_filters.filters.category?.option, 'sanctum.relic');
  assert.equal(relicPayload.query.type, 'Vase Relic');
  assert.equal(relicPayload.query.filters.req_filters, undefined);
  assert.equal(relicPayload.query.filters.equipment_filters, undefined);
  assert.equal(relicPayload.query.stats[0].filters[0].id, 'sanctum.stat_1583320325');

  const relicOverlay = buildTradeOverlayContext({
    mode: 'rare',
    label: 'Vase Relic',
    weightedMax: 200,
    holisticResult: null,
  });
  assert.ok(relicOverlay);
  assert.equal(relicOverlay!.wMax, 200);
  assert.equal(relicOverlay!.hm, undefined);

  // 6. Clipboard parsing + Load Plan + Pin as Equipped for Relic, Tablet (including legacy Precursor Tablet), and Charm
  const pastedRelic = [
    'Item Class: Relics',
    'Rarity: Magic',
    'Enduring Vase Relic of the Bazaar',
    '--------',
    'Item Level: 80',
    '--------',
    '+36% to Honour Resistance',
    'The Merchant has 3 additional Choices',
    '--------',
    'Place this item on the Relic Altar at the start of the Trial of the Sekhemas',
  ].join('\n');

  const parsedRelic = parsePoe2ItemText(pastedRelic, starterDb, []);
  assert.equal(parsedRelic.isValid, true);
  assert.equal(parsedRelic.categoryId, 'sanctum.relic');
  assert.equal(parsedRelic.baseType, 'Vase Relic');
  assert.equal(parsedRelic.matchedMods.length, 2);
  assert.equal(parsedRelic.ignoredLines.filter((l) => l.reason === 'unmatched').length, 0);

  const relicLoadPlan = buildItemLoadPlan({
    parsed: parsedRelic,
    fallbackCategoryId: 'armour.gloves',
    fallbackDefenseSubtype: 'all',
    database: starterDb,
    customMods: [],
    maxIlvl: 82,
    vmaxOverrides: {},
    currentThresholdSettings: {
      targetMatchedMods: 6,
      targetPerfectionPct: 80,
      manualMinOverride: '',
      isMinCleared: false,
    },
    options: {
      groupResistancesIntoPseudo: true,
      setBaseType: true,
      includeMinSockets: false,
      upgradeMode: 'auto',
    },
  });
  assert.equal(relicLoadPlan.targetCategoryId, 'sanctum.relic');
  assert.equal(relicLoadPlan.targetBaseType, 'Vase Relic');
  assert.equal(relicLoadPlan.targetN, 2);
  assert.equal(relicLoadPlan.topNMax, 200);
  assert.equal(relicLoadPlan.holisticPlan.supported, false);

  const pastedTablet = [
    'Item Class: Tablets',
    'Rarity: Rare',
    'Fated Glyph',
    'Breach Precursor Tablet',
    '--------',
    'Uses Remaining: 10',
    '--------',
    'Item Level: 82',
    '--------',
    '8% increased Quantity of Items found in your Maps',
    '20% increased Quantity of Breach Splinters dropped by Breach Monsters in your Maps',
    '--------',
    'Can be used in a personal Map Device to add modifiers to a Map.',
  ].join('\n');
  const parsedTablet = parsePoe2ItemText(pastedTablet, starterDb, []);
  assert.equal(parsedTablet.isValid, true);
  assert.equal(parsedTablet.categoryId, 'map.tablet');
  assert.equal(parsedTablet.baseType, 'Breach Tablet');
  assert.equal(parsedTablet.matchedMods.length, 2);
  assert.equal(parsedTablet.ignoredLines.filter((l) => l.reason === 'unmatched').length, 0);

  const pastedCharm = [
    'Item Class: Charms',
    'Rarity: Magic',
    'Ample Thawing Charm of Persistence',
    '--------',
    'Lasts 3.00 Seconds',
    'Consumes 40 of 80 Charges on use',
    'Currently has 80 Charges',
    'Used when you become Frozen',
    '--------',
    'Item Level: 75',
    '--------',
    '45% increased Charges',
    '30% increased Duration',
    '--------',
    'Can only hold charges while in belt. Refill at Wells or by killing monsters.',
  ].join('\n');
  const parsedCharm = parsePoe2ItemText(pastedCharm, starterDb, []);
  assert.equal(parsedCharm.isValid, true);
  assert.equal(parsedCharm.categoryId, 'flask.charm');
  assert.equal(parsedCharm.baseType, 'Thawing Charm');
  assert.equal(parsedCharm.matchedMods.length, 2);
  assert.equal(parsedCharm.ignoredLines.filter((l) => l.reason === 'unmatched').length, 0);

  // 7. Starter Uniques & Unique Relic `sanctum.*` Trade Stat resolution
  const olroth = (starterDb.uniques ?? []).find((u) => u.name === "Olroth's Resolve");
  const maelstrom = (starterDb.uniques ?? []).find((u) => u.name === 'Melting Maelstrom');
  const arakaali = (starterDb.uniques ?? []).find((u) => u.name === "Arakaali's Gift");
  const lastFlame = (starterDb.uniques ?? []).find((u) => u.name === 'The Last Flame');
  assert.ok(olroth && maelstrom && arakaali && lastFlame);
  assert.equal(olroth!.categoryId, 'flask.life');
  assert.equal(maelstrom!.categoryId, 'flask.mana');
  assert.equal(arakaali!.categoryId, 'flask.charm');
  assert.equal(lastFlame!.categoryId, 'sanctum.relic');

  const lastFlameMoveLine = getActiveUniqueLines(lastFlame!, 1).rollableExplicits.find((l) =>
    l.normalizedTemplate.includes('Movement Speed')
  )!;
  assert.ok(lastFlameMoveLine);
  const resolvedUniqueRelicMove = resolveUniqueStatTradeId(
    lastFlameMoveLine,
    'sanctum.relic',
    new Map(),
    statIndex,
    {}
  );
  assert.equal(resolvedUniqueRelicMove.statId, 'sanctum.stat_1583320325');

  // 8. Meta-Preset Isolation — 5 new categories are strictly excluded everywhere in Meta-Preset
  const pollutedMeta = normalizeSavedMetaConfig({
    gearScopeCategories: [
      'armour.gloves',
      'flask.charm',
      'flask.life',
      'flask.mana',
      'map.tablet',
      'sanctum.relic',
    ],
    defenseBases: ['str'],
    maxIlvl: 82,
    autoHolisticArmour: 'off',
    autoHolisticWeapon: 'off',
    selectedMods: [],
  })!;
  assert.deepEqual(pollutedMeta.gearScopeCategories, ['armour.gloves']);

  const metaPool = aggregateMetaModPool({
    gearScopeCategories: ['armour.gloves', 'flask.charm', 'map.tablet', 'sanctum.relic'],
    defenseBases: ['str'],
    maxIlvl: 82,
    database: starterDb,
    customMods: [],
    essenceExclusiveOnly: false,
  });
  assert.equal(metaPool.slotKeysByCategory.has('armour.gloves'), true);
  assert.equal(metaPool.slotKeysByCategory.has('flask.charm'), false);
  assert.equal(metaPool.slotKeysByCategory.has('map.tablet'), false);
  assert.equal(metaPool.slotKeysByCategory.has('sanctum.relic'), false);

  // 9. Legacy preset hydration aliases (`other.charm` / `other.tablet` / `other.relic`)
  for (const [legacyId, expectedId] of [
    ['other.charm', 'flask.charm'],
    ['other.tablet', 'map.tablet'],
    ['other.relic', 'sanctum.relic'],
  ] as const) {
    const hyd = hydrateRarePresetAgainstDb({
      presetName: `Legacy ${legacyId}`,
      categoryId: legacyId,
      defenseSubtype: 'all',
      baseType: '',
      maxIlvl: 82,
      selectedMods: [],
      database: starterDb,
      customMods: [],
    });
    assert.equal(hyd.categoryId, expectedId);
  }

  // 10. Single-line Precursor Tablet mod with hidden companion sentinel stat does NOT mark isHybrid or emit `/ 0`
  const tabletSingleLine = parseRepoeModText(
    '(30-60)% increased Quantity of Hiveblood found in Map',
    [
      { id: 'map_breach_hiveblood_quantity_+%', min: 30, max: 60 },
      { id: 'map_tower_tablet_internal_sentinel', min: 0, max: 0 },
    ]
  );
  assert.ok(tabletSingleLine);
  assert.equal(tabletSingleLine.isHybrid, false);
  assert.equal(tabletSingleLine.isRangeMod, false);
  assert.deepEqual(tabletSingleLine.values, [{ min: 30, max: 60 }]);
});

test('v1.042: Strict enchant-only VAAL stat isolation, Pandemonium Sanctuary clipboard/equipped regression, IN HOLISTIC / Auto-Holistic / IN PSEUDO VAAL coverage & schema v13', () => {
  assert.equal(APP_VERSION, '1.046');
  assert.equal(CURRENT_REPOE_SCHEMA_VERSION, 15);

  // 1. Strict enchant.* / implicit.* Trade stat isolation for VAAL (pool === 'corrupted') mods
  assert.equal(isAllowedTradeStatIdForPool('corrupted', 'enchant.stat_124859000'), true);
  assert.equal(isAllowedTradeStatIdForPool('corrupted', 'implicit.stat_124859000'), true);
  assert.equal(isAllowedTradeStatIdForPool('corrupted', 'explicit.stat_124859000'), false);
  assert.equal(isAllowedTradeStatIdForPool('corrupted', 'desecrated.stat_124859000'), false);
  assert.equal(isAllowedTradeStatIdForPool('corrupted', 'fractured.stat_124859000'), false);
  assert.equal(isAllowedTradeStatIdForPool('base', 'explicit.stat_124859000'), true);

  const vaalPctEvMod: ModDefinition = {
    id: 'test::armour.chest::vaal_pct_evasion',
    group: 'VaalLocalEvasion',
    categoryId: 'armour.chest',
    text: '#% increased Evasion Rating',
    affixType: 'implicit',
    pool: 'corrupted',
    isRangeMod: false,
    isLocal: true,
    statIds: ['local_evasion_rating_+%'],
    defenseSubtypes: ['dex', 'str_dex', 'dex_int'],
    tradeStatId: 'explicit.stat_124859000', // Stale explicit ID from older schema MUST be rejected!
    tiers: [{ id: 't1', name: 'Vaal', tierNumber: 1, requiredLevel: 1, values: [{ min: 15, max: 25 }] }],
  };

  // 1a. When enchant.stat_124859000 exists, VAAL mod maps strictly to enchant.stat_124859000 (NEVER explicit.*)
  const indexWithEnchant = buildStatLookupIndex([
    { id: 'explicit.stat_124859000', text: '#% increased Evasion Rating (Local)', type: 'explicit' },
    { id: 'desecrated.stat_124859000', text: '#% increased Evasion Rating (Local)', type: 'desecrated' },
    { id: 'enchant.stat_124859000', text: '#% increased Evasion Rating (Local)', type: 'enchant' },
  ]);
  const mappedWithEnchant = matchModToTradeStat(vaalPctEvMod, indexWithEnchant, {});
  assert.equal(mappedWithEnchant.statId, 'enchant.stat_124859000');

  // 1b. When enchant.* and implicit.* are ABSENT from Trade stats, VAAL mod MUST remain unmapped (NEVER fall back to explicit.*,
  //     even with VERIFIED_REPOE_TRADE_MAP, stale mod.tradeStatId, or explicit manual mapping overrides!)
  const indexExplicitOnly = buildStatLookupIndex([
    { id: 'explicit.stat_124859000', text: '#% increased Evasion Rating (Local)', type: 'explicit' },
    { id: 'desecrated.stat_124859000', text: '#% increased Evasion Rating (Local)', type: 'desecrated' },
    { id: 'fractured.stat_124859000', text: '#% increased Evasion Rating (Local)', type: 'fractured' },
  ]);
  const staleManualOverrides = {
    [vaalPctEvMod.id]: {
      statId: 'explicit.stat_124859000',
      statText: '#% increased Evasion Rating (Local)',
    },
    [getRepoeManualMappingKey('local_evasion_rating_+%')]: {
      statId: 'explicit.stat_124859000',
      statText: '#% increased Evasion Rating (Local)',
    },
  };
  const mappedExplicitOnly = matchModToTradeStat(vaalPctEvMod, indexExplicitOnly, staleManualOverrides);
  assert.equal(mappedExplicitOnly.statId, undefined);
  assert.equal(mappedExplicitOnly.resolutionTier, 'unmapped');

  // Candidate picker for VAAL mods also strictly excludes explicit.* / desecrated.* / fractured.*
  assert.equal(findMatchingTradeCandidates(vaalPctEvMod, indexExplicitOnly).allSameTextCandidates.length, 0);
  const enchantCands = findMatchingTradeCandidates(vaalPctEvMod, indexWithEnchant).allSameTextCandidates;
  assert.ok(enchantCands.length >= 1);
  assert.ok(enchantCands.every((c) => c.id.startsWith('enchant.') || c.id.startsWith('implicit.')));

  // 2. Exact Pandemonium Sanctuary (Body Armour DEX, Exquisite Vest) clipboard & Pin as Equipped regression
  const starterDb = createStarterDatabase();
  const chestTradeStats: TradeStatEntry[] = [
    ...starterDb.tradeStats,
    { id: 'explicit.stat_124859000', text: '#% increased Evasion Rating (Local)', type: 'explicit' },
    { id: 'enchant.stat_124859000', text: '#% increased Evasion Rating (Local)', type: 'enchant' },
    { id: 'explicit.stat_53045048', text: '+# to Evasion Rating (Local)', type: 'explicit' },
    { id: 'explicit.stat_3299347043', text: '+# to maximum Life', type: 'explicit' },
    { id: 'explicit.stat_3372524247', text: '+#% to Fire Resistance', type: 'explicit' },
    { id: 'explicit.stat_4220027924', text: '+#% to Cold Resistance', type: 'explicit' },
    { id: 'explicit.stat_1671376347', text: '+#% to Lightning Resistance', type: 'explicit' },
    { id: 'explicit.stat_2923486259', text: '+#% to Chaos Resistance', type: 'explicit' },
    { id: 'explicit.stat_3261801346', text: '+# to Dexterity', type: 'explicit' },
    { id: 'enchant.stat_3299347043', text: '+# to maximum Life', type: 'enchant' },
    { id: 'enchant.stat_2901986750', text: '+#% to all Elemental Resistances', type: 'enchant' },
    { id: 'enchant.stat_3917489142', text: '#% increased Rarity of Items found', type: 'enchant' },
    { id: 'enchant.stat_3261801346', text: '+# to Dexterity', type: 'enchant' },
    { id: 'enchant.stat_3691641145', text: '+#% to all Maximum Elemental Resistances', type: 'enchant' },
  ];

  const chestMods: ModDefinition[] = [
    {
      id: 'chest::base_pct_evasion',
      group: 'LocalIncreasedEvasionRatingPercent',
      categoryId: 'armour.chest',
      text: '#% increased Evasion Rating',
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: false,
      isLocal: true,
      statIds: ['local_evasion_rating_+%'],
      defenseSubtypes: ['dex', 'str_dex', 'dex_int'],
      tradeStatId: 'explicit.stat_124859000',
      tiers: [{ id: 't1', name: 'Mirage', tierNumber: 1, requiredLevel: 76, values: [{ min: 135, max: 160 }] }],
    },
    {
      id: 'chest::base_flat_evasion',
      group: 'LocalIncreasedEvasionRating',
      categoryId: 'armour.chest',
      text: '+# to Evasion Rating',
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: false,
      isLocal: true,
      statIds: ['local_base_evasion_rating'],
      defenseSubtypes: ['dex', 'str_dex', 'dex_int'],
      tradeStatId: 'explicit.stat_53045048',
      tiers: [{ id: 't1', name: 'Phantom', tierNumber: 1, requiredLevel: 78, values: [{ min: 110, max: 140 }] }],
    },
    {
      id: 'chest::base_life',
      group: 'IncreasedLife',
      categoryId: 'armour.chest',
      text: '+# to maximum Life',
      affixType: 'prefix',
      pool: 'base',
      isRangeMod: false,
      isLocal: false,
      statIds: ['base_maximum_life'],
      tradeStatId: 'explicit.stat_3299347043',
      tiers: [{ id: 't1', name: 'Prime', tierNumber: 1, requiredLevel: 81, values: [{ min: 155, max: 174 }] }],
    },
    {
      id: 'chest::base_fire_res',
      group: 'FireResistance',
      categoryId: 'armour.chest',
      text: '+#% to Fire Resistance',
      affixType: 'suffix',
      pool: 'base',
      isRangeMod: false,
      isLocal: false,
      statIds: ['base_fire_damage_resistance_%'],
      tradeStatId: 'explicit.stat_3372524247',
      tiers: [{ id: 't1', name: 'of Tzteosh', tierNumber: 1, requiredLevel: 82, values: [{ min: 41, max: 45 }] }],
    },
    {
      id: 'chest::base_cold_res',
      group: 'ColdResistance',
      categoryId: 'armour.chest',
      text: '+#% to Cold Resistance',
      affixType: 'suffix',
      pool: 'base',
      isRangeMod: false,
      isLocal: false,
      statIds: ['base_cold_damage_resistance_%'],
      tradeStatId: 'explicit.stat_4220027924',
      tiers: [{ id: 't1', name: 'of Haast', tierNumber: 1, requiredLevel: 82, values: [{ min: 41, max: 45 }] }],
    },
    {
      id: 'chest::base_chaos_res',
      group: 'ChaosResistance',
      categoryId: 'armour.chest',
      text: '+#% to Chaos Resistance',
      affixType: 'suffix',
      pool: 'base',
      isRangeMod: false,
      isLocal: false,
      statIds: ['base_chaos_damage_resistance_%'],
      tradeStatId: 'explicit.stat_2923486259',
      tiers: [{ id: 't1', name: 'of Bameth', tierNumber: 1, requiredLevel: 81, values: [{ min: 28, max: 32 }] }],
    },
    {
      id: 'chest::base_dex',
      group: 'Dexterity',
      categoryId: 'armour.chest',
      text: '+# to Dexterity',
      affixType: 'suffix',
      pool: 'base',
      isRangeMod: false,
      isLocal: false,
      statIds: ['additional_dexterity'],
      tradeStatId: 'explicit.stat_3261801346',
      tiers: [{ id: 't1', name: 'of the Wind', tierNumber: 1, requiredLevel: 78, values: [{ min: 28, max: 33 }] }],
    },
    {
      id: 'chest::base_rarity',
      group: 'ItemFoundRarityIncrease',
      categoryId: 'armour.chest',
      text: '#% increased Rarity of Items found',
      affixType: 'suffix',
      pool: 'base',
      isRangeMod: false,
      isLocal: false,
      statIds: ['base_item_found_rarity_+%'],
      tradeStatId: 'explicit.stat_3917489142',
      tiers: [{ id: 't1', name: 'of Plundering', tierNumber: 1, requiredLevel: 75, values: [{ min: 20, max: 25 }] }],
    },
    {
      ...vaalPctEvMod,
      id: 'chest::vaal_pct_evasion',
      tradeStatId: 'enchant.stat_124859000',
    },
    {
      id: 'chest::vaal_max_life',
      group: 'VaalLife',
      categoryId: 'armour.chest',
      text: '+# to maximum Life',
      affixType: 'implicit',
      pool: 'corrupted',
      isRangeMod: false,
      isLocal: false,
      statIds: ['base_maximum_life'],
      tradeStatId: 'enchant.stat_3299347043',
      tiers: [{ id: 't1', name: 'Vaal', tierNumber: 1, requiredLevel: 1, values: [{ min: 35, max: 50 }] }],
    },
    {
      id: 'chest::vaal_all_ele_res',
      group: 'VaalAllEleRes',
      categoryId: 'armour.chest',
      text: '+#% to all Elemental Resistances',
      affixType: 'implicit',
      pool: 'corrupted',
      isRangeMod: false,
      isLocal: false,
      statIds: ['base_resist_all_elements_%'],
      tradeStatId: 'enchant.stat_2901986750',
      tiers: [{ id: 't1', name: 'Vaal', tierNumber: 1, requiredLevel: 1, values: [{ min: 8, max: 14 }] }],
    },
    {
      id: 'chest::vaal_rarity',
      group: 'VaalRarity',
      categoryId: 'armour.chest',
      text: '#% increased Rarity of Items found',
      affixType: 'implicit',
      pool: 'corrupted',
      isRangeMod: false,
      isLocal: false,
      statIds: ['base_item_found_rarity_+%'],
      tradeStatId: 'enchant.stat_3917489142',
      tiers: [{ id: 't1', name: 'Vaal', tierNumber: 1, requiredLevel: 1, values: [{ min: 10, max: 18 }] }],
    },
    {
      id: 'chest::vaal_dex',
      group: 'VaalDex',
      categoryId: 'armour.chest',
      text: '+# to Dexterity',
      affixType: 'implicit',
      pool: 'corrupted',
      isRangeMod: false,
      isLocal: false,
      statIds: ['additional_dexterity'],
      tradeStatId: 'enchant.stat_3261801346',
      tiers: [{ id: 't1', name: 'Vaal', tierNumber: 1, requiredLevel: 1, values: [{ min: 15, max: 25 }] }],
    },
    {
      id: 'chest::vaal_max_all_ele_res',
      group: 'VaalMaxAllEleRes',
      categoryId: 'armour.chest',
      text: '+#% to all Maximum Elemental Resistances',
      affixType: 'implicit',
      pool: 'corrupted',
      isRangeMod: false,
      isLocal: false,
      tradeStatId: 'enchant.stat_3691641145',
      tiers: [{ id: 't1', name: 'Vaal', tierNumber: 1, requiredLevel: 1, values: [{ min: 1, max: 2 }] }],
    },
  ];

  const chestDb = {
    ...starterDb,
    categories: POE2_CATEGORIES,
    tradeStats: chestTradeStats,
    basesByCategory: {
      ...(starterDb.basesByCategory ?? {}),
      'armour.chest': [
        {
          id: 'Metadata/Items/Armours/BodyArmours/BodyDexExquisite',
          name: 'Exquisite Vest',
          dropLevel: 78,
          defenseSubtype: 'dex' as const,
          evasion: 485,
          sortPower: 485,
          summary: '485 EV',
          tags: ['body_armour', 'dex_armour', 'armour'],
        },
      ],
    },
    modsByCategory: {
      ...starterDb.modsByCategory,
      'armour.chest': chestMods,
    },
  };

  const pandemoniumText = [
    'Item Class: Body Armours',
    'Rarity: Rare',
    'Pandemonium Sanctuary',
    'Exquisite Vest',
    '--------',
    'Quality: +20% (augmented)',
    'Evasion Rating: 1580 (augmented)',
    '--------',
    'Requirements:',
    'Level: 78',
    'Dex: 171',
    '--------',
    'Sockets: S S',
    '--------',
    'Item Level: 82',
    '--------',
    '+36% to Cold Resistance (rune)',
    '--------',
    '150% increased Evasion Rating',
    '+151 to maximum Life',
    '+29% to Fire Resistance',
    '+32% to Chaos Resistance',
  ].join('\n');

  const chestPseudos = buildAllPseudoMods({
    categoryId: 'armour.chest',
    categoryMods: chestMods,
    categoryBaseItems: chestDb.basesByCategory['armour.chest'],
    maxIlvl: 82,
    tradeStats: chestTradeStats,
  });
  const pseudoLifeMod = chestPseudos.find((p) => p.pseudoKind === 'total_max_life')!;
  const pseudoEleResMod = chestPseudos.find((p) => p.pseudoKind === 'total_ele_res')!;
  const pseudoChaosResMod = chestPseudos.find((p) => p.pseudoKind === 'total_chaos_res')!;
  const pseudoRarityMod = chestPseudos.find((p) => p.pseudoKind === 'total_rarity')!;
  const pseudoDexMod = chestPseudos.find((p) => p.pseudoKind === 'total_dexterity')!;
  assert.ok(pseudoLifeMod && pseudoEleResMod && pseudoChaosResMod && pseudoRarityMod && pseudoDexMod);

  const selectedWithVaalEv = [
    { modId: pseudoLifeMod.id, multiplier: 1.5, mode: 'weighted' as const },
    { modId: pseudoEleResMod.id, multiplier: 0.7, mode: 'weighted' as const },
    { modId: pseudoChaosResMod.id, multiplier: 1.0, mode: 'weighted' as const },
    { modId: 'chest::vaal_pct_evasion', multiplier: 0.8, mode: 'weighted' as const },
  ];

  const chestModMap = new Map<string, ModDefinition>();
  for (const m of [...chestMods, ...chestPseudos]) chestModMap.set(m.id, m);

  const chestHolisticEv = calculateHolisticTarget({
    categoryId: 'armour.chest',
    defenseSubtype: 'dex',
    selectedBaseType: 'Exquisite Vest',
    maxIlvl: 82,
    maxReqLvl: '',
    categoryBases: chestDb.basesByCategory['armour.chest'],
    categoryMods: chestMods,
    selectedMods: selectedWithVaalEv,
    modMap: chestModMap,
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 6,
    state: { ...DEFAULT_HOLISTIC_TARGET, mode: 'ev', perfectionPct: 75 },
  });
  assert.equal(chestHolisticEv.isActive, true);
  assert.equal(chestHolisticEv.localModIds.has('chest::vaal_pct_evasion'), true);
  assert.equal(chestHolisticEv.localModIds.has('chest::vaal_max_all_ele_res'), false);

  // Verify uncorrupted 100% Max ceiling is completely unchanged by VAAL mods
  const chestHolisticNoVaal = calculateHolisticTarget({
    categoryId: 'armour.chest',
    defenseSubtype: 'dex',
    selectedBaseType: 'Exquisite Vest',
    maxIlvl: 82,
    maxReqLvl: '',
    categoryBases: chestDb.basesByCategory['armour.chest'],
    categoryMods: chestMods.filter((m) => m.pool !== 'corrupted'),
    selectedMods: selectedWithVaalEv,
    modMap: chestModMap,
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 6,
    state: { ...DEFAULT_HOLISTIC_TARGET, mode: 'ev', perfectionPct: 75 },
  });
  assert.equal(chestHolisticEv.stats[0].maxCeiling, chestHolisticNoVaal.stats[0].maxCeiling);

  const parsedPandemonium = parsePoe2ItemText(pandemoniumText, chestDb, []);
  assert.equal(parsedPandemonium.isValid, true);

  const chestStatIndex = getOrBuildStatLookupIndex(chestTradeStats);
  const resolvedSelectedWithVaalEv = selectedWithVaalEv.map((s) => {
    const mod = chestModMap.get(s.modId)!;
    const resolved = resolveModTradeStat(mod, chestStatIndex, {});
    return {
      mod,
      multiplier: s.multiplier,
      mode: s.mode,
      required: false,
      reqMin: '',
      resolvedStatId:
        mod.isPseudo || isAllowedTradeStatIdForPool(mod.pool, resolved.statId)
          ? resolved.statId
          : undefined,
    };
  });
  const chestThresholdSettings = {
    targetMatchedMods: 6,
    targetPerfectionPct: 70,
    manualMinOverride: '',
    isMinCleared: false,
  };
  const chestThresholdCalcOn = calculateWeightedSumThreshold(
    [1.5, 0.7, 1.0],
    chestThresholdSettings,
    {
      weightedItems: [
        { multiplier: 1.5, affixType: 'prefix' },
        { multiplier: 0.7, affixType: 'suffix' },
        { multiplier: 1.0, affixType: 'suffix' },
      ],
    }
  );
  const chestThresholdCalcOff = calculateWeightedSumThreshold(
    [1.5, 0.7, 1.0, 0.8],
    chestThresholdSettings,
    {
      weightedItems: [
        { multiplier: 1.5, affixType: 'prefix' },
        { multiplier: 0.7, affixType: 'suffix' },
        { multiplier: 1.0, affixType: 'suffix' },
        { multiplier: 0.8, affixType: 'implicit' },
      ],
    }
  );

  // 2a. With Holistic Evasion ON: VAAL #% increased Evasion Rating is IN HOLISTIC -> 0 pts, ~331.28 (with raw parsed runes), NEVER ~811.28!
  const evalHolisticOn = evaluateItemInPreset({
    parsed: parsedPandemonium,
    activeCategoryId: 'armour.chest',
    activeCategoryLabel: 'Body Armour',
    resolvedSelectedMods: resolvedSelectedWithVaalEv,
    maxIlvl: 82,
    vmaxOverrides: {},
    thresholdCalc: chestThresholdCalcOn,
    thresholdSettings: chestThresholdSettings,
    activeHolisticResult: chestHolisticEv,
    database: chestDb,
    manualMappings: {},
  });
  const vaalRowOn = evalHolisticOn.rows.find((r) => r.mod.id === 'chest::vaal_pct_evasion')!;
  assert.ok(vaalRowOn);
  assert.equal(vaalRowOn.isCoveredByHolistic, true);
  assert.equal(vaalRowOn.matched, false);
  assert.equal(vaalRowOn.points, 0);
  assert.ok(
    Math.abs(evalHolisticOn.itemScore - 275.3) < 0.25,
    `Expected ~275.3 at 0 Runes (default), got ${evalHolisticOn.itemScore}`
  );

  // With includeSocketedRunes: true, Cold Res rune adds +56.0 pts -> ~331.3 (NEVER ~811.3!)
  const parsedPandemoniumWithRunes = parsePoe2ItemText(pandemoniumText, chestDb, [], {
    includeSocketedRunes: true,
  });
  const evalHolisticOnWithRunes = evaluateItemInPreset({
    parsed: parsedPandemoniumWithRunes,
    activeCategoryId: 'armour.chest',
    activeCategoryLabel: 'Body Armour',
    resolvedSelectedMods: resolvedSelectedWithVaalEv,
    maxIlvl: 82,
    vmaxOverrides: {},
    thresholdCalc: chestThresholdCalcOn,
    thresholdSettings: chestThresholdSettings,
    activeHolisticResult: chestHolisticEv,
    database: chestDb,
    manualMappings: {},
  });
  assert.ok(
    Math.abs(evalHolisticOnWithRunes.itemScore - 331.3) < 0.25,
    `Expected ~331.3 with socketed runes, got ${evalHolisticOnWithRunes.itemScore}`
  );

  // 2b. Even with Holistic OFF: VAAL #% increased Evasion Rating MUST NOT match explicit `150% increased Evasion Rating`!
  const evalHolisticOff = evaluateItemInPreset({
    parsed: parsedPandemonium,
    activeCategoryId: 'armour.chest',
    activeCategoryLabel: 'Body Armour',
    resolvedSelectedMods: resolvedSelectedWithVaalEv,
    maxIlvl: 82,
    vmaxOverrides: {},
    thresholdCalc: chestThresholdCalcOff,
    thresholdSettings: chestThresholdSettings,
    activeHolisticResult: null,
    database: chestDb,
    manualMappings: {},
  });
  const vaalRowOff = evalHolisticOff.rows.find((r) => r.mod.id === 'chest::vaal_pct_evasion')!;
  assert.equal(vaalRowOff.matched, false);
  assert.equal(vaalRowOff.points, 0);
  assert.ok(
    Math.abs(evalHolisticOff.itemScore - 275.3) < 0.25,
    `Expected ~275.3 without Holistic (no +480 Vaal inflation!), got ${evalHolisticOff.itemScore}`
  );

  // 2c. A Corrupted item WITH `22% increased Evasion Rating (enchant)` DOES match VAAL mod when Holistic is OFF (`22 * 3.200 = +70.4 pts`, NOT `+480 pts`!)
  const corruptedPandemoniumText = [
    'Item Class: Body Armours',
    'Rarity: Rare',
    'Pandemonium Sanctuary',
    'Exquisite Vest',
    '--------',
    'Evasion Rating: 1650 (augmented)',
    '--------',
    'Item Level: 82',
    '--------',
    '22% increased Evasion Rating (enchant)',
    '--------',
    '150% increased Evasion Rating',
    '+151 to maximum Life',
    '+29% to Fire Resistance',
    '+32% to Chaos Resistance',
    '--------',
    'Corrupted',
  ].join('\n');
  const parsedCorrupted = parsePoe2ItemText(corruptedPandemoniumText, chestDb, []);
  const evalCorruptedOff = evaluateItemInPreset({
    parsed: parsedCorrupted,
    activeCategoryId: 'armour.chest',
    activeCategoryLabel: 'Body Armour',
    resolvedSelectedMods: resolvedSelectedWithVaalEv,
    maxIlvl: 82,
    vmaxOverrides: {},
    thresholdCalc: chestThresholdCalcOff,
    thresholdSettings: chestThresholdSettings,
    activeHolisticResult: null,
    database: chestDb,
    manualMappings: {},
  });
  const corruptedVaalRowOff = evalCorruptedOff.rows.find((r) => r.mod.id === 'chest::vaal_pct_evasion')!;
  assert.equal(corruptedVaalRowOff.matched, true);
  assert.equal(corruptedVaalRowOff.rolledValue, 22);
  assert.ok(
    Math.abs(corruptedVaalRowOff.points - 70.4) < 0.2,
    `Expected +70.4 pts for 22% Vaal enchant, got ${corruptedVaalRowOff.points}`
  );

  // And when Holistic Evasion is ON, that Corrupted Vaal enchant is suppressed by IN HOLISTIC (`0 pts`)
  const evalCorruptedOn = evaluateItemInPreset({
    parsed: parsedCorrupted,
    activeCategoryId: 'armour.chest',
    activeCategoryLabel: 'Body Armour',
    resolvedSelectedMods: resolvedSelectedWithVaalEv,
    maxIlvl: 82,
    vmaxOverrides: {},
    thresholdCalc: chestThresholdCalcOn,
    thresholdSettings: chestThresholdSettings,
    activeHolisticResult: chestHolisticEv,
    database: chestDb,
    manualMappings: {},
  });
  const corruptedVaalRowOn = evalCorruptedOn.rows.find((r) => r.mod.id === 'chest::vaal_pct_evasion')!;
  assert.equal(corruptedVaalRowOn.isCoveredByHolistic, true);
  assert.equal(corruptedVaalRowOn.points, 0);

  // 2d. Pin as Equipped (0 Runes = ~275.28 vs Include Runes = ~331.28, NEVER ~811.28!) + Saved Preset Trade URL isolation
  const chestPreset = {
    ...createExampleBootsPreset('Standard'),
    id: 'preset-pandemonium',
    name: 'Body Armour DEX',
    categoryId: 'armour.chest',
    defenseSubtype: 'dex' as const,
    baseType: 'Exquisite Vest',
    maxIlvl: 82,
    selectedMods: selectedWithVaalEv,
    holisticTarget: { ...DEFAULT_HOLISTIC_TARGET, mode: 'ev' as const, perfectionPct: 75 },
    pinnedItem: { rawText: pandemoniumText, pinnedAt: Date.now() },
  };
  const pinnedChest0Runes = evaluatePinnedItemAgainstPreset(pandemoniumText, chestPreset, chestDb, {
    includeSocketedRunes: false,
  });
  const pinnedChestWithRunes = evaluatePinnedItemAgainstPreset(pandemoniumText, chestPreset, chestDb, {
    includeSocketedRunes: true,
  });
  assert.equal(pinnedChest0Runes.isValid, true);
  assert.ok(
    Math.abs((pinnedChest0Runes.weightedScore ?? 0) - 275.28) < 0.25,
    `Expected ~275.28 at 0 Runes, got ${pinnedChest0Runes.weightedScore}`
  );
  assert.ok(
    Math.abs((pinnedChestWithRunes.weightedScore ?? 0) - 331.28) < 0.25,
    `Expected ~331.28 with Runes, got ${pinnedChestWithRunes.weightedScore}`
  );
  assert.ok((pinnedChest0Runes.weightedPerfectionPct ?? 999) < 100);
  assert.ok((pinnedChestWithRunes.weightedPerfectionPct ?? 999) < 110);

  const upgradeTradeOn = buildUpgradePlus10TradeUrl(chestPreset, pinnedChest0Runes, chestDb, {
    league: 'Standard',
  });
  assert.ok(upgradeTradeOn && upgradeTradeOn.payload);
  const weightGroupOn = upgradeTradeOn.payload.query.stats.find((g) => g.type === 'weight');
  assert.ok(weightGroupOn);
  assert.ok(!weightGroupOn!.filters.some((f) => f.id === 'explicit.stat_124859000'));
  assert.ok(!weightGroupOn!.filters.some((f) => f.id === 'enchant.stat_124859000'));

  // With Holistic OFF: Trade payload emits enchant.stat_124859000, NEVER explicit.stat_124859000
  const chestPresetOff = {
    ...chestPreset,
    holisticTarget: { ...DEFAULT_HOLISTIC_TARGET, mode: 'off' as const, perfectionPct: 75 },
  };
  const pinnedChestOff = evaluatePinnedItemAgainstPreset(pandemoniumText, chestPresetOff, chestDb, {
    includeSocketedRunes: false,
  });
  const upgradeTradeOff = buildUpgradePlus10TradeUrl(chestPresetOff, pinnedChestOff, chestDb, {
    league: 'Standard',
  });
  assert.ok(upgradeTradeOff && upgradeTradeOff.payload);
  const weightGroupOff = upgradeTradeOff.payload.query.stats.find((g) => g.type === 'weight')!;
  assert.ok(weightGroupOff.filters.some((f) => f.id === 'enchant.stat_124859000'));
  assert.ok(!weightGroupOff.filters.some((f) => f.id === 'explicit.stat_124859000'));

  // 3. Holistic suppression & Auto-Holistic coverage for VAAL local weapon mods (including flat Chaos Damage) vs global VAAL mods
  const bowVaalMods: ModDefinition[] = [
    {
      id: 'bow::vaal_pct_phys',
      group: 'VaalPhysPct',
      categoryId: 'weapon.bow',
      text: '#% increased Physical Damage',
      affixType: 'implicit',
      pool: 'corrupted',
      isRangeMod: false,
      isLocal: true,
      tiers: [{ id: 't1', name: 'Vaal', tierNumber: 1, requiredLevel: 1, values: [{ min: 15, max: 25 }] }],
    },
    {
      id: 'bow::vaal_ias',
      group: 'VaalIAS',
      categoryId: 'weapon.bow',
      text: '#% increased Attack Speed',
      affixType: 'implicit',
      pool: 'corrupted',
      isRangeMod: false,
      isLocal: true,
      tiers: [{ id: 't1', name: 'Vaal', tierNumber: 1, requiredLevel: 1, values: [{ min: 6, max: 10 }] }],
    },
    {
      id: 'bow::vaal_flat_chaos',
      group: 'VaalFlatChaos',
      categoryId: 'weapon.bow',
      text: 'Adds # to # Chaos Damage',
      affixType: 'implicit',
      pool: 'corrupted',
      isRangeMod: true,
      isLocal: true,
      tiers: [{ id: 't1', name: 'Vaal', tierNumber: 1, requiredLevel: 1, values: [{ min: 10, max: 15 }, { min: 20, max: 30 }] }],
    },
    {
      id: 'bow::vaal_spirit',
      group: 'VaalSpirit',
      categoryId: 'weapon.bow',
      text: '+# to Spirit',
      affixType: 'implicit',
      pool: 'corrupted',
      isRangeMod: false,
      isLocal: false,
      tiers: [{ id: 't1', name: 'Vaal', tierNumber: 1, requiredLevel: 1, values: [{ min: 15, max: 25 }] }],
    },
  ];
  const bowDpsSuppressed = getActiveHolisticLocalModIds(bowVaalMods, 'weapon.bow', 'all', 'dps', 82, true);
  assert.equal(bowDpsSuppressed.has('bow::vaal_pct_phys'), true);
  assert.equal(bowDpsSuppressed.has('bow::vaal_ias'), true);
  assert.equal(bowDpsSuppressed.has('bow::vaal_flat_chaos'), true);
  assert.equal(bowDpsSuppressed.has('bow::vaal_spirit'), false);

  // Jewellery/Jewel global defence mods are NEVER suppressed by Holistic
  const amuletDefMods: ModDefinition[] = [
    {
      id: 'amulet::vaal_pct_es',
      group: 'VaalES',
      categoryId: 'accessory.amulet',
      text: '#% increased maximum Energy Shield',
      affixType: 'implicit',
      pool: 'corrupted',
      isRangeMod: false,
      isLocal: false,
      tiers: [{ id: 't1', name: 'Vaal', tierNumber: 1, requiredLevel: 1, values: [{ min: 10, max: 15 }] }],
    },
  ];
  assert.equal(getActiveHolisticLocalModIds(amuletDefMods, 'accessory.amulet', 'all', 'es', 82, false).size, 0);

  // Meta-Preset Auto-Holistic skips local VAAL defence mods on armour while keeping global VAAL mods
  const metaPool = aggregateMetaModPool({
    gearScopeCategories: ['armour.chest'],
    defenseBases: ['dex'],
    maxIlvl: 82,
    database: chestDb,
    customMods: [],
    essenceExclusiveOnly: false,
  });
  const metaVaalEvEntry = metaPool.corruptedImplicits.find(
    (e) => e.section === 'corrupted' && e.text === '#% increased Evasion Rating'
  )!;
  const metaVaalMaxResEntry = metaPool.corruptedImplicits.find(
    (e) => e.section === 'corrupted' && e.text === '+#% to all Maximum Elemental Resistances'
  )!;
  assert.ok(metaVaalEvEntry && metaVaalMaxResEntry);
  const projectedChest = projectMetaPresetToSlot({
    metaConfig: {
      ...createDefaultMetaPresetConfig(),
      gearScopeCategories: ['armour.chest'],
      defenseBases: ['dex'],
      autoHolisticArmour: 'on',
      selectedMods: [
        {
          poolKey: metaVaalEvEntry.poolKey,
          section: 'corrupted',
          text: metaVaalEvEntry.text,
          multiplier: 0.8,
          mode: 'weighted',
        },
        {
          poolKey: metaVaalMaxResEntry.poolKey,
          section: 'corrupted',
          text: metaVaalMaxResEntry.text,
          multiplier: 1.5,
          mode: 'weighted',
        },
      ],
    },
    metaPresetName: 'DEX Meta',
    targetCategoryId: 'armour.chest',
    currentCategoryId: 'armour.chest',
    currentDefenseSubtype: 'dex',
    currentBaseType: 'Exquisite Vest',
    currentHolisticTarget: { ...DEFAULT_HOLISTIC_TARGET, mode: 'off' },
    rareMaxIlvl: 82,
    database: chestDb,
    customMods: [],
  });
  assert.equal(projectedChest.selectedMods.some((s) => s.modId === 'chest::vaal_pct_evasion'), false);
  assert.equal(projectedChest.selectedMods.some((s) => s.modId === 'chest::vaal_max_all_ele_res'), true);

  // 4. IN PSEUDO coverage for VAAL Life, Resists, Attributes, and Rarity mods
  const coverageAll = getActivePseudoCoverage([
    { mod: pseudoLifeMod, mode: 'weight', multiplier: 1.0 },
    { mod: pseudoEleResMod, mode: 'weight', multiplier: 1.0 },
    { mod: pseudoRarityMod, mode: 'weight', multiplier: 1.0 },
    { mod: pseudoDexMod, mode: 'weight', multiplier: 1.0 },
  ]);
  assert.equal(
    isModCoveredByPseudo(
      chestMods.find((m) => m.id === 'chest::vaal_max_life')!,
      coverageAll.coveredDomains,
      coverageAll.activeWeightedPseudoKinds
    ),
    true
  );
  assert.equal(
    isModCoveredByPseudo(
      chestMods.find((m) => m.id === 'chest::vaal_all_ele_res')!,
      coverageAll.coveredDomains,
      coverageAll.activeWeightedPseudoKinds
    ),
    true
  );
  assert.equal(
    isModCoveredByPseudo(
      chestMods.find((m) => m.id === 'chest::vaal_rarity')!,
      coverageAll.coveredDomains,
      coverageAll.activeWeightedPseudoKinds
    ),
    true
  );
  assert.equal(
    isModCoveredByPseudo(
      chestMods.find((m) => m.id === 'chest::vaal_dex')!,
      coverageAll.coveredDomains,
      coverageAll.activeWeightedPseudoKinds
    ),
    true
  );
  assert.equal(
    isModCoveredByPseudo(
      chestMods.find((m) => m.id === 'chest::vaal_max_all_ele_res')!,
      coverageAll.coveredDomains,
      coverageAll.activeWeightedPseudoKinds
    ),
    false
  );
});
