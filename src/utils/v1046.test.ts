import test from 'node:test';
import assert from 'node:assert/strict';

import { POE2_CATEGORIES } from '../data/categories';
import { createStarterDatabase } from '../data/starterDataset';
import { ModDefinition, SavedPreset } from '../types/poe2';
import { APP_VERSION } from '../version';
import { buildSavedPresetTradeOverlayContext, evaluatePinnedItemAgainstPreset } from './equippedEvaluator';
import { evaluateItemInPreset, parsePoe2ItemText } from './itemClipboardParser';
import { generateDefaultPresetMeta } from './presetMetaGenerator';
import {
  DEFAULT_QUICK_FILTERS,
  DEFAULT_THRESHOLD_SETTINGS,
  createBackupPayload,
  normalizeSavedSelectedMods,
  parseBackupJson,
} from './presetsStorage';
import {
  buildRarePresetAiPrompt,
  buildRarePresetExportPool,
  exportRarePresetToTsv,
  parseRarePresetTextImport,
} from './rarePresetTextCodec';
import { decodeSharedSetupFromHash, encodeSharedSetupToHash } from './shareSetup';
import { getOrBuildStatLookupIndex, resolveModTradeStat } from './statMatcher';
import { appendTradeOverlayHash, buildRareTradeOverlayContext } from './tradeOverlayContext';
import {
  POE2_TRADE_STAT_FILTER_BUDGET,
  buildTradePayload,
  buildTradeUrl,
  countEmittedTradeStatFilters,
} from './tradeUrlBuilder';
import {
  calculateSignedModWeight,
  calculateWeightedSumThreshold,
  computeModRollSummary,
  computeWaystoneRefRoll,
  computeWaystoneWeight,
  formatSignedNumberCompact,
  parseWaystoneMinScore,
} from './weightCalculator';

function makeMod(overrides: Partial<ModDefinition> & { id: string; text: string }): ModDefinition {
  return {
    group: overrides.group ?? overrides.id,
    categoryId: 'map.waystone',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tiers: [
      {
        id: `${overrides.id}::t1`,
        name: 'T1',
        tierNumber: 1,
        requiredLevel: 65,
        values: [{ min: 10, max: 20 }],
      },
    ],
    ...overrides,
  };
}

test('v1.046: APP_VERSION is 1.046 and sign-aware Waystone weight math works for positive, negative-roll, and zero-fallback mods', () => {
  assert.equal(APP_VERSION, '1.047');

  // 1. Positive roll span (e.g. 5..24% Monster Crit / Monster Speed) with negative Mult = -1.5 -> w = -6.25
  assert.equal(computeWaystoneRefRoll(5, 24), 24);
  assert.equal(computeWaystoneWeight(5, 24, -1.5), -6.25);

  // 2. Negative-only roll span (-10..-3% maximum Player Resistances) with negative Mult = -2.0 -> refRoll = -10, w = +20.0
  //    So a -10% roll gives (-10)*(+20.0) = -200 pts, and a -3% roll gives (-3)*(+20.0) = -60 pts!
  assert.equal(computeWaystoneRefRoll(-10, -3), -10);
  const maxResWeight = computeWaystoneWeight(-10, -3, -2.0);
  assert.equal(maxResWeight, 20);
  assert.equal(-10 * maxResWeight, -200);
  assert.equal(-3 * maxResWeight, -60);

  // 3. Positive roll span (35..55% Increased Pack Size / Harmless mod) with positive Mult = +0.8 -> w = +1.455
  assert.equal(computeWaystoneWeight(35, 55, 0.8), 1.455);
  assert.equal(Math.round(55 * 1.455 * 10) / 10, 80);

  // 4. Degenerate zero roll fallback -> refRoll = 1
  assert.equal(computeWaystoneRefRoll(0, 0), 1);
  assert.equal(computeWaystoneWeight(0, 0, -1.0), -100);

  // 5. computeModRollSummary populates negative signedRefRoll for negative-only tiers and preserves sign on Vmax override
  const negRollMod = makeMod({
    id: 'ws_max_res_neg',
    text: '#% maximum Player Resistances',
    affixType: 'suffix',
    tiers: [
      {
        id: 't1',
        name: 'of Exposure',
        tierNumber: 1,
        requiredLevel: 65,
        values: [{ min: -10, max: -3 }],
      },
    ],
  });
  const summaryNeg = computeModRollSummary(negRollMod, 85);
  assert.equal(summaryNeg.signedRefRoll, -10);
  assert.equal(calculateSignedModWeight(summaryNeg, -2.0, true), 20);
  assert.equal(calculateSignedModWeight(summaryNeg, -2.0, false), 0); // non-Waystone clamps negative mult to 0

  const summaryNegOverride = computeModRollSummary(negRollMod, 85, 12);
  assert.equal(summaryNegOverride.signedRefRoll, -12);
  assert.equal(calculateSignedModWeight(summaryNegOverride, -1.2, true), 10);

  // 6. parseWaystoneMinScore & formatSignedNumberCompact
  assert.equal(parseWaystoneMinScore(''), undefined);
  assert.equal(parseWaystoneMinScore('   '), undefined);
  assert.equal(parseWaystoneMinScore('-100'), -100);
  assert.equal(parseWaystoneMinScore('0'), 0);
  assert.equal(parseWaystoneMinScore('+100'), 100);
  assert.equal(parseWaystoneMinScore('-12,5'), -12.5);
  assert.equal(formatSignedNumberCompact(135), '+135');
  assert.equal(formatSignedNumberCompact(-140), '-140');
  assert.equal(formatSignedNumberCompact(0), '0');
});

