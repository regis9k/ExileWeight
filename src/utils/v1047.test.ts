import assert from 'node:assert/strict';
import test from 'node:test';
import { createStarterDatabase } from '../data/starterDataset';
import {
  HEART_OF_THE_WELL_POOL_MODS,
  HEART_OF_THE_WELL_TRADE_STATS,
  createBundledHeartOfTheWellUnique,
} from '../data/heartOfTheWellData';
import {
  SavedCustomConfig,
  SavedPreset,
  SelectedUniqueStatConfig,
} from '../types/poe2';
import { APP_VERSION } from '../version';
import {
  buildCustomDatabaseSearchIndex,
  calculateCustomRowWeight,
  calculateCustomSummary,
  cloneRareToCustomConfig,
  cloneUniqueToCustomConfig,
  formatCustomWeightsTsv,
  normalizeSavedCustomConfig,
  searchCustomDatabaseStats,
} from './customModeEngine';
import {
  isPresetPinnable,
  resolveSavedPresetTradeUrl,
} from './equippedEvaluator';
import { shouldTriggerGlobalEnterSearch } from './paretoSweepEngine';
import { generateDefaultPresetMeta } from './presetMetaGenerator';
import {
  DEFAULT_QUICK_FILTERS,
  DEFAULT_THRESHOLD_SETTINGS,
  createBackupPayload,
  mergeImportedBackup,
  parseBackupJson,
} from './presetsStorage';
import { CURRENT_REPOE_SCHEMA_VERSION } from './repoeParser';
import { decodeSharedSetupFromHash, encodeSharedSetupToHash } from './shareSetup';
import { getOrBuildStatLookupIndex, resolveModTradeStat } from './statMatcher';
import {
  appendTradeOverlayHash,
  buildCustomTradeOverlayContext,
  buildUniqueTradeOverlayContext,
  decodeTradeOverlayContext,
} from './tradeOverlayContext';
import {
  buildTradePayload,
  buildTradeUrl,
  resolveModifiersCountStatId,
} from './tradeUrlBuilder';
import {
  evaluatePastedUnique,
  parsePastedUniqueItem,
} from './uniqueClipboardParser';
import { calculateUniqueDeltaWeights } from './uniqueMath';
import {
  buildCategoryBaseModLookup,
  buildUniqueNameIndex,
  getActiveUniqueLines,
  parseAllPob2UniquesFiles,
  parsePob2HeartOfTheWellFromModVeiled,
  resolveUniqueStatTradeId,
} from './uniqueParser';

test('v1.047: APP_VERSION is 1.047 and CURRENT_REPOE_SCHEMA_VERSION is 16', () => {
  assert.equal(APP_VERSION, '1.047');
  assert.equal(CURRENT_REPOE_SCHEMA_VERSION, 16);
});

