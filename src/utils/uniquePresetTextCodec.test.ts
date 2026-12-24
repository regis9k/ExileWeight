import assert from 'node:assert/strict';
import test from 'node:test';
import { createBundledHeartOfTheWellUnique } from '../data/heartOfTheWellData';
import {
  ModDefinition,
  SelectedModConfig,
  SelectedUniqueStatConfig,
  UniqueItemRecord,
  UniqueStatLine,
} from '../types/poe2';
import { getActiveUniqueLines } from './uniqueParser';
import {
  buildUniquePresetAiPrompt,
  buildUniquePresetExportPool,
  buildUniquePresetTsvFilename,
  exportUniquePresetToTsv,
  normalizeUniqueModMatchKey,
  parseUniquePresetTextImport,
} from './uniquePresetTextCodec';
import { APP_VERSION } from '../version';

const SAMPLE_JEWEL_VAAL_MODS: ModDefinition[] = [
  {
    id: 'jewel.standard::vaal_corrupted_blood::implicit::corrupted',
    group: 'VaalCorruptedBlood',
    categoryId: 'jewel.standard',
    text: 'Corrupted Blood cannot be inflicted on you',
    affixType: 'implicit',
    pool: 'corrupted',
    isRangeMod: false,
    isLocal: false,
    tiers: [{ id: 't1', name: 'Vaal', tierNumber: 1, requiredLevel: 1, values: [{ min: 1, max: 1 }] }],
  },
  {
    id: 'jewel.standard::vaal_ele_res::implicit::corrupted',
    group: 'VaalEleRes',
    categoryId: 'jewel.standard',
    text: '+#% to all Elemental Resistances',
    affixType: 'implicit',
    pool: 'corrupted',
    isRangeMod: false,
    isLocal: false,
    tiers: [{ id: 't1', name: 'Vaal', tierNumber: 1, requiredLevel: 1, values: [{ min: 5, max: 7 }] }],
  },
];

function makeStandardUniqueWithGrantsSkill(): {
  unique: UniqueItemRecord;
  implicits: UniqueStatLine[];
  explicits: UniqueStatLine[];
  fixed: UniqueStatLine[];
} {
  const impLine: UniqueStatLine = {
    id: 'imp::0::grants skill: level # rend',
    rawText: 'Grants Skill: Level (1-20) Rend',
    normalizedTemplate: 'Grants Skill: Level # Rend',
    section: 'implicit',
    isFixed: false,
    isDualRange: false,
    min: 1,
    max: 20,
    defaultDirection: 'up',
    ilvlScaled: true,
  };
  const expLine1: UniqueStatLine = {
    id: 'exp::0::#% increased physical damage',
    rawText: '(120-160)% increased Physical Damage',
    normalizedTemplate: '#% increased Physical Damage',
    section: 'explicit',
    isFixed: false,
    isDualRange: false,
    min: 120,
    max: 160,
    defaultDirection: 'up',
  };
  const expLine2: UniqueStatLine = {
    id: 'exp::1::+# to all attributes',
    rawText: '+(10-20) to all Attributes',
    normalizedTemplate: '+# to all Attributes',
    section: 'explicit',
    isFixed: false,
    isDualRange: false,
    min: 10,
    max: 20,
    defaultDirection: 'up',
  };
  const fixedLine: UniqueStatLine = {
    id: 'exp::2::hits always bleed',
    rawText: 'Hits always inflict Bleeding',
    normalizedTemplate: 'Hits always inflict Bleeding',
    section: 'explicit',
    isFixed: true,
    isDualRange: false,
    defaultDirection: 'up',
  };

  const unique: UniqueItemRecord = {
    id: 'fellflight::razor claw',
    name: 'Fellflight',
    baseType: 'Razor Claw',
    categoryId: 'weapon.claw',
    categoryLabel: 'Claw',
    sourceFile: 'claw.lua',
    variants: [],
    defaultVariant: 1,
    lines: [impLine, expLine1, expLine2, fixedLine],
  };

  return {
    unique,
    implicits: [impLine],
    explicits: [expLine1, expLine2],
    fixed: [fixedLine],
  };
}