test('v1.046: Trade payload emits signed Waystone weights, optional signed/zero/blank Min Score, default statgroup.0 desc sort, accurate 35-stat budget count, and omits #ew=', () => {
  const wsCat = POE2_CATEGORIES.find((c) => c.id === 'map.waystone')!;

  // 1. Blank Min Score (default): omits `value`, keeps `sort: { 'statgroup.0': 'desc' }`, emits negative + positive weights
  const payloadAny = buildTradePayload({
    category: wsCat,
    weightedFilters: [
      { statId: 'explicit.stat_bonus', weight: 1.455 },
      { statId: 'explicit.stat_penalty_pos_roll', weight: -6.25 },
      { statId: 'explicit.stat_penalty_neg_roll', weight: 20 },
    ],
    requiredFilters: [],
    notFilters: [
      { statId: 'explicit.stat_brick_1' },
      { statId: 'explicit.stat_brick_2' },
    ],
    minWeightSum: undefined,
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      waystoneTierMin: '15',
      sort: 'weight_desc',
    },
  });

  const weightGroupAny = payloadAny.query.stats.find((g) => g.type === 'weight');
  assert.ok(weightGroupAny, 'Expected weight stat group');
  assert.equal(weightGroupAny.value, undefined, 'Blank Min Score must omit weight group value');
  assert.deepEqual(
    weightGroupAny.filters.map((f) => [f.id, f.value?.weight]),
    [
      ['explicit.stat_bonus', 1.455],
      ['explicit.stat_penalty_pos_roll', -6.25],
      ['explicit.stat_penalty_neg_roll', 20],
    ]
  );
  assert.deepEqual(payloadAny.sort, { 'statgroup.0': 'desc' });
  assert.equal(POE2_TRADE_STAT_FILTER_BUDGET, 35);
  assert.equal(countEmittedTradeStatFilters(payloadAny), 5); // 3 weighted + 2 not

  // 2. Negative Min Score (-100) and Zero Min Score (0)
  const payloadNegMin = buildTradePayload({
    category: wsCat,
    weightedFilters: [{ statId: 'explicit.stat_penalty_pos_roll', weight: -6.25 }],
    requiredFilters: [],
    minWeightSum: -100,
    filters: { ...DEFAULT_QUICK_FILTERS, sort: 'weight_desc' },
  });
  assert.deepEqual(payloadNegMin.query.stats[0].value, { min: -100 });

  const payloadZeroMin = buildTradePayload({
    category: wsCat,
    weightedFilters: [{ statId: 'explicit.stat_bonus', weight: 2 }],
    requiredFilters: [],
    minWeightSum: 0,
    filters: { ...DEFAULT_QUICK_FILTERS, sort: 'weight_desc' },
  });
  assert.deepEqual(payloadZeroMin.query.stats[0].value, { min: 0 });

  // 3. Overlay context omits wMax (and therefore omits #ew= completely) for Waystones
  const wsOverlay = buildRareTradeOverlayContext({
    label: 'Waystone T15',
    weightedMax: 400,
    holisticResult: null,
    omitWeighted: true,
  });
  assert.equal(wsOverlay, null);
  const url = appendTradeOverlayHash(buildTradeUrl('Standard', payloadAny), wsOverlay);
  assert.ok(!url.includes('#ew='), `Expected #ew= omitted on Waystone signed URL, got ${url}`);
});

