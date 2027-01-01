import {
  POE2_CATEGORIES,
  getCategoryAffixCaps,
  getCategoryById,
  hasBaseTypeTagFiltering,
  isSocketableCategory,
  isWaystoneCategory,
} from '../data/categories';
import {
  BaseItemEntry,
  CountGroupMins,
  CustomEssenceMod,
  DefenseSubtype,
  HolisticTargetMode,
  HolisticTargetState,
  ItemCategoryMeta,
  ManualStatMappings,
  ModConstraintMode,
  ModDatabase,
  ModDefinition,
  SelectedModConfig,
  ThresholdSettings,
  VmaxOverrides,
} from '../types/poe2';
import {
  DEFAULT_HOLISTIC_TARGET,
  HolisticCalculationResult,
  HolisticItemBenchmark,
  autoDetectHolisticModeForItem,
  calculateHolisticTarget,
  evaluateItemAgainstHolisticResult,
  getActiveHolisticLocalModIds,
  getHolisticKind,
  getHolisticModeLabel,
} from './holisticEngine';
import {
  ItemEquipmentSimulationBase,
  createEmptySimulationBase,
  formatHolisticRawDiffNote,
} from './itemRuneSimulator';
import { resolveModConstraintMode } from './modConstraintMode';
import { mergeCategoryModsWithCustom } from './presetsStorage';
import {
  buildAllPseudoMods,
  getActivePseudoCoverage,
  isModCoveredByPseudo,
} from './pseudoResistances';
import { isNormalRareDroppableBase, resolveCategoryFromEssenceClass } from './repoeParser';
import {
  getOrBuildStatLookupIndex,
  normalizeStatTemplate,
  resolveModTradeStat,
  stripLocalSuffix,
} from './statMatcher';
import {
  ThresholdCalculationResult,
  calculateFinalWeight,
  calculateSignedModWeight,
  calculateWeightedSumThreshold,
  computeModRollSummary,
  formatNumberCompact,
  isModEligibleForBaseType,
  isModEligibleForDefense,
  parseWaystoneMinScore,
} from './weightCalculator';

export type ItemLineTag =
  | 'explicit'
  | 'implicit'
  | 'rune'
  | 'enchant'
  | 'fractured'
  | 'desecrated'
  | 'crafted';

export type IgnoredLineReason = 'rune' | 'bonded' | 'enchant' | 'implicit' | 'unmatched';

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
  signedRolledValue?: number;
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
  fireRes?: number;
  coldRes?: number;
  lightningRes?: number;
  chaosRes?: number;
  implicitFireRes?: number;
  implicitColdRes?: number;
  implicitLightningRes?: number;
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
  implicitCount: number;
  prefixCount: number;
  suffixCount: number;
  explicitCount: number;
  emptyPrefixCount: number;
  emptySuffixCount: number;
  emptyModCount: number;
}

export interface ParsedItemHolisticStats {
  quality: number;
  rawArmour: number;
  rawEvasion: number;
  rawEnergyShield: number;
  rawPdps: number;
  rawEdps: number;
  rawChaosDps?: number;
  rawTotalDps: number;
  rawAps: number;
  normalizedArmour: number;
  normalizedEvasion: number;
  normalizedEnergyShield: number;
  normalizedPdps: number;
  normalizedEdps: number;
  normalizedChaosDps?: number;
  normalizedTotalDps: number;
  hasRuneLocalMods: boolean;
  usedBaseFormula: boolean;
  diffNote: string | null;
  simBase?: ItemEquipmentSimulationBase;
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
  waystoneTier?: number | null;
  sockets: number;
  socketedRuneCount?: number;
  isCorrupted: boolean;
  matchedMods: MatchedItemMod[];
  resistances: ParsedResistanceTotals;
  pseudoTotals: ParsedPseudoTotals;
  holisticStats: ParsedItemHolisticStats;
  ignoredLines: IgnoredItemLine[];
}

export interface ParsePoe2ItemOptions {
  includeSocketedRunes?: boolean;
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
  isCoveredByPseudo?: boolean;
  isCoveredByHolistic?: boolean;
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
  holisticBenchmark: HolisticItemBenchmark | null;
  holisticPassed: boolean;
  overallPassed: boolean;
  hasLocalTweaks: boolean;
  isWaystoneSignedScoring?: boolean;
  waystoneBonusCount?: number;
  waystonePenaltyCount?: number;
  rows: PresetEvaluationRow[];
}

export type UpgradeThresholdMode = 'auto' | 'match' | 'plus10' | 'plus20';
export type HolisticUpgradeOffset = 0 | 5 | 10;

export interface ItemLoadPlanRow {
  mod: ModDefinition;
  checked: boolean;
  multiplier: number;
  rolledValue: number;
  rolledDisplay: string;
  weight: number;
  points: number;
  isPseudo: boolean;
  inHolistic: boolean;
  sourceTag: ItemLineTag | 'pseudo';
}

export interface ItemLoadPlanHolistic {
  supported: boolean;
  enabled: boolean;
  mode: Exclude<HolisticTargetMode, 'off'> | null;
  modeLabel: string;
  benchmark: HolisticItemBenchmark | null;
  upgradeOffset: HolisticUpgradeOffset;
  targetPerfectionPct: number;
  targetState: HolisticTargetState;
  previewFloorsByOffset: Record<HolisticUpgradeOffset, { pct: number; summary: string }>;
  diffNote: string | null;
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
  groupedPseudoKind: 'total_ele_res' | null;
  canApplyMinSockets: boolean;
  holisticPlan: ItemLoadPlanHolistic;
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
  jewels: 'jewel.standard',
  jewel: 'jewel.standard',
  'time-lost jewel': 'jewel.timelost',
  'time-lost jewels': 'jewel.timelost',
  charms: 'flask.charm',
  charm: 'flask.charm',
  'utility flasks': 'flask.charm',
  'life flasks': 'flask.life',
  'life flask': 'flask.life',
  'mana flasks': 'flask.mana',
  'mana flask': 'flask.mana',
  tablets: 'map.tablet',
  tablet: 'map.tablet',
  'precursor tablets': 'map.tablet',
  'precursor tablet': 'map.tablet',
  relics: 'sanctum.relic',
  relic: 'sanctum.relic',
  waystones: 'map.waystone',
  waystone: 'map.waystone',
  maps: 'map.waystone',
  map: 'map.waystone',
};

