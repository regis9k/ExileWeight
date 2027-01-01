import {
  MetaAutoHolisticArmour,
  MetaAutoHolisticWeapon,
  MetaPresetSection,
  SelectedMetaModConfig,
} from '../types/poe2';
import {
  AggregatedMetaModEntry,
  AggregatedMetaModPool,
  normalizeMetaModDisplayText,
} from './metaPresetEngine';
import {
  INDIVIDUAL_ATTRIBUTE_PSEUDO_KINDS,
  INDIVIDUAL_ELE_RES_PSEUDO_KINDS,
} from './pseudoResistances';

export type MetaExportSectionCode =
  | 'PSEUDO'
  | 'BASE_PRE'
  | 'BASE_SUF'
  | 'DESEC_PRE'
  | 'DESEC_SUF'
  | 'OTHERWORLDLY_PRE'
  | 'OTHERWORLDLY_SUF'
  | 'GENESIS_PRE'
  | 'GENESIS_SUF'
  | 'ESSENCE_PRE'
  | 'ESSENCE_SUF'
  | 'VAAL';

export type MetaExportScope = 'full' | 'selected';
export type MetaDecimalSeparator = '.' | ',';
export type MetaImportMode = 'replace' | 'merge';
export type MetaDetectedFormat = 'tsv' | 'markdown' | 'semicolon' | 'csv' | 'empty';

export interface MetaPresetExportResult {
  tsvText: string;
  rowCount: number;
  selectedCount: number;
  totalPoolCount: number;
}

export interface MetaPresetAiPromptContext {
  gearScopeLabels: string[];
  defenseBasesSummary: string;
  autoHolisticArmour: MetaAutoHolisticArmour;
  autoHolisticWeapon: MetaAutoHolisticWeapon;
  maxIlvl?: number;
  presetName?: string | null;
}

export interface MetaImportWarning {
  lineNumber: number;
  rawText: string;
  reason: string;
  severity: 'warning' | 'info';
  outOfScopeCategories?: string[];
}

export interface MetaDisabledScopeCategoryHit {
  categoryId: string;
  category: string;
}

export interface MetaDisabledScopeLookup {
  byExactCodeAndNorm: Map<string, MetaDisabledScopeCategoryHit[]>;
  byFamilyAndNorm: Map<string, MetaDisabledScopeCategoryHit[]>;
  byNormOnly: Map<string, MetaDisabledScopeCategoryHit[]>;
  categoryOrder: Map<string, number>;
}

export interface MetaMissingScopeCategorySummary {
  categoryId: string;
  category: string;
  count: number;
}

export interface MetaImportPreviewChange {
  poolKey: string;
  sectionCode: MetaExportSectionCode;
  section: MetaPresetSection;
  text: string;
  action: 'weighted' | 'not' | 'clear';
  multiplier: number;
  isChanged: boolean;
}

export interface MetaPresetImportResult {
  nextSelectedMods: SelectedMetaModConfig[];
  weightedCount: number;
  notCount: number;
  totalActiveCount: number;
  clearedCount: number;
  unchangedCount: number;
  matchedRowCount: number;
  changes: MetaImportPreviewChange[];
  warnings: MetaImportWarning[];
  missingScopeCategories: MetaMissingScopeCategorySummary[];
  outOfScopeRowCount: number;
  detectedFormat: MetaDetectedFormat;
  hasTableData: boolean;
}

const TSV_HEADER = 'Section\tMod\tMult\tMode\tSlots\tRange';

const WEAPON_HOLISTIC_LABELS: Record<MetaAutoHolisticWeapon, string> = {
  off: 'Off',
  pdps: 'pDPS',
  edps: 'eDPS',
  dps: 'Total DPS',
};

/**
 * The 6 technical modifier-count pseudo rows are crafting filters, not build weights.
 * Filtered out automatically from the TSV embedded inside the AI prompt (raw Excel TSV unchanged).
 */
export const AI_PROMPT_EXCLUDED_PSEUDO_MOD_TEXTS = [
  '# Implicit Modifiers',
  '# Prefix Modifiers',
  '# Suffix Modifiers',
  '# Empty Prefix Modifiers',
  '# Empty Suffix Modifiers',
  '# Empty Modifiers',
] as const;

export const AI_PROMPT_EXCLUDED_PSEUDO_NORM_SET = new Set<string>(
  AI_PROMPT_EXCLUDED_PSEUDO_MOD_TEXTS.map((t) => normalizeMetaModDisplayText(t))
);

/**
 * Strips the 6 technical modifier-count PSEUDO rows from a TSV string for AI prompt injection.
 */
function filterTechnicalCountPseudosFromTsv(tsvText: string): string {
  const lines = tsvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim().split('\n');
  if (lines.length <= 1) return tsvText.trim();

  const kept: string[] = [lines[0]];
  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i];
    const cols = line.split('\t');
    const section = (cols[0] ?? '').trim().toUpperCase();
    const modNorm = normalizeMetaModDisplayText(cols[1] ?? '');
    if (section === 'PSEUDO' && AI_PROMPT_EXCLUDED_PSEUDO_NORM_SET.has(modNorm)) {
      continue;
    }
    kept.push(line);
  }
  return kept.join('\n');
}

/**
 * Maps an AggregatedMetaModEntry to its canonical 6-column TSV Section code.
 */
export function getMetaExportSectionCode(entry: AggregatedMetaModEntry): MetaExportSectionCode {
  if (entry.section === 'pseudo') return 'PSEUDO';
  if (entry.section === 'base') {
    return entry.displayAffixType === 'suffix' ? 'BASE_SUF' : 'BASE_PRE';
  }
  if (entry.section === 'desecrated') {
    return entry.displayAffixType === 'suffix' ? 'DESEC_SUF' : 'DESEC_PRE';
  }
  if (entry.section === 'otherworldly') {
    return entry.displayAffixType === 'suffix' ? 'OTHERWORLDLY_SUF' : 'OTHERWORLDLY_PRE';
  }
  if (entry.section === 'genesis') {
    return entry.displayAffixType === 'suffix' ? 'GENESIS_SUF' : 'GENESIS_PRE';
  }
  if (entry.section === 'essence') {
    return entry.displayAffixType === 'suffix' ? 'ESSENCE_SUF' : 'ESSENCE_PRE';
  }
  return 'VAAL';
}

