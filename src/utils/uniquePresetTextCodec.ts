import {
  ModDefinition,
  SelectedModConfig,
  SelectedUniqueStatConfig,
  UniqueItemRecord,
  UniqueStatLine,
  VmaxOverrides,
} from '../types/poe2';
import { normalizeMetaModDisplayText } from './metaPresetEngine';
import {
  MODE_HEADERS,
  MOD_HEADERS,
  MULT_HEADERS,
  MetaDecimalSeparator,
  MetaDetectedFormat,
  MetaExportScope,
  MetaImportMode,
  SECTION_HEADERS,
  detectFormatAndSplitRows,
  extractCandidateLines,
  formatExportMultiplier,
  normalizeHeaderCell,
  parseImportMultCell,
  sanitizeTsvCell,
  stripCellDecorators,
} from './metaPresetTextCodec';
import { resolveModConstraintMode } from './modConstraintMode';
import { POE2_TRADE_STAT_FILTER_BUDGET } from './tradeUrlBuilder';
import { computeModRollSummary } from './weightCalculator';

export type UniqueExportSectionCode = 'IMPLICIT' | 'EXPLICIT' | 'VAAL';
export type UniqueExportScope = MetaExportScope;
export type UniqueDecimalSeparator = MetaDecimalSeparator;
export type UniqueImportMode = MetaImportMode;
export type UniqueDetectedFormat = MetaDetectedFormat;

export interface UniquePoolEntry {
  kind: 'unique_stat' | 'vaal_mod';
  entryId: string;
  sectionCode: UniqueExportSectionCode;
  displayTemplate: string;
  rawText: string;
  rangeDisplay: string;
  statLine?: UniqueStatLine;
  vaalMod?: ModDefinition;
  matchKeys: string[];
}

export interface UniquePresetExportPool {
  unique: UniqueItemRecord;
  activeBaseType: string;
  activeCategoryLabel: string;
  variantLabel: string | null;
  variableModPool: boolean;
  maxRolledMods: number;
  entries: UniquePoolEntry[];
  byEntryId: Map<string, UniquePoolEntry>;
  fixedLineTexts: string[];
  fixedLineMatchKeys: Set<string>;
}

export interface UniquePresetExportResult {
  tsvText: string;
  rowCount: number;
  selectedCount: number;
  totalPoolCount: number;
}

export interface UniquePresetAiPromptContext {
  unique: UniqueItemRecord;
  activeBaseType: string;
  activeCategoryLabel: string;
  variantLabel?: string | null;
  fixedLineTexts: string[];
}

export interface UniqueImportWarning {
  lineNumber: number;
  rawText: string;
  reason: string;
  severity: 'warning' | 'info';
}

export interface UniqueImportPreviewChange {
  entryId: string;
  kind: 'unique_stat' | 'vaal_mod';
  sectionCode: UniqueExportSectionCode;
  text: string;
  action: 'weighted' | 'req' | 'not' | 'clear';
  multiplier: number;
  reqValue: string;
  isChanged: boolean;
}

export interface UniquePresetImportResult {
  nextSelectedUniqueStats: SelectedUniqueStatConfig[];
  nextSelectedVaalMods: SelectedModConfig[];
  weightedCount: number;
  reqCount: number;
  notCount: number;
  totalActiveCount: number;
  estimatedTradeStatCount: number;
  clearedCount: number;
  unchangedCount: number;
  matchedRowCount: number;
  changes: UniqueImportPreviewChange[];
  warnings: UniqueImportWarning[];
  detectedFormat: UniqueDetectedFormat;
  hasTableData: boolean;
}

const UNIQUE_TSV_HEADER = 'Section\tMod\tMult\tMode\tRange';
const MIN_HEADERS = new Set(['min', 'reqmin', 'minroll', 'minimum', 'minval', 'minvalue']);
const RANGE_HEADERS = new Set(['range', 'roll', 'rolls', 'values', 'span', 'tier', 'tiers']);

/**
 * Normalizes a Unique mod string into a canonical matching key so BOTH:
 * - normalized `#` template: `Gain #% of Damage as Extra Fire Damage`, `Grants Skill: Level # Rend`
 * - parenthesized range form: `Gain (9-15)% of Damage as Extra Fire Damage`, `Grants Skill: Level (1-20) Rend`
 * - bare range form: `Gain 9-15% of Damage as Extra Fire Damage`, `Grants Skill: Level 1-20 Rend`
 * resolve to the exact same key (case-insensitive, collapsed whitespace).
 */
export function normalizeUniqueModMatchKey(raw: string): string {
  const cleaned = stripCellDecorators(raw)
    .replace(/[–—]/g, '-')
    // Convert parenthesized numeric ranges like `(9-15)`, `(-10-20)`, `(1.5-2.5)` -> `#`
    .replace(/\(\s*-?\d+(?:\.\d+)?\s*(?:-|to)\s*-?\d+(?:\.\d+)?\s*\)/gi, '#')
    // Convert bare numeric ranges like `9-15%` or `Level 1-20` -> `#`
    .replace(/(?<![a-z0-9])\d+(?:\.\d+)?\s*-\s*\d+(?:\.\d+)?(?![a-z0-9])/gi, '#');
  return normalizeMetaModDisplayText(cleaned);
}

/**
 * Generates all normalized match keys for a UniqueStatLine so exact `#` templates,
 * parenthesized `(min-max)` raw text, and single-value pool mods (e.g. `+1% ...` vs `+#% ...`) all match cleanly.
 */
