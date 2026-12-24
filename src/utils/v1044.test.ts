import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_VERSION } from '../version';
import { createStarterDatabase } from '../data/starterDataset';
import { CURRENT_REPOE_SCHEMA_VERSION } from './repoeParser';
import { buildStatLookupIndex, parseTradeStatsJson } from './statMatcher';
import { buildTradePayload, buildTradeUrl } from './tradeUrlBuilder';
import {
  appendTradeOverlayHash,
  buildUniqueTradeOverlayContext,
  decodeTradeOverlayContext,
} from './tradeOverlayContext';
import {
  ResolvedUniqueStatTradeResult,
  buildCategoryBaseModLookup,
  buildUniqueNameIndex,
  deduplicateUniqueLinesByTradeId,
  getActiveUniqueLines,
  parsePob2UniquesLua,
  resolveUniqueStatTradeId,
} from './uniqueParser';
import { DEFAULT_QUICK_FILTERS } from './presetsStorage';
import { calculateUniqueDeltaWeights } from './uniqueMath';
import { evaluatePastedUnique, parsePastedUniqueItem } from './uniqueClipboardParser';
import { hydrateUniquePresetAgainstDb } from './presetHydration';
import {
  DEFAULT_PRESETS_SIDEBAR_WIDTH,
  MAX_PRESETS_SIDEBAR_WIDTH_CAP,
  MIN_PRESETS_SIDEBAR_WIDTH,
  SIDEBAR_VIEW_MODE_STORAGE_KEY,
  SIDEBAR_WIDTH_STORAGE_KEY,
  clampPresetsSidebarWidth,
  loadPresetsSidebarViewMode,
  loadPresetsSidebarWidth,
  normalizePresetsSidebarViewMode,
  savePresetsSidebarViewMode,
  savePresetsSidebarWidth,
} from './sidebarLayout';
import { UniqueStatLine } from '../types/poe2';

test('v1.044: APP_VERSION is 1.045 and CURRENT_REPOE_SCHEMA_VERSION is 15', () => {
  assert.equal(APP_VERSION, '1.047');
  assert.equal(CURRENT_REPOE_SCHEMA_VERSION, 16);
});