test('v1.046: Purpose-built Waystone 4-tier AI Prompt, signed TSV export/import (dot & comma decimals), bonus/penalty breakdown, and >35 Trade stat budget warning', () => {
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

  const exportedBlank = exportRarePresetToTsv({
    pool,
    selectedMods: [],
    scope: 'full',
    decimalSeparator: '.',
  });

  const prompt = buildRarePresetAiPrompt(exportedBlank.tsvText, {
    category: wsCat,
    baseType: '',
    defenseSubtype: 'all',
    maxIlvl: 85,
    waystoneTierMin: '15',
    waystoneTierMax: '16',
  });

  // Verify all 4-tier signed Waystone strategy guidance is present
  assert.match(prompt, /Least-Bad 6 Mods \+ Bonus Rewards/i);
  assert.match(prompt, /2–5 HARD BRICKS MAX/i);
  assert.match(prompt, /`-0\.5` to `-2\.5`/);
  assert.match(prompt, /`\+0\.5` to `\+1\.0`/);
  assert.match(prompt, /`\+0\.8` to `\+2\.5`/);
  assert.match(prompt, /<= 30 ROWS TOTAL/i);
  assert.match(prompt, /\|Mult\| >= 0\.5/);

  // Pick concrete Waystone mods from starter dataset
  const baseMods = wsMods.filter((m) => m.pool === 'base');
  assert.ok(baseMods.length >= 4, 'Expected at least 4 base Waystone mods in starter dataset');
  const modBonus = baseMods[0];
  const modPenaltyDot = baseMods[1];
  const modPenaltyComma = baseMods[2];
  const modBrick = baseMods[3];

  const sectionFor = (m: ModDefinition) =>
    m.affixType === 'prefix' ? 'BASE_PRE' : 'BASE_SUF';

  const pastedSignedTsv = [
    '```tsv',
    'Section\tMod\tMult\tMode',
    `${sectionFor(modBonus)}\t${modBonus.text}\t+0.8\t`,
    `${sectionFor(modPenaltyDot)}\t${modPenaltyDot.text}\t-1.5\t`,
    `${sectionFor(modPenaltyComma)}\t${modPenaltyComma.text}\t-2,0\t`,
    `${sectionFor(modBrick)}\t${modBrick.text}\t\tNOT`,
    '```',
  ].join('\n');

  const imported = parseRarePresetTextImport(pastedSignedTsv, pool, 'replace', []);
  assert.equal(imported.warnings.length, 0, `Unexpected warnings: ${imported.warnings.join('; ')}`);
  assert.equal(imported.bonusCount, 1);
  assert.equal(imported.penaltyCount, 2);
  assert.equal(imported.notCount, 1);
  assert.equal(imported.weightedCount, 3);
  assert.equal(imported.totalActiveCount, 4);
  assert.equal(imported.estimatedTradeStatCount, 4);
  assert.equal(
    imported.nextSelectedMods.find((s) => s.modId === modPenaltyComma.id)?.multiplier,
    -2
  );
  assert.equal(
    imported.nextSelectedMods.find((s) => s.modId === modPenaltyDot.id)?.multiplier,
    -1.5
  );

  // Export selected signed rows back to TSV and verify negative multipliers survive round-trip
  const reExported = exportRarePresetToTsv({
    pool,
    selectedMods: imported.nextSelectedMods,
    scope: 'selected',
    decimalSeparator: '.',
  });
  assert.match(reExported.tsvText, /\t-1\.5\t/);
  assert.match(reExported.tsvText, /\t-2\.0\t/);
  assert.match(reExported.tsvText, /\t\tNOT/);

  // Verify > 35 Trade stat filter budget warning triggers on oversized import
  const syntheticMods: ModDefinition[] = Array.from({ length: 38 }, (_, idx) => {
    const tag = String.fromCharCode(65 + Math.floor(idx / 26)) + String.fromCharCode(65 + (idx % 26));
    return makeMod({
      id: `ws_synth_${idx}`,
      text: `#% increased Synthetic Map ${tag} Rating`,
      tradeStatId: `explicit.stat_synth_${idx}`,
    });
  });
  const bigPool = buildRarePresetExportPool({
    category: wsCat,
    baseType: '',
    defenseSubtype: 'all',
    maxIlvl: 85,
    categoryMods: syntheticMods,
    categoryBases: [],
  });
  const bigTsv = [
    'Section\tMod\tMult\tMode',
    ...syntheticMods.map((m, i) => `BASE_PRE\t${m.text}\t${i < 20 ? '-1.0' : '0.8'}\t`),
  ].join('\n');
  const bigImport = parseRarePresetTextImport(bigTsv, bigPool, 'replace', []);
  assert.equal(bigImport.estimatedTradeStatCount, 38);
  assert.ok(
    bigImport.warnings.some((w) => /35\b.*stat filters/i.test(w.reason)),
    `Expected > 35 Trade stat filter warning, got: ${bigImport.warnings.map((w) => w.reason).join('; ')}`
  );
});

