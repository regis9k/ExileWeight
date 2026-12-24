import { POE2_CATEGORIES } from '../data/categories';
import { createBundledHeartOfTheWellUnique } from '../data/heartOfTheWellData';
import {
  BaseItemEntry,
  ItemCategoryMeta,
  ManualStatMappings,
  ModDefinition,
  TradeStatEntry,
  UniqueItemRecord,
  UniqueRollDirection,
  UniqueStatLine,
} from '../types/poe2';
import {
  MIN_FULL_TRADE_STATS_FOR_STALE_OVERRIDE_CHECK,
  StatLookupIndex,
  normalizeStatTemplate,
  stripLocalSuffix,
} from './statMatcher';

function normalizeStatText(text: string): string {
  return normalizeStatTemplate(text);
}

function normalizeSignAgnosticText(text: string): string {
  return stripLocalSuffix(normalizeStatTemplate(text)).replace(/\+#/g, '#');
}

/**
 * Fallback list of PoB2 `src/Data/Uniques/*.lua` filenames used when the GitHub Contents API
 * is unavailable or rate-limited.
 */
export const POB2_UNIQUES_FALLBACK_FILES: readonly string[] = [
  'body.lua',
  'helmet.lua',
  'gloves.lua',
  'boots.lua',
  'shield.lua',
  'buckler.lua',
  'focus.lua',
  'ring.lua',
  'amulet.lua',
  'belt.lua',
  'quiver.lua',
  'bow.lua',
  'crossbow.lua',
  'wand.lua',
  'staff.lua',
  'sceptre.lua',
  'axe.lua',
  'mace.lua',
  'sword.lua',
  'dagger.lua',
  'claw.lua',
  'flail.lua',
  'spear.lua',
  'trap.lua',
  'traps.lua',
  'charm.lua',
  'jewel.lua',
  'flask.lua',
  'relic.lua',
  'tablet.lua',
  'special.lua',
];

const CATEGORY_LABEL_BY_ID = new Map<string, string>(
  POE2_CATEGORIES.map((c) => [c.id, c.label])
);

const FILENAME_CATEGORY_FALLBACK: Record<string, { categoryId: string; categoryLabel: string }> = {
  'body.lua': { categoryId: 'armour.chest', categoryLabel: 'Body Armour' },
  'helmet.lua': { categoryId: 'armour.helmet', categoryLabel: 'Helmet' },
  'gloves.lua': { categoryId: 'armour.gloves', categoryLabel: 'Gloves' },
  'boots.lua': { categoryId: 'armour.boots', categoryLabel: 'Boots' },
  'shield.lua': { categoryId: 'armour.shield', categoryLabel: 'Shield' },
  'buckler.lua': { categoryId: 'armour.buckler', categoryLabel: 'Buckler' },
  'focus.lua': { categoryId: 'armour.focus', categoryLabel: 'Focus' },
  'ring.lua': { categoryId: 'accessory.ring', categoryLabel: 'Ring' },
  'amulet.lua': { categoryId: 'accessory.amulet', categoryLabel: 'Amulet' },
  'belt.lua': { categoryId: 'accessory.belt', categoryLabel: 'Belt' },
  'quiver.lua': { categoryId: 'armour.quiver', categoryLabel: 'Quiver' },
  'bow.lua': { categoryId: 'weapon.bow', categoryLabel: 'Bow' },
  'crossbow.lua': { categoryId: 'weapon.crossbow', categoryLabel: 'Crossbow' },
  'wand.lua': { categoryId: 'weapon.wand', categoryLabel: 'Wand' },
  'staff.lua': { categoryId: 'weapon.staff', categoryLabel: 'Staff' },
  'warstaff.lua': { categoryId: 'weapon.warstaff', categoryLabel: 'Quarterstaff' },
  'quarterstaff.lua': { categoryId: 'weapon.warstaff', categoryLabel: 'Quarterstaff' },
  'sceptre.lua': { categoryId: 'weapon.sceptre', categoryLabel: 'Sceptre' },
  'axe.lua': { categoryId: 'weapon.oneaxe', categoryLabel: 'Axe' },
  'mace.lua': { categoryId: 'weapon.onemace', categoryLabel: 'Mace' },
  'sword.lua': { categoryId: 'weapon.onesword', categoryLabel: 'Sword' },
  'dagger.lua': { categoryId: 'weapon.dagger', categoryLabel: 'Dagger' },
  'claw.lua': { categoryId: 'weapon.claw', categoryLabel: 'Claw' },
  'flail.lua': { categoryId: 'weapon.flail', categoryLabel: 'Flail' },
  'spear.lua': { categoryId: 'weapon.spear', categoryLabel: 'Spear' },
  'trap.lua': { categoryId: 'weapon.trap', categoryLabel: 'Trap' },
  'traps.lua': { categoryId: 'weapon.trap', categoryLabel: 'Trap' },
  'charm.lua': { categoryId: 'flask.charm', categoryLabel: 'Charm' },
  'jewel.lua': { categoryId: 'jewel.standard', categoryLabel: 'Jewel' },
  'flask.lua': { categoryId: 'flask.life', categoryLabel: 'Life Flask' },
  'relic.lua': { categoryId: 'sanctum.relic', categoryLabel: 'Relic' },
  'tablet.lua': { categoryId: 'map.tablet', categoryLabel: 'Precursor Tablet' },
  'map.lua': { categoryId: 'map.waystone', categoryLabel: 'Waystone' },
  'waystone.lua': { categoryId: 'map.waystone', categoryLabel: 'Waystone' },
  'talisman.lua': { categoryId: 'other.talisman', categoryLabel: 'Talisman' },
  'special.lua': { categoryId: 'other.special', categoryLabel: 'Unique' },
};

const METADATA_LINE_RE =
  /^(?:League|Source|Requires(?:\s+Level)?|LevelReq|Has\s+Alt\s+Variant(?:\s+(?:Two|Three|Four|Five))?|Selected\s+Variant(?:\s+Group)?|Selected\s+Alt\s+Variant(?:\s+(?:Two|Three|Four|Five))?|Allow\s+Duplicate\s+Variants|Alt\s+Variant|Variant|Implicits|Armour|Evasion(?:\s+Rating)?|Energy\s+Shield|Ward|Sockets|Quality|Item\s+Level|Item\s+Class|Rarity|Radius|Limited\s+to|Crafted|Prefix|Suffix|Catalyst|CatalystQuality|Unique\s+ID|Upgrade|Upgrades\s+from|Upgrades\s+to|Flavour\s+Text|Note|BasePercentile|ArmourBasePercentile|EvasionBasePercentile|EnergyShieldBasePercentile|Block\s+Chance|Physical\s+Damage|Critical\s+Strike\s+Chance|Attacks\s+per\s+Second|Weapon\s+Range|Spirit|Charges|Lasts|Talisman\s+Tier)\s*:/i;

const STANDALONE_METADATA_RE =
  /^(?:Shaper\s+Item|Elder\s+Item|Fractured\s+Item|Synthesised\s+Item|Corrupted|Mirrored|Split|Unidentified|Relic|Foil\s+Unique|Requires\s+Level\s+\d+.*)$/i;

export const CORRUPTED_UNIQUE_BASE_TYPE_RE = /[:{}]/;

/**
 * Returns true if a Unique item's `baseType` contains corrupted PoB directive / tag syntax
 * (`:`, `{`, or `}`) or is empty.
 */
export function isCorruptedUniqueBaseType(baseType: string | undefined | null): boolean {
  if (!baseType || !baseType.trim()) return true;
  return CORRUPTED_UNIQUE_BASE_TYPE_RE.test(baseType);
}

/**
 * Counts how many indexed Unique items have a `baseType` matching `/[:{}]/`
 * (or any corrupted variant base type). Healthy databases must report strictly `0`.
 */
export function countCorruptedUniqueBaseTypes(
  uniques: UniqueItemRecord[] | undefined
): number {
  if (!uniques || uniques.length === 0) return 0;
  let count = 0;
  for (const u of uniques) {
    if (CORRUPTED_UNIQUE_BASE_TYPE_RE.test(u.baseType ?? '')) {
      count += 1;
      continue;
    }
    if (u.baseTypeByVariant) {
      for (const variantBase of Object.values(u.baseTypeByVariant)) {
        if (CORRUPTED_UNIQUE_BASE_TYPE_RE.test(variantBase ?? '')) {
          count += 1;
          break;
        }
      }
    }
  }
  return count;
}

/**
 * Returns true if any cached Unique item has a corrupted `baseType` matching `/[:{}]/`.
 */
export function hasCorruptedUniqueBaseTypes(
  uniques: UniqueItemRecord[] | undefined
): boolean {
  return countCorruptedUniqueBaseTypes(uniques) > 0;
}

/**
 * Dynamically resolves the active clean base type for a Unique item at a given 1-based variant index.
 */
export function getActiveUniqueBaseType(
  unique: UniqueItemRecord,
  variantIndex?: number
): string {
  const activeVariant =
    unique.variants.length > 0
      ? Math.max(1, Math.min(unique.variants.length, variantIndex ?? unique.defaultVariant))
      : 1;
  const variantBase = unique.baseTypeByVariant?.[activeVariant];
  if (variantBase && variantBase.trim() && !CORRUPTED_UNIQUE_BASE_TYPE_RE.test(variantBase)) {
    return variantBase.trim();
  }
  return unique.baseType;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * Builds an `O(1)` lookup map from lowercase base type name -> `{ categoryId, categoryLabel }`
 * using the already-indexed RePoE `basesByCategory`.
 */
export function buildBaseTypeCategoryMap(
  basesByCategory?: Record<string, BaseItemEntry[]>,
  categories?: ItemCategoryMeta[]
): Map<string, { categoryId: string; categoryLabel: string }> {
  const map = new Map<string, { categoryId: string; categoryLabel: string }>();
  if (!basesByCategory) return map;
  const labelLookup = new Map<string, string>(CATEGORY_LABEL_BY_ID);
  if (categories) {
    for (const cat of categories) {
      labelLookup.set(cat.id, cat.label);
    }
  }
  for (const [categoryId, entries] of Object.entries(basesByCategory)) {
    const categoryLabel = labelLookup.get(categoryId) ?? categoryId;
    for (const entry of entries) {
      if (!entry.name) continue;
      const key = entry.name.trim().toLowerCase();
      if (!map.has(key)) {
        map.set(key, { categoryId, categoryLabel });
      }
    }
  }
  return map;
}

/**
 * Resolves the ExileWeight categoryId + display label for a Unique item based on its
 * `baseType` (preferring indexed RePoE base types) and source filename fallback.
 */
export function resolveUniqueCategory(
  baseType: string,
  sourceFile: string,
  baseTypeCategoryMap?: Map<string, { categoryId: string; categoryLabel: string }>
): { categoryId: string; categoryLabel: string } {
  const cleanBase = baseType.trim().toLowerCase();
  const exact = baseTypeCategoryMap?.get(cleanBase);
  if (exact) return exact;

  // Heuristic for PoE 2 base names when not in basesByCategory (e.g. Starter Demo or special.lua)
  if (/quarterstaff|warstaff/i.test(cleanBase)) {
    return { categoryId: 'weapon.warstaff', categoryLabel: 'Quarterstaff' };
  }
  if (/\bgreataxe\b|\bbattleaxe\b|\btwo.?hand.*axe\b/i.test(cleanBase)) {
    return { categoryId: 'weapon.twoaxe', categoryLabel: 'Two-Hand Axe' };
  }
  if (/\bgreathammer\b|\bmaul\b|\bwarhammer\b|\btwo.?hand.*mace\b/i.test(cleanBase)) {
    return { categoryId: 'weapon.twomace', categoryLabel: 'Two-Hand Mace' };
  }
  if (/\bgreatsword\b|\bclaymore\b|\btwo.?hand.*sword\b/i.test(cleanBase)) {
    return { categoryId: 'weapon.twosword', categoryLabel: 'Two-Hand Sword' };
  }
  if (/\bbracers\b|\bgloves\b|\bmitts\b|\bgauntlets\b|\bwraps\b|\bcuffs\b/i.test(cleanBase)) {
    return { categoryId: 'armour.gloves', categoryLabel: 'Gloves' };
  }
  if (/\bboots\b|\bgreaves\b|\bsandals\b|\bslippers\b|\bsabatons\b|\bleggings\b|\bshoes\b/i.test(cleanBase)) {
    return { categoryId: 'armour.boots', categoryLabel: 'Boots' };
  }
  if (/\bhelmet\b|\bhelm\b|\bcrown\b|\bhood\b|\bmask\b|\bcirclet\b|\bcap\b|\btiara\b|\bgreathelm\b|\bvisage\b/i.test(cleanBase)) {
    return { categoryId: 'armour.helmet', categoryLabel: 'Helmet' };
  }
  if (/\bbelt\b|\bsash\b|\bobi\b/i.test(cleanBase)) {
    return { categoryId: 'accessory.belt', categoryLabel: 'Belt' };
  }
  if (/\bring\b/i.test(cleanBase)) {
    return { categoryId: 'accessory.ring', categoryLabel: 'Ring' };
  }
  if (/\bamulet\b|\btalisman\b/i.test(cleanBase)) {
    return { categoryId: 'accessory.amulet', categoryLabel: 'Amulet' };
  }
  if (/\bquiver\b/i.test(cleanBase)) {
    return { categoryId: 'armour.quiver', categoryLabel: 'Quiver' };
  }
  if (/\bcrossbow\b/i.test(cleanBase)) {
    return { categoryId: 'weapon.crossbow', categoryLabel: 'Crossbow' };
  }
  if (/\bbow\b/i.test(cleanBase)) {
    return { categoryId: 'weapon.bow', categoryLabel: 'Bow' };
  }
  if (/\bwand\b/i.test(cleanBase)) {
    return { categoryId: 'weapon.wand', categoryLabel: 'Wand' };
  }
  if (/\bsceptre\b/i.test(cleanBase)) {
    return { categoryId: 'weapon.sceptre', categoryLabel: 'Sceptre' };
  }
  if (/\bstaff\b/i.test(cleanBase)) {
    return { categoryId: 'weapon.staff', categoryLabel: 'Staff' };
  }
  if (/\bbuckler\b/i.test(cleanBase)) {
    return { categoryId: 'armour.buckler', categoryLabel: 'Buckler' };
  }
  if (/\bshield\b|\btarge\b|\baegis\b/i.test(cleanBase)) {
    return { categoryId: 'armour.shield', categoryLabel: 'Shield' };
  }
  if (/\bfocus\b/i.test(cleanBase)) {
    return { categoryId: 'armour.focus', categoryLabel: 'Focus' };
  }
  if (/\bcharm\b/i.test(cleanBase)) {
    return { categoryId: 'flask.charm', categoryLabel: 'Charm' };
  }
  if (/\btime[-\s]?lost\b/i.test(cleanBase)) {
    return { categoryId: 'jewel.timelost', categoryLabel: 'Time-Lost Jewel' };
  }
  if (/\bjewel\b|\bdiamond\b|\bemerald\b|\bruby\b|\bsapphire\b/i.test(cleanBase)) {
    return { categoryId: 'jewel.standard', categoryLabel: 'Jewel' };
  }
  if (/\blife\s+flask\b/i.test(cleanBase)) {
    return { categoryId: 'flask.life', categoryLabel: 'Life Flask' };
  }
  if (/\bmana\s+flask\b|\banemic\s+flask\b/i.test(cleanBase)) {
    return { categoryId: 'flask.mana', categoryLabel: 'Mana Flask' };
  }
  if (/\bwaystone\b/i.test(cleanBase)) {
    return { categoryId: 'map.waystone', categoryLabel: 'Waystone' };
  }
  if (/\btablet\b/i.test(cleanBase)) {
    return { categoryId: 'map.tablet', categoryLabel: 'Precursor Tablet' };
  }
  if (/\brelic\b/i.test(cleanBase)) {
    return { categoryId: 'sanctum.relic', categoryLabel: 'Relic' };
  }
  if (/\bflask\b/i.test(cleanBase)) {
    return { categoryId: 'flask.life', categoryLabel: 'Life Flask' };
  }

  const lowerFile = sourceFile.trim().toLowerCase();
  const byFile = FILENAME_CATEGORY_FALLBACK[lowerFile];
  if (byFile) return byFile;

  return { categoryId: 'other.special', categoryLabel: 'Unique' };
}

/**
 * Auto-detects whether a rollable Unique stat is beneficial as it goes UP (`'up'`) or
 * represents a clear downside where LOWER rolls are better (`'down'`).
 *
 * Positive reductions (e.g. `reduced Attribute Requirements`, `reduced Mana Cost`,
 * `reduced Flask Charges used`, `reduced Effect of Chill/Ignite/Shock/Curses on you`)
 * intentionally stay `'up'`.
 */
export function detectUniqueStatDefaultDirection(
  cleanedText: string,
  hasNegativeLeadingRange: boolean = false
): UniqueRollDirection {
  const lower = cleanedText.trim().toLowerCase();

  // Explicit positive reductions — higher reduction is BETTER ('up')
  if (
    /\breduced\s+(?:attribute|strength|dexterity|intelligence|level)\s+requirements?\b/.test(lower) ||
    /\breduced\s+(?:mana|life|spirit)\s+cost\b/.test(lower) ||
    /\breduced\s+flask\s+charges?\s+used\b/.test(lower) ||
    /\breduced\s+reservation\b/.test(lower) ||
    /\breduced\s+damage\s+taken\b/.test(lower) ||
    /\breduced\s+physical\s+damage\s+taken\b/.test(lower) ||
    /\breduced\s+elemental\s+damage\s+taken\b/.test(lower) ||
    /\breduced\s+chaos\s+damage\s+taken\b/.test(lower) ||
    /\breduced\s+effect\s+of\b/.test(lower) ||
    /\breduced\s+(?:chill|freeze|shock|ignite|bleed|poison|curse|slow|stun)\b/.test(lower) ||
    /\breduced\s+delay\b/.test(lower) ||
    /\breduced\s+cooldown\b/.test(lower) ||
    /\breduced\s+reload\s+time\b/.test(lower) ||
    /\breduced\s+enemy\b/.test(lower) ||
    /\bless\s+damage\s+taken\b/.test(lower) ||
    /\bfaster\b/.test(lower)
  ) {
    return 'up';
  }

  // Clear downside patterns where a larger magnitude is WORSE ('down')
  if (
    /\bincreased\s+[\w\s]*damage\s+taken\b/.test(lower) ||
    /\bmore\s+[\w\s]*damage\s+taken\b/.test(lower) ||
    /\bincreased\s+[\w\s]*taken\b/.test(lower) ||
    /\breduced\s+(?:attack|cast|movement|action)\s+speed\b/.test(lower) ||
    /\breduced\s+maximum\s+(?:life|mana|energy\s+shield)\b/.test(lower) ||
    /\breduced\s+(?:armour|evasion|energy\s+shield|rarity|accuracy|global\s+defences|defences|light\s+radius|spirit|life\s+recovery|mana\s+regeneration|critical)\b/.test(
      lower
    ) ||
    /\bless\s+(?:damage|armour|evasion|energy\s+shield|maximum\s+life|maximum\s+mana|attack\s+speed|cast\s+speed|movement\s+speed|life|mana|critical|accuracy)\b/.test(
      lower
    ) ||
    /\bslower\b/.test(lower) ||
    /\blose\s+(?:\([^)]+\)|#|\d+)/.test(lower) ||
    /\btake\s+(?:\([^)]+\)|#|\d+)/.test(lower) ||
    /\bincreased\s+(?:mana|life|spirit)\s+cost\b/.test(lower) ||
    /\bincreased\s+attribute\s+requirements?\b/.test(lower) ||
    /\bpenalty\b/.test(lower)
  ) {
    return 'down';
  }

  // If the line used a negative range like `-(10-20)%` and wasn't converted into signed negative values,
  // treat larger magnitude as worse. (When converted to signed [-20, -10], higher value -10 is better -> 'up'.)
  if (hasNegativeLeadingRange) {
    return 'down';
  }

  return 'up';
}

interface ExtractedRangeInfo {
  normalizedTemplate: string;
  isFixed: boolean;
  isDualRange: boolean;
  min?: number;
  max?: number;
  rawRanges?: [[number, number], [number, number]];
  hasNegativeLeadingRange: boolean;
  ilvlScaled?: boolean;
  displayRawText?: string;
}

const NUM_RE = '-?\\d+(?:\\.\\d+)?';
const PAREN_RANGE_INNER = `(${NUM_RE})\\s*(?:-|to)\\s*(${NUM_RE})`;

const GRANTS_SKILL_LINE_RE = /^Grants\s+Skill\s*:/i;
const SCALABLE_GRANTS_SKILL_RE =
  /^Grants\s+Skill\s*:\s*Level\s+(?:\((\d+)\s*(?:-|–|—|to)\s*(\d+)\)|(\d+)\s*(?:-|–|—|to)\s*(\d+))\s+(.+?)(?:\s*\(scales\s+with\s+ilvl\))?$/i;
const UNSCALABLE_VALUE_TAG_RE = /(?:[—–-]|\s)\s*Unscalable\s+Value\b/i;

/**
 * Returns true if a Unique stat template or raw line is a `Grants Skill:` stat.
 */
export function isGrantsSkillStatTemplate(text: string): boolean {
  return GRANTS_SKILL_LINE_RE.test((text ?? '').trim());
}

/**
 * Parses a scalable `Grants Skill: Level (1-20) <Skill>` or cached
 * `Grants Skill: Level 1–20 <Skill> (scales with ilvl)` line into rollable min/max metadata.
 * Returns null for fixed/non-scalable Grants Skill lines (e.g. `Grants Skill: Raise Shield` or `Level 19 Blink`).
 */
export function parseScalableGrantsSkillLine(text: string): {
  min: number;
  max: number;
  skillName: string;
  rawText: string;
  normalizedTemplate: string;
} | null {
  const trimmed = (text ?? '').trim();
  if (!trimmed || UNSCALABLE_VALUE_TAG_RE.test(trimmed)) return null;
  const match = trimmed.match(SCALABLE_GRANTS_SKILL_RE);
  if (!match) return null;
  const rawA = Number(match[1] ?? match[3]);
  const rawB = Number(match[2] ?? match[4]);
  const skillName = (match[5] ?? '').replace(/\s+/g, ' ').trim();
  if (!skillName || !Number.isFinite(rawA) || !Number.isFinite(rawB)) return null;
  const min = Math.min(rawA, rawB);
  const max = Math.max(rawA, rawB);
  if (!(max > min)) return null;
  return {
    min,
    max,
    skillName,
    rawText: `Grants Skill: Level (${min}-${max}) ${skillName}`,
    normalizedTemplate: `Grants Skill: Level # ${skillName}`,
  };
}

/**
 * Returns true for PoB2 / PoE 2 Unique stat lines that MUST ALWAYS be classified as
 * `FIXED / UNSCALABLE STATS` even if they contain parenthesized ranges:
 *  - Any line tagged `— Unscalable Value` / `- Unscalable Value`
 *  - Non-scalable `Grants Skill:` lines without a level range (e.g. `Grants Skill: Raise Shield`,
 *    `Grants Skill: Level 19 Blink`)
 *
 * Scalable `Grants Skill: Level (1-20) <Skill>` lines are promoted to rollable stats (`ilvlScaled: true`).
 */
export function isForcedFixedUniqueLine(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (UNSCALABLE_VALUE_TAG_RE.test(trimmed)) return true;
  if (GRANTS_SKILL_LINE_RE.test(trimmed)) {
    return parseScalableGrantsSkillLine(trimmed) === null;
  }
  return false;
}

/**
 * Formats forced-fixed / unscalable lines cleanly for display inside `FIXED / UNSCALABLE STATS`.
 */
export function formatFixedUniqueLineDisplay(rawText: string): string {
  return rawText.trim();
}

/**
 * Normalizes a Unique item name for O(1) case- and apostrophe-insensitive lookup.
 */
export function normalizeUniqueNameKey(name: string): string {
  return name
    .trim()
    .replace(/[\u2018\u2019\u02BC`]/g, "'")
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Builds an O(1) lookup Map from normalized Unique name -> UniqueItemRecord.
 */
export function buildUniqueNameIndex(
  uniques: UniqueItemRecord[] | undefined
): Map<string, UniqueItemRecord> {
  const map = new Map<string, UniqueItemRecord>();
  if (!uniques || uniques.length === 0) return map;
  for (const u of uniques) {
    const key = normalizeUniqueNameKey(u.name);
    if (key && !map.has(key)) {
      map.set(key, u);
    }
  }
  return map;
}

/**
 * Extracts roll range(s) and normalized Trade-matchable template from a single cleaned PoB2 stat line.
 */
export function extractUniqueStatRange(cleanedText: string): ExtractedRangeInfo {
  const trimmed = cleanedText.trim();

  // 0a. Scalable `Grants Skill: Level (1-20) <Skill>` (or cached `Level 1–20 <Skill> (scales with ilvl)`)
  //     Promoted to a normal rollable stat (`ilvlScaled: true`) resolving to PoE 2 Trade `skill.*`.
  const scalableSkill = parseScalableGrantsSkillLine(trimmed);
  if (scalableSkill) {
    return {
      normalizedTemplate: scalableSkill.normalizedTemplate,
      isFixed: false,
      isDualRange: false,
      min: scalableSkill.min,
      max: scalableSkill.max,
      hasNegativeLeadingRange: false,
      ilvlScaled: true,
      displayRawText: scalableSkill.rawText,
    };
  }

  // 0b. Forced fixed / unscalable lines (`— Unscalable Value`, fixed non-range `Grants Skill:`)
  if (isForcedFixedUniqueLine(trimmed)) {
    return {
      normalizedTemplate: formatFixedUniqueLineDisplay(trimmed),
      isFixed: true,
      isDualRange: false,
      hasNegativeLeadingRange: false,
    };
  }

  // 1. Dual-range flat damage lines:
  //    - Adds (a-b) to (c-d) ...
  //    - Adds a to (c-d) ...
  //    - Adds (a-b) to c ...
  const dualBothRe = new RegExp(
    `\\(${PAREN_RANGE_INNER}\\)\\s+to\\s+\\(${PAREN_RANGE_INNER}\\)`,
    'i'
  );
  const dualBothMatch = trimmed.match(dualBothRe);
  if (dualBothMatch) {
    const a = Number(dualBothMatch[1]);
    const b = Number(dualBothMatch[2]);
    const c = Number(dualBothMatch[3]);
    const d = Number(dualBothMatch[4]);
    const lo1 = Math.min(a, b);
    const hi1 = Math.max(a, b);
    const lo2 = Math.min(c, d);
    const hi2 = Math.max(c, d);
    const min = round3((lo1 + lo2) / 2);
    const max = round3((hi1 + hi2) / 2);
    const normalizedTemplate = trimmed
      .replace(dualBothRe, '# to #')
      .replace(new RegExp(`\\(${PAREN_RANGE_INNER}\\)`, 'gi'), '#')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      normalizedTemplate,
      isFixed: !(Number.isFinite(min) && Number.isFinite(max) && max > min),
      isDualRange: true,
      min,
      max,
      rawRanges: [
        [lo1, hi1],
        [lo2, hi2],
      ],
      hasNegativeLeadingRange: false,
    };
  }

  const dualLeftFixedRe = new RegExp(`\\b(${NUM_RE})\\s+to\\s+\\(${PAREN_RANGE_INNER}\\)`, 'i');
  const dualLeftFixed = trimmed.match(dualLeftFixedRe);
  if (dualLeftFixed && /\badds\b/i.test(trimmed)) {
    const a = Number(dualLeftFixed[1]);
    const c = Number(dualLeftFixed[2]);
    const d = Number(dualLeftFixed[3]);
    const lo2 = Math.min(c, d);
    const hi2 = Math.max(c, d);
    const min = round3((a + lo2) / 2);
    const max = round3((a + hi2) / 2);
    const normalizedTemplate = trimmed
      .replace(dualLeftFixedRe, '# to #')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      normalizedTemplate,
      isFixed: !(Number.isFinite(min) && Number.isFinite(max) && max > min),
      isDualRange: true,
      min,
      max,
      rawRanges: [
        [a, a],
        [lo2, hi2],
      ],
      hasNegativeLeadingRange: false,
    };
  }

  const dualRightFixedRe = new RegExp(`\\(${PAREN_RANGE_INNER}\\)\\s+to\\s+(${NUM_RE})\\b`, 'i');
  const dualRightFixed = trimmed.match(dualRightFixedRe);
  if (dualRightFixed && /\badds\b/i.test(trimmed)) {
    const a = Number(dualRightFixed[1]);
    const b = Number(dualRightFixed[2]);
    const c = Number(dualRightFixed[3]);
    const lo1 = Math.min(a, b);
    const hi1 = Math.max(a, b);
    const min = round3((lo1 + c) / 2);
    const max = round3((hi1 + c) / 2);
    const normalizedTemplate = trimmed
      .replace(dualRightFixedRe, '# to #')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      normalizedTemplate,
      isFixed: !(Number.isFinite(min) && Number.isFinite(max) && max > min),
      isDualRange: true,
      min,
      max,
      rawRanges: [
        [lo1, hi1],
        [c, c],
      ],
      hasNegativeLeadingRange: false,
    };
  }

  // 2. Leading minus before positive range: e.g. `-(10-20)% to Fire Resistance`
  //    In PoE 2 Trade API, this stat uses `+#% to Fire Resistance` with signed negative values [-20, -10].
  const negLeadRe = new RegExp(`(?<!\\d)-\\((${NUM_RE})\\s*(?:-|to)\\s*(${NUM_RE})\\)`, 'i');
  const negLeadMatch = trimmed.match(negLeadRe);
  if (negLeadMatch) {
    const rawA = Number(negLeadMatch[1]);
    const rawB = Number(negLeadMatch[2]);
    if (rawA >= 0 && rawB >= 0) {
      const a = -rawA;
      const b = -rawB;
      const min = Math.min(a, b);
      const max = Math.max(a, b);
      const normalizedTemplate = trimmed
        .replace(negLeadRe, '+#')
        .replace(new RegExp(`\\(${PAREN_RANGE_INNER}\\)`, 'gi'), '#')
        .replace(/\s+/g, ' ')
        .trim();
      return {
        normalizedTemplate,
        isFixed: !(Number.isFinite(min) && Number.isFinite(max) && max > min),
        isDualRange: false,
        min,
        max,
        hasNegativeLeadingRange: false, // Already converted to signed [-20, -10] where higher (-10) is better ('up')
      };
    }
  }

  // 3. Standard single range: `(200-300)%`, `+(13-23)`, `(-20--10)%`, `(0.4-0.8)`, `(-10 to 10)%`
  const singleRangeRe = new RegExp(`\\(${PAREN_RANGE_INNER}\\)`, 'i');
  const singleMatch = trimmed.match(singleRangeRe);
  if (singleMatch) {
    const a = Number(singleMatch[1]);
    const b = Number(singleMatch[2]);
    const min = Math.min(a, b);
    const max = Math.max(a, b);
    let normalizedTemplate = trimmed
      .replace(new RegExp(`\\(${PAREN_RANGE_INNER}\\)`, 'gi'), '#')
      .replace(/\s+/g, ' ')
      .trim();
    // If the range contained negative numbers and starts with `#% to ...` or `# to ...`, normalize leading `#` to `+#`
    // so it matches official Trade stat text `+#% to ...` / `+# to ...`.
    if (min < 0 && /^#(?:%|\b)\s+to\b/i.test(normalizedTemplate)) {
      normalizedTemplate = `+${normalizedTemplate}`;
    }
    return {
      normalizedTemplate,
      isFixed: !(Number.isFinite(min) && Number.isFinite(max) && max > min),
      isDualRange: false,
      min,
      max,
      hasNegativeLeadingRange: false,
    };
  }

  // 4. Fixed / Unscalable stat line (replace static numbers with # for potential template inspection)
  const normalizedTemplate = trimmed
    .replace(/\b-?\d+(?:\.\d+)?\b/g, '#')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    normalizedTemplate,
    isFixed: true,
    isDualRange: false,
    hasNegativeLeadingRange: false,
  };
}

/**
 * Strips PoB curly-brace tags (e.g., `{tags:attack}`, `{range:0.5}`, `{variant:1,2}`, `{version:2,3}`, `{fractured}`)
 * and returns `{ cleanedText, variantNumbers, versionNumbers }`.
 */
function stripPobTagsAndExtractVariants(rawLine: string): {
  cleanedText: string;
  variantNumbers?: number[];
  versionNumbers?: number[];
} {
  let variantNumbers: number[] | undefined;
  let versionNumbers: number[] | undefined;

  // Match `{variant:1,2,3}` (ignoring `{altvariant:...}` which is PoB alternate-variant metadata)
  const variantMatch = rawLine.match(/\{variant:([\d,\s]+)\}/i);
  if (variantMatch) {
    const nums = variantMatch[1]
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1);
    if (nums.length > 0) {
      variantNumbers = nums;
    }
  }

  // Match `{version:1,2,3}` (PoB2 patch-history version tags: Pre 0.1.1 / Pre 1.0.0 / Current)
  const versionMatch = rawLine.match(/\{version:([\d,\s]+)\}/i);
  if (versionMatch) {
    const nums = versionMatch[1]
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1);
    if (nums.length > 0) {
      versionNumbers = nums;
    }
  }

  // Remove all `{...}` PoB directive tags
  const cleanedText = rawLine
    .replace(/\{[^}]*\}/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return { cleanedText, variantNumbers, versionNumbers };
}

/**
 * Creates a stable slug ID for a Unique item record.
 */
export function makeUniqueItemId(name: string, baseType: string): string {
  return `${name.trim().toLowerCase()}::${baseType.trim().toLowerCase()}`;
}

function isPobMetadataLine(rawLine: string): boolean {
  if (METADATA_LINE_RE.test(rawLine) || STANDALONE_METADATA_RE.test(rawLine)) {
    return true;
  }
  // Also catch variant-tagged metadata lines like `{variant:1}Requires Level 45` or `{variant:2}Radius: Large`,
  // while never misclassifying `Grants Skill:` implicit/mod lines as header metadata.
  if (rawLine.startsWith('{')) {
    const stripped = rawLine.replace(/\{[^}]*\}/g, '').replace(/\s+/g, ' ').trim();
    if (!stripped) return true;
    if (GRANTS_SKILL_LINE_RE.test(stripped)) return false;
    if (METADATA_LINE_RE.test(stripped) || STANDALONE_METADATA_RE.test(stripped)) {
      return true;
    }
  }
  return false;
}

