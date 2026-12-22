import test from 'node:test';
import assert from 'node:assert/strict';
import { createStarterDatabase } from '../data/starterDataset';
import { POE2_CATEGORIES } from '../data/categories';
import { APP_VERSION } from '../version';
import { SelectedModConfig } from '../types/poe2';
import { getOrBuildStatLookupIndex } from './statMatcher';
import { buildAllPseudoMods } from './pseudoResistances';
import { calculateHolisticTarget } from './holisticEngine';
import { isModEligibleForBaseType, isModEligibleForDefense } from './weightCalculator';
import { AI_PROMPT_EXCLUDED_PSEUDO_MOD_TEXTS } from './metaPresetTextCodec';
import {
  buildRarePresetAiPrompt,
  buildRarePresetExportPool,
  buildRarePresetTsvFilename,
  exportRarePresetToTsv,
  isFarmingUtilityCategory,
  parseRarePresetTextImport,
} from './rarePresetTextCodec';

test('v1.043: APP_VERSION is 1.043 and isFarmingUtilityCategory classifies all categories accurately', () => {
  assert.equal(APP_VERSION, '1.044');

  for (const id of ['map.tablet', 'sanctum.relic', 'flask.charm', 'flask.life', 'flask.mana']) {
    assert.equal(isFarmingUtilityCategory(id), true, `Expected ${id} to be farming/utility`);
  }

  for (const id of [
    'armour.chest',
    'armour.gloves',
    'armour.boots',
    'weapon.bow',
    'accessory.ring',
    'jewel.standard',
    'jewel.timelost',
  ]) {
    assert.equal(isFarmingUtilityCategory(id), false, `Expected ${id} to be combat gear/jewel`);
  }
});

test('v1.043: Precursor Tablet -> Ritual Tablet narrowed export includes strictly Ritual mods, no PSEUDO, and serializes Mult/REQ/REQ:min/NOT + EU decimals', () => {
  const db = createStarterDatabase();
  const tabletCat = POE2_CATEGORIES.find((c) => c.id === 'map.tablet')!;
  const allTabletMods = db.modsByCategory['map.tablet'] ?? [];
  const tabletBases = db.basesByCategory?.['map.tablet'] ?? [];

  const ritualMods = allTabletMods.filter((m) =>
    isModEligibleForBaseType(m, 'Ritual Tablet', tabletBases)
  );
  const breachOnlyMod = allTabletMods.find(
    (m) =>
      isModEligibleForBaseType(m, 'Breach Tablet', tabletBases) &&
      !isModEligibleForBaseType(m, 'Ritual Tablet', tabletBases)
  );

  assert.ok(ritualMods.length > 0, 'Expected Ritual Tablet mods in starter dataset');
  assert.ok(breachOnlyMod, 'Expected at least one Breach-only tablet mod for negative check');
  assert.ok(
    ritualMods.length < allTabletMods.length,
    `Expected Ritual Tablet narrowed pool (${ritualMods.length}) < full Tablet pool (${allTabletMods.length})`
  );

  // Starter dataset has 3 generic tablet prefixes + 1 Ritual suffix; supplement with a 2nd Ritual suffix
  const extraRitualSuffix = {
    ...ritualMods.find((m) => m.affixType === 'suffix')!,
    id: 'test_ritual_tribute_suf',
    text: '#% increased Tribute gained from Ritual Altars in your Maps',
  };
  const ritualModsWithExtra = [...ritualMods, extraRitualSuffix];
  const allTabletModsWithExtra = [...allTabletMods, extraRitualSuffix];

  const preMod = ritualModsWithExtra.find((m) => m.affixType === 'prefix')!;
  const sufMod1 = ritualModsWithExtra.find((m) => m.affixType === 'suffix')!;
  const sufMod2 = ritualModsWithExtra.find(
    (m) => m.affixType === 'suffix' && m.id !== sufMod1.id
  )!;
  assert.ok(preMod && sufMod1 && sufMod2);

  const selectedMods: SelectedModConfig[] = [
    { modId: preMod.id, multiplier: 1.5, mode: 'weighted', required: false, reqMin: '' },
    { modId: sufMod1.id, multiplier: 1.25, mode: 'req', required: true, reqMin: '3' },
    { modId: sufMod2.id, multiplier: 0, mode: 'not', required: false, reqMin: '' },
  ];

  const pool = buildRarePresetExportPool({
    category: tabletCat,
    baseType: 'Ritual Tablet',
    defenseSubtype: 'all',
    maxIlvl: 85,
    categoryMods: ritualModsWithExtra,
    selectedMods,
    allCategoryMods: allTabletModsWithExtra,
    categoryBases: tabletBases,
  });

  // Full pool export (dot decimals)
  const fullDot = exportRarePresetToTsv({
    pool,
    selectedMods,
    scope: 'full',
    decimalSeparator: '.',
  });
  const lines = fullDot.tsvText.split('\n');
  assert.equal(lines[0], 'Section\tMod\tMult\tMode\tRange');
  assert.equal(fullDot.rowCount, pool.entries.length);
  assert.equal(fullDot.selectedCount, 3);
  assert.equal(
    lines.some((l) => l.startsWith('PSEUDO\t')),
    false,
    'Precursor Tablet export must omit empty PSEUDO section'
  );
  assert.equal(
    fullDot.tsvText.includes(breachOnlyMod.text),
    false,
    'Ritual Tablet export must NOT leak Breach-only mods'
  );

  // Verify serialized rows for weighted, REQ:3, and NOT
  const preLine = lines.find((l) => l.includes(`\t${preMod.text}\t`))!;
  const suf1Line = lines.find((l) => l.includes(`\t${sufMod1.text}\t`))!;
  const suf2Line = lines.find((l) => l.includes(`\t${sufMod2.text}\t`))!;
  assert.equal(preLine.split('\t')[2], '1.5');
  assert.equal(preLine.split('\t')[3], '');
  assert.equal(suf1Line.split('\t')[2], '1.25');
  assert.equal(suf1Line.split('\t')[3], 'REQ:3');
  assert.equal(suf2Line.split('\t')[2], '');
  assert.equal(suf2Line.split('\t')[3], 'NOT');

  // Selected-only export with EU comma decimals
  const selComma = exportRarePresetToTsv({
    pool,
    selectedMods,
    scope: 'selected',
    decimalSeparator: ',',
  });
  assert.equal(selComma.rowCount, 3);
  assert.ok(selComma.tsvText.includes('\t1,5\t'));
  assert.ok(selComma.tsvText.includes('\t1,25\tREQ:3\t'));
});