test('APP_VERSION is bumped to 1.048', () => {
  assert.equal(APP_VERSION, '1.048');
});

test('normalizeUniqueModMatchKey normalizes # templates, (min-max) ranges, and bare ranges identically', () => {
  const a = normalizeUniqueModMatchKey('Gain #% of Damage as Extra Fire Damage');
  const b = normalizeUniqueModMatchKey('Gain (9-15)% of Damage as Extra Fire Damage');
  const c = normalizeUniqueModMatchKey('Gain 9-15% of Damage as Extra Fire Damage');
  assert.equal(a, b);
  assert.equal(b, c);

  const g1 = normalizeUniqueModMatchKey('Grants Skill: Level # Rend');
  const g2 = normalizeUniqueModMatchKey('Grants Skill: Level (1-20) Rend');
  assert.equal(g1, g2);
});

test('Heart of the Well Variable-Mod-Pool export, AI prompt, and round-trip import with # and (9-15) matching', () => {
  const hotw = createBundledHeartOfTheWellUnique();
  const split = getActiveUniqueLines(hotw, 1);
  const pool = buildUniquePresetExportPool({
    unique: hotw,
    rollableImplicits: split.rollableImplicits,
    rollableExplicits: split.rollableExplicits,
    fixedLines: split.fixedLines,
    vaalMods: SAMPLE_JEWEL_VAAL_MODS,
    maxIlvl: 82,
  });

  assert.equal(pool.variableModPool, true);
  assert.equal(pool.maxRolledMods, 4);
  assert.ok(pool.entries.length >= 73, `Expected 71+ explicit + 2 vaal entries, got ${pool.entries.length}`);

  const fireEntry = pool.entries.find(
    (e) =>
      e.sectionCode === 'EXPLICIT' &&
      e.displayTemplate.toLowerCase().includes('extra fire damage')
  );
  const coldEntry = pool.entries.find(
    (e) =>
      e.sectionCode === 'EXPLICIT' &&
      e.displayTemplate.toLowerCase().includes('extra cold damage')
  );
  const singleValueEntry = pool.entries.find(
    (e) => e.sectionCode === 'EXPLICIT' && e.statLine?.isPoolSingleValue
  );
  assert.ok(fireEntry, 'Expected Extra Fire Damage in Heart of the Well pool');
  assert.ok(coldEntry, 'Expected Extra Cold Damage in Heart of the Well pool');
  assert.ok(singleValueEntry, 'Expected a single-value pool mod on Heart of the Well');

  // Full Pool export with active weighted, REQ:12, NOT, and VAAL selections
  const initialStats: SelectedUniqueStatConfig[] = [
    { statLineId: fireEntry.entryId, multiplier: 2.0, direction: 'up', required: true, reqValue: '12' },
    { statLineId: coldEntry.entryId, multiplier: 1.5, direction: 'up', required: false },
  ];
  const initialVaal: SelectedModConfig[] = [
    { modId: SAMPLE_JEWEL_VAAL_MODS[1].id, multiplier: 0.8, mode: 'weighted', required: false, reqMin: '' },
  ];

  const fullExport = exportUniquePresetToTsv({
    pool,
    selectedUniqueStats: initialStats,
    selectedVaalMods: initialVaal,
    scope: 'full',
    decimalSeparator: '.',
  });

  assert.ok(fullExport.tsvText.startsWith('Section\tMod\tMult\tMode\tRange\n'));
  assert.equal(fullExport.selectedCount, 3);
  assert.ok(fullExport.tsvText.includes(`EXPLICIT\t${fireEntry.displayTemplate}\t2.0\tREQ:12\t`));
  assert.ok(fullExport.tsvText.includes(`VAAL\t+#% to all Elemental Resistances\t0.8\t\t5-7`));
  // Fixed lines (e.g. Limited to: 1) must NOT appear in TSV rows
  for (const fixedTxt of pool.fixedLineTexts) {
    assert.ok(!fullExport.tsvText.includes(fixedTxt), `Fixed line "${fixedTxt}" should not be in TSV`);
  }

  // Selected Only + EU comma decimals
  const euSelectedExport = exportUniquePresetToTsv({
    pool,
    selectedUniqueStats: initialStats,
    selectedVaalMods: initialVaal,
    scope: 'selected',
    decimalSeparator: ',',
  });
  assert.equal(euSelectedExport.rowCount, 3);
  assert.ok(euSelectedExport.tsvText.includes('\t1,5\t'));
  assert.ok(euSelectedExport.tsvText.includes('\t0,8\t'));

  // AI Prompt uses Variable-Mod-Pool profile + Fixed context + <= 30 budget
  const aiPrompt = buildUniquePresetAiPrompt(fullExport.tsvText, {
    unique: hotw,
    activeBaseType: hotw.baseType,
    activeCategoryLabel: hotw.categoryLabel,
    fixedLineTexts: pool.fixedLineTexts,
  });
  assert.ok(aiPrompt.includes('BUILD CONTEXT:'));
  assert.ok(aiPrompt.includes('Variable Mod Pool'));
  assert.ok(aiPrompt.includes('<= 30 ROWS TOTAL'));
  assert.ok(aiPrompt.includes('Top-4 Pool Selection'));
  assert.ok(aiPrompt.includes('```tsv\n'));

  // Import mixing fenced TSV, parenthesized range `(9-15)%`, `#` template, EU comma decimal, REQ:12, NOT, and VAAL
  const geminiResponse = [
    'Here are the optimal Heart of the Well weights for your build:',
    '```tsv',
    'Section\tMod\tMult\tMode',
    `EXPLICIT\t${fireEntry.rawText}\t2,2\tREQ:12`,
    `EXPLICIT\t${coldEntry.displayTemplate}\t1.6\t`,
    `EXPLICIT\t${singleValueEntry.displayTemplate}\t\tNOT`,
    'VAAL\t+#% to all Elemental Resistances\t1.1\t',
    '```',
  ].join('\n');

  const imported = parseUniquePresetTextImport(
    geminiResponse,
    pool,
    'replace',
    initialStats,
    initialVaal
  );

  assert.equal(imported.hasTableData, true);
  assert.equal(imported.detectedFormat, 'tsv');
  assert.equal(imported.matchedRowCount, 4);
  assert.equal(imported.warnings.length, 0);
  assert.equal(imported.nextSelectedUniqueStats.length, 3);
  assert.equal(imported.nextSelectedVaalMods.length, 1);

  const importedFire = imported.nextSelectedUniqueStats.find((s) => s.statLineId === fireEntry.entryId);
  assert.equal(importedFire?.multiplier, 2.2);
  assert.equal(importedFire?.required, true);
  assert.equal(importedFire?.reqValue, '12');

  const importedNot = imported.nextSelectedUniqueStats.find(
    (s) => s.statLineId === singleValueEntry.entryId
  );
  assert.equal(importedNot?.excluded, true);
  assert.equal(importedNot?.multiplier, 0);

  // Budget warning triggers when > 35 stats are imported
  const overBudgetRows = ['Section\tMod\tMult\tMode'];
  for (let i = 0; i < 38; i += 1) {
    const entry = pool.entries[i];
    overBudgetRows.push(`${entry.sectionCode}\t${entry.displayTemplate}\t1.0\t`);
  }
  const overBudgetImport = parseUniquePresetTextImport(
    overBudgetRows.join('\n'),
    pool,
    'replace',
    [],
    []
  );
  assert.equal(overBudgetImport.estimatedTradeStatCount, 38);
  assert.ok(
    overBudgetImport.warnings.some((w) => w.reason.includes('38 / 35')),
    'Expected >35 Trade stat filter budget warning'
  );
});

