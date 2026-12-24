import assert from 'node:assert/strict';
import test from 'node:test';
import {
  POE2_CATEGORIES,
  getCategoryAffixCaps,
  hasBaseTypeTagFiltering,
  hasCategoryPseudoMods,
  isCategoryEligibleForMetaPreset,
  isEndgameFarmingCategory,
  isWaystoneCategory,
  resolveTradeCategorySlug,
} from '../data/categories';
import { createStarterDatabase } from '../data/starterDataset';
import { QuickTradeFilters, SavedPreset } from '../types/poe2';
import { APP_VERSION } from '../version';
import {
  evaluateItemInPreset,
  parsePoe2ItemText,
} from './itemClipboardParser';
import { resolveSafeWaystoneTierRange } from './numberInput';
import { generateDefaultPresetMeta } from './presetMetaGenerator';
import {
  DEFAULT_QUICK_FILTERS,
  DEFAULT_THRESHOLD_SETTINGS,
  createBackupPayload,
  normalizeQuickTradeFilters,
  parseBackupJson,
} from './presetsStorage';
import {
  buildRarePresetAiPrompt,
  buildRarePresetExportPool,
  exportRarePresetToTsv,
  isFarmingUtilityCategory,
  parseRarePresetTextImport,
} from './rarePresetTextCodec';
import {
  CURRENT_REPOE_SCHEMA_VERSION,
  parseRepoeToDatabase,
} from './repoeParser';
import {
  decodeSharedSetupFromHash,
  encodeSharedSetupToHash,
} from './shareSetup';
import {
  appendTradeOverlayHash,
  buildTradeOverlayContext,
  decodeTradeOverlayContext,
} from './tradeOverlayContext';
import {
  buildTradePayload,
  buildTradeUrl,
} from './tradeUrlBuilder';
import { resolveUniqueCategory } from './uniqueParser';
import { calculateWeightedSumThreshold } from './weightCalculator';

test('v1.045: APP_VERSION is 1.045, schema version is 15, and map.waystone category registry is properly configured', () => {
  assert.equal(APP_VERSION, '1.046');
  assert.equal(CURRENT_REPOE_SCHEMA_VERSION, 15);

  const wsCat = POE2_CATEGORIES.find((c) => c.id === 'map.waystone');
  assert.ok(wsCat, 'Expected map.waystone category to exist in POE2_CATEGORIES');
  assert.equal(wsCat.label, 'Waystone');
  assert.equal(wsCat.group, 'endgame');
  assert.equal(wsCat.itemClass, 'Map');
  assert.equal(wsCat.tradeCategorySlug, 'map.waystone');
  assert.equal(resolveTradeCategorySlug(wsCat), 'map.waystone');

  // Dynamic affix cap: 3 Pre + 3 Suf = 6
  const caps = getCategoryAffixCaps(wsCat);
  assert.deepEqual(caps, { maxPrefixes: 3, maxSuffixes: 3, maxExplicitMods: 6 });

  // Category feature flags & Meta-Preset isolation
  assert.equal(isWaystoneCategory(wsCat), true);
  assert.equal(isWaystoneCategory('map.waystone'), true);
  assert.equal(isWaystoneCategory('map.tablet'), false);
  assert.equal(isEndgameFarmingCategory(wsCat), true);
  assert.equal(isFarmingUtilityCategory(wsCat), true);
  assert.equal(hasBaseTypeTagFiltering(wsCat), true);
  assert.equal(hasCategoryPseudoMods(wsCat), false);
  assert.equal(isCategoryEligibleForMetaPreset(wsCat), false);
  assert.equal(wsCat.hasDefenseSubtypes, false);
  assert.equal(wsCat.hasRequirements, false);
  assert.equal(wsCat.hasSockets, false);
  assert.equal(wsCat.isWeapon, false);
});