function buildUniqueStatMatchKeys(line: UniqueStatLine): string[] {
  const keys = new Set<string>();
  const add = (val: string) => {
    const k = val.trim();
    if (k) keys.add(k);
  };

  if (line.normalizedTemplate) {
    add(normalizeMetaModDisplayText(line.normalizedTemplate));
    add(normalizeUniqueModMatchKey(line.normalizedTemplate));
  }
  if (line.rawText) {
    add(normalizeMetaModDisplayText(line.rawText));
    add(normalizeUniqueModMatchKey(line.rawText));
  }
  // For single-value pool mods (e.g. `+1% to all Maximum Elemental Resistances`),
  // also allow matching when numbers are replaced with `#`.
  if (line.isPoolSingleValue && line.rawText) {
    const hashified = line.rawText.replace(/(?<![a-z0-9])\d+(?:\.\d+)?(?![a-z0-9])/gi, '#');
    add(normalizeMetaModDisplayText(hashified));
  }
  return Array.from(keys);
}

function formatUniqueStatExportRange(line: UniqueStatLine): string {
  if (line.isDualRange && line.rawRanges) {
    const [[a, b], [c, d]] = line.rawRanges;
    return `${a}-${b} to ${c}-${d}`;
  }
  if (typeof line.min === 'number' && typeof line.max === 'number') {
    if (line.min === line.max) return String(line.min);
    return `${line.min}-${line.max}`;
  }
  return '';
}

function formatVaalExportRange(
  mod: ModDefinition,
  maxIlvl: number,
  vmaxOverride?: number
): string {
  const summary = computeModRollSummary(mod, maxIlvl, vmaxOverride);
  if (summary.availableTiers.length === 0) return '';
  return sanitizeTsvCell(summary.rangeDisplay || '')
    .replace(/\s*[–—]\s*/g, '-')
    .replace(/\s*-\s*/g, '-')
    .trim();
}

/**
 * Builds the canonical section-ordered export/import pool for the active Unique item:
 * `IMPLICIT` -> `EXPLICIT` -> `VAAL` (omitting empty sections naturally).
 */
export function buildUniquePresetExportPool(params: {
  unique: UniqueItemRecord;
  activeBaseType?: string;
  activeCategoryLabel?: string;
  variantLabel?: string | null;
  rollableImplicits: UniqueStatLine[];
  rollableExplicits: UniqueStatLine[];
  fixedLines: UniqueStatLine[];
  vaalMods: ModDefinition[];
  maxIlvl?: number;
  vmaxOverrides?: VmaxOverrides;
}): UniquePresetExportPool {
  const {
    unique,
    activeBaseType,
    activeCategoryLabel,
    variantLabel = null,
    rollableImplicits,
    rollableExplicits,
    fixedLines,
    vaalMods,
    maxIlvl = 82,
    vmaxOverrides = {},
  } = params;

  const entries: UniquePoolEntry[] = [];
  const byEntryId = new Map<string, UniquePoolEntry>();

  const pushUniqueStat = (line: UniqueStatLine, sectionCode: 'IMPLICIT' | 'EXPLICIT') => {
    const displayTemplate = sanitizeTsvCell(line.normalizedTemplate || line.rawText);
    const entry: UniquePoolEntry = {
      kind: 'unique_stat',
      entryId: line.id,
      sectionCode,
      displayTemplate,
      rawText: sanitizeTsvCell(line.rawText),
      rangeDisplay: formatUniqueStatExportRange(line),
      statLine: line,
      matchKeys: buildUniqueStatMatchKeys(line),
    };
    entries.push(entry);
    byEntryId.set(entry.entryId, entry);
  };

  for (const line of rollableImplicits) {
    pushUniqueStat(line, 'IMPLICIT');
  }
  for (const line of rollableExplicits) {
    pushUniqueStat(line, 'EXPLICIT');
  }
  for (const mod of vaalMods) {
    const displayTemplate = sanitizeTsvCell(mod.text);
    const entry: UniquePoolEntry = {
      kind: 'vaal_mod',
      entryId: mod.id,
      sectionCode: 'VAAL',
      displayTemplate,
      rawText: displayTemplate,
      rangeDisplay: formatVaalExportRange(mod, maxIlvl, vmaxOverrides[mod.id]),
      vaalMod: mod,
      matchKeys: Array.from(
        new Set([normalizeMetaModDisplayText(mod.text), normalizeUniqueModMatchKey(mod.text)])
      ).filter(Boolean),
    };
    entries.push(entry);
    byEntryId.set(entry.entryId, entry);
  }

  const fixedLineTexts: string[] = [];
  const fixedLineMatchKeys = new Set<string>();
  for (const fixed of fixedLines) {
    const cleanRaw = sanitizeTsvCell(fixed.rawText);
    if (!cleanRaw) continue;
    fixedLineTexts.push(cleanRaw);
    for (const k of buildUniqueStatMatchKeys(fixed)) {
      fixedLineMatchKeys.add(k);
    }
  }

  return {
    unique,
    activeBaseType: activeBaseType || unique.baseType,
    activeCategoryLabel: activeCategoryLabel || unique.categoryLabel,
    variantLabel,
    variableModPool: Boolean(unique.variableModPool),
    maxRolledMods: unique.maxRolledMods ?? 4,
    entries,
    byEntryId,
    fixedLineTexts,
    fixedLineMatchKeys,
  };
}

/**
 * Exports the active Unique's rollable mods & Vaal implicits as a 5-column TSV:
 * `Section\tMod\tMult\tMode\tRange`
 */