export function sanitizeTsvCell(raw: string): string {
  return raw
    .replace(/[\t\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatExportRange(entry: AggregatedMetaModEntry): string {
  if (entry.isModifierCount) return '100 pts/count';
  const raw = sanitizeTsvCell(entry.rangeDisplay || '');
  if (!raw) return '';
  return raw
    .replace(/\s*[–—]\s*/g, '-')
    .replace(/\s*·\s*native pseudo/gi, '')
    .replace(/100\s*pts\s*\/\s*count/gi, '100 pts/count')
    .trim();
}

function formatExportSlots(entry: AggregatedMetaModEntry): string {
  if (entry.isModifierCount) return 'All';
  if (!entry.slotBreakdown || entry.slotBreakdown.length === 0) return 'All';
  return sanitizeTsvCell(entry.slotBreakdown.map((s) => s.categoryLabel).join(', '));
}

export function formatExportMultiplier(
  multiplier: number,
  decimalSeparator: MetaDecimalSeparator = '.',
  allowNegative = false
): string {
  if (!Number.isFinite(multiplier)) return '';
  if (allowNegative ? multiplier === 0 : multiplier <= 0) return '';
  const rounded = Math.round(multiplier * 1000) / 1000;
  if (rounded === 0) return '';
  const formatted = Number.isInteger(rounded) ? rounded.toFixed(1) : String(rounded);
  return decimalSeparator === ',' ? formatted.replace('.', ',') : formatted;
}

/**
 * Returns all entries from the active Meta-Preset pool in canonical display section order.
 */
function getOrderedPoolEntries(pool: AggregatedMetaModPool): AggregatedMetaModEntry[] {
  return [
    ...pool.pseudoMods,
    ...pool.basePrefixes,
    ...pool.baseSuffixes,
    ...pool.desecratedPrefixes,
    ...pool.desecratedSuffixes,
    ...pool.otherworldlyPrefixes,
    ...pool.otherworldlySuffixes,
    ...pool.genesisPrefixes,
    ...pool.genesisSuffixes,
    ...pool.essencePrefixes,
    ...pool.essenceSuffixes,
    ...pool.corruptedImplicits,
  ];
}

/**
 * Exports the Meta-Preset mod pool (full pool or selected-only) as canonical 6-column TSV:
 * `Section\tMod\tMult\tMode\tSlots\tRange`
 */
export function exportMetaPresetToTsv(params: {
  pool: AggregatedMetaModPool;
  selectedMods: SelectedMetaModConfig[];
  scope: MetaExportScope;
  decimalSeparator: MetaDecimalSeparator;
}): MetaPresetExportResult {
  const { pool, selectedMods, scope, decimalSeparator } = params;
  const selectedByKey = new Map<string, SelectedMetaModConfig>();
  for (const sel of selectedMods) {
    selectedByKey.set(sel.poolKey, sel);
  }

  const orderedEntries = getOrderedPoolEntries(pool);
  const lines: string[] = [TSV_HEADER];
  let selectedCount = 0;

  for (const entry of orderedEntries) {
    const sel = selectedByKey.get(entry.poolKey);
    const isNot = sel?.mode === 'not';
    const isWeighted = Boolean(sel && !isNot && Number.isFinite(sel.multiplier) && sel.multiplier > 0);
    const isSelected = isNot || isWeighted;

    if (isSelected) selectedCount += 1;
    if (scope === 'selected' && !isSelected) continue;

    const sectionCode = getMetaExportSectionCode(entry);
    const modCell = sanitizeTsvCell(entry.text);
    const multCell = isWeighted && sel ? formatExportMultiplier(sel.multiplier, decimalSeparator) : '';
    const modeCell = isNot ? 'NOT' : '';
    const slotsCell = formatExportSlots(entry);
    const rangeCell = formatExportRange(entry);

    lines.push(`${sectionCode}\t${modCell}\t${multCell}\t${modeCell}\t${slotsCell}\t${rangeCell}`);
  }

  return {
    tsvText: lines.join('\n'),
    rowCount: lines.length - 1,
    selectedCount,
    totalPoolCount: orderedEntries.length,
  };
}

/**
 * Wraps a `.`-decimal TSV table with a zero-friction, calibrated AI prompt for Gemini / LLMs.
 * Automatically excludes the 6 technical modifier-count pseudo rows from the embedded TSV.
 */
export function buildMetaPresetAiPrompt(
  tsvText: string,
  metaContext: MetaPresetAiPromptContext
): string {
  const gearScopeText =
    metaContext.gearScopeLabels.length > 0 ? metaContext.gearScopeLabels.join(', ') : 'None selected';
  const armourStatus = metaContext.autoHolisticArmour === 'on' ? 'On' : 'Off';
  const weaponStatus = WEAPON_HOLISTIC_LABELS[metaContext.autoHolisticWeapon] ?? 'Off';

  const holisticInstructions: string[] = [];
  if (metaContext.autoHolisticArmour === 'on') {
    holisticInstructions.push(
      'Auto-Holistic Armour is ON: skip local Armour, Evasion Rating, and Energy Shield mods across `BASE/DESEC/OTHERWORLDLY/GENESIS/ESSENCE/VAAL` that only roll on armour slots (`Body Armour`, `Helmet`, `Gloves`, `Boots`, shields/focus) since Holistic Defence targets them automatically. Always check the `Slots` column — global or jewellery/jewel defence mods (e.g. `Amulet`, `Ring`, `Belt`, `Jewel`, `Time-Lost Jewel`) and global `VAAL` mods (`+#% to all Maximum Elemental Resistances`, `+# to Spirit`, `#% increased Movement Speed`) should still be weighted if valuable.'
    );
  }
  if (metaContext.autoHolisticWeapon !== 'off') {
    holisticInstructions.push(
      `Auto-Holistic Weapon (${weaponStatus}) is ON: skip local weapon damage and weapon-only Attack Speed mods across \`BASE/DESEC/OTHERWORLDLY/GENESIS/ESSENCE/VAAL\` handled automatically by Holistic Weapon DPS. Always check the \`Slots\` column — shared mods that also roll on non-weapon slots (e.g. \`Attack Speed\` on \`Gloves\`, flat attack damage on \`Gloves\`/\`Ring\`, or weapon crit / \`+Level of Skills\`) should still be weighted properly if valuable.`
    );
  }
  if (holisticInstructions.length === 0) {
    holisticInstructions.push(
      'Auto-Holistic is OFF: weight local defence (Armour/Evasion/ES) and weapon DPS mods normally if the build uses them.'
    );
  }

  const filteredTsv = filterTechnicalCountPseudosFromTsv(tsvText);

  const parts: string[] = [
    'BUILD CONTEXT: Use the Path of Exile 2 build we are already discussing in this chat (ascendancy, main skill, damage scaling, defense layers, attribute requirements, mana/spirit economy, and bricking mechanics). If this is a brand-new conversation with no build context yet, ask me briefly about my build before filling the table.',
    '',
    'META-PRESET CONTEXT:',
    `- Gear Scope: ${gearScopeText}`,
    `- Defense Base: ${metaContext.defenseBasesSummary || 'ALL'}`,
    `- Auto-Holistic: Armour: ${armourStatus} · Weapon: ${weaponStatus}`,
    ...holisticInstructions.map((line) => `- ${line}`),
    '',
    'WEIGHTING & COLUMN RULES:',
    '1. Minimum Weight Floor (>= 0.5): NEVER assign trivial micro-weights below `0.5` (no `0.1`, `0.2`, `0.3`, `0.4`). Leave dead, off-build, or negligible mods completely blank.',
    '2. Include All Genuinely Valuable Stats (Tie-Breaker Philosophy): Do NOT be overly barebones — include every mod that provides real value to the build so secondary affixes cleanly break ties between two items sharing the same 4 core stats:',
    '   - `2.0–2.5` (Build-Defining Core): `+Level of main skills`, `Movement Speed`, primary damage engines / mandatory build multipliers.',
    '   - `1.3–1.9` (High-Priority Core): main defense pools (`Life`, `ES`), core crit / scaling / cooldown / trap / impale stats, critical resistances (`Chaos Res`, `Elemental Res`).',
    '   - `0.9–1.2` (Strong Secondary & Key Utility): important QoL/economy, secondary scaling, required primary attributes, Spirit, strong sustain.',
    '   - `0.5–0.8` (Valuable Tie-Breakers): genuinely useful secondary stats (extra defensive layers, secondary sustain, ailment/stun mitigation, minor damage/QoL) that make a 5- or 6-mod item meaningfully better than a 4-mod item.',
    '3. Non-Combat Utility, QoL & Economy (ALWAYS Evaluate): Explicitly consider high-value non-DPS stats — especially `#% total Rarity of Items found` (weight realistically, e.g. `0.7–1.2`, unless the build specifically ignores MF), `#% increased Movement Speed`, `+# to Spirit`, mana sustain (`Mana on Kill`, `Mana Leech`, `Mana Cost Efficiency`, `Mana Regen`), `Skill Speed`, and strong defensive QoL (`Corrupted Blood` immunity, `Reduced Slowing Potency`, reduced crit damage taken).',
    '4. Smart Attribute Weighting (Never Flat Equal Weights): Base attribute weights strictly on what the build\'s skills, gear bases (`Defense Base`), and tree actually demand. Give higher weight to bottleneck/primary attributes and leave unused attributes blank (e.g. do NOT add `Strength` to a pure `DEX/INT` build unless specific gems/gear need it). Only choose `+# to total Attributes` if the build truly benefits from all three or attribute-stacks — NEVER select both `+# to total Attributes` and individual `+# to total Strength` / `+# to total Dexterity` / `+# to total Intelligence` pseudos at the same time.',
    '5. No Redundant Sub-Mods & Strict `NOT` Discipline:',
    '   - When weighting a `PSEUDO` mod (e.g. `+# to total maximum Life`, `+#% total Elemental Resistance`, `#% total Rarity of Items found`), leave its redundant underlying sub-mods blank (unless a specific sub-mod only exists outside the pseudo).',
    '   - Reserve `Mode = NOT` (with blank `Mult`) strictly for genuinely build-bricking mods (e.g. `Damage taken from Mana before Life` on a build that cannot sustain MoM). Never mark merely useless stats as `NOT`.',
    '',
    'STRICT OUTPUT FORMAT RULES (FOR 1-CLICK IMPORT):',
    '- ONLY return rows that appear verbatim in the TSV table provided in THIS message — NEVER invent mods or carry over mods from earlier messages with a different Gear Scope.',
    '- NEVER translate, rephrase, or modify values in the `Section` or `Mod` columns — copy them verbatim.',
    '- Return ONLY a single fenced `tsv` code block containing the updated tab-separated table with header `Section\tMod\tMult\tMode` (`Slots` and `Range` may be omitted), using dot `.` decimals (e.g. `1.5`, `0.5`).',
    '- Return ONLY rows with `Mult >= 0.5` or `Mode = NOT`.',
    '',
    '```tsv',
    filteredTsv,
    '```',
  ];

  return parts.join('\n');
}

/**
 * Generates a clean filename slug for `.tsv` download.
 */
export function buildMetaPresetTsvFilename(presetName?: string | null): string {
  const base = (presetName ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base || 'exileweight-meta-preset'}.tsv`;
}

// ============================================================================
// Omnivorous Import Parser (TSV, Markdown Pipe Tables, Semicolon & Quoted CSV)
// ============================================================================

export interface ParsedSectionToken {
  exactCode: MetaExportSectionCode | null;
  family: MetaPresetSection | null;
  recognized: boolean;
}

export function parseSectionToken(raw: string): ParsedSectionToken {
  const cleaned = stripCellDecorators(raw)
    .toUpperCase()
    .replace(/[\s\-/]+/g, '_')
    .replace(/[^A-Z0-9_]/g, '');

  if (!cleaned) {
    return { exactCode: null, family: null, recognized: false };
  }

  switch (cleaned) {
    case 'PSEUDO':
    case 'PSEUDOS':
    case 'PSEUDO_MOD':
    case 'PSEUDO_MODS':
      return { exactCode: 'PSEUDO', family: 'pseudo', recognized: true };
    case 'BASE_PRE':
    case 'BASE_PREFIX':
    case 'BASE_PREFIXES':
    case 'PRE':
    case 'PREFIX':
      return { exactCode: 'BASE_PRE', family: 'base', recognized: true };
    case 'BASE_SUF':
    case 'BASE_SUFFIX':
    case 'BASE_SUFFIXES':
    case 'SUF':
    case 'SUFFIX':
      return { exactCode: 'BASE_SUF', family: 'base', recognized: true };
    case 'BASE':
    case 'EXPLICIT':
    case 'BASE_MOD':
    case 'BASE_MODS':
      return { exactCode: null, family: 'base', recognized: true };
    case 'DESEC_PRE':
    case 'DESECRATED_PRE':
    case 'DESEC_PREFIX':
    case 'DESECRATED_PREFIX':
      return { exactCode: 'DESEC_PRE', family: 'desecrated', recognized: true };
    case 'DESEC_SUF':
    case 'DESECRATED_SUF':
    case 'DESEC_SUFFIX':
    case 'DESECRATED_SUFFIX':
      return { exactCode: 'DESEC_SUF', family: 'desecrated', recognized: true };
    case 'DESEC':
    case 'DESECRATED':
    case 'DESECRATED_MOD':
    case 'DESECRATED_MODS':
      return { exactCode: null, family: 'desecrated', recognized: true };
    case 'OTHERWORLDLY_PRE':
    case 'OTH_PRE':
    case 'OTHERWORLDLY_PREFIX':
    case 'OTHERWORLDLY_PREFIXES':
    case 'OTH_PREFIX':
      return { exactCode: 'OTHERWORLDLY_PRE', family: 'otherworldly', recognized: true };
    case 'OTHERWORLDLY_SUF':
    case 'OTH_SUF':
    case 'OTHERWORLDLY_SUFFIX':
    case 'OTHERWORLDLY_SUFFIXES':
    case 'OTH_SUFFIX':
      return { exactCode: 'OTHERWORLDLY_SUF', family: 'otherworldly', recognized: true };
    case 'OTHERWORLDLY':
    case 'OTH':
    case 'OTHERWORLDLY_MOD':
    case 'OTHERWORLDLY_MODS':
      return { exactCode: null, family: 'otherworldly', recognized: true };
    case 'GENESIS_PRE':
    case 'GEN_PRE':
    case 'GENESIS_TREE_PRE':
    case 'GENESIS_PREFIX':
    case 'GENESIS_PREFIXES':
    case 'GENESIS_TREE_PREFIX':
    case 'GENESIS_TREE_PREFIXES':
    case 'GEN_PREFIX':
      return { exactCode: 'GENESIS_PRE', family: 'genesis', recognized: true };
    case 'GENESIS_SUF':
    case 'GEN_SUF':
    case 'GENESIS_TREE_SUF':
    case 'GENESIS_SUFFIX':
    case 'GENESIS_SUFFIXES':
    case 'GENESIS_TREE_SUFFIX':
    case 'GENESIS_TREE_SUFFIXES':
    case 'GEN_SUFFIX':
      return { exactCode: 'GENESIS_SUF', family: 'genesis', recognized: true };
    case 'GENESIS':
    case 'GENESIS_TREE':
    case 'GEN':
    case 'GENESIS_MOD':
    case 'GENESIS_MODS':
    case 'GENESIS_TREE_MOD':
    case 'GENESIS_TREE_MODS':
      return { exactCode: null, family: 'genesis', recognized: true };
    case 'ESSENCE_PRE':
    case 'ESS_PRE':
    case 'ESSENCE_PREFIX':
      return { exactCode: 'ESSENCE_PRE', family: 'essence', recognized: true };
    case 'ESSENCE_SUF':
    case 'ESS_SUF':
    case 'ESSENCE_SUFFIX':
      return { exactCode: 'ESSENCE_SUF', family: 'essence', recognized: true };
    case 'ESSENCE':
    case 'ESS':
    case 'CUSTOM':
    case 'ESSENCE_CUSTOM':
      return { exactCode: null, family: 'essence', recognized: true };
    case 'VAAL':
    case 'CORRUPTED':
    case 'VAAL_IMPLICIT':
    case 'VAAL_IMPLICITS':
    case 'CORRUPTED_IMPLICIT':
    case 'IMPLICIT':
      return { exactCode: 'VAAL', family: 'corrupted', recognized: true };
    default:
      return { exactCode: null, family: null, recognized: false };
  }
}

export function stripCellDecorators(raw: string): string {
  let s = raw.trim();
  // Strip outer markdown bold / italic / inline code wrappers like `**NOT**` or `` `BASE_PRE` ``
  for (let i = 0; i < 3; i += 1) {
    if (
      (s.startsWith('**') && s.endsWith('**') && s.length > 4) ||
      (s.startsWith('__') && s.endsWith('__') && s.length > 4)
    ) {
      s = s.slice(2, -2).trim();
    } else if (
      (s.startsWith('`') && s.endsWith('`') && s.length > 2) ||
      (s.startsWith('*') && s.endsWith('*') && s.length > 2)
    ) {
      s = s.slice(1, -1).trim();
    } else {
      break;
    }
  }
  return s;
}

function isMarkdownDividerLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(trimmed);
}

/**
 * Parses a single RFC-4180 delimited line (CSV / semicolon-separated) respecting quoted fields.
 */
function parseDelimitedLine(line: string, delimiter: ',' | ';'): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseMarkdownPipeLine(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);

  const cells: string[] = [];
  let current = '';
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch === '\\' && i + 1 < trimmed.length && trimmed[i + 1] === '|') {
      current += '|';
      i += 1;
    } else if (ch === '|') {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export interface ExtractedRawLine {
  lineNumber: number;
  text: string;
}

/**
 * Extracts table lines from raw user paste, preferring fenced code blocks when present
 * (so conversational Gemini intro/outro prose is cleanly ignored).
 */
export function extractCandidateLines(rawText: string): ExtractedRawLine[] {
  const allLines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const fencedBlocks: ExtractedRawLine[][] = [];
  let currentBlock: ExtractedRawLine[] | null = null;

  for (let i = 0; i < allLines.length; i += 1) {
    const line = allLines[i];
    if (/^\s*```/.test(line)) {
      if (currentBlock === null) {
        currentBlock = [];
      } else {
        fencedBlocks.push(currentBlock);
        currentBlock = null;
      }
      continue;
    }
    if (currentBlock !== null) {
      currentBlock.push({ lineNumber: i + 1, text: line });
    }
  }
  if (currentBlock !== null && currentBlock.length > 0) {
    fencedBlocks.push(currentBlock);
  }

  // Pick the best fenced block that actually contains table-like rows
  const tableBlocks = fencedBlocks.filter((block) =>
    block.some((l) => {
      const t = l.text.trim();
      return t.includes('\t') || t.includes('|') || t.includes(';') || t.includes(',');
    })
  );

  if (tableBlocks.length > 0) {
    // Prefer the largest table block (in case an AI included a tiny example snippet first)
    tableBlocks.sort((a, b) => b.length - a.length);
    return tableBlocks[0];
  }

  return allLines.map((text, idx) => ({ lineNumber: idx + 1, text }));
}

export function detectFormatAndSplitRows(
  lines: ExtractedRawLine[]
): { format: MetaDetectedFormat; rows: Array<{ lineNumber: number; rawText: string; cells: string[] }> } {
  const nonEmpty = lines.filter((l) => l.text.trim().length > 0 && !isMarkdownDividerLine(l.text));
  if (nonEmpty.length === 0) {
    return { format: 'empty', rows: [] };
  }

  let tabCount = 0;
  let pipeCount = 0;
  let semiCount = 0;
  let commaCount = 0;

  for (const l of nonEmpty) {
    const t = l.text.trim();
    if (t.includes('\t')) tabCount += 1;
    if ((t.match(/\|/g)?.length ?? 0) >= 2) pipeCount += 1;
    if (t.includes(';')) semiCount += 1;
    if (t.includes(',')) commaCount += 1;
  }

  let format: MetaDetectedFormat = 'tsv';
  if (tabCount > 0 && tabCount >= pipeCount) {
    format = 'tsv';
  } else if (pipeCount > 0) {
    format = 'markdown';
  } else if (semiCount > 0) {
    format = 'semicolon';
  } else if (commaCount > 0) {
    format = 'csv';
  } else {
    return { format: 'empty', rows: [] };
  }

  const rows: Array<{ lineNumber: number; rawText: string; cells: string[] }> = [];
  for (const l of nonEmpty) {
    const trimmed = l.text.trim();
    let cells: string[];

    if (format === 'tsv') {
      if (!l.text.includes('\t')) continue; // Ignore non-table prose lines outside/around TSV
      cells = l.text.split('\t').map((c) => c.trim());
    } else if (format === 'markdown') {
      if ((trimmed.match(/\|/g)?.length ?? 0) < 2) continue;
      cells = parseMarkdownPipeLine(trimmed);
    } else if (format === 'semicolon') {
      if (!trimmed.includes(';')) continue;
      cells = parseDelimitedLine(trimmed, ';');
    } else {
      if (!trimmed.includes(',')) continue;
      cells = parseDelimitedLine(trimmed, ',');
    }

    if (cells.length >= 2) {
      rows.push({ lineNumber: l.lineNumber, rawText: trimmed, cells });
    }
  }

  return { format, rows };
}

interface ColumnMap {
  sectionIdx: number;
  modIdx: number;
  multIdx: number;
  modeIdx: number;
  slotsIdx: number;
  hasHeader: boolean;
}

export function normalizeHeaderCell(cell: string): string {
  return stripCellDecorators(cell)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

export const SECTION_HEADERS = new Set(['section', 'pool', 'category', 'group', 'type', 'sec']);
export const MOD_HEADERS = new Set(['mod', 'stat', 'modifier', 'affix', 'text', 'name', 'modtext']);
export const MULT_HEADERS = new Set(['mult', 'multiplier', 'weight', 'priority', 'score', 'w']);
export const MODE_HEADERS = new Set(['mode', 'status', 'action', 'flag', 'not', 'exclude']);
export const SLOTS_HEADERS = new Set(['slots', 'slot', 'categories', 'gearslots']);

function detectColumnMap(
  firstRowCells: string[],
  poolByNormOnly: Map<string, AggregatedMetaModEntry[]>
): ColumnMap {
  const normCells = firstRowCells.map(normalizeHeaderCell);

  let sectionIdx = -1;
  let modIdx = -1;
  let multIdx = -1;
  let modeIdx = -1;
  let slotsIdx = -1;

  for (let i = 0; i < normCells.length; i += 1) {
    const h = normCells[i];
    if (sectionIdx < 0 && SECTION_HEADERS.has(h)) sectionIdx = i;
    else if (modIdx < 0 && MOD_HEADERS.has(h)) modIdx = i;
    else if (multIdx < 0 && MULT_HEADERS.has(h)) multIdx = i;
    else if (modeIdx < 0 && MODE_HEADERS.has(h)) modeIdx = i;
    else if (slotsIdx < 0 && SLOTS_HEADERS.has(h)) slotsIdx = i;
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
      slotsIdx,
      hasHeader: true,
    };
  }

  // No header row: detect whether row is 3-column `[Mod, Mult, Mode]` without Section
  const col0Sec = parseSectionToken(firstRowCells[0] ?? '');
  const col0Norm = normalizeMetaModDisplayText(stripCellDecorators(firstRowCells[0] ?? ''));
  if (!col0Sec.recognized && col0Norm && poolByNormOnly.has(col0Norm)) {
    return {
      sectionIdx: -1,
      modIdx: 0,
      multIdx: 1,
      modeIdx: 2,
      slotsIdx: -1,
      hasHeader: false,
    };
  }

  return {
    sectionIdx: 0,
    modIdx: 1,
    multIdx: 2,
    modeIdx: 3,
    slotsIdx: firstRowCells.length >= 5 ? 4 : -1,
    hasHeader: false,
  };
}

function parseImportModeCell(raw: string): { mode: 'weighted' | 'not' | null; invalidToken?: string } {
  const cleaned = stripCellDecorators(raw).toLowerCase();
  if (!cleaned || cleaned === '-' || cleaned === '—' || cleaned === 'weighted' || cleaned === 'weight' || cleaned === 'w' || cleaned === 'normal') {
    return { mode: 'weighted' };
  }
  if (cleaned === 'not' || cleaned === 'exclude' || cleaned === 'excluded' || cleaned === 'ban') {
    return { mode: 'not' };
  }
  return { mode: null, invalidToken: raw.trim() };
}

export function parseImportMultCell(
  raw: string,
  allowNegative = false
): {
  kind: 'empty' | 'zero' | 'positive' | 'negative' | 'invalid';
  value: number;
  reason?: string;
} {
  let cleaned = stripCellDecorators(raw);
  if (!cleaned || cleaned === '-' || cleaned === '—') {
    return { kind: 'empty', value: 0 };
  }

  // Strip optional multiplier prefix/suffix `x` or `×` (e.g. `1.5x`, `-1.5x`, `x1.5`, `×2`)
  cleaned = cleaned.replace(/^[x×]\s*/i, '').replace(/\s*[x×]$/i, '').trim();
  if (!cleaned) {
    return { kind: 'empty', value: 0 };
  }

  // Accept both `.` and `,` decimal separators
  const normalized = cleaned.replace(/,/g, '.');
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(normalized)) {
    return { kind: 'invalid', value: NaN, reason: `Invalid Mult "${raw.trim()}"` };
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    return { kind: 'invalid', value: NaN, reason: `Invalid Mult "${raw.trim()}"` };
  }
  if (parsed < 0) {
    if (!allowNegative) {
      return { kind: 'invalid', value: parsed, reason: `Negative Mult "${raw.trim()}" is not allowed` };
    }
    const clampedNeg = Math.max(-100, Math.round(parsed * 1000) / 1000);
    if (clampedNeg === 0) {
      return { kind: 'zero', value: 0 };
    }
    return { kind: 'negative', value: clampedNeg };
  }
  if (parsed === 0) {
    return { kind: 'zero', value: 0 };
  }

  const clamped = Math.min(100, Math.round(parsed * 1000) / 1000);
  return { kind: 'positive', value: clamped };
}