test('v1.047: Custom Mode engine calculates Standard vs Span formulas, negative Mult, negative roll ranges, and Top-N caps accurately', () => {
  // Standard (100/Max)
  assert.equal(
    calculateCustomRowWeight({ min: 10, max: 50, multiplier: 1 }, 'standard'),
    2
  );
  // Negative Mult -> negative weight
  assert.equal(
    calculateCustomRowWeight({ min: 10, max: 50, multiplier: -0.5 }, 'standard'),
    -1
  );
  // Negative roll range (-10..-3) with positive Mult -> uses min (-10) so (-10 * -10 = +100 pts on Trade!)
  const negRangeWeight = calculateCustomRowWeight(
    { min: -10, max: -3, multiplier: 1 },
    'standard'
  );
  assert.equal(negRangeWeight, -10);

  // Span (100/(Max-Min))
  assert.equal(
    calculateCustomRowWeight({ min: 10, max: 30, multiplier: 1 }, 'span'),
    5
  );
  // Span with negative Mult
  assert.equal(
    calculateCustomRowWeight({ min: 10, max: 30, multiplier: -1 }, 'span'),
    -5
  );

  // Top-N vs All cap in Standard mode with 6 weighted rows
  const baseRows = Array.from({ length: 6 }, (_, idx) => ({
    id: `r${idx + 1}`,
    enabled: true,
    label: `Stat ${idx + 1}`,
    tradeStatId: `explicit.stat_${1000 + idx}`,
    tradeStatType: 'explicit',
    min: 10,
    max: 100,
    multiplier: idx === 0 ? 1.5 : 1.0,
    mode: 'weighted' as const,
  }));

  const top4 = calculateCustomSummary({
    formula: 'standard',
    targetN: 4,
    perfectionPct: 80,
    manualMinOverride: '',
    isMinCleared: false,
    rows: baseRows,
  });
  // Top-4 positive weights: 150 + 100 + 100 + 100 = 450
  assert.equal(top4.sMin, 0);
  assert.equal(top4.sMax, 450);
  assert.equal(top4.calculatedMin, 360);
  assert.equal(top4.tradeMin, 360);

  const all6 = calculateCustomSummary({
    formula: 'standard',
    targetN: 'all',
    perfectionPct: 80,
    manualMinOverride: '',
    isMinCleared: false,
    rows: baseRows,
  });
  // All 6: 150 + 5 * 100 = 650
  assert.equal(all6.sMax, 650);
  assert.equal(all6.calculatedMin, 520);

  // Span mode (sMin = sum(min * w), sMax = sum(max * w))
  const spanSummary = calculateCustomSummary({
    formula: 'span',
    targetN: 'all',
    perfectionPct: 50,
    manualMinOverride: '',
    isMinCleared: false,
    rows: [
      {
        id: 's1',
        enabled: true,
        label: 'Increased Life',
        tradeStatId: 'explicit.stat_1',
        tradeStatType: 'explicit',
        min: 10,
        max: 30, // w = 100 / 20 = 5 -> min*w = 50, max*w = 150
        multiplier: 1,
        mode: 'weighted',
      },
    ],
  });
  assert.equal(spanSummary.perRowWeightById.get('s1'), 5);
  assert.equal(spanSummary.sMin, 50);
  assert.equal(spanSummary.sMax, 150);
  assert.equal(spanSummary.calculatedMin, 100);
});