const OBVIOUS_MOD_LINE_RE =
  /^(?:No\s+Physical\s+Damage|Cannot\s+|Your\s+|You\s+|Attacks\s+|Skills\s+|Socketed\s+|Immune\s+to\s+|Always\s+|Never\s+|Triggers\s+|Grants\s+|Deals?\s+|Has\s+|Gain\s+|Take\s+|Ignore\s+|Enemies\s+|Minions\s+|Allies\s+|While\s+|When\s+|If\s+|Converts?\s+|Adds\s+|Recover\s+|Energy\s+Generation|Damage\s+|Critical\s+|Elemental\s+|Physical\s+|Chaos\s+|Fire\s+|Cold\s+|Lightning\s+|Life\s+|Mana\s+|Spirit\s+|Armour\s+|Evasion\s+|Bleeding\s+|Poison\s+|Ignite\s+|Freeze\s+|Shock\s+|Chill\s+)/i;

function looksLikeBaseTypeLine(
  cleanedText: string,
  baseTypeCategoryMap?: Map<string, { categoryId: string; categoryLabel: string }>
): boolean {
  const trimmed = cleanedText.trim();
  if (!trimmed || trimmed.length > 64) return false;
  if (CORRUPTED_UNIQUE_BASE_TYPE_RE.test(trimmed)) return false;
  if (baseTypeCategoryMap?.has(trimmed.toLowerCase())) return true;
  if (/[\d+%()]/.test(trimmed)) return false;
  if (OBVIOUS_MOD_LINE_RE.test(trimmed)) return false;
  return true;
}