function appendUniqueCategoryHits(
  map: Map<string, MetaDisabledScopeCategoryHit[]>,
  key: string,
  hits: MetaDisabledScopeCategoryHit[]
): void {
  if (hits.length === 0) return;
  const existing = map.get(key);
  if (!existing) {
    map.set(key, [...hits]);
    return;
  }
  const seen = new Set(existing.map((h) => h.categoryId));
  for (const hit of hits) {
    if (!seen.has(hit.categoryId)) {
      existing.push(hit);
      seen.add(hit.categoryId);
    }
  }
}

/**
 * Builds an O(1) lookup index over currently disabled Meta-Preset-eligible categories
 * so the Import parser can cleanly detect and group rows that belong to disabled Build Gear Scope slots.
 */
export function buildMetaDisabledScopeLookup(
  disabledPool: AggregatedMetaModPool,
  categoryOrderIds?: string[]
): MetaDisabledScopeLookup {
  const byExactCodeAndNorm = new Map<string, MetaDisabledScopeCategoryHit[]>();
  const byFamilyAndNorm = new Map<string, MetaDisabledScopeCategoryHit[]>();
  const byNormOnly = new Map<string, MetaDisabledScopeCategoryHit[]>();
  const categoryOrder = new Map<string, number>();

  if (categoryOrderIds) {
    categoryOrderIds.forEach((id, idx) => categoryOrder.set(id, idx));
  }

  for (const entry of disabledPool.allEntries) {
    if (!entry.slotBreakdown || entry.slotBreakdown.length === 0) continue;

    const hits: MetaDisabledScopeCategoryHit[] = [];
    const seen = new Set<string>();
    for (const slot of entry.slotBreakdown) {
      if (!slot.categoryId || seen.has(slot.categoryId)) continue;
      seen.add(slot.categoryId);
      if (!categoryOrder.has(slot.categoryId)) {
        categoryOrder.set(slot.categoryId, categoryOrder.size);
      }
      hits.push({
        categoryId: slot.categoryId,
        category: slot.categoryLabel || slot.categoryId,
      });
    }
    if (hits.length === 0) continue;

    const code = getMetaExportSectionCode(entry);
    appendUniqueCategoryHits(byExactCodeAndNorm, `${code}::${entry.normalizedText}`, hits);
    appendUniqueCategoryHits(byFamilyAndNorm, `${entry.section}::${entry.normalizedText}`, hits);
    appendUniqueCategoryHits(byNormOnly, entry.normalizedText, hits);
  }

  return {
    byExactCodeAndNorm,
    byFamilyAndNorm,
    byNormOnly,
    categoryOrder,
  };
}