test('v1.047: Custom Mode cleanly excludes manual Calc-Only rows from PoE 2 Trade payload, supports DB autocomplete, TSV export, and Global Enter guard', () => {
  const db = createStarterDatabase();
  const dbIndex = buildCustomDatabaseSearchIndex(db);
  assert.ok(dbIndex.length > 50, 'DB search index should index PoE 2 trade stats');

  const lifeHits = searchCustomDatabaseStats(dbIndex, 'maximum life', 10);
  assert.ok(lifeHits.length > 0, 'Should find Maximum Life in DB index');
  assert.ok(lifeHits[0].id.includes('.'));

  const mixedConfig: SavedCustomConfig = {
    categoryId: 'jewel',
    itemNameOrBase: 'Emerald',
    formula: 'standard',
    targetN: 4,
    perfectionPct: 75,
    manualMinOverride: '',
    isMinCleared: false,
    rows: [
      {
        id: 'db1',
        enabled: true,
        label: '#% increased Attack Speed',
        tradeStatId: 'explicit.stat_681332047',
        tradeStatType: 'explicit',
        min: 3,
        max: 8,
        multiplier: 1.2,
        mode: 'weighted',
      },
      {
        id: 'db2',
        enabled: true,
        label: '#% increased Critical Hit Chance',
        tradeStatId: 'explicit.stat_587431675',
        tradeStatType: 'explicit',
        min: 10,
        max: 25,
        multiplier: 1.0,
        mode: 'req',
        reqMin: '15',
      },
      {
        id: 'db3',
        enabled: true,
        label: 'Bad Mod',
        tradeStatId: 'explicit.stat_999999999',
        tradeStatType: 'explicit',
        min: 1,
        max: 10,
        multiplier: 1.0,
        mode: 'not',
      },
      {
        id: 'manual1',
        enabled: true,
        label: 'Day-1 Unindexed League Stat',
        min: 5,
        max: 20,
        multiplier: 1.0,
        mode: 'weighted',
      },
    ],
  };

  const summary = calculateCustomSummary(mixedConfig);
  assert.equal(summary.mappedActiveCount, 3);
  assert.equal(summary.manualActiveCount, 1);
  assert.equal(summary.weightedActiveCount, 2); // 1 DB weighted + 1 manual weighted
  assert.equal(summary.reqActiveCount, 1);
  assert.equal(summary.notActiveCount, 1);
  // Manual row still has computed weight for local calculator & TSV
  assert.equal(summary.perRowWeightById.get('manual1'), 5);
  assert.equal(summary.perRowWeightById.get('db1'), 15);
  // Trade filters NEVER contain manual rows
  assert.equal(summary.weightedFilters.length, 1);
  assert.equal(summary.weightedFilters[0].statId, 'explicit.stat_681332047');
  assert.equal(summary.requiredFilters.length, 1);
  assert.equal(summary.requiredFilters[0].min, 15);
  assert.equal(summary.notFilters.length, 1);

  const jewelCat = db.categories.find((c) => c.id === 'jewel.standard')!;
  const payload = buildTradePayload({
    category: jewelCat,
    baseType: mixedConfig.itemNameOrBase,
    allowSignedWeights: true,
    weightedFilters: summary.weightedFilters,
    requiredFilters: summary.requiredFilters,
    notFilters: summary.notFilters,
    minWeightSum: summary.tradeMin,
    filters: { ...DEFAULT_QUICK_FILTERS, league: 'Standard' },
    tradeCategories: db.tradeCategories,
  });

  assert.equal(payload.query.type, 'Emerald');
  assert.equal(payload.query.filters.type_filters?.filters?.category?.option, 'jewel');
  assert.ok(payload.query.stats.some((g) => g.type === 'weight' && g.filters.length === 1));
  assert.ok(payload.query.stats.some((g) => g.type === 'and' && g.filters[0].value?.min === 15));
  assert.ok(payload.query.stats.some((g) => g.type === 'not' && g.filters[0].id === 'explicit.stat_999999999'));

  // Overlay context encodes/decodes cleanly
  const overlay = buildCustomTradeOverlayContext({
    label: 'Emerald',
    useSpanBounds: summary.useSpanBounds,
    sMin: summary.sMin,
    sMax: summary.sMax,
    weightedStatCount: summary.weightedActiveCount,
  });
  assert.ok(overlay);
  const fullUrl = appendTradeOverlayHash(buildTradeUrl('Standard', payload), overlay);
  const decodedOverlay = decodeTradeOverlayContext(fullUrl.split('#')[1] ?? '');
  assert.equal(decodedOverlay?.m, 'r');
  assert.equal(decodedOverlay?.wMax, summary.sMax);

  // TSV export contains both DB and Manual rows
  const tsv = formatCustomWeightsTsv(mixedConfig.rows, summary.perRowWeightById);
  assert.ok(tsv.includes('Day-1 Unindexed League Stat'));
  assert.ok(tsv.includes('#% increased Attack Speed'));
  assert.ok(tsv.includes('\t15\tWeighted'));

  // Global Enter guard allows 'custom' mode when no input is focused
  assert.equal(
    shouldTriggerGlobalEnterSearch({
      key: 'Enter',
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      shiftKey: false,
      repeat: false,
      hasOpenModal: false,
      itemMode: 'custom',
      activeTagName: 'BODY',
      activeIsContentEditable: false,
      activeIsFocusVisibleInteractive: false,
    }),
    true
  );
});