test('v1.046: Clipboard evaluation scores 6-mod Waystone with signed weights (including negative-roll max res) and flags NOT hard bricks as FAIL', () => {
  const starter = createStarterDatabase();
  const statIndex = getOrBuildStatLookupIndex(starter.tradeStats);
  const wsMods = starter.modsByCategory['map.waystone'] ?? [];

  const packSizeMod = wsMods.find((m) => m.pool === 'base' && /Pack Size in Map/i.test(m.text))!;
  const maxResMod = wsMods.find((m) => /maximum Player Resistances/i.test(m.text))!;
  const brickMod = wsMods.find(
    (m) => m.pool === 'base' && m.id !== packSizeMod?.id && m.id !== maxResMod?.id
  )!;
  assert.ok(packSizeMod && maxResMod && brickMod, 'Expected Waystone mods in starter dataset');

  // Force maxResMod summary check: verify whether starter maxResMod has negative tier or positive tier
  const maxResSummary = computeModRollSummary(maxResMod, 85);
  const packSummary = computeModRollSummary(packSizeMod, 85);
  const wPack = calculateSignedModWeight(packSummary, 1.0, true);
  const wMaxRes = calculateSignedModWeight(maxResSummary, -2.0, true);

  // Sample 6-mod Waystone WITHOUT hard brick:
  const cleanWaystoneText = [
    'Item Class: Waystones',
    'Rarity: Rare',
    'Blighted Path',
    'Waystone (Tier 15)',
    '--------',
    'Waystone Tier: 15',
    '--------',
    'Item Level: 80',
    '--------',
    '40% increased Pack Size in Map',
    '-10% maximum Player Resistances',
  ].join('\n');

  const parsedClean = parsePoe2ItemText(cleanWaystoneText, starter, []);
  assert.equal(parsedClean.categoryId, 'map.waystone');
  assert.equal(parsedClean.waystoneTier, 15);

  const resolvedSelected = [
    {
      mod: packSizeMod,
      multiplier: 1.0,
      mode: 'weighted' as const,
      required: false,
      reqMin: '',
      resolvedStatId: resolveModTradeStat(packSizeMod, statIndex, {}).statId,
    },
    {
      mod: maxResMod,
      multiplier: -2.0,
      mode: 'weighted' as const,
      required: false,
      reqMin: '',
      resolvedStatId: resolveModTradeStat(maxResMod, statIndex, {}).statId,
    },
    {
      mod: brickMod,
      multiplier: 1.0,
      mode: 'not' as const,
      required: false,
      reqMin: '',
      resolvedStatId: resolveModTradeStat(brickMod, statIndex, {}).statId,
    },
  ];

  const dummyCalc = calculateWeightedSumThreshold([1.0], DEFAULT_THRESHOLD_SETTINGS);

  // Evaluate with blank Min Score -> PASS, exact signed points
  const evalAny = evaluateItemInPreset({
    parsed: parsedClean,
    activeCategoryId: 'map.waystone',
    activeCategoryLabel: 'Waystone',
    resolvedSelectedMods: resolvedSelected,
    maxIlvl: 85,
    vmaxOverrides: {},
    thresholdCalc: dummyCalc,
    thresholdSettings: { ...DEFAULT_THRESHOLD_SETTINGS, waystoneMinScore: '' },
    database: starter,
    manualMappings: {},
  });

  assert.equal(evalAny.isWaystoneSignedScoring, true);
  assert.equal(evalAny.waystoneBonusCount, 1);
  assert.equal(evalAny.waystonePenaltyCount, 1);
  assert.equal(evalAny.minThreshold, undefined);
  assert.equal(evalAny.overallPassed, true);

  const packRow = evalAny.rows.find((r) => r.mod.id === packSizeMod.id)!;
  const maxResRow = evalAny.rows.find((r) => r.mod.id === maxResMod.id)!;
  assert.ok(packRow.points > 0, `Expected positive points for bonus mod, got ${packRow.points}`);
  assert.ok(
    maxResRow.points < 0,
    `Expected NEGATIVE points for penalized -10% max res (w=${wMaxRes}), got ${maxResRow.points}`
  );
  assert.equal(
    evalAny.itemScore,
    Math.round((packRow.points + maxResRow.points) * 10) / 10
  );
  assert.equal(packRow.weight, wPack);
  assert.equal(maxResRow.weight, wMaxRes);

  // Evaluate with Min Score = +100 -> FAIL (since penalty drags net score below +100)
  const evalStrict = evaluateItemInPreset({
    parsed: parsedClean,
    activeCategoryId: 'map.waystone',
    activeCategoryLabel: 'Waystone',
    resolvedSelectedMods: resolvedSelected,
    maxIlvl: 85,
    vmaxOverrides: {},
    thresholdCalc: dummyCalc,
    thresholdSettings: { ...DEFAULT_THRESHOLD_SETTINGS, waystoneMinScore: '100' },
    database: starter,
    manualMappings: {},
  });
  assert.equal(evalStrict.minThreshold, 100);
  assert.equal(evalStrict.passesThreshold, false);
  assert.equal(evalStrict.overallPassed, false);

  // Evaluate Waystone containing the NOT hard brick mod -> immediate FAIL even with blank Min Score
  const brickedText = `${cleanWaystoneText}\n${brickMod.text.replace('#', '25')}`;
  const parsedBricked = parsePoe2ItemText(brickedText, starter, []);
  const evalBricked = evaluateItemInPreset({
    parsed: parsedBricked,
    activeCategoryId: 'map.waystone',
    activeCategoryLabel: 'Waystone',
    resolvedSelectedMods: resolvedSelected,
    maxIlvl: 85,
    vmaxOverrides: {},
    thresholdCalc: dummyCalc,
    thresholdSettings: { ...DEFAULT_THRESHOLD_SETTINGS, waystoneMinScore: '' },
    database: starter,
    manualMappings: {},
  });
  assert.equal(evalBricked.allNotsPassed, false);
  assert.equal(evalBricked.overallPassed, false);
});

