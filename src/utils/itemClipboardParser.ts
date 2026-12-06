import { POE2_CATEGORIES } from '../data/categories';
import {
  BaseItemEntry,
  CountGroupMins,
  CustomEssenceMod,
  DefenseSubtype,
  ItemCategoryMeta,
  ManualStatMappings,
  ModConstraintMode,
  ModDatabase,
  ModDefinition,
  SelectedModConfig,
  ThresholdSettings,
  VmaxOverrides,
} from '../types/poe2';
import { resolveModConstraintMode } from './modConstraintMode';
import { mergeCategoryModsWithCustom } from './presetsStorage';
import { buildAllPseudoMods } from './pseudoResistances';
import { resolveCategoryFromEssenceClass } from './repoeParser';
import {
  getOrBuildStatLookupIndex,
  normalizeStatTemplate,
  resolveModTradeStat,
  stripLocalSuffix,
} from './statMatcher';
import {
  ThresholdCalculationResult,
  calculateFinalWeight,
  calculateWeightedSumThreshold,
  computeModRollSummary,
  formatNumberCompact,
  isModEligibleForDefense,
} from './weightCalculator';

export type ItemLineTag =
  | 'explicit'
  | 'implicit'
  | 'rune'
  | 'enchant'
  | 'fractured'
  | 'desecrated'
  | 'crafted';

export type IgnoredLineReason = 'rune' | 'enchant' | 'implicit' | 'unmatched';

export interface IgnoredItemLine {
  rawText: string;
  cleanedText: string;
  reason: IgnoredLineReason;
  note: string;
}

export interface MatchedItemMod {
  mod: ModDefinition;
  rawLine: string;
  cleanedLine: string;
  tag: ItemLineTag;
  rolledValue: number;
  rolledDisplay: string;
  numbers: number[];
}

export interface ParsedResistanceTotals {
  explicitEleRes: number;
  implicitEleRes: number;
  totalEleRes: number;
  explicitChaosRes: number;
  implicitChaosRes: number;
  totalChaosRes: number;
  totalAllRes: number;
  explicitResLineCount: number;
  implicitResLineCount: number;
}

export interface ParsedPseudoTotals {
  totalEleRes: number;
  totalChaosRes: number;
  totalAllRes: number;
  totalStrength: number;
  totalDexterity: number;
  totalIntelligence: number;
  totalAttributes: number;
  flatMaxLife: number;
  effectiveMaxLife: number;
  flatMaxMana: number;
  effectiveMaxMana: number;
  totalRarity: number;
  totalSpirit: number;
  localEleAttackDmgAvg: number;
  globalEleAttackDmgAvg: number;
  totalExtraEleDmg: number;
}

export interface ParsedPoe2Item {
  rawText: string;
  isValid: boolean;
  itemClassRaw: string | null;
  categoryId: string | null;
  categoryLabel: string | null;
  rarity: string | null;
  itemName: string;
  baseType: string | null;
  matchedBaseEntry: BaseItemEntry | null;
  defenseSubtype: Exclude<DefenseSubtype, 'all'> | null;
  itemLevel: number | null;
  sockets: number;
  isCorrupted: boolean;
  matchedMods: MatchedItemMod[];
  resistances: ParsedResistanceTotals;
  pseudoTotals: ParsedPseudoTotals;
  ignoredLines: IgnoredItemLine[];
}

export interface PasteModalRowOverride {
  checked?: boolean;
  multiplier?: number;
}

export interface PresetEvaluationCountGroupResult {
  group: number;
  memberCount: number;
  matchedCount: number;
  requiredMin: number;
  passed: boolean;
}

export interface PresetEvaluationRow {
  mod: ModDefinition;
  checked: boolean;
  presetMultiplier: number;
  multiplier: number;
  mode: ModConstraintMode;
  countGroup?: number;
  required: boolean;
  reqMin: string;
  matched: boolean;
  rolledValue: number | null;
  rolledDisplay: string;
  weight: number;
  points: number;
  reqPassed: boolean | null; // null when mod is not marked REQ
  notViolated: boolean; // true when mode === 'not' and item has this mod
  countMatched: boolean | null; // non-null when mode === 'count' (true if present & satisfies optional min)
  isPseudo: boolean;
}

export interface PresetEvaluationResult {
  categoryMismatch: boolean;
  activeCategoryLabel: string;
  itemScore: number;
  topNMax: number;
  effectiveN: number;
  perfectionPct: number;
  minThreshold: number | undefined;
  passesThreshold: boolean;
  allReqsPassed: boolean;
  allNotsPassed: boolean;
  allCountsPassed: boolean;
  countGroupResults: PresetEvaluationCountGroupResult[];
  overallPassed: boolean;
  hasLocalTweaks: boolean;
  rows: PresetEvaluationRow[];
}

export type UpgradeThresholdMode = 'auto' | 'match' | 'plus10' | 'plus20';

export interface ItemLoadPlanRow {
  mod: ModDefinition;
  checked: boolean;
  multiplier: number;
  rolledValue: number;
  rolledDisplay: string;
  weight: number;
  points: number;
  isPseudo: boolean;
  sourceTag: ItemLineTag | 'pseudo';
}

export interface ItemLoadPlan {
  targetCategoryId: string;
  targetCategoryMeta: ItemCategoryMeta;
  targetDefenseSubtype: DefenseSubtype;
  targetBaseType: string;
  targetMinSockets: string;
  selectedMods: SelectedModConfig[];
  rows: ItemLoadPlanRow[];
  checkedCount: number;
  hasWeightTweaks: boolean;
  targetN: number;
  itemScore: number;
  topNMax: number;
  perfectionPct: number;
  autoMin: number;
  resolvedMin: number | undefined;
  manualMinOverride: string;
  canGroupResistances: boolean;
  groupedPseudoKind: 'total_ele_res' | 'total_all_res' | null;
  canApplyMinSockets: boolean;
}

const EXTRA_ITEM_CLASS_ALIASES: Record<string, string> = {
  focuses: 'armour.focus',
  foci: 'armour.focus',
  focus: 'armour.focus',
  'body armours': 'armour.chest',
  'body armour': 'armour.chest',
  'one hand maces': 'weapon.onemace',
  'two hand maces': 'weapon.twomace',
  'one hand swords': 'weapon.onesword',
  'two hand swords': 'weapon.twosword',
  'one hand axes': 'weapon.oneaxe',
  'two hand axes': 'weapon.twoaxe',
  quarterstaves: 'weapon.warstaff',
  quarterstaff: 'weapon.warstaff',
  staves: 'weapon.staff',
  staff: 'weapon.staff',
};

const HEADER_METADATA_PREFIXES = [
  'item class:',
  'rarity:',
  'quality:',
  'armour:',
  'evasion rating:',
  'energy shield:',
  'block chance:',
  'chance to block:',
  'spirit:',
  'physical damage:',
  'elemental damage:',
  'fire damage:',
  'cold damage:',
  'lightning damage:',
  'chaos damage:',
  'critical hit chance:',
  'critical strike chance:',
  'attacks per second:',
  'weapon range:',
  'reload time:',
  'item level:',
  'sockets:',
  'requirements:',
  'level:',
  'str:',
  'dex:',
  'int:',
  'strength:',
  'dexterity:',
  'intelligence:',
  'requires:',
  'requires ',
  'charm slots:',
  'note:',
  'area level:',
];

const STANDALONE_METADATA_LINES = new Set([
  'corrupted',
  'unidentified',
  'mirrored',
  'split',
  'desecrated',
  'fractured item',
  'sanctified',
  'requirements:',
]);

/**
 * Quickly detects whether clipboard text looks like a copied Path of Exile 2 item (`Ctrl+C` / `Ctrl+Alt+C`).
 */
export function looksLikePoe2ItemText(rawText: string): boolean {
  if (!rawText || typeof rawText !== 'string') return false;
  const trimmed = rawText.trim();
  if (trimmed.length < 12) return false;
  const hasItemClass = /^Item Class:\s*.+/im.test(trimmed);
  const hasRarity = /^Rarity:\s*.+/im.test(trimmed);
  return hasItemClass || hasRarity;
}

function round1(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const r = Math.round(val * 10) / 10;
  return r === 0 ? 0 : r;
}