test('v1.047: Custom Mode 1-click clone bridges (Rare -> Custom & Unique -> Custom), preset backup, #s= Share URL, and smart preset meta round-trip cleanly', () => {
  const db = createStarterDatabase();
  const statIndex = getOrBuildStatLookupIndex(db.tradeStats);

  // 1. Rare -> Custom bridge
  const glovesMods = db.modsByCategory['armour.gloves'] ?? [];
  assert.ok(glovesMods.length >= 2);
  const resolvedByModId = new Map(
    glovesMods.map((m) => [m.id, resolveModTradeStat(m, statIndex, {})])
  );
  const rareCloned = cloneRareToCustomConfig({
    categoryId: 'armour.gloves',
    baseType: '',
    maxIlvl: 82,
    targetMatchedMods: 4,
    targetPerfectionPct: 75,
    selectedMods: [
      { modId: glovesMods[0].id, multiplier: 1.2, mode: 'weighted', required: false, reqMin: '' },
      { modId: glovesMods[1].id, multiplier: 1.0, mode: 'not', required: false, reqMin: '' },
    ],
    availableMods: glovesMods,
    resolvedTradeByModId: resolvedByModId,
    vmaxOverrides: {},
  });
  assert.equal(rareCloned.categoryId, 'armour.gloves');
  assert.equal(rareCloned.formula, 'standard');
  assert.equal(rareCloned.targetN, 4);
  assert.equal(rareCloned.rows.length, 2);
  assert.equal(rareCloned.rows[0].multiplier, 1.2);
  assert.equal(rareCloned.rows[1].mode, 'not');

  // 2. Unique -> Custom bridge (Heart of the Well -> standard, targetN=4)
  const heart = db.uniques!.find((u) => u.name === 'Heart of the Well')!;
  assert.ok(heart);
  const activeLines = getActiveUniqueLines(heart, 1);
  const baseLookup = buildCategoryBaseModLookup(db.modsByCategory['jewel']);
  const resolvedUnique = new Map(
    activeLines.rollableExplicits.map((st) => [
      st.id,
      resolveUniqueStatTradeId(st, 'jewel', baseLookup, statIndex, {}),
    ])
  );
  const heartCloned = cloneUniqueToCustomConfig({
    unique: heart,
    rollableStats: activeLines.rollableExplicits,
    selectedStats: [
      { statLineId: activeLines.rollableExplicits[0].id, multiplier: 1.5, direction: 'up', required: false, reqValue: '' },
      { statLineId: activeLines.rollableExplicits[1].id, multiplier: 1.0, direction: 'up', required: false, excluded: true, reqValue: '' },
    ],
    resolvedStatByLineId: resolvedUnique,
    maxIlvl: 82,
    vmaxOverrides: {},
    targetMatchedMods: 4,
    perfectionPct: 80,
  });
  assert.equal(heartCloned.itemNameOrBase, 'Heart of the Well');
  assert.equal(heartCloned.formula, 'standard');
  assert.equal(heartCloned.targetN, 4);
  assert.equal(heartCloned.rows.length, 2);
  assert.equal(heartCloned.rows[1].mode, 'not');
  assert.ok(heartCloned.rows[0].tradeStatId?.startsWith('explicit.stat_'));

  // 3. Preset Backup JSON round-trip
  const customPreset: SavedPreset = {
    id: 'custom-p1',
    name: 'My Custom Jewel',
    note: 'Test note',
    folderId: null,
    order: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    presetType: 'custom',
    itemMode: 'custom',
    customConfig: heartCloned,
    categoryId: 'jewel',
    defenseSubtype: 'all',
    baseType: 'Heart of the Well',
    maxIlvl: 82,
    selectedMods: [],
    threshold: { ...DEFAULT_THRESHOLD_SETTINGS },
    filters: { ...DEFAULT_QUICK_FILTERS, league: 'Standard' },
    tradeUrl: 'https://www.pathofexile.com/trade2/search/poe2/Standard?q=%7B%7D',
  };
  assert.equal(isPresetPinnable(customPreset), false);
  const resolvedUrl = resolveSavedPresetTradeUrl(customPreset, 'Rise of the Abyssal', db);
  assert.ok(resolvedUrl.includes('Rise%20of%20the%20Abyssal'));
  assert.ok(resolvedUrl.includes('#ew='));

  // Calc-Only preset with empty tradeUrl stays empty
  const calcOnlyPreset: SavedPreset = { ...customPreset, id: 'custom-p2', tradeUrl: '' };
  assert.equal(resolveSavedPresetTradeUrl(calcOnlyPreset, 'Standard', db), '');

  const backup = createBackupPayload([], [customPreset], {}, [], {});
  const parsed = parseBackupJson(JSON.stringify(backup));
  assert.ok(parsed);
  const merged = mergeImportedBackup(
    { folders: [], presets: [], manualMappings: {}, customMods: [], vmaxOverrides: {} },
    parsed
  );
  assert.equal(merged.presets.length, 1);
  assert.equal(merged.presets[0].presetType, 'custom');
  assert.equal(merged.presets[0].customConfig?.rows.length, 2);
  assert.equal(merged.presets[0].customConfig?.itemNameOrBase, 'Heart of the Well');

  // 4. Share Setup (#s=...) round-trip
  const hash = encodeSharedSetupToHash({
    itemMode: 'custom',
    customConfig: heartCloned,
    categoryId: 'jewel',
    defenseSubtype: 'all',
    baseType: 'Heart of the Well',
    maxIlvl: 82,
    selectedMods: [],
    categoryModById: new Map(),
    manualMappings: {},
    threshold: { ...DEFAULT_THRESHOLD_SETTINGS },
    filters: { ...DEFAULT_QUICK_FILTERS, league: 'Standard' },
  });
  const decoded = decodeSharedSetupFromHash(hash);
  assert.ok(decoded);
  assert.equal(decoded!.itemMode, 'custom');
  assert.equal(decoded!.customConfig?.itemNameOrBase, 'Heart of the Well');
  assert.equal(decoded!.customConfig?.rows.length, 2);
  assert.equal(decoded!.customConfig?.rows[1].mode, 'not');

  // 5. Smart Default Preset Meta for Custom Mode
  const meta = generateDefaultPresetMeta({
    itemMode: 'custom',
    category: db.categories[0],
    defenseSubtype: 'all',
    baseType: '',
    selectedMods: [],
    countGroupMins: {},
    thresholdSettings: DEFAULT_THRESHOLD_SETTINGS,
    customConfig: heartCloned,
    filters: DEFAULT_QUICK_FILTERS,
  });
  assert.ok(meta.defaultName.includes('Heart of the Well'));
  assert.ok(meta.defaultNote.includes('Custom'));

  // normalizeSavedCustomConfig guards malformed inputs safely
  assert.equal(normalizeSavedCustomConfig(null), undefined);
});

