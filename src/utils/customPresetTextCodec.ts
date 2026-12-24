import {
  CustomFormulaMode,
  CustomModMode,
  CustomModRow,
  CustomTargetN,
} from '../types/poe2';
import {
  CustomDatabaseSearchItem,
  createCustomRowId,
  extractTradeStatGroup,
} from './customModeEngine';
import { normalizeMetaModDisplayText } from './metaPresetEngine';
import {
  MODE_HEADERS,
  MOD_HEADERS,
  MULT_HEADERS,
  MetaDecimalSeparator,
  MetaDetectedFormat,
  MetaExportScope,
  MetaImportMode,
  detectFormatAndSplitRows,
  extractCandidateLines,
  formatExportMultiplier,
  normalizeHeaderCell,
  parseImportMultCell,
  sanitizeTsvCell,
  stripCellDecorators,
} from './metaPresetTextCodec';
import { POE2_TRADE_STAT_FILTER_BUDGET } from './tradeUrlBuilder';

export type CustomExportScope = MetaExportScope;
export type CustomDecimalSeparator = MetaDecimalSeparator;
export type CustomImportMode = MetaImportMode;
export type CustomDetectedFormat = MetaDetectedFormat;

export interface CustomPresetExportResult {
  tsvText: string;
  rowCount: number;
  activeCount: number;
  totalCount: number;
}

export interface CustomPresetAiPromptContext {
  categoryLabel?: string | null;
  itemNameOrBase?: string | null;
  formula: CustomFormulaMode;
  targetN: CustomTargetN;
}

export interface CustomImportWarning {
  lineNumber: number;
  rawText: string;
  reason: string;
  severity: 'warning' | 'info';
}

export interface CustomImportPreviewChange {
  rowId: string;
  sourceLabel: string;
  label: string;
  isLinkedDb: boolean;
  isNew: boolean;
  min: number;
  max: number;
  multiplier: number;
  mode: CustomModMode;
  reqMin: string;
}

export interface CustomPresetImportResult {
  nextRows: CustomModRow[];
  totalRowCount: number;
  activeRowCount: number;
  linkedCount: number;
  manualCount: number;
  newLinkedCount: number;
  newManualCount: number;
  updatedCount: number;
  weightedCount: number;
  reqCount: number;
  notCount: number;
  estimatedTradeStatCount: number;
  matchedRowCount: number;
  changes: CustomImportPreviewChange[];
  warnings: CustomImportWarning[];
  detectedFormat: CustomDetectedFormat;
  hasTableData: boolean;
}

const CUSTOM_TSV_HEADER = 'Source\tMod\tMin\tMax\tMult\tMode';

const SOURCE_HEADERS = new Set([
  'source',
  'group',
  'type',
  'section',
  'pool',
  'origin',
  'db',
]);
const CUSTOM_MOD_HEADERS = new Set([...MOD_HEADERS, 'label', 'name']);
const CUSTOM_MIN_HEADERS = new Set(['min', 'minroll', 'minimum', 'low', 'lo', 'from']);
const CUSTOM_MAX_HEADERS = new Set(['max', 'maxroll', 'maximum', 'high', 'hi', 'to', 'vmax']);

const KNOWN_DB_GROUPS = new Set([
  'explicit',
  'pseudo',
  'implicit',
  'enchant',
  'desecrated',
  'fractured',
  'sanctum',
  'skill',
  'rune',
]);

const MANUAL_SOURCE_TOKENS = new Set(['manual', 'calc', 'calconly', 'custom', 'free', 'freetext']);

function formatExportNumber(val: number, decimalSeparator: CustomDecimalSeparator): string {
  if (!Number.isFinite(val)) return '0';
  const rounded = Math.round(val * 1000) / 1000;
  const normalized = Object.is(rounded, -0) ? 0 : rounded;
  const str = String(normalized);
  return decimalSeparator === ',' ? str.replace('.', ',') : str;
}

