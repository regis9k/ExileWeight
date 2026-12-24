import { POE2_CATEGORIES } from '../data/categories';
import {
  AppItemMode,
  ManualStatMappings,
  ModDatabase,
  ModDefinition,
  SelectedUniqueStatConfig,
  UniqueItemRecord,
  UniqueRollDirection,
  UniqueStatLine,
} from '../types/poe2';
import {
  ParsedItemHolisticStats,
  extractEquipmentHolisticStatsFromRawText,
  isBondedModLine,
} from './itemClipboardParser';
import {
  StatLookupIndex,
  buildStatLookupIndex,
  normalizeStatTemplate,
  stripLocalSuffix,
} from './statMatcher';
import { UniqueDeltaCalculationResult } from './uniqueMath';
import {
  ResolvedUniqueStatTradeResult,
  buildBaseTypeCategoryMap,
  buildCategoryBaseModLookup,
  deduplicateUniqueLinesByTradeId,
  detectUniqueStatDefaultDirection,
  formatFixedUniqueLineDisplay,
  getActiveUniqueBaseType,
  getActiveUniqueLines,
  isGrantsSkillStatTemplate,
  makeUniqueItemId,
  normalizeUniqueNameKey,
  resolveUniqueCategory,
  resolveUniqueStatTradeId,
} from './uniqueParser';

export type UniquePasteSource = 'ingame' | 'trade_text' | 'day1_fallback';

export type UniqueIgnoredReason = 'fixed' | 'rune' | 'bonded' | 'enchant' | 'noise' | 'unmatched';

export interface UniqueIgnoredLine {
  rawText: string;
  reason: UniqueIgnoredReason;
  note: string;
}

export interface DetectedUniqueVaalImplicit {
  rawText: string;
  rolledValue?: number;
  matchedMod?: ModDefinition;
}

export interface ParsedUniqueStatMatch {
  statLine: UniqueStatLine;
  matched: boolean;
  rawLine?: string;
  rolledValue?: number;
  rolledPair?: [number, number];
  rolledDisplay: string;
  min: number;
  max: number;
  rawRanges?: [[number, number], [number, number]];
  isInlineRange: boolean;
  tradeStat: ResolvedUniqueStatTradeResult;
}

export interface ParsedPastedUniqueItem {
  isUnique: boolean;
  source: UniquePasteSource;
  unique: UniqueItemRecord | null;
  matchedVariant: number;
  itemName: string;
  baseType: string;
  categoryId: string;
  categoryLabel: string;
  itemLevel: number | null;
  quality: number | null;
  sockets: number;
  isCorrupted: boolean;
  isDay1Synthetic: boolean;
  missingInlineRangesWarning: boolean;
  matchedStats: ParsedUniqueStatMatch[];
  fixedLines: UniqueStatLine[];
  detectedVaalImplicits: DetectedUniqueVaalImplicit[];
  ignoredLines: UniqueIgnoredLine[];
  holisticStats?: ParsedItemHolisticStats;
  errorMessage?: string;
}

export interface EvaluatedUniqueStatRow {
  statLine: UniqueStatLine;
  match: ParsedUniqueStatMatch;
  isChecked: boolean;
  multiplier: number;
  direction: UniqueRollDirection;
  required: boolean;
  excluded?: boolean;
  reqValue: string;
  reqStatus: 'none' | 'pass' | 'fail';
  statPerfectionPct: number | null; // null if stat wasn't present in pasted text
  roundedWeight: number | null;
  tradePoints: number;
}

export interface UniqueEvaluationResult {
  matchesActiveSetup: boolean;
  activeUniqueName: string | null;
  rows: EvaluatedUniqueStatRow[];
  overallPerfectionPct: number | null;
  matchedStatCount: number;
  totalRollableCount: number;
  weightedActiveCount: number;
  tradeWeightedScore: number;
  tradeMinThreshold: number | undefined;
  passesWeightedMin: boolean;
  passesAllReq: boolean;
  passesSetup: boolean;
  failedReqCount: number;
}

export interface UniqueLoadStatOverride {
  checked?: boolean;
  multiplier?: number;
  rawMultiplier?: string;
  direction?: UniqueRollDirection;
}

export interface UniqueLoadStatRow {
  statLine: UniqueStatLine;
  match: ParsedUniqueStatMatch;
  checked: boolean;
  multiplier: number;
  direction: UniqueRollDirection;
  statPerfectionPct: number | null;
}

export interface UniqueLoadPlan {
  unique: UniqueItemRecord;
  variant: number;
  isDay1Synthetic: boolean;
  rows: UniqueLoadStatRow[];
  selectedStats: SelectedUniqueStatConfig[];
  checkedCount: number;
  currentWeightedPerfectionPct: number | null;
  targetPerfectionPct: number;
}

const ITEM_CLASS_TO_CATEGORY_ID: Record<string, string> = {
  'body armours': 'armour.chest',
  'body armour': 'armour.chest',
  helmets: 'armour.helmet',
  helmet: 'armour.helmet',
  gloves: 'armour.gloves',
  boots: 'armour.boots',
  shields: 'armour.shield',
  shield: 'armour.shield',
  bucklers: 'armour.buckler',
  buckler: 'armour.buckler',
  foci: 'armour.focus',
  focus: 'armour.focus',
  quivers: 'armour.quiver',
  quiver: 'armour.quiver',
  rings: 'accessory.ring',
  ring: 'accessory.ring',
  amulets: 'accessory.amulet',
  amulet: 'accessory.amulet',
  belts: 'accessory.belt',
  belt: 'accessory.belt',
  bows: 'weapon.bow',
  bow: 'weapon.bow',
  crossbows: 'weapon.crossbow',
  crossbow: 'weapon.crossbow',
  wands: 'weapon.wand',
  wand: 'weapon.wand',
  staves: 'weapon.staff',
  staff: 'weapon.staff',
  quarterstaves: 'weapon.warstaff',
  quarterstaff: 'weapon.warstaff',
  warstaves: 'weapon.warstaff',
  sceptres: 'weapon.sceptre',
  sceptre: 'weapon.sceptre',
  'one hand axes': 'weapon.oneaxe',
  'two hand axes': 'weapon.twoaxe',
  'one hand maces': 'weapon.onemace',
  'two hand maces': 'weapon.twomace',
  'one hand swords': 'weapon.onesword',
  'two hand swords': 'weapon.twosword',
  daggers: 'weapon.dagger',
  claws: 'weapon.claw',
  flails: 'weapon.flail',
  spears: 'weapon.spear',
  trap: 'weapon.trap',
  traps: 'weapon.trap',
  charms: 'flask.charm',
  charm: 'flask.charm',
  jewels: 'jewel.standard',
  jewel: 'jewel.standard',
  'life flasks': 'flask.life',
  'life flask': 'flask.life',
  'mana flasks': 'flask.mana',
  'mana flask': 'flask.mana',
  flasks: 'flask.life',
  tablets: 'map.tablet',
  tablet: 'map.tablet',
  'precursor tablets': 'map.tablet',
  'precursor tablet': 'map.tablet',
  relics: 'sanctum.relic',
  relic: 'sanctum.relic',
  talismans: 'other.talisman',
};

const CATEGORY_LABELS_LOWER = new Set<string>([
  ...POE2_CATEGORIES.map((c) => c.label.toLowerCase()),
  ...Object.keys(ITEM_CLASS_TO_CATEGORY_ID),
  'unique',
  'unique item',
  'armour',
  'weapon',
  'accessory',
  'jewellery',
]);