test('v1.047: Heart of the Well (Diamond) has all 71 verified rollable explicit mods, zero duplicate/local Trade Stat IDs, and works in Starter + Live PoB2 ModVeiled.lua parsing', () => {
  const db = createStarterDatabase();
  const statIndex = getOrBuildStatLookupIndex(db.tradeStats);

  // 1. Bundled Heart of the Well integrity
  assert.equal(HEART_OF_THE_WELL_POOL_MODS.length, 71);
  assert.equal(HEART_OF_THE_WELL_TRADE_STATS.length, 71);
  const bundled = createBundledHeartOfTheWellUnique();
  assert.equal(bundled.name, 'Heart of the Well');
  assert.equal(bundled.baseType, 'Diamond');
  assert.equal(bundled.categoryId, 'jewel.standard');
  assert.equal(bundled.variableModPool, true);
  assert.equal(bundled.maxRolledMods, 4);

  const starterHeart = db.uniques!.find((u) => u.name === 'Heart of the Well');
  assert.ok(starterHeart, 'Starter DB must include Heart of the Well');
  assert.equal(starterHeart!.variableModPool, true);
  assert.equal(starterHeart!.maxRolledMods, 4);

  const activeLines = getActiveUniqueLines(starterHeart!, 1);
  assert.equal(activeLines.rollableExplicits.length, 71);
  assert.equal(activeLines.fixedLines.length, 0);

  // Verify every single Heart of the Well mod resolves to a UNIQUE global explicit.stat_* ID (no duplicates, no local weapon IDs!)
  const FORBIDDEN_LOCAL_IDS = new Set([
    'explicit.stat_210067635', // local Attack Speed
    'explicit.stat_2375316951', // local Critical Hit Chance
    'explicit.stat_3885634897', // local Chaos Damage
    'explicit.stat_3336890334', // local Lightning Damage
    'explicit.stat_1037193709', // local Cold Damage
    'explicit.stat_709508406', // local Fire Damage
  ]);
  const baseLookup = buildCategoryBaseModLookup(db.modsByCategory['jewel.standard']);
  const seenIds = new Set<string>();
  for (const line of activeLines.rollableExplicits) {
    const res = resolveUniqueStatTradeId(line, 'jewel.standard', baseLookup, statIndex, {});
    assert.ok(
      res.statId && res.statId.startsWith('explicit.stat_'),
      `Mod "${line.rawText}" failed to resolve to explicit.stat_* (got ${res.statId})`
    );
    assert.ok(
      !FORBIDDEN_LOCAL_IDS.has(res.statId!),
      `Mod "${line.rawText}" resolved to forbidden local weapon ID ${res.statId}`
    );
    assert.ok(
      !seenIds.has(res.statId!),
      `Duplicate Trade Stat ID ${res.statId} on Heart of the Well ("${line.rawText}")`
    );
    seenIds.add(res.statId!);
  }
  assert.equal(seenIds.size, 71);

  // Spot-check key global Trade Stat IDs
  const expectedGlobals = [
    'explicit.stat_587431675', // #% increased Critical Hit Chance
    'explicit.stat_681332047', // #% increased Attack Speed
    'explicit.stat_3015669065', // Gain #% of Damage as Extra Fire Damage
    'explicit.stat_2505884597', // Gain #% of Damage as Extra Cold Damage
    'explicit.stat_3278136794', // Gain #% of Damage as Extra Lightning Damage
    'explicit.stat_3398787959', // Gain #% of Damage as Extra Chaos Damage
    'explicit.stat_1978899297', // #% to all Maximum Elemental Resistances
  ];
  for (const id of expectedGlobals) {
    assert.ok(seenIds.has(id), `Expected verified global Trade Stat ID ${id} in Heart of the Well pool`);
  }

  // 2. Live PoB2 ModVeiled.lua parser merges duplicate hashes (e.g. two Skill Speed entries) & preserves single-value pool mods
  const sampleModVeiledLua = `
return {
  ["UniqueHeartSkillSpeed1"] = { affix = "of the Well", "Gain (6-10)% of Damage as Extra Fire Damage", tradeHashes = { [3015669065] = true }, },
  ["UniqueHeartSkillSpeed2"] = { affix = "of the Well", "Gain (8-12)% of Damage as Extra Fire Damage", tradeHashes = { [3015669065] = true }, },
  ["UniqueHeartLifeCost"] = { affix = "of the Well", "Skills gain a Base Life Cost equal to 15% of Base Mana Cost", tradeHashes = { [3999111222] = true }, },
  ["UniqueHeartCrit"] = { affix = "of the Well", "(15-25)% increased Critical Hit Chance", tradeHashes = { [587431675] = true }, },
  ["OtherVeiledMod"] = { affix = "Other", "+(10-20) to Strength", tradeHashes = { [12345] = true }, },
}
`;
  const parsedHeart = parsePob2HeartOfTheWellFromModVeiled(sampleModVeiledLua);
  assert.ok(parsedHeart);
  assert.equal(parsedHeart!.lines.length, 3, 'Duplicate stat hashes should merge cleanly, non-UniqueHeart mods ignored');
  const fireLine = parsedHeart!.lines.find((l) => l.rawText.includes('Extra Fire Damage'))!;
  assert.equal(fireLine.min, 6);
  assert.equal(fireLine.max, 12);
  const lifeCostLine = parsedHeart!.lines.find((l) => l.rawText.includes('Base Life Cost'))!;
  assert.equal(lifeCostLine.isPoolSingleValue, true);
  assert.equal(lifeCostLine.min, 15);
  assert.equal(lifeCostLine.max, 15);

  // Full parseAllPob2UniquesFiles auto-injects Heart of the Well pool when stub is present
  const sampleJewelLua = `
return {
[[
Heart of the Well
Diamond
Variant: Pre 0.3.0
Has 4 modifiers
]],
}
`;
  const parsedUniques = parseAllPob2UniquesFiles(
    [{ fileName: 'jewel.lua', luaText: sampleJewelLua }],
    {},
    db.categories,
    sampleModVeiledLua
  );
  const liveHeart = parsedUniques.find((u) => u.name === 'Heart of the Well');
  assert.ok(liveHeart);
  assert.equal(liveHeart!.variableModPool, true);
  assert.equal(liveHeart!.maxRolledMods, 4);
  assert.equal(liveHeart!.lines.length, 3);
});

