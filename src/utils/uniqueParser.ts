import { POE2_CATEGORIES } from '../data/categories';
import {
  BaseItemEntry,
  ManualStatMappings,
  ModDefinition,
  TradeStatEntry,
  UniqueItemRecord,
  UniqueRollDirection,
  UniqueStatLine,
} from '../types/poe2';
import {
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
  'charm.lua',
  'jewel.lua',
  'flask.lua',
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
  'charm.lua': { categoryId: 'other.charm', categoryLabel: 'Charm' },
  'jewel.lua': { categoryId: 'other.jewel', categoryLabel: 'Jewel' },
  'flask.lua': { categoryId: 'other.flask', categoryLabel: 'Flask' },
  'talisman.lua': { categoryId: 'other.talisman', categoryLabel: 'Talisman' },
  'special.lua': { categoryId: 'other.special', categoryLabel: 'Unique' },
};

const METADATA_LINE_RE =
  /^(?:League|Source|Requires\s+Level|LevelReq|Has\s+Alt\s+Variant|Selected\s+Variant|Selected\s+Alt\s+Variant|Variant|Implicits|Armour|Evasion|Energy\s+Shield|Ward|Sockets|Quality|Item\s+Level|Radius|Limited\s+to|Crafted|Prefix|Suffix|Catalyst|CatalystQuality|Unique\s+ID|Upgrade|Flavour\s+Text|Note|BasePercentile|ArmourBasePercentile|EvasionBasePercentile|EnergyShieldBasePercentile|Block\s+Chance|Physical\s+Damage|Critical\s+Strike\s+Chance|Attacks\s+per\s+Second|Weapon\s+Range|Spirit|Charges|Lasts)\s*:/i;

const STANDALONE_METADATA_RE =
  /^(?:Shaper\s+Item|Elder\s+Item|Fractured\s+Item|Synthesised\s+Item|Corrupted|Mirrored|Split|Unidentified|Relic|Foil\s+Unique|Requires\s+Level\s+\d+.*)$/i;

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * Builds an `O(1)` lookup map from lowercase base type name -> `{ categoryId, categoryLabel }`
 * using the already-indexed RePoE `basesByCategory`.
 */