const TRADE_NOISE_PREFIX_RE =
  /^(?:Item\s+Class|Rarity|Quality|Item\s+Level|Sockets|Requires|Requirements|Level|Str|Dex|Int|Strength|Dexterity|Intelligence|Armour|Evasion\s+Rating|Evasion|Energy\s+Shield|Ward|Block\s+chance|Physical\s+Damage|Elemental\s+Damage|Chaos\s+Damage|Fire\s+Damage|Cold\s+Damage|Lightning\s+Damage|Critical\s+Hit\s+Chance|Critical\s+Strike\s+Chance|Attacks\s+per\s+Second|Weapon\s+Range|Spirit|Reload\s+Time|Limited\s+to|Radius|Charges|Lasts|Recovers|Consumes|Currently\s+has|Uses\s+Remaining|Used\s+when|Note|Unique\s+ID|Charm\s+Slots|Stack\s+Size)\s*:/i;

const TRADE_TRAILING_SUMMARY_RE =
  /^(?:Evasion(?:\s+Rating)?|Armour|Energy\s+Shield|Ward|Total\s+DPS|Physical\s+DPS|Elemental\s+DPS|Chaos\s+DPS|DPS|pDPS|eDPS|APS|Crit(?:ical)?(?:\s+Chance)?|Block(?:\s+Chance)?|Spirit|Quality|Item\s+Level|ilvl|Level|Req(?:uires)?\s*Lvl)\s*[:=]?\s*-?\d+(?:\.\d+)?%?$/i;

const TRADE_STANDALONE_NOISE_RE =
  /^(?:~price\b|~b\/o\b|~exact\b|Verified|Unidentified|Mirrored|Split|Foil\s+Unique|Relic|Whisper|Direct\s+Whisper|Copy\s+Item|Listed\b|Online\b|AFK\b|Offline\b|Item\s+Level\s+\d+|Requires\s+Level\s+\d+.*|Place\s+into\s+an\s+allocated\s+Jewel\s+Socket.*|Place\s+into\s+a\s+(?:completed\s+)?Tower.*|Place\s+this\s+item\s+on\s+the\s+Relic\s+Altar.*|Right\s+click\s+to\s+drink.*|Can\s+only\s+hold\s+charges\s+while\s+in\s+belt.*|Can\s+only\s+be\s+equipped.*|Hold\s+Alt\b.*)$/i;

const NUM_RE = '-?\\d+(?:\\.\\d+)?';
const RANGE_INNER_RE = `(${NUM_RE})\\s*(?:-|to)\\s*(${NUM_RE})`;

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function formatCompact(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r) ? String(r) : r.toFixed(2).replace(/\.?0+$/, '');
}