function getRowExportSource(row: CustomModRow): string {
  if (row.tradeStatId && row.tradeStatId.trim()) {
    return extractTradeStatGroup(row.tradeStatId, row.tradeStatType).toUpperCase();
  }
  return 'MANUAL';
}

/**
 * Exports Custom Mode rows as a 6-column TSV:
 * `Source\tMod\tMin\tMax\tMult\tMode`
 */
export function exportCustomPresetToTsv(params: {
  rows: CustomModRow[];
  scope: CustomExportScope;
  decimalSeparator: CustomDecimalSeparator;
}): CustomPresetExportResult {
  const { rows, scope, decimalSeparator } = params;

  const lines: string[] = [CUSTOM_TSV_HEADER];
  let activeCount = 0;

  for (const row of rows) {
    if (row.enabled) activeCount += 1;
    if (scope === 'selected' && !row.enabled) continue;

    const sourceCell = getRowExportSource(row);
    const modCell = sanitizeTsvCell(row.label || '(unnamed mod)');
    const minCell = formatExportNumber(row.min, decimalSeparator);
    const maxCell = formatExportNumber(row.max, decimalSeparator);

    let multCell = '';
    let modeCell = '';

    if (row.mode === 'not') {
      modeCell = 'NOT';
    } else if (row.mode === 'req') {
      const trimmedReq = (row.reqMin ?? '').trim().replace(/,/g, '.');
      modeCell = trimmedReq ? `REQ:${trimmedReq}` : 'REQ';
    } else {
      multCell = formatExportMultiplier(row.multiplier, decimalSeparator, true);
    }

    lines.push(`${sourceCell}\t${modCell}\t${minCell}\t${maxCell}\t${multCell}\t${modeCell}`);
  }

  return {
    tsvText: lines.join('\n'),
    rowCount: lines.length - 1,
    activeCount,
    totalCount: rows.length,
  };
}

/**
 * Wraps a `.`-decimal 6-column Custom Mode TSV with a zero-friction AI prompt for Gemini / LLMs.
 */
export function buildCustomPresetAiPrompt(
  tsvText: string,
  context: CustomPresetAiPromptContext
): string {
  const formulaLabel =
    context.formula === 'span'
      ? 'Span (100 × Mult / (Max − Min))'
      : 'Standard (100 × Mult / Max)';
  const targetNLabel = context.targetN === 'all' ? 'All active rows' : `Top ${context.targetN} rows`;

  const contextLines: string[] = [
    `- Category: ${context.categoryLabel?.trim() || 'Any Category'}`,
  ];
  if (context.itemNameOrBase?.trim()) {
    contextLines.push(`- Item / Base: ${context.itemNameOrBase.trim()}`);
  }
  contextLines.push(`- Weight Formula: ${formulaLabel}`);
  contextLines.push(`- Target Ceiling: ${targetNLabel}`);

  const parts: string[] = [
    'BUILD CONTEXT: Use the Path of Exile 2 build or custom item goal we are already discussing in this chat (ascendancy, main skill, damage scaling, defense layers, economy, and bricking mechanics). If this is a brand-new conversation with no context yet, ask me briefly what build or item I am optimizing for before filling the table.',
    '',
    'CUSTOM WEIGHT SHEET CONTEXT:',
    ...contextLines,
    '',
    'WEIGHTING & CALIBRATION RULES:',
    '1. Priority Scale (`Mult`):',
    '   - Positive weights (`Mult >= 0.5`): `2.0–2.5` core build-defining stats, `1.3–1.9` high-priority stats, `0.9–1.2` strong secondary/QoL stats, `0.5–0.8` useful tie-breakers.',
    '   - Negative penalty weights (optional, `-0.5` to `-2.5`): use negative `Mult` when penalizing undesirable rolls on a signed scoring sheet.',
    '   - Avoid trivial micro-weights between `-0.4` and `+0.4` (omit neutral/unused mods from the output).',
    '2. `Mode` Column:',
    '   - Leave blank for standard weighted rows (`Mult` filled).',
    '   - Use `REQ` or `REQ:<min>` (e.g. `REQ:50`) for mandatory stat filters (leave `Mult` blank).',
    '   - Use `NOT` (with blank `Mult`) strictly for genuinely bricking/unwanted stats.',
    '3. PoE 2 Trade Stat Filter Budget Cap (**STRICTLY <= 30 DB-LINKED ROWS**): Keep total active DB-linked rows (`EXPLICIT`, `PSEUDO`, `IMPLICIT`, `ENCHANT`, `DESECRATED`, `FRACTURED`, `SANCTUM`, `SKILL`) at **<= 30 rows** so the Trade query stays safely below PoE 2 Trade\'s ~35 stat filter cap.',
    '4. Adding / Updating Rows: Keep existing `Source`, `Mod`, `Min`, and `Max` columns accurate (you may adjust `Min`/`Max` roll bounds if calibrating custom tiers, or add new official PoE 2 stat templates with `Source = EXPLICIT` / `PSEUDO` / `IMPLICIT` / `ENCHANT` or `MANUAL`).',
    '',
    'STRICT OUTPUT FORMAT (FOR 1-CLICK IMPORT):',
    '- Return ONLY a single fenced `tsv` code block with header `Source\tMod\tMin\tMax\tMult\tMode`.',
    '- Always use dot `.` decimals (e.g. `1.5`, `-1.0`, `0.8`).',
    '- Return ONLY active rows you want in the Custom sheet.',
    '',
    '```tsv',
    tsvText.trim(),
    '```',
  ];

  return parts.join('\n');
}