test('v1.045: Starter database & live RePoE parser cleanly ingest Waystones (Tier 1..16 sort, area/desecrated/instilled isolation, internal stat stripping)', () => {
  const starter = createStarterDatabase();
  const wsBases = starter.basesByCategory?.['map.waystone'] ?? [];
  assert.equal(wsBases.length, 16, 'Starter DB should include Waystone Tier 1..16');
  assert.equal(wsBases[0].name, 'Waystone (Tier 1)');
  assert.equal(wsBases[15].name, 'Waystone (Tier 16)');

  const starterWsMods = starter.modsByCategory['map.waystone'] ?? [];
  assert.ok(starterWsMods.length >= 15, 'Starter DB should include Waystone mods');
  assert.ok(
    starterWsMods.some((m) => m.pool === 'base' && m.affixType === 'prefix'),
    'Starter Waystones should include base prefixes'
  );
  assert.ok(
    starterWsMods.some((m) => m.pool === 'base' && m.affixType === 'suffix'),
    'Starter Waystones should include base suffixes'
  );
  assert.ok(
    starterWsMods.some((m) => m.pool === 'desecrated'),
    'Starter Waystones should include desecrated Abyssal mods'
  );
  assert.ok(
    starterWsMods.some(
      (m) => m.pool === 'corrupted' && m.tradeStatId?.startsWith('enchant.')
    ),
    'Starter Waystones should include Instilled Delirium enchants mapped strictly to enchant.*'
  );

  // Synthetic RePoE ingestion test
  const rawBaseItems: Record<string, any> = {
    'Metadata/Items/Maps/MapKeyTier15': {
      name: 'Waystone (Tier 15)',
      item_class: 'Map',
      domain: 'area',
      drop_level: 79,
      release_state: 'released',
      tags: ['map', 'high_level_map', 'map_key_high', 'default'],
      properties: { area_level: 79 },
    },
    'Metadata/Items/Maps/MapKeyTier2': {
      name: 'Waystone (Tier 2)',
      item_class: 'Map',
      domain: 'area',
      drop_level: 66,
      release_state: 'released',
      tags: ['map', 'high_level_map', 'map_key_low', 'default'],
      properties: { area_level: 66 },
    },
    'Metadata/Items/Maps/MapKeyTier1': {
      name: 'Waystone (Tier 1)',
      item_class: 'Map',
      domain: 'area',
      drop_level: 65,
      release_state: 'released',
      tags: ['map', 'map_key_low', 'default'],
      properties: { area_level: 65 },
    },
  };

  const rawMods: Record<string, any> = {
    // Normal Waystone Prefix with internal *_final_from_map stat that MUST be stripped
    MapPackSizeTest: {
      domain: 'area',
      generation_type: 'prefix',
      groups: ['MapPackSize'],
      name: 'Swarming',
      required_level: 1,
      spawn_weights: [{ tag: 'map', weight: 1000 }],
      stats: [
        { id: 'map_pack_size_+%', min: 20, max: 35 },
        { id: 'map_item_drop_rarity_+%_final_from_map', min: 10, max: 10 },
      ],
    },
    // Bricking Waystone Suffix (only spawns on high_level_map, e.g. T2+)
    MapMinusMaxResTest: {
      domain: 'area',
      generation_type: 'suffix',
      groups: ['MapPlayerMaximumResists'],
      name: 'of Exposure',
      required_level: 1,
      spawn_weights: [{ tag: 'high_level_map', weight: 1000 }],
      stats: [
        { id: 'map_player_max_resistances_%', min: -10, max: -8 },
        { id: 'map_pack_size_+%_final_from_map', min: 5, max: 5 },
      ],
    },
    // Instilled Delirium enchant (spawn_weights empty, domain=area, generation_type=instilled)
    MapInstilledPackSize: {
      domain: 'area',
      generation_type: 'instilled',
      groups: ['MapDeliriumPackSize'],
      name: 'Instilled',
      required_level: 1,
      spawn_weights: [],
      stats: [{ id: 'map_pack_size_+%', min: 8, max: 24 }],
    },
    // Desecrated Abyssal mod on Waystone
    MapDesecratedAbyss: {
      domain: 'desecrated',
      generation_type: 'prefix',
      groups: ['MapAbyssalIncreasedAbyssMonsters'],
      name: 'Abyssal',
      required_level: 1,
      spawn_weights: [{ tag: 'map', weight: 500 }],
      stats: [{ id: 'map_abyss_monsters_+%', min: 50, max: 100 }],
    },
    // Gear mod that MUST NOT leak into map.waystone
    GearLifeMod: {
      domain: 'item',
      generation_type: 'prefix',
      groups: ['IncreasedLife'],
      name: 'Vigorous',
      required_level: 1,
      spawn_weights: [{ tag: 'body_armour', weight: 1000 }],
      stats: [{ id: 'base_maximum_life', min: 100, max: 120 }],
    },
  };

  const statTranslations = [
    {
      ids: ['map_pack_size_+%'],
      English: [{ condition: [{}], format: ['#'], index_handlers: [[]], string: '{0}% increased Pack Size in Map' }],
    },
    {
      ids: ['map_player_max_resistances_%'],
      English: [{ condition: [{}], format: ['#'], index_handlers: [[]], string: '{0}% maximum Player Resistances' }],
    },
    {
      ids: ['map_abyss_monsters_+%'],
      English: [{ condition: [{}], format: ['#'], index_handlers: [[]], string: 'Abysses spawn {0}% increased Monsters' }],
    },
    {
      ids: ['base_maximum_life'],
      English: [{ condition: [{}], format: ['#'], index_handlers: [[]], string: '+{0} to maximum Life' }],
    },
  ];

  const db = parseRepoeToDatabase({
    baseItems: rawBaseItems,
    mods: rawMods,
    statTranslations,
    tradeStats: starter.tradeStats,
    manualMappings: {},
    repoeBaseUrl: 'test',
    tradeStatsSource: 'starter',
  });

  // Bases sorted numerically Tier 1 -> Tier 2 -> Tier 15 (never lexical Tier 1 -> Tier 15 -> Tier 2)
  const parsedBases = db.basesByCategory?.['map.waystone'] ?? [];
  assert.deepEqual(
    parsedBases.map((b) => b.name),
    ['Waystone (Tier 1)', 'Waystone (Tier 2)', 'Waystone (Tier 15)']
  );

  const parsedMods = db.modsByCategory['map.waystone'] ?? [];
  assert.equal(parsedMods.some((m) => /maximum Life/i.test(m.text)), false, 'Gear mods must never leak into Waystone');

  const packSizeMod = parsedMods.find((m) => m.pool === 'base' && /Pack Size in Map/i.test(m.text));
  assert.ok(packSizeMod, 'Expected base prefix Pack Size mod');
  assert.equal(packSizeMod.affixType, 'prefix');
  assert.equal(packSizeMod.tradeStatId, 'explicit.stat_2017682521');

  const maxResMod = parsedMods.find((m) => /maximum Player Resistances/i.test(m.text));
  assert.ok(maxResMod, 'Expected base suffix Max Res bricking mod');
  assert.equal(maxResMod.pool, 'base');
  assert.equal(maxResMod.affixType, 'suffix');
  assert.equal(maxResMod.tradeStatId, 'explicit.stat_3376488707');

  const instilledMod = parsedMods.find((m) => m.pool === 'corrupted');
  assert.ok(instilledMod, 'Expected Instilled Delirium mod in corrupted pool');
  assert.equal(instilledMod.poolLabel, 'Instilled Delirium');
  assert.ok(
    instilledMod.tradeStatId?.startsWith('enchant.'),
    `Expected Instilled Delirium mod to resolve to enchant.*, got ${instilledMod.tradeStatId}`
  );

  const desecMod = parsedMods.find((m) => m.pool === 'desecrated');
  assert.ok(desecMod, 'Expected Desecrated Abyssal mod on Waystone');
});