test('v1.046: Negative multipliers & waystoneMinScore persist across Saved Presets, .json Backups, #s= Share Links, Smart Meta, and Equipped Evaluator', () => {
  const starter = createStarterDatabase();
  const wsCat = POE2_CATEGORIES.find((c) => c.id === 'map.waystone')!;
  const wsMods = starter.modsByCategory['map.waystone'] ?? [];
  const modA = wsMods[0];
  const modB = wsMods[1];
  const modC = wsMods[2];

  // 1. normalizeSavedSelectedMods preserves negative mult only when allowNegative = true
  const savedWaystoneMods = normalizeSavedSelectedMods(
    [
      { modId: modA.id, multiplier: 0.8 },
      { modId: modB.id, multiplier: -1.5 },
      { modId: modC.id, multiplier: 1.0, mode: 'not' },
    ],
    true
  );
  assert.equal(savedWaystoneMods[1].multiplier, -1.5);

  const savedNonWaystoneMods = normalizeSavedSelectedMods(
    [{ modId: modB.id, multiplier: -1.5 }],
    false
  );
  assert.equal(savedNonWaystoneMods[0].multiplier, 1.0);

  // 2. JSON Backup round-trip preserves negative mult + waystoneMinScore, and upgrades legacy v1.045 preset safely
  const wsPreset: SavedPreset = {
    id: 'ws-signed-1',
    name: 'T15 Signed Farming',
    folderId: null,
    order: 0,
    createdAt: '2026-12-23T00:00:00.000Z',
    updatedAt: '2026-12-23T00:00:00.000Z',
    categoryId: 'map.waystone',
    defenseSubtype: 'all',
    maxIlvl: 85,
    selectedMods: savedWaystoneMods,
    threshold: {
      ...DEFAULT_THRESHOLD_SETTINGS,
      waystoneMinScore: '-100',
    },
    filters: {
      ...DEFAULT_QUICK_FILTERS,
      waystoneTierMin: '15',
    },
    tradeUrl: 'https://www.pathofexile.com/trade2/search/poe2/Standard',
  };

  const legacyPresetWithoutMinScore: SavedPreset = {
    ...wsPreset,
    id: 'ws-legacy-1045',
    threshold: {
      targetMatchedMods: 4,
      targetPerfectionPct: 80,
      manualMinOverride: '',
      isMinCleared: false,
    },
  };

  const backupJson = JSON.stringify(
    createBackupPayload([], [wsPreset, legacyPresetWithoutMinScore], {})
  );
  const restored = parseBackupJson(backupJson);
  const restoredWs = restored.presets.find((p) => p.id === 'ws-signed-1')!;
  const restoredLegacy = restored.presets.find((p) => p.id === 'ws-legacy-1045')!;

  assert.equal(restoredWs.selectedMods[1].multiplier, -1.5);
  assert.equal(restoredWs.threshold.waystoneMinScore, '-100');
  assert.equal(restoredLegacy.threshold.waystoneMinScore, '');

  // 3. #s= Share Link round-trip preserves negative multipliers and waystoneMinScore
  const modById = new Map(wsMods.map((m) => [m.id, m]));
  const hash = encodeSharedSetupToHash({
    itemMode: 'rare',
    categoryId: 'map.waystone',
    defenseSubtype: 'all',
    maxIlvl: 85,
    selectedMods: [
      { modId: modA.id, multiplier: 0.8, mode: 'weighted', required: false, reqMin: '' },
      { modId: modB.id, multiplier: -2.0, mode: 'weighted', required: false, reqMin: '' },
      { modId: modC.id, multiplier: 1.0, mode: 'not', required: false, reqMin: '' },
    ],
    categoryModById: modById,
    manualMappings: {},
    threshold: { ...DEFAULT_THRESHOLD_SETTINGS, waystoneMinScore: '-100' },
    filters: { ...DEFAULT_QUICK_FILTERS, waystoneTierMin: '15' },
  });
  const decoded = decodeSharedSetupFromHash(hash)!;
  assert.ok(decoded);
  assert.equal(decoded.selectedMods[1].multiplier, -2.0);
  assert.equal(decoded.threshold.waystoneMinScore, '-100');

  // 4. Smart preset meta generator formats signed Waystone summary cleanly
  const meta = generateDefaultPresetMeta({
    itemMode: 'rare',
    category: wsCat,
    defenseSubtype: 'all',
    baseType: '',
    selectedMods: [
      { config: { modId: modA.id, multiplier: 0.8, mode: 'weighted', required: false, reqMin: '' }, mod: modA },
      { config: { modId: modB.id, multiplier: -1.5, mode: 'weighted', required: false, reqMin: '' }, mod: modB },
      { config: { modId: modC.id, multiplier: 1.0, mode: 'not', required: false, reqMin: '' }, mod: modC },
    ],
    countGroupMins: {},
    thresholdSettings: { ...DEFAULT_THRESHOLD_SETTINGS, waystoneMinScore: '-100' },
    filters: { ...DEFAULT_QUICK_FILTERS, waystoneTierMin: '15' },
  });
  assert.match(meta.defaultName, /≥-100/);
  assert.match(meta.defaultNote, /Signed \(\+1\/-1, Min ≥ -100\)/);

  // 5. Saved Preset overlay context omits #ew= for Waystone and pinned evaluator runs cleanly
  const savedOverlay = buildSavedPresetTradeOverlayContext(wsPreset, starter);
  assert.equal(savedOverlay, null);

  const pinnedEval = evaluatePinnedItemAgainstPreset(
    'Item Class: Waystones\nRarity: Rare\nTest Map\nWaystone (Tier 15)\n--------\nWaystone Tier: 15\n--------\n40% increased Pack Size in Map',
    wsPreset,
    starter
  );
  assert.equal(pinnedEval.isValid, true);
  assert.equal(pinnedEval.weightedPerfectionPct, null);
});