const HEADER_METADATA_PREFIXES = [
  'item class:',
  'rarity:',
  'quality:',
  'waystone tier:',
  'waystone drop chance:',
  'monster pack size:',
  'item rarity:',
  'rare monsters:',
  'magic monsters:',
  'revives available:',
  'delirious:',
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
  'radius:',
  'limited to:',
  'note:',
  'area level:',
  'recovers ',
  'lasts ',
  'consumes ',
  'currently has ',
  'uses remaining:',
  'used when ',
  'charges:',
  'stack size:',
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

function resolvePoe2ItemClass(
  rawClass: string,
  categories?: ItemCategoryMeta[]
): string | null {
  const trimmed = rawClass.trim();
  if (!trimmed) return null;
  const direct = resolveCategoryFromEssenceClass(trimmed, { categories });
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

export function isBondedModLine(line: string): boolean {
  return /^bonded\s*:/i.test(line.trim());
}

/**
 * Computes the accurate number of socketed runes on an item.
 * Never counts `Bonded:` lines (caller passes only non-bonded rune lines).
 * When non-bonded `(rune)` lines exist and `sockets > 0` (e.g. `Sockets: S S` with two identical
 * runes merged into a single `+36% to Cold Resistance (rune)` line), uses `sockets` so merged
 * runes report `2R` instead of `1R`, and multi-line Soul Cores never exceed `sockets`.
 */
export function computeEffectiveSocketedRuneCount(
  sockets: number,
  nonBondedRuneLineCount: number
): number {
  if (nonBondedRuneLineCount <= 0) return 0;
  if (sockets > 0) return sockets;
  return nonBondedRuneLineCount;
}

function classifyResistanceLine(cleanedLine: string): {
  eleRes: number;
  chaosRes: number;
  fireRes: number;
  coldRes: number;
  lightningRes: number;
} | null {
  const m = cleanedLine.match(/^([+-]?\d+(?:\.\d+)?)%\s+to\s+(.+)$/i);
  if (!m) return null;
  const val = Math.abs(Number(m[1]));
  if (!Number.isFinite(val) || val <= 0) return null;
  const rest = m[2].trim().toLowerCase();

  if (rest === 'all elemental resistances' || rest === 'all elemental resistance') {
    return { eleRes: val * 3, chaosRes: 0, fireRes: val, coldRes: val, lightningRes: val };
  }
  if (
    rest === 'all elemental and chaos resistances' ||
    rest === 'all elemental and chaos resistance' ||
    rest === 'all resistances' ||
    rest === 'all resistance'
  ) {
    return { eleRes: val * 3, chaosRes: val, fireRes: val, coldRes: val, lightningRes: val };
  }
  if (rest === 'fire resistance') {
    return { eleRes: val, chaosRes: 0, fireRes: val, coldRes: 0, lightningRes: 0 };
  }
  if (rest === 'cold resistance') {
    return { eleRes: val, chaosRes: 0, fireRes: 0, coldRes: val, lightningRes: 0 };
  }
  if (rest === 'lightning resistance') {
    return { eleRes: val, chaosRes: 0, fireRes: 0, coldRes: 0, lightningRes: val };
  }
  if (rest === 'chaos resistance') {
    return { eleRes: 0, chaosRes: val, fireRes: 0, coldRes: 0, lightningRes: 0 };
  }

  const dual = rest.match(/^(fire|cold|lightning|chaos)\s+and\s+(fire|cold|lightning|chaos)\s+resistances?$/);
  if (dual && dual[1] !== dual[2]) {
    const pair = new Set([dual[1], dual[2]]);
    const fireRes = pair.has('fire') ? val : 0;
    const coldRes = pair.has('cold') ? val : 0;
    const lightningRes = pair.has('lightning') ? val : 0;
    const chaosRes = pair.has('chaos') ? val : 0;
    return {
      eleRes: fireRes + coldRes + lightningRes,
      chaosRes,
      fireRes,
      coldRes,
      lightningRes,
    };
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
  const normalizeLegacyBaseAlias = (s: string): string => {
    const trimmed = stripSuperior(s);
    if (/^precursor\s+tablet$/i.test(trimmed)) return 'Irradiated Tablet';
    if (/\bprecursor\s+tablet$/i.test(trimmed)) {
      return trimmed.replace(/\s+precursor\s+tablet$/i, ' Tablet');
    }
    return trimmed;
  };
  const basesByLenDesc = [...bases].sort((a, b) => b.name.length - a.name.length);
  const exactBaseMap = new Map(bases.map((b) => [b.name.toLowerCase(), b]));

  const isMultiLineRarity =
    rarity !== null && /^(rare|unique)$/i.test(rarity) && identityLines.length >= 2;

  if (isMultiLineRarity) {
    const itemName = identityLines[0];
    const rawBase = stripSuperior(identityLines[1]);
    const matched =
      exactBaseMap.get(rawBase.toLowerCase()) ??
      exactBaseMap.get(normalizeLegacyBaseAlias(rawBase).toLowerCase()) ??
      null;
    return {
      itemName,
      baseType: matched ? matched.name : rawBase,
      matchedBaseEntry: matched,
    };
  }

  // Normal / Magic (or single-line Rare header)
  const rawLine = identityLines[0];
  const stripped = stripSuperior(rawLine);
  const exact =
    exactBaseMap.get(stripped.toLowerCase()) ??
    exactBaseMap.get(normalizeLegacyBaseAlias(stripped).toLowerCase());
  if (exact) {
    return { itemName: rawLine, baseType: exact.name, matchedBaseEntry: exact };
  }

  // Longest matching base name substring for Magic items like `Vigorous Expert Steel Plate of the Titan`
  const lowerStripped = stripped.toLowerCase();
  const normalizedMagicStripped = lowerStripped.replace(/\bprecursor\s+tablet\b/g, 'tablet');
  for (const entry of basesByLenDesc) {
    const baseLower = entry.name.toLowerCase();
    for (const candidateStr of [lowerStripped, normalizedMagicStripped]) {
      const idx = candidateStr.indexOf(baseLower);
      if (idx !== -1) {
        const beforeOk = idx === 0 || /\s/.test(candidateStr[idx - 1]);
        const afterIdx = idx + baseLower.length;
        const afterOk = afterIdx === candidateStr.length || /\s/.test(candidateStr[afterIdx]);
        if (beforeOk && afterOk) {
          return { itemName: rawLine, baseType: entry.name, matchedBaseEntry: entry };
        }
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

  // For corrupted implicits & Vaal corruption enchants, restrict strictly to corrupted (`VAAL`) pool
  if (tag === 'implicit' || tag === 'enchant') {
    const corruptedOnly = candidates.filter((m) => m.pool === 'corrupted');
    if (corruptedOnly.length === 0) return null;
    candidates = corruptedOnly;
  } else {
    // Non-implicit/non-enchant lines must NEVER match Vaal corrupted mods or virtual pseudo rows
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
      if (mod.pool === 'otherworldly') return 95;
      if (mod.pool === 'base') return 60;
      if (mod.pool === 'genesis') return 50;
      if (mod.pool === 'essence') return 40;
      return 20;
    }
    if (tag === 'implicit' || tag === 'enchant') {
      return mod.pool === 'corrupted' ? 100 : 0;
    }
    // explicit / fractured / crafted
    if (mod.pool === 'base') return 100;
    if (mod.pool === 'genesis') return 85;
    if (mod.pool === 'essence' && !mod.isCustom) return 80;
    if (mod.isCustom) return 70;
    if (mod.pool === 'otherworldly') return 60;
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
  customMods: CustomEssenceMod[] = [],
  options: ParsePoe2ItemOptions = {}
): ParsedPoe2Item {
  const includeSocketedRunes = options.includeSocketedRunes === true;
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
    fireRes: 0,
    coldRes: 0,
    lightningRes: 0,
    chaosRes: 0,
    implicitFireRes: 0,
    implicitColdRes: 0,
    implicitLightningRes: 0,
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
    implicitCount: 0,
    prefixCount: 0,
    suffixCount: 0,
    explicitCount: 0,
    emptyPrefixCount: 3,
    emptySuffixCount: 3,
    emptyModCount: 6,
  };

  const emptyHolisticStats: ParsedItemHolisticStats = {
    quality: 0,
    rawArmour: 0,
    rawEvasion: 0,
    rawEnergyShield: 0,
    rawPdps: 0,
    rawEdps: 0,
    rawChaosDps: 0,
    rawTotalDps: 0,
    rawAps: 0,
    normalizedArmour: 0,
    normalizedEvasion: 0,
    normalizedEnergyShield: 0,
    normalizedPdps: 0,
    normalizedEdps: 0,
    normalizedChaosDps: 0,
    normalizedTotalDps: 0,
    hasRuneLocalMods: false,
    usedBaseFormula: false,
    diffNote: null,
    simBase: createEmptySimulationBase(),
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
      holisticStats: emptyHolisticStats,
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
      holisticStats: emptyHolisticStats,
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

  const activeCategories = database.categories.length > 0 ? database.categories : POE2_CATEGORIES;
  let categoryId = itemClassRaw ? resolvePoe2ItemClass(itemClassRaw, activeCategories) : null;

  // Split PoE 2 `Item Class: Jewels` cleanly into `jewel.timelost` vs `jewel.standard`
  // using either a `Time-Lost ...` base header line or a `Radius:` property line.
  if (categoryId === 'jewel.standard') {
    const hasTimeLostHeader = headerLines.some((l) => /\btime[-\s]?lost\b/i.test(l));
    const hasRadiusSectionLine = rawSections
      .slice(1)
      .some((sec) => sec.some((l) => /^Radius:\s*/i.test(l)));
    if (hasTimeLostHeader || hasRadiusSectionLine) {
      categoryId = 'jewel.timelost';
    }
  }

  let categoryBases = categoryId
    ? (database.basesByCategory?.[categoryId] ?? []).filter((b) => isNormalRareDroppableBase(b))
    : [];
  let { itemName, baseType, matchedBaseEntry } = detectBaseItemFromHeader(
    headerLines,
    rarity,
    categoryBases
  );

  // Secondary fallback: if Item Class was unrecognized or omitted (e.g. a brand-new Patch 1.0 class),
  // look up the pasted item's baseType across all indexed categories in `database.basesByCategory`.
  if (!categoryId && database.basesByCategory) {
    for (const [candidateCatId, entries] of Object.entries(database.basesByCategory)) {
      const droppable = entries.filter((b) => isNormalRareDroppableBase(b));
      if (droppable.length === 0) continue;
      const detected = detectBaseItemFromHeader(headerLines, rarity, droppable);
      if (detected.matchedBaseEntry) {
        categoryId = candidateCatId;
        categoryBases = droppable;
        itemName = detected.itemName;
        baseType = detected.baseType;
        matchedBaseEntry = detected.matchedBaseEntry;
        break;
      }
    }
  }

  const categoryMeta = categoryId
    ? activeCategories.find((c) => c.id === categoryId) ??
      POE2_CATEGORIES.find((c) => c.id === categoryId)
    : undefined;

  // 2. Scan remaining sections for item metadata (ilvl, waystone tier, sockets, corrupted, quality, defences, weapon DPS) + candidate mod lines
  let itemLevel: number | null = null;
  let waystoneTier: number | null = null;
  if (baseType) {
    const baseTierMatch = baseType.match(/\bWaystone\s*\(\s*Tier\s*(\d+)\s*\)/i);
    if (baseTierMatch) {
      const t = Number(baseTierMatch[1]);
      if (Number.isInteger(t) && t >= 1 && t <= 16) waystoneTier = t;
    }
  }
  let sockets = 0;
  // Pre-scan for `Corrupted` flag because it appears in the final section of PoE 2 clipboard text,
  // while Vaal corruption `(enchant)` lines appear near the top.
  let isCorrupted = rawSections
    .slice(1)
    .some((sec) =>
      sec.some((raw) => /^corrupted$/i.test(raw.replace(/\s*\(augmented\)/gi, '').trim()))
    );
  let headerQuality = 0;
  let headerArmour = 0;
  let headerEvasion = 0;
  let headerEnergyShield = 0;
  let headerPhysMin = 0;
  let headerPhysMax = 0;
  let headerEleMin = 0;
  let headerEleMax = 0;
  let headerChaosMin = 0;
  let headerChaosMax = 0;
  let headerAps = 0;
  let headerHasArmour = false;
  let headerHasEvasion = false;
  let headerHasEnergyShield = false;

  const candidateModLines: Array<{ raw: string; cleaned: string; tag: ItemLineTag }> = [];
  const runeLines: string[] = [];
  const ignoredLines: IgnoredItemLine[] = [];

  const parseDamageRangesMinMax = (rawVal: string): { min: number; max: number } => {
    let totalMin = 0;
    let totalMax = 0;
    const regex = /(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(rawVal)) !== null) {
      const lo = Number(m[1]);
      const hi = Number(m[2]);
      if (Number.isFinite(lo) && Number.isFinite(hi)) {
        totalMin += lo;
        totalMax += hi;
      }
    }
    return { min: totalMin, max: totalMax };
  };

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

      // Quality: +20%
      const qualityMatch = cleanedNoAug.match(/^Quality:\s*\+?(\d+(?:\.\d+)?)%/i);
      if (qualityMatch) {
        const qVal = Number(qualityMatch[1]);
        if (Number.isFinite(qVal) && qVal >= 0) headerQuality = qVal;
        continue;
      }

      // Waystone Tier: 15
      const waystoneTierMatch = cleanedNoAug.match(/^Waystone\s+Tier:\s*(\d+)/i);
      if (waystoneTierMatch) {
        const t = Number(waystoneTierMatch[1]);
        if (Number.isInteger(t) && t >= 1 && t <= 16) {
          waystoneTier = t;
          if (!categoryId) {
            categoryId = 'map.waystone';
          }
        }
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

      // Base defense header detection + numeric values
      const arMatch = cleanedNoAug.match(/^Armour:\s*(\d+(?:\.\d+)?)/i);
      if (arMatch) {
        headerHasArmour = true;
        headerArmour = Math.max(0, Math.round(Number(arMatch[1]) || 0));
        continue;
      }
      const evMatch = cleanedNoAug.match(/^Evasion Rating:\s*(\d+(?:\.\d+)?)/i);
      if (evMatch) {
        headerHasEvasion = true;
        headerEvasion = Math.max(0, Math.round(Number(evMatch[1]) || 0));
        continue;
      }
      const esMatch = cleanedNoAug.match(/^Energy Shield:\s*(\d+(?:\.\d+)?)/i);
      if (esMatch) {
        headerHasEnergyShield = true;
        headerEnergyShield = Math.max(0, Math.round(Number(esMatch[1]) || 0));
        continue;
      }

      // Weapon header damage & APS detection
      const physDmgMatch = cleanedNoAug.match(/^Physical Damage:\s*(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/i);
      if (physDmgMatch) {
        headerPhysMin = Number(physDmgMatch[1]) || 0;
        headerPhysMax = Number(physDmgMatch[2]) || 0;
        continue;
      }
      const eleDmgMatch = cleanedNoAug.match(/^(?:Elemental|Fire|Cold|Lightning) Damage:\s*(.+)$/i);
      if (eleDmgMatch) {
        const range = parseDamageRangesMinMax(eleDmgMatch[1]);
        headerEleMin += range.min;
        headerEleMax += range.max;
        continue;
      }
      const chaosDmgMatch = cleanedNoAug.match(/^Chaos Damage:\s*(.+)$/i);
      if (chaosDmgMatch) {
        const range = parseDamageRangesMinMax(chaosDmgMatch[1]);
        headerChaosMin += range.min;
        headerChaosMax += range.max;
        continue;
      }
      const apsMatch = cleanedNoAug.match(/^Attacks per Second:\s*(\d+(?:\.\d+)?)/i);
      if (apsMatch) {
        const apsVal = Number(apsMatch[1]);
        if (Number.isFinite(apsVal) && apsVal > 0) headerAps = apsVal;
        continue;
      }

      if (
        isRequirementsSection ||
        isHeaderMetadataLine(cleanedNoAug) ||
        /^Place into an allocated Jewel Socket/i.test(cleanedNoAug) ||
        /^Right click to drink\b/i.test(cleanedNoAug) ||
        /^Can only hold charges while in belt\b/i.test(cleanedNoAug) ||
        /^Can be used in a personal Map Device\b/i.test(cleanedNoAug) ||
        /^Place into a (?:completed )?Tower\b/i.test(cleanedNoAug) ||
        /^Place this item on the Relic Altar\b/i.test(cleanedNoAug) ||
        /^\d+\s+Maps in Range\b/i.test(cleanedNoAug)
      ) {
        continue;
      }

      const { cleaned, tag, isAdvancedMetaLine } = cleanClipboardModLine(rawLine);
      if (isAdvancedMetaLine || !cleaned) {
        continue;
      }

      // Bonded: conditional rune bonuses (e.g. `Bonded: +40 to maximum Life (rune)`) are ALWAYS ignored
      // and never counted as socketed runes, explicit mods, resistances, or Holistic scaling.
      if (isBondedModLine(cleaned) || isBondedModLine(rawLine)) {
        ignoredLines.push({
          rawText: rawLine,
          cleanedText: cleaned,
          reason: 'bonded',
          note: 'Bonded rune bonus (conditional, ignored)',
        });
        continue;
      }

      // Socketed runes: excluded by default (20% Q, 0 Runes); included when options.includeSocketedRunes is true
      if (tag === 'rune') {
        runeLines.push(cleaned);
        if (includeSocketedRunes) {
          candidateModLines.push({ raw: rawLine, cleaned, tag: 'rune' });
        } else {
          ignoredLines.push({
            rawText: rawLine,
            cleanedText: cleaned,
            reason: 'rune',
            note: 'Socketed rune (excluded from explicit, pseudo & holistic weights)',
          });
        }
        continue;
      }

      if (tag === 'enchant') {
        if (isCorrupted || categoryId === 'map.waystone') {
          // Vaal corruption outcomes (and Instilled Delirium enchants on Waystones) route to the `corrupted` / `enchant` pool
          candidateModLines.push({ raw: rawLine, cleaned, tag: 'enchant' });
        } else {
          ignoredLines.push({
            rawText: rawLine,
            cleanedText: cleaned,
            reason: 'enchant',
            note: 'Enchantment (excluded from explicit weights)',
          });
        }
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
      resistances.fireRes = (resistances.fireRes ?? 0) + resContribution.fireRes;
      resistances.coldRes = (resistances.coldRes ?? 0) + resContribution.coldRes;
      resistances.lightningRes = (resistances.lightningRes ?? 0) + resContribution.lightningRes;
      resistances.chaosRes = (resistances.chaosRes ?? 0) + resContribution.chaosRes;
      if (itemLine.tag === 'implicit' || itemLine.tag === 'enchant') {
        resistances.implicitEleRes += resContribution.eleRes;
        resistances.implicitChaosRes += resContribution.chaosRes;
        resistances.implicitFireRes = (resistances.implicitFireRes ?? 0) + resContribution.fireRes;
        resistances.implicitColdRes = (resistances.implicitColdRes ?? 0) + resContribution.coldRes;
        resistances.implicitLightningRes =
          (resistances.implicitLightningRes ?? 0) + resContribution.lightningRes;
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
        reason:
          itemLine.tag === 'enchant'
            ? 'enchant'
            : itemLine.tag === 'implicit'
              ? 'implicit'
              : 'unmatched',
        note:
          itemLine.tag === 'enchant'
            ? 'Enchantment (not in Vaal corruption pool)'
            : itemLine.tag === 'implicit'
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
    let signedRolledValue: number | undefined;
    let rolledDisplay = itemLine.cleaned;

    if (bestMod.isRangeMod && numbers.length >= 2) {
      const a = Math.abs(numbers[0]);
      const b = Math.abs(numbers[1]);
      rolledValue = Math.round(((a + b) / 2) * 100) / 100;
      rolledDisplay = `${formatNumberCompact(a)}–${formatNumberCompact(b)} (avg ${formatNumberCompact(
        rolledValue
      )})`;
    } else if (numbers.length >= 1) {
      const isNegativeLine = itemLine.cleaned.trimStart().startsWith('-') || numbers[0] < 0;
      rolledValue = Math.abs(numbers[0]);
      signedRolledValue = isNegativeLine ? -rolledValue : rolledValue;
      const hasPct = itemLine.cleaned.includes('%');
      const hasPlus = itemLine.cleaned.startsWith('+');
      rolledDisplay = `${isNegativeLine ? '-' : hasPlus ? '+' : ''}${formatNumberCompact(rolledValue)}${hasPct ? '%' : ''}`;
    }

    const existing = matchedByModId.get(bestMod.id);
    if (existing) {
      existing.rolledValue = Math.round((existing.rolledValue + rolledValue) * 100) / 100;
      if (signedRolledValue !== undefined) {
        const prevSigned = existing.signedRolledValue ?? existing.rolledValue;
        existing.signedRolledValue = Math.round((prevSigned + signedRolledValue) * 100) / 100;
      }
      existing.rolledDisplay = formatNumberCompact(
        existing.signedRolledValue !== undefined ? existing.signedRolledValue : existing.rolledValue
      );
    } else {
      matchedByModId.set(bestMod.id, {
        mod: bestMod,
        rawLine: itemLine.raw,
        cleanedLine: itemLine.cleaned,
        tag: itemLine.tag,
        rolledValue,
        ...(signedRolledValue !== undefined ? { signedRolledValue } : {}),
        rolledDisplay,
        numbers,
      });
    }
  }

  resistances.totalEleRes = Math.round((resistances.explicitEleRes + resistances.implicitEleRes) * 10) / 10;
  resistances.totalChaosRes =
    Math.round((resistances.explicitChaosRes + resistances.implicitChaosRes) * 10) / 10;
  resistances.totalAllRes = Math.round((resistances.totalEleRes + resistances.totalChaosRes) * 10) / 10;
  resistances.fireRes = round1(resistances.fireRes ?? 0);
  resistances.coldRes = round1(resistances.coldRes ?? 0);
  resistances.lightningRes = round1(resistances.lightningRes ?? 0);
  resistances.chaosRes = round1(resistances.chaosRes ?? 0);
  resistances.implicitFireRes = round1(resistances.implicitFireRes ?? 0);
  resistances.implicitColdRes = round1(resistances.implicitColdRes ?? 0);
  resistances.implicitLightningRes = round1(resistances.implicitLightningRes ?? 0);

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

  // Modifier & Empty-Slot counts for native PoE 2 modifier-count pseudos (socketed runes & enchants are never explicit affixes)
  let implicitLineCount = 0;
  let explicitLineCount = 0;
  for (const itemLine of candidateModLines) {
    if (itemLine.tag === 'rune' || itemLine.tag === 'enchant') continue;
    if (itemLine.tag === 'implicit') implicitLineCount += 1;
    else explicitLineCount += 1;
  }
  let matchedPrefixCount = 0;
  let matchedSuffixCount = 0;
  for (const matched of matchedByModId.values()) {
    if (matched.tag === 'implicit' || matched.tag === 'enchant' || matched.tag === 'rune') continue;
    if (matched.mod.affixType === 'prefix') matchedPrefixCount += 1;
    else if (matched.mod.affixType === 'suffix') matchedSuffixCount += 1;
  }
  const affixCaps = getCategoryAffixCaps(categoryMeta);
  const prefixCount = Math.min(affixCaps.maxPrefixes, matchedPrefixCount);
  const suffixCount = Math.min(affixCaps.maxSuffixes, matchedSuffixCount);
  const explicitCount = Math.min(
    affixCaps.maxExplicitMods,
    Math.max(prefixCount + suffixCount, explicitLineCount)
  );
  pseudoTotals.implicitCount = implicitLineCount;
  pseudoTotals.prefixCount = prefixCount;
  pseudoTotals.suffixCount = suffixCount;
  pseudoTotals.explicitCount = explicitCount;
  pseudoTotals.emptyPrefixCount = Math.max(0, affixCaps.maxPrefixes - prefixCount);
  pseudoTotals.emptySuffixCount = Math.max(0, affixCaps.maxSuffixes - suffixCount);
  pseudoTotals.emptyModCount = Math.max(0, affixCaps.maxExplicitMods - explicitCount);

  // 5. Compute Holistic Defence & Weapon DPS normalized to 20% Quality (0 Runes by default, or keeping socketed runes if toggled)
  const holisticStats = computeNormalizedItemHolisticStats({
    categoryId,
    categories: activeCategories,
    matchedBaseEntry,
    headerQuality,
    headerArmour,
    headerEvasion,
    headerEnergyShield,
    headerPhysMin,
    headerPhysMax,
    headerEleMin,
    headerEleMax,
    headerChaosMin,
    headerChaosMax,
    headerAps,
    nonRuneModLines: candidateModLines
      .filter((c) => c.tag !== 'rune')
      .map((c) => c.cleaned),
    runeLines,
    includeSocketedRunes,
  });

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
    ...(waystoneTier !== null ? { waystoneTier } : {}),
    sockets,
    socketedRuneCount: computeEffectiveSocketedRuneCount(sockets, runeLines.length),
    isCorrupted,
    matchedMods: Array.from(matchedByModId.values()),
    resistances,
    pseudoTotals,
    holisticStats,
    ignoredLines,
  };
}

interface LocalParsedAffixSums {
  flatAr: number;
  flatEv: number;
  flatEs: number;
  incAr: number;
  incEv: number;
  incEs: number;
  flatPhysMin: number;
  flatPhysMax: number;
  flatPhysAvg: number;
  flatEleMin: number;
  flatEleMax: number;
  flatEleAvg: number;
  flatChaosMin: number;
  flatChaosMax: number;
  incPhys: number;
  incAs: number;
  matchedAny: boolean;
}

const CLIPBOARD_GLOBAL_REJECT_RE =
  /\b(from equipped|to attacks|with attacks|to spells|minions|while|if you|recently|as extra|with bows|with maces|with swords|with axes|with spears|with crossbows|with quarterstaves)\b/i;

function sumLocalHolisticLines(lines: string[], isWeapon: boolean): LocalParsedAffixSums {
  const sums: LocalParsedAffixSums = {
    flatAr: 0,
    flatEv: 0,
    flatEs: 0,
    incAr: 0,
    incEv: 0,
    incEs: 0,
    flatPhysMin: 0,
    flatPhysMax: 0,
    flatPhysAvg: 0,
    flatEleMin: 0,
    flatEleMax: 0,
    flatEleAvg: 0,
    flatChaosMin: 0,
    flatChaosMax: 0,
    incPhys: 0,
    incAs: 0,
    matchedAny: false,
  };

  for (const rawLine of lines) {
    const line = rawLine.replace(/\s*\(local\)\s*$/i, '').trim();
    if (!line || CLIPBOARD_GLOBAL_REJECT_RE.test(line)) continue;

    if (!isWeapon) {
      let m: RegExpMatchArray | null;
      if ((m = line.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+armour$/i))) {
        sums.flatAr += Number(m[1]);
        sums.matchedAny = true;
      } else if ((m = line.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+evasion(?:\s+rating)?$/i))) {
        sums.flatEv += Number(m[1]);
        sums.matchedAny = true;
      } else if ((m = line.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+(?:maximum\s+)?energy\s+shield$/i))) {
        sums.flatEs += Number(m[1]);
        sums.matchedAny = true;
      } else if ((m = line.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+armour\s+and\s+evasion(?:\s+rating)?$/i))) {
        const v = Number(m[1]);
        sums.flatAr += v;
        sums.flatEv += v;
        sums.matchedAny = true;
      } else if ((m = line.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+armour\s+and\s+(?:maximum\s+)?energy\s+shield$/i))) {
        const v = Number(m[1]);
        sums.flatAr += v;
        sums.flatEs += v;
        sums.matchedAny = true;
      } else if ((m = line.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+evasion(?:\s+rating)?\s+and\s+(?:maximum\s+)?energy\s+shield$/i))) {
        const v = Number(m[1]);
        sums.flatEv += v;
        sums.flatEs += v;
        sums.matchedAny = true;
      } else if ((m = line.match(/^\+?(\d+(?:\.\d+)?)%\s+increased\s+armour$/i))) {
        sums.incAr += Number(m[1]);
        sums.matchedAny = true;
      } else if ((m = line.match(/^\+?(\d+(?:\.\d+)?)%\s+increased\s+evasion(?:\s+rating)?$/i))) {
        sums.incEv += Number(m[1]);
        sums.matchedAny = true;
      } else if ((m = line.match(/^\+?(\d+(?:\.\d+)?)%\s+increased\s+(?:maximum\s+)?energy\s+shield$/i))) {
        sums.incEs += Number(m[1]);
        sums.matchedAny = true;
      } else if ((m = line.match(/^\+?(\d+(?:\.\d+)?)%\s+increased\s+armour\s+and\s+evasion(?:\s+rating)?$/i))) {
        const v = Number(m[1]);
        sums.incAr += v;
        sums.incEv += v;
        sums.matchedAny = true;
      } else if ((m = line.match(/^\+?(\d+(?:\.\d+)?)%\s+increased\s+armour\s+and\s+(?:maximum\s+)?energy\s+shield$/i))) {
        const v = Number(m[1]);
        sums.incAr += v;
        sums.incEs += v;
        sums.matchedAny = true;
      } else if ((m = line.match(/^\+?(\d+(?:\.\d+)?)%\s+increased\s+evasion(?:\s+rating)?\s+and\s+(?:maximum\s+)?energy\s+shield$/i))) {
        const v = Number(m[1]);
        sums.incEv += v;
        sums.incEs += v;
        sums.matchedAny = true;
      } else if (
        (m = line.match(
          /^\+?(\d+(?:\.\d+)?)%\s+increased\s+armour,\s*evasion(?:\s+rating)?,?\s+and\s+(?:maximum\s+)?energy\s+shield$/i
        ))
      ) {
        const v = Number(m[1]);
        sums.incAr += v;
        sums.incEv += v;
        sums.incEs += v;
        sums.matchedAny = true;
      }
    } else {
      let m: RegExpMatchArray | null;
      if ((m = line.match(/^adds\s+(\d+(?:\.\d+)?)\s+to\s+(\d+(?:\.\d+)?)\s+physical\s+damage$/i))) {
        const lo = Number(m[1]);
        const hi = Number(m[2]);
        sums.flatPhysMin += lo;
        sums.flatPhysMax += hi;
        sums.flatPhysAvg += (lo + hi) / 2;
        sums.matchedAny = true;
      } else if (
        (m = line.match(/^adds\s+(\d+(?:\.\d+)?)\s+to\s+(\d+(?:\.\d+)?)\s+(?:fire|cold|lightning)\s+damage$/i))
      ) {
        const lo = Number(m[1]);
        const hi = Number(m[2]);
        sums.flatEleMin += lo;
        sums.flatEleMax += hi;
        sums.flatEleAvg += (lo + hi) / 2;
        sums.matchedAny = true;
      } else if ((m = line.match(/^adds\s+(\d+(?:\.\d+)?)\s+to\s+(\d+(?:\.\d+)?)\s+chaos\s+damage$/i))) {
        const lo = Number(m[1]);
        const hi = Number(m[2]);
        sums.flatChaosMin += lo;
        sums.flatChaosMax += hi;
        sums.matchedAny = true;
      } else if ((m = line.match(/^\+?(\d+(?:\.\d+)?)%\s+increased\s+physical\s+damage$/i))) {
        sums.incPhys += Number(m[1]);
        sums.matchedAny = true;
      } else if ((m = line.match(/^(\d+(?:\.\d+)?)%\s+reduced\s+physical\s+damage$/i))) {
        sums.incPhys -= Number(m[1]);
        sums.matchedAny = true;
      } else if ((m = line.match(/^\+?(\d+(?:\.\d+)?)%\s+increased\s+attack\s+speed$/i))) {
        sums.incAs += Number(m[1]);
        sums.matchedAny = true;
      } else if ((m = line.match(/^(\d+(?:\.\d+)?)%\s+reduced\s+attack\s+speed$/i))) {
        sums.incAs -= Number(m[1]);
        sums.matchedAny = true;
      }
    }
  }

  return sums;
}

function computeNormalizedItemHolisticStats(params: {
  categoryId: string | null;
  categories?: ItemCategoryMeta[];
  matchedBaseEntry: BaseItemEntry | null;
  headerQuality: number;
  headerArmour: number;
  headerEvasion: number;
  headerEnergyShield: number;
  headerPhysMin: number;
  headerPhysMax: number;
  headerEleMin: number;
  headerEleMax: number;
  headerChaosMin: number;
  headerChaosMax: number;
  headerAps: number;
  nonRuneModLines: string[];
  runeLines: string[];
  includeSocketedRunes?: boolean;
}): ParsedItemHolisticStats {
  const {
    categoryId,
    categories,
    matchedBaseEntry,
    headerQuality,
    headerArmour,
    headerEvasion,
    headerEnergyShield,
    headerPhysMin,
    headerPhysMax,
    headerEleMin,
    headerEleMax,
    headerChaosMin,
    headerChaosMax,
    headerAps,
    nonRuneModLines,
    runeLines,
    includeSocketedRunes = false,
  } = params;

  const hasWeaponHeader =
    headerAps > 0 && (headerPhysMax > 0 || headerEleMax > 0 || headerChaosMax > 0);
  const hasDefenceHeader = headerArmour > 0 || headerEvasion > 0 || headerEnergyShield > 0;

  let holisticKind = categoryId ? getHolisticKind(categoryId, categories) : null;
  if (!holisticKind) {
    if (hasWeaponHeader) holisticKind = 'weapon';
    else if (hasDefenceHeader) holisticKind = 'defence';
  }

  const isWeapon = holisticKind === 'weapon';
  const localSums = sumLocalHolisticLines(nonRuneModLines, isWeapon);
  const runeSums = sumLocalHolisticLines(runeLines, isWeapon);
  const hasRuneLocalMods = runeSums.matchedAny;

  const rawPhysAvg = (headerPhysMin + headerPhysMax) / 2;
  const rawEleAvg = (headerEleMin + headerEleMax) / 2;
  const rawChaosAvg = (headerChaosMin + headerChaosMax) / 2;
  const rawPdps = headerAps > 0 && rawPhysAvg > 0 ? round1(rawPhysAvg * headerAps) : 0;
  const rawEdps = headerAps > 0 && rawEleAvg > 0 ? round1(rawEleAvg * headerAps) : 0;
  const rawChaosDps = headerAps > 0 && rawChaosAvg > 0 ? round1(rawChaosAvg * headerAps) : 0;
  const rawTotalDps =
    headerAps > 0 && rawPhysAvg + rawEleAvg + rawChaosAvg > 0
      ? round1((rawPhysAvg + rawEleAvg + rawChaosAvg) * headerAps)
      : 0;

  let normalizedArmour = 0;
  let normalizedEvasion = 0;
  let normalizedEnergyShield = 0;
  let normalizedPdps = 0;
  let normalizedEdps = 0;
  let normalizedChaosDps = 0;
  let normalizedTotalDps = 0;
  let usedBaseFormula = false;

  const simBase = createEmptySimulationBase();
  simBase.itemQuality = headerQuality;
  const qItemMult = 1 + Math.max(0, headerQuality) / 100;

  if (holisticKind === 'defence') {
    simBase.kind = hasDefenceHeader || Boolean(matchedBaseEntry?.defences) ? 'defence' : null;
    simBase.rawArmour = headerArmour;
    simBase.rawEvasion = headerEvasion;
    simBase.rawEnergyShield = headerEnergyShield;
    simBase.explicitIncArmour = localSums.incAr;
    simBase.explicitIncEvasion = localSums.incEv;
    simBase.explicitIncEnergyShield = localSums.incEs;
    simBase.existingRuneIncArmour = runeSums.incAr;
    simBase.existingRuneIncEvasion = runeSums.incEv;
    simBase.existingRuneIncEnergyShield = runeSums.incEs;

    if (hasDefenceHeader) {
      // ALWAYS de-normalize from the pasted item's actual header defences (never overwrite from RePoE base table!)
      const denormDef = (rawVal: number, explicitInc: number, runeInc: number, runeFlat: number) => {
        if (rawVal <= 0) return { unscaled: 0, norm20: 0 };
        const totalIncMult = Math.max(0.1, 1 + (explicitInc + runeInc) / 100);
        const unscaled = Math.max(0, rawVal / (qItemMult * totalIncMult) - runeFlat);
        let norm20: number;
        if (includeSocketedRunes) {
          norm20 =
            headerQuality === 20
              ? Math.round(rawVal)
              : Math.round((unscaled + runeFlat) * Math.max(0, 1 + (explicitInc + runeInc) / 100) * 1.2);
        } else {
          norm20 =
            headerQuality === 20 && runeInc === 0 && runeFlat === 0
              ? Math.round(rawVal)
              : Math.round(unscaled * Math.max(0, 1 + explicitInc / 100) * 1.2);
        }
        return { unscaled, norm20 };
      };

      const ar = denormDef(headerArmour, localSums.incAr, runeSums.incAr, runeSums.flatAr);
      const ev = denormDef(headerEvasion, localSums.incEv, runeSums.incEv, runeSums.flatEv);
      const es = denormDef(headerEnergyShield, localSums.incEs, runeSums.incEs, runeSums.flatEs);

      simBase.unscaledArmour = ar.unscaled;
      simBase.unscaledEvasion = ev.unscaled;
      simBase.unscaledEnergyShield = es.unscaled;

      normalizedArmour = ar.norm20;
      normalizedEvasion = ev.norm20;
      normalizedEnergyShield = es.norm20;
    } else if (matchedBaseEntry?.defences) {
      // Fallback only when pasted text omitted Armour/Evasion/ES header lines entirely
      const baseAr = matchedBaseEntry.defences.armour?.max ?? 0;
      const baseEv = matchedBaseEntry.defences.evasion?.max ?? 0;
      const baseEs = matchedBaseEntry.defences.energyShield?.max ?? 0;
      if (baseAr > 0 || baseEv > 0 || baseEs > 0) {
        usedBaseFormula = true;
        simBase.unscaledArmour = baseAr > 0 || localSums.flatAr > 0 ? baseAr + localSums.flatAr : 0;
        simBase.unscaledEvasion = baseEv > 0 || localSums.flatEv > 0 ? baseEv + localSums.flatEv : 0;
        simBase.unscaledEnergyShield = baseEs > 0 || localSums.flatEs > 0 ? baseEs + localSums.flatEs : 0;
        if (simBase.unscaledArmour > 0) {
          normalizedArmour = Math.round(simBase.unscaledArmour * (1 + localSums.incAr / 100) * 1.2);
        }
        if (simBase.unscaledEvasion > 0) {
          normalizedEvasion = Math.round(simBase.unscaledEvasion * (1 + localSums.incEv / 100) * 1.2);
        }
        if (simBase.unscaledEnergyShield > 0) {
          normalizedEnergyShield = Math.round(
            simBase.unscaledEnergyShield * (1 + localSums.incEs / 100) * 1.2
          );
        }
      }
    }
  } else if (holisticKind === 'weapon') {
    simBase.rawPhysMin = headerPhysMin;
    simBase.rawPhysMax = headerPhysMax;
    simBase.rawEleMin = headerEleMin;
    simBase.rawEleMax = headerEleMax;
    simBase.rawChaosMin = headerChaosMin;
    simBase.rawChaosMax = headerChaosMax;
    simBase.rawAps = headerAps;
    simBase.explicitIncPhys = localSums.incPhys;
    simBase.explicitIncAs = localSums.incAs;
    simBase.existingRuneIncPhys = runeSums.incPhys;
    simBase.existingRuneIncAs = runeSums.incAs;

    if (hasWeaponHeader) {
      // ALWAYS de-normalize from the pasted item's actual header weapon stats (never overwrite from RePoE base table!)
      simBase.kind = 'weapon';
      const totalItemIncPhys = localSums.incPhys + runeSums.incPhys;
      const totalItemIncAs = localSums.incAs + runeSums.incAs;
      const totalPhysMult = Math.max(0.1, 1 + totalItemIncPhys / 100);
      const totalAsMult = Math.max(0.1, 1 + totalItemIncAs / 100);

      const baseAps = headerAps / totalAsMult;
      const cleanAps =
        runeSums.incAs === 0
          ? headerAps
          : baseAps * Math.max(0.1, 1 + localSums.incAs / 100);

      const unscaledPhysMin =
        headerPhysMin > 0 || headerPhysMax > 0
          ? Math.max(0, headerPhysMin / (qItemMult * totalPhysMult) - runeSums.flatPhysMin)
          : 0;
      const unscaledPhysMax =
        headerPhysMin > 0 || headerPhysMax > 0
          ? Math.max(0, headerPhysMax / (qItemMult * totalPhysMult) - runeSums.flatPhysMax)
          : 0;

      // Elemental & Chaos damage are NEVER multiplied by weapon Quality in PoE 2!
      const cleanEleMin = Math.max(0, headerEleMin - runeSums.flatEleMin);
      const cleanEleMax = Math.max(0, headerEleMax - runeSums.flatEleMax);
      const cleanChaosMin = Math.max(0, headerChaosMin - runeSums.flatChaosMin);
      const cleanChaosMax = Math.max(0, headerChaosMax - runeSums.flatChaosMax);

      // Re-normalize to exact 20% Quality (0 Runes by default, or keeping actual socketed runes when toggled)
      const hasPhys = unscaledPhysMin > 0 || unscaledPhysMax > 0;
      const normPhysMin = hasPhys
        ? includeSocketedRunes
          ? headerQuality === 20
            ? Math.round(headerPhysMin)
            : Math.round((unscaledPhysMin + runeSums.flatPhysMin) * Math.max(0, 1 + totalItemIncPhys / 100) * 1.2)
          : headerQuality === 20 && runeSums.incPhys === 0 && runeSums.flatPhysMin === 0
            ? Math.round(headerPhysMin)
            : Math.round(unscaledPhysMin * Math.max(0, 1 + localSums.incPhys / 100) * 1.2)
        : 0;
      const normPhysMax = hasPhys
        ? includeSocketedRunes
          ? headerQuality === 20
            ? Math.round(headerPhysMax)
            : Math.round((unscaledPhysMax + runeSums.flatPhysMax) * Math.max(0, 1 + totalItemIncPhys / 100) * 1.2)
          : headerQuality === 20 && runeSums.incPhys === 0 && runeSums.flatPhysMax === 0
            ? Math.round(headerPhysMax)
            : Math.round(unscaledPhysMax * Math.max(0, 1 + localSums.incPhys / 100) * 1.2)
        : 0;

      simBase.baseAps = baseAps;
      simBase.cleanAps = cleanAps;
      simBase.unscaledPhysMin = unscaledPhysMin;
      simBase.unscaledPhysMax = unscaledPhysMax;
      simBase.cleanEleMin = cleanEleMin;
      simBase.cleanEleMax = cleanEleMax;
      simBase.cleanChaosMin = cleanChaosMin;
      simBase.cleanChaosMax = cleanChaosMax;
      simBase.normPhysMin = normPhysMin;
      simBase.normPhysMax = normPhysMax;

      const effAps = includeSocketedRunes ? headerAps : cleanAps;
      const effEleMin = includeSocketedRunes ? headerEleMin : cleanEleMin;
      const effEleMax = includeSocketedRunes ? headerEleMax : cleanEleMax;
      const effChaosMin = includeSocketedRunes ? headerChaosMin : cleanChaosMin;
      const effChaosMax = includeSocketedRunes ? headerChaosMax : cleanChaosMax;

      const normPhysAvg = (normPhysMin + normPhysMax) / 2;
      const effEleAvg = (effEleMin + effEleMax) / 2;
      const effChaosAvg = (effChaosMin + effChaosMax) / 2;

      normalizedPdps = normPhysAvg > 0 ? round1(normPhysAvg * effAps) : 0;
      normalizedEdps = effEleAvg > 0 ? round1(effEleAvg * effAps) : 0;
      normalizedChaosDps = effChaosAvg > 0 ? round1(effChaosAvg * effAps) : 0;
      normalizedTotalDps =
        normPhysAvg + effEleAvg + effChaosAvg > 0
          ? round1((normPhysAvg + effEleAvg + effChaosAvg) * effAps)
          : 0;
    } else if (
      (matchedBaseEntry?.weapon?.physMax ?? 0) > 0 &&
      (matchedBaseEntry?.weapon?.attacksPerSecond ?? 0) > 0
    ) {
      // Fallback only when pasted text omitted weapon damage / APS headers completely
      usedBaseFormula = true;
      simBase.kind = 'weapon';
      const basePhysMin = matchedBaseEntry?.weapon?.physMin ?? 0;
      const basePhysMax = matchedBaseEntry?.weapon?.physMax ?? 0;
      const baseAps = matchedBaseEntry?.weapon?.attacksPerSecond ?? 0;
      const effAps = baseAps * Math.max(0.1, 1 + localSums.incAs / 100);
      const unscaledMin = basePhysMin + localSums.flatPhysMin;
      const unscaledMax = basePhysMax + localSums.flatPhysMax;
      const normPhysMin = Math.round(unscaledMin * Math.max(0, 1 + localSums.incPhys / 100) * 1.2);
      const normPhysMax = Math.round(unscaledMax * Math.max(0, 1 + localSums.incPhys / 100) * 1.2);
      const normPhysAvg = (normPhysMin + normPhysMax) / 2;
      const cleanEleAvg = (localSums.flatEleMin + localSums.flatEleMax) / 2;

      simBase.baseAps = baseAps;
      simBase.cleanAps = effAps;
      simBase.unscaledPhysMin = unscaledMin;
      simBase.unscaledPhysMax = unscaledMax;
      simBase.cleanEleMin = localSums.flatEleMin;
      simBase.cleanEleMax = localSums.flatEleMax;
      simBase.normPhysMin = normPhysMin;
      simBase.normPhysMax = normPhysMax;

      normalizedPdps = round1(normPhysAvg * effAps);
      normalizedEdps = round1(cleanEleAvg * effAps);
      normalizedTotalDps = round1((normPhysAvg + cleanEleAvg) * effAps);
    }
  }

  const result: ParsedItemHolisticStats = {
    quality: headerQuality,
    rawArmour: headerArmour,
    rawEvasion: headerEvasion,
    rawEnergyShield: headerEnergyShield,
    rawPdps,
    rawEdps,
    rawChaosDps,
    rawTotalDps,
    rawAps: headerAps,
    normalizedArmour,
    normalizedEvasion,
    normalizedEnergyShield,
    normalizedPdps,
    normalizedEdps,
    normalizedChaosDps,
    normalizedTotalDps,
    hasRuneLocalMods,
    usedBaseFormula,
    diffNote: null,
    simBase,
  };

  result.diffNote = formatHolisticRawDiffNote(result);
  return result;
}

/**
 * Lightweight shared equipment header + rune extractor usable for BOTH Rare and Unique clipboard text.
 * Powers the interactive Quality & Runes Simulator on Unique weapons & armours too.
 */
export function extractEquipmentHolisticStatsFromRawText(
  rawText: string,
  categoryId: string | null,
  categories?: ItemCategoryMeta[],
  options: ParsePoe2ItemOptions = {}
): { holisticStats: ParsedItemHolisticStats; sockets: number; socketedRuneCount: number } {
  const empty: ParsedItemHolisticStats = {
    quality: 0,
    rawArmour: 0,
    rawEvasion: 0,
    rawEnergyShield: 0,
    rawPdps: 0,
    rawEdps: 0,
    rawChaosDps: 0,
    rawTotalDps: 0,
    rawAps: 0,
    normalizedArmour: 0,
    normalizedEvasion: 0,
    normalizedEnergyShield: 0,
    normalizedPdps: 0,
    normalizedEdps: 0,
    normalizedChaosDps: 0,
    normalizedTotalDps: 0,
    hasRuneLocalMods: false,
    usedBaseFormula: false,
    diffNote: null,
    simBase: createEmptySimulationBase(),
  };

  if (!rawText || !rawText.trim()) {
    return { holisticStats: empty, sockets: 0, socketedRuneCount: 0 };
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

  let sockets = 0;
  let headerQuality = 0;
  let headerArmour = 0;
  let headerEvasion = 0;
  let headerEnergyShield = 0;
  let headerPhysMin = 0;
  let headerPhysMax = 0;
  let headerEleMin = 0;
  let headerEleMax = 0;
  let headerChaosMin = 0;
  let headerChaosMax = 0;
  let headerAps = 0;

  const nonRuneModLines: string[] = [];
  const runeLines: string[] = [];

  const parseRanges = (rawVal: string): { min: number; max: number } => {
    let totalMin = 0;
    let totalMax = 0;
    const regex = /(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(rawVal)) !== null) {
      const lo = Number(m[1]);
      const hi = Number(m[2]);
      if (Number.isFinite(lo) && Number.isFinite(hi)) {
        totalMin += lo;
        totalMax += hi;
      }
    }
    return { min: totalMin, max: totalMax };
  };

  for (let secIdx = 1; secIdx < rawSections.length; secIdx += 1) {
    const lines = rawSections[secIdx];
    const isRequirementsSection = /^requirements:/i.test(lines[0] ?? '');

    for (const rawLine of lines) {
      const cleanedNoAug = rawLine.replace(/\s*\(augmented\)/gi, '').trim();
      if (/^corrupted$/i.test(cleanedNoAug)) continue;

      const qualityMatch = cleanedNoAug.match(/^Quality:\s*\+?(\d+(?:\.\d+)?)%/i);
      if (qualityMatch) {
        const qVal = Number(qualityMatch[1]);
        if (Number.isFinite(qVal) && qVal >= 0) headerQuality = qVal;
        continue;
      }
      const socketsMatch = cleanedNoAug.match(/^Sockets:\s*(.+)$/i);
      if (socketsMatch) {
        sockets = socketsMatch[1]
          .trim()
          .split(/[\s-]+/)
          .filter((t) => /^S$/i.test(t)).length;
        continue;
      }
      const arMatch = cleanedNoAug.match(/^Armour:\s*(\d+(?:\.\d+)?)/i);
      if (arMatch) {
        headerArmour = Math.max(0, Math.round(Number(arMatch[1]) || 0));
        continue;
      }
      const evMatch = cleanedNoAug.match(/^Evasion Rating:\s*(\d+(?:\.\d+)?)/i);
      if (evMatch) {
        headerEvasion = Math.max(0, Math.round(Number(evMatch[1]) || 0));
        continue;
      }
      const esMatch = cleanedNoAug.match(/^Energy Shield:\s*(\d+(?:\.\d+)?)/i);
      if (esMatch) {
        headerEnergyShield = Math.max(0, Math.round(Number(esMatch[1]) || 0));
        continue;
      }
      const physMatch = cleanedNoAug.match(/^Physical Damage:\s*(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/i);
      if (physMatch) {
        headerPhysMin = Number(physMatch[1]) || 0;
        headerPhysMax = Number(physMatch[2]) || 0;
        continue;
      }
      const eleMatch = cleanedNoAug.match(/^(?:Elemental|Fire|Cold|Lightning) Damage:\s*(.+)$/i);
      if (eleMatch) {
        const range = parseRanges(eleMatch[1]);
        headerEleMin += range.min;
        headerEleMax += range.max;
        continue;
      }
      const chaosMatch = cleanedNoAug.match(/^Chaos Damage:\s*(.+)$/i);
      if (chaosMatch) {
        const range = parseRanges(chaosMatch[1]);
        headerChaosMin += range.min;
        headerChaosMax += range.max;
        continue;
      }
      const apsMatch = cleanedNoAug.match(/^Attacks per Second:\s*(\d+(?:\.\d+)?)/i);
      if (apsMatch) {
        const apsVal = Number(apsMatch[1]);
        if (Number.isFinite(apsVal) && apsVal > 0) headerAps = apsVal;
        continue;
      }
      if (isRequirementsSection || isHeaderMetadataLine(cleanedNoAug)) continue;

      const { cleaned, tag, isAdvancedMetaLine } = cleanClipboardModLine(rawLine);
      if (isAdvancedMetaLine || !cleaned) continue;
      if (isBondedModLine(cleaned) || isBondedModLine(rawLine)) continue;
      const cleanedNoInlineRanges = cleaned.replace(
        /(\d+(?:\.\d+)?)\(\s*-?\d+(?:\.\d+)?\s*-\s*-?\d+(?:\.\d+)?\s*\)/g,
        '$1'
      );
      if (tag === 'rune') {
        runeLines.push(cleanedNoInlineRanges);
      } else if (tag !== 'enchant') {
        nonRuneModLines.push(cleanedNoInlineRanges);
      }
    }
  }

  return {
    sockets,
    socketedRuneCount: computeEffectiveSocketedRuneCount(sockets, runeLines.length),
    holisticStats: computeNormalizedItemHolisticStats({
      categoryId,
      categories,
      matchedBaseEntry: null,
      headerQuality,
      headerArmour,
      headerEvasion,
      headerEnergyShield,
      headerPhysMin,
      headerPhysMax,
      headerEleMin,
      headerEleMax,
      headerChaosMin,
      headerChaosMax,
      headerAps,
      nonRuneModLines,
      runeLines,
      includeSocketedRunes: options.includeSocketedRunes === true,
    }),
  };
}

function buildItemHolisticValueMap(
  stats: ParsedItemHolisticStats
): Partial<Record<'ar' | 'ev' | 'es' | 'pdps' | 'edps' | 'dps', number>> {
  return {
    ar: stats.normalizedArmour,
    ev: stats.normalizedEvasion,
    es: stats.normalizedEnergyShield,
    pdps: stats.normalizedPdps,
    edps: stats.normalizedEdps,
    dps: stats.normalizedTotalDps,
  };
}

/**
 * Tab 1: Read-only benchmark of a parsed PoE 2 item against the currently active editor preset,
 * with optional non-destructive local what-if checkboxes & multiplier overrides and active Holistic Target.
 * Evaluates exact Weighted Sum score, Perfection %, Min Threshold pass/fail, REQ/NOT/COUNT checks, and Holistic floor.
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
  activeHolisticResult?: HolisticCalculationResult | null;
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
    activeHolisticResult = null,
    database,
    manualMappings,
    rowOverrides,
  } = params;

  const categoryMismatch = Boolean(parsed.categoryId && parsed.categoryId !== activeCategoryId);
  const statIndex = getOrBuildStatLookupIndex(database.tradeStats);

  // Strict VAAL / explicit pool isolation:
  // VAAL (`pool === 'corrupted'`) preset mods MUST ONLY match pasted `(enchant)` or `(implicit)` lines
  // (never normal explicit, desecrated, fractured, crafted, or rune lines), and vice-versa.
  const isMatchedModCompatible = (
    presetMod: ModDefinition,
    matched: MatchedItemMod | undefined
  ): matched is MatchedItemMod => {
    if (!matched) return false;
    if (presetMod.pool === 'corrupted') {
      return (
        matched.mod.pool === 'corrupted' &&
        (matched.tag === 'enchant' || matched.tag === 'implicit')
      );
    }
    return (
      matched.mod.pool !== 'corrupted' &&
      matched.tag !== 'enchant' &&
      matched.tag !== 'implicit'
    );
  };

  // Build quick lookup tables for pasted item's matched mods (strictly bucketed by corrupted vs non-corrupted)
  const byModId = new Map<string, MatchedItemMod>();
  const byScopedStatId = new Map<string, MatchedItemMod>();
  const byNormalizedTextAndPool = new Map<string, MatchedItemMod>();

  for (const m of parsed.matchedMods) {
    byModId.set(m.mod.id, m);
    const poolBucket = m.mod.pool === 'corrupted' ? 'corrupted' : 'non_corrupted';
    const resolvedStat = resolveModTradeStat(m.mod, statIndex, manualMappings).statId;
    if (resolvedStat) {
      const scopedKey = `${poolBucket}::${resolvedStat}`;
      if (!byScopedStatId.has(scopedKey)) {
        byScopedStatId.set(scopedKey, m);
      }
    }
    const textKey = `${m.mod.pool}::${normalizeModDefKeys(m.mod.text).signAgnosticKey}`;
    if (!byNormalizedTextAndPool.has(textKey)) {
      byNormalizedTextAndPool.set(textKey, m);
    }
  }

  const holisticLocalModIds =
    activeHolisticResult?.isActive ? activeHolisticResult.localModIds : undefined;

  // Compute active PSEUDO coverage over checked weighted rows so covered sub-mods are suppressed cleanly
  const pseudoCoverageInputs = resolvedSelectedMods
    .map((active) => {
      const override = rowOverrides?.[active.mod.id];
      const checked = override?.checked ?? true;
      const effectiveMult =
        override?.multiplier !== undefined &&
        Number.isFinite(override.multiplier) &&
        override.multiplier >= 0
          ? override.multiplier
          : active.multiplier;
      const resolvedConstraint = resolveModConstraintMode(active);
      return checked
        ? { mod: active.mod, mode: resolvedConstraint.mode, multiplier: effectiveMult }
        : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  const { coveredDomains, activeWeightedPseudoKinds } =
    getActivePseudoCoverage(pseudoCoverageInputs);

  const isWaystone = isWaystoneCategory(activeCategoryId);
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
      (isWaystone ? Math.abs(override.multiplier) <= 100 : override.multiplier >= 0)
        ? override.multiplier
        : active.multiplier;

    if (!checked || Math.abs(effectiveMult - active.multiplier) > 1e-6) {
      hasLocalTweaks = true;
    }

    const isCoveredByPseudo = isModCoveredByPseudo(
      mod,
      coveredDomains,
      activeWeightedPseudoKinds
    );

    const trimmedReqMin = active.reqMin.trim();
    const parsedReqMin = trimmedReqMin !== '' ? Number(trimmedReqMin) : undefined;
    const validReqMin =
      parsedReqMin !== undefined && Number.isFinite(parsedReqMin) && parsedReqMin >= 0
        ? parsedReqMin
        : undefined;

    if (mod.isPseudo && mod.pseudoKind && mod.pseudoMeta) {
      const vMaxPrimary = mod.pseudoMeta.vMaxPrimary || mod.pseudoMeta.vMaxEle;
      const wPrimary = calculateFinalWeight(vMaxPrimary, effectiveMult);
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
        case 'total_fire_res': {
          rawTotal = parsed.resistances.fireRes ?? 0;
          rawPoints = round1(rawTotal * wPrimary);
          const implFire = parsed.resistances.implicitFireRes ?? 0;
          if (rawTotal > 0) {
            rolledDisplay =
              implFire > 0
                ? `${formatNumberCompact(rawTotal)}% (incl. ${formatNumberCompact(implFire)}% impl)`
                : `${formatNumberCompact(rawTotal)}%`;
          }
          break;
        }
        case 'total_cold_res': {
          rawTotal = parsed.resistances.coldRes ?? 0;
          rawPoints = round1(rawTotal * wPrimary);
          const implCold = parsed.resistances.implicitColdRes ?? 0;
          if (rawTotal > 0) {
            rolledDisplay =
              implCold > 0
                ? `${formatNumberCompact(rawTotal)}% (incl. ${formatNumberCompact(implCold)}% impl)`
                : `${formatNumberCompact(rawTotal)}%`;
          }
          break;
        }
        case 'total_lightning_res': {
          rawTotal = parsed.resistances.lightningRes ?? 0;
          rawPoints = round1(rawTotal * wPrimary);
          const implLight = parsed.resistances.implicitLightningRes ?? 0;
          if (rawTotal > 0) {
            rolledDisplay =
              implLight > 0
                ? `${formatNumberCompact(rawTotal)}% (incl. ${formatNumberCompact(implLight)}% impl)`
                : `${formatNumberCompact(rawTotal)}%`;
          }
          break;
        }
        case 'total_chaos_res': {
          rawTotal = parsed.resistances.totalChaosRes;
          rawPoints = round1(rawTotal * wPrimary);
          if (rawTotal > 0) {
            rolledDisplay =
              parsed.resistances.implicitChaosRes > 0
                ? `${formatNumberCompact(rawTotal)}% (incl. ${formatNumberCompact(
                    parsed.resistances.implicitChaosRes
                  )}% impl)`
                : `${formatNumberCompact(rawTotal)}%`;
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
        case 'count_implicit_mods': {
          rawTotal = pt.implicitCount;
          rawPoints = round1(rawTotal * wPrimary);
          rolledDisplay = `${rawTotal} ${rawTotal === 1 ? 'Implicit' : 'Implicits'}`;
          break;
        }
        case 'count_prefix_mods': {
          rawTotal = pt.prefixCount;
          rawPoints = round1(rawTotal * wPrimary);
          rolledDisplay = `${rawTotal} ${rawTotal === 1 ? 'Prefix' : 'Prefixes'}`;
          break;
        }
        case 'count_suffix_mods': {
          rawTotal = pt.suffixCount;
          rawPoints = round1(rawTotal * wPrimary);
          rolledDisplay = `${rawTotal} ${rawTotal === 1 ? 'Suffix' : 'Suffixes'}`;
          break;
        }
        case 'count_empty_prefix_mods': {
          rawTotal = pt.emptyPrefixCount;
          rawPoints = round1(rawTotal * wPrimary);
          rolledDisplay = `${rawTotal} Empty ${rawTotal === 1 ? 'Prefix' : 'Prefixes'}`;
          break;
        }
        case 'count_empty_suffix_mods': {
          rawTotal = pt.emptySuffixCount;
          rawPoints = round1(rawTotal * wPrimary);
          rolledDisplay = `${rawTotal} Empty ${rawTotal === 1 ? 'Suffix' : 'Suffixes'}`;
          break;
        }
        case 'count_empty_mods': {
          rawTotal = pt.emptyModCount;
          rawPoints = round1(rawTotal * wPrimary);
          rolledDisplay = `${rawTotal} Empty ${rawTotal === 1 ? 'Mod' : 'Mods'}`;
          break;
        }
      }

      const resolvedConstraint = resolveModConstraintMode(active);
      const isNotMode = resolvedConstraint.mode === 'not';
      const isReqMode = resolvedConstraint.mode === 'req';
      const isCountMode = resolvedConstraint.mode === 'count';

      const suppressWeight = isNotMode || isCoveredByPseudo;
      const points = checked && !suppressWeight ? rawPoints : 0;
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
        weight: suppressWeight ? 0 : wPrimary,
        points,
        reqPassed,
        notViolated,
        countMatched,
        isPseudo: true,
        isCoveredByPseudo,
      });
      continue;
    }

    const resolvedConstraint = resolveModConstraintMode(active);
    const isNotMode = resolvedConstraint.mode === 'not';
    const isReqMode = resolvedConstraint.mode === 'req';
    const isCountMode = resolvedConstraint.mode === 'count';
    const isCoveredByHolistic = Boolean(holisticLocalModIds && holisticLocalModIds.has(mod.id));

    const suppressWeight = isNotMode || isCoveredByPseudo || isCoveredByHolistic;
    const summary = computeModRollSummary(mod, maxIlvl, vmaxOverrides[mod.id]);
    const weight = suppressWeight ? 0 : calculateSignedModWeight(summary, effectiveMult, isWaystone);

    const poolBucket = mod.pool === 'corrupted' ? 'corrupted' : 'non_corrupted';
    const textPoolKey = `${mod.pool}::${normalizeModDefKeys(mod.text).signAgnosticKey}`;
    const rawCandidate =
      byModId.get(mod.id) ??
      (active.resolvedStatId
        ? byScopedStatId.get(`${poolBucket}::${active.resolvedStatId}`)
        : undefined) ??
      byNormalizedTextAndPool.get(textPoolKey);
    const matchedItemMod = isMatchedModCompatible(mod, rawCandidate) ? rawCandidate : undefined;

    const rolledValue = matchedItemMod
      ? isWaystone
        ? summary.signedRefRoll < 0
          ? -Math.abs(matchedItemMod.rolledValue)
          : (matchedItemMod.signedRolledValue ?? matchedItemMod.rolledValue)
        : matchedItemMod.rolledValue
      : null;
    const points =
      checked &&
      !suppressWeight &&
      rolledValue !== null &&
      (isWaystone ? weight !== 0 : weight > 0)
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
      isCoveredByPseudo,
      isCoveredByHolistic,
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
    const activeCatMeta = getCategoryById(
      activeCategoryId,
      database.categories.length > 0 ? database.categories : POE2_CATEGORIES
    );
    const activeAffixCaps = getCategoryAffixCaps(activeCatMeta);
    const checkedWeightedRows = rows.filter(
      (r) =>
        r.checked &&
        r.mode !== 'not' &&
        !r.isCoveredByPseudo &&
        !r.isCoveredByHolistic &&
        r.multiplier > 0
    );
    const checkedMultipliers = checkedWeightedRows.map((r) => r.multiplier);
    const checkedPseudoMultipliers = checkedWeightedRows
      .filter((r) => r.isPseudo && !r.mod.pseudoMeta?.isModifierCount)
      .map((r) => r.multiplier);
    const settingsToUse: ThresholdSettings = thresholdSettings ?? {
      targetMatchedMods: thresholdCalc.effectiveN,
      targetPerfectionPct: 85,
      manualMinOverride:
        thresholdCalc.isManualOverride && thresholdCalc.effectiveMin !== undefined
          ? String(thresholdCalc.effectiveMin)
          : '',
      isMinCleared: thresholdCalc.effectiveMin === undefined,
    };
    effectiveCalc = calculateWeightedSumThreshold(checkedMultipliers, settingsToUse, {
      pseudoResistanceMultipliers: checkedPseudoMultipliers,
      maxPrefixes: activeAffixCaps.maxPrefixes,
      maxSuffixes: activeAffixCaps.maxSuffixes,
      maxExplicitMods: activeAffixCaps.maxExplicitMods,
      weightedItems: checkedWeightedRows.map((r) => ({
        multiplier: r.multiplier,
        affixType: r.mod.affixType,
        isPseudo: r.isPseudo,
        isModifierCount: r.mod.pseudoMeta?.isModifierCount,
      })),
    });
  }

  const topNMax = isWaystone ? 0 : effectiveCalc.maxScoreN;
  const effectiveN = effectiveCalc.effectiveN;
  const perfectionPct = !isWaystone && topNMax > 0 ? round1((itemScore / topNMax) * 100) : 0;
  const hasCheckedWeightedRows = rows.some(
    (r) =>
      r.checked &&
      r.mode !== 'not' &&
      !r.isCoveredByPseudo &&
      !r.isCoveredByHolistic &&
      (isWaystone ? r.multiplier !== 0 : r.multiplier > 0)
  );
  const minThreshold = isWaystone
    ? hasCheckedWeightedRows
      ? parseWaystoneMinScore(thresholdSettings?.waystoneMinScore)
      : undefined
    : hasCheckedWeightedRows
      ? effectiveCalc.effectiveMin
      : undefined;
  const passesThreshold =
    !hasCheckedWeightedRows || minThreshold === undefined ? true : itemScore >= minThreshold;
  const allReqsPassed = rows.every((r) => (!r.checked ? true : r.reqPassed !== false));
  const allNotsPassed = rows.every((r) => (!r.checked ? true : !r.notViolated));
  const allCountsPassed = countGroupResults.every((g) => g.passed);

  let waystoneBonusCount = 0;
  let waystonePenaltyCount = 0;
  if (isWaystone) {
    for (const r of rows) {
      if (!r.checked || r.mode === 'not') continue;
      if (r.multiplier > 0) waystoneBonusCount += 1;
      else if (r.multiplier < 0) waystonePenaltyCount += 1;
    }
  }

  const holisticBenchmark =
    !categoryMismatch && activeHolisticResult?.isActive
      ? evaluateItemAgainstHolisticResult({
          holisticResult: activeHolisticResult,
          itemValues: buildItemHolisticValueMap(parsed.holisticStats),
        })
      : null;
  const holisticPassed = holisticBenchmark ? holisticBenchmark.passed : true;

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
    holisticBenchmark,
    holisticPassed,
    overallPassed:
      passesThreshold && allReqsPassed && allNotsPassed && allCountsPassed && holisticPassed,
    hasLocalTweaks,
    ...(isWaystone
      ? {
          isWaystoneSignedScoring: true,
          waystoneBonusCount,
          waystonePenaltyCount,
        }
      : {}),
    rows,
  };
}

/**
 * Tab 2: Prepares the full load plan (category, defense base, base type, grouped or raw mods,
 * optional Holistic Target auto-detection with overlapping local-mod auto-unchecking,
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
    useHolisticTarget?: boolean;
    holisticUpgradeOffset?: HolisticUpgradeOffset;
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

  const targetCategoryBases = (database.basesByCategory?.[targetCategoryId] ?? []).filter((b) =>
    isNormalRareDroppableBase(b)
  );
  const rawDbMods = database.modsByCategory[targetCategoryId] ?? [];
  const defenseFilteredMods = targetCategoryMeta.hasDefenseSubtypes
    ? rawDbMods.filter((m) => isModEligibleForDefense(m, targetDefenseSubtype))
    : rawDbMods;
  const targetBaseForFilter =
    options.setBaseType && parsed.baseType && isNormalRareDroppableBase({ name: parsed.baseType })
      ? parsed.baseType
      : '';
  const filteredDbMods =
    hasBaseTypeTagFiltering(targetCategoryMeta) && targetBaseForFilter
      ? defenseFilteredMods.filter((m) =>
          isModEligibleForBaseType(m, targetBaseForFilter, targetCategoryBases)
        )
      : defenseFilteredMods;

  // Detect Holistic mode support for Defence & Attack Weapon categories
  const detectedHolisticMode = autoDetectHolisticModeForItem({
    categoryId: targetCategoryId,
    defenseSubtype: targetDefenseSubtype,
    armour: parsed.holisticStats.normalizedArmour,
    evasion: parsed.holisticStats.normalizedEvasion,
    energyShield: parsed.holisticStats.normalizedEnergyShield,
    pdps: parsed.holisticStats.normalizedPdps,
    edps: parsed.holisticStats.normalizedEdps,
    totalDps: parsed.holisticStats.normalizedTotalDps,
    categories: database.categories.length > 0 ? database.categories : POE2_CATEGORIES,
  });
  const holisticSupported = detectedHolisticMode !== null;
  const useHolistic = Boolean(options.useHolisticTarget && holisticSupported && detectedHolisticMode);
  const holisticUpgradeOffset: HolisticUpgradeOffset = options.holisticUpgradeOffset ?? 0;

  const holisticLocalModIds =
    holisticSupported && detectedHolisticMode
      ? getActiveHolisticLocalModIds(
          filteredDbMods,
          targetCategoryId,
          targetDefenseSubtype,
          detectedHolisticMode,
          maxIlvl,
          true
        )
      : new Set<string>();

  const pseudoMods = buildAllPseudoMods({
    categoryId: targetCategoryId,
    categoryMods: filteredDbMods,
    categoryBaseItems: targetCategoryBases,
    maxIlvl,
    tradeStats: database.tradeStats,
    statIndex: getOrBuildStatLookupIndex(database.tradeStats),
  });

  const pseudoEleMod = pseudoMods.find((m) => m.pseudoKind === 'total_ele_res') ?? null;

  const hasEleRes = parsed.resistances.totalEleRes > 0;

  // Determine whether elemental resistances can be grouped into a Pseudo Total Elemental Resistance row
  const candidatePseudoMod: ModDefinition | null = hasEleRes && pseudoEleMod ? pseudoEleMod : null;

  const canGroupResistances = candidatePseudoMod !== null;
  const shouldGroupRes = options.groupResistancesIntoPseudo && canGroupResistances;

  const rows: ItemLoadPlanRow[] = [];
  const selectedMods: SelectedModConfig[] = [];
  const addedModIds = new Set<string>();
  let hasWeightTweaks = false;

  const resolveRowOverride = (modId: string, defaultChecked: boolean) => {
    const ov = options.rowOverrides?.[modId];
    const checked = ov?.checked ?? defaultChecked;
    const multiplier =
      ov?.multiplier !== undefined && Number.isFinite(ov.multiplier) && ov.multiplier >= 0
        ? ov.multiplier
        : 1.0;
    if (checked !== defaultChecked || Math.abs(multiplier - 1.0) > 1e-6) {
      hasWeightTweaks = true;
    }
    return { checked, multiplier };
  };

  // Add grouped Pseudo Elemental Resistance first when enabled
  if (shouldGroupRes && candidatePseudoMod && candidatePseudoMod.pseudoMeta) {
    const { checked, multiplier } = resolveRowOverride(candidatePseudoMod.id, true);
    const wEle = calculateFinalWeight(candidatePseudoMod.pseudoMeta.vMaxEle, multiplier);
    const rawTotal = parsed.resistances.totalEleRes;
    const rawPoints = round1(parsed.resistances.totalEleRes * wEle);
    const points = checked ? rawPoints : 0;

    const rolledDisplay =
      parsed.resistances.implicitEleRes > 0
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
      inHolistic: false,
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

  let groupedEleResLineCount = 0;

  for (const m of parsed.matchedMods) {
    if (shouldGroupRes && isIndividualResistanceMod(m.mod)) {
      // Skip elemental resistance lines when grouped into Pseudo Ele Res (keep pure Chaos Res & Ele+Chaos hybrids)
      const hasChaos = /chaos resistance/i.test(m.mod.text);
      if (!hasChaos) {
        groupedEleResLineCount += 1;
        continue;
      }
    }

    if (addedModIds.has(m.mod.id)) continue;
    // Ensure mod exists in target category snapshot
    if (parsed.categoryId === targetCategoryId && !availableInTarget.has(m.mod.id) && !m.mod.isCustom) {
      continue;
    }

    const inHolistic = useHolistic && holisticLocalModIds.has(m.mod.id);
    const defaultChecked = !inHolistic;
    const { checked, multiplier } = resolveRowOverride(m.mod.id, defaultChecked);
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
      inHolistic,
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
  const targetAffixCaps = getCategoryAffixCaps(targetCategoryMeta);
  const resSlotsRepresented =
    shouldGroupRes && pseudoChecked
      ? Math.max(
          1,
          Math.min(
            targetAffixCaps.maxSuffixes,
            groupedEleResLineCount + (parsed.resistances.implicitEleRes > 0 ? 1 : 0)
          )
        )
      : 0;
  const targetN =
    checkedCount === 0
      ? 1
      : Math.max(1, Math.min(targetAffixCaps.maxExplicitMods, nonPseudoCount + resSlotsRepresented));

  const activeWeightedRows = checkedRows.filter((r) => r.multiplier > 0);
  const activeWeightedMultipliers = activeWeightedRows.map((r) => r.multiplier);

  const autoCalc = calculateWeightedSumThreshold(
    activeWeightedMultipliers,
    {
      targetMatchedMods: targetN,
      targetPerfectionPct: currentThresholdSettings.targetPerfectionPct,
      manualMinOverride: '',
      isMinCleared: false,
    },
    {
      pseudoResistanceMultipliers: pseudoMultipliers,
      maxPrefixes: targetAffixCaps.maxPrefixes,
      maxSuffixes: targetAffixCaps.maxSuffixes,
      maxExplicitMods: targetAffixCaps.maxExplicitMods,
      weightedItems: activeWeightedRows.map((r) => ({
        multiplier: r.multiplier,
        affixType: r.mod.affixType,
        isPseudo: r.isPseudo,
        isModifierCount: r.mod.pseudoMeta?.isModifierCount,
      })),
    }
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

  const targetBaseType =
    options.setBaseType && parsed.baseType && isNormalRareDroppableBase({ name: parsed.baseType })
      ? parsed.baseType
      : '';

  // Compute Holistic Load Plan summary & Match (+0%) / Upgrade (+5%) / Upgrade (+10%) targets
  let holisticPlan: ItemLoadPlanHolistic = {
    supported: holisticSupported,
    enabled: false,
    mode: detectedHolisticMode,
    modeLabel: detectedHolisticMode ? getHolisticModeLabel(detectedHolisticMode) : 'Off',
    benchmark: null,
    upgradeOffset: holisticUpgradeOffset,
    targetPerfectionPct: DEFAULT_HOLISTIC_TARGET.perfectionPct,
    targetState: { ...DEFAULT_HOLISTIC_TARGET, mode: 'off' },
    previewFloorsByOffset: {
      0: { pct: 70, summary: '' },
      5: { pct: 75, summary: '' },
      10: { pct: 80, summary: '' },
    },
    diffNote: parsed.holisticStats.diffNote,
  };

  if (holisticSupported && detectedHolisticMode) {
    const modMap = new Map<string, ModDefinition>();
    for (const m of filteredDbMods) modMap.set(m.id, m);
    for (const pm of pseudoMods) modMap.set(pm.id, pm);
    for (const r of rows) modMap.set(r.mod.id, r.mod);

    const calcForPct = (pctVal: number) =>
      calculateHolisticTarget({
        categoryId: targetCategoryId,
        defenseSubtype: targetDefenseSubtype,
        selectedBaseType: targetBaseType,
        maxIlvl,
        maxReqLvl: '',
        categoryBases: targetCategoryBases,
        categoryMods: filteredDbMods,
        selectedMods,
        modMap,
        countGroupMins: {},
        openPrefix: false,
        openSuffix: false,
        targetMatchedMods: targetN,
        state: {
          mode: detectedHolisticMode,
          perfectionPct: pctVal,
          prefixOverride: 'auto',
          asOverride: 'auto',
        },
      });

    const baselineCalc = calcForPct(100);
    const baselineBenchmark = evaluateItemAgainstHolisticResult({
      holisticResult: baselineCalc,
      itemValues: buildItemHolisticValueMap(parsed.holisticStats),
    });

    const basePct = baselineBenchmark ? baselineBenchmark.overallCeilingPct : 70;
    const clampPct = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

    const formatFloorSummary = (res: HolisticCalculationResult) =>
      res.stats.map((s) => `${s.targetFloor} ${s.shortLabel}`).join(' · ');

    const offsets: HolisticUpgradeOffset[] = [0, 5, 10];
    const previewFloorsByOffset = {} as Record<HolisticUpgradeOffset, { pct: number; summary: string }>;
    for (const off of offsets) {
      const p = clampPct(basePct + off);
      const calcRes = calcForPct(p);
      previewFloorsByOffset[off] = {
        pct: p,
        summary: formatFloorSummary(calcRes),
      };
    }

    const targetPerfectionPct = previewFloorsByOffset[holisticUpgradeOffset].pct;
    const activeCalc = calcForPct(targetPerfectionPct);
    const benchmark = evaluateItemAgainstHolisticResult({
      holisticResult: activeCalc,
      itemValues: buildItemHolisticValueMap(parsed.holisticStats),
    });

    holisticPlan = {
      supported: true,
      enabled: useHolistic,
      mode: detectedHolisticMode,
      modeLabel: getHolisticModeLabel(detectedHolisticMode),
      benchmark,
      upgradeOffset: holisticUpgradeOffset,
      targetPerfectionPct,
      targetState: useHolistic
        ? {
            mode: detectedHolisticMode,
            perfectionPct: targetPerfectionPct,
            prefixOverride: 'auto',
            asOverride: 'auto',
            excludeInflatingRunes: false,
          }
        : { ...DEFAULT_HOLISTIC_TARGET, mode: 'off' },
      previewFloorsByOffset,
      diffNote: formatHolisticRawDiffNote(parsed.holisticStats, detectedHolisticMode),
    };
  }

  const canApplyMinSockets = parsed.sockets > 0 && isSocketableCategory(targetCategoryMeta);

  return {
    targetCategoryId,
    targetCategoryMeta,
    targetDefenseSubtype,
    targetBaseType,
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
      shouldGroupRes && candidatePseudoMod?.pseudoKind === 'total_ele_res'
        ? 'total_ele_res'
        : null,
    canApplyMinSockets,
    holisticPlan,
  };
}
