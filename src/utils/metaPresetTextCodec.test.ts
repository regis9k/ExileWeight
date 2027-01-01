import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_VERSION } from '../version';
import { createStarterDatabase } from '../data/starterDataset';
import { isCategoryEligibleForMetaPreset } from '../data/categories';
import { aggregateMetaModPool } from './metaPresetEngine';
import {
  AI_PROMPT_EXCLUDED_PSEUDO_MOD_TEXTS,
  buildMetaDisabledScopeLookup,
  buildMetaPresetAiPrompt,
  exportMetaPresetToTsv,
  getMetaExportSectionCode,
  parseMetaPresetTextImport,
} from './metaPresetTextCodec';

test('v1.041 buildMetaPresetAiPrompt: excludes 6 technical count pseudos while preserving raw TSV, uses zero-edit conversational BUILD CONTEXT, >= 0.5 scale, Rarity/utility, smart attributes, slot-aware Holistic & anti-hallucination rules', () => {
  assert.equal(APP_VERSION, '1.049');

  const starter = createStarterDatabase();
  const activePool = aggregateMetaModPool({
    gearScopeCategories: ['armour.gloves', 'armour.boots', 'accessory.ring'],
    defenseBases: ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int'],
    maxIlvl: 85,
    database: starter,
    customMods: [],
    essenceExclusiveOnly: false,
  });

  // Raw Excel TSV export keeps all 6 technical modifier-count pseudo rows intact
  const rawFullExport = exportMetaPresetToTsv({
    pool: activePool,
    selectedMods: [],
    scope: 'full',
    decimalSeparator: '.',
  });
  for (const techPseudo of AI_PROMPT_EXCLUDED_PSEUDO_MOD_TEXTS) {
    assert.ok(
      rawFullExport.tsvText.includes(`PSEUDO\t${techPseudo}\t`),
      `Expected raw TSV export to retain "${techPseudo}"`
    );
  }

  // AI Prompt strips all 6 technical modifier-count pseudo rows from its embedded TSV
  const promptWithHolistic = buildMetaPresetAiPrompt(rawFullExport.tsvText, {
    gearScopeLabels: ['Gloves', 'Boots', 'Ring', 'Bow'],
    defenseBasesSummary: 'DEX/INT',
    autoHolisticArmour: 'on',
    autoHolisticWeapon: 'pdps',
    maxIlvl: 85,
    presetName: 'Crit Bow Ranger',
  });

  const embeddedTsvMatch = promptWithHolistic.match(/```tsv\n([\s\S]*?)\n```/);
  assert.ok(embeddedTsvMatch, 'AI prompt must contain a fenced ```tsv block');
  const embeddedTsv = embeddedTsvMatch[1];

  for (const techPseudo of AI_PROMPT_EXCLUDED_PSEUDO_MOD_TEXTS) {
    assert.ok(
      !embeddedTsv.includes(`PSEUDO\t${techPseudo}\t`),
      `Expected AI prompt embedded TSV to exclude technical modifier-count pseudo "${techPseudo}"`
    );
  }
  // Real build pseudos (e.g. Life, Elemental Resistance) must remain in embedded TSV
  assert.ok(embeddedTsv.includes('PSEUDO\t+# to total maximum Life\t'));
  assert.ok(embeddedTsv.includes('PSEUDO\t+#% total Elemental Resistance\t'));

  // Zero-friction conversational opening (no [FILL THIS IN] placeholder)
  assert.ok(!promptWithHolistic.includes('BUILD GOAL: ['));
  assert.ok(
    promptWithHolistic.includes(
      'BUILD CONTEXT: Use the Path of Exile 2 build we are already discussing in this chat'
    )
  );
  assert.ok(
    promptWithHolistic.includes(
      'If this is a brand-new conversation with no build context yet, ask me briefly about my build before filling the table.'
    )
  );

  // Live context + slot-aware Holistic Armour & Weapon instructions (including v1.049 BASE/DESEC/OTHERWORLDLY/GENESIS/ESSENCE/VAAL)
  assert.ok(promptWithHolistic.includes('Gear Scope: Gloves, Boots, Ring, Bow'));
  assert.ok(promptWithHolistic.includes('Defense Base: DEX/INT'));
  assert.ok(promptWithHolistic.includes('Auto-Holistic: Armour: On · Weapon: pDPS'));
  assert.ok(promptWithHolistic.includes('Always check the `Slots` column'));
  assert.ok(promptWithHolistic.includes('`BASE/DESEC/OTHERWORLDLY/GENESIS/ESSENCE/VAAL`'));
  assert.ok(promptWithHolistic.includes('global or jewellery/jewel defence mods'));
  assert.ok(promptWithHolistic.includes('`Attack Speed` on `Gloves`'));

  // Calibrated weighting scale (>= 0.5 floor, tie-breaker tiers, utility/Rarity, smart attributes, NOT, anti-hallucination)
  assert.ok(promptWithHolistic.includes('Minimum Weight Floor (>= 0.5)'));
  assert.ok(promptWithHolistic.includes('no `0.1`, `0.2`, `0.3`, `0.4`'));
  assert.ok(promptWithHolistic.includes('`2.0–2.5` (Build-Defining Core)'));
  assert.ok(promptWithHolistic.includes('`1.3–1.9` (High-Priority Core)'));
  assert.ok(promptWithHolistic.includes('`0.9–1.2` (Strong Secondary & Key Utility)'));
  assert.ok(promptWithHolistic.includes('`0.5–0.8` (Valuable Tie-Breakers)'));
  assert.ok(promptWithHolistic.includes('#% total Rarity of Items found'));
  assert.ok(promptWithHolistic.includes('Smart Attribute Weighting (Never Flat Equal Weights)'));
  assert.ok(promptWithHolistic.includes('Reserve `Mode = NOT`'));
  assert.ok(
    promptWithHolistic.includes(
      'ONLY return rows that appear verbatim in the TSV table provided in THIS message'
    )
  );
  assert.ok(promptWithHolistic.includes('Return ONLY rows with `Mult >= 0.5` or `Mode = NOT`.'));

  // When both Auto-Holistic toggles are off, prompt explicitly notes Auto-Holistic is OFF
  const promptNoHolistic = buildMetaPresetAiPrompt(rawFullExport.tsvText, {
    gearScopeLabels: ['Gloves', 'Boots'],
    defenseBasesSummary: 'ALL',
    autoHolisticArmour: 'off',
    autoHolisticWeapon: 'off',
  });
  assert.ok(promptNoHolistic.includes('Auto-Holistic: Armour: Off · Weapon: Off'));
  assert.ok(promptNoHolistic.includes('Auto-Holistic is OFF:'));
});