function lookupDisabledScopeHits(
  lookup: MetaDisabledScopeLookup | null | undefined,
  secParsed: ParsedSectionToken,
  normModText: string,
  rawSlotsCell: string
): MetaDisabledScopeCategoryHit[] {
  if (!lookup) return [];

  let hits: MetaDisabledScopeCategoryHit[] | undefined;
  if (secParsed.exactCode) {
    hits = lookup.byExactCodeAndNorm.get(`${secParsed.exactCode}::${normModText}`);
  }
  if ((!hits || hits.length === 0) && secParsed.family) {
    hits = lookup.byFamilyAndNorm.get(`${secParsed.family}::${normModText}`);
  }
  if ((!hits || hits.length === 0) && !secParsed.recognized) {
    hits = lookup.byNormOnly.get(normModText);
  }
  if (!hits || hits.length === 0) return [];

  // Optional Slots hint (e.g. from 6-column TSV): narrow candidates if any label matches
  const cleanSlots = stripCellDecorators(rawSlotsCell);
  if (cleanSlots && cleanSlots.toLowerCase() !== 'all') {
    const hintedLabels = new Set(
      cleanSlots
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    );
    if (hintedLabels.size > 0) {
      const narrowed = hits.filter((h) => hintedLabels.has(h.category.toLowerCase()));
      if (narrowed.length > 0) {
        return narrowed;
      }
    }
  }

  return hits;
}