test('v1.045: Trade payload emits official map_filters, handles Tier Min>Max guard, and supports pure NOT-only anti-brick searches with Price (Asc) & omitted #ew=', () => {
  const wsCat = POE2_CATEGORIES.find((c) => c.id === 'map.waystone')!;

  // Tier range validation
  assert.deepEqual(resolveSafeWaystoneTierRange('15', '16'), {
    min: 15,
    max: 16,
    hasConflict: false,
  });
  assert.deepEqual(resolveSafeWaystoneTierRange('16', '14'), {
    min: 16,
    max: undefined,
    hasConflict: true,
  });
  assert.deepEqual(resolveSafeWaystoneTierRange('0', '20'), {
    min: undefined,
    max: undefined,
    hasConflict: false,
  });

  // Pure NOT-only anti-brick search (0 weighted + 2 NOT + Waystone filters)
  const filters: QuickTradeFilters = {
    ...DEFAULT_QUICK_FILTERS,
    waystoneTierMin: '15',
    waystoneTierMax: '16',
    waystoneDropChanceMin: '100',
    waystonePackSizeMin: '25',
    waystoneItemRarityMin: '80',
    waystoneRareMonstersMin: '30',
    waystoneMagicMonstersMin: '20',
    waystoneRevivesMin: '2',
    sort: 'weight_desc', // Should auto-fallback to price: 'asc' since there is no weight group!
  };

  const notOnlyPayload = buildTradePayload({
    category: wsCat,
    weightedFilters: [],
    minWeightSum: undefined,
    notFilters: [
      { statId: 'explicit.stat_95249895' }, // Players have -#% to all Maximum Resistances
      { statId: 'explicit.stat_2488361432' }, // Players have #% less Recovery Rate of Life and Energy Shield
    ],
    filters,
  });

  assert.equal(notOnlyPayload.query.filters.type_filters.filters.category?.option, 'map.waystone');
  assert.deepEqual(notOnlyPayload.query.filters.map_filters?.filters, {
    map_tier: { min: 15, max: 16 },
    map_bonus: { min: 100 },
    map_packsize: { min: 25 },
    map_iir: { min: 80 },
    map_rare_monsters: { min: 30 },
    map_magic_monsters: { min: 20 },
    map_revives: { min: 2 },
  });

  // Must NOT emit an empty weight group; MUST emit `type: 'not'` and default sort `{ price: 'asc' }`
  assert.equal(
    notOnlyPayload.query.stats.some((g) => g.type === 'weight'),
    false,
    'NOT-only search must omit weight stat group'
  );
  const notGroup = notOnlyPayload.query.stats.find((g) => g.type === 'not');
  assert.ok(notGroup, 'NOT-only search must include type: "not" group');
  assert.equal(notGroup.filters.length, 2);
  assert.deepEqual(notOnlyPayload.sort, { price: 'asc' });

  // Trade Overlay (#ew=...) MUST omit fragment on pure NOT-only search (wMax === 0, Holistic off)
  const rawTradeUrl = buildTradeUrl('Standard', notOnlyPayload);
  const notOnlyOverlayCtx = buildTradeOverlayContext({
    mode: 'rare',
    label: 'Waystone · T15–16',
    weightedMax: 0,
    holisticResult: null,
    paretoSweep: null,
  });
  const finalNotOnlyUrl = appendTradeOverlayHash(rawTradeUrl, notOnlyOverlayCtx);
  assert.equal(finalNotOnlyUrl.includes('#ew='), false, 'Pure NOT-only search should omit #ew= hash');

  // Weighted Waystone search MUST emit `#ew=...` with wMax > 0
  const weightedOverlayCtx = buildTradeOverlayContext({
    mode: 'rare',
    label: 'Waystone · T15–16',
    weightedMax: 400,
    holisticResult: null,
    paretoSweep: null,
  });
  const finalWeightedUrl = appendTradeOverlayHash(rawTradeUrl, weightedOverlayCtx);
  assert.ok(finalWeightedUrl.includes('#ew='), 'Weighted Waystone search should emit #ew= hash');
  const decodedOverlay = decodeTradeOverlayContext(finalWeightedUrl.slice(finalWeightedUrl.indexOf('#')));
  assert.equal(decodedOverlay?.m, 'r');
  assert.equal(decodedOverlay?.wMax, 400);
  assert.equal(decodedOverlay?.hw, 50);

  // Non-Waystone category MUST NEVER emit map_filters even if waystoneTierMin is populated in state
  const bootsCat = POE2_CATEGORIES.find((c) => c.id === 'armour.boots')!;
  const bootsPayload = buildTradePayload({
    category: bootsCat,
    weightedFilters: [{ statId: 'explicit.stat_2250533757', weight: 2.857 }],
    minWeightSum: undefined,
    filters,
  });
  assert.equal(bootsPayload.query.filters.map_filters, undefined);
});