function resolveDefaultVariantIndex(variants: string[]): number {
  if (variants.length === 0) return 1;
  // Prefer the variant explicitly named "Current" (case-insensitive) if present
  for (let i = variants.length - 1; i >= 0; i--) {
    if (variants[i].trim().toLowerCase() === 'current') {
      return i + 1;
    }
  }
  return variants.length;
}

/**
 * Parses a single PoB2 `src/Data/Uniques/*.lua` file containing Lua `[[ ... ]]` item blocks.
 */
export function parsePob2UniquesLua(
  luaText: string,
  sourceFile: string,
  baseTypeCategoryMap?: Map<string, { categoryId: string; categoryLabel: string }>
): UniqueItemRecord[] {
  const results: UniqueItemRecord[] = [];
  if (!luaText || typeof luaText !== 'string') return results;

  const blockRe = /\[\[([\s\S]*?)\]\]/g;
  let match: RegExpExecArray | null;

  while ((match = blockRe.exec(luaText)) !== null) {
    const block = match[1];
    const rawLines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !l.startsWith('--'));

    if (rawLines.length < 2) continue;

    // Skip optional leading Rarity:/Item Class: headers if present
    let cursor = 0;
    while (
      cursor < rawLines.length &&
      /^(?:Rarity|Item\s+Class)\s*:/i.test(rawLines[cursor])
    ) {
      cursor += 1;
    }

    // Line 1 (first non-empty non-header line) is ALWAYS the Unique item name
    const name = rawLines[cursor]?.replace(/\{[^}]*\}/g, '').replace(/\s+/g, ' ').trim();
    if (!name) continue;

    const bodyLines = rawLines.slice(cursor + 1);
    if (bodyLines.length === 0) continue;

    // Step A — Extract ALL `Version:`, `Variant:`, & metadata directives across the block first,
    // preserving exact 1-based version/variant numbering and locating `Implicits: <N>`.
    type BodyLineKind = 'version_def' | 'variant_def' | 'implicits_header' | 'metadata' | 'content';
    interface ClassifiedLine {
      raw: string;
      kind: BodyLineKind;
    }

    const versions: string[] = [];
    const variants: string[] = [];
    let implicitsLineIdx = -1;
    let implicitsCount = 0;

    const classified: ClassifiedLine[] = bodyLines.map((line, idx) => {
      const versionDefMatch = line.match(/^Version\s*:\s*(.+)$/i);
      if (versionDefMatch) {
        versions.push(versionDefMatch[1].trim());
        return { raw: line, kind: 'version_def' };
      }

      const varDefMatch = line.match(/^Variant\s*:\s*(.+)$/i);
      if (varDefMatch) {
        variants.push(varDefMatch[1].trim());
        return { raw: line, kind: 'variant_def' };
      }

      const impMatch = line.match(/^Implicits\s*:\s*(\d+)/i);
      if (impMatch) {
        if (implicitsLineIdx === -1) {
          implicitsLineIdx = idx;
          implicitsCount = Number(impMatch[1]) || 0;
        }
        return { raw: line, kind: 'implicits_header' };
      }

      if (isPobMetadataLine(line)) {
        return { raw: line, kind: 'metadata' };
      }

      return { raw: line, kind: 'content' };
    });

    const activeVersion = resolveDefaultVariantIndex(versions);
    const totalVariants = Math.max(variants.length, 1);
    const defaultVariant = resolveDefaultVariantIndex(variants);

    // Step B — Collect single or multi-variant base type line(s) cleanly and remove them from mod lines.
    const baseLineIndices = new Set<number>();
    const candidateBases: Array<{ cleanedText: string; variantNumbers?: number[] }> = [];

    const addBaseCandidate = (idx: number) => {
      const { cleanedText, variantNumbers, versionNumbers } = stripPobTagsAndExtractVariants(
        classified[idx].raw
      );
      baseLineIndices.add(idx);
      // Exclude legacy patch-version base types when a newer `Version: Current` exists
      if (
        versions.length > 0 &&
        versionNumbers &&
        versionNumbers.length > 0 &&
        !versionNumbers.includes(activeVersion)
      ) {
        return;
      }
      if (cleanedText && !CORRUPTED_UNIQUE_BASE_TYPE_RE.test(cleanedText)) {
        candidateBases.push({ cleanedText, variantNumbers });
      }
    };

    if (implicitsLineIdx !== -1) {
      // Authoritative boundary: ALL content lines strictly before `Implicits: N` are base type line(s).
      for (let i = 0; i < implicitsLineIdx; i++) {
        if (classified[i].kind === 'content') {
          addBaseCandidate(i);
        }
      }
    } else {
      // No `Implicits:` header: first check content lines appearing before the first directive
      // (`Version:`, `Variant:`, `League:`, `Source:`, `Requires Level`, etc.).
      const firstDirectiveIdx = classified.findIndex(
        (c) => c.kind === 'version_def' || c.kind === 'variant_def' || c.kind === 'metadata'
      );

      if (firstDirectiveIdx > 0) {
        for (let i = 0; i < firstDirectiveIdx; i++) {
          if (classified[i].kind === 'content') {
            addBaseCandidate(i);
          }
        }
      }

      // If directives appeared BEFORE the base type line (e.g. `Hand of Wisdom and Action` where
      // `Variant:` + `Source:` precede `{variant:1}Furtive Wraps` / `{variant:2}Spiral Wraps`),
      // or if there were no directives at all, collect the base line(s) starting at the first content line.
      if (candidateBases.length === 0) {
        const firstContentIdx = classified.findIndex((c) => c.kind === 'content');
        if (firstContentIdx !== -1) {
          const firstParsed = stripPobTagsAndExtractVariants(classified[firstContentIdx].raw);
          addBaseCandidate(firstContentIdx);

          if (firstParsed.variantNumbers && firstParsed.variantNumbers.length > 0) {
            const coveredVariants = new Set<number>(firstParsed.variantNumbers);
            for (let j = firstContentIdx + 1; j < classified.length; j++) {
              if (classified[j].kind !== 'content') break;
              const nextParsed = stripPobTagsAndExtractVariants(classified[j].raw);
              if (!nextParsed.variantNumbers || nextParsed.variantNumbers.length === 0) break;
              const overlaps = nextParsed.variantNumbers.some((v) => coveredVariants.has(v));
              if (overlaps) break;
              if (!looksLikeBaseTypeLine(nextParsed.cleanedText, baseTypeCategoryMap)) break;
              addBaseCandidate(j);
              for (const v of nextParsed.variantNumbers) {
                coveredVariants.add(v);
              }
            }
          }
        }
      }
    }

    // Build `baseTypeByVariant` covering every variant 1..V cleanly
    const baseTypeByVariant: Record<number, string> = {};
    let untaggedBase = '';
    for (const cand of candidateBases) {
      if (cand.variantNumbers && cand.variantNumbers.length > 0) {
        for (const v of cand.variantNumbers) {
          if (v >= 1 && v <= totalVariants) {
            baseTypeByVariant[v] = cand.cleanedText;
          }
        }
      } else if (!untaggedBase) {
        untaggedBase = cand.cleanedText;
      }
    }

    for (let v = 1; v <= totalVariants; v++) {
      if (baseTypeByVariant[v]) continue;
      if (untaggedBase) {
        baseTypeByVariant[v] = untaggedBase;
        continue;
      }
      // Inherit from nearest preceding mapped variant (e.g. Voll's Protector tagging {variant:1} + {variant:2} on a 3-variant unique)
      let inherited = '';
      for (let k = v - 1; k >= 1; k--) {
        if (baseTypeByVariant[k]) {
          inherited = baseTypeByVariant[k];
          break;
        }
      }
      if (!inherited) {
        for (let k = v + 1; k <= totalVariants; k++) {
          if (baseTypeByVariant[k]) {
            inherited = baseTypeByVariant[k];
            break;
          }
        }
      }
      if (inherited) {
        baseTypeByVariant[v] = inherited;
      }
    }

    const baseType = (
      baseTypeByVariant[defaultVariant] ||
      untaggedBase ||
      candidateBases[candidateBases.length - 1]?.cleanedText ||
      ''
    ).trim();

    if (!baseType || CORRUPTED_UNIQUE_BASE_TYPE_RE.test(baseType)) continue;

    // Step C — Parse remaining mod lines with `Implicits: N` section slicing.
    // IMPORTANT: `Implicits: N` in PoB2 counts ALL N content lines after the header (including legacy `{version:...}` lines),
    // so we MUST decrement `implicitLinesRemaining` BEFORE skipping superseded `{version:...}` lines!
    let implicitLinesRemaining = implicitsLineIdx !== -1 ? implicitsCount : 0;
    const modStartIdx = implicitsLineIdx !== -1 ? implicitsLineIdx + 1 : 0;

    const parsedLines: UniqueStatLine[] = [];
    let lineOrdinal = 0;

    for (let i = modStartIdx; i < classified.length; i++) {
      if (classified[i].kind !== 'content') continue;
      if (baseLineIndices.has(i)) continue;

      const { cleanedText, variantNumbers, versionNumbers } = stripPobTagsAndExtractVariants(
        classified[i].raw
      );
      if (!cleanedText) continue;

      const section: 'implicit' | 'explicit' =
        implicitsLineIdx !== -1 && implicitLinesRemaining > 0 ? 'implicit' : 'explicit';
      if (section === 'implicit') {
        implicitLinesRemaining -= 1;
      }

      // Strictly exclude legacy / historical patch-version mods (`{version:1}` when Current is `3`, etc.)
      if (
        versions.length > 0 &&
        versionNumbers &&
        versionNumbers.length > 0 &&
        !versionNumbers.includes(activeVersion)
      ) {
        continue;
      }

      const rangeInfo = extractUniqueStatRange(cleanedText);
      const displayRawText = rangeInfo.isFixed
        ? formatFixedUniqueLineDisplay(cleanedText)
        : (rangeInfo.displayRawText ?? cleanedText);
      const defaultDirection = rangeInfo.isFixed
        ? 'up'
        : detectUniqueStatDefaultDirection(cleanedText, rangeInfo.hasNegativeLeadingRange);

      const statLineId = `${section === 'implicit' ? 'imp' : 'exp'}::${lineOrdinal}::${rangeInfo.normalizedTemplate.toLowerCase()}`;
      lineOrdinal += 1;

      parsedLines.push({
        id: statLineId,
        rawText: displayRawText,
        normalizedTemplate: rangeInfo.normalizedTemplate,
        section,
        ...(variantNumbers ? { variantNumbers } : {}),
        isFixed: rangeInfo.isFixed,
        isDualRange: rangeInfo.isDualRange,
        ...(rangeInfo.min !== undefined ? { min: rangeInfo.min } : {}),
        ...(rangeInfo.max !== undefined ? { max: rangeInfo.max } : {}),
        ...(rangeInfo.rawRanges ? { rawRanges: rangeInfo.rawRanges } : {}),
        defaultDirection,
        ...(rangeInfo.ilvlScaled ? { ilvlScaled: true } : {}),
      });
    }

    const { categoryId, categoryLabel } = resolveUniqueCategory(
      baseType,
      sourceFile,
      baseTypeCategoryMap
    );

    results.push({
      id: makeUniqueItemId(name, baseType),
      name,
      baseType,
      baseTypeByVariant,
      categoryId,
      categoryLabel,
      sourceFile,
      variants,
      defaultVariant,
      lines: parsedLines,
    });
  }

  return results;
}