function resolvePoe2ItemClass(rawClass: string): string | null {
  const trimmed = rawClass.trim();
  if (!trimmed) return null;
  const direct = resolveCategoryFromEssenceClass(trimmed);
  if (direct) return direct;
  const lower = trimmed.toLowerCase().replace(/\s+/g, ' ');
  return EXTRA_ITEM_CLASS_ALIASES[lower] ?? null;
}

/**
 * Strips `Ctrl+Alt+C` inline tier ranges (`62(56-65)` -> `62`, `(12-18)` -> `15`) and `(augmented)` annotations,
 * and detects trailing item line tags like `(rune)`, `(enchant)`, `(implicit)`, `(desecrated)`, `(fractured)`, `(crafted)`.
 */
export function cleanClipboardModLine(rawLine: string): {
  cleaned: string;
  tag: ItemLineTag;
  isAdvancedMetaLine: boolean;
} {
  const trimmed = rawLine.trim();
  if (!trimmed) {
    return { cleaned: '', tag: 'explicit', isAdvancedMetaLine: false };
  }

  // Advanced Ctrl+Alt+C mod descriptor lines: { Prefix Modifier "Vigorous" (Tier: 1) — Life }
  if (/^\{.*\}$/.test(trimmed)) {
    return { cleaned: '', tag: 'explicit', isAdvancedMetaLine: true };
  }

  let working = trimmed;
  let tag: ItemLineTag = 'explicit';

  // Extract trailing tags in parentheses (supports stacked tags like `(implicit) (corrupted)`)
  const tagRegex = /\s*\((rune|enchant|implicit|fractured|desecrated|crafted|corrupted|augmented|scourge)\)\s*$/i;
  let match = working.match(tagRegex);
  while (match) {
    const found = match[1].toLowerCase();
    if (found === 'rune') tag = 'rune';
    else if (found === 'enchant') tag = 'enchant';
    else if (found === 'implicit') tag = 'implicit';
    else if (found === 'desecrated') tag = 'desecrated';
    else if (found === 'fractured') tag = 'fractured';
    else if (found === 'crafted') tag = 'crafted';
    working = working.slice(0, match.index).trim();
    match = working.match(tagRegex);
  }

  // Strip any remaining inline `(augmented)` or `— Unscalable Value` markers
  working = working
    .replace(/\s*\(augmented\)/gi, '')
    .replace(/\s*[—-]\s*Unscalable Value\b/gi, '')
    .trim();

  // Ctrl+Alt+C Pattern 1: rolled number followed by range in parentheses, e.g. `62(56-65)` or `+38(36–40)%`
  working = working.replace(
    /([+-]?\d+(?:\.\d+)?)\s*\(\s*[+-]?\d+(?:\.\d+)?\s*[-–—]\s*[+-]?\d+(?:\.\d+)?\s*\)/g,
    '$1'
  );

  // Ctrl+Alt+C Pattern 2: standalone parenthesized roll range without leading value, e.g. `(12-18)` -> `15`
  working = working.replace(
    /\(\s*([+-]?\d+(?:\.\d+)?)\s*[-–—]\s*([+-]?\d+(?:\.\d+)?)\s*\)/g,
    (_full, aStr: string, bStr: string) => {
      const a = Number(aStr);
      const b = Number(bStr);
      if (Number.isFinite(a) && Number.isFinite(b)) {
        return formatNumberCompact((a + b) / 2);
      }
      return aStr;
    }
  );

  working = working.replace(/\s+/g, ' ').trim();

  return { cleaned: working, tag, isAdvancedMetaLine: false };
}

/**
 * Converts a concrete item mod line (e.g. `+118 to maximum Life`, `Adds 12 to 24 Fire Damage to Attacks`)
 * into normalized `#`-placeholder template keys + extracted numeric values.
 */
function extractTemplateAndNumbers(cleanedLine: string): {
  exactKey: string;
  signAgnosticKey: string;
  numbers: number[];
} {
  const numbers: number[] = [];
  const template = cleanedLine.replace(/([+-]?)(\d+(?:\.\d+)?)/g, (_m, sign: string, numStr: string) => {
    const val = Number(numStr);
    numbers.push(sign === '-' ? -val : val);
    return sign === '+' ? '+#' : '#';
  });

  const exactKey = normalizeStatTemplate(stripLocalSuffix(template));
  const signAgnosticKey = exactKey.replace(/\+#/g, '#');
  return { exactKey, signAgnosticKey, numbers };
}

function normalizeModDefKeys(modText: string): {
  exactKey: string;
  signAgnosticKey: string;
} {
  const exactKey = normalizeStatTemplate(stripLocalSuffix(modText));
  const signAgnosticKey = exactKey.replace(/\+#/g, '#');
  return { exactKey, signAgnosticKey };
}

function isHeaderMetadataLine(line: string): boolean {
  const lower = line.toLowerCase().trim();
  if (!lower) return true;
  if (STANDALONE_METADATA_LINES.has(lower)) return true;
  if (HEADER_METADATA_PREFIXES.some((prefix) => lower.startsWith(prefix))) return true;
  if (/^requires\s*:/i.test(lower)) return true;
  if (/^grants\s+skill:/i.test(lower)) return true;
  // Flavor text lines on uniques/items wrapped in quotes or purely narrative without numbers
  return false;
}

function classifyResistanceLine(cleanedLine: string): {
  eleRes: number;
  chaosRes: number;
} | null {
  const m = cleanedLine.match(/^([+-]?\d+(?:\.\d+)?)%\s+to\s+(.+)$/i);
  if (!m) return null;
  const val = Math.abs(Number(m[1]));
  if (!Number.isFinite(val) || val <= 0) return null;
  const rest = m[2].trim().toLowerCase();

  if (rest === 'all elemental resistances') {
    return { eleRes: val * 3, chaosRes: 0 };
  }
  if (rest === 'all elemental and chaos resistances' || rest === 'all resistances') {
    return { eleRes: val * 3, chaosRes: val };
  }
  if (rest === 'fire resistance' || rest === 'cold resistance' || rest === 'lightning resistance') {
    return { eleRes: val, chaosRes: 0 };
  }
  if (rest === 'chaos resistance') {
    return { eleRes: 0, chaosRes: val };
  }
  if (
    rest === 'fire and cold resistances' ||
    rest === 'fire and lightning resistances' ||
    rest === 'cold and lightning resistances'
  ) {
    return { eleRes: val * 2, chaosRes: 0 };
  }
  if (
    rest === 'fire and chaos resistances' ||
    rest === 'cold and chaos resistances' ||
    rest === 'lightning and chaos resistances'
  ) {
    return { eleRes: val, chaosRes: val };
  }

  return null;
}

function accumulateNonResPseudoLine(
  cleanedLine: string,
  totals: ParsedPseudoTotals
): boolean {
  const lower = cleanedLine.trim().toLowerCase();

  // Single Attributes
  let m = lower.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+(strength|dexterity|intelligence)$/);
  if (m) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && val > 0) {
      if (m[2] === 'strength') totals.totalStrength += val;
      else if (m[2] === 'dexterity') totals.totalDexterity += val;
      else totals.totalIntelligence += val;
      return true;
    }
  }

  // Dual Attributes
  m = lower.match(
    /^\+?(\d+(?:\.\d+)?)\s+to\s+(strength|dexterity|intelligence)\s+and\s+(strength|dexterity|intelligence)$/
  );
  if (m) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && val > 0) {
      const attrs = new Set([m[2], m[3]]);
      if (attrs.has('strength')) totals.totalStrength += val;
      if (attrs.has('dexterity')) totals.totalDexterity += val;
      if (attrs.has('intelligence')) totals.totalIntelligence += val;
      return true;
    }
  }

  // All Attributes
  m = lower.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+all\s+attributes$/);
  if (m) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && val > 0) {
      totals.totalStrength += val;
      totals.totalDexterity += val;
      totals.totalIntelligence += val;
      return true;
    }
  }

  // Flat maximum Life
  m = lower.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+maximum\s+life$/);
  if (m) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && val > 0) {
      totals.flatMaxLife += val;
      return true;
    }
  }

  // Flat maximum Mana
  m = lower.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+maximum\s+mana$/);
  if (m) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && val > 0) {
      totals.flatMaxMana += val;
      return true;
    }
  }

  // Increased Rarity of Items found
  m = lower.match(/^(\d+(?:\.\d+)?)%\s+increased\s+rarity\s+of\s+items\s+found$/);
  if (m) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && val > 0) {
      totals.totalRarity += val;
      return true;
    }
  }

  // Flat +# to Spirit (explicitly not % increased Spirit)
  m = lower.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+spirit$/);
  if (m) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && val > 0) {
      totals.totalSpirit += val;
      return true;
    }
  }

  // Global Adds # to # [Ele] Damage to Attacks
  m = lower.match(
    /^adds\s+(\d+(?:\.\d+)?)\s+to\s+(\d+(?:\.\d+)?)\s+(fire|cold|lightning)\s+damage\s+to\s+attacks$/
  );
  if (m) {
    const avg = (Number(m[1]) + Number(m[2])) / 2;
    if (Number.isFinite(avg) && avg > 0) {
      totals.globalEleAttackDmgAvg += avg;
      return true;
    }
  }

  // Local Weapon Adds # to # [Ele] Damage
  m = lower.match(
    /^adds\s+(\d+(?:\.\d+)?)\s+to\s+(\d+(?:\.\d+)?)\s+(fire|cold|lightning)\s+damage$/
  );
  if (m) {
    const avg = (Number(m[1]) + Number(m[2])) / 2;
    if (Number.isFinite(avg) && avg > 0) {
      totals.localEleAttackDmgAvg += avg;
      return true;
    }
  }

  // Gain #% of Damage as Extra Fire/Cold/Lightning Damage
  m = lower.match(
    /^gain\s+(\d+(?:\.\d+)?)%\s+of\s+damage\s+as\s+extra\s+(fire|cold|lightning)\s+damage$/
  );
  if (m) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && val > 0) {
      totals.totalExtraEleDmg += val;
      return true;
    }
  }

  return false;
}

