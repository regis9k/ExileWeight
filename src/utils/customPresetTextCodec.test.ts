import assert from 'node:assert/strict';
import test from 'node:test';
import { CustomModRow } from '../types/poe2';
import { CustomDatabaseSearchItem } from './customModeEngine';
import {
  buildCustomPresetAiPrompt,
  buildCustomPresetTsvFilename,
  exportCustomPresetToTsv,
  parseCustomPresetTextImport,
} from './customPresetTextCodec';

const MOCK_DB_INDEX: CustomDatabaseSearchItem[] = [
  {
    id: 'explicit.stat_3299347043',
    text: '+# to maximum Life',
    type: 'explicit',
    min: 10,
    max: 199,
    searchKey: '+# to maximum life explicit.stat_3299347043 explicit',
  },
  {
    id: 'pseudo.pseudo_total_life',
    text: '+# to maximum Life',
    type: 'pseudo',
    min: 10,
    max: 240,
    searchKey: '+# to maximum life pseudo.pseudo_total_life pseudo',
  },
  {
    id: 'explicit.stat_4052037485',
    text: '+# to maximum Energy Shield',
    type: 'explicit',
    min: 12,
    max: 145,
    searchKey: '+# to maximum energy shield explicit.stat_4052037485 explicit',
  },
  {
    id: 'implicit.stat_2901986750',
    text: '+#% to all Elemental Resistances',
    type: 'implicit',
    min: 5,
    max: 15,
    searchKey: '+#% to all elemental resistances implicit.stat_2901986750 implicit',
  },
];

test('exportCustomPresetToTsv exports 6-column TSV with signed Mult, REQ, NOT, scope, and EU decimals', () => {
  const rows: CustomModRow[] = [
    {
      id: 'r1',
      enabled: true,
      label: '+# to maximum Life',
      tradeStatId: 'explicit.stat_3299347043',
      tradeStatType: 'explicit',
      min: 10,
      max: 199,
      multiplier: 1.5,
      mode: 'weighted',
    },
    {
      id: 'r2',
      enabled: true,
      label: 'Custom Penalty Roll',
      min: 5,
      max: 25,
      multiplier: -1.25,
      mode: 'weighted',
    },
    {
      id: 'r3',
      enabled: true,
      label: '+#% to all Elemental Resistances',
      tradeStatId: 'implicit.stat_2901986750',
      tradeStatType: 'implicit',
      min: 5,
      max: 15,
      multiplier: 1,
      mode: 'req',
      reqMin: '12',
    },
    {
      id: 'r4',
      enabled: false,
      label: 'Disabled Brick Stat',
      min: 1,
      max: 10,
      multiplier: 1,
      mode: 'not',
    },
  ];

  const fullDot = exportCustomPresetToTsv({ rows, scope: 'full', decimalSeparator: '.' });
  assert.equal(fullDot.rowCount, 4);
  assert.equal(fullDot.activeCount, 3);
  assert.ok(fullDot.tsvText.startsWith('Source\tMod\tMin\tMax\tMult\tMode\n'));
  assert.ok(fullDot.tsvText.includes('EXPLICIT\t+# to maximum Life\t10\t199\t1.5\t'));
  assert.ok(fullDot.tsvText.includes('MANUAL\tCustom Penalty Roll\t5\t25\t-1.25\t'));
  assert.ok(fullDot.tsvText.includes('IMPLICIT\t+#% to all Elemental Resistances\t5\t15\t\tREQ:12'));
  assert.ok(fullDot.tsvText.includes('MANUAL\tDisabled Brick Stat\t1\t10\t\tNOT'));

  const activeComma = exportCustomPresetToTsv({ rows, scope: 'selected', decimalSeparator: ',' });
  assert.equal(activeComma.rowCount, 3);
  assert.ok(activeComma.tsvText.includes('\t1,5\t'));
  assert.ok(activeComma.tsvText.includes('\t-1,25\t'));
  assert.ok(!activeComma.tsvText.includes('Disabled Brick Stat'));

  const aiPrompt = buildCustomPresetAiPrompt(fullDot.tsvText, {
    categoryLabel: 'Body Armour',
    itemNameOrBase: 'Falconer Jacket',
    formula: 'span',
    targetN: 4,
  });
  assert.ok(aiPrompt.includes('BUILD CONTEXT:'));
  assert.ok(aiPrompt.includes('Category: Body Armour'));
  assert.ok(aiPrompt.includes('Item / Base: Falconer Jacket'));
  assert.ok(aiPrompt.includes('Span (100 × Mult / (Max − Min))'));
  assert.ok(aiPrompt.includes('<= 30 DB-LINKED ROWS'));
  assert.ok(aiPrompt.includes('Source\tMod\tMin\tMax\tMult\tMode'));

  assert.equal(
    buildCustomPresetTsvFilename({ itemNameOrBase: 'Heart of the Well' }),
    'heart-of-the-well.tsv'
  );
});