test('v1.045: Waystone Rare / Craft AI Prompt & TSV import/export round-trip with weighted + NOT rows', () => {
  const starter = createStarterDatabase();
  const wsCat = POE2_CATEGORIES.find((c) => c.id === 'map.waystone')!;
  const wsMods = starter.modsByCategory['map.waystone'] ?? [];
  const wsBases = starter.basesByCategory?.['map.waystone'] ?? [];

  const pool = buildRarePresetExportPool({
    category: wsCat,
    baseType: '',
    defenseSubtype: 'all',
    maxIlvl: 85,
    categoryMods: wsMods,
    categoryBases: wsBases,
  });

  const exported = exportRarePresetToTsv({
    pool,
    selectedMods: [],
    scope: 'full',
    decimalSeparator: '.',
  });
  assert.ok(exported.rowCount >= 10, 'Expected full Waystone pool TSV rows');

  const prompt = buildRarePresetAiPrompt(exported.tsvText, {
    category: wsCat,
    baseType: '',
    defenseSubtype: 'all',
    maxIlvl: 85,
    waystoneTierMin: '15',
    waystoneTierMax: '16',
  });

  assert.match(prompt, /- Category: Waystone/);
  assert.match(prompt, /- Waystone Tier: T15–16/);
  assert.match(prompt, /Mode = NOT/);
  assert.match(prompt, /HARD BRICKS/i);

  // Round-trip import with weighted farming mod + NOT bricking mod
  const packSizeMod = wsMods.find((m) => m.pool === 'base' && /Pack Size in Map/i.test(m.text))!;
  const maxResMod = wsMods.find((m) => /maximum Player Resistances/i.test(m.text))!;
  const pastedTsv = [
    '```tsv',
    'Section\tMod\tMult\tMode',
    `BASE_PRE\t${packSizeMod.text}\t2.0\t`,
    `BASE_SUF\t${maxResMod.text}\t\tNOT`,
    '```',
  ].join('\n');

  const imported = parseRarePresetTextImport(pastedTsv, pool, 'replace', []);
  assert.equal(imported.warnings.length, 0);
  assert.equal(imported.weightedCount, 1);
  assert.equal(imported.notCount, 1);
  assert.equal(imported.totalActiveCount, 2);
});