test('v1.043: Adaptive AI Prompts — Farming/Utility (Ritual Tablet & Relic) vs Combat Gear with Holistic ON (Body Armour DEX)', () => {
  const db = createStarterDatabase();
  const statIndex = getOrBuildStatLookupIndex(db.tradeStats);

  // 1. Farming / Utility Profile: Ritual Tablet
  const tabletCat = POE2_CATEGORIES.find((c) => c.id === 'map.tablet')!;
  const tabletBases = db.basesByCategory?.['map.tablet'] ?? [];
  const allTabletMods = db.modsByCategory['map.tablet'] ?? [];
  const ritualMods = allTabletMods.filter((m) =>
    isModEligibleForBaseType(m, 'Ritual Tablet', tabletBases)
  );
  const tabletPool = buildRarePresetExportPool({
    category: tabletCat,
    baseType: 'Ritual Tablet',
    defenseSubtype: 'all',
    maxIlvl: 85,
    categoryMods: ritualMods,
    allCategoryMods: allTabletMods,
    categoryBases: tabletBases,
  });
  const tabletTsv = exportRarePresetToTsv({
    pool: tabletPool,
    selectedMods: [],
    scope: 'full',
    decimalSeparator: '.',
  }).tsvText;
  const tabletPrompt = buildRarePresetAiPrompt(tabletTsv, {
    category: tabletCat,
    baseType: 'Ritual Tablet',
    defenseSubtype: 'all',
    maxIlvl: 85,
  });

  assert.ok(tabletPrompt.includes('GOAL CONTEXT:'));
  assert.ok(tabletPrompt.includes('- Category: Precursor Tablet'));
  assert.ok(tabletPrompt.includes('- Base Type: Ritual Tablet'));
  assert.ok(tabletPrompt.includes('Affix Cap: 2 Pre + 2 Suf (max 4 explicit mods)'));
  assert.ok(tabletPrompt.includes('Tribute gained'));
  assert.ok(tabletPrompt.includes('REQ:<min>'));
  assert.equal(
    tabletPrompt.includes('Smart Attribute Weighting'),
    false,
    'Farming prompt must omit irrelevant combat attribute boilerplate'
  );
  assert.equal(
    tabletPrompt.includes('BUILD CONTEXT:'),
    false,
    'Farming prompt should use GOAL CONTEXT instead of BUILD CONTEXT'
  );

  // 2. Farming / Utility Profile: Relic (1 Pre + 1 Suf = 2)
  const relicCat = POE2_CATEGORIES.find((c) => c.id === 'sanctum.relic')!;
  const relicPrompt = buildRarePresetAiPrompt(
    'Section\tMod\tMult\tMode\tRange\nBASE_PRE\t+#% to Honour Resistance\t\t\t10-40',
    {
      category: relicCat,
      baseType: 'Urn Relic',
      defenseSubtype: 'all',
      maxIlvl: 80,
    }
  );
  assert.ok(relicPrompt.includes('Affix Cap: 1 Pre + 1 Suf (max 2 explicit mods)'));
  assert.ok(relicPrompt.includes('Honour Resistance'));

  // 3. Combat Gear Profile with Holistic ON: Gloves (DEX, Evasion)
  const glovesCat = POE2_CATEGORIES.find((c) => c.id === 'armour.gloves')!;
  const allGlovesMods = db.modsByCategory['armour.gloves'] ?? [];
  const dexGlovesMods = allGlovesMods.filter((m) => isModEligibleForDefense(m, 'dex'));
  const dexGlovesBases = db.basesByCategory?.['armour.gloves'] ?? [];
  const glovesPseudos = buildAllPseudoMods({
    categoryId: glovesCat.id,
    categoryMods: dexGlovesMods,
    categoryBaseItems: dexGlovesBases,
    maxIlvl: 85,
    tradeStats: db.tradeStats,
    statIndex,
  });
  const combinedGlovesMods = [...glovesPseudos, ...dexGlovesMods];

  const holisticResult = calculateHolisticTarget({
    categoryId: glovesCat.id,
    defenseSubtype: 'dex',
    selectedBaseType: '',
    maxIlvl: 85,
    maxReqLvl: '',
    categoryBases: dexGlovesBases,
    categoryMods: combinedGlovesMods,
    selectedMods: [],
    modMap: new Map(combinedGlovesMods.map((m) => [m.id, m])),
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 6,
    state: {
      mode: 'ev',
      perfectionPct: 75,
      prefixOverride: 'auto',
      asOverride: 'auto',
      excludeInflatingRunes: false,
    },
  });

  assert.equal(holisticResult.isActive, true);
  assert.ok(holisticResult.localModIds.size > 0, 'Expected active Holistic local Evasion mods');

  const glovesPool = buildRarePresetExportPool({
    category: glovesCat,
    baseType: '',
    defenseSubtype: 'dex',
    maxIlvl: 85,
    categoryMods: combinedGlovesMods,
    holisticLocalModIds: holisticResult.localModIds,
    holisticSummaryLabel: 'Evasion',
    allCategoryMods: allGlovesMods,
    categoryBases: dexGlovesBases,
  });

  const glovesRawTsv = exportRarePresetToTsv({
    pool: glovesPool,
    selectedMods: [],
    scope: 'full',
    decimalSeparator: '.',
  }).tsvText;

  // Raw Excel TSV keeps technical count pseudos & local Evasion mods
  assert.ok(glovesRawTsv.includes('# Empty Prefix Modifiers'));
  const sampleHolisticEntry = glovesPool.entries.find((e) => e.isHolisticSuppressed)!;
  assert.ok(sampleHolisticEntry, 'Expected at least one IN HOLISTIC entry in glovesPool');
  assert.ok(glovesRawTsv.includes(sampleHolisticEntry.mod.text));

  // AI Prompt TSV excludes ALL 6 technical count pseudos AND all IN HOLISTIC local mods
  const holisticTexts = glovesPool.entries
    .filter((e) => e.isHolisticSuppressed)
    .map((e) => e.mod.text);
  const glovesPrompt = buildRarePresetAiPrompt(glovesRawTsv, {
    category: glovesCat,
    baseType: '',
    defenseSubtype: 'dex',
    maxIlvl: 85,
    holisticActive: true,
    holisticSummaryLabel: 'Evasion',
    holisticExcludedModTexts: holisticTexts,
  });

  assert.ok(glovesPrompt.includes('BUILD CONTEXT:'));
  assert.ok(glovesPrompt.includes('- Defense Base: DEX'));
  assert.ok(glovesPrompt.includes('Affix Cap: 3 Pre + 3 Suf (max 6 explicit mods)'));
  assert.ok(glovesPrompt.includes('Holistic: ON (Evasion)'));
  assert.ok(glovesPrompt.includes('Smart Attribute Weighting'));
  assert.ok(glovesPrompt.includes('Rarity of Items found'));

  const fencedMatch = glovesPrompt.match(/```tsv\n([\s\S]*?)\n```/);
  assert.ok(fencedMatch, 'Expected fenced tsv block in AI prompt');
  const embeddedTsv = fencedMatch[1];

  for (const excludedPseudo of AI_PROMPT_EXCLUDED_PSEUDO_MOD_TEXTS) {
    assert.equal(
      embeddedTsv.includes(`\t${excludedPseudo}\t`),
      false,
      `AI prompt TSV must exclude technical count pseudo "${excludedPseudo}"`
    );
  }
  assert.equal(
    embeddedTsv.includes(`\t${sampleHolisticEntry.mod.text}\t`),
    false,
    `AI prompt TSV must exclude IN HOLISTIC local mod "${sampleHolisticEntry.mod.text}"`
  );
});