test('v1.041 parseMetaPresetTextImport: detects disabled Build Gear Scope categories (Jewel, Time-Lost Jewel), avoids false positives on unrecognized lines, and flips to 0 warnings once enabled', () => {
  const starter = createStarterDatabase();
  const metaEligible = starter.categories.filter((c) => isCategoryEligibleForMetaPreset(c));
  const activeScope = ['armour.gloves', 'armour.boots', 'accessory.ring'];
  const activeSet = new Set(activeScope);
  const disabledScope = metaEligible.filter((c) => !activeSet.has(c.id)).map((c) => c.id);

  assert.ok(disabledScope.includes('jewel.standard'), 'Jewel should be in disabled scope');
  assert.ok(disabledScope.includes('jewel.timelost'), 'Time-Lost Jewel should be in disabled scope');

  const activePool = aggregateMetaModPool({
    gearScopeCategories: activeScope,
    defenseBases: ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int'],
    maxIlvl: 85,
    database: starter,
    customMods: [],
    essenceExclusiveOnly: false,
  });

  const disabledPool = aggregateMetaModPool({
    gearScopeCategories: disabledScope,
    defenseBases: ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int'],
    maxIlvl: 85,
    database: starter,
    customMods: [],
    essenceExclusiveOnly: false,
  });

  const disabledLookup = buildMetaDisabledScopeLookup(
    disabledPool,
    metaEligible.map((c) => c.id)
  );

  // Pick genuine Jewel-only and Time-Lost-Jewel-only mods from the disabled pool that do NOT exist in activePool
  const activeNormSet = new Set(activePool.allEntries.map((e) => e.normalizedText));
  const jewelOnlyMods = disabledPool.allEntries.filter(
    (e) =>
      !e.isPseudo &&
      !activeNormSet.has(e.normalizedText) &&
      e.slotBreakdown.length === 1 &&
      e.slotBreakdown[0].categoryId === 'jewel.standard'
  );
  const timelostOnlyMods = disabledPool.allEntries.filter(
    (e) =>
      !e.isPseudo &&
      !activeNormSet.has(e.normalizedText) &&
      e.slotBreakdown.length === 1 &&
      e.slotBreakdown[0].categoryId === 'jewel.timelost'
  );
  assert.ok(jewelOnlyMods.length >= 2, `Expected >= 2 Jewel-only mods, got ${jewelOnlyMods.length}`);
  assert.ok(
    timelostOnlyMods.length >= 2,
    `Expected >= 2 Time-Lost-Jewel-only mods, got ${timelostOnlyMods.length}`
  );

  const pseudoLife = activePool.pseudoMods.find((e) => e.pseudoKind === 'total_max_life')!;
  assert.ok(pseudoLife);

  // Paste 1 active mod + 2 Jewel mods + 2 Time-Lost Jewel mods + 1 genuinely fake/hallucinated mod
  const pastedWithFake = [
    'Section\tMod\tMult\tMode',
    `PSEUDO\t${pseudoLife.text}\t1.8\t`,
    `${getMetaExportSectionCode(jewelOnlyMods[0])}\t${jewelOnlyMods[0].text}\t1.5\t`,
    `${getMetaExportSectionCode(jewelOnlyMods[1])}\t${jewelOnlyMods[1].text}\t1.2\t`,
    `${getMetaExportSectionCode(timelostOnlyMods[0])}\t${timelostOnlyMods[0].text}\t2.0\t`,
    `${getMetaExportSectionCode(timelostOnlyMods[1])}\t${timelostOnlyMods[1].text}\t1.4\t`,
    'BASE_PRE\t+# to Completely Invented Laser Beam Damage\t1.0\t',
  ].join('\n');

  const dryRunDisabled = parseMetaPresetTextImport(
    pastedWithFake,
    activePool,
    'replace',
    [],
    disabledLookup
  );

  assert.equal(dryRunDisabled.matchedRowCount, 1);
  assert.equal(dryRunDisabled.outOfScopeRowCount, 4);
  assert.equal(dryRunDisabled.warnings.length, 5); // 4 out-of-scope + 1 genuinely fake
  assert.deepEqual(
    dryRunDisabled.missingScopeCategories.map((c) => ({
      categoryId: c.categoryId,
      category: c.category,
      count: c.count,
    })),
    [
      { categoryId: 'jewel.standard', category: 'Jewel', count: 2 },
      { categoryId: 'jewel.timelost', category: 'Time-Lost Jewel', count: 2 },
    ]
  );

  // Fake mod alone must produce 0 missingScopeCategories (no false positives)
  const fakeOnlyTsv = [
    'Section\tMod\tMult\tMode',
    'BASE_PRE\t+# to Completely Invented Laser Beam Damage\t1.0\t',
  ].join('\n');
  const fakeOnlyResult = parseMetaPresetTextImport(
    fakeOnlyTsv,
    activePool,
    'replace',
    [],
    disabledLookup
  );
  assert.equal(fakeOnlyResult.outOfScopeRowCount, 0);
  assert.deepEqual(fakeOnlyResult.missingScopeCategories, []);
  assert.equal(fakeOnlyResult.warnings.length, 1);

  // Simulate clicking "Enable Missing Slots" -> add missing categoryIds to gearScopeCategories and re-parse valid table
  const pastedValid = [
    'Section\tMod\tMult\tMode',
    `PSEUDO\t${pseudoLife.text}\t1.8\t`,
    `${getMetaExportSectionCode(jewelOnlyMods[0])}\t${jewelOnlyMods[0].text}\t1.5\t`,
    `${getMetaExportSectionCode(jewelOnlyMods[1])}\t${jewelOnlyMods[1].text}\t1.2\t`,
    `${getMetaExportSectionCode(timelostOnlyMods[0])}\t${timelostOnlyMods[0].text}\t2.0\t`,
    `${getMetaExportSectionCode(timelostOnlyMods[1])}\t${timelostOnlyMods[1].text}\t1.4\t`,
  ].join('\n');

  const enabledCategoryIds = [
    ...activeScope,
    ...dryRunDisabled.missingScopeCategories.map((c) => c.categoryId),
  ];
  const expandedPool = aggregateMetaModPool({
    gearScopeCategories: enabledCategoryIds,
    defenseBases: ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int'],
    maxIlvl: 85,
    database: starter,
    customMods: [],
    essenceExclusiveOnly: false,
  });
  const expandedActiveSet = new Set(enabledCategoryIds);
  const remainingDisabledPool = aggregateMetaModPool({
    gearScopeCategories: metaEligible
      .filter((c) => !expandedActiveSet.has(c.id))
      .map((c) => c.id),
    defenseBases: ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int'],
    maxIlvl: 85,
    database: starter,
    customMods: [],
    essenceExclusiveOnly: false,
  });
  const remainingDisabledLookup = buildMetaDisabledScopeLookup(
    remainingDisabledPool,
    metaEligible.map((c) => c.id)
  );

  const dryRunAfterEnable = parseMetaPresetTextImport(
    pastedValid,
    expandedPool,
    'replace',
    [],
    remainingDisabledLookup
  );

  assert.equal(dryRunAfterEnable.matchedRowCount, 5);
  assert.equal(dryRunAfterEnable.totalActiveCount, 5);
  assert.equal(dryRunAfterEnable.warnings.length, 0);
  assert.equal(dryRunAfterEnable.outOfScopeRowCount, 0);
  assert.deepEqual(dryRunAfterEnable.missingScopeCategories, []);
});