test('v1.045: Clipboard Paste detects Rare Waystone (Tier 15), parses Waystone Tier, flags matched NOT bricking mod as FAIL, and maps Unique Waystones', () => {
  const starter = createStarterDatabase();
  const wsMods = starter.modsByCategory['map.waystone'] ?? [];
  const packSizeMod = wsMods.find((m) => m.pool === 'base' && /Pack Size in Map/i.test(m.text))!;
  const maxResMod = wsMods.find((m) => /maximum Player Resistances/i.test(m.text))!;

  const pastedWaystone = [
    'Item Class: Waystones',
    'Rarity: Rare',
    'Blighted Path',
    'Waystone (Tier 15)',
    '--------',
    'Waystone Tier: 15',
    'Waystone Drop Chance: +120% (augmented)',
    'Item Rarity: +54% (augmented)',
    'Monster Pack Size: +28% (augmented)',
    'Revives Available: 2',
    '--------',
    'Item Level: 81',
    '--------',
    '28% increased Pack Size in Map',
    '-10% maximum Player Resistances',
  ].join('\n');

  const parsed = parsePoe2ItemText(pastedWaystone, starter);
  assert.equal(parsed.isValid, true);
  assert.equal(parsed.categoryId, 'map.waystone');
  assert.equal(parsed.categoryLabel, 'Waystone');
  assert.equal(parsed.baseType, 'Waystone (Tier 15)');
  assert.equal(parsed.waystoneTier, 15);
  assert.equal(parsed.holisticStats.simBase?.kind ?? null, null, 'Waystone must skip Quality & Runes sim');

  // Evaluate against a preset that weights Pack Size and marks -Max Res as NOT
  const thresholdCalc = calculateWeightedSumThreshold([1.0], {
    ...DEFAULT_THRESHOLD_SETTINGS,
    targetMatchedMods: 4,
    targetPerfectionPct: 50,
  });

  const evalRes = evaluateItemInPreset({
    parsed,
    activeCategoryId: 'map.waystone',
    activeCategoryLabel: 'Waystone',
    resolvedSelectedMods: [
      {
        mod: packSizeMod,
        multiplier: 1.0,
        mode: 'weighted',
        required: false,
        reqMin: '',
        resolvedStatId: packSizeMod.tradeStatId,
      },
      {
        mod: maxResMod,
        multiplier: 0,
        mode: 'not',
        required: false,
        reqMin: '',
        resolvedStatId: maxResMod.tradeStatId,
      },
    ],
    maxIlvl: 85,
    vmaxOverrides: {},
    thresholdCalc,
    database: starter,
    manualMappings: {},
  });

  assert.equal(evalRes.categoryMismatch, false);
  assert.equal(evalRes.allNotsPassed, false, 'Matched NOT bricking mod MUST fail allNotsPassed');
  assert.equal(evalRes.overallPassed, false, 'Matched NOT bricking mod MUST fail overallPassed');
  const notRow = evalRes.rows.find((r) => r.mod.id === maxResMod.id);
  assert.ok(notRow?.notViolated, 'Bricking mod row must have notViolated === true');

  // Unique Waystone category resolution
  assert.deepEqual(resolveUniqueCategory('Waystone (Tier 15)', 'map.lua'), {
    categoryId: 'map.waystone',
    categoryLabel: 'Waystone',
  });
});