test('v1.047: Variable-Mod-Pool Unique math caps Top-N at 4, supports NOT exclusions, emits # Modifiers + m:"r" overlay, and evaluates pasted Heart of the Well items', () => {
  const db = createStarterDatabase();
  const statIndex = getOrBuildStatLookupIndex(db.tradeStats);
  const heart = db.uniques!.find((u) => u.name === 'Heart of the Well')!;
  const jewelCat = db.categories.find((c) => c.id === 'jewel.standard')!;
  const activeLines = getActiveUniqueLines(heart, 1);
  const baseLookup = buildCategoryBaseModLookup(db.modsByCategory['jewel.standard']);

  const resolvedMap = new Map(
    activeLines.rollableExplicits.map((st) => [
      st.id,
      resolveUniqueStatTradeId(st, 'jewel.standard', baseLookup, statIndex, {}),
    ])
  );

  // Pick 10 weighted candidates + 1 NOT exclusion
  const fireLine = activeLines.rollableExplicits.find((l) => l.rawText.includes('Extra Fire Damage'))!;
  const coldLine = activeLines.rollableExplicits.find((l) => l.rawText.includes('Extra Cold Damage'))!;
  const lightLine = activeLines.rollableExplicits.find((l) => l.rawText.includes('Extra Lightning Damage'))!;
  const chaosLine = activeLines.rollableExplicits.find((l) => l.rawText.includes('Extra Chaos Damage'))!;
  const critLine = activeLines.rollableExplicits.find((l) => l.rawText.includes('increased Critical Hit Chance'))!;
  const extraFive = activeLines.rollableExplicits
    .filter((l) => ![fireLine.id, coldLine.id, lightLine.id, chaosLine.id, critLine.id].includes(l.id))
    .slice(0, 6);
  const notLine = extraFive[5];

  const selectedStats: SelectedUniqueStatConfig[] = [
    fireLine,
    coldLine,
    lightLine,
    chaosLine,
    critLine,
    ...extraFive.slice(0, 5),
  ].map((l) => ({
    statLineId: l.id,
    multiplier: 1.0,
    direction: 'up' as const,
    required: false,
    reqValue: '',
  }));
  selectedStats.push({
    statLineId: notLine.id,
    multiplier: 1.0,
    direction: 'up',
    required: false,
    excluded: true,
    reqValue: '',
  });

  const selectedMap = new Map(selectedStats.map((s) => [s.statLineId, s]));
  const calc = calculateUniqueDeltaWeights({
    rollableStats: activeLines.rollableExplicits,
    selectedStatMap: selectedMap,
    resolvedStatByLineId: resolvedMap,
    perfectionPct: 75,
    variableModPool: true,
    maxRolledMods: 4,
    targetMatchedMods: 4,
  });

  // 10 selected pool candidates at Mult=1.0 -> Top-4 Theoretical Max MUST be 400 (NOT 1000!)
  assert.equal(calc.isVariableModPool, true);
  assert.equal(calc.effectiveN, 4);
  assert.equal(calc.topNMax, 400);
  assert.equal(calc.sMin, 0);
  assert.equal(calc.sMax, 400);
  assert.equal(calc.tradeMin, 300);
  assert.equal(calc.weightedFilters.length, 10);
  assert.equal(calc.notFilters.length, 1);
  assert.equal(calc.notStatCount, 1);

  // Standard weighting: w = 100 / max
  const fireWeight = calc.perStatWeightById.get(fireLine.id)!.roundedWeight;
  assert.equal(fireWeight, Number((100 / (fireLine.max ?? 1)).toFixed(3)));

  // Trade payload emits query.name = "Heart of the Well", rarity = "unique", weight + not + # Modifiers min: 4
  const modifiersStatId = resolveModifiersCountStatId(statIndex);
  assert.ok(modifiersStatId, 'Starter DB should have # Modifiers pseudo stat');
  const payload = buildTradePayload({
    category: jewelCat,
    uniqueName: heart.name,
    baseType: heart.baseType,
    allowSignedWeights: true,
    allowModifiersFilterOnUnique: true,
    modifiersStatId,
    weightedFilters: calc.weightedFilters,
    requiredFilters: calc.requiredFilters,
    notFilters: calc.notFilters,
    minWeightSum: calc.tradeMin,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      league: 'Standard',
      rarity: 'unique',
      modifiersMin: '4',
    },
    tradeCategories: db.tradeCategories,
  });
  assert.equal(payload.query.name, 'Heart of the Well');
  assert.equal(payload.query.type, 'Diamond');
  assert.equal(payload.query.filters.type_filters?.filters?.rarity?.option, 'unique');
  assert.ok(payload.query.stats.some((g) => g.type === 'weight' && g.value?.min === 300));
  assert.ok(payload.query.stats.some((g) => g.type === 'not' && g.filters.length === 1));
  assert.ok(
    payload.query.stats.some(
      (g) => g.type === 'and' && g.filters.some((f) => f.id === modifiersStatId && f.value?.min === 4)
    ),
    '# Modifiers min: 4 should emit on variable-pool Unique searches'
  );

  // Overlay emits m: 'r' and wMax: 400 for variable-pool Unique
  const overlay = buildUniqueTradeOverlayContext({
    label: heart.name,
    uMin: calc.sMin,
    uMax: calc.sMax,
    weightedStatCount: calc.weightedStatCount,
    variableModPool: calc.isVariableModPool,
  });
  assert.equal(overlay?.m, 'r');
  assert.equal(overlay?.wMax, 400);

  // Paste Item (Ctrl+C) evaluation on a max-rolled 4-mod Heart of the Well
  const pastedMaxItem = `Item Class: Jewels
Rarity: Unique
Heart of the Well
Diamond
--------
Item Level: 82
--------
Gain ${fireLine.max}% of Damage as Extra Fire Damage
Gain ${coldLine.max}% of Damage as Extra Cold Damage
Gain ${lightLine.max}% of Damage as Extra Lightning Damage
Gain ${chaosLine.max}% of Damage as Extra Chaos Damage`;

  const uniqueNameIndex = buildUniqueNameIndex(db.uniques!);
  const parsedPasted = parsePastedUniqueItem({
    rawText: pastedMaxItem,
    database: db,
    uniqueNameIndex,
    manualMappings: {},
  });
  assert.equal(parsedPasted.isUnique, true);
  assert.equal(parsedPasted.unique?.name, 'Heart of the Well');

  const evalMax = evaluatePastedUnique({
    parsed: parsedPasted,
    activeItemMode: 'unique',
    activeUnique: heart,
    activeSelectedStats: selectedStats,
    activeDeltaCalc: calc,
  });
  assert.equal(evalMax.matchesActiveSetup, true);
  assert.equal(evalMax.tradeWeightedScore, 400);
  assert.equal(evalMax.overallPerfectionPct, 100);
  assert.equal(evalMax.passesSetup, true);

  // Pasting an item that rolled the NOT-excluded mod fails setup!
  const notSampleText = notLine.rawText.replace(
    /\((-?\d+(?:\.\d+)?)\s*(?:-|–)\s*(-?\d+(?:\.\d+)?)\)/g,
    '$2'
  );
  const pastedWithNot = `Item Class: Jewels
Rarity: Unique
Heart of the Well
Diamond
--------
Item Level: 82
--------
Gain ${fireLine.max}% of Damage as Extra Fire Damage
Gain ${coldLine.max}% of Damage as Extra Cold Damage
Gain ${lightLine.max}% of Damage as Extra Lightning Damage
${notSampleText}`;
  const parsedWithNot = parsePastedUniqueItem({
    rawText: pastedWithNot,
    database: db,
    uniqueNameIndex,
    manualMappings: {},
  });
  const evalWithNot = evaluatePastedUnique({
    parsed: parsedWithNot,
    activeItemMode: 'unique',
    activeUnique: heart,
    activeSelectedStats: selectedStats,
    activeDeltaCalc: calc,
  });
  assert.equal(evalWithNot.passesSetup, false, 'Rolling a NOT-excluded mod on Heart of the Well must fail setup');

  // Share Setup (#s=...) preserves Unique targetMatchedMods & excluded flag
  const uniqueHash = encodeSharedSetupToHash({
    itemMode: 'unique',
    uniqueConfig: {
      uniqueId: heart.id,
      uniqueName: heart.name,
      baseType: heart.baseType,
      variant: 1,
      selectedStats,
      perfectionPct: 75,
      targetMatchedMods: 3,
    },
    categoryId: 'jewel',
    defenseSubtype: 'all',
    baseType: heart.baseType,
    maxIlvl: 82,
    selectedMods: [],
    categoryModById: new Map(),
    manualMappings: {},
    threshold: { ...DEFAULT_THRESHOLD_SETTINGS },
    filters: { ...DEFAULT_QUICK_FILTERS, rarity: 'unique', modifiersMin: '4' },
  });
  const decodedUnique = decodeSharedSetupFromHash(uniqueHash);
  assert.equal(decodedUnique?.uniqueConfig?.targetMatchedMods, 3);
  assert.equal(
    decodedUnique?.uniqueConfig?.selectedStats.some((s) => s.statLineId === notLine.id && s.excluded),
    true
  );
  assert.equal(decodedUnique?.filters.modifiersMin, '4');
});