/**
 * Generates a clean filename slug for Custom Mode `.tsv` download.
 */
export function buildCustomPresetTsvFilename(params: {
  itemNameOrBase?: string | null;
  categoryLabel?: string | null;
  presetName?: string | null;
}): string {
  const base =
    params.presetName?.trim() ||
    params.itemNameOrBase?.trim() ||
    params.categoryLabel?.trim() ||
    'exileweight-custom-sheet';
  const slug = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'exileweight-custom-sheet'}.tsv`;
}

// ============================================================================
// Custom Mode Omnivorous Import Parser (with O(1) DB Auto-Linking)
// ============================================================================

interface CustomColumnMap {
  sourceIdx: number;
  modIdx: number;
  minIdx: number;
  maxIdx: number;
  multIdx: number;
  modeIdx: number;
  hasHeader: boolean;
}

function parseSourceCell(raw: string): {
  kind: 'manual' | 'db_group' | 'unknown' | 'empty';
  group: string | null;
} {
  const cleaned = stripCellDecorators(raw)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '—') {
    return { kind: 'empty', group: null };
  }
  if (MANUAL_SOURCE_TOKENS.has(cleaned)) {
    return { kind: 'manual', group: null };
  }
  if (cleaned === 'vaal' || cleaned === 'corrupted') {
    return { kind: 'db_group', group: 'enchant' };
  }
  if (KNOWN_DB_GROUPS.has(cleaned)) {
    return { kind: 'db_group', group: cleaned };
  }
  return { kind: 'unknown', group: null };
}

function parseNumericCell(raw: string): { ok: boolean; empty: boolean; value: number } {
  const cleaned = stripCellDecorators(raw).replace(/%$/, '').trim();
  if (!cleaned || cleaned === '-' || cleaned === '—') {
    return { ok: true, empty: true, value: 0 };
  }
  const normalized = cleaned.replace(/,/g, '.');
  if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(normalized)) {
    return { ok: false, empty: false, value: 0 };
  }
  const num = Number(normalized);
  if (!Number.isFinite(num)) {
    return { ok: false, empty: false, value: 0 };
  }
  return { ok: true, empty: false, value: Math.round(num * 1000) / 1000 };
}

function parseCustomModeCell(raw: string): {
  mode: CustomModMode | null;
  reqMin: string;
  invalidToken?: string;
} {
  const cleaned = stripCellDecorators(raw).trim();
  const lower = cleaned.toLowerCase();

  if (
    !lower ||
    lower === '-' ||
    lower === '—' ||
    lower === 'weighted' ||
    lower === 'weight' ||
    lower === 'w' ||
    lower === 'normal'
  ) {
    return { mode: 'weighted', reqMin: '' };
  }

  if (lower === 'not' || lower === 'exclude' || lower === 'excluded' || lower === 'ban') {
    return { mode: 'not', reqMin: '' };
  }

  if (lower === 'req' || lower === 'required' || lower === 'and') {
    return { mode: 'req', reqMin: '' };
  }

  const reqMatch = cleaned.match(/^(?:req|required|and)\s*(?::|>=|≥|\s)\s*(.+)$/i);
  if (reqMatch) {
    const parsedNum = parseNumericCell(reqMatch[1]);
    if (!parsedNum.ok) {
      return { mode: null, reqMin: '', invalidToken: cleaned };
    }
    return { mode: 'req', reqMin: parsedNum.empty ? '' : String(parsedNum.value) };
  }

  return { mode: null, reqMin: '', invalidToken: cleaned };
}

function detectCustomColumnMap(firstRowCells: string[]): CustomColumnMap {
  const normCells = firstRowCells.map(normalizeHeaderCell);

  let sourceIdx = -1;
  let modIdx = -1;
  let minIdx = -1;
  let maxIdx = -1;
  let multIdx = -1;
  let modeIdx = -1;

  for (let i = 0; i < normCells.length; i += 1) {
    const h = normCells[i];
    if (sourceIdx < 0 && SOURCE_HEADERS.has(h)) sourceIdx = i;
    else if (modIdx < 0 && CUSTOM_MOD_HEADERS.has(h)) modIdx = i;
    else if (minIdx < 0 && CUSTOM_MIN_HEADERS.has(h)) minIdx = i;
    else if (maxIdx < 0 && CUSTOM_MAX_HEADERS.has(h)) maxIdx = i;
    else if (multIdx < 0 && MULT_HEADERS.has(h)) multIdx = i;
    else if (modeIdx < 0 && MODE_HEADERS.has(h)) modeIdx = i;
  }

  const recognizedHeaders =
    (sourceIdx >= 0 ? 1 : 0) +
    (modIdx >= 0 ? 1 : 0) +
    (minIdx >= 0 ? 1 : 0) +
    (maxIdx >= 0 ? 1 : 0) +
    (multIdx >= 0 ? 1 : 0) +
    (modeIdx >= 0 ? 1 : 0);

  if (recognizedHeaders >= 2 && modIdx >= 0) {
    return {
      sourceIdx,
      modIdx,
      minIdx,
      maxIdx,
      multIdx,
      modeIdx,
      hasHeader: true,
    };
  }

  // Headerless detection: if col 0 is a known source token (`EXPLICIT`, `MANUAL`, etc.), assume 6-column format
  const col0Src = parseSourceCell(firstRowCells[0] ?? '');
  if (col0Src.kind === 'manual' || col0Src.kind === 'db_group') {
    return {
      sourceIdx: 0,
      modIdx: 1,
      minIdx: 2,
      maxIdx: 3,
      multIdx: 4,
      modeIdx: 5,
      hasHeader: false,
    };
  }

  // Headerless 5-column `[Mod, Min, Max, Mult, Mode]` fallback
  if (firstRowCells.length >= 4) {
    return {
      sourceIdx: -1,
      modIdx: 0,
      minIdx: 1,
      maxIdx: 2,
      multIdx: 3,
      modeIdx: firstRowCells.length >= 5 ? 4 : -1,
      hasHeader: false,
    };
  }

  // Headerless 2-3 column `[Mod, Mult, Mode]` fallback
  return {
    sourceIdx: -1,
    modIdx: 0,
    minIdx: -1,
    maxIdx: -1,
    multIdx: 1,
    modeIdx: firstRowCells.length >= 3 ? 2 : -1,
    hasHeader: false,
  };
}

function normalizeExactLabel(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase();
}

function buildDbStatLookup(dbSearchIndex: CustomDatabaseSearchItem[]): {
  byTypeAndExact: Map<string, CustomDatabaseSearchItem>;
  byExact: Map<string, CustomDatabaseSearchItem>;
  byTypeAndNorm: Map<string, CustomDatabaseSearchItem>;
  byNorm: Map<string, CustomDatabaseSearchItem>;
} {
  const byTypeAndExact = new Map<string, CustomDatabaseSearchItem>();
  const byExact = new Map<string, CustomDatabaseSearchItem>();
  const byTypeAndNorm = new Map<string, CustomDatabaseSearchItem>();
  const byNorm = new Map<string, CustomDatabaseSearchItem>();

  for (const item of dbSearchIndex) {
    const exact = normalizeExactLabel(item.text);
    if (exact) {
      const exactTypeKey = `${item.type}::${exact}`;
      if (!byTypeAndExact.has(exactTypeKey)) byTypeAndExact.set(exactTypeKey, item);
      if (!byExact.has(exact)) byExact.set(exact, item);
    }
    const norm = normalizeMetaModDisplayText(item.text);
    if (norm) {
      const typeKey = `${item.type}::${norm}`;
      if (!byTypeAndNorm.has(typeKey)) byTypeAndNorm.set(typeKey, item);
      if (!byNorm.has(norm)) byNorm.set(norm, item);
    }
  }

  return { byTypeAndExact, byExact, byTypeAndNorm, byNorm };
}

function summarizeCustomRows(rows: CustomModRow[]): {
  totalRowCount: number;
  activeRowCount: number;
  linkedCount: number;
  manualCount: number;
  weightedCount: number;
  reqCount: number;
  notCount: number;
  estimatedTradeStatCount: number;
} {
  let activeRowCount = 0;
  let linkedCount = 0;
  let manualCount = 0;
  let weightedCount = 0;
  let reqCount = 0;
  let notCount = 0;
  const emittedWeightIds = new Set<string>();
  const emittedReqIds = new Set<string>();
  const emittedNotIds = new Set<string>();

  for (const row of rows) {
    const isLinked = Boolean(row.tradeStatId?.trim());
    if (isLinked) linkedCount += 1;
    else manualCount += 1;

    if (!row.enabled) continue;
    activeRowCount += 1;

    if (row.mode === 'not') {
      notCount += 1;
      if (isLinked && row.tradeStatId) emittedNotIds.add(row.tradeStatId);
    } else if (row.mode === 'req') {
      reqCount += 1;
      if (isLinked && row.tradeStatId) emittedReqIds.add(row.tradeStatId);
    } else {
      if (row.multiplier !== 0) {
        weightedCount += 1;
        if (isLinked && row.tradeStatId) emittedWeightIds.add(row.tradeStatId);
      }
    }
  }

  return {
    totalRowCount: rows.length,
    activeRowCount,
    linkedCount,
    manualCount,
    weightedCount,
    reqCount,
    notCount,
    estimatedTradeStatCount:
      emittedWeightIds.size + emittedReqIds.size + emittedNotIds.size,
  };
}

/**
 * Parses pasted TSV / Markdown / CSV text into Custom Mode rows.
 * Updates existing rows, auto-links new rows against `dbSearchIndex` (exact normalized match,
 * preferring the `Source` group when provided), or creates `MANUAL` (`Calc Only`) rows cleanly.
 */
export function parseCustomPresetTextImport(params: {
  rawText: string;
  currentRows: CustomModRow[];
  importMode: CustomImportMode;
  dbSearchIndex: CustomDatabaseSearchItem[];
}): CustomPresetImportResult {
  const { rawText, currentRows, importMode, dbSearchIndex } = params;
  const trimmed = rawText.trim();

  const emptyResult = (format: CustomDetectedFormat = 'empty'): CustomPresetImportResult => {
    const counts = summarizeCustomRows(currentRows);
    return {
      nextRows: [...currentRows],
      ...counts,
      newLinkedCount: 0,
      newManualCount: 0,
      updatedCount: 0,
      matchedRowCount: 0,
      changes: [],
      warnings: [],
      detectedFormat: format,
      hasTableData: false,
    };
  };

  if (!trimmed) return emptyResult('empty');

  const candidateLines = extractCandidateLines(rawText);
  const { format, rows } = detectFormatAndSplitRows(candidateLines);
  if (format === 'empty' || rows.length === 0) {
    return {
      ...emptyResult('empty'),
      warnings: [
        {
          lineNumber: 1,
          rawText: trimmed.slice(0, 120),
          reason:
            'No table data detected. Paste a tab-separated (TSV), Markdown pipe table, or CSV table.',
          severity: 'warning',
        },
      ],
    };
  }

  const colMap = detectCustomColumnMap(rows[0].cells);
  const startRowIdx = colMap.hasHeader ? 1 : 0;

  if (rows.length <= startRowIdx) {
    return {
      ...emptyResult(format),
      warnings: [
        {
          lineNumber: rows[0].lineNumber,
          rawText: rows[0].rawText,
          reason: 'Header row found, but no mod rows were pasted underneath.',
          severity: 'warning',
        },
      ],
    };
  }

  // Index existing rows for O(1) lookup by `(source, normalizedLabel)` and `normalizedLabel`
  const existingBySourceAndNorm = new Map<string, CustomModRow>();
  const existingByNorm = new Map<string, CustomModRow>();
  for (const existing of currentRows) {
    const norm = normalizeMetaModDisplayText(existing.label);
    if (!norm) continue;
    const src = getRowExportSource(existing).toLowerCase();
    if (!existingBySourceAndNorm.has(`${src}::${norm}`)) {
      existingBySourceAndNorm.set(`${src}::${norm}`, existing);
    }
    if (!existingByNorm.has(norm)) {
      existingByNorm.set(norm, existing);
    }
  }

  const dbLookup = buildDbStatLookup(dbSearchIndex);

  const nextRowsById = new Map<string, CustomModRow>();
  const orderedRowIds: string[] = [];

  if (importMode === 'merge') {
    for (const existing of currentRows) {
      nextRowsById.set(existing.id, { ...existing });
      orderedRowIds.push(existing.id);
    }
  }

  const warnings: CustomImportWarning[] = [];
  const changes: CustomImportPreviewChange[] = [];
  let matchedRowCount = 0;
  let newLinkedCount = 0;
  let newManualCount = 0;
  let updatedCount = 0;

  for (let i = startRowIdx; i < rows.length; i += 1) {
    const row = rows[i];
    const cells = row.cells;

    const rawSource = colMap.sourceIdx >= 0 ? (cells[colMap.sourceIdx] ?? '') : '';
    const rawMod = colMap.modIdx >= 0 ? (cells[colMap.modIdx] ?? '') : '';
    const rawMin = colMap.minIdx >= 0 ? (cells[colMap.minIdx] ?? '') : '';
    const rawMax = colMap.maxIdx >= 0 ? (cells[colMap.maxIdx] ?? '') : '';
    const rawMult = colMap.multIdx >= 0 ? (cells[colMap.multIdx] ?? '') : '';
    const rawMode = colMap.modeIdx >= 0 ? (cells[colMap.modeIdx] ?? '') : '';

    // Skip repeated header lines
    if (
      CUSTOM_MOD_HEADERS.has(normalizeHeaderCell(rawMod)) &&
      (SOURCE_HEADERS.has(normalizeHeaderCell(rawSource)) ||
        MULT_HEADERS.has(normalizeHeaderCell(rawMult)))
    ) {
      continue;
    }

    const cleanedLabel = stripCellDecorators(rawMod);
    if (!cleanedLabel) continue;

    const sourceParsed = parseSourceCell(rawSource);
    const modeParsed = parseCustomModeCell(rawMode);
    if (modeParsed.mode === null) {
      warnings.push({
        lineNumber: row.lineNumber,
        rawText: row.rawText,
        reason: `Invalid Mode "${modeParsed.invalidToken}" (expected blank, REQ, REQ:<min>, or NOT).`,
        severity: 'warning',
      });
      continue;
    }

    const minParsed = parseNumericCell(rawMin);
    if (!minParsed.ok) {
      warnings.push({
        lineNumber: row.lineNumber,
        rawText: row.rawText,
        reason: `Invalid Min "${rawMin.trim()}" for "${cleanedLabel}".`,
        severity: 'warning',
      });
      continue;
    }

    const maxParsed = parseNumericCell(rawMax);
    if (!maxParsed.ok) {
      warnings.push({
        lineNumber: row.lineNumber,
        rawText: row.rawText,
        reason: `Invalid Max "${rawMax.trim()}" for "${cleanedLabel}".`,
        severity: 'warning',
      });
      continue;
    }

    // Parse signed Mult (both positive and negative supported in Custom Mode)
    const multParsed = parseImportMultCell(rawMult, true);
    if (multParsed.kind === 'invalid' && modeParsed.mode === 'weighted') {
      warnings.push({
        lineNumber: row.lineNumber,
        rawText: row.rawText,
        reason: multParsed.reason ?? `Invalid Mult "${rawMult.trim()}"`,
        severity: 'warning',
      });
      continue;
    }

    const exactLabel = normalizeExactLabel(cleanedLabel);
    const normLabel = normalizeMetaModDisplayText(cleanedLabel);

    // 1. Try matching an existing row
    const desiredSourceKey =
      sourceParsed.kind === 'manual'
        ? 'manual'
        : sourceParsed.kind === 'db_group' && sourceParsed.group
          ? sourceParsed.group
          : null;

    const matchedExisting =
      (desiredSourceKey
        ? existingBySourceAndNorm.get(`${desiredSourceKey}::${normLabel}`)
        : undefined) ?? existingByNorm.get(normLabel);

    // 2. Resolve DB link if not explicitly MANUAL (exact match first, then template-normalized fallback)
    let resolvedDbItem: CustomDatabaseSearchItem | undefined;
    if (sourceParsed.kind !== 'manual') {
      if (sourceParsed.kind === 'db_group' && sourceParsed.group) {
        resolvedDbItem =
          dbLookup.byTypeAndExact.get(`${sourceParsed.group}::${exactLabel}`) ??
          dbLookup.byExact.get(exactLabel) ??
          dbLookup.byTypeAndNorm.get(`${sourceParsed.group}::${normLabel}`) ??
          dbLookup.byNorm.get(normLabel);
      } else {
        resolvedDbItem = dbLookup.byExact.get(exactLabel) ?? dbLookup.byNorm.get(normLabel);
      }
    }

    // Determine final tradeStatId / tradeStatType / label / min / max
    let tradeStatId: string | undefined;
    let tradeStatType: string | undefined;
    let finalLabel = cleanedLabel;

    if (sourceParsed.kind === 'manual') {
      tradeStatId = undefined;
      tradeStatType = undefined;
    } else if (resolvedDbItem) {
      tradeStatId = resolvedDbItem.id;
      tradeStatType = resolvedDbItem.type;
      finalLabel = resolvedDbItem.text;
    } else if (matchedExisting?.tradeStatId) {
      tradeStatId = matchedExisting.tradeStatId;
      tradeStatType =
        matchedExisting.tradeStatType ?? extractTradeStatGroup(matchedExisting.tradeStatId);
      finalLabel = matchedExisting.label;
    }

    const finalMin = !minParsed.empty
      ? minParsed.value
      : matchedExisting
        ? matchedExisting.min
        : resolvedDbItem?.min ?? 0;

    const finalMax = !maxParsed.empty
      ? maxParsed.value
      : matchedExisting
        ? matchedExisting.max
        : resolvedDbItem?.max ?? 100;

    let finalMult = matchedExisting ? matchedExisting.multiplier : 1;
    if (modeParsed.mode === 'not' || modeParsed.mode === 'req') {
      finalMult = matchedExisting ? matchedExisting.multiplier : 1;
    } else if (multParsed.kind === 'positive' || multParsed.kind === 'negative') {
      finalMult = multParsed.value;
    } else if (multParsed.kind === 'zero') {
      finalMult = 0;
    } else if (multParsed.kind === 'empty') {
      finalMult = matchedExisting ? matchedExisting.multiplier : 1;
    }

    const rowId = matchedExisting?.id ?? createCustomRowId();
    const isNew = !matchedExisting;

    const builtRow: CustomModRow = {
      id: rowId,
      enabled: true,
      label: finalLabel,
      ...(tradeStatId ? { tradeStatId, tradeStatType } : {}),
      min: finalMin,
      max: finalMax,
      multiplier: finalMult,
      mode: modeParsed.mode,
      ...(modeParsed.mode === 'req' && modeParsed.reqMin ? { reqMin: modeParsed.reqMin } : {}),
    };

    if (!nextRowsById.has(rowId)) {
      orderedRowIds.push(rowId);
    }
    nextRowsById.set(rowId, builtRow);
    matchedRowCount += 1;

    if (isNew) {
      if (tradeStatId) {
        newLinkedCount += 1;
      } else {
        newManualCount += 1;
        if (sourceParsed.kind === 'db_group') {
          warnings.push({
            lineNumber: row.lineNumber,
            rawText: row.rawText,
            reason: `"${cleanedLabel}" did not match an indexed PoE 2 Trade stat — added as MANUAL (Calc Only).`,
            severity: 'info',
          });
        }
      }
    } else {
      updatedCount += 1;
    }

    changes.push({
      rowId,
      sourceLabel: tradeStatId ? (tradeStatType ?? 'explicit').toUpperCase() : 'MANUAL',
      label: finalLabel,
      isLinkedDb: Boolean(tradeStatId),
      isNew,
      min: finalMin,
      max: finalMax,
      multiplier: finalMult,
      mode: modeParsed.mode,
      reqMin: modeParsed.mode === 'req' ? modeParsed.reqMin : '',
    });
  }

  const nextRows: CustomModRow[] = [];
  for (const id of orderedRowIds) {
    const r = nextRowsById.get(id);
    if (r) nextRows.push(r);
  }

  const counts = summarizeCustomRows(nextRows);

  if (counts.estimatedTradeStatCount > POE2_TRADE_STAT_FILTER_BUDGET) {
    warnings.push({
      lineNumber: 0,
      rawText: '',
      reason: `Imported sheet emits ${counts.estimatedTradeStatCount} / ${POE2_TRADE_STAT_FILTER_BUDGET} DB-linked Trade stat filters — PoE 2 Trade rejects queries exceeding ~${POE2_TRADE_STAT_FILTER_BUDGET} stats.`,
      severity: 'warning',
    });
  }

  return {
    nextRows,
    ...counts,
    newLinkedCount,
    newManualCount,
    updatedCount,
    matchedRowCount,
    changes,
    warnings,
    detectedFormat: format,
    hasTableData: true,
  };
}