/**
 * Parses Path of Building PoE 2 `src/Data/ModVeiled.lua` (`UniqueHeart*` entries)
 * into a complete Variable-Mod-Pool `UniqueItemRecord` for **Heart of the Well** (`Diamond`).
 *
 * - Extracts every `["UniqueHeart..."]` mod with its exact `(min-max)` range and official PoE 2 `tradeHashes`.
 * - Merges duplicate-hash prefix/suffix pairs (e.g. Cooldown Recovery Rate `(2-18)%`, Skill Effect Duration `(3-15)%`)
 *   into a single unified entry so zero duplicate Trade Stat IDs exist.
 * - Preserves single-value pool mods (e.g. `+1% to all Maximum Elemental Resistances`, `Gain 1 Rage on Melee Hit`)
 *   as rollable (`isFixed: false`, `isPoolSingleValue: true`) instead of relegating them to Fixed Stats.
 */
export function parsePob2HeartOfTheWellFromModVeiled(
  modVeiledLuaText: string
): UniqueItemRecord | null {
  if (!modVeiledLuaText || typeof modVeiledLuaText !== 'string') return null;

  const entryRe =
    /\["(UniqueHeart[^"]+)"\]\s*=\s*\{\s*affix\s*=\s*"[^"]*",\s*"([^"]+)"[\s\S]*?tradeHashes\s*=\s*\{\s*\[(\d+)\]/g;
  const byStatId = new Map<
    string,
    {
      rawText: string;
      normalizedTemplate: string;
      min: number;
      max: number;
      isPoolSingleValue: boolean;
      tradeStatId: string;
    }
  >();

  let match: RegExpExecArray | null;
  while ((match = entryRe.exec(modVeiledLuaText)) !== null) {
    const rawText = match[2].replace(/\s+/g, ' ').trim();
    const hash = match[3].trim();
    if (!rawText || !hash) continue;
    const tradeStatId = `explicit.stat_${hash}`;

    const rangeMatch = rawText.match(/\((-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)\)/);
    let min: number;
    let max: number;
    let isPoolSingleValue = false;
    let normalizedTemplate: string;

    if (rangeMatch) {
      min = Math.min(Number(rangeMatch[1]), Number(rangeMatch[2]));
      max = Math.max(Number(rangeMatch[1]), Number(rangeMatch[2]));
      normalizedTemplate = rawText
        .replace(/\((-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)\)/g, '#')
        .replace(/\s+/g, ' ')
        .trim();
    } else {
      const numMatch = rawText.match(/(?:^|[^\d])(-?\d+(?:\.\d+)?)/);
      const val = numMatch ? Number(numMatch[1]) : 1;
      min = Number.isFinite(val) ? val : 1;
      max = min;
      isPoolSingleValue = true;
      normalizedTemplate = rawText
        .replace(/\b-?\d+(?:\.\d+)?\b/g, '#')
        .replace(/\s+/g, ' ')
        .trim();
    }

    const existing = byStatId.get(tradeStatId);
    if (existing) {
      existing.min = Math.min(existing.min, min);
      existing.max = Math.max(existing.max, max);
      existing.isPoolSingleValue = existing.min === existing.max;
      existing.rawText = existing.isPoolSingleValue
        ? existing.normalizedTemplate.replace('#', String(existing.max))
        : existing.normalizedTemplate.replace('#', `(${existing.min}-${existing.max})`);
    } else {
      byStatId.set(tradeStatId, {
        rawText,
        normalizedTemplate,
        min,
        max,
        isPoolSingleValue,
        tradeStatId,
      });
    }
  }

  if (byStatId.size === 0) return null;

  const lines: UniqueStatLine[] = Array.from(byStatId.values()).map((item, idx) => ({
    id: `exp::${idx}::${item.normalizedTemplate.toLowerCase()}`,
    rawText: item.rawText,
    normalizedTemplate: item.normalizedTemplate,
    section: 'explicit',
    isFixed: false,
    isDualRange: false,
    min: item.min,
    max: item.max,
    defaultDirection: 'up',
    preferredTradeStatId: item.tradeStatId,
    ...(item.isPoolSingleValue ? { isPoolSingleValue: true } : {}),
  }));

  return {
    id: makeUniqueItemId('Heart of the Well', 'Diamond'),
    name: 'Heart of the Well',
    baseType: 'Diamond',
    categoryId: 'jewel.standard',
    categoryLabel: 'Jewel',
    sourceFile: 'ModVeiled.lua',
    variants: [],
    defaultVariant: 1,
    variableModPool: true,
    maxRolledMods: 4,
    lines,
  };
}