/**
 * Deterministic greedy set-cover grouping for out-of-scope rows so shared mods
 * never spam unrelated disabled categories while still covering 100% of missing rows.
 */
function summarizeMissingScopeCategories(
  outOfScopeRows: MetaDisabledScopeCategoryHit[][],
  categoryOrder: Map<string, number>
): MetaMissingScopeCategorySummary[] {
  if (outOfScopeRows.length === 0) return [];

  const labelById = new Map<string, string>();
  const countById = new Map<string, number>();
  const selectedIds = new Set<string>();
  const remaining: MetaDisabledScopeCategoryHit[][] = [];

  for (const candidates of outOfScopeRows) {
    for (const c of candidates) {
      if (!labelById.has(c.categoryId)) labelById.set(c.categoryId, c.category);
    }
    if (candidates.length === 1) {
      const only = candidates[0];
      selectedIds.add(only.categoryId);
      countById.set(only.categoryId, (countById.get(only.categoryId) ?? 0) + 1);
    } else if (candidates.length > 1) {
      remaining.push(candidates);
    }
  }

  const orderOf = (id: string) => categoryOrder.get(id) ?? 99999;

  // Attribute multi-candidate rows already covered by mandatory categories first
  let uncovered: MetaDisabledScopeCategoryHit[][] = [];
  for (const candidates of remaining) {
    const alreadySelected = candidates.filter((c) => selectedIds.has(c.categoryId));
    if (alreadySelected.length > 0) {
      alreadySelected.sort((a, b) => {
        const diff = (countById.get(b.categoryId) ?? 0) - (countById.get(a.categoryId) ?? 0);
        return diff !== 0 ? diff : orderOf(a.categoryId) - orderOf(b.categoryId);
      });
      const chosen = alreadySelected[0];
      countById.set(chosen.categoryId, (countById.get(chosen.categoryId) ?? 0) + 1);
    } else {
      uncovered.push(candidates);
    }
  }

  // Greedily pick the disabled category covering the most remaining uncovered rows
  while (uncovered.length > 0) {
    const freq = new Map<string, number>();
    for (const candidates of uncovered) {
      for (const c of candidates) {
        freq.set(c.categoryId, (freq.get(c.categoryId) ?? 0) + 1);
      }
    }

    let bestId = '';
    let bestCount = -1;
    for (const [id, cnt] of freq.entries()) {
      if (cnt > bestCount || (cnt === bestCount && orderOf(id) < orderOf(bestId))) {
        bestId = id;
        bestCount = cnt;
      }
    }
    if (!bestId) break;

    selectedIds.add(bestId);
    const nextUncovered: MetaDisabledScopeCategoryHit[][] = [];
    let coveredNow = 0;
    for (const candidates of uncovered) {
      if (candidates.some((c) => c.categoryId === bestId)) {
        coveredNow += 1;
      } else {
        nextUncovered.push(candidates);
      }
    }
    countById.set(bestId, (countById.get(bestId) ?? 0) + coveredNow);
    uncovered = nextUncovered;
  }

  return Array.from(countById.entries())
    .map(([categoryId, count]) => ({
      categoryId,
      category: labelById.get(categoryId) ?? categoryId,
      count,
    }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return orderOf(a.categoryId) - orderOf(b.categoryId);
    });
}