test('v1.044: Fellflight promotes scalable Grants Skill: Level (1-20) Rend to rollable IMPLICIT ROLLS with skill.rend, Delta Math, Overlay & Clipboard scoring', () => {
  const db = createStarterDatabase();
  const statIndex = buildStatLookupIndex(db.tradeStats);
  const uniqueIndex = buildUniqueNameIndex(db.uniques);

  const fellflight = (db.uniques ?? []).find((u) => u.name === 'Fellflight');
  assert.ok(fellflight, 'Fellflight must be present in starter database');
  assert.equal(fellflight.baseType, 'Stellar Amulet');
  assert.equal(fellflight.categoryId, 'accessory.amulet');

  const active = getActiveUniqueLines(fellflight);
  assert.equal(active.rollableImplicits.length, 2, 'Both Rend (1-20) and +(5-7) all Attributes must be rollable implicits');

  const rendLine = active.rollableImplicits.find((l) => /Rend/i.test(l.normalizedTemplate));
  assert.ok(rendLine, 'Grants Skill: Level (1-20) Rend must be in rollableImplicits');
  assert.equal(rendLine.isFixed, false);
  assert.equal(rendLine.ilvlScaled, true);
  assert.equal(rendLine.min, 1);
  assert.equal(rendLine.max, 20);
  assert.equal(rendLine.normalizedTemplate, 'Grants Skill: Level # Rend');
  assert.equal(
    active.fixedLines.some((l) => /Rend/i.test(l.rawText)),
    false,
    'Scalable Rend must NOT appear in FIXED / UNSCALABLE STATS'
  );

  // Resolves to skill.rend via both starter stats and live EE2 stats.ndjson format
  const catBaseLookup = buildCategoryBaseModLookup(db.modsByCategory[fellflight.categoryId]);
  const resolvedRend = resolveUniqueStatTradeId(
    rendLine,
    fellflight.categoryId,
    catBaseLookup,
    statIndex,
    {}
  );
  assert.equal(resolvedRend.statId, 'skill.rend');

  // Also verify live EE2 stats.ndjson & official Trade JSON parse `skill.*` entries cleanly
  const ee2Parsed = parseTradeStatsJson(
    JSON.stringify({
      ref: 'Grants Skill: Level # Rend',
      matchers: [{ string: 'Grants Skill: Level # Rend' }],
      trade: { ids: { skill: ['skill.rend'] } },
    })
  );
  assert.equal(ee2Parsed.entries.length, 1);
  assert.equal(ee2Parsed.entries[0].id, 'skill.rend');
  assert.equal(ee2Parsed.entries[0].type, 'skill');

  // Delta Math, Trade Payload, and #ew=... Overlay Context
  const allRollable = [...active.rollableImplicits, ...active.rollableExplicits];
  const resolvedMap = new Map(
    allRollable.map((st) => [
      st.id,
      resolveUniqueStatTradeId(st, fellflight.categoryId, catBaseLookup, statIndex, {}),
    ])
  );
  const selectedStats = [
    {
      statLineId: rendLine.id,
      multiplier: 1.5,
      direction: 'up' as const,
      required: true,
      reqValue: '18',
    },
  ];
  const delta = calculateUniqueDeltaWeights({
    rollableStats: allRollable,
    selectedStatMap: new Map(selectedStats.map((s) => [s.statLineId, s])),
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

  // delta = 19, mult = 1.5 -> w = 150/19 = 7.895, sMin = 7.895*1 = 7.9, sMax = 7.895*20 = 157.9
  assert.equal(delta.weightedFilters.length, 1);
  assert.equal(delta.weightedFilters[0].statId, 'skill.rend');
  assert.equal(delta.weightedFilters[0].weight, 7.895);
  assert.equal(delta.requiredFilters.length, 1);
  assert.equal(delta.requiredFilters[0].statId, 'skill.rend');
  assert.equal(delta.requiredFilters[0].min, 18);

  const payload = buildTradePayload({
    category: {
      id: 'accessory.amulet',
      label: 'Amulet',
      group: 'jewellery',
      hasDefenseSubtypes: false,
      isWeapon: false,
      defaultTags: ['amulet'],
    },
    uniqueName: fellflight.name,
    allowSignedWeights: true,
    weightedFilters: delta.weightedFilters,
    requiredFilters: delta.requiredFilters,
    minWeightSum: delta.tradeMin,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      league: 'Fate of the Vaal',
      rarity: 'unique',
    },
  });
  const weightGroup = payload.query.stats.find((g) => g.type === 'weight');
  assert.ok(weightGroup);
  assert.equal(weightGroup.filters[0].id, 'skill.rend');
  assert.equal(weightGroup.filters[0].value?.weight, 7.895);

  const overlayCtx = buildUniqueTradeOverlayContext({
    label: fellflight.name,
    uMin: delta.sMin,
    uMax: delta.sMax,
    weightedStatCount: delta.weightedStatCount,
  });
  assert.ok(overlayCtx);
  const urlWithHash = appendTradeOverlayHash(
    buildTradeUrl('Fate of the Vaal', payload),
    overlayCtx
  );
  const hashFragment = urlWithHash.split('#ew=')[1] ?? '';
  const decodedOverlay = decodeTradeOverlayContext(hashFragment);
  assert.ok(decodedOverlay);
  assert.equal(decodedOverlay.m, 'u');
  assert.equal(decodedOverlay.n, 'Fellflight');
  assert.equal(decodedOverlay.uMin, delta.sMin);
  assert.equal(decodedOverlay.uMax, delta.sMax);

  // Paste Item (Ctrl+C): Grants Skill: Level 19 Rend scores 19 -> 94.7% and passes REQ >= 18
  const pastedFellflight = `Item Class: Amulets
Rarity: Unique
Fellflight
Stellar Amulet
--------
Requirements:
Level: 42
--------
Item Level: 81
--------
Grants Skill: Level 19 Rend (implicit)
+6 to all Attributes (implicit)
--------
Adds 7 to 14 Fire damage to Attacks
Adds 1 to 20 Lightning damage to Attacks
38% increased Flammability Magnitude
28% increased chance to Shock
Gain a Power Charge every 3 seconds while Sprinting
Gain 2 Rage per second while Sprinting
Feral`;

  const parsedPaste = parsePastedUniqueItem({
    rawText: pastedFellflight,
    database: db,
    uniqueNameIndex: uniqueIndex,
    manualMappings: {},
    statLookupIndex: statIndex,
  });
  assert.equal(parsedPaste.isUnique, true);
  assert.equal(parsedPaste.itemName, 'Fellflight');
  const rendMatch = parsedPaste.matchedStats.find((m) => m.statLine.id === rendLine.id);
  assert.ok(rendMatch && rendMatch.matched);
  assert.equal(rendMatch.rolledValue, 19);
  assert.equal(rendMatch.tradeStat.statId, 'skill.rend');

  const evaluated = evaluatePastedUnique({
    parsed: parsedPaste,
    activeItemMode: 'unique',
    activeUnique: fellflight,
    activeSelectedStats: selectedStats,
    activeDeltaCalc: delta,
  });
  assert.equal(evaluated.matchesActiveSetup, true);
  assert.equal(evaluated.passesSetup, true);
  assert.equal(evaluated.failedReqCount, 0);
  const rendEvalRow = evaluated.rows.find((r) => r.statLine.id === rendLine.id)!;
  assert.equal(rendEvalRow.statPerfectionPct, 94.7);
});

test('v1.044: Legionstride excludes legacy Version: patch-history mods and has zero duplicate explicit.stat_915769802', () => {
  const db = createStarterDatabase();
  const statIndex = buildStatLookupIndex(db.tradeStats);
  const legionstride = (db.uniques ?? []).find((u) => u.name === 'Legionstride');
  assert.ok(legionstride, 'Legionstride must be present in starter database');
  assert.equal(legionstride.baseType, 'Rough Greaves');
  assert.equal(legionstride.variants.length, 0, 'Patch Version: lines must NOT pollute selectable Variants');

  const active = getActiveUniqueLines(legionstride);
  assert.equal(active.rollableImplicits.length, 0);
  assert.equal(
    active.rollableExplicits.length,
    2,
    'Legionstride Current version must have ONLY 2 rollable explicits: +(50-70) Armour & +(50-70) Stun Threshold'
  );

  const templates = active.rollableExplicits.map((l) => l.rawText);
  assert.deepEqual(templates, ['+(50-70) to Armour', '+(50-70) to Stun Threshold']);
  assert.equal(
    active.rollableExplicits.some((l) => /increased Armour/i.test(l.rawText)),
    false,
    'Obsolete {version:1}(50-80)% increased Armour must be excluded'
  );
  assert.equal(
    active.rollableExplicits.filter((l) => /Stun Threshold/i.test(l.rawText)).length,
    1,
    'Legacy {version:1}+(30-50) to Stun Threshold must be excluded'
  );

  // Ensure both Version: and Variant: together work cleanly AND Implicits: N counts legacy version lines accurately
  const hybridLua = `
[[
Test Hybrid Relic Boots
Rough Greaves
Version: Pre 0.1.1
Version: Current
Variant: Fire Version
Variant: Cold Version
Implicits: 2
{version:1}+(10-20)% to Fire Resistance
{version:2}+(20-30)% to Fire Resistance
{version:1}+(10-20) to maximum Life
{version:2}{variant:1}+(50-80) to maximum Life
{version:2}{variant:2}+(60-90) to maximum Mana
]]
`;
  const parsedHybrid = parsePob2UniquesLua(hybridLua, 'boots.lua');
  assert.equal(parsedHybrid.length, 1);
  assert.deepEqual(parsedHybrid[0].variants, ['Fire Version', 'Cold Version']);
  const v1 = getActiveUniqueLines(parsedHybrid[0], 1);
  assert.equal(v1.rollableImplicits.length, 1);
  assert.equal(v1.rollableImplicits[0].rawText, '+(20-30)% to Fire Resistance');
  assert.equal(v1.rollableExplicits.length, 1);
  assert.equal(v1.rollableExplicits[0].rawText, '+(50-80) to maximum Life');

  // Verify preset hydration remaps shifted ordinals cleanly (e.g. old exp::3 -> new exp::1)
  const hydrated = hydrateUniquePresetAgainstDb({
    presetName: 'Legionstride Setup',
    uniqueConfig: {
      uniqueId: legionstride.id,
      uniqueName: legionstride.name,
      baseType: legionstride.baseType,
      variant: 1,
      perfectionPct: 75,
      selectedStats: [
        {
          statLineId: 'exp::3::+# to stun threshold',
          multiplier: 1.2,
          direction: 'up',
          required: false,
          reqValue: '',
        },
      ],
      vaalMods: [],
      vaalCountGroupMins: {},
      manualMinOverride: '',
      isMinCleared: false,
    },
    database: db,
  });
  assert.equal(hydrated.skippedStatCount, 0);
  assert.equal(hydrated.config.selectedStats.length, 1);
  assert.equal(hydrated.config.selectedStats[0].statLineId, active.rollableExplicits[1].id);
  assert.equal(hydrated.config.selectedStats[0].multiplier, 1.2);

  // Verify stat ID resolution on Legionstride has unique Trade IDs
  const catBaseLookup = buildCategoryBaseModLookup(db.modsByCategory[legionstride.categoryId]);
  const stunId = resolveUniqueStatTradeId(
    active.rollableExplicits[1],
    legionstride.categoryId,
    catBaseLookup,
    statIndex,
    {}
  ).statId;
  assert.equal(stunId, 'explicit.stat_915769802');
});

test('v1.044: Generic Unique deduplication (template + tradeStatId) and Unique duplicate-ID guards in uniqueMath & tradeUrlBuilder', () => {
  const dupLines: UniqueStatLine[] = [
    {
      id: 'exp::0::+# to stun threshold',
      rawText: '+(30-50) to Stun Threshold',
      normalizedTemplate: '+# to Stun Threshold',
      section: 'explicit',
      isFixed: false,
      isDualRange: false,
      min: 30,
      max: 50,
      defaultDirection: 'up',
    },
    {
      id: 'exp::1::+# to stun threshold',
      rawText: '+(50-70) to Stun Threshold',
      normalizedTemplate: '+# to Stun Threshold',
      section: 'explicit',
      isFixed: false,
      isDualRange: false,
      min: 50,
      max: 70,
      defaultDirection: 'up',
    },
  ];
  const resolvedMap = new Map<string, ResolvedUniqueStatTradeResult>([
    [
      'exp::0::+# to stun threshold',
      {
        statId: 'explicit.stat_915769802',
        isManual: false,
        source: 'trade_index',
        allSameTextCandidates: [],
      },
    ],
    [
      'exp::1::+# to stun threshold',
      {
        statId: 'explicit.stat_915769802',
        isManual: false,
        source: 'trade_index',
        allSameTextCandidates: [],
      },
    ],
  ]);

  // 1. deduplicateUniqueLinesByTradeId keeps ONLY the latest active line
  const deduped = deduplicateUniqueLinesByTradeId(dupLines, resolvedMap);
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].id, 'exp::1::+# to stun threshold');
  assert.equal(deduped[0].min, 50);
  assert.equal(deduped[0].max, 70);

  // 2. uniqueMath guard never double-counts duplicate statIds even if caller passes duplicates
  const delta = calculateUniqueDeltaWeights({
    rollableStats: dupLines,
    selectedStatMap: new Map(
      dupLines.map((l) => [
        l.id,
        { statLineId: l.id, multiplier: 1, direction: 'up' as const, required: false, reqValue: '' },
      ])
    ),
    resolvedStatByLineId: resolvedMap,
    vaalMods: [],
    selectedVaalMods: [],
    vaalCountGroupMins: {},
    vaalStatIdByModId: new Map(),
    maxIlvl: 85,
    vmaxOverrides: {},
    perfectionPct: 50,
    manualMinOverride: '',
    isMinCleared: false,
  });
  assert.equal(delta.weightedFilters.length, 1);
  assert.equal(delta.weightedStatCount, 1);

  // 3. tradeUrlBuilder Unique guard never emits duplicate IDs or sums duplicate Unique weights
  const payload = buildTradePayload({
    category: {
      id: 'armour.boots',
      label: 'Boots',
      group: 'armour',
      hasDefenseSubtypes: true,
      isWeapon: false,
      defaultTags: ['boots'],
    },
    uniqueName: 'Legionstride',
    allowSignedWeights: true,
    weightedFilters: [
      { statId: 'explicit.stat_915769802', weight: 5 },
      { statId: 'explicit.stat_915769802', weight: 5 },
    ],
    minWeightSum: 300,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      league: 'Standard',
      rarity: 'unique',
    },
  });
  const weightGroup = payload.query.stats.find((g) => g.type === 'weight')!;
  assert.equal(weightGroup.filters.length, 1);
  assert.equal(weightGroup.filters[0].id, 'explicit.stat_915769802');
  assert.equal(weightGroup.filters[0].value?.weight, 5, 'Must NOT sum duplicate Unique stat ID weights to 10');
});