test('v1.045: Full persistence of Waystone filters across Saved Presets, .json Backups, #s=... Share Setup, and Smart Auto-Note', () => {
  const starter = createStarterDatabase();
  const wsCat = POE2_CATEGORIES.find((c) => c.id === 'map.waystone')!;
  const wsMods = starter.modsByCategory['map.waystone'] ?? [];
  const maxResMod = wsMods.find((m) => /maximum Player Resistances/i.test(m.text))!;
  const recoveryMod = wsMods.find((m) => /Recovery Rate/i.test(m.text))!;

  const filters: QuickTradeFilters = normalizeQuickTradeFilters({
    ...DEFAULT_QUICK_FILTERS,
    waystoneTierMin: '15',
    waystoneTierMax: '16',
    waystoneDropChanceMin: '100',
    waystonePackSizeMin: '20',
    waystoneItemRarityMin: '75',
    waystoneRareMonstersMin: '35',
    waystoneMagicMonstersMin: '25',
    waystoneRevivesMin: '2',
  });

  // 1. Smart Save Preset name & auto-note
  const meta = generateDefaultPresetMeta({
    itemMode: 'rare',
    category: wsCat,
    defenseSubtype: 'all',
    baseType: '',
    selectedMods: [
      { config: { modId: maxResMod.id, multiplier: 0, mode: 'not' }, mod: maxResMod },
      { config: { modId: recoveryMod.id, multiplier: 0, mode: 'not' }, mod: recoveryMod },
    ],
    countGroupMins: {},
    thresholdSettings: { ...DEFAULT_THRESHOLD_SETTINGS, targetMatchedMods: 4 },
    filters,
  });
  assert.equal(meta.defaultName, 'Waystone · T15–16 (2 NOT)');
  assert.match(meta.defaultNote, /T15–16/);
  assert.match(meta.defaultNote, /Drop 100%\+/);
  assert.match(meta.defaultNote, /Pack 20%\+/);
  assert.match(meta.defaultNote, /Rarity 75%\+/);

  // 2. .json Backup round-trip
  const preset: SavedPreset = {
    id: 'ws-preset-1',
    name: meta.defaultName,
    note: meta.defaultNote,
    folderId: null,
    order: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    categoryId: 'map.waystone',
    defenseSubtype: 'all',
    maxIlvl: 85,
    selectedMods: [
      { modId: maxResMod.id, multiplier: 0, mode: 'not' },
      { modId: recoveryMod.id, multiplier: 0, mode: 'not' },
    ],
    threshold: { ...DEFAULT_THRESHOLD_SETTINGS, targetMatchedMods: 4 },
    filters,
    tradeUrl: 'https://www.pathofexile.com/trade2/search/poe2/Standard',
  };

  const backupJson = JSON.stringify(createBackupPayload([], [preset], {}));
  const parsedBackup = parseBackupJson(backupJson);
  assert.equal(parsedBackup.presets[0].filters.waystoneTierMin, '15');
  assert.equal(parsedBackup.presets[0].filters.waystoneTierMax, '16');
  assert.equal(parsedBackup.presets[0].filters.waystoneDropChanceMin, '100');
  assert.equal(parsedBackup.presets[0].filters.waystonePackSizeMin, '20');
  assert.equal(parsedBackup.presets[0].filters.waystoneItemRarityMin, '75');
  assert.equal(parsedBackup.presets[0].filters.waystoneRareMonstersMin, '35');
  assert.equal(parsedBackup.presets[0].filters.waystoneMagicMonstersMin, '25');
  assert.equal(parsedBackup.presets[0].filters.waystoneRevivesMin, '2');

  // 3. Share Setup (#s=...) encode & decode round-trip
  const categoryModById = new Map(wsMods.map((m) => [m.id, m]));
  const hash = encodeSharedSetupToHash({
    itemMode: 'rare',
    categoryId: 'map.waystone',
    defenseSubtype: 'all',
    baseType: '',
    maxIlvl: 85,
    selectedMods: preset.selectedMods,
    categoryModById,
    manualMappings: {},
    threshold: preset.threshold,
    filters,
  });
  const decoded = decodeSharedSetupFromHash(hash);
  assert.ok(decoded, 'Expected #s= share hash to decode cleanly');
  assert.equal(decoded.categoryId, 'map.waystone');
  assert.equal(decoded.filters.waystoneTierMin, '15');
  assert.equal(decoded.filters.waystoneTierMax, '16');
  assert.equal(decoded.filters.waystoneDropChanceMin, '100');
  assert.equal(decoded.filters.waystonePackSizeMin, '20');
  assert.equal(decoded.filters.waystoneItemRarityMin, '75');
  assert.equal(decoded.filters.waystoneRareMonstersMin, '35');
  assert.equal(decoded.filters.waystoneMagicMonstersMin, '25');
  assert.equal(decoded.filters.waystoneRevivesMin, '2');
});