export function isIndividualResistanceMod(mod: ModDefinition): boolean {
  if (mod.isPseudo) return false;
  const lower = stripLocalSuffix(normalizeStatTemplate(mod.text)).toLowerCase();
  if (/maximum\s+(?:fire|cold|lightning|chaos|all\s+elemental)\s+resistance/.test(lower)) {
    return false;
  }
  return (
    /^(\+#%|#%)\s+to\s+(fire|cold|lightning|chaos)\s+resistance$/.test(lower) ||
    /^(\+#%|#%)\s+to\s+all\s+elemental\s+resistances?$/.test(lower) ||
    /^(\+#%|#%)\s+to\s+(fire|cold|lightning)\s+and\s+(fire|cold|lightning|chaos)\s+resistances?$/.test(lower) ||
    /^(\+#%|#%)\s+to\s+all\s+elemental\s+and\s+chaos\s+resistances?$/.test(lower)
  );
}

function detectBaseItemFromHeader(
  headerLines: string[],
  rarity: string | null,
  bases: BaseItemEntry[]
): { itemName: string; baseType: string | null; matchedBaseEntry: BaseItemEntry | null } {
  const identityLines = headerLines.filter(
    (line) => !/^item class:/i.test(line) && !/^rarity:/i.test(line) && !/^unidentified$/i.test(line)
  );

  if (identityLines.length === 0) {
    return { itemName: 'Unknown Item', baseType: null, matchedBaseEntry: null };
  }

  const stripSuperior = (s: string) => s.replace(/^Superior\s+/i, '').trim();
  const basesByLenDesc = [...bases].sort((a, b) => b.name.length - a.name.length);
  const exactBaseMap = new Map(bases.map((b) => [b.name.toLowerCase(), b]));

  const isMultiLineRarity =
    rarity !== null && /^(rare|unique)$/i.test(rarity) && identityLines.length >= 2;

  if (isMultiLineRarity) {
    const itemName = identityLines[0];
    const rawBase = stripSuperior(identityLines[1]);
    const matched = exactBaseMap.get(rawBase.toLowerCase()) ?? null;
    return {
      itemName,
      baseType: matched ? matched.name : rawBase,
      matchedBaseEntry: matched,
    };
  }

  // Normal / Magic (or single-line Rare header)
  const rawLine = identityLines[0];
  const stripped = stripSuperior(rawLine);
  const exact = exactBaseMap.get(stripped.toLowerCase());
  if (exact) {
    return { itemName: rawLine, baseType: exact.name, matchedBaseEntry: exact };
  }

  // Longest matching base name substring for Magic items like `Vigorous Expert Steel Plate of the Titan`
  const lowerStripped = stripped.toLowerCase();
  for (const entry of basesByLenDesc) {
    const baseLower = entry.name.toLowerCase();
    const idx = lowerStripped.indexOf(baseLower);
    if (idx !== -1) {
      const beforeOk = idx === 0 || /\s/.test(lowerStripped[idx - 1]);
      const afterIdx = idx + baseLower.length;
      const afterOk = afterIdx === lowerStripped.length || /\s/.test(lowerStripped[afterIdx]);
      if (beforeOk && afterOk) {
        return { itemName: rawLine, baseType: entry.name, matchedBaseEntry: entry };
      }
    }
  }

  // Fallback for Normal items when DB doesn't have the base indexed yet
  if (rarity && /^normal$/i.test(rarity)) {
    return { itemName: rawLine, baseType: stripped, matchedBaseEntry: null };
  }

  return { itemName: rawLine, baseType: null, matchedBaseEntry: null };
}

function detectDefenseSubtypeFromHeaderStats(
  hasArmour: boolean,
  hasEvasion: boolean,
  hasEnergyShield: boolean
): Exclude<DefenseSubtype, 'all'> | null {
  if (hasArmour && hasEvasion && !hasEnergyShield) return 'str_dex';
  if (hasArmour && hasEnergyShield && !hasEvasion) return 'str_int';
  if (hasEvasion && hasEnergyShield && !hasArmour) return 'dex_int';
  if (hasArmour && !hasEvasion && !hasEnergyShield) return 'str';
  if (hasEvasion && !hasArmour && !hasEnergyShield) return 'dex';
  if (hasEnergyShield && !hasArmour && !hasEvasion) return 'int';
  return null;
}

function selectBestCandidateMod(
  candidates: ModDefinition[],
  tag: ItemLineTag,
  defenseSubtype: Exclude<DefenseSubtype, 'all'> | null,
  category: ItemCategoryMeta | undefined
): ModDefinition | null {
  if (candidates.length === 0) return null;

  // For corrupted implicits, restrict strictly to corrupted pool
  if (tag === 'implicit') {
    const corruptedOnly = candidates.filter((m) => m.pool === 'corrupted');
    if (corruptedOnly.length === 0) return null;
    candidates = corruptedOnly;
  } else {
    // Non-implicit lines should not accidentally match Vaal corrupted implicits or virtual pseudo rows
    const nonImplicitPool = candidates.filter((m) => !m.isPseudo && m.pool !== 'corrupted');
    if (nonImplicitPool.length > 0) {
      candidates = nonImplicitPool;
    } else {
      return null;
    }
  }

  const poolScore = (mod: ModDefinition): number => {
    if (tag === 'desecrated') {
      if (mod.pool === 'desecrated') return 100;
      if (mod.pool === 'base') return 60;
      if (mod.pool === 'essence') return 40;
      return 20;
    }
    if (tag === 'implicit') {
      return mod.pool === 'corrupted' ? 100 : 0;
    }
    // explicit / fractured / crafted
    if (mod.pool === 'base') return 100;
    if (mod.pool === 'essence' && !mod.isCustom) return 80;
    if (mod.isCustom) return 70;
    if (mod.pool === 'special') return 50;
    if (mod.pool === 'desecrated') return 30;
    return 10;
  };

  const scored = candidates.map((mod) => {
    let score = poolScore(mod);
    if (!mod.isHybrid) score += 25;
    if (defenseSubtype && isModEligibleForDefense(mod, defenseSubtype)) {
      score += 12;
      if (mod.defenseSubtypes && mod.defenseSubtypes.includes(defenseSubtype)) {
        score += 4;
      }
    }
    if ((category?.isWeapon || category?.group === 'armour' || category?.group === 'offhand') && mod.isLocal) {
      score += 3;
    }
    if (mod.tradeStatId) score += 2;
    return { mod, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.mod ?? null;
}

/**
 * Parses a copied PoE 2 item (`Ctrl+C` or `Ctrl+Alt+C`) against the active ModDatabase.
 */
export function parsePoe2ItemText(
  rawText: string,
  database: ModDatabase,
  customMods: CustomEssenceMod[] = []
): ParsedPoe2Item {
  const emptyResistances: ParsedResistanceTotals = {
    explicitEleRes: 0,
    implicitEleRes: 0,
    totalEleRes: 0,
    explicitChaosRes: 0,
    implicitChaosRes: 0,
    totalChaosRes: 0,
    totalAllRes: 0,
    explicitResLineCount: 0,
    implicitResLineCount: 0,
  };

  const emptyPseudoTotals: ParsedPseudoTotals = {
    totalEleRes: 0,
    totalChaosRes: 0,
    totalAllRes: 0,
    totalStrength: 0,
    totalDexterity: 0,
    totalIntelligence: 0,
    totalAttributes: 0,
    flatMaxLife: 0,
    effectiveMaxLife: 0,
    flatMaxMana: 0,
    effectiveMaxMana: 0,
    totalRarity: 0,
    totalSpirit: 0,
    localEleAttackDmgAvg: 0,
    globalEleAttackDmgAvg: 0,
    totalExtraEleDmg: 0,
  };

  if (!rawText || !rawText.trim()) {
    return {
      rawText: rawText ?? '',
      isValid: false,
      itemClassRaw: null,
      categoryId: null,
      categoryLabel: null,
      rarity: null,
      itemName: '',
      baseType: null,
      matchedBaseEntry: null,
      defenseSubtype: null,
      itemLevel: null,
      sockets: 0,
      isCorrupted: false,
      matchedMods: [],
      resistances: emptyResistances,
      pseudoTotals: emptyPseudoTotals,
      ignoredLines: [],
    };
  }

  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawSections = normalized
    .split(/^-{4,}$/m)
    .map((sec) =>
      sec
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.length > 0)
    )
    .filter((lines) => lines.length > 0);

  if (rawSections.length === 0) {
    return {
      rawText,
      isValid: false,
      itemClassRaw: null,
      categoryId: null,
      categoryLabel: null,
      rarity: null,
      itemName: '',
      baseType: null,
      matchedBaseEntry: null,
      defenseSubtype: null,
      itemLevel: null,
      sockets: 0,
      isCorrupted: false,
      matchedMods: [],
      resistances: emptyResistances,
      pseudoTotals: emptyPseudoTotals,
      ignoredLines: [],
    };
  }

  // 1. Parse header section (Section 0)
  const headerLines = rawSections[0];
  let itemClassRaw: string | null = null;
  let rarity: string | null = null;

  for (const line of headerLines) {
    const classMatch = line.match(/^Item Class:\s*(.+)$/i);
    if (classMatch) {
      itemClassRaw = classMatch[1].trim();
      continue;
    }
    const rarityMatch = line.match(/^Rarity:\s*(.+)$/i);
    if (rarityMatch) {
      rarity = rarityMatch[1].trim();
    }
  }

  const categoryId = itemClassRaw ? resolvePoe2ItemClass(itemClassRaw) : null;
  const categoryMeta = categoryId
    ? database.categories.find((c) => c.id === categoryId) ??
      POE2_CATEGORIES.find((c) => c.id === categoryId)
    : undefined;

  const categoryBases = categoryId ? database.basesByCategory?.[categoryId] ?? [] : [];
  const { itemName, baseType, matchedBaseEntry } = detectBaseItemFromHeader(
    headerLines,
    rarity,
    categoryBases
  );

  // 2. Scan remaining sections for item metadata (ilvl, sockets, corrupted, defences) + candidate mod lines
  let itemLevel: number | null = null;
  let sockets = 0;
  let isCorrupted = false;
  let headerHasArmour = false;
  let headerHasEvasion = false;
  let headerHasEnergyShield = false;

  const candidateModLines: Array<{ raw: string; cleaned: string; tag: ItemLineTag }> = [];
  const ignoredLines: IgnoredItemLine[] = [];

  for (let secIdx = 1; secIdx < rawSections.length; secIdx += 1) {
    const lines = rawSections[secIdx];
    const isRequirementsSection = /^requirements:/i.test(lines[0] ?? '');

    for (const rawLine of lines) {
      const cleanedNoAug = rawLine.replace(/\s*\(augmented\)/gi, '').trim();

      // Detect standalone Corrupted flag
      if (/^corrupted$/i.test(cleanedNoAug)) {
        isCorrupted = true;
        continue;
      }

      // Item Level
      const ilvlMatch = cleanedNoAug.match(/^Item Level:\s*(\d+)/i);
      if (ilvlMatch) {
        itemLevel = Number(ilvlMatch[1]);
        continue;
      }

      // Sockets (count PoE 2 `S` augmentable socket tokens, e.g. `Sockets: S S`)
      const socketsMatch = cleanedNoAug.match(/^Sockets:\s*(.+)$/i);
      if (socketsMatch) {
        const tokens = socketsMatch[1]
          .trim()
          .split(/[\s-]+/)
          .filter(Boolean);
        sockets = tokens.filter((t) => /^S$/i.test(t)).length;
        continue;
      }

      // Base defense header detection
      if (/^Armour:\s*\d+/i.test(cleanedNoAug)) {
        headerHasArmour = true;
        continue;
      }
      if (/^Evasion Rating:\s*\d+/i.test(cleanedNoAug)) {
        headerHasEvasion = true;
        continue;
      }
      if (/^Energy Shield:\s*\d+/i.test(cleanedNoAug)) {
        headerHasEnergyShield = true;
        continue;
      }

      if (isRequirementsSection || isHeaderMetadataLine(cleanedNoAug)) {
        continue;
      }

      const { cleaned, tag, isAdvancedMetaLine } = cleanClipboardModLine(rawLine);
      if (isAdvancedMetaLine || !cleaned) {
        continue;
      }

      // Exclude runes & enchants strictly from explicit matching & pseudo resistance totals
      if (tag === 'rune') {
        ignoredLines.push({
          rawText: rawLine,
          cleanedText: cleaned,
          reason: 'rune',
          note: 'Socketed rune (excluded from explicit & pseudo weights)',
        });
        continue;
      }

      if (tag === 'enchant') {
        ignoredLines.push({
          rawText: rawLine,
          cleanedText: cleaned,
          reason: 'enchant',
          note: 'Enchantment (excluded from explicit weights)',
        });
        continue;
      }

      // Ignore Pure Unique/Flavor text lines that have no digits and are in the final section of a Unique item
      const isUniqueFlavor =
        rarity !== null &&
        /^unique$/i.test(rarity) &&
        secIdx === rawSections.length - 1 &&
        !/\d/.test(cleaned) &&
        tag === 'explicit';
      if (isUniqueFlavor) {
        continue;
      }

      candidateModLines.push({ raw: rawLine, cleaned, tag });
    }
  }

  // Determine Defense Base subtype for armour/shield categories
  let defenseSubtype: Exclude<DefenseSubtype, 'all'> | null = null;
  if (categoryMeta?.hasDefenseSubtypes) {
    defenseSubtype =
      matchedBaseEntry?.defenseSubtype ??
      detectDefenseSubtypeFromHeaderStats(
        headerHasArmour,
        headerHasEvasion,
        headerHasEnergyShield
      );
  }

  // 3. Build template index over target category's mods (base + desecrated + essence + corrupted + custom)
  const rawCategoryMods = categoryId ? database.modsByCategory[categoryId] ?? [] : [];
  const categoryCustom = categoryId
    ? customMods.filter((cm) => cm.categoryId === categoryId)
    : [];
  const poolMods =
    categoryCustom.length > 0
      ? mergeCategoryModsWithCustom(rawCategoryMods, categoryCustom)
      : rawCategoryMods;

  const exactIndex = new Map<string, ModDefinition[]>();
  const signAgnosticIndex = new Map<string, ModDefinition[]>();

  for (const mod of poolMods) {
    if (mod.isPseudo) continue;
    const { exactKey, signAgnosticKey } = normalizeModDefKeys(mod.text);
    const exList = exactIndex.get(exactKey);
    if (exList) exList.push(mod);
    else exactIndex.set(exactKey, [mod]);

    const saList = signAgnosticIndex.get(signAgnosticKey);
    if (saList) saList.push(mod);
    else signAgnosticIndex.set(signAgnosticKey, [mod]);
  }

  // 4. Match candidate lines & tally resistances + all pseudo totals (explicits + implicits + desecrated)
  const resistances: ParsedResistanceTotals = { ...emptyResistances };
  const pseudoTotals: ParsedPseudoTotals = { ...emptyPseudoTotals };
  const matchedByModId = new Map<string, MatchedItemMod>();

  for (const itemLine of candidateModLines) {
    const resContribution = classifyResistanceLine(itemLine.cleaned);
    if (resContribution) {
      if (itemLine.tag === 'implicit') {
        resistances.implicitEleRes += resContribution.eleRes;
        resistances.implicitChaosRes += resContribution.chaosRes;
        resistances.implicitResLineCount += 1;
      } else {
        resistances.explicitEleRes += resContribution.eleRes;
        resistances.explicitChaosRes += resContribution.chaosRes;
        resistances.explicitResLineCount += 1;
      }
    } else {
      accumulateNonResPseudoLine(itemLine.cleaned, pseudoTotals);
    }

    // Implicits: only attempt Vaal Corrupted Implicit matching if the item is Corrupted.
    // Non-corrupted implicits are excluded from explicit matching (while still counted in Pseudo Totals above).
    if (itemLine.tag === 'implicit' && !isCorrupted) {
      ignoredLines.push({
        rawText: itemLine.raw,
        cleanedText: itemLine.cleaned,
        reason: 'implicit',
        note: resContribution
          ? 'Implicit resistance (included in Pseudo Total Res, not explicit list)'
          : 'Base implicit (included in applicable Pseudo Mods, excluded from explicit list)',
      });
      continue;
    }

    const { exactKey, signAgnosticKey, numbers } = extractTemplateAndNumbers(itemLine.cleaned);
    const candidates =
      exactIndex.get(exactKey) ?? signAgnosticIndex.get(signAgnosticKey) ?? [];

    const bestMod = selectBestCandidateMod(candidates, itemLine.tag, defenseSubtype, categoryMeta);

    if (!bestMod) {
      ignoredLines.push({
        rawText: itemLine.raw,
        cleanedText: itemLine.cleaned,
        reason: itemLine.tag === 'implicit' ? 'implicit' : 'unmatched',
        note:
          itemLine.tag === 'implicit'
            ? resContribution
              ? 'Implicit resistance (included in Pseudo Total Res)'
              : 'Implicit mod (not in Vaal Implicit pool)'
            : categoryId
              ? 'No matching template in this category database'
              : 'Item category could not be detected',
      });
      continue;
    }

    let rolledValue = 1;
    let rolledDisplay = itemLine.cleaned;

    if (bestMod.isRangeMod && numbers.length >= 2) {
      const a = Math.abs(numbers[0]);
      const b = Math.abs(numbers[1]);
      rolledValue = Math.round(((a + b) / 2) * 100) / 100;
      rolledDisplay = `${formatNumberCompact(a)}–${formatNumberCompact(b)} (avg ${formatNumberCompact(
        rolledValue
      )})`;
    } else if (numbers.length >= 1) {
      rolledValue = Math.abs(numbers[0]);
      const hasPct = itemLine.cleaned.includes('%');
      const hasPlus = itemLine.cleaned.startsWith('+');
      rolledDisplay = `${hasPlus ? '+' : ''}${formatNumberCompact(rolledValue)}${hasPct ? '%' : ''}`;
    }

    const existing = matchedByModId.get(bestMod.id);
    if (existing) {
      existing.rolledValue = Math.round((existing.rolledValue + rolledValue) * 100) / 100;
      existing.rolledDisplay = formatNumberCompact(existing.rolledValue);
    } else {
      matchedByModId.set(bestMod.id, {
        mod: bestMod,
        rawLine: itemLine.raw,
        cleanedLine: itemLine.cleaned,
        tag: itemLine.tag,
        rolledValue,
        rolledDisplay,
        numbers,
      });
    }
  }

  resistances.totalEleRes = Math.round((resistances.explicitEleRes + resistances.implicitEleRes) * 10) / 10;
  resistances.totalChaosRes =
    Math.round((resistances.explicitChaosRes + resistances.implicitChaosRes) * 10) / 10;
  resistances.totalAllRes = Math.round((resistances.totalEleRes + resistances.totalChaosRes) * 10) / 10;

  pseudoTotals.totalEleRes = resistances.totalEleRes;
  pseudoTotals.totalChaosRes = resistances.totalChaosRes;
  pseudoTotals.totalAllRes = resistances.totalAllRes;
  pseudoTotals.totalStrength = round1(pseudoTotals.totalStrength);
  pseudoTotals.totalDexterity = round1(pseudoTotals.totalDexterity);
  pseudoTotals.totalIntelligence = round1(pseudoTotals.totalIntelligence);
  pseudoTotals.totalAttributes = round1(
    pseudoTotals.totalStrength + pseudoTotals.totalDexterity + pseudoTotals.totalIntelligence
  );
  pseudoTotals.flatMaxLife = round1(pseudoTotals.flatMaxLife);
  pseudoTotals.effectiveMaxLife = round1(pseudoTotals.flatMaxLife + 2 * pseudoTotals.totalStrength);
  pseudoTotals.flatMaxMana = round1(pseudoTotals.flatMaxMana);
  pseudoTotals.effectiveMaxMana = round1(
    pseudoTotals.flatMaxMana + 2 * pseudoTotals.totalIntelligence
  );
  pseudoTotals.totalRarity = round1(pseudoTotals.totalRarity);
  pseudoTotals.totalSpirit = round1(pseudoTotals.totalSpirit);
  pseudoTotals.localEleAttackDmgAvg = round1(pseudoTotals.localEleAttackDmgAvg);
  pseudoTotals.globalEleAttackDmgAvg = round1(pseudoTotals.globalEleAttackDmgAvg);
  pseudoTotals.totalExtraEleDmg = round1(pseudoTotals.totalExtraEleDmg);

  return {
    rawText,
    isValid: Boolean(itemClassRaw || rarity || matchedByModId.size > 0),
    itemClassRaw,
    categoryId,
    categoryLabel: categoryMeta?.label ?? itemClassRaw,
    rarity,
    itemName,
    baseType,
    matchedBaseEntry,
    defenseSubtype,
    itemLevel,
    sockets,
    isCorrupted,
    matchedMods: Array.from(matchedByModId.values()),
    resistances,
    pseudoTotals,
    ignoredLines,
  };
}

/**
 * Tab 1: Read-only benchmark of a parsed PoE 2 item against the currently active editor preset,
 * with optional non-destructive local what-if checkboxes & multiplier overrides.
 * Evaluates exact Weighted Sum score, Perfection %, Min Threshold pass/fail, and REQ checks.
 */
export function evaluateItemInPreset(params: {
  parsed: ParsedPoe2Item;
  activeCategoryId: string;
  activeCategoryLabel: string;
  resolvedSelectedMods: Array<{
    mod: ModDefinition;
    multiplier: number;
    mode?: ModConstraintMode;
    countGroup?: number;
    required: boolean;
    reqMin: string;
    resolvedStatId?: string;
  }>;
  countGroupMins?: CountGroupMins;
  maxIlvl: number;
  vmaxOverrides: VmaxOverrides;
  thresholdCalc: ThresholdCalculationResult;
  thresholdSettings?: ThresholdSettings;
  database: ModDatabase;
  manualMappings: ManualStatMappings;
  rowOverrides?: Record<string, PasteModalRowOverride>;
}): PresetEvaluationResult {
  const {
    parsed,
    activeCategoryId,
    activeCategoryLabel,
    resolvedSelectedMods,
    countGroupMins = {},
    maxIlvl,
    vmaxOverrides,
    thresholdCalc,
    thresholdSettings,
    database,
    manualMappings,
    rowOverrides,
  } = params;

  const categoryMismatch = Boolean(parsed.categoryId && parsed.categoryId !== activeCategoryId);
  const statIndex = getOrBuildStatLookupIndex(database.tradeStats);

  // Build quick lookup tables for pasted item's matched mods
  const byModId = new Map<string, MatchedItemMod>();
  const byStatId = new Map<string, MatchedItemMod>();
  const byNormalizedTextAndPool = new Map<string, MatchedItemMod>();

  for (const m of parsed.matchedMods) {
    byModId.set(m.mod.id, m);
    const resolvedStat = resolveModTradeStat(m.mod, statIndex, manualMappings).statId;
    if (resolvedStat && !byStatId.has(resolvedStat)) {
      byStatId.set(resolvedStat, m);
    }
    const textKey = `${m.mod.pool}::${normalizeModDefKeys(m.mod.text).signAgnosticKey}`;
    if (!byNormalizedTextAndPool.has(textKey)) {
      byNormalizedTextAndPool.set(textKey, m);
    }
  }

  const rows: PresetEvaluationRow[] = [];
  let totalPoints = 0;
  let hasLocalTweaks = false;

  for (const active of resolvedSelectedMods) {
    const mod = active.mod;
    const override = rowOverrides?.[mod.id];
    const checked = override?.checked ?? true;
    const effectiveMult =
      override?.multiplier !== undefined &&
      Number.isFinite(override.multiplier) &&
      override.multiplier >= 0
        ? override.multiplier
        : active.multiplier;

    if (!checked || Math.abs(effectiveMult - active.multiplier) > 1e-6) {
      hasLocalTweaks = true;
    }

    const trimmedReqMin = active.reqMin.trim();
    const parsedReqMin = trimmedReqMin !== '' ? Number(trimmedReqMin) : undefined;
    const validReqMin =
      parsedReqMin !== undefined && Number.isFinite(parsedReqMin) && parsedReqMin >= 0
        ? parsedReqMin
        : undefined;

    if (mod.isPseudo && mod.pseudoKind && mod.pseudoMeta) {
      const vMaxPrimary = mod.pseudoMeta.vMaxPrimary || mod.pseudoMeta.vMaxEle;
      const wPrimary = calculateFinalWeight(vMaxPrimary, effectiveMult);
      const wChaos =
        mod.pseudoKind === 'total_all_res'
          ? calculateFinalWeight(mod.pseudoMeta.vMaxChaos ?? 0, effectiveMult)
          : 0;
      const pt = parsed.pseudoTotals;

      let rawTotal = 0;
      let rawPoints = 0;
      let rolledDisplay = 'Missing';

      switch (mod.pseudoKind) {
        case 'total_ele_res': {
          rawTotal = parsed.resistances.totalEleRes;
          rawPoints = round1(rawTotal * wPrimary);
          if (rawTotal > 0) {
            rolledDisplay =
              parsed.resistances.implicitEleRes > 0
                ? `${formatNumberCompact(rawTotal)}% (incl. ${formatNumberCompact(
                    parsed.resistances.implicitEleRes
                  )}% impl)`
                : `${formatNumberCompact(rawTotal)}%`;
          }
          break;
        }
        case 'total_all_res': {
          rawTotal = parsed.resistances.totalAllRes;
          rawPoints = round1(
            parsed.resistances.totalEleRes * wPrimary + parsed.resistances.totalChaosRes * wChaos
          );
          if (rawTotal > 0) {
            rolledDisplay =
              parsed.resistances.totalChaosRes > 0
                ? `${formatNumberCompact(rawTotal)}% (${formatNumberCompact(
                    parsed.resistances.totalEleRes
                  )}% Ele + ${formatNumberCompact(parsed.resistances.totalChaosRes)}% Chaos)`
                : `${formatNumberCompact(rawTotal)}% Ele`;
          }
          break;
        }
        case 'total_attributes': {
          rawTotal = pt.totalAttributes;
          rawPoints = round1(rawTotal * wPrimary);
          if (rawTotal > 0) rolledDisplay = `+${formatNumberCompact(rawTotal)} Attr`;
          break;
        }
        case 'total_strength': {
          rawTotal = pt.totalStrength;
          rawPoints = round1(rawTotal * wPrimary);
          if (rawTotal > 0) rolledDisplay = `+${formatNumberCompact(rawTotal)} Str`;
          break;
        }
        case 'total_dexterity': {
          rawTotal = pt.totalDexterity;
          rawPoints = round1(rawTotal * wPrimary);
          if (rawTotal > 0) rolledDisplay = `+${formatNumberCompact(rawTotal)} Dex`;
          break;
        }
        case 'total_intelligence': {
          rawTotal = pt.totalIntelligence;
          rawPoints = round1(rawTotal * wPrimary);
          if (rawTotal > 0) rolledDisplay = `+${formatNumberCompact(rawTotal)} Int`;
          break;
        }
        case 'total_max_life': {
          rawTotal = pt.effectiveMaxLife;
          rawPoints = round1(rawTotal * wPrimary);
          if (rawTotal > 0) {
            rolledDisplay =
              pt.flatMaxLife > 0 && pt.totalStrength > 0
                ? `+${formatNumberCompact(rawTotal)} (${formatNumberCompact(pt.flatMaxLife)} Life + 2×${formatNumberCompact(pt.totalStrength)} Str)`
                : pt.totalStrength > 0
                  ? `+${formatNumberCompact(rawTotal)} (2×${formatNumberCompact(pt.totalStrength)} Str)`
                  : `+${formatNumberCompact(rawTotal)} Life`;
          }
          break;
        }
        case 'total_max_mana': {
          rawTotal = pt.effectiveMaxMana;
          rawPoints = round1(rawTotal * wPrimary);
          if (rawTotal > 0) {
            rolledDisplay =
              pt.flatMaxMana > 0 && pt.totalIntelligence > 0
                ? `+${formatNumberCompact(rawTotal)} (${formatNumberCompact(pt.flatMaxMana)} Mana + 2×${formatNumberCompact(pt.totalIntelligence)} Int)`
                : pt.totalIntelligence > 0
                  ? `+${formatNumberCompact(rawTotal)} (2×${formatNumberCompact(pt.totalIntelligence)} Int)`
                  : `+${formatNumberCompact(rawTotal)} Mana`;
          }
          break;
        }
        case 'total_rarity': {
          rawTotal = pt.totalRarity;
          rawPoints = round1(rawTotal * wPrimary);
          if (rawTotal > 0) rolledDisplay = `${formatNumberCompact(rawTotal)}%`;
          break;
        }
        case 'total_spirit': {
          rawTotal = pt.totalSpirit;
          rawPoints = round1(rawTotal * wPrimary);
          if (rawTotal > 0) rolledDisplay = `+${formatNumberCompact(rawTotal)} Spirit`;
          break;
        }
        case 'total_ele_attack_dmg': {
          rawTotal = mod.pseudoMeta.isLocalWeapon
            ? pt.localEleAttackDmgAvg
            : pt.globalEleAttackDmgAvg;
          rawPoints = round1(rawTotal * wPrimary);
          if (rawTotal > 0) rolledDisplay = `avg ${formatNumberCompact(rawTotal)} Ele`;
          break;
        }
        case 'total_extra_ele_dmg': {
          rawTotal = pt.totalExtraEleDmg;
          rawPoints = round1(rawTotal * wPrimary);
          if (rawTotal > 0) rolledDisplay = `${formatNumberCompact(rawTotal)}% Extra Ele`;
          break;
        }
      }

      const resolvedConstraint = resolveModConstraintMode(active);
      const isNotMode = resolvedConstraint.mode === 'not';
      const isReqMode = resolvedConstraint.mode === 'req';
      const isCountMode = resolvedConstraint.mode === 'count';

      const points = checked && !isNotMode ? rawPoints : 0;
      const hasAny = rawTotal > 0;

      let reqPassed: boolean | null = null;
      if (isReqMode) {
        reqPassed = validReqMin !== undefined ? rawTotal >= validReqMin : rawTotal > 0;
      }

      const notViolated = isNotMode && hasAny;
      const countMatched: boolean | null = isCountMode
        ? validReqMin !== undefined
          ? rawTotal >= validReqMin
          : rawTotal > 0
        : null;

      totalPoints += points;
      rows.push({
        mod,
        checked,
        presetMultiplier: active.multiplier,
        multiplier: effectiveMult,
        mode: resolvedConstraint.mode,
        countGroup: resolvedConstraint.countGroup,
        required: isReqMode,
        reqMin: active.reqMin,
        matched: hasAny,
        rolledValue: hasAny ? rawTotal : null,
        rolledDisplay,
        weight: isNotMode ? 0 : wPrimary,
        points,
        reqPassed,
        notViolated,
        countMatched,
        isPseudo: true,
      });
      continue;
    }

    const resolvedConstraint = resolveModConstraintMode(active);
    const isNotMode = resolvedConstraint.mode === 'not';
    const isReqMode = resolvedConstraint.mode === 'req';
    const isCountMode = resolvedConstraint.mode === 'count';

    const summary = computeModRollSummary(mod, maxIlvl, vmaxOverrides[mod.id]);
    const weight = isNotMode ? 0 : calculateFinalWeight(summary.vMax, effectiveMult);

    const textPoolKey = `${mod.pool}::${normalizeModDefKeys(mod.text).signAgnosticKey}`;
    const matchedItemMod =
      byModId.get(mod.id) ??
      (active.resolvedStatId ? byStatId.get(active.resolvedStatId) : undefined) ??
      byNormalizedTextAndPool.get(textPoolKey);

    const rolledValue = matchedItemMod ? matchedItemMod.rolledValue : null;
    const points =
      checked && !isNotMode && rolledValue !== null && weight > 0
        ? round1(rolledValue * weight)
        : 0;

    let reqPassed: boolean | null = null;
    if (isReqMode) {
      if (rolledValue === null) {
        reqPassed = false;
      } else if (validReqMin !== undefined) {
        reqPassed = rolledValue >= validReqMin;
      } else {
        reqPassed = true;
      }
    }

    const notViolated = isNotMode && matchedItemMod !== undefined;
    const countMatched: boolean | null = isCountMode
      ? rolledValue === null
        ? false
        : validReqMin !== undefined
          ? rolledValue >= validReqMin
          : true
      : null;

    totalPoints += points;
    rows.push({
      mod,
      checked,
      presetMultiplier: active.multiplier,
      multiplier: effectiveMult,
      mode: resolvedConstraint.mode,
      countGroup: resolvedConstraint.countGroup,
      required: isReqMode,
      reqMin: active.reqMin,
      matched: matchedItemMod !== undefined,
      rolledValue,
      rolledDisplay: matchedItemMod ? matchedItemMod.rolledDisplay : 'Missing',
      weight,
      points,
      reqPassed,
      notViolated,
      countMatched,
      isPseudo: false,
    });
  }

  const itemScore = round1(totalPoints);

  // Evaluate COUNT k groups across checked COUNT rows
  const countGroupBuckets = new Map<number, { memberCount: number; matchedCount: number }>();
  for (const r of rows) {
    if (!r.checked || r.mode !== 'count' || r.countGroup === undefined) continue;
    const bucket = countGroupBuckets.get(r.countGroup) ?? { memberCount: 0, matchedCount: 0 };
    bucket.memberCount += 1;
    if (r.countMatched) bucket.matchedCount += 1;
    countGroupBuckets.set(r.countGroup, bucket);
  }

  const countGroupResults: PresetEvaluationCountGroupResult[] = Array.from(
    countGroupBuckets.entries()
  )
    .sort((a, b) => a[0] - b[0])
    .map(([group, stats]) => {
      const rawMin =
        typeof countGroupMins[group] === 'number' && Number.isFinite(countGroupMins[group])
          ? Math.floor(countGroupMins[group])
          : 1;
      const requiredMin = Math.max(1, Math.min(stats.memberCount, rawMin));
      return {
        group,
        memberCount: stats.memberCount,
        matchedCount: stats.matchedCount,
        requiredMin,
        passed: stats.matchedCount >= requiredMin,
      };
    });

  let effectiveCalc = thresholdCalc;
  if (hasLocalTweaks) {
    const checkedMultipliers = rows
      .filter((r) => r.checked && r.mode !== 'not' && r.multiplier > 0)
      .map((r) => r.multiplier);
    const checkedPseudoMultipliers = rows
      .filter((r) => r.checked && r.mode !== 'not' && r.isPseudo && r.multiplier > 0)
      .map((r) => r.multiplier);
    const settingsToUse: ThresholdSettings = thresholdSettings ?? {
      targetMatchedMods: thresholdCalc.effectiveN,
      targetPerfectionPct: 85,
      manualMinOverride: thresholdCalc.isManualOverride && thresholdCalc.effectiveMin !== undefined
        ? String(thresholdCalc.effectiveMin)
        : '',
      isMinCleared: thresholdCalc.effectiveMin === undefined,
    };
    effectiveCalc = calculateWeightedSumThreshold(checkedMultipliers, settingsToUse, {
      pseudoResistanceMultipliers: checkedPseudoMultipliers,
    });
  }

  const topNMax = effectiveCalc.maxScoreN;
  const effectiveN = effectiveCalc.effectiveN;
  const perfectionPct = topNMax > 0 ? round1((itemScore / topNMax) * 100) : 0;
  const minThreshold = effectiveCalc.effectiveMin;
  const passesThreshold = minThreshold === undefined ? true : itemScore >= minThreshold;
  const allReqsPassed = rows.every((r) => (!r.checked ? true : r.reqPassed !== false));
  const allNotsPassed = rows.every((r) => (!r.checked ? true : !r.notViolated));
  const allCountsPassed = countGroupResults.every((g) => g.passed);

  return {
    categoryMismatch,
    activeCategoryLabel,
    itemScore,
    topNMax,
    effectiveN,
    perfectionPct,
    minThreshold,
    passesThreshold,
    allReqsPassed,
    allNotsPassed,
    allCountsPassed,
    countGroupResults,
    overallPassed: passesThreshold && allReqsPassed && allNotsPassed && allCountsPassed,
    hasLocalTweaks,
    rows,
  };
}

/**
 * Tab 2: Prepares the full load plan (category, defense base, base type, grouped or raw mods,
 * per-mod checkbox & multiplier overrides, min sockets, and upgrade threshold override)
 * for applying a pasted item into the editor.
 */
export function buildItemLoadPlan(params: {
  parsed: ParsedPoe2Item;
  fallbackCategoryId: string;
  fallbackDefenseSubtype: DefenseSubtype;
  database: ModDatabase;
  customMods: CustomEssenceMod[];
  maxIlvl: number;
  vmaxOverrides: VmaxOverrides;
  currentThresholdSettings: ThresholdSettings;
  options: {
    groupResistancesIntoPseudo: boolean;
    setBaseType: boolean;
    includeMinSockets: boolean;
    upgradeMode: UpgradeThresholdMode;
    rowOverrides?: Record<string, PasteModalRowOverride>;
  };
}): ItemLoadPlan {
  const {
    parsed,
    fallbackCategoryId,
    fallbackDefenseSubtype,
    database,
    customMods,
    maxIlvl,
    vmaxOverrides,
    currentThresholdSettings,
    options,
  } = params;

  const targetCategoryId =
    parsed.categoryId &&
    (database.modsByCategory[parsed.categoryId] ||
      database.categories.some((c) => c.id === parsed.categoryId))
      ? parsed.categoryId
      : fallbackCategoryId;

  const targetCategoryMeta =
    database.categories.find((c) => c.id === targetCategoryId) ??
    POE2_CATEGORIES.find((c) => c.id === targetCategoryId) ??
    database.categories[0] ??
    POE2_CATEGORIES[0];

  const targetDefenseSubtype: DefenseSubtype = targetCategoryMeta.hasDefenseSubtypes
    ? parsed.defenseSubtype ?? (parsed.categoryId === fallbackCategoryId ? fallbackDefenseSubtype : 'all')
    : 'all';

  const rawDbMods = database.modsByCategory[targetCategoryId] ?? [];
  const filteredDbMods = targetCategoryMeta.hasDefenseSubtypes
    ? rawDbMods.filter((m) => isModEligibleForDefense(m, targetDefenseSubtype))
    : rawDbMods;

  const pseudoMods = buildAllPseudoMods({
    categoryId: targetCategoryId,
    categoryMods: filteredDbMods,
    categoryBaseItems: database.basesByCategory?.[targetCategoryId],
    maxIlvl,
    tradeStats: database.tradeStats,
    statIndex: getOrBuildStatLookupIndex(database.tradeStats),
  });

  const pseudoEleMod = pseudoMods.find((m) => m.pseudoKind === 'total_ele_res') ?? null;
  const pseudoAllMod = pseudoMods.find((m) => m.pseudoKind === 'total_all_res') ?? null;

  const hasEleRes = parsed.resistances.totalEleRes > 0;
  const hasChaosRes = parsed.resistances.totalChaosRes > 0;

  // Determine whether resistances can be grouped into a Pseudo Total Resistance row
  let candidatePseudoMod: ModDefinition | null = null;
  if (hasEleRes && hasChaosRes && pseudoAllMod) {
    candidatePseudoMod = pseudoAllMod;
  } else if (hasEleRes && pseudoEleMod) {
    candidatePseudoMod = pseudoEleMod;
  }

  const canGroupResistances = candidatePseudoMod !== null;
  const shouldGroupRes = options.groupResistancesIntoPseudo && canGroupResistances;

  const rows: ItemLoadPlanRow[] = [];
  const selectedMods: SelectedModConfig[] = [];
  const addedModIds = new Set<string>();
  let hasWeightTweaks = false;

  const resolveRowOverride = (modId: string) => {
    const ov = options.rowOverrides?.[modId];
    const checked = ov?.checked ?? true;
    const multiplier =
      ov?.multiplier !== undefined && Number.isFinite(ov.multiplier) && ov.multiplier >= 0
        ? ov.multiplier
        : 1.0;
    if (!checked || Math.abs(multiplier - 1.0) > 1e-6) {
      hasWeightTweaks = true;
    }
    return { checked, multiplier };
  };

  // Add grouped Pseudo Resistance first when enabled
  if (shouldGroupRes && candidatePseudoMod && candidatePseudoMod.pseudoMeta) {
    const { checked, multiplier } = resolveRowOverride(candidatePseudoMod.id);
    const isAll = candidatePseudoMod.pseudoKind === 'total_all_res';
    const wEle = calculateFinalWeight(candidatePseudoMod.pseudoMeta.vMaxEle, multiplier);
    const wChaos = calculateFinalWeight(candidatePseudoMod.pseudoMeta.vMaxChaos ?? 0, multiplier);
    const rawTotal = isAll ? parsed.resistances.totalAllRes : parsed.resistances.totalEleRes;
    const rawPoints = isAll
      ? round1(parsed.resistances.totalEleRes * wEle + parsed.resistances.totalChaosRes * wChaos)
      : round1(parsed.resistances.totalEleRes * wEle);
    const points = checked ? rawPoints : 0;

    const rolledDisplay = isAll
      ? `${formatNumberCompact(rawTotal)}% (${formatNumberCompact(
          parsed.resistances.totalEleRes
        )}% Ele + ${formatNumberCompact(parsed.resistances.totalChaosRes)}% Chaos)`
      : parsed.resistances.implicitEleRes > 0
        ? `${formatNumberCompact(rawTotal)}% (incl. ${formatNumberCompact(
            parsed.resistances.implicitEleRes
          )}% impl)`
        : `${formatNumberCompact(rawTotal)}%`;

    addedModIds.add(candidatePseudoMod.id);
    if (checked) {
      selectedMods.push({
        modId: candidatePseudoMod.id,
        multiplier,
        required: false,
        reqMin: '',
      });
    }
    rows.push({
      mod: candidatePseudoMod,
      checked,
      multiplier,
      rolledValue: rawTotal,
      rolledDisplay,
      weight: wEle,
      points,
      isPseudo: true,
      sourceTag: 'pseudo',
    });
  }

  // Add matched individual mods from the pasted item
  const availableInTarget = new Set(
    [
      ...filteredDbMods,
      ...customMods.filter((cm) => cm.categoryId === targetCategoryId),
    ].map((m) => m.id)
  );

  for (const m of parsed.matchedMods) {
    if (shouldGroupRes && isIndividualResistanceMod(m.mod)) {
      // Skip elemental res when grouped into Ele Res, and skip Ele+Chaos when grouped into All Res
      const isChaosOnly = /chaos resistance/i.test(m.mod.text) && !/fire|cold|lightning|elemental/i.test(m.mod.text);
      if (candidatePseudoMod?.pseudoKind === 'total_all_res' || !isChaosOnly) {
        continue;
      }
    }

    if (addedModIds.has(m.mod.id)) continue;
    // Ensure mod exists in target category snapshot
    if (parsed.categoryId === targetCategoryId && !availableInTarget.has(m.mod.id) && !m.mod.isCustom) {
      continue;
    }

    const { checked, multiplier } = resolveRowOverride(m.mod.id);
    const summary = computeModRollSummary(m.mod, maxIlvl, vmaxOverrides[m.mod.id]);
    const weight = calculateFinalWeight(summary.vMax, multiplier);
    const points = checked && weight > 0 ? round1(m.rolledValue * weight) : 0;

    addedModIds.add(m.mod.id);
    if (checked) {
      selectedMods.push({
        modId: m.mod.id,
        multiplier,
        required: false,
        reqMin: '',
      });
    }
    rows.push({
      mod: m.mod,
      checked,
      multiplier,
      rolledValue: m.rolledValue,
      rolledDisplay: m.rolledDisplay,
      weight,
      points,
      isPseudo: false,
      sourceTag: m.tag,
    });
  }

  // Compute live item score & Top-N theoretical max strictly over currently checked rows
  const checkedRows = rows.filter((r) => r.checked);
  const checkedCount = checkedRows.length;
  const itemScore = round1(checkedRows.reduce((acc, r) => acc + r.points, 0));
  const pseudoChecked = checkedRows.some((r) => r.isPseudo);
  const pseudoMultipliers = checkedRows
    .filter((r) => r.isPseudo && r.multiplier > 0)
    .map((r) => r.multiplier);
  const nonPseudoCount = checkedRows.filter((r) => !r.isPseudo).length;
  const resSlotsRepresented =
    shouldGroupRes && pseudoChecked
      ? Math.max(
          1,
          Math.min(
            3,
            parsed.resistances.explicitResLineCount + (parsed.resistances.implicitResLineCount > 0 ? 1 : 0)
          )
        )
      : 0;
  const targetN =
    checkedCount === 0
      ? 1
      : Math.max(1, Math.min(6, nonPseudoCount + resSlotsRepresented));

  const activeWeightedMultipliers = checkedRows
    .filter((r) => r.multiplier > 0)
    .map((r) => r.multiplier);

  const autoCalc = calculateWeightedSumThreshold(
    activeWeightedMultipliers,
    {
      targetMatchedMods: targetN,
      targetPerfectionPct: currentThresholdSettings.targetPerfectionPct,
      manualMinOverride: '',
      isMinCleared: false,
    },
    { pseudoResistanceMultipliers: pseudoMultipliers }
  );

  const topNMax = autoCalc.maxScoreN;
  const perfectionPct = topNMax > 0 ? round1((itemScore / topNMax) * 100) : 0;

  let manualMinOverride = '';
  let resolvedMin: number | undefined = autoCalc.effectiveMin;

  if (options.upgradeMode === 'match') {
    const val = Math.round(itemScore);
    manualMinOverride = String(val);
    resolvedMin = val;
  } else if (options.upgradeMode === 'plus10') {
    const val = Math.round(itemScore * 1.1);
    manualMinOverride = String(val);
    resolvedMin = val;
  } else if (options.upgradeMode === 'plus20') {
    const val = Math.round(itemScore * 1.2);
    manualMinOverride = String(val);
    resolvedMin = val;
  }

  const canApplyMinSockets =
    parsed.sockets > 0 && targetCategoryMeta.group !== 'jewellery' && targetCategoryMeta.id !== 'armour.quiver';

  return {
    targetCategoryId,
    targetCategoryMeta,
    targetDefenseSubtype,
    targetBaseType: options.setBaseType && parsed.baseType ? parsed.baseType : '',
    targetMinSockets: options.includeMinSockets && canApplyMinSockets ? String(parsed.sockets) : '',
    selectedMods,
    rows,
    checkedCount,
    hasWeightTweaks,
    targetN,
    itemScore,
    topNMax,
    perfectionPct,
    autoMin: autoCalc.calculatedMin,
    resolvedMin,
    manualMinOverride,
    canGroupResistances,
    groupedPseudoKind:
      shouldGroupRes &&
      (candidatePseudoMod?.pseudoKind === 'total_all_res' ||
        candidatePseudoMod?.pseudoKind === 'total_ele_res')
        ? candidatePseudoMod.pseudoKind
        : null,
    canApplyMinSockets,
  };
}