export function exportUniquePresetToTsv(params: {
  pool: UniquePresetExportPool;
  selectedUniqueStats: SelectedUniqueStatConfig[];
  selectedVaalMods: SelectedModConfig[];
  scope: UniqueExportScope;
  decimalSeparator: UniqueDecimalSeparator;
}): UniquePresetExportResult {
  const { pool, selectedUniqueStats, selectedVaalMods, scope, decimalSeparator } = params;

  const statById = new Map<string, SelectedUniqueStatConfig>();
  for (const sel of selectedUniqueStats) {
    statById.set(sel.statLineId, sel);
  }

  const vaalById = new Map<string, SelectedModConfig>();
  for (const sel of selectedVaalMods) {
    vaalById.set(sel.modId, sel);
  }

  const lines: string[] = [UNIQUE_TSV_HEADER];
  let selectedCount = 0;
  let totalPoolCount = 0;

  for (const entry of pool.entries) {
    totalPoolCount += 1;

    if (entry.kind === 'unique_stat') {
      const sel = statById.get(entry.entryId);
      const isNot = Boolean(sel?.excluded);
      const isReq = Boolean(sel?.required && !isNot);
      const hasActiveMult = Boolean(
        sel && !isNot && Number.isFinite(sel.multiplier) && sel.multiplier > 0
      );
      const isSelected = Boolean(sel && (isNot || isReq || hasActiveMult));

      if (isSelected) selectedCount += 1;
      if (scope === 'selected' && !isSelected) continue;

      const multCell =
        !isNot && hasActiveMult && sel
          ? formatExportMultiplier(sel.multiplier, decimalSeparator, false)
          : '';

      let modeCell = '';
      if (isNot) {
        modeCell = 'NOT';
      } else if (isReq) {
        const trimmedReq = (sel?.reqValue ?? '').trim().replace(/,/g, '.');
        modeCell = trimmedReq ? `REQ:${trimmedReq}` : 'REQ';
      }

      lines.push(
        `${entry.sectionCode}\t${entry.displayTemplate}\t${multCell}\t${modeCell}\t${entry.rangeDisplay}`
      );
    } else {
      const sel = vaalById.get(entry.entryId);
      const resolved = sel ? resolveModConstraintMode(sel) : null;
      const isNot = resolved?.mode === 'not';
      const isReq = resolved?.mode === 'req';
      const hasActiveMult = Boolean(
        sel && !isNot && Number.isFinite(sel.multiplier) && sel.multiplier > 0
      );
      const isSelected = Boolean(sel && (isNot || isReq || hasActiveMult));

      if (isSelected) selectedCount += 1;
      if (scope === 'selected' && !isSelected) continue;

      const multCell =
        !isNot && hasActiveMult && sel
          ? formatExportMultiplier(sel.multiplier, decimalSeparator, false)
          : '';

      let modeCell = '';
      if (isNot) {
        modeCell = 'NOT';
      } else if (isReq) {
        const trimmedReq = (sel?.reqMin ?? '').trim().replace(/,/g, '.');
        modeCell = trimmedReq ? `REQ:${trimmedReq}` : 'REQ';
      }

      lines.push(
        `${entry.sectionCode}\t${entry.displayTemplate}\t${multCell}\t${modeCell}\t${entry.rangeDisplay}`
      );
    }
  }

  return {
    tsvText: lines.join('\n'),
    rowCount: lines.length - 1,
    selectedCount,
    totalPoolCount,
  };
}

/**
 * Wraps a `.`-decimal 5-column Unique TSV with a zero-friction AI prompt for Gemini / LLMs.
 * Automatically adapts between Variable-Mod-Pool Uniques (e.g. Heart of the Well) and Standard Uniques.
 */