/**
 * Parses multiple fetched PoB2 Unique `.lua` files and deduplicates by `UniqueItemRecord.id`,
 * returning a deterministically sorted array of PoE 2 Uniques.
 * Always injects the complete variable-mod-pool **Heart of the Well** (`Diamond`) definition
 * (parsed live from `ModVeiled.lua` when available, falling back to the verified bundled pool).
 */
export function parseAllPob2UniquesFiles(
  files: Array<{ fileName: string; luaText: string }>,
  basesByCategory?: Record<string, BaseItemEntry[]>,
  categories?: ItemCategoryMeta[],
  modVeiledLuaText?: string | null
): UniqueItemRecord[] {
  const baseTypeCategoryMap = buildBaseTypeCategoryMap(basesByCategory, categories);
  const byId = new Map<string, UniqueItemRecord>();

  for (const file of files) {
    const parsed = parsePob2UniquesLua(file.luaText, file.fileName, baseTypeCategoryMap);
    for (const item of parsed) {
      const existing = byId.get(item.id);
      // Prefer non-special file definitions over special.lua duplicates if both exist
      if (!existing || existing.sourceFile === 'special.lua') {
        byId.set(item.id, item);
      }
    }
  }

  // Always inject/upgrade Heart of the Well from live ModVeiled.lua (or verified bundled pool)
  const heartFromLua = modVeiledLuaText
    ? parsePob2HeartOfTheWellFromModVeiled(modVeiledLuaText)
    : null;
  const heartRecord = heartFromLua ?? createBundledHeartOfTheWellUnique();
  byId.set(heartRecord.id, heartRecord);

  return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Strictly deduplicates UniqueStatLine entries within a single section (`implicit`, `explicit`, or `fixed`)
 * by normalized `#` template, keeping ONLY the single latest/active entry when duplicates occur.
 */
function deduplicateSectionLinesByTemplate(lines: UniqueStatLine[]): UniqueStatLine[] {
  if (lines.length <= 1) return lines;
  const deduped: UniqueStatLine[] = [];
  const indexByKey = new Map<string, number>();
  for (const line of lines) {
    const key = normalizeSignAgnosticText(line.normalizedTemplate || line.rawText);
    if (!key) {
      deduped.push(line);
      continue;
    }
    const existingIdx = indexByKey.get(key);
    if (existingIdx !== undefined) {
      // Keep ONLY the latest/active entry (replacing the superseded earlier entry in place)
      deduped[existingIdx] = line;
    } else {
      indexByKey.set(key, deduped.length);
      deduped.push(line);
    }
  }
  return deduped;
}

/**
 * Strictly deduplicates rollable UniqueStatLine entries within a single section by BOTH
 * normalized template AND resolved PoE 2 Trade `statId`, keeping ONLY the single latest/active entry.
 */
export function deduplicateUniqueLinesByTradeId(
  lines: UniqueStatLine[],
  resolvedStatByLineId: Map<string, ResolvedUniqueStatTradeResult>
): UniqueStatLine[] {
  if (lines.length <= 1) return lines;
  const deduped: UniqueStatLine[] = [];
  const indexByStatId = new Map<string, number>();
  for (const line of lines) {
    const statId = resolvedStatByLineId.get(line.id)?.statId;
    if (!statId) {
      deduped.push(line);
      continue;
    }
    const existingIdx = indexByStatId.get(statId);
    if (existingIdx !== undefined) {
      deduped[existingIdx] = line;
    } else {
      indexByStatId.set(statId, deduped.length);
      deduped.push(line);
    }
  }
  return deduped;
}

/**
 * Returns the active implicit & explicit lines for a given Unique item and 1-based variant index:
 *  - Promotes scalable `Grants Skill: Level X–Y <Skill>` lines (including stale cached `(scales with ilvl)` lines)
 *    into rollable `IMPLICIT ROLLS` / `EXPLICIT ROLLS` with `ilvlScaled: true`.
 *  - Runs a strict per-section deduplication pass so no two entries in the same section share
 *    the same normalized `#` template (keeping only the latest/active entry).
 */
export function getActiveUniqueLines(
  unique: UniqueItemRecord,
  variantIndex?: number
): {
  rollableImplicits: UniqueStatLine[];
  rollableExplicits: UniqueStatLine[];
  fixedLines: UniqueStatLine[];
} {
  const activeVariant =
    unique.variants.length > 0
      ? Math.max(1, Math.min(unique.variants.length, variantIndex ?? unique.defaultVariant))
      : 1;

  const rollableImplicits: UniqueStatLine[] = [];
  const rollableExplicits: UniqueStatLine[] = [];
  const fixedLines: UniqueStatLine[] = [];

  for (const line of unique.lines) {
    if (
      unique.variants.length > 0 &&
      line.variantNumbers &&
      line.variantNumbers.length > 0 &&
      !line.variantNumbers.includes(activeVariant)
    ) {
      continue;
    }

    // Auto-promote stale cached `Grants Skill: Level 1–20 <Skill> (scales with ilvl)` lines to rollable
    const scalableSkill = parseScalableGrantsSkillLine(line.rawText);
    if (scalableSkill) {
      const promoted: UniqueStatLine =
        !line.isFixed &&
        line.ilvlScaled &&
        line.min === scalableSkill.min &&
        line.max === scalableSkill.max &&
        line.normalizedTemplate === scalableSkill.normalizedTemplate
          ? line
          : {
              ...line,
              rawText: scalableSkill.rawText,
              normalizedTemplate: scalableSkill.normalizedTemplate,
              isFixed: false,
              isDualRange: false,
              min: scalableSkill.min,
              max: scalableSkill.max,
              rawRanges: undefined,
              defaultDirection: 'up',
              ilvlScaled: true,
            };
      if (promoted.section === 'implicit') {
        rollableImplicits.push(promoted);
      } else {
        rollableExplicits.push(promoted);
      }
      continue;
    }

    if (!line.isPoolSingleValue && (line.isFixed || isForcedFixedUniqueLine(line.rawText))) {
      const formattedRaw = formatFixedUniqueLineDisplay(line.rawText);
      if (line.isFixed && formattedRaw === line.rawText && line.min === undefined && line.max === undefined) {
        fixedLines.push(line);
      } else {
        fixedLines.push({
          ...line,
          rawText: formattedRaw,
          isFixed: true,
          isDualRange: false,
          min: undefined,
          max: undefined,
          rawRanges: undefined,
          ilvlScaled: undefined,
        });
      }
    } else if (line.section === 'implicit') {
      rollableImplicits.push(line);
    } else {
      rollableExplicits.push(line);
    }
  }

  return {
    rollableImplicits: deduplicateSectionLinesByTemplate(rollableImplicits),
    rollableExplicits: deduplicateSectionLinesByTemplate(rollableExplicits),
    fixedLines: deduplicateSectionLinesByTemplate(fixedLines),
  };
}

/**
 * Manual mapping override key used in `ManualStatMappings` for Unique stats.
 */
export function getUniqueStatMappingKey(categoryId: string, statLine: UniqueStatLine): string {
  const norm = normalizeSignAgnosticText(statLine.normalizedTemplate);
  return `unique::${categoryId}::${statLine.section}::${norm}`;
}

/**
 * Builds an `O(1)` lookup map from normalized stat text -> `ModDefinition` for a category's
 * `BASE MODS` pool, preserving PoE 2 Local vs Global Trade Stat IDs (e.g. Gloves Evasion is local
 * while Attack Speed is global; Weapon Phys % and Attack Speed are local).
 */
export function buildCategoryBaseModLookup(
  categoryMods: ModDefinition[] | undefined
): Map<string, ModDefinition> {
  const map = new Map<string, ModDefinition>();
  if (!categoryMods || categoryMods.length === 0) return map;

  for (const mod of categoryMods) {
    if (mod.pool !== 'base' || !mod.tradeStatId) continue;

    // Index both the exact normalized text (keeping `(local)` if any) and the stripped stem
    // without `(local)` so Unique text like `#% increased Evasion Rating` hits the category's
    // local `#% increased Evasion Rating (Local)` mod in O(1)!
    const rawWithoutLocal = mod.text.replace(/\s*\(local\)\s*/gi, ' ').replace(/\s+/g, ' ').trim();
    const key1 = normalizeSignAgnosticText(rawWithoutLocal);
    const key2 = normalizeStatText(rawWithoutLocal);

    // Prefer local base mod over global if both somehow exist on the same category
    if (key1) {
      const existing = map.get(key1);
      if (!existing || (mod.isLocal && !existing.isLocal)) {
        map.set(key1, mod);
      }
    }
    if (key2 && key2 !== key1) {
      const existing = map.get(key2);
      if (!existing || (mod.isLocal && !existing.isLocal)) {
        map.set(key2, mod);
      }
    }
  }

  return map;
}

export interface ResolvedUniqueStatTradeResult {
  statId?: string;
  statText?: string;
  isManual: boolean;
  source: 'manual' | 'category_base' | 'trade_index' | 'unmapped';
  allSameTextCandidates: TradeStatEntry[];
}

function getUniqueStatCandidates(
  statLine: UniqueStatLine,
  statIndex: StatLookupIndex
): TradeStatEntry[] {
  const signAgnostic = normalizeSignAgnosticText(statLine.normalizedTemplate);
  const norm = normalizeStatText(statLine.normalizedTemplate);
  const isGrantsSkill = isGrantsSkillStatTemplate(statLine.normalizedTemplate);
  const preferredType = statLine.section === 'implicit' ? 'implicit' : 'explicit';

  const candidates: TradeStatEntry[] = [];
  const seen = new Set<string>();
  const push = (list?: TradeStatEntry[]) => {
    if (!list) return;
    for (const entry of list) {
      if (!seen.has(entry.id)) {
        seen.add(entry.id);
        candidates.push(entry);
      }
    }
  };

  if (isGrantsSkill) {
    push(statIndex.byTypeAndNormalizedText.get(`skill::${signAgnostic}`));
    push(statIndex.byTypeAndNorm.get(`skill::${norm}`));
    push(statIndex.byTypeAndStem.get(`skill::${signAgnostic}`));
  }

  push(statIndex.byTypeAndNormalizedText.get(`${preferredType}::${signAgnostic}`));
  push(statIndex.byTypeAndNorm.get(`${preferredType}::${norm}`));
  push(statIndex.byTypeAndStem.get(`${preferredType}::${signAgnostic}`));
  if (preferredType === 'implicit') {
    push(statIndex.byTypeAndNormalizedText.get(`explicit::${signAgnostic}`));
    push(statIndex.byTypeAndStem.get(`explicit::${signAgnostic}`));
  } else if (isGrantsSkill) {
    push(statIndex.byTypeAndNormalizedText.get(`implicit::${signAgnostic}`));
    push(statIndex.byTypeAndStem.get(`implicit::${signAgnostic}`));
  }
  push(statIndex.byNormalizedText.get(signAgnostic));
  push(statIndex.byStrippedNorm.get(norm));

  return candidates;
}

function shouldPreferLocalUniqueStat(template: string, categoryId: string): boolean {
  const clean = template.trim();
  if (!clean) return false;
  if (/\b(global|from\s+equipped|while|when|if\s+you|recently|allies|minions)\b/i.test(clean)) {
    return false;
  }
  const isArmourOrOffhandDefense =
    categoryId.startsWith('armour.') ||
    categoryId === 'offhand.shield' ||
    categoryId === 'offhand.buckler' ||
    categoryId === 'offhand.focus';
  if (isArmourOrOffhandDefense) {
    return (
      /^#%\s+increased\s+(?:armour|evasion\s+rating|energy\s+shield|armour\s+and\s+evasion|armour\s+and\s+energy\s+shield|evasion\s+and\s+energy\s+shield|block\s+chance)$/i.test(
        clean
      ) ||
      /^\+?#\s+to\s+(?:armour|evasion\s+rating|maximum\s+energy\s+shield)$/i.test(clean)
    );
  }
  if (categoryId.startsWith('weapon.')) {
    if (/\bto\s+(?:attacks|spells)\b/i.test(clean)) return false;
    return (
      /^#%\s+increased\s+(?:physical\s+damage|attack\s+speed)$/i.test(clean) ||
      /^\+?#%\s+to\s+critical\s+(?:hit|strike)\s+chance$/i.test(clean) ||
      /^adds\s+#\s+to\s+#\s+(?:physical|fire|cold|lightning|chaos)\s+damage$/i.test(clean)
    );
  }
  return false;
}