function normalizeSignAgnosticKey(text: string): string {
  return stripLocalSuffix(normalizeStatTemplate(text))
    .replace(/\+#/g, '#')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strictly O(1) detector for PoE 2 Unique clipboard text (both In-Game Ctrl+C / Ctrl+Alt+C
 * and raw highlighted PoE 2 Trade Website text without `Rarity:` or `--------`).
 */
export function looksLikePoe2UniqueText(
  rawText: string,
  uniqueNameIndex: Map<string, UniqueItemRecord>
): boolean {
  if (!rawText || typeof rawText !== 'string') return false;
  const trimmed = rawText.trim();
  if (!trimmed) return false;

  // Explicit Rare / Magic / Normal / Currency / Gem -> never a Unique
  if (/^Rarity\s*:\s*(?:Rare|Magic|Normal|Currency|Gem|Quest)\b/im.test(trimmed)) {
    return false;
  }

  // Format A & B: In-Game Ctrl+C / Ctrl+Alt+C
  if (/^Rarity\s*:\s*Unique\b/im.test(trimmed)) {
    return true;
  }

  // Format C: Raw PoE 2 Trade Website text — O(1) lookup on first 4 non-empty lines
  if (uniqueNameIndex.size === 0) return false;
  const lines = trimmed.split(/\r?\n/);
  let checked = 0;
  for (let i = 0; i < lines.length && checked < 4; i++) {
    const line = lines[i].trim();
    if (!line || line === '--------') continue;
    checked += 1;
    if (uniqueNameIndex.has(normalizeUniqueNameKey(line))) {
      return true;
    }
  }

  return false;
}

interface ExtractedRolledLine {
  rawLine: string;
  cleanedLine: string;
  sectionHint: 'implicit' | 'explicit' | 'enchant' | 'rune';
  hasNumericRoll: boolean;
  isDualRange: boolean;
  rolledValue?: number;
  rolledPair?: [number, number];
  rolledDisplay: string;
  inlineMin?: number;
  inlineMax?: number;
  inlineRawRanges?: [[number, number], [number, number]];
  normalizedTemplate: string;
  signAgnosticKey: string;
  isNegatedWordFlipCandidate: boolean;
}

/**
 * Parses a single stat line from either In-Game `Ctrl+C`, `Ctrl+Alt+C` (with inline `(a-b)` ranges),
 * or raw PoE 2 Trade website text into rolled value(s), optional inline range, and normalized template.
 */
export function extractRolledUniqueStatLine(rawLine: string): ExtractedRolledLine {
  let line = rawLine.trim();
  let sectionHint: 'implicit' | 'explicit' | 'enchant' | 'rune' = 'explicit';

  if (/\(rune\)\s*$/i.test(line)) {
    sectionHint = 'rune';
    line = line.replace(/\s*\(rune\)\s*$/i, '').trim();
  } else if (/\(enchant\)\s*$/i.test(line)) {
    sectionHint = 'enchant';
    line = line.replace(/\s*\(enchant\)\s*$/i, '').trim();
  } else if (/\(implicit\)\s*$/i.test(line)) {
    sectionHint = 'implicit';
    line = line.replace(/\s*\(implicit\)\s*$/i, '').trim();
  }

  // Strip trailing non-structural game tags like `(fractured)`, `(desecrated)`, `(augmented)`
  line = line
    .replace(/\s*\((?:fractured|desecrated|crafted|augmented|mutated|sanctified)\)\s*$/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  // 1. Dual-range WITH inline Ctrl+Alt+C ranges:
  //    e.g. `Adds 23(19-23) to 33(31-37) Chaos Damage to Attacks`
  const dualInlineBothRe = new RegExp(
    `(${NUM_RE})\\(${RANGE_INNER_RE}\\)\\s+to\\s+(${NUM_RE})\\(${RANGE_INNER_RE}\\)`,
    'i'
  );
  const dualInlineBoth = line.match(dualInlineBothRe);
  if (dualInlineBoth) {
    const v1 = Number(dualInlineBoth[1]);
    const a1 = Number(dualInlineBoth[2]);
    const b1 = Number(dualInlineBoth[3]);
    const v2 = Number(dualInlineBoth[4]);
    const a2 = Number(dualInlineBoth[5]);
    const b2 = Number(dualInlineBoth[6]);
    const lo1 = Math.min(a1, b1);
    const hi1 = Math.max(a1, b1);
    const lo2 = Math.min(a2, b2);
    const hi2 = Math.max(a2, b2);
    const avg = round3((v1 + v2) / 2);
    const inlineMin = round3((lo1 + lo2) / 2);
    const inlineMax = round3((hi1 + hi2) / 2);
    const template = line
      .replace(dualInlineBothRe, '# to #')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      rawLine,
      cleanedLine: line,
      sectionHint,
      hasNumericRoll: true,
      isDualRange: true,
      rolledValue: avg,
      rolledPair: [v1, v2],
      rolledDisplay: `${formatCompact(v1)}–${formatCompact(v2)} (avg ${formatCompact(avg)})`,
      inlineMin,
      inlineMax,
      inlineRawRanges: [
        [lo1, hi1],
        [lo2, hi2],
      ],
      normalizedTemplate: template,
      signAgnosticKey: normalizeSignAgnosticKey(template),
      isNegatedWordFlipCandidate: false,
    };
  }

  // Dual-range with only right inline range: `Adds 10 to 33(31-37) ...`
  const dualInlineRightRe = new RegExp(
    `\\b(${NUM_RE})\\s+to\\s+(${NUM_RE})\\(${RANGE_INNER_RE}\\)`,
    'i'
  );
  const dualInlineRight = line.match(dualInlineRightRe);
  if (dualInlineRight && /\badds\b/i.test(line)) {
    const v1 = Number(dualInlineRight[1]);
    const v2 = Number(dualInlineRight[2]);
    const a2 = Number(dualInlineRight[3]);
    const b2 = Number(dualInlineRight[4]);
    const lo2 = Math.min(a2, b2);
    const hi2 = Math.max(a2, b2);
    const avg = round3((v1 + v2) / 2);
    const template = line.replace(dualInlineRightRe, '# to #').replace(/\s+/g, ' ').trim();
    return {
      rawLine,
      cleanedLine: line,
      sectionHint,
      hasNumericRoll: true,
      isDualRange: true,
      rolledValue: avg,
      rolledPair: [v1, v2],
      rolledDisplay: `${formatCompact(v1)}–${formatCompact(v2)} (avg ${formatCompact(avg)})`,
      inlineMin: round3((v1 + lo2) / 2),
      inlineMax: round3((v1 + hi2) / 2),
      inlineRawRanges: [
        [v1, v1],
        [lo2, hi2],
      ],
      normalizedTemplate: template,
      signAgnosticKey: normalizeSignAgnosticKey(template),
      isNegatedWordFlipCandidate: false,
    };
  }

  // Dual-range with only left inline range: `Adds 23(19-23) to 35 ...`
  const dualInlineLeftRe = new RegExp(
    `(${NUM_RE})\\(${RANGE_INNER_RE}\\)\\s+to\\s+(${NUM_RE})\\b`,
    'i'
  );
  const dualInlineLeft = line.match(dualInlineLeftRe);
  if (dualInlineLeft && /\badds\b/i.test(line)) {
    const v1 = Number(dualInlineLeft[1]);
    const a1 = Number(dualInlineLeft[2]);
    const b1 = Number(dualInlineLeft[3]);
    const v2 = Number(dualInlineLeft[4]);
    const lo1 = Math.min(a1, b1);
    const hi1 = Math.max(a1, b1);
    const avg = round3((v1 + v2) / 2);
    const template = line.replace(dualInlineLeftRe, '# to #').replace(/\s+/g, ' ').trim();
    return {
      rawLine,
      cleanedLine: line,
      sectionHint,
      hasNumericRoll: true,
      isDualRange: true,
      rolledValue: avg,
      rolledPair: [v1, v2],
      rolledDisplay: `${formatCompact(v1)}–${formatCompact(v2)} (avg ${formatCompact(avg)})`,
      inlineMin: round3((lo1 + v2) / 2),
      inlineMax: round3((hi1 + v2) / 2),
      inlineRawRanges: [
        [lo1, hi1],
        [v2, v2],
      ],
      normalizedTemplate: template,
      signAgnosticKey: normalizeSignAgnosticKey(template),
      isNegatedWordFlipCandidate: false,
    };
  }

  // 2. Dual-range WITHOUT inline ranges (Ctrl+C or Format C PoE 2 Trade text):
  //    e.g. `Adds 21 to 36 Chaos Damage to Attacks`
  const dualPlainRe = new RegExp(`\\b(${NUM_RE})\\s+to\\s+(${NUM_RE})\\b`, 'i');
  const dualPlain = line.match(dualPlainRe);
  if (dualPlain && /\badds\b/i.test(line)) {
    const v1 = Number(dualPlain[1]);
    const v2 = Number(dualPlain[2]);
    const avg = round3((v1 + v2) / 2);
    const template = line.replace(dualPlainRe, '# to #').replace(/\s+/g, ' ').trim();
    return {
      rawLine,
      cleanedLine: line,
      sectionHint,
      hasNumericRoll: true,
      isDualRange: true,
      rolledValue: avg,
      rolledPair: [v1, v2],
      rolledDisplay: `${formatCompact(v1)}–${formatCompact(v2)} (avg ${formatCompact(avg)})`,
      normalizedTemplate: template,
      signAgnosticKey: normalizeSignAgnosticKey(template),
      isNegatedWordFlipCandidate: false,
    };
  }

  // 3. Single value WITH inline Ctrl+Alt+C range:
  //    e.g. `271(200-300)% increased Evasion Rating`, `+18(13-23) to Dexterity`, `-15(-40-40)% to Fire Resistance`
  const singleInlineRe = new RegExp(`([+-]?\\d+(?:\\.\\d+)?)\\(${RANGE_INNER_RE}\\)`, 'i');
  const singleInline = line.match(singleInlineRe);
  if (singleInline) {
    const rawNumToken = singleInline[1];
    const rolledValue = Number(rawNumToken);
    const a = Number(singleInline[2]);
    const b = Number(singleInline[3]);
    const inlineMin = Math.min(a, b);
    const inlineMax = Math.max(a, b);
    const hadPlus = rawNumToken.startsWith('+');
    const hadMinus = rawNumToken.startsWith('-');
    let template = line
      .replace(singleInlineRe, hadPlus || (hadMinus && inlineMax >= 0) ? '+#' : '#')
      .replace(/\s+/g, ' ')
      .trim();
    if (inlineMin < 0 && /^#(?:%|\b)\s+to\b/i.test(template)) {
      template = `+${template}`;
    }
    const unit = line.slice((singleInline.index ?? 0) + singleInline[0].length).startsWith('%')
      ? '%'
      : '';
    const signPrefix = hadPlus && rolledValue > 0 ? '+' : '';
    return {
      rawLine,
      cleanedLine: line,
      sectionHint,
      hasNumericRoll: true,
      isDualRange: false,
      rolledValue,
      rolledDisplay: `${signPrefix}${formatCompact(rolledValue)}${unit}`,
      inlineMin,
      inlineMax,
      normalizedTemplate: template,
      signAgnosticKey: normalizeSignAgnosticKey(template),
      isNegatedWordFlipCandidate: /\breduced\b/i.test(template),
    };
  }

  // 4. Single plain numeric value (Ctrl+C or Format C Trade text):
  //    e.g. `271% increased Evasion Rating`, `+18 to Dexterity`, `-15% to Fire Resistance`
  const singlePlainRe = /([+-]?\d+(?:\.\d+)?)/;
  const singlePlain = line.match(singlePlainRe);
  if (singlePlain) {
    const rawNumToken = singlePlain[1];
    const rolledValue = Number(rawNumToken);
    const hadPlus = rawNumToken.startsWith('+');
    const hadMinus = rawNumToken.startsWith('-');
    let template = line
      .replace(singlePlainRe, hadPlus ? '+#' : '#')
      .replace(/\s+/g, ' ')
      .trim();
    if (hadMinus && /^#(?:%|\b)\s+to\b/i.test(template)) {
      template = `+${template}`;
    }
    const unit = line.slice((singlePlain.index ?? 0) + singlePlain[0].length).startsWith('%')
      ? '%'
      : '';
    const signPrefix = hadPlus && rolledValue > 0 ? '+' : '';
    return {
      rawLine,
      cleanedLine: line,
      sectionHint,
      hasNumericRoll: true,
      isDualRange: false,
      rolledValue,
      rolledDisplay: `${signPrefix}${formatCompact(rolledValue)}${unit}`,
      normalizedTemplate: template,
      signAgnosticKey: normalizeSignAgnosticKey(template),
      isNegatedWordFlipCandidate: /\breduced\b/i.test(template),
    };
  }

  return {
    rawLine,
    cleanedLine: line,
    sectionHint,
    hasNumericRoll: false,
    isDualRange: false,
    rolledDisplay: '—',
    normalizedTemplate: line,
    signAgnosticKey: normalizeSignAgnosticKey(line),
    isNegatedWordFlipCandidate: false,
  };
}

function resolveCategoryFromItemClass(itemClass: string): {
  categoryId: string;
  categoryLabel: string;
} | null {
  const key = itemClass.trim().toLowerCase();
  const catId = ITEM_CLASS_TO_CATEGORY_ID[key];
  if (!catId) return null;
  const catMeta = POE2_CATEGORIES.find((c) => c.id === catId);
  return {
    categoryId: catId,
    categoryLabel: catMeta?.label ?? itemClass.trim(),
  };
}

function matchVaalImplicitMod(
  extracted: ExtractedRolledLine,
  vaalMods: ModDefinition[]
): ModDefinition | undefined {
  if (vaalMods.length === 0) return undefined;
  const targetKey = extracted.signAgnosticKey;
  for (const mod of vaalMods) {
    const modKey = normalizeSignAgnosticKey(mod.text);
    if (modKey === targetKey) return mod;
  }
  return undefined;
}

/**
 * Checks whether a single line in raw Trade text or in-game paste is pure header/property/trade noise.
 */
function isNoiseLine(
  line: string,
  uniqueNameKey: string,
  baseTypeKey: string
): { isNoise: boolean; note?: string } {
  const trimmed = line.trim();
  if (!trimmed || trimmed === '--------') return { isNoise: true };

  // Curly-brace Ctrl+Alt+C descriptor headers: `{ Unique Modifier — Evasion }`
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return { isNoise: true, note: 'Modifier descriptor header' };
  }

  const lowerKey = normalizeUniqueNameKey(trimmed);
  if (lowerKey === uniqueNameKey || lowerKey === baseTypeKey) {
    return { isNoise: true, note: 'Item name / base header' };
  }

  if (CATEGORY_LABELS_LOWER.has(lowerKey)) {
    return { isNoise: true, note: 'Item class label' };
  }

  if (TRADE_NOISE_PREFIX_RE.test(trimmed)) {
    return { isNoise: true, note: 'Item property / requirement line' };
  }

  if (TRADE_TRAILING_SUMMARY_RE.test(trimmed)) {
    return { isNoise: true, note: 'PoE 2 Trade summary stat chip' };
  }

  if (TRADE_STANDALONE_NOISE_RE.test(trimmed)) {
    return { isNoise: true, note: 'Trade / listing metadata' };
  }

  // Price / seller / trade UI copy lines like `10× Divine Orb`, `Exact Price:`
  if (/^(?:Exact\s+Price|Negotiable\s+Price|Asking\s+Price|Buyout|IGN)\s*:/i.test(trimmed)) {
    return { isNoise: true, note: 'Trade listing metadata' };
  }

  return { isNoise: false };
}