export function buildBaseTypeCategoryMap(
  basesByCategory?: Record<string, BaseItemEntry[]>
): Map<string, { categoryId: string; categoryLabel: string }> {
  const map = new Map<string, { categoryId: string; categoryLabel: string }>();
  if (!basesByCategory) return map;
  for (const [categoryId, entries] of Object.entries(basesByCategory)) {
    const categoryLabel = CATEGORY_LABEL_BY_ID.get(categoryId) ?? categoryId;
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
    return { categoryId: 'other.charm', categoryLabel: 'Charm' };
  }
  if (/\bjewel\b|\bdiamond\b|\bemerald\b|\bruby\b|\bsapphire\b|\btime-lost\b/i.test(cleanBase)) {
    return { categoryId: 'other.jewel', categoryLabel: 'Jewel' };
  }
  if (/\bflask\b/i.test(cleanBase)) {
    return { categoryId: 'other.flask', categoryLabel: 'Flask' };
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
}

const NUM_RE = '-?\\d+(?:\\.\\d+)?';
const PAREN_RANGE_INNER = `(${NUM_RE})\\s*(?:-|to)\\s*(${NUM_RE})`;

const GRANTS_SKILL_LINE_RE = /^Grants\s+Skill\s*:/i;
const UNSCALABLE_VALUE_TAG_RE = /(?:[—–-]|\s)\s*Unscalable\s+Value\b/i;

/**
 * Returns true for PoB2 / PoE 2 Unique stat lines that MUST ALWAYS be classified as
 * `FIXED / UNSCALABLE STATS` even if they contain parenthesized ranges like `(1-20)`:
 *  - `Grants Skill: Level (1-20) ...` (scales with item level, never Divine-rollable)
 *  - Any line tagged `— Unscalable Value` / `- Unscalable Value`
 */
export function isForcedFixedUniqueLine(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  return GRANTS_SKILL_LINE_RE.test(trimmed) || UNSCALABLE_VALUE_TAG_RE.test(trimmed);
}

/**
 * Formats forced-fixed / unscalable lines cleanly for display inside `FIXED / UNSCALABLE STATS`.
 * E.g. `Grants Skill: Level (1-20) Crushing Fear` ->
 *      `Grants Skill: Level 1–20 Crushing Fear (scales with ilvl)`
 */
export function formatFixedUniqueLineDisplay(rawText: string): string {
  const trimmed = rawText.trim();
  if (GRANTS_SKILL_LINE_RE.test(trimmed)) {
    const rangeRe = new RegExp(`\\(${PAREN_RANGE_INNER}\\)`, 'i');
    if (rangeRe.test(trimmed)) {
      const replaced = trimmed.replace(rangeRe, '$1–$2').replace(/\s+/g, ' ').trim();
      return /\(scales with ilvl\)/i.test(replaced) ? replaced : `${replaced} (scales with ilvl)`;
    }
    return trimmed;
  }
  return trimmed;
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

  // 0. Forced fixed / unscalable lines (`Grants Skill: Level (1-20) ...`, `— Unscalable Value`)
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
 * Strips PoB curly-brace tags (e.g., `{tags:attack}`, `{range:0.5}`, `{variant:1,2}`, `{fractured}`)
 * and returns `{ cleanedText, variantNumbers }`.
 */
function stripPobTagsAndExtractVariants(rawLine: string): {
  cleanedText: string;
  variantNumbers?: number[];
} {
  let variantNumbers: number[] | undefined;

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

  // Remove all `{...}` PoB directive tags
  const cleanedText = rawLine
    .replace(/\{[^}]*\}/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return { cleanedText, variantNumbers };
}

/**
 * Creates a stable slug ID for a Unique item record.
 */
export function makeUniqueItemId(name: string, baseType: string): string {
  return `${name.trim().toLowerCase()}::${baseType.trim().toLowerCase()}`;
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
      .filter((l) => l.length > 0);

    if (rawLines.length < 2) continue;

    // First two non-empty lines are Name and Base Type (skip optional leading "Rarity: UNIQUE" if ever present)
    let cursor = 0;
    if (/^Rarity\s*:/i.test(rawLines[cursor])) {
      cursor += 1;
    }
    const name = rawLines[cursor]?.trim();
    const baseType = rawLines[cursor + 1]?.trim();
    if (!name || !baseType) continue;
    cursor += 2;

    const variants: string[] = [];
    let implicitsCount = 0;
    let seenImplicitsHeader = false;
    let implicitLinesRemaining = 0;

    const parsedLines: UniqueStatLine[] = [];
    let lineOrdinal = 0;

    for (let i = cursor; i < rawLines.length; i++) {
      const line = rawLines[i];

      // Variant definition line: `Variant: Pre 0.2.0`
      const varDefMatch = line.match(/^Variant\s*:\s*(.+)$/i);
      if (varDefMatch) {
        variants.push(varDefMatch[1].trim());
        continue;
      }

      // Implicits count header: `Implicits: 1`
      const impMatch = line.match(/^Implicits\s*:\s*(\d+)/i);
      if (impMatch) {
        implicitsCount = Number(impMatch[1]) || 0;
        implicitLinesRemaining = implicitsCount;
        seenImplicitsHeader = true;
        continue;
      }

      // Skip all other PoB metadata lines
      if (METADATA_LINE_RE.test(line) || STANDALONE_METADATA_RE.test(line)) {
        continue;
      }

      // Skip Lua comment lines inside blocks if any
      if (line.startsWith('--')) continue;

      const { cleanedText, variantNumbers } = stripPobTagsAndExtractVariants(line);
      if (!cleanedText) continue;

      const section: 'implicit' | 'explicit' =
        seenImplicitsHeader && implicitLinesRemaining > 0 ? 'implicit' : 'explicit';
      if (section === 'implicit') {
        implicitLinesRemaining -= 1;
      }

      const rangeInfo = extractUniqueStatRange(cleanedText);
      const displayRawText = rangeInfo.isFixed
        ? formatFixedUniqueLineDisplay(cleanedText)
        : cleanedText;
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
      });
    }

    const { categoryId, categoryLabel } = resolveUniqueCategory(
      baseType,
      sourceFile,
      baseTypeCategoryMap
    );

    const defaultVariant = variants.length > 0 ? variants.length : 1;

    results.push({
      id: makeUniqueItemId(name, baseType),
      name,
      baseType,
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
 * Parses multiple fetched PoB2 Unique `.lua` files and deduplicates by `UniqueItemRecord.id`,
 * returning a deterministically sorted array of PoE 2 Uniques.
 */
export function parseAllPob2UniquesFiles(
  files: Array<{ fileName: string; luaText: string }>,
  basesByCategory?: Record<string, BaseItemEntry[]>
): UniqueItemRecord[] {
  const baseTypeCategoryMap = buildBaseTypeCategoryMap(basesByCategory);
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

  return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Returns the active implicit & explicit lines for a given Unique item and 1-based variant index.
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
    if (line.isFixed || isForcedFixedUniqueLine(line.rawText)) {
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
        });
      }
    } else if (line.section === 'implicit') {
      rollableImplicits.push(line);
    } else {
      rollableExplicits.push(line);
    }
  }

  return { rollableImplicits, rollableExplicits, fixedLines };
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

  push(statIndex.byTypeAndNormalizedText.get(`${preferredType}::${signAgnostic}`));
  push(statIndex.byTypeAndNorm.get(`${preferredType}::${norm}`));
  push(statIndex.byTypeAndStem.get(`${preferredType}::${signAgnostic}`));
  if (preferredType === 'implicit') {
    push(statIndex.byTypeAndNormalizedText.get(`explicit::${signAgnostic}`));
    push(statIndex.byTypeAndStem.get(`explicit::${signAgnostic}`));
  }
  push(statIndex.byNormalizedText.get(signAgnostic));
  push(statIndex.byStrippedNorm.get(norm));

  return candidates;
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

  // 1. User manual override
  const manual = manualMappings[mappingKey];
  if (manual?.statId) {
    return {
      statId: manual.statId,
      statText: manual.statText,
      isManual: true,
      source: 'manual',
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
  const preferredType = statLine.section === 'implicit' ? 'implicit' : 'explicit';
  const pickBest = (list?: TradeStatEntry[]): TradeStatEntry | undefined => {
    if (!list || list.length === 0) return undefined;
    if (list.length === 1) return list[0];
    // For non-category-base matches, prefer non-local global stat over (Local) unless weapon/armour base matched above
    const nonLocal = list.find((e) => !/\(local\)/i.test(e.text));
    return nonLocal ?? list[0];
  };

  const directPreferred =
    pickBest(statIndex.byTypeAndNormalizedText.get(`${preferredType}::${signAgnostic}`)) ??
    pickBest(statIndex.byTypeAndNorm.get(`${preferredType}::${norm}`)) ??
    pickBest(statIndex.byTypeAndStem.get(`${preferredType}::${signAgnostic}`));

  if (directPreferred) {
    return {
      statId: directPreferred.id,
      statText: directPreferred.text,
      isManual: false,
      source: 'trade_index',
      allSameTextCandidates: allCandidates,
    };
  }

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