/**
 * Omnivorous parser & dry-run preview engine for Meta-Preset text imports.
 * Uses pre-built O(1) lookup maps over `activePool` (and optional `disabledScopeLookup`)
 * for instant keystroke preview and 1-click missing-slot detection.
 */
export function parseMetaPresetTextImport(
  rawText: string,
  activePool: AggregatedMetaModPool,
  importMode: MetaImportMode,
  currentSelectedMods: SelectedMetaModConfig[] = [],
  disabledScopeLookup?: MetaDisabledScopeLookup | null
): MetaPresetImportResult {
  const currentByKey = new Map<string, SelectedMetaModConfig>();
  for (const sel of currentSelectedMods) {
    currentByKey.set(sel.poolKey, sel);
  }

  const emptyBaseResult = (): MetaPresetImportResult => {
    const baseNext = importMode === 'replace' ? [] : currentSelectedMods.map((m) => ({ ...m }));
    let weightedCount = 0;
    let notCount = 0;
    for (const sel of baseNext) {
      if (sel.mode === 'not') notCount += 1;
      else weightedCount += 1;
    }
    return {
      nextSelectedMods: baseNext,
      weightedCount,
      notCount,
      totalActiveCount: baseNext.length,
      clearedCount: importMode === 'replace' ? currentSelectedMods.length : 0,
      unchangedCount: importMode === 'merge' ? currentSelectedMods.length : 0,
      matchedRowCount: 0,
      changes: [],
      warnings: [],
      missingScopeCategories: [],
      outOfScopeRowCount: 0,
      detectedFormat: 'empty',
      hasTableData: false,
    };
  };

  if (!rawText || !rawText.trim()) {
    return emptyBaseResult();
  }

  // Build O(1) lookup indices over the active Meta-Preset pool once per parse
  const byExactCodeAndNorm = new Map<string, AggregatedMetaModEntry>();
  const byFamilyAndNorm = new Map<string, AggregatedMetaModEntry[]>();
  const byNormOnly = new Map<string, AggregatedMetaModEntry[]>();

  for (const entry of activePool.allEntries) {
    const code = getMetaExportSectionCode(entry);
    byExactCodeAndNorm.set(`${code}::${entry.normalizedText}`, entry);

    const famKey = `${entry.section}::${entry.normalizedText}`;
    const famList = byFamilyAndNorm.get(famKey);
    if (famList) famList.push(entry);
    else byFamilyAndNorm.set(famKey, [entry]);

    const normList = byNormOnly.get(entry.normalizedText);
    if (normList) normList.push(entry);
    else byNormOnly.set(entry.normalizedText, [entry]);
  }

  const candidateLines = extractCandidateLines(rawText);
  const { format, rows } = detectFormatAndSplitRows(candidateLines);
  if (rows.length === 0) {
    return emptyBaseResult();
  }

  const colMap = detectColumnMap(rows[0].cells, byNormOnly);
  const dataRows = colMap.hasHeader ? rows.slice(1) : rows;
  if (dataRows.length === 0) {
    return {
      ...emptyBaseResult(),
      detectedFormat: format,
      hasTableData: true,
    };
  }

  const warnings: MetaImportWarning[] = [];
  const outOfScopeRows: MetaDisabledScopeCategoryHit[][] = [];
  // Map of matched poolKey -> parsed intent (last valid row wins on duplicates)
  const parsedIntentByKey = new Map<
    string,
    { entry: AggregatedMetaModEntry; action: 'weighted' | 'not' | 'clear'; multiplier: number }
  >();
  let matchedRowCount = 0;

  for (const row of dataRows) {
    const rawSection = colMap.sectionIdx >= 0 ? row.cells[colMap.sectionIdx] ?? '' : '';
    const rawMod = colMap.modIdx >= 0 ? row.cells[colMap.modIdx] ?? '' : '';
    const rawMult = colMap.multIdx >= 0 ? row.cells[colMap.multIdx] ?? '' : '';
    const rawMode = colMap.modeIdx >= 0 ? row.cells[colMap.modeIdx] ?? '' : '';
    const rawSlots = colMap.slotsIdx >= 0 ? row.cells[colMap.slotsIdx] ?? '' : '';

    const cleanModText = stripCellDecorators(rawMod);
    const normModText = normalizeMetaModDisplayText(cleanModText);

    // Skip repeated header rows or completely blank rows
    if (!normModText) continue;
    if (
      SECTION_HEADERS.has(normalizeHeaderCell(rawSection)) &&
      MOD_HEADERS.has(normalizeHeaderCell(rawMod))
    ) {
      continue;
    }

    // Parse Mode & Mult first so invalid numbers are surfaced clearly
    const modeParsed = parseImportModeCell(rawMode);
    if (modeParsed.mode === null) {
      warnings.push({
        lineNumber: row.lineNumber,
        rawText: row.rawText,
        reason: `Unrecognized Mode "${modeParsed.invalidToken}" (expected blank or NOT)`,
        severity: 'warning',
      });
      continue;
    }

    const multParsed = parseImportMultCell(rawMult);
    if (modeParsed.mode !== 'not' && multParsed.kind === 'invalid') {
      warnings.push({
        lineNumber: row.lineNumber,
        rawText: row.rawText,
        reason: multParsed.reason ?? `Invalid Mult "${rawMult}"`,
        severity: 'warning',
      });
      continue;
    }

    // Resolve against activePool in O(1):
    // 1. Exact (SectionCode, normModText)
    // 2. Section-family fallback (e.g. BASE -> BASE_PRE/BASE_SUF, or swapped _PRE/_SUF)
    // 3. Unambiguous normModText-only fallback when Section is blank/missing
    const secParsed = parseSectionToken(rawSection);
    let matchedEntry: AggregatedMetaModEntry | undefined;

    if (secParsed.exactCode) {
      matchedEntry = byExactCodeAndNorm.get(`${secParsed.exactCode}::${normModText}`);
    }
    if (!matchedEntry && secParsed.family) {
      const famMatches = byFamilyAndNorm.get(`${secParsed.family}::${normModText}`);
      if (famMatches && famMatches.length > 0) {
        matchedEntry = famMatches[0];
      }
    }
    if (!matchedEntry) {
      const normMatches = byNormOnly.get(normModText);
      if (normMatches && normMatches.length === 1) {
        matchedEntry = normMatches[0];
      } else if (normMatches && normMatches.length > 1) {
        if (!secParsed.recognized) {
          warnings.push({
            lineNumber: row.lineNumber,
            rawText: row.rawText,
            reason: `Ambiguous mod "${cleanModText}" appears in multiple sections (${normMatches
              .map(getMetaExportSectionCode)
              .join(', ')}) — specify Section`,
            severity: 'warning',
          });
          continue;
        }
        // Check if the specified section exists in a currently disabled Build Gear Scope category
        const disabledHits = lookupDisabledScopeHits(
          disabledScopeLookup,
          secParsed,
          normModText,
          rawSlots
        );
        if (disabledHits.length > 0) {
          outOfScopeRows.push(disabledHits);
          const previewLabels = disabledHits
            .slice(0, 3)
            .map((h) => h.category)
            .join(', ');
          warnings.push({
            lineNumber: row.lineNumber,
            rawText: row.rawText,
            reason: `Disabled Build Gear Scope slot (${previewLabels}${disabledHits.length > 3 ? ', …' : ''}): "${cleanModText}"`,
            severity: 'warning',
            outOfScopeCategories: disabledHits.map((h) => h.category),
          });
          continue;
        }
        // Section was recognized (e.g. DESEC) but mod doesn't exist in that section
        warnings.push({
          lineNumber: row.lineNumber,
          rawText: row.rawText,
          reason: `Mod "${cleanModText}" not found in section ${rawSection.trim()} (available in ${normMatches
            .map(getMetaExportSectionCode)
            .join(', ')})`,
          severity: 'warning',
        });
        continue;
      }
    }

    if (!matchedEntry) {
      const disabledHits = lookupDisabledScopeHits(
        disabledScopeLookup,
        secParsed,
        normModText,
        rawSlots
      );
      if (disabledHits.length > 0) {
        outOfScopeRows.push(disabledHits);
        const previewLabels = disabledHits
          .slice(0, 3)
          .map((h) => h.category)
          .join(', ');
        warnings.push({
          lineNumber: row.lineNumber,
          rawText: row.rawText,
          reason: `Disabled Build Gear Scope slot (${previewLabels}${disabledHits.length > 3 ? ', …' : ''}): "${cleanModText}"`,
          severity: 'warning',
          outOfScopeCategories: disabledHits.map((h) => h.category),
        });
        continue;
      }

      warnings.push({
        lineNumber: row.lineNumber,
        rawText: row.rawText,
        reason: `Mod not found in active Build Gear Scope pool: "${cleanModText}"`,
        severity: 'warning',
      });
      continue;
    }

    matchedRowCount += 1;

    if (modeParsed.mode === 'not') {
      parsedIntentByKey.set(matchedEntry.poolKey, {
        entry: matchedEntry,
        action: 'not',
        multiplier: 1.0,
      });
    } else if (multParsed.kind === 'positive') {
      parsedIntentByKey.set(matchedEntry.poolKey, {
        entry: matchedEntry,
        action: 'weighted',
        multiplier: multParsed.value,
      });
    } else {
      // Empty or 0 Mult with non-NOT Mode -> unselected / clear
      parsedIntentByKey.set(matchedEntry.poolKey, {
        entry: matchedEntry,
        action: 'clear',
        multiplier: 0,
      });
    }
  }

  // Build nextSelectedMods according to importMode (`replace` vs `merge`)
  const nextByKey = new Map<string, SelectedMetaModConfig>();

  if (importMode === 'merge') {
    for (const sel of currentSelectedMods) {
      nextByKey.set(sel.poolKey, { ...sel });
    }
  }

  for (const [poolKey, intent] of parsedIntentByKey.entries()) {
    if (intent.action === 'clear') {
      nextByKey.delete(poolKey);
    } else if (intent.action === 'not') {
      nextByKey.set(poolKey, {
        poolKey,
        section: intent.entry.section,
        text: intent.entry.text,
        multiplier: 1.0,
        mode: 'not',
      });
    } else {
      nextByKey.set(poolKey, {
        poolKey,
        section: intent.entry.section,
        text: intent.entry.text,
        multiplier: intent.multiplier,
        mode: 'weighted',
      });
    }
  }

  // Enforce Total Attributes vs Str/Dex/Int AND Total Elemental Resistance vs Fire/Cold/Lightning mutual exclusion:
  // If both are active after import, keep the aggregate pseudo and drop overlapping individual pseudos with an info warning.
  let hasTotalAttributes = false;
  const conflictingIndividualEntries: AggregatedMetaModEntry[] = [];
  let hasTotalEleRes = false;
  const conflictingIndividualEleResEntries: AggregatedMetaModEntry[] = [];

  for (const poolKey of nextByKey.keys()) {
    const entry = activePool.byPoolKey.get(poolKey);
    if (!entry || !entry.isPseudo) continue;
    if (entry.pseudoKind === 'total_attributes') {
      hasTotalAttributes = true;
    } else if (entry.pseudoKind && INDIVIDUAL_ATTRIBUTE_PSEUDO_KINDS.has(entry.pseudoKind)) {
      conflictingIndividualEntries.push(entry);
    } else if (entry.pseudoKind === 'total_ele_res') {
      hasTotalEleRes = true;
    } else if (entry.pseudoKind && INDIVIDUAL_ELE_RES_PSEUDO_KINDS.has(entry.pseudoKind)) {
      conflictingIndividualEleResEntries.push(entry);
    }
  }

  if (hasTotalAttributes && conflictingIndividualEntries.length > 0) {
    const skippedNames: string[] = [];
    for (const conflict of conflictingIndividualEntries) {
      nextByKey.delete(conflict.poolKey);
      parsedIntentByKey.delete(conflict.poolKey);
      skippedNames.push(conflict.text);
    }
    warnings.push({
      lineNumber: 0,
      rawText: skippedNames.join(', '),
      reason: `Skipped overlapping individual attribute pseudo(s) (${skippedNames.join(
        ', '
      )}) because +# Total Attributes is active.`,
      severity: 'info',
    });
  }

  if (hasTotalEleRes && conflictingIndividualEleResEntries.length > 0) {
    const skippedNames: string[] = [];
    for (const conflict of conflictingIndividualEleResEntries) {
      nextByKey.delete(conflict.poolKey);
      parsedIntentByKey.delete(conflict.poolKey);
      skippedNames.push(conflict.text);
    }
    warnings.push({
      lineNumber: 0,
      rawText: skippedNames.join(', '),
      reason: `Skipped overlapping individual elemental resistance pseudo(s) (${skippedNames.join(
        ', '
      )}) because +#% total Elemental Resistance is active.`,
      severity: 'info',
    });
  }

  // Build ordered final array following canonical pool order (plus any out-of-scope preserved entries in merge mode)
  const orderedPoolEntries = getOrderedPoolEntries(activePool);
  const nextSelectedMods: SelectedMetaModConfig[] = [];
  const emittedKeys = new Set<string>();

  for (const entry of orderedPoolEntries) {
    const sel = nextByKey.get(entry.poolKey);
    if (sel) {
      nextSelectedMods.push(sel);
      emittedKeys.add(entry.poolKey);
    }
  }
  for (const [poolKey, sel] of nextByKey.entries()) {
    if (!emittedKeys.has(poolKey)) {
      nextSelectedMods.push(sel);
    }
  }

  // Compute summary stats & preview change rows
  let weightedCount = 0;
  let notCount = 0;
  for (const sel of nextSelectedMods) {
    if (sel.mode === 'not') notCount += 1;
    else weightedCount += 1;
  }

  let clearedCount = 0;
  let unchangedCount = 0;
  for (const [poolKey, prev] of currentByKey.entries()) {
    const next = nextByKey.get(poolKey);
    if (!next) {
      clearedCount += 1;
    } else if (
      next.mode === prev.mode &&
      (next.mode === 'not' || Math.abs(next.multiplier - prev.multiplier) < 1e-6)
    ) {
      unchangedCount += 1;
    }
  }

  const changes: MetaImportPreviewChange[] = [];
  for (const entry of orderedPoolEntries) {
    const intent = parsedIntentByKey.get(entry.poolKey);
    if (!intent) continue;
    const prev = currentByKey.get(entry.poolKey);
    const next = nextByKey.get(entry.poolKey);

    if (intent.action === 'clear') {
      // Only list clears in preview when they actually uncheck a previously selected mod
      if (prev && !next) {
        changes.push({
          poolKey: entry.poolKey,
          sectionCode: getMetaExportSectionCode(entry),
          section: entry.section,
          text: entry.text,
          action: 'clear',
          multiplier: 0,
          isChanged: true,
        });
      }
      continue;
    }

    const isChanged =
      !prev ||
      prev.mode !== intent.action ||
      (intent.action === 'weighted' && Math.abs(prev.multiplier - intent.multiplier) > 1e-6);

    changes.push({
      poolKey: entry.poolKey,
      sectionCode: getMetaExportSectionCode(entry),
      section: entry.section,
      text: entry.text,
      action: intent.action,
      multiplier: intent.multiplier,
      isChanged,
    });
  }

  const missingScopeCategories = summarizeMissingScopeCategories(
    outOfScopeRows,
    disabledScopeLookup?.categoryOrder ?? new Map<string, number>()
  );

  return {
    nextSelectedMods,
    weightedCount,
    notCount,
    totalActiveCount: nextSelectedMods.length,
    clearedCount,
    unchangedCount,
    matchedRowCount,
    changes,
    warnings,
    missingScopeCategories,
    outOfScopeRowCount: outOfScopeRows.length,
    detectedFormat: format,
    hasTableData: true,
  };
}