test('v1.043: Omnivorous Import Parser handles fenced Gemini TSV, REQ/REQ:min/REQ>=/5th Min col/NOT, EU decimals, Replace vs Merge, out-of-base & IN HOLISTIC warnings, and pseudo mutual exclusion', () => {
  const db = createStarterDatabase();
  const statIndex = getOrBuildStatLookupIndex(db.tradeStats);

  // --- Part A: Ritual Tablet import with weighted, REQ:3, REQ>=2.5, 5th Min column, NOT, EU decimals, and Breach out-of-base warning ---
  const tabletCat = POE2_CATEGORIES.find((c) => c.id === 'map.tablet')!;
  const allTabletMods = db.modsByCategory['map.tablet'] ?? [];
  const tabletBases = db.basesByCategory?.['map.tablet'] ?? [];
  const baseRitualMods = allTabletMods.filter((m) =>
    isModEligibleForBaseType(m, 'Ritual Tablet', tabletBases)
  );
  const ritualTemplate = baseRitualMods.find((m) => m.affixType === 'suffix')!;
  const extraRitualMods = [
    {
      ...ritualTemplate,
      id: 'test_ritual_tribute',
      text: '#% increased Tribute gained from Ritual Altars in your Maps',
    },
    {
      ...ritualTemplate,
      id: 'test_ritual_deferral',
      text: 'Deferring Favours at Ritual Altars in your Maps costs #% reduced Tribute',
    },
  ];
  const ritualMods = [...baseRitualMods, ...extraRitualMods];
  const allTabletModsWithExtra = [...allTabletMods, ...extraRitualMods];

  const breachOnlyMod = allTabletMods.find(
    (m) =>
      isModEligibleForBaseType(m, 'Breach Tablet', tabletBases) &&
      !isModEligibleForBaseType(m, 'Ritual Tablet', tabletBases)
  )!;

  const ritualPool = buildRarePresetExportPool({
    category: tabletCat,
    baseType: 'Ritual Tablet',
    defenseSubtype: 'all',
    maxIlvl: 85,
    categoryMods: ritualMods,
    allCategoryMods: allTabletModsWithExtra,
    categoryBases: tabletBases,
  });

  const m0 = ritualPool.entries[0];
  const m1 = ritualPool.entries[1];
  const m2 = ritualPool.entries[2];
  const m3 = ritualPool.entries[3];
  const m4 = ritualPool.entries[4];
  const m5 = ritualPool.entries[5];
  assert.ok(m0 && m1 && m2 && m3 && m4 && m5);

  const geminiPaste = [
    'Here is your calibrated Ritual Tablet table:',
    '',
    '```tsv',
    'Section\tMod\tMult\tMode\tMin',
    `${m0.sectionCode}\t${m0.mod.text}\t2,0\t\t`,
    `${m1.sectionCode}\t${m1.mod.text}\t1.5\tREQ:3\t`,
    `${m2.sectionCode}\t${m2.mod.text}\t\tREQ>=2.5\t`,
    `${m3.sectionCode}\t${m3.mod.text}\t1,0\tREQ\t4`,
    `${m4.sectionCode}\t${m4.mod.text}\t\tNOT\t`,
    `BASE_SUF\t${breachOnlyMod.text}\t1.8\t\t`,
    '```',
    'Enjoy your Ritual farming!',
  ].join('\n');

  const replaceRes = parseRarePresetTextImport(geminiPaste, ritualPool, 'replace', []);
  assert.equal(replaceRes.hasTableData, true);
  assert.equal(replaceRes.detectedFormat, 'tsv');
  assert.equal(replaceRes.totalActiveCount, 5);
  assert.equal(replaceRes.weightedCount, 1);
  assert.equal(replaceRes.reqCount, 3);
  assert.equal(replaceRes.notCount, 1);

  const byId = new Map(replaceRes.nextSelectedMods.map((s) => [s.modId, s]));
  assert.equal(byId.get(m0.mod.id)?.multiplier, 2);
  assert.equal(byId.get(m0.mod.id)?.mode, 'weighted');

  assert.equal(byId.get(m1.mod.id)?.mode, 'req');
  assert.equal(byId.get(m1.mod.id)?.multiplier, 1.5);
  assert.equal(byId.get(m1.mod.id)?.reqMin, '3');

  assert.equal(byId.get(m2.mod.id)?.mode, 'req');
  assert.equal(byId.get(m2.mod.id)?.multiplier, 0);
  assert.equal(byId.get(m2.mod.id)?.reqMin, '2.5');

  assert.equal(byId.get(m3.mod.id)?.mode, 'req');
  assert.equal(byId.get(m3.mod.id)?.multiplier, 1);
  assert.equal(byId.get(m3.mod.id)?.reqMin, '4');

  assert.equal(byId.get(m4.mod.id)?.mode, 'not');
  assert.equal(byId.get(m4.mod.id)?.multiplier, 0);

  // Crisp out-of-base-type warning for Breach mod pasted into Ritual Tablet
  const outOfBaseWarn = replaceRes.warnings.find((w) => w.reason.includes('Ritual Tablet'));
  assert.ok(outOfBaseWarn, 'Expected human-readable out-of-base warning');
  assert.ok(
    outOfBaseWarn.reason.includes('Breach Tablet'),
    `Expected warning to mention Breach Tablet, got: ${outOfBaseWarn.reason}`
  );

  // --- Part B: Merge mode preserves untouched COUNT mod & clears matched 0-mult row ---
  const existingForMerge: SelectedModConfig[] = [
    { modId: m0.mod.id, multiplier: 1.0, mode: 'weighted', required: false, reqMin: '' },
    { modId: m5.mod.id, multiplier: 1.0, mode: 'count', countGroup: 1, required: false, reqMin: '' },
  ];
  const mergeTsv = [
    'Section\tMod\tMult\tMode',
    `${m0.sectionCode}\t${m0.mod.text}\t0\t`,
    `${m1.sectionCode}\t${m1.mod.text}\t1.8\t`,
  ].join('\n');
  const mergeRes = parseRarePresetTextImport(mergeTsv, ritualPool, 'merge', existingForMerge);
  assert.equal(mergeRes.clearedCount, 1, 'Expected m0 to be cleared by Mult=0 in merge mode');
  assert.equal(mergeRes.countModeCount, 1, 'Expected untouched COUNT mod to be preserved in merge mode');
  assert.equal(mergeRes.weightedCount, 1);
  assert.equal(mergeRes.totalActiveCount, 2);

  // --- Part C: Combat Gear IN HOLISTIC warning + Pseudo mutual exclusion (Gloves STR) ---
  const glovesCat = POE2_CATEGORIES.find((c) => c.id === 'armour.gloves')!;
  const allGlovesMods = db.modsByCategory['armour.gloves'] ?? [];
  const strGlovesMods = allGlovesMods.filter((m) => isModEligibleForDefense(m, 'str'));
  const glovesBases = db.basesByCategory?.['armour.gloves'] ?? [];
  const glovesPseudos = buildAllPseudoMods({
    categoryId: glovesCat.id,
    categoryMods: strGlovesMods,
    categoryBaseItems: glovesBases,
    maxIlvl: 85,
    tradeStats: db.tradeStats,
    statIndex,
  });
  const combinedGlovesMods = [...glovesPseudos, ...strGlovesMods];
  const holisticResult = calculateHolisticTarget({
    categoryId: glovesCat.id,
    defenseSubtype: 'str',
    selectedBaseType: '',
    maxIlvl: 85,
    maxReqLvl: '',
    categoryBases: glovesBases,
    categoryMods: combinedGlovesMods,
    selectedMods: [],
    modMap: new Map(combinedGlovesMods.map((m) => [m.id, m])),
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 6,
    state: {
      mode: 'ar',
      perfectionPct: 75,
      prefixOverride: 'auto',
      asOverride: 'auto',
      excludeInflatingRunes: false,
    },
  });
  const glovesPool = buildRarePresetExportPool({
    category: glovesCat,
    baseType: '',
    defenseSubtype: 'str',
    maxIlvl: 85,
    categoryMods: combinedGlovesMods,
    holisticLocalModIds: holisticResult.localModIds,
    holisticSummaryLabel: 'Armour',
    allCategoryMods: allGlovesMods,
    categoryBases: glovesBases,
  });

  const holisticMod = glovesPool.entries.find((e) => e.isHolisticSuppressed)!;
  const totalAttr = glovesPool.entries.find((e) => e.mod.pseudoKind === 'total_attributes')!;
  const totalStr = glovesPool.entries.find((e) => e.mod.pseudoKind === 'total_strength')!;
  const totalEleRes = glovesPool.entries.find((e) => e.mod.pseudoKind === 'total_ele_res')!;
  const totalFireRes = glovesPool.entries.find((e) => e.mod.pseudoKind === 'total_fire_res')!;
  assert.ok(holisticMod && totalAttr && totalStr && totalEleRes && totalFireRes);

  const combatPaste = [
    '| Section | Mod | Mult | Mode |',
    '| --- | --- | --- | --- |',
    `| ${holisticMod.sectionCode} | ${holisticMod.mod.text} | 1.5 | |`,
    `| PSEUDO | ${totalAttr.mod.text} | 1.2 | |`,
    `| PSEUDO | ${totalStr.mod.text} | 1.0 | |`,
    `| PSEUDO | ${totalEleRes.mod.text} | 1.4 | |`,
    `| PSEUDO | ${totalFireRes.mod.text} | 1.1 | |`,
  ].join('\n');

  const combatRes = parseRarePresetTextImport(combatPaste, glovesPool, 'replace', []);
  assert.equal(combatRes.detectedFormat, 'markdown');
  assert.equal(combatRes.totalActiveCount, 2, 'Only Total Attributes and Total Ele Res should remain active');
  const activeIds = new Set(combatRes.nextSelectedMods.map((s) => s.modId));
  assert.equal(activeIds.has(holisticMod.mod.id), false, 'IN HOLISTIC mod must be skipped');
  assert.equal(activeIds.has(totalAttr.mod.id), true);
  assert.equal(activeIds.has(totalStr.mod.id), false);
  assert.equal(activeIds.has(totalEleRes.mod.id), true);
  assert.equal(activeIds.has(totalFireRes.mod.id), false);

  assert.ok(
    combatRes.warnings.some((w) => w.reason.includes('suppressed by active Holistic')),
    'Expected crisp Holistic suppression warning'
  );
  assert.ok(
    combatRes.warnings.some((w) => w.severity === 'info' && w.reason.includes('Total Attributes')),
    'Expected mutual exclusion info warning for Total Attributes'
  );
  assert.ok(
    combatRes.warnings.some(
      (w) => w.severity === 'info' && w.reason.includes('total Elemental Resistance')
    ),
    'Expected mutual exclusion info warning for Total Elemental Resistance'
  );

  // Filename helper sanity
  assert.equal(
    buildRarePresetTsvFilename({ categoryLabel: 'Precursor Tablet', baseType: 'Ritual Tablet' }),
    'ritual-tablet.tsv'
  );
  assert.equal(
    buildRarePresetTsvFilename({
      categoryLabel: 'Body Armour',
      presetName: 'My Endgame Chest',
    }),
    'my-endgame-chest-body-armour.tsv'
  );
});