/**
 * Selects the best-matching 1-based variant of a multi-variant PoB2 UniqueItemRecord
 * against the extracted clipboard lines (ties broken in favor of `unique.defaultVariant`).
 */
function selectBestUniqueVariant(
  unique: UniqueItemRecord,
  extractedLines: ExtractedRolledLine[]
): number {
  if (unique.variants.length <= 1) {
    return unique.defaultVariant || 1;
  }

  const pastedKeys = new Set(extractedLines.map((l) => l.signAgnosticKey));
  let bestVariant = unique.defaultVariant;
  let bestScore = -1;

  for (let v = 1; v <= unique.variants.length; v++) {
    const active = getActiveUniqueLines(unique, v);
    const allLines = [...active.rollableImplicits, ...active.rollableExplicits, ...active.fixedLines];
    let score = 0;
    for (const line of allLines) {
      const k = normalizeSignAgnosticKey(line.normalizedTemplate);
      if (pastedKeys.has(k)) {
        score += line.isFixed ? 1 : 3;
      }
    }
    if (score > bestScore || (score === bestScore && v === unique.defaultVariant)) {
      bestScore = score;
      bestVariant = v;
    }
  }

  return bestVariant;
}

export interface ParsePastedUniqueInput {
  rawText: string;
  database: ModDatabase;
  uniqueNameIndex: Map<string, UniqueItemRecord>;
  manualMappings: ManualStatMappings;
  statLookupIndex?: StatLookupIndex;
}

/**
 * Parses In-Game `Ctrl+C`, In-Game `Ctrl+Alt+C`, Raw PoE 2 Trade Website text (Format C),
 * or Day-1 New-League Uniques not yet in PoB2 DB.
 */