test('parseCustomPresetTextImport round-trips rows, auto-links new DB stats with Source preference, and handles MANUAL & merge', () => {
  const existingRows: CustomModRow[] = [
    {
      id: 'existing-life',
      enabled: true,
      label: '+# to maximum Life',
      tradeStatId: 'explicit.stat_3299347043',
      tradeStatType: 'explicit',
      min: 10,
      max: 150,
      multiplier: 1.0,
      mode: 'weighted',
    },
  ];

  // Paste fenced TSV updating existing row + adding new ES DB stat (with blank Min/Max to pull DB defaults)
  // + adding PSEUDO life (verifying Source group disambiguation) + adding new MANUAL calc-only row + negative mult + REQ + NOT
  const pasted = [
    '```tsv',
    'Source\tMod\tMin\tMax\tMult\tMode',
    'EXPLICIT\t+# to maximum Life\t20\t199\t2,2\t',
    'EXPLICIT\t+# to maximum Energy Shield\t\t\t1.8\t',
    'IMPLICIT\t+#% to all Elemental Resistances\t5\t15\t\tREQ:10',
    'MANUAL\tCustom DPS Multiplier\t10\t50\t-0,75\t',
    'EXPLICIT\tUnknown Unindexed Homebrew Mod\t1\t5\t\tNOT',
    '```',
  ].join('\n');

  const res = parseCustomPresetTextImport({
    rawText: pasted,
    currentRows: existingRows,
    importMode: 'replace',
    dbSearchIndex: MOCK_DB_INDEX,
  });

  assert.equal(res.hasTableData, true);
  assert.equal(res.detectedFormat, 'tsv');
  assert.equal(res.totalRowCount, 5);
  assert.equal(res.linkedCount, 3);
  assert.equal(res.manualCount, 2);
  assert.equal(res.updatedCount, 1);
  assert.equal(res.newLinkedCount, 2);
  assert.equal(res.newManualCount, 2);

  // Existing row preserved ID & updated min/max/mult
  const lifeRow = res.nextRows[0];
  assert.equal(lifeRow.id, 'existing-life');
  assert.equal(lifeRow.min, 20);
  assert.equal(lifeRow.max, 199);
  assert.equal(lifeRow.multiplier, 2.2);
  assert.equal(lifeRow.tradeStatId, 'explicit.stat_3299347043');

  // Auto-linked new ES stat pulled DB min/max defaults (12..145)
  const esRow = res.nextRows[1];
  assert.equal(esRow.tradeStatId, 'explicit.stat_4052037485');
  assert.equal(esRow.tradeStatType, 'explicit');
  assert.equal(esRow.min, 12);
  assert.equal(esRow.max, 145);
  assert.equal(esRow.multiplier, 1.8);

  // Auto-linked IMPLICIT stat with REQ:10
  const impRow = res.nextRows[2];
  assert.equal(impRow.tradeStatId, 'implicit.stat_2901986750');
  assert.equal(impRow.mode, 'req');
  assert.equal(impRow.reqMin, '10');

  // Manual row with signed negative multiplier (-0.75 from EU comma `-0,75`)
  const manualRow = res.nextRows[3];
  assert.equal(manualRow.tradeStatId, undefined);
  assert.equal(manualRow.multiplier, -0.75);
  assert.equal(manualRow.mode, 'weighted');

  // Unmatched EXPLICIT stat fell back cleanly to MANUAL with an info note
  const fallbackRow = res.nextRows[4];
  assert.equal(fallbackRow.tradeStatId, undefined);
  assert.equal(fallbackRow.mode, 'not');
  assert.ok(res.warnings.some((w) => w.severity === 'info' && w.reason.includes('MANUAL')));

  // Source preference disambiguates PSEUDO vs EXPLICIT with identical label
  const pseudoImport = parseCustomPresetTextImport({
    rawText: 'Source\tMod\tMin\tMax\tMult\tMode\nPSEUDO\t+# to maximum Life\t10\t240\t1.5\t',
    currentRows: [],
    importMode: 'replace',
    dbSearchIndex: MOCK_DB_INDEX,
  });
  assert.equal(pseudoImport.nextRows[0].tradeStatId, 'pseudo.pseudo_total_life');
  assert.equal(pseudoImport.nextRows[0].tradeStatType, 'pseudo');

  // Merge mode keeps existing rows and appends new ones
  const merged = parseCustomPresetTextImport({
    rawText: 'Source\tMod\tMin\tMax\tMult\tMode\nMANUAL\tMerged Extra\t1\t10\t1.0\t',
    currentRows: existingRows,
    importMode: 'merge',
    dbSearchIndex: MOCK_DB_INDEX,
  });
  assert.equal(merged.nextRows.length, 2);
  assert.equal(merged.nextRows[0].id, 'existing-life');
  assert.equal(merged.nextRows[1].label, 'Merged Extra');
});

test('parseCustomPresetTextImport warns when > 35 DB-linked Trade stat filters are imported', () => {
  const bigDb: CustomDatabaseSearchItem[] = [];
  const lines = ['Source\tMod\tMin\tMax\tMult\tMode'];
  for (let i = 1; i <= 37; i += 1) {
    const text = `+# to Test Stat ${i}`;
    bigDb.push({
      id: `explicit.stat_${1000 + i}`,
      text,
      type: 'explicit',
      min: 1,
      max: 100,
      searchKey: `${text.toLowerCase()} explicit.stat_${1000 + i} explicit`,
    });
    lines.push(`EXPLICIT\t${text}\t1\t100\t1.0\t`);
  }

  const res = parseCustomPresetTextImport({
    rawText: lines.join('\n'),
    currentRows: [],
    importMode: 'replace',
    dbSearchIndex: bigDb,
  });

  assert.equal(res.estimatedTradeStatCount, 37);
  assert.ok(
    res.warnings.some((w) => w.reason.includes('37 / 35')),
    'Expected >35 DB-linked Trade stat filter budget warning'
  );
});