export function buildUniquePresetAiPrompt(
  tsvText: string,
  uniqueContext: UniquePresetAiPromptContext
): string {
  const { unique, activeBaseType, activeCategoryLabel, variantLabel, fixedLineTexts } =
    uniqueContext;
  const isVariablePool = Boolean(unique.variableModPool);
  const maxRolledMods = unique.maxRolledMods ?? 4;

  const uniqueHeader = variantLabel
    ? `${unique.name} (${activeBaseType} · ${activeCategoryLabel} · Variant: ${variantLabel})`
    : `${unique.name} (${activeBaseType} · ${activeCategoryLabel})`;

  const contextLines: string[] = [
    `- Unique: ${uniqueHeader}`,
    isVariablePool
      ? `- Pool Type: Variable Mod Pool (each copy rolls up to ${maxRolledMods} explicit modifiers simultaneously from the pool below)`
      : '- Pool Type: Standard Unique (every copy has all listed IMPLICIT / EXPLICIT mods with rollable ranges)',
  ];

  if (fixedLineTexts.length > 0) {
    contextLines.push('- Fixed / Static Effects (read-only context — do not include in TSV):');
    for (const line of fixedLineTexts.slice(0, 10)) {
      contextLines.push(`  • ${line}`);
    }
    if (fixedLineTexts.length > 10) {
      contextLines.push(`  • (+${fixedLineTexts.length - 10} more static lines)`);
    }
  }

  const outputRules: string[] = [
    'MODE COLUMN & STRICT OUTPUT FORMAT RULES (FOR 1-CLICK IMPORT):',
    '- `Mode` column:',
    '  - Leave blank for standard weighted mods (`Mult >= 0.5`).',
    '  - Use `REQ` or `REQ:<min>` (e.g. `REQ:12`) for mandatory mods or minimum roll thresholds (you may also include `Mult >= 0.5` to score the roll, or leave `Mult` blank for filter-only).',
    isVariablePool
      ? '  - Use `NOT` (with blank `Mult`) strictly for genuinely bricking mods on `EXPLICIT` or `VAAL`. Never mark merely useless stats as `NOT`.'
      : '  - Use `NOT` (with blank `Mult`) ONLY on `VAAL` corruption implicits that genuinely brick the build (do not put `NOT` on standard `IMPLICIT` / `EXPLICIT` lines).',
    '- ONLY return rows that appear verbatim in the TSV table provided in THIS message — NEVER invent mods and NEVER include the read-only Fixed / Static Effects listed above.',
    '- NEVER translate, rephrase, or modify values in the `Section` or `Mod` columns — copy them verbatim.',
    '- Return ONLY a single fenced `tsv` code block with header `Section\tMod\tMult\tMode` (`Range` may be omitted), using dot `.` decimals (e.g. `1.5`, `0.8`).',
    '- Return ONLY rows with `Mult >= 0.5` or `Mode` set (`REQ`, `REQ:<min>`, or `NOT`).',
  ];

  if (isVariablePool) {
    const parts: string[] = [
      'BUILD CONTEXT: Use the Path of Exile 2 build we are already discussing in this chat (ascendancy, main skill, damage scaling, defense layers, attribute/spirit economy, and bricking mechanics). If this is a brand-new conversation with no build context yet, ask me briefly about my build before filling the table.',
      '',
      'UNIQUE ITEM CONTEXT:',
      ...contextLines,
      '',
      'VARIABLE-MOD-POOL UNIQUE WEIGHTING RULES:',
      `1. Top-${maxRolledMods} Pool Selection: Each copy rolls up to ${maxRolledMods} mods from \`EXPLICIT\` (plus an optional \`VAAL\` corruption implicit). Weight every genuinely valuable mod for this build so high-synergy combinations float to the top on PoE 2 Trade.`,
      '2. Minimum Weight Floor (>= 0.5): NEVER assign trivial micro-weights below `0.5` (no `0.1`, `0.2`, `0.3`, `0.4`). Leave off-build or low-impact pool mods completely blank.',
      '3. Priority Scale:',
      '   - `2.0–2.5` (Build-Defining Core): primary damage multipliers, extra elemental/chaos damage, critical/speed/defense engines.',
      '   - `1.3–1.9` (High-Priority Scaling & Defense): strong secondary damage, core ES/Life/evasion/resistances, key recovery.',
      '   - `0.9–1.2` (Strong Secondary & QoL): helpful utility, speed, mana sustain, ailment/stun mitigation, Rarity if desired.',
      '   - `0.5–0.8` (Valuable Tie-Breakers): minor useful bonuses that cleanly separate equal 3-mod / 4-mod copies.',
      '4. PoE 2 Trade Stat Filter Budget Cap (**STRICTLY <= 30 ROWS TOTAL**): Return **<= 30 rows MAX TOTAL** across `EXPLICIT` + `VAAL` + `REQ` + `NOT` combined so the Trade search stays safely under PoE 2 Trade\'s ~35 stat filter cap.',
      '',
      ...outputRules,
      '',
      '```tsv',
      tsvText.trim(),
      '```',
    ];
    return parts.join('\n');
  }

  const parts: string[] = [
    'BUILD CONTEXT: Use the Path of Exile 2 build we are already discussing in this chat (ascendancy, main skill, damage scaling, defense layers, attribute/spirit economy, and bricking mechanics). If this is a brand-new conversation with no build context yet, ask me briefly about my build before filling the table.',
    '',
    'UNIQUE ITEM CONTEXT:',
    ...contextLines,
    '',
    'STANDARD UNIQUE ROLL WEIGHTING RULES:',
    '1. Weight Only Meaningful Roll Ranges: Every copy of this Unique already has all `IMPLICIT` and `EXPLICIT` lines. Assign weights ONLY to roll ranges that actually matter for this build — leave dead or irrelevant rolls blank.',
    '2. Minimum Weight Floor (>= 0.5): NEVER assign trivial micro-weights below `0.5` (no `0.1`, `0.2`, `0.3`, `0.4`).',
    '3. Priority Scale:',
    '   - `2.0–2.5` (Critical Roll): primary defining stat or skill level range (e.g. `Grants Skill: Level # ...`, core multiplier, keystone roll).',
    '   - `1.0–1.9` (Important Secondary Roll): meaningful defense, resistance, attribute, or secondary damage roll.',
    '   - `0.5–0.9` (Minor Bonus Roll): nice-to-have roll worth breaking ties on.',
    '4. Optional `VAAL` Corruption Implicits: If `VAAL` rows are present and you want to score or filter corrupted copies, weight top Vaal implicits (`Mult >= 0.5`) or mark genuinely bricking corruptions as `NOT` — keep TOTAL output rows **<= 30** across all sections.',
    '',
    ...outputRules,
    '',
    '```tsv',
    tsvText.trim(),
    '```',
  ];
  return parts.join('\n');
}

/**
 * Generates a clean filename slug for Unique `.tsv` download (e.g. `heart-of-the-well.tsv`).
 */