test('v1.044: Saved Presets sidebar width clamping & Compact/Detailed view mode localStorage persistence', () => {
  // Width clamping rules: [200, min(720, viewport * 0.55)]
  assert.equal(clampPresetsSidebarWidth(120, 1920), MIN_PRESETS_SIDEBAR_WIDTH);
  assert.equal(clampPresetsSidebarWidth(900, 1920), MAX_PRESETS_SIDEBAR_WIDTH_CAP);
  assert.equal(clampPresetsSidebarWidth(650, 1000), 550);
  assert.equal(clampPresetsSidebarWidth(480, 1920), 480);
  assert.equal(clampPresetsSidebarWidth(Number.NaN, 1920), DEFAULT_PRESETS_SIDEBAR_WIDTH);
  assert.equal(clampPresetsSidebarWidth(Number.POSITIVE_INFINITY, 1920), DEFAULT_PRESETS_SIDEBAR_WIDTH);

  // View mode normalization defaults to 'compact'
  assert.equal(normalizePresetsSidebarViewMode(null), 'compact');
  assert.equal(normalizePresetsSidebarViewMode(''), 'compact');
  assert.equal(normalizePresetsSidebarViewMode('unknown'), 'compact');
  assert.equal(normalizePresetsSidebarViewMode('compact'), 'compact');
  assert.equal(normalizePresetsSidebarViewMode('detailed'), 'detailed');

  // Round-trip persistence against an in-memory mock Storage
  const mem = new Map<string, string>();
  const mockStorage: Pick<Storage, 'getItem' | 'setItem'> = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => {
      mem.set(k, v);
    },
  };

  assert.equal(loadPresetsSidebarWidth(1920, mockStorage), DEFAULT_PRESETS_SIDEBAR_WIDTH);
  assert.equal(loadPresetsSidebarViewMode(mockStorage), 'compact');

  savePresetsSidebarWidth(540, mockStorage);
  assert.equal(mem.get(SIDEBAR_WIDTH_STORAGE_KEY), '540');
  assert.equal(loadPresetsSidebarWidth(1920, mockStorage), 540);
  // Clamps down cleanly when later opened on a narrower 900px viewport (900 * 0.55 = 495)
  assert.equal(loadPresetsSidebarWidth(900, mockStorage), 495);

  savePresetsSidebarViewMode('detailed', mockStorage);
  assert.equal(mem.get(SIDEBAR_VIEW_MODE_STORAGE_KEY), 'detailed');
  assert.equal(loadPresetsSidebarViewMode(mockStorage), 'detailed');

  savePresetsSidebarViewMode('compact', mockStorage);
  assert.equal(loadPresetsSidebarViewMode(mockStorage), 'compact');
});