/**
 * Strictly `O(1)` Trade `stat_id` resolution for a single Unique stat line:
 *  1. Checks user `manualMappings` override first.
 *  2. For explicit stats, checks the Unique's category `BASE MODS` pool map so Local vs Global
 *     Trade IDs match automatically (e.g., Gloves local Evasion vs global Attack Speed).
 *  3. Falls back to the pre-indexed `StatLookupIndex` maps (`byTypeAndNormalizedText`,
 *     `byTypeAndNorm`, `byTypeAndStem`, `byNormalizedText`, `byStrippedNorm`).
 */
export function resolveUniqueStatTradeId(
  statLine: UniqueStatLine,
  categoryId: string,
  categoryBaseModLookup: Map<string, ModDefinition>,
  statIndex: StatLookupIndex,
  manualMappings: ManualStatMappings
): ResolvedUniqueStatTradeResult {
  const mappingKey = getUniqueStatMappingKey(categoryId, statLine);
  const allCandidates = getUniqueStatCandidates(statLine, statIndex);

  // 1. User manual override (verify statId still exists in Trade index when loaded, so removed Patch 1.0 IDs auto-fallback)
  const manual = manualMappings[mappingKey];
  if (manual?.statId) {
    const validateExisting =
      statIndex.byId.size >= MIN_FULL_TRADE_STATS_FOR_STALE_OVERRIDE_CHECK;
    const liveEntry = statIndex.byId.get(manual.statId);
    if (!validateExisting || liveEntry) {
      return {
        statId: manual.statId,
        statText: liveEntry?.text ?? manual.statText,
        isManual: true,
        source: 'manual',
        allSameTextCandidates: allCandidates,
      };
    }
  }

  // 1b. Authoritative preferred Trade Stat ID (e.g. PoB2 ModVeiled.lua tradeHashes on Heart of the Well)
  if (statLine.preferredTradeStatId) {
    const liveEntry = statIndex.byId.get(statLine.preferredTradeStatId);
    return {
      statId: statLine.preferredTradeStatId,
      statText: liveEntry?.text ?? statLine.normalizedTemplate,
      isManual: false,
      source: 'trade_index',
      allSameTextCandidates: allCandidates,
    };
  }

  const signAgnostic = normalizeSignAgnosticText(statLine.normalizedTemplate);
  const norm = normalizeStatText(statLine.normalizedTemplate);

  // 2. Category BASE MODS pool lookup (explicit lines only — guarantees exact Local vs Global ID)
  if (statLine.section === 'explicit') {
    const baseMod = categoryBaseModLookup.get(signAgnostic) ?? categoryBaseModLookup.get(norm);
    if (baseMod?.tradeStatId) {
      return {
        statId: baseMod.tradeStatId,
        statText: baseMod.tradeStatText ?? baseMod.text,
        isManual: false,
        source: 'category_base',
        allSameTextCandidates: allCandidates,
      };
    }
  }

  // 3. Pre-indexed O(1) StatLookupIndex lookup
  const isGrantsSkill = isGrantsSkillStatTemplate(statLine.normalizedTemplate);
  const preferredTypes: string[] = isGrantsSkill
    ? statLine.section === 'implicit'
      ? ['skill', 'implicit', 'explicit']
      : ['skill', 'explicit', 'implicit']
    : statLine.section === 'implicit'
      ? ['implicit']
      : categoryId === 'sanctum.relic'
        ? ['sanctum', 'explicit']
        : ['explicit'];
  const preferLocal = shouldPreferLocalUniqueStat(statLine.normalizedTemplate, categoryId);
  const pickBest = (list?: TradeStatEntry[]): TradeStatEntry | undefined => {
    if (!list || list.length === 0) return undefined;
    if (list.length === 1) return list[0];
    if (preferLocal) {
      const localEntry = list.find((e) => /\(local\)/i.test(e.text));
      if (localEntry) return localEntry;
    } else {
      const nonLocal = list.find((e) => !/\(local\)/i.test(e.text));
      if (nonLocal) return nonLocal;
    }
    return list[0];
  };

  let directPreferred: TradeStatEntry | undefined;
  for (const preferredType of preferredTypes) {
    directPreferred =
      pickBest(statIndex.byTypeAndNormalizedText.get(`${preferredType}::${signAgnostic}`)) ??
      pickBest(statIndex.byTypeAndNorm.get(`${preferredType}::${norm}`)) ??
      pickBest(statIndex.byTypeAndStem.get(`${preferredType}::${signAgnostic}`));
    if (directPreferred) break;
  }

  if (directPreferred) {
    return {
      statId: directPreferred.id,
      statText: directPreferred.text,
      isManual: false,
      source: 'trade_index',
      allSameTextCandidates: allCandidates,
    };
  }

  const preferredType = preferredTypes[0];

  // Implicit fallback -> explicit (some PoE 2 implicit stats share explicit IDs or vice versa)
  if (preferredType === 'implicit') {
    const expFallback =
      pickBest(statIndex.byTypeAndNormalizedText.get(`explicit::${signAgnostic}`)) ??
      pickBest(statIndex.byTypeAndNorm.get(`explicit::${norm}`)) ??
      pickBest(statIndex.byTypeAndStem.get(`explicit::${signAgnostic}`));
    if (expFallback) {
      return {
        statId: expFallback.id,
        statText: expFallback.text,
        isManual: false,
        source: 'trade_index',
        allSameTextCandidates: allCandidates,
      };
    }
  }

  // Cross-type fallback (e.g. `enchant` or `explicit` via stripped norm)
  const anyMatch =
    pickBest(statIndex.byNormalizedText.get(signAgnostic)) ??
    pickBest(statIndex.byStrippedNorm.get(norm));

  if (anyMatch) {
    return {
      statId: anyMatch.id,
      statText: anyMatch.text,
      isManual: false,
      source: 'trade_index',
      allSameTextCandidates: allCandidates,
    };
  }

  return {
    isManual: false,
    source: 'unmapped',
    allSameTextCandidates: allCandidates,
  };
}