export function buildUniquePresetTsvFilename(params: {
  uniqueName: string;
  presetName?: string | null;
}): string {
  const raw = (params.presetName?.trim() || params.uniqueName || 'exileweight-unique')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${raw || 'exileweight-unique'}.tsv`;
}

// ============================================================================
// Unique Mode Omnivorous Import Parser
// ============================================================================

interface UniqueColumnMap {
  sectionIdx: number;
  modIdx: number;
  multIdx: number;
  modeIdx: number;
  minIdx: number;
  rangeIdx: number;
  hasHeader: boolean;
}

function parseUniqueSectionToken(raw: string): {
  code: UniqueExportSectionCode | null;
  recognized: boolean;
} {
  const token = stripCellDecorators(raw)
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  if (!token) return { code: null, recognized: false };
  if (token === 'IMPLICIT' || token === 'IMP' || token === 'IMPLICITS') {
    return { code: 'IMPLICIT', recognized: true };
  }
  if (
    token === 'EXPLICIT' ||
    token === 'EXP' ||
    token === 'EXPLICITS' ||
    token === 'POOL' ||
    token === 'UNIQUE' ||
    token === 'MOD_POOL'
  ) {
    return { code: 'EXPLICIT', recognized: true };
  }
  if (
    token === 'VAAL' ||
    token === 'CORRUPTED' ||
    token === 'CORRUPT' ||
    token === 'ENCHANT' ||
    token === 'VAAL_IMPLICIT'
  ) {
    return { code: 'VAAL', recognized: true };
  }
  return { code: null, recognized: false };
}

function normalizeNumericThresholdToken(raw: string): string | null {
  const cleaned = stripCellDecorators(raw)
    .replace(/^(?:>=|≥|<=|≤|:)\s*/, '')
    .replace(/%$/, '')
    .trim();
  if (!cleaned || cleaned === '-' || cleaned === '—') return '';
  const normalized = cleaned.replace(/,/g, '.');
  if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(normalized)) return null;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return null;
  return String(Math.round(parsed * 1000) / 1000);
}

interface ParsedUniqueModeCell {
  mode: 'weighted' | 'req' | 'not' | null;
  reqValue: string;
  invalidToken?: string;
}

function parseUniqueImportModeCell(raw: string): ParsedUniqueModeCell {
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
    return { mode: 'weighted', reqValue: '' };
  }

  if (lower === 'not' || lower === 'exclude' || lower === 'excluded' || lower === 'ban') {
    return { mode: 'not', reqValue: '' };
  }

  if (lower === 'req' || lower === 'required' || lower === 'and') {
    return { mode: 'req', reqValue: '' };
  }

  const reqMatch = cleaned.match(/^(?:req|required|and)\s*(?::|>=|≥|<=|≤|\s)\s*(.+)$/i);
  if (reqMatch) {
    const valStr = normalizeNumericThresholdToken(reqMatch[1]);
    if (valStr === null) {
      return { mode: null, reqValue: '', invalidToken: cleaned };
    }
    return { mode: 'req', reqValue: valStr };
  }

  return { mode: null, reqValue: '', invalidToken: cleaned };
}

interface UniquePoolLookupIndex {
  bySectionAndKey: Map<string, UniquePoolEntry[]>;
  byKeyOnly: Map<string, UniquePoolEntry[]>;
}

function buildUniquePoolLookupIndex(entries: UniquePoolEntry[]): UniquePoolLookupIndex {
  const bySectionAndKey = new Map<string, UniquePoolEntry[]>();
  const byKeyOnly = new Map<string, UniquePoolEntry[]>();

  const push = (map: Map<string, UniquePoolEntry[]>, key: string, entry: UniquePoolEntry) => {
    const list = map.get(key);
    if (list) {
      if (!list.includes(entry)) list.push(entry);
    } else {
      map.set(key, [entry]);
    }
  };

  for (const entry of entries) {
    for (const key of entry.matchKeys) {
      push(bySectionAndKey, `${entry.sectionCode}::${key}`, entry);
      push(byKeyOnly, key, entry);
    }
  }

  return { bySectionAndKey, byKeyOnly };
}

function detectUniqueColumnMap(
  firstRowCells: string[],
  byKeyOnly: Map<string, UniquePoolEntry[]>
): UniqueColumnMap {
  const normCells = firstRowCells.map(normalizeHeaderCell);

  let sectionIdx = -1;
  let modIdx = -1;
  let multIdx = -1;
  let modeIdx = -1;
  let minIdx = -1;
  let rangeIdx = -1;

  for (let i = 0; i < normCells.length; i += 1) {
    const h = normCells[i];
    if (sectionIdx < 0 && SECTION_HEADERS.has(h)) sectionIdx = i;
    else if (modIdx < 0 && MOD_HEADERS.has(h)) modIdx = i;
    else if (multIdx < 0 && MULT_HEADERS.has(h)) multIdx = i;
    else if (modeIdx < 0 && MODE_HEADERS.has(h)) modeIdx = i;
    else if (minIdx < 0 && MIN_HEADERS.has(h)) minIdx = i;
    else if (rangeIdx < 0 && RANGE_HEADERS.has(h)) rangeIdx = i;
  }

  const recognizedHeaders =
    (sectionIdx >= 0 ? 1 : 0) +
    (modIdx >= 0 ? 1 : 0) +
    (multIdx >= 0 ? 1 : 0) +
    (modeIdx >= 0 ? 1 : 0);

  if (recognizedHeaders >= 2 && modIdx >= 0) {
    return {
      sectionIdx,
      modIdx,
      multIdx,
      modeIdx,
      minIdx,
      rangeIdx,
      hasHeader: true,
    };
  }

  const col0Sec = parseUniqueSectionToken(firstRowCells[0] ?? '');
  const col0Key = normalizeUniqueModMatchKey(firstRowCells[0] ?? '');
  if (!col0Sec.recognized && col0Key && byKeyOnly.has(col0Key)) {
    return {
      sectionIdx: -1,
      modIdx: 0,
      multIdx: 1,
      modeIdx: 2,
      minIdx: -1,
      rangeIdx: -1,
      hasHeader: false,
    };
  }

  return {
    sectionIdx: 0,
    modIdx: 1,
    multIdx: 2,
    modeIdx: 3,
    minIdx: -1,
    rangeIdx: firstRowCells.length >= 5 ? 4 : -1,
    hasHeader: false,
  };
}

function summarizeUniqueSelections(
  uniqueStats: SelectedUniqueStatConfig[],
  vaalMods: SelectedModConfig[]
): {
  weightedCount: number;
  reqCount: number;
  notCount: number;
  totalActiveCount: number;
  estimatedTradeStatCount: number;
} {
  let weightedCount = 0;
  let reqCount = 0;
  let notCount = 0;
  let estimatedTradeStatCount = 0;

  for (const sel of uniqueStats) {
    const mult = Number.isFinite(sel.multiplier) ? sel.multiplier : 0;
    if (sel.excluded) {
      notCount += 1;
      estimatedTradeStatCount += 1;
    } else if (sel.required) {
      reqCount += 1;
      estimatedTradeStatCount += mult > 0 ? 2 : 1;
    } else if (mult > 0) {
      weightedCount += 1;
      estimatedTradeStatCount += 1;
    }
  }

  for (const sel of vaalMods) {
    const mode = resolveModConstraintMode(sel).mode;
    const mult = Number.isFinite(sel.multiplier) ? sel.multiplier : 0;
    if (mode === 'not') {
      notCount += 1;
      estimatedTradeStatCount += 1;
    } else if (mode === 'req') {
      reqCount += 1;
      estimatedTradeStatCount += mult > 0 ? 2 : 1;
    } else if (mult > 0) {
      weightedCount += 1;
      estimatedTradeStatCount += 1;
    }
  }

  return {
    weightedCount,
    reqCount,
    notCount,
    totalActiveCount: weightedCount + reqCount + notCount,
    estimatedTradeStatCount,
  };
}

/**
 * Parses pasted TSV / Markdown / CSV text against the active Unique item's rollable pool & Vaal implicits
 * and returns a full dry-run preview + updated `nextSelectedUniqueStats` and `nextSelectedVaalMods`.
 */
export function parseUniquePresetTextImport(
  rawText: string,
  pool: UniquePresetExportPool,
  importMode: UniqueImportMode,
  currentSelectedUniqueStats: SelectedUniqueStatConfig[],
  currentSelectedVaalMods: SelectedModConfig[]
): UniquePresetImportResult {
  const trimmed = rawText.trim();

  const emptyResult = (format: UniqueDetectedFormat = 'empty'): UniquePresetImportResult => {
    const counts = summarizeUniqueSelections(currentSelectedUniqueStats, currentSelectedVaalMods);
    return {
      nextSelectedUniqueStats: [...currentSelectedUniqueStats],
      nextSelectedVaalMods: [...currentSelectedVaalMods],
      ...counts,
      clearedCount: 0,
      unchangedCount: counts.totalActiveCount,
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

  const lookupIndex = buildUniquePoolLookupIndex(pool.entries);
  const colMap = detectUniqueColumnMap(rows[0].cells, lookupIndex.byKeyOnly);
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

  const currentStatById = new Map<string, SelectedUniqueStatConfig>();
  for (const sel of currentSelectedUniqueStats) {
    currentStatById.set(sel.statLineId, sel);
  }

  const currentVaalById = new Map<string, SelectedModConfig>();
  for (const sel of currentSelectedVaalMods) {
    currentVaalById.set(sel.modId, sel);
  }

  const nextStatById = new Map<string, SelectedUniqueStatConfig>();
  const nextVaalById = new Map<string, SelectedModConfig>();
  if (importMode === 'merge') {
    for (const sel of currentSelectedUniqueStats) {
      nextStatById.set(sel.statLineId, { ...sel });
    }
    for (const sel of currentSelectedVaalMods) {
      nextVaalById.set(sel.modId, { ...sel });
    }
  }

  const warnings: UniqueImportWarning[] = [];
  const parsedIntentById = new Map<
    string,
    { action: 'weighted' | 'req' | 'not' | 'clear'; multiplier: number; reqValue: string }
  >();
  let matchedRowCount = 0;

  for (let i = startRowIdx; i < rows.length; i += 1) {
    const row = rows[i];
    const cells = row.cells;

    const rawSection = colMap.sectionIdx >= 0 ? (cells[colMap.sectionIdx] ?? '') : '';
    const rawMod = colMap.modIdx >= 0 ? (cells[colMap.modIdx] ?? '') : '';
    const rawMult = colMap.multIdx >= 0 ? (cells[colMap.multIdx] ?? '') : '';
    const rawMode = colMap.modeIdx >= 0 ? (cells[colMap.modeIdx] ?? '') : '';
    const rawMin = colMap.minIdx >= 0 ? (cells[colMap.minIdx] ?? '') : '';

    if (
      MOD_HEADERS.has(normalizeHeaderCell(rawMod)) &&
      (SECTION_HEADERS.has(normalizeHeaderCell(rawSection)) ||
        MULT_HEADERS.has(normalizeHeaderCell(rawMult)))
    ) {
      continue;
    }

    const cleanedMod = stripCellDecorators(rawMod);
    if (!cleanedMod) continue;

    const exactNormKey = normalizeMetaModDisplayText(cleanedMod);
    const rangeNormKey = normalizeUniqueModMatchKey(cleanedMod);
    const sectionToken = rawSection
      ? parseUniqueSectionToken(rawSection)
      : { code: null, recognized: false };

    if (rawSection.trim() && !sectionToken.recognized) {
      warnings.push({
        lineNumber: row.lineNumber,
        rawText: row.rawText,
        reason: `Unrecognized Section "${rawSection.trim()}" — attempted text-only match.`,
        severity: 'warning',
      });
    }

    let candidates: UniquePoolEntry[] | undefined;
    if (sectionToken.code) {
      candidates =
        lookupIndex.bySectionAndKey.get(`${sectionToken.code}::${exactNormKey}`) ??
        lookupIndex.bySectionAndKey.get(`${sectionToken.code}::${rangeNormKey}`);
    }
    if (!candidates || candidates.length === 0) {
      candidates =
        lookupIndex.byKeyOnly.get(exactNormKey) ?? lookupIndex.byKeyOnly.get(rangeNormKey);
    }

    if (!candidates || candidates.length === 0) {
      if (pool.fixedLineMatchKeys.has(exactNormKey) || pool.fixedLineMatchKeys.has(rangeNormKey)) {
        warnings.push({
          lineNumber: row.lineNumber,
          rawText: row.rawText,
          reason: `"${cleanedMod}" is a fixed/unscalable effect on ${pool.unique.name} and cannot be weighted — skipped.`,
          severity: 'info',
        });
      } else {
        warnings.push({
          lineNumber: row.lineNumber,
          rawText: row.rawText,
          reason: `"${cleanedMod}" not found on ${pool.unique.name} (rollable stats or VAAL implicits).`,
          severity: 'warning',
        });
      }
      continue;
    }

    const matchedEntry = candidates[0];

    // Parse Mode cell
    const parsedMode = parseUniqueImportModeCell(rawMode);
    if (parsedMode.mode === null) {
      warnings.push({
        lineNumber: row.lineNumber,
        rawText: row.rawText,
        reason: `Invalid Mode "${parsedMode.invalidToken}" (expected blank, REQ, REQ:<min>, or NOT).`,
        severity: 'warning',
      });
      continue;
    }

    // Standard Unique implicit/explicit stats cannot use NOT (only Variable-Mod-Pool Uniques or VAAL mods can)
    if (
      parsedMode.mode === 'not' &&
      matchedEntry.kind === 'unique_stat' &&
      !pool.variableModPool
    ) {
      warnings.push({
        lineNumber: row.lineNumber,
        rawText: row.rawText,
        reason: `Mode = NOT is only supported on VAAL mods or Variable-Mod-Pool Uniques — skipped "${matchedEntry.displayTemplate}".`,
        severity: 'warning',
      });
      continue;
    }

    // Resolve optional REQ min from explicit Min column or headerless trailing numeric column
    let resolvedReqValue = parsedMode.reqValue;
    if (parsedMode.mode === 'req' && !resolvedReqValue) {
      if (colMap.minIdx >= 0 && rawMin.trim()) {
        const minNorm = normalizeNumericThresholdToken(rawMin);
        if (minNorm === null) {
          warnings.push({
            lineNumber: row.lineNumber,
            rawText: row.rawText,
            reason: `Invalid Min value "${rawMin.trim()}" for REQ mod "${matchedEntry.displayTemplate}".`,
            severity: 'warning',
          });
          continue;
        }
        resolvedReqValue = minNorm;
      } else if (!colMap.hasHeader && colMap.rangeIdx >= 0 && cells[colMap.rangeIdx]) {
        const trailing = stripCellDecorators(cells[colMap.rangeIdx]);
        if (/^-?\d+(?:[.,]\d+)?$/.test(trailing)) {
          const minNorm = normalizeNumericThresholdToken(trailing);
          if (minNorm) resolvedReqValue = minNorm;
        }
      }
    }

    // Parse Mult cell (non-negative in Unique mode)
    const parsedMult = parseImportMultCell(rawMult, false);
    if (parsedMult.kind === 'invalid' && parsedMode.mode !== 'not') {
      warnings.push({
        lineNumber: row.lineNumber,
        rawText: row.rawText,
        reason: parsedMult.reason ?? `Invalid Mult "${rawMult.trim()}"`,
        severity: 'warning',
      });
      continue;
    }

    matchedRowCount += 1;

    if (matchedEntry.kind === 'unique_stat') {
      const existing = currentStatById.get(matchedEntry.entryId);
      const direction = existing?.direction ?? matchedEntry.statLine?.defaultDirection ?? 'up';

      if (parsedMode.mode === 'not') {
        nextStatById.set(matchedEntry.entryId, {
          statLineId: matchedEntry.entryId,
          multiplier: 0,
          direction,
          required: false,
          excluded: true,
          reqValue: '',
        });
        parsedIntentById.set(matchedEntry.entryId, {
          action: 'not',
          multiplier: 0,
          reqValue: '',
        });
      } else if (parsedMode.mode === 'req') {
        const multVal = parsedMult.kind === 'positive' ? parsedMult.value : 0;
        nextStatById.set(matchedEntry.entryId, {
          statLineId: matchedEntry.entryId,
          multiplier: multVal,
          direction,
          required: true,
          excluded: false,
          reqValue: resolvedReqValue,
        });
        parsedIntentById.set(matchedEntry.entryId, {
          action: 'req',
          multiplier: multVal,
          reqValue: resolvedReqValue,
        });
      } else if (parsedMult.kind === 'positive') {
        nextStatById.set(matchedEntry.entryId, {
          statLineId: matchedEntry.entryId,
          multiplier: parsedMult.value,
          direction,
          required: false,
          excluded: false,
          reqValue: '',
        });
        parsedIntentById.set(matchedEntry.entryId, {
          action: 'weighted',
          multiplier: parsedMult.value,
          reqValue: '',
        });
      } else {
        nextStatById.delete(matchedEntry.entryId);
        parsedIntentById.set(matchedEntry.entryId, {
          action: 'clear',
          multiplier: 0,
          reqValue: '',
        });
      }
    } else {
      // VAAL mod
      if (parsedMode.mode === 'not') {
        nextVaalById.set(matchedEntry.entryId, {
          modId: matchedEntry.entryId,
          multiplier: 0,
          mode: 'not',
          required: false,
          reqMin: '',
        });
        parsedIntentById.set(matchedEntry.entryId, {
          action: 'not',
          multiplier: 0,
          reqValue: '',
        });
      } else if (parsedMode.mode === 'req') {
        const multVal = parsedMult.kind === 'positive' ? parsedMult.value : 0;
        nextVaalById.set(matchedEntry.entryId, {
          modId: matchedEntry.entryId,
          multiplier: multVal,
          mode: 'req',
          required: true,
          reqMin: resolvedReqValue,
        });
        parsedIntentById.set(matchedEntry.entryId, {
          action: 'req',
          multiplier: multVal,
          reqValue: resolvedReqValue,
        });
      } else if (parsedMult.kind === 'positive') {
        nextVaalById.set(matchedEntry.entryId, {
          modId: matchedEntry.entryId,
          multiplier: parsedMult.value,
          mode: 'weighted',
          required: false,
          reqMin: '',
        });
        parsedIntentById.set(matchedEntry.entryId, {
          action: 'weighted',
          multiplier: parsedMult.value,
          reqValue: '',
        });
      } else {
        nextVaalById.delete(matchedEntry.entryId);
        parsedIntentById.set(matchedEntry.entryId, {
          action: 'clear',
          multiplier: 0,
          reqValue: '',
        });
      }
    }
  }

  // Canonical ordering for final output arrays
  const nextSelectedUniqueStats: SelectedUniqueStatConfig[] = [];
  const nextSelectedVaalMods: SelectedModConfig[] = [];
  const emittedIds = new Set<string>();

  for (const entry of pool.entries) {
    if (entry.kind === 'unique_stat') {
      const sel = nextStatById.get(entry.entryId);
      if (sel) {
        nextSelectedUniqueStats.push(sel);
        emittedIds.add(entry.entryId);
      }
    } else {
      const sel = nextVaalById.get(entry.entryId);
      if (sel) {
        nextSelectedVaalMods.push(sel);
        emittedIds.add(entry.entryId);
      }
    }
  }

  // Preserve untouched merge entries outside the current pool if any
  for (const sel of nextStatById.values()) {
    if (!emittedIds.has(sel.statLineId)) {
      nextSelectedUniqueStats.push(sel);
    }
  }
  for (const sel of nextVaalById.values()) {
    if (!emittedIds.has(sel.modId)) {
      nextSelectedVaalMods.push(sel);
    }
  }

  // Compute preview changes, cleared & unchanged counts
  const changes: UniqueImportPreviewChange[] = [];
  for (const [entryId, intent] of parsedIntentById.entries()) {
    const entry = pool.byEntryId.get(entryId);
    if (!entry) continue;

    let isChanged = true;
    if (entry.kind === 'unique_stat') {
      const prev = currentStatById.get(entryId);
      if (intent.action === 'clear') {
        isChanged = Boolean(prev);
      } else if (prev) {
        const prevAction = prev.excluded ? 'not' : prev.required ? 'req' : 'weighted';
        const prevReq = (prev.reqValue ?? '').trim();
        isChanged =
          prevAction !== intent.action ||
          prev.multiplier !== intent.multiplier ||
          prevReq !== intent.reqValue;
      }
    } else {
      const prev = currentVaalById.get(entryId);
      if (intent.action === 'clear') {
        isChanged = Boolean(prev);
      } else if (prev) {
        const prevMode = resolveModConstraintMode(prev).mode;
        const prevReq = (prev.reqMin ?? '').trim();
        isChanged =
          prevMode !== intent.action ||
          prev.multiplier !== intent.multiplier ||
          prevReq !== intent.reqValue;
      }
    }

    if (intent.action !== 'clear' || isChanged) {
      changes.push({
        entryId,
        kind: entry.kind,
        sectionCode: entry.sectionCode,
        text: entry.displayTemplate,
        action: intent.action,
        multiplier: intent.multiplier,
        reqValue: intent.reqValue,
        isChanged,
      });
    }
  }

  let clearedCount = 0;
  let unchangedCount = 0;

  for (const prev of currentSelectedUniqueStats) {
    const next = nextStatById.get(prev.statLineId);
    if (!next) {
      clearedCount += 1;
    } else {
      const same =
        Boolean(prev.excluded) === Boolean(next.excluded) &&
        Boolean(prev.required) === Boolean(next.required) &&
        prev.multiplier === next.multiplier &&
        (prev.reqValue ?? '').trim() === (next.reqValue ?? '').trim();
      if (same) unchangedCount += 1;
    }
  }

  for (const prev of currentSelectedVaalMods) {
    const next = nextVaalById.get(prev.modId);
    if (!next) {
      clearedCount += 1;
    } else {
      const same =
        resolveModConstraintMode(prev).mode === resolveModConstraintMode(next).mode &&
        prev.multiplier === next.multiplier &&
        (prev.reqMin ?? '').trim() === (next.reqMin ?? '').trim();
      if (same) unchangedCount += 1;
    }
  }

  const counts = summarizeUniqueSelections(nextSelectedUniqueStats, nextSelectedVaalMods);

  if (counts.estimatedTradeStatCount > POE2_TRADE_STAT_FILTER_BUDGET) {
    warnings.push({
      lineNumber: 0,
      rawText: '',
      reason: `Imported table emits ${counts.estimatedTradeStatCount} / ${POE2_TRADE_STAT_FILTER_BUDGET} Trade stat filters — PoE 2 Trade rejects queries exceeding ~${POE2_TRADE_STAT_FILTER_BUDGET} stats. Trim low-impact mods before searching.`,
      severity: 'warning',
    });
  }

  return {
    nextSelectedUniqueStats,
    nextSelectedVaalMods,
    ...counts,
    clearedCount,
    unchangedCount,
    matchedRowCount,
    changes,
    warnings,
    detectedFormat: format,
    hasTableData: true,
  };
}