test('Standard Unique with Grants Skill implicit exports/imports cleanly and guards NOT on non-VAAL lines', () => {
  const { unique, implicits, explicits, fixed } = makeStandardUniqueWithGrantsSkill();
  const pool = buildUniquePresetExportPool({
    unique,
    rollableImplicits: implicits,
    rollableExplicits: explicits,
    fixedLines: fixed,
    vaalMods: SAMPLE_JEWEL_VAAL_MODS,
  });

  assert.equal(pool.variableModPool, false);
  assert.equal(buildUniquePresetTsvFilename({ uniqueName: 'Fellflight' }), 'fellflight.tsv');

  const exported = exportUniquePresetToTsv({
    pool,
    selectedUniqueStats: [],
    selectedVaalMods: [],
    scope: 'full',
    decimalSeparator: '.',
  });
  assert.ok(exported.tsvText.includes('IMPLICIT\tGrants Skill: Level # Rend\t\t\t1-20'));
  assert.ok(exported.tsvText.includes('EXPLICIT\t#% increased Physical Damage\t\t\t120-160'));
  assert.ok(!exported.tsvText.includes('Hits always inflict Bleeding'));

  const aiPrompt = buildUniquePresetAiPrompt(exported.tsvText, {
    unique,
    activeBaseType: unique.baseType,
    activeCategoryLabel: unique.categoryLabel,
    fixedLineTexts: pool.fixedLineTexts,
  });
  assert.ok(aiPrompt.includes('STANDARD UNIQUE ROLL WEIGHTING RULES'));
  assert.ok(aiPrompt.includes('Fixed / Static Effects (read-only context'));
  assert.ok(aiPrompt.includes('Hits always inflict Bleeding'));

  // Markdown pipe table paste with parenthesized Grants Skill, REQ:18, invalid NOT on standard explicit, valid NOT on VAAL, and fixed line warning
  const pastedMarkdown = [
    '| Section | Mod | Mult | Mode |',
    '| --- | --- | --- | --- |',
    '| IMPLICIT | Grants Skill: Level (1-20) Rend | 2.5 | REQ:18 |',
    '| EXPLICIT | (120-160)% increased Physical Damage | | NOT |',
    '| EXPLICIT | Hits always inflict Bleeding | 1.0 | |',
    '| VAAL | Corrupted Blood cannot be inflicted on you | | NOT |',
  ].join('\n');

  const res = parseUniquePresetTextImport(pastedMarkdown, pool, 'replace', [], []);
  assert.equal(res.detectedFormat, 'markdown');
  assert.equal(res.matchedRowCount, 2);
  assert.equal(res.nextSelectedUniqueStats.length, 1);
  assert.equal(res.nextSelectedUniqueStats[0].reqValue, '18');
  assert.equal(res.nextSelectedUniqueStats[0].multiplier, 2.5);
  assert.equal(res.nextSelectedVaalMods.length, 1);
  assert.equal(res.nextSelectedVaalMods[0].mode, 'not');
  assert.equal(res.warnings.length, 2);
  assert.ok(res.warnings.some((w) => w.reason.includes('Mode = NOT is only supported')));
  assert.ok(res.warnings.some((w) => w.reason.includes('fixed/unscalable effect')));

  // Merge mode preserves existing selection while adding/updating new rows
  const mergeInput = 'Section\tMod\tMult\tMode\nEXPLICIT\t+# to all Attributes\t1.2\t';
  const merged = parseUniquePresetTextImport(
    mergeInput,
    pool,
    'merge',
    res.nextSelectedUniqueStats,
    res.nextSelectedVaalMods
  );
  assert.equal(merged.nextSelectedUniqueStats.length, 2);
  assert.equal(merged.nextSelectedVaalMods.length, 1);
});