export function parsePastedUniqueItem(input: ParsePastedUniqueInput): ParsedPastedUniqueItem {
  const { rawText, database, uniqueNameIndex, manualMappings } = input;
  const emptyResult: ParsedPastedUniqueItem = {
    isUnique: false,
    source: 'ingame',
    unique: null,
    matchedVariant: 1,
    itemName: '',
    baseType: '',
    categoryId: '',
    categoryLabel: '',
    itemLevel: null,
    quality: null,
    sockets: 0,
    isCorrupted: false,
    isDay1Synthetic: false,
    missingInlineRangesWarning: false,
    matchedStats: [],
    fixedLines: [],
    detectedVaalImplicits: [],
    ignoredLines: [],
  };

  if (!rawText || typeof rawText !== 'string') return emptyResult;
  const trimmed = rawText.trim();
  if (!trimmed) return emptyResult;

  if (!looksLikePoe2UniqueText(trimmed, uniqueNameIndex)) {
    return emptyResult;
  }

  const statIndex = input.statLookupIndex ?? buildStatLookupIndex(database.tradeStats);
  const allRawLines = trimmed.split(/\r?\n/).map((l) => l.trim());
  const nonEmptyLines = allRawLines.filter((l) => l.length > 0);

  const hasRarityUnique = /^Rarity\s*:\s*Unique\b/im.test(trimmed);

  let itemClassRaw = '';
  let itemName = '';
  let baseType = '';
  let dbUnique: UniqueItemRecord | null = null;
  let source: UniquePasteSource = 'ingame';

  // Extract metadata across full text
  let itemLevel: number | null = null;
  let quality: number | null = null;
  let sockets = 0;
  let isCorrupted = false;

  for (const line of nonEmptyLines) {
    if (/^Item\s+Class\s*:\s*(.+)$/i.test(line)) {
      itemClassRaw = line.replace(/^Item\s+Class\s*:\s*/i, '').trim();
    } else if (/^Item\s+Level\s*:\s*(\d+)/i.test(line)) {
      const m = line.match(/^Item\s+Level\s*:\s*(\d+)/i);
      if (m) itemLevel = Number(m[1]);
    } else if (/^Quality\s*:\s*\+?(\d+)%/i.test(line)) {
      const m = line.match(/^Quality\s*:\s*\+?(\d+)%/i);
      if (m) quality = Number(m[1]);
    } else if (/^Sockets\s*:\s*(.+)$/i.test(line)) {
      const m = line.match(/^Sockets\s*:\s*(.+)$/i);
      if (m) {
        const tokens = m[1].trim().split(/[\s-]+/).filter((t) => /^[SRGBWA]$/i.test(t));
        sockets = tokens.length;
      }
    } else if (/^Corrupted$/i.test(line)) {
      isCorrupted = true;
    }
  }

  if (hasRarityUnique) {
    // Format A / B: In-Game Ctrl+C / Ctrl+Alt+C
    const blocks = trimmed
      .split(/\r?\n-{4,}\r?\n/)
      .map((b) => b.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0));
    const headerBlock = blocks[0] ?? nonEmptyLines.slice(0, 5);
    const rarityIdx = headerBlock.findIndex((l) => /^Rarity\s*:\s*Unique\b/i.test(l));
    if (rarityIdx >= 0) {
      itemName = headerBlock[rarityIdx + 1] ?? '';
      baseType = headerBlock[rarityIdx + 2] ?? '';
    }
    if (itemName) {
      dbUnique = uniqueNameIndex.get(normalizeUniqueNameKey(itemName)) ?? null;
    }
    source = dbUnique ? 'ingame' : 'day1_fallback';
  } else {
    // Format C: Raw PoE 2 Trade Website text
    for (let i = 0; i < Math.min(4, nonEmptyLines.length); i++) {
      const found = uniqueNameIndex.get(normalizeUniqueNameKey(nonEmptyLines[i]));
      if (found) {
        dbUnique = found;
        itemName = found.name;
        baseType = found.baseType;
        source = 'trade_text';
        break;
      }
    }
  }

  if (!itemName) {
    return {
      ...emptyResult,
      isUnique: true,
      errorMessage: 'Detected a Unique item header, but could not determine the Unique item name.',
    };
  }

  // Resolve category for Day-1 fallback or DB unique
  const baseTypeMap = buildBaseTypeCategoryMap(database.basesByCategory);
  let categoryId = dbUnique?.categoryId ?? '';
  let categoryLabel = dbUnique?.categoryLabel ?? '';
  if (!categoryId) {
    const byClass = itemClassRaw ? resolveCategoryFromItemClass(itemClassRaw) : null;
    if (byClass) {
      categoryId = byClass.categoryId;
      categoryLabel = byClass.categoryLabel;
    } else {
      const byBase = resolveUniqueCategory(baseType, 'clipboard-day1', baseTypeMap);
      categoryId = byBase.categoryId;
      categoryLabel = byBase.categoryLabel;
    }
  }

  const categoryMods = database.modsByCategory[categoryId] ?? [];
  const categoryBaseModLookup = buildCategoryBaseModLookup(categoryMods);
  const categoryVaalMods = categoryMods.filter((m) => m.pool === 'corrupted');

  // Collect candidate stat lines, filtering out header, noise, runes, Grants Skill, and flavor text
  const uniqueNameKey = normalizeUniqueNameKey(itemName);
  const baseTypeKey = normalizeUniqueNameKey(baseType);

  const ignoredLines: UniqueIgnoredLine[] = [];
  const detectedVaalImplicits: DetectedUniqueVaalImplicit[] = [];
  const extractedCandidateLines: ExtractedRolledLine[] = [];

  // For in-game pastes with `--------`, split blocks so we can cleanly skip header block & pure flavor text block
  const blocksToScan: string[][] = hasRarityUnique
    ? trimmed
        .split(/\r?\n-{4,}\r?\n/)
        .slice(1) // skip header block (Item Class / Rarity / Name / Base)
        .map((b) => b.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0))
    : [nonEmptyLines];

  let seenStatBlock = false;

  for (const block of blocksToScan) {
    if (block.length === 0) continue;

    // Skip single-word `Corrupted` block
    if (block.length === 1 && /^Corrupted$/i.test(block[0])) continue;

    // For in-game blocks after the first `--------`, detect pure property blocks (Armour/Evasion/Requires/Item Level)
    // and poetic flavor-text blocks (prose after the explicit mod block with no digits/tags and ending with sentence punctuation)
    if (hasRarityUnique) {
      const allPropOrNoise = block.every(
        (l) => isNoiseLine(l, uniqueNameKey, baseTypeKey).isNoise || /^Corrupted$/i.test(l)
      );
      if (allPropOrNoise) continue;

      if (seenStatBlock) {
        const hasAnyDigitOrTag = block.some(
          (l) => /\d/.test(l) || /^\{.*\}$/.test(l) || /\((?:implicit|enchant|rune|fractured)\)/i.test(l)
        );
        const endsLikeProse = block.some((l) => /[.!?"”]$/.test(l));
        if (!hasAnyDigitOrTag && endsLikeProse) {
          continue;
        }
      }
    }

    let blockHadStatLine = false;

    for (const rawLine of block) {
      if (/^Corrupted$/i.test(rawLine)) continue;

      const noiseCheck = isNoiseLine(rawLine, uniqueNameKey, baseTypeKey);
      if (noiseCheck.isNoise) continue;

      if (isBondedModLine(rawLine)) {
        ignoredLines.push({
          rawText: rawLine,
          reason: 'bonded',
          note: 'Bonded rune bonus (conditional, ignored)',
        });
        continue;
      }

      if (/\(rune\)\s*$/i.test(rawLine)) {
        ignoredLines.push({
          rawText: rawLine,
          reason: 'rune',
          note: 'Socketed rune stat (ignored for Unique roll evaluation)',
        });
        continue;
      }

      if (/(?:[—–-]|\s)\s*Unscalable\s+Value\b/i.test(rawLine)) {
        ignoredLines.push({
          rawText: rawLine,
          reason: 'fixed',
          note: 'Unscalable fixed value',
        });
        blockHadStatLine = true;
        continue;
      }

      const extracted = extractRolledUniqueStatLine(rawLine);

      // Capture `(enchant)` / Vaal implicit lines separately
      if (extracted.sectionHint === 'enchant') {
        const matchedVaal = matchVaalImplicitMod(extracted, categoryVaalMods);
        detectedVaalImplicits.push({
          rawText: extracted.cleanedLine,
          rolledValue: extracted.rolledValue,
          matchedMod: matchedVaal,
        });
        continue;
      }

      extractedCandidateLines.push(extracted);
      blockHadStatLine = true;
    }

    if (blockHadStatLine) {
      seenStatBlock = true;
    }
  }

  // === CASE 1: Matched PoB2 Database Unique (Format A/B In-Game OR Format C Trade Text) ===
  if (dbUnique) {
    const matchedVariant = selectBestUniqueVariant(dbUnique, extractedCandidateLines);
    const activeLines = getActiveUniqueLines(dbUnique, matchedVariant);
    const resolvedTradeByLineId = new Map<string, ResolvedUniqueStatTradeResult>();
    for (const statLine of [...activeLines.rollableImplicits, ...activeLines.rollableExplicits]) {
      resolvedTradeByLineId.set(
        statLine.id,
        resolveUniqueStatTradeId(
          statLine,
          dbUnique.categoryId,
          categoryBaseModLookup,
          statIndex,
          manualMappings
        )
      );
    }
    const dedupedImplicits = deduplicateUniqueLinesByTradeId(
      activeLines.rollableImplicits,
      resolvedTradeByLineId
    );
    const dedupedExplicits = deduplicateUniqueLinesByTradeId(
      activeLines.rollableExplicits,
      resolvedTradeByLineId
    );
    const rollableLines = [...dedupedImplicits, ...dedupedExplicits];

    const fixedKeySet = new Set(
      activeLines.fixedLines.map((l) => normalizeSignAgnosticKey(l.normalizedTemplate))
    );
    const fixedRawLowerSet = new Set(
      activeLines.fixedLines.map((l) => l.rawText.trim().toLowerCase())
    );

    // Build lookup bucket from candidate lines by signAgnosticKey
    const usedLineIndices = new Set<number>();

    const findMatchingCandidate = (statLine: UniqueStatLine): {
      idx: number;
      line: ExtractedRolledLine;
      invertSign: boolean;
    } | null => {
      const targetKey = normalizeSignAgnosticKey(statLine.normalizedTemplate);

      // 1. Exact sign-agnostic template match (prefer matching section when implicit vs explicit)
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < extractedCandidateLines.length; i++) {
          if (usedLineIndices.has(i)) continue;
          const cand = extractedCandidateLines[i];
          if (!cand.hasNumericRoll) continue;
          if (pass === 0 && statLine.section === 'implicit' && cand.sectionHint !== 'implicit') {
            continue;
          }
          if (cand.signAgnosticKey === targetKey) {
            return { idx: i, line: cand, invertSign: false };
          }
        }
      }

      // 2. Word-flip match for signed negative rolls where PoE 2 renders `increased` as `reduced`
      //    e.g. PoB2 `(-20-20)% increased X` rendered in-game as `12% reduced X` (value = -12)
      if (statLine.min !== undefined && statLine.min < 0 && /\bincreased\b/i.test(targetKey)) {
        const reducedKey = targetKey.replace(/\bincreased\b/i, 'reduced');
        for (let i = 0; i < extractedCandidateLines.length; i++) {
          if (usedLineIndices.has(i)) continue;
          const cand = extractedCandidateLines[i];
          if (!cand.hasNumericRoll) continue;
          if (cand.signAgnosticKey === reducedKey) {
            return { idx: i, line: cand, invertSign: true };
          }
        }
      }

      return null;
    };

    const matchedStats: ParsedUniqueStatMatch[] = rollableLines.map((statLine) => {
      const found = findMatchingCandidate(statLine);
      const tradeStat =
        resolvedTradeByLineId.get(statLine.id) ??
        resolveUniqueStatTradeId(
          statLine,
          dbUnique!.categoryId,
          categoryBaseModLookup,
          statIndex,
          manualMappings
        );

      const fallbackMin = statLine.min ?? 0;
      const fallbackMax = statLine.max ?? 0;

      if (!found) {
        return {
          statLine,
          matched: false,
          rolledDisplay: '—',
          min: fallbackMin,
          max: fallbackMax,
          rawRanges: statLine.rawRanges,
          isInlineRange: false,
          tradeStat,
        };
      }

      usedLineIndices.add(found.idx);
      const cand = found.line;
      const hasValidInline =
        cand.inlineMin !== undefined &&
        cand.inlineMax !== undefined &&
        cand.inlineMax > cand.inlineMin;

      const effectiveMin = hasValidInline ? cand.inlineMin! : fallbackMin;
      const effectiveMax = hasValidInline ? cand.inlineMax! : fallbackMax;
      const effectiveRawRanges = hasValidInline && cand.inlineRawRanges
        ? cand.inlineRawRanges
        : statLine.rawRanges;

      const rawVal = cand.rolledValue;
      const effectiveVal =
        rawVal !== undefined ? (found.invertSign ? -Math.abs(rawVal) : rawVal) : undefined;
      const effectiveDisplay =
        found.invertSign && effectiveVal !== undefined
          ? `${formatCompact(effectiveVal)}${cand.rolledDisplay.endsWith('%') ? '%' : ''}`
          : cand.rolledDisplay;

      return {
        statLine,
        matched: true,
        rawLine: cand.rawLine,
        rolledValue: effectiveVal,
        rolledPair: cand.rolledPair,
        rolledDisplay: effectiveDisplay,
        min: effectiveMin,
        max: effectiveMax,
        rawRanges: effectiveRawRanges,
        isInlineRange: hasValidInline,
        tradeStat,
      };
    });

    // Inspect remaining unused lines: classify as Vaal implicit (for Format C without `(enchant)` tag), fixed stat, or unmatched
    for (let i = 0; i < extractedCandidateLines.length; i++) {
      if (usedLineIndices.has(i)) continue;
      const cand = extractedCandidateLines[i];
      if (
        fixedKeySet.has(cand.signAgnosticKey) ||
        fixedRawLowerSet.has(cand.cleanedLine.toLowerCase())
      ) {
        continue;
      }
      // In Format C raw Trade text, Vaal Implicits don't carry `(enchant)` — check if it matches a category Vaal implicit!
      const matchedVaal = matchVaalImplicitMod(cand, categoryVaalMods);
      if (matchedVaal) {
        detectedVaalImplicits.push({
          rawText: cand.cleanedLine,
          rolledValue: cand.rolledValue,
          matchedMod: matchedVaal,
        });
        continue;
      }
      if (isGrantsSkillStatTemplate(cand.cleanedLine)) {
        ignoredLines.push({
          rawText: cand.rawLine,
          reason: 'fixed',
          note: 'Fixed granted skill (not a rollable stat on this Unique)',
        });
        continue;
      }
      // Ignore pure flavor text lines (no numbers & no stat keywords)
      if (!cand.hasNumericRoll && !hasRarityUnique) {
        ignoredLines.push({
          rawText: cand.rawLine,
          reason: 'noise',
          note: 'Unmatched non-numeric line',
        });
      } else if (cand.hasNumericRoll) {
        ignoredLines.push({
          rawText: cand.rawLine,
          reason: 'unmatched',
          note: 'Did not match a rollable stat on this Unique variant',
        });
      }
    }

    const uniqueEquipStats = extractEquipmentHolisticStatsFromRawText(
      rawText,
      dbUnique.categoryId,
      database.categories
    );

    return {
      isUnique: true,
      source,
      unique: dbUnique,
      matchedVariant,
      itemName: dbUnique.name,
      baseType: getActiveUniqueBaseType(dbUnique, matchedVariant),
      categoryId: dbUnique.categoryId,
      categoryLabel: dbUnique.categoryLabel,
      itemLevel,
      quality,
      sockets: sockets || uniqueEquipStats.sockets,
      isCorrupted,
      isDay1Synthetic: false,
      missingInlineRangesWarning: false,
      matchedStats,
      fixedLines: activeLines.fixedLines,
      detectedVaalImplicits,
      ignoredLines,
      holisticStats: uniqueEquipStats.holisticStats,
    };
  }

  // === CASE 2: Day-1 New-League Fallback (Rarity: Unique NOT in PoB2 Database) ===
  const syntheticLines: UniqueStatLine[] = [];
  const matchedStats: ParsedUniqueStatMatch[] = [];
  const fixedLines: UniqueStatLine[] = [];
  let hasAnyNumericLineWithoutInlineRange = false;
  let lineOrdinal = 0;

  for (const cand of extractedCandidateLines) {
    const section: 'implicit' | 'explicit' =
      cand.sectionHint === 'implicit' ? 'implicit' : 'explicit';

    const hasInlineRange =
      cand.inlineMin !== undefined &&
      cand.inlineMax !== undefined &&
      cand.inlineMax > cand.inlineMin;

    if (hasInlineRange && cand.rolledValue !== undefined) {
      const min = cand.inlineMin!;
      const max = cand.inlineMax!;
      const rawTextRange = cand.isDualRange && cand.inlineRawRanges
        ? cand.normalizedTemplate.replace(
            '# to #',
            `(${cand.inlineRawRanges[0][0]}-${cand.inlineRawRanges[0][1]}) to (${cand.inlineRawRanges[1][0]}-${cand.inlineRawRanges[1][1]})`
          )
        : cand.normalizedTemplate.replace(/#/, `(${min}-${max})`);

      const isGrantsSkill = isGrantsSkillStatTemplate(cand.normalizedTemplate);
      const statLine: UniqueStatLine = {
        id: `${section === 'implicit' ? 'imp' : 'exp'}::${lineOrdinal}::${cand.normalizedTemplate.toLowerCase()}`,
        rawText: rawTextRange,
        normalizedTemplate: cand.normalizedTemplate,
        section,
        isFixed: false,
        ...(isGrantsSkill ? { ilvlScaled: true } : {}),
        isDualRange: cand.isDualRange,
        min,
        max,
        ...(cand.inlineRawRanges ? { rawRanges: cand.inlineRawRanges } : {}),
        defaultDirection: detectUniqueStatDefaultDirection(rawTextRange, false),
      };
      lineOrdinal += 1;
      syntheticLines.push(statLine);

      const tradeStat = resolveUniqueStatTradeId(
        statLine,
        categoryId,
        categoryBaseModLookup,
        statIndex,
        manualMappings
      );

      matchedStats.push({
        statLine,
        matched: true,
        rawLine: cand.rawLine,
        rolledValue: cand.rolledValue,
        rolledPair: cand.rolledPair,
        rolledDisplay: cand.rolledDisplay,
        min,
        max,
        rawRanges: cand.inlineRawRanges,
        isInlineRange: true,
        tradeStat,
      });
    } else if (cand.hasNumericRoll) {
      hasAnyNumericLineWithoutInlineRange = true;
      const fixedLine: UniqueStatLine = {
        id: `exp::${lineOrdinal}::${cand.normalizedTemplate.toLowerCase()}`,
        rawText: formatFixedUniqueLineDisplay(cand.cleanedLine),
        normalizedTemplate: cand.normalizedTemplate,
        section,
        isFixed: true,
        isDualRange: cand.isDualRange,
        defaultDirection: 'up',
      };
      lineOrdinal += 1;
      syntheticLines.push(fixedLine);
      fixedLines.push(fixedLine);
    } else {
      // Check if it looks like a real fixed mod (short mechanical line) vs multi-word flavor quote
      if (cand.cleanedLine.length <= 72 && !/["“”]/.test(cand.cleanedLine)) {
        const fixedLine: UniqueStatLine = {
          id: `exp::${lineOrdinal}::${cand.cleanedLine.toLowerCase()}`,
          rawText: cand.cleanedLine,
          normalizedTemplate: cand.cleanedLine,
          section,
          isFixed: true,
          isDualRange: false,
          defaultDirection: 'up',
        };
        lineOrdinal += 1;
        syntheticLines.push(fixedLine);
        fixedLines.push(fixedLine);
      }
    }
  }

  const syntheticUnique: UniqueItemRecord = {
    id: makeUniqueItemId(itemName, baseType || categoryLabel || 'Unique'),
    name: itemName,
    baseType: baseType || 'Unique Base',
    categoryId,
    categoryLabel,
    sourceFile: 'clipboard-day1',
    variants: [],
    defaultVariant: 1,
    lines: syntheticLines,
  };

  const day1EquipStats = extractEquipmentHolisticStatsFromRawText(
    rawText,
    syntheticUnique.categoryId,
    database.categories
  );

  return {
    isUnique: true,
    source: 'day1_fallback',
    unique: syntheticUnique,
    matchedVariant: 1,
    itemName: syntheticUnique.name,
    baseType: syntheticUnique.baseType,
    categoryId: syntheticUnique.categoryId,
    categoryLabel: syntheticUnique.categoryLabel,
    itemLevel,
    quality,
    sockets: sockets || day1EquipStats.sockets,
    isCorrupted,
    isDay1Synthetic: true,
    missingInlineRangesWarning: matchedStats.length === 0 && hasAnyNumericLineWithoutInlineRange,
    matchedStats,
    fixedLines,
    detectedVaalImplicits,
    ignoredLines,
    holisticStats: day1EquipStats.holisticStats,
  };
}

/**
 * Exact per-stat Unique Roll Perfection %:
 *  - `'up'`:   `((val - min) / (max - min)) * 100`
 *  - `'down'`: `((max - val) / (max - min)) * 100`
 * Intentionally unclamped so Sanctified / legacy over-rolls (>100% or <0%) show honestly.
 */
export function calculateUniqueStatPerfectionPct(
  rolledValue: number,
  min: number,
  max: number,
  direction: UniqueRollDirection
): number {
  const delta = max - min;
  if (!(delta > 0)) return 100;
  const raw =
    direction === 'down'
      ? ((max - rolledValue) / delta) * 100
      : ((rolledValue - min) / delta) * 100;
  return round1(raw);
}

export interface EvaluatePastedUniqueInput {
  parsed: ParsedPastedUniqueItem;
  activeItemMode: AppItemMode;
  activeUnique: UniqueItemRecord | null;
  activeSelectedStats: SelectedUniqueStatConfig[];
  activeDeltaCalc: UniqueDeltaCalculationResult | null;
}

/**
 * Evaluates a parsed Unique item either against the active Unique Mode setup (when on the same Unique)
 * or as a standalone full unweighted Unique Roll Perfection benchmark (when in Rare mode or on a different Unique).
 */
export function evaluatePastedUnique(
  input: EvaluatePastedUniqueInput
): UniqueEvaluationResult {
  const { parsed, activeItemMode, activeUnique, activeSelectedStats, activeDeltaCalc } = input;

  const matchesActiveSetup = Boolean(
    activeItemMode === 'unique' &&
      activeUnique &&
      parsed.unique &&
      normalizeUniqueNameKey(activeUnique.name) === normalizeUniqueNameKey(parsed.unique.name)
  );

  const isVariableModPool = Boolean(parsed.unique?.variableModPool);

  const selectedMap = new Map<string, SelectedUniqueStatConfig>();
  if (matchesActiveSetup) {
    for (const sel of activeSelectedStats) {
      selectedMap.set(sel.statLineId, sel);
    }
  }

  let weightedPctNum = 0;
  let weightedPctDen = 0;
  let tradeWeightedScore = 0;
  let matchedStatCount = 0;
  let weightedActiveCount = 0;
  let failedReqCount = 0;

  const allEvaluatedRows: EvaluatedUniqueStatRow[] = parsed.matchedStats.map((match) => {
    const statLine = match.statLine;
    const sel = matchesActiveSetup ? selectedMap.get(statLine.id) : undefined;
    const excluded = matchesActiveSetup && isVariableModPool ? Boolean(sel?.excluded) : false;
    const isChecked = matchesActiveSetup ? Boolean(sel) : isVariableModPool ? match.matched : true;
    const multiplier = matchesActiveSetup
      ? sel && !excluded
        ? Number.isFinite(sel.multiplier) && sel.multiplier >= 0
          ? sel.multiplier
          : 0
        : 0
      : isVariableModPool
        ? match.matched
          ? 1
          : 0
        : 1;
    const direction: UniqueRollDirection = matchesActiveSetup
      ? sel?.direction ?? statLine.defaultDirection
      : statLine.defaultDirection;
    const required = matchesActiveSetup && !excluded ? Boolean(sel?.required) : false;
    const reqValue = matchesActiveSetup && !excluded ? (sel?.reqValue ?? '') : '';

    let statPerfectionPct: number | null = null;
    if (match.matched && match.rolledValue !== undefined) {
      matchedStatCount += 1;
      if (isVariableModPool) {
        const denom = Math.abs(match.max || 1);
        statPerfectionPct =
          match.min === match.max
            ? 100
            : round1((match.rolledValue / denom) * 100);
      } else {
        statPerfectionPct = calculateUniqueStatPerfectionPct(
          match.rolledValue,
          match.min,
          match.max,
          direction
        );
      }
    }

    let reqStatus: 'none' | 'pass' | 'fail' = 'none';
    if (excluded) {
      if (match.matched) {
        reqStatus = 'fail';
        failedReqCount += 1;
      } else {
        reqStatus = 'pass';
      }
    } else if (required) {
      if (!match.matched || match.rolledValue === undefined) {
        reqStatus = 'fail';
        failedReqCount += 1;
      } else {
        const trimmedReq = reqValue.trim();
        const parsedReq = trimmedReq !== '' ? Number(trimmedReq) : NaN;
        if (!Number.isFinite(parsedReq)) {
          reqStatus = 'pass';
        } else {
          const passes =
            direction === 'down'
              ? match.rolledValue <= parsedReq + 1e-6
              : match.rolledValue >= parsedReq - 1e-6;
          reqStatus = passes ? 'pass' : 'fail';
          if (!passes) failedReqCount += 1;
        }
      }
    }

    const computedWeight = matchesActiveSetup
      ? activeDeltaCalc?.perStatWeightById.get(statLine.id)
      : undefined;
    const roundedWeight =
      matchesActiveSetup && isChecked && !excluded && multiplier > 0 && computedWeight
        ? computedWeight.roundedWeight
        : null;

    let tradePoints = 0;
    if (
      matchesActiveSetup &&
      isChecked &&
      !excluded &&
      multiplier > 0 &&
      roundedWeight !== null &&
      match.matched &&
      match.rolledValue !== undefined
    ) {
      tradePoints = round3(roundedWeight * match.rolledValue);
      tradeWeightedScore += tradePoints;
    }

    if (isChecked && !excluded && multiplier > 0 && statPerfectionPct !== null) {
      weightedPctNum += multiplier * statPerfectionPct;
      weightedPctDen += multiplier;
      weightedActiveCount += 1;
    }

    return {
      statLine,
      match,
      isChecked,
      multiplier,
      direction,
      required,
      ...(excluded ? { excluded: true } : {}),
      reqValue,
      reqStatus,
      statPerfectionPct,
      roundedWeight,
      tradePoints: round1(tradePoints),
    };
  });

  // For Variable-Mod-Pool Uniques (e.g. Heart of the Well), show only matched rolled lines
  // plus any active selected/required/excluded preset lines (never 67 empty pool lines).
  const rows = isVariableModPool
    ? allEvaluatedRows.filter((r) => r.match.matched || r.isChecked || r.required || r.reqStatus !== 'none')
    : allEvaluatedRows;

  const roundedTradeScore = round1(tradeWeightedScore);
  const overallPerfectionPct =
    isVariableModPool && matchesActiveSetup && activeDeltaCalc && activeDeltaCalc.topNMax > 0
      ? round1((roundedTradeScore / activeDeltaCalc.topNMax) * 100)
      : weightedPctDen > 0
        ? round1(weightedPctNum / weightedPctDen)
        : null;

  const tradeMinThreshold = matchesActiveSetup ? activeDeltaCalc?.tradeMin : undefined;
  const passesWeightedMin =
    !matchesActiveSetup ||
    tradeMinThreshold === undefined ||
    roundedTradeScore >= tradeMinThreshold - 1e-6;
  const passesAllReq = failedReqCount === 0;
  const passesSetup = passesWeightedMin && passesAllReq;

  return {
    matchesActiveSetup,
    activeUniqueName: activeUnique?.name ?? null,
    rows,
    overallPerfectionPct,
    matchedStatCount,
    totalRollableCount: isVariableModPool
      ? parsed.unique?.maxRolledMods ?? 4
      : parsed.matchedStats.length,
    weightedActiveCount,
    tradeWeightedScore: roundedTradeScore,
    tradeMinThreshold,
    passesWeightedMin,
    passesAllReq,
    passesSetup,
    failedReqCount,
  };
}

/**
 * Clamps a Unique upgrade Target Perfection % to `[0, 100]` (integer).
 */
export function computeUniqueUpgradeTargetPct(
  currentWeightedPct: number | null,
  offset: number
): number {
  const base = currentWeightedPct !== null && Number.isFinite(currentWeightedPct)
    ? currentWeightedPct
    : 75;
  return Math.max(0, Math.min(100, Math.round(base + offset)));
}

/**
 * Builds the live Tab 2 Unique Load / Upgrade plan with interactive checkboxes, `↑/↓` direction toggles,
 * `Mult` weights, live Weighted Perfection %, and clamped Target Perfection %.
 */
export function buildUniqueLoadPlan(input: {
  parsed: ParsedPastedUniqueItem;
  overrides: Record<string, UniqueLoadStatOverride>;
  targetPerfectionPct: number;
}): UniqueLoadPlan | null {
  const { parsed, overrides, targetPerfectionPct } = input;
  if (!parsed.isUnique || !parsed.unique) return null;

  const isVariableModPool = Boolean(parsed.unique.variableModPool);
  let weightedNum = 0;
  let weightedDen = 0;
  const selectedStats: SelectedUniqueStatConfig[] = [];

  const candidateMatches = isVariableModPool
    ? parsed.matchedStats.filter((m) => m.matched || overrides[m.statLine.id]?.checked)
    : parsed.matchedStats;

  const rows: UniqueLoadStatRow[] = candidateMatches.map((match) => {
    const statLine = match.statLine;
    const ov = overrides[statLine.id];
    const checked = ov?.checked !== undefined ? ov.checked : isVariableModPool ? match.matched : true;
    const multiplier =
      ov?.multiplier !== undefined && Number.isFinite(ov.multiplier) && ov.multiplier >= 0
        ? ov.multiplier
        : 1;
    const direction: UniqueRollDirection = ov?.direction ?? statLine.defaultDirection;

    const statPerfectionPct =
      match.matched && match.rolledValue !== undefined
        ? isVariableModPool
          ? match.min === match.max
            ? 100
            : round1((match.rolledValue / Math.abs(match.max || 1)) * 100)
          : calculateUniqueStatPerfectionPct(match.rolledValue, match.min, match.max, direction)
        : null;

    if (checked) {
      selectedStats.push({
        statLineId: statLine.id,
        multiplier,
        direction,
        required: false,
        reqValue: '',
      });
      if (multiplier > 0 && statPerfectionPct !== null) {
        weightedNum += multiplier * statPerfectionPct;
        weightedDen += multiplier;
      }
    }

    return {
      statLine,
      match,
      checked,
      multiplier,
      direction,
      statPerfectionPct,
    };
  });

  const currentWeightedPerfectionPct =
    weightedDen > 0 ? round1(weightedNum / weightedDen) : null;

  return {
    unique: parsed.unique,
    variant: parsed.matchedVariant,
    isDay1Synthetic: parsed.isDay1Synthetic,
    rows,
    selectedStats,
    checkedCount: selectedStats.length,
    currentWeightedPerfectionPct,
    targetPerfectionPct: Math.max(0, Math.min(100, Math.round(targetPerfectionPct))),
  };
}
