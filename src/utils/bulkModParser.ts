import {
  CustomEssenceMod,
  ItemCategoryMeta,
  ModDefinition,
  TradeStatEntry,
} from '../types/poe2';
import {
  buildStatLookupIndex,
  cleanPoe2Markup,
  matchModToTradeStat,
  normalizeStatTemplate,
} from './statMatcher';

export type BulkAffixMode = 'auto_prefix' | 'auto_suffix' | 'force_prefix' | 'force_suffix';

export interface ParsedBulkModCandidate {
  key: string;
  rawLine: string;
  templateText: string;
  affixType: 'prefix' | 'suffix';
  isRangeMod: boolean;
  vMax: number;
  rangeMin?: number;
  rangeMax?: number;
  matchedStatId?: string;
  matchedStatText?: string;
  sourceNote?: string;
}

const KNOWN_TAG_WORDS = new Set([
  'attack',
  'attacks',
  'caster',
  'damage',
  'physical',
  'elemental',
  'fire',
  'cold',
  'lightning',
  'chaos',
  'speed',
  'critical',
  'crit',
  'gem',
  'gems',
  'skill',
  'skills',
  'life',
  'mana',
  'spirit',
  'defences',
  'defence',
  'defense',
  'armour',
  'armor',
  'evasion',
  'energy',
  'shield',
  'es',
  'resistance',
  'resistances',
  'attribute',
  'attributes',
  'ailment',
  'ailments',
  'bleed',
  'poison',
  'ignite',
  'freeze',
  'shock',
  'chill',
  'electrocute',
  'stun',
  'block',
  'leech',
  'regen',
  'regeneration',
  'flask',
  'curse',
  'minion',
  'aura',
  'meta',
  'projectile',
  'melee',
  'spell',
  'local',
  'global',
  'total',
  'essence',
  'perfect',
  'greater',
  'lesser',
  'normal',
  'corrupted',
  'desecrated',
  'otherworldly',
  'genesis',
  'base',
  'tier',
  'ilvl',
  'lvl',
  'level',
  'weight',
  'weights',
  'tags',
  'tag',
  'mod',
  'mods',
  'stat',
  'stats',
  'affix',
  'affixes',
  'name',
  'group',
  'chance',
  'pool',
  'source',
  'type',
  'weapon',
  'wand',
  'staff',
  'spear',
  'bow',
  'crossbow',
  'mace',
  'axe',
  'sword',
  'dagger',
  'claw',
  'flail',
  'sceptre',
  'focus',
  'buckler',
  'quiver',
  'gloves',
  'boots',
  'helmet',
  'chest',
  'ring',
  'amulet',
  'belt',
  'str',
  'dex',
  'int',
  'socket',
  'socketed',
  'resource',
  'drop',
  'rarity',
  'gold',
  'movement',
  'accuracy',
  'range',
]);

const HEADER_LINE_RX =
  /^(?:mod|mods|stat|stats|affix|affixes|name|tier|ilvl|level|lvl|weight|tags?|total|chance|group|pool|source|show\s+all|collapse|expand|essence\s+mods?|modifiers?)(?:[\s,|/:;-]+(?:mod|mods|stat|stats|affix|affixes|name|tier|ilvl|level|lvl|weight|tags?|total|chance|group|pool|source|%|#))*$/i;

const PREFIX_HEADER_RX =
  /^(?:(?:essence|perfect\s+essence|greater\s+essence|lesser\s+essence|normal\s+essence|base|desecrated|otherworldly|genesis(?:\s+tree)?|corrupted)\s+)?prefix(?:es)?(?:\s*[\(\[]?\d+[\)\]]?)?\s*:?$/i;

const SUFFIX_HEADER_RX =
  /^(?:(?:essence|perfect\s+essence|greater\s+essence|lesser\s+essence|normal\s+essence|base|desecrated|otherworldly|genesis(?:\s+tree)?|corrupted)\s+)?suffix(?:es)?(?:\s*[\(\[]?\d+[\)\]]?)?\s*:?$/i;

const PURE_NUMBER_OR_TIER_RX =
  /^(?:t\d+|tier\s*\d+|ilvl\s*\d+|lvl\s*\d+|level\s*\d+|[+-]?\d+(?:[.,]\d+)?%?(?:\s*-\s*\d+(?:[.,]\d+)?%?)?|—|-|n\/a)$/i;

const ESSENCE_NAME_RX =
  /^(?:(?:lesser|greater|perfect|corrupted|normal)\s+)?essence\s+of\b[\w\s'-]{1,45}$/i;

function isTagPillOnlyText(text: string): boolean {
  const cleaned = text
    .replace(/[,|/·•]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return true;
  if (PURE_NUMBER_OR_TIER_RX.test(cleaned)) return true;
  if (HEADER_LINE_RX.test(cleaned)) return true;

  const words = cleaned.toLowerCase().split(/\s+/);
  if (words.length === 0) return true;
  return words.every((w) => KNOWN_TAG_WORDS.has(w) || /^\d+(?:\.\d+)?%?$/.test(w));
}

function stripTrailingTagCluster(line: string): string {
  // Strip trailing tag pills separated by 2+ spaces (common in HTML table copies)
  const parts = line.split(/\s{2,}/);
  while (parts.length > 1 && isTagPillOnlyText(parts[parts.length - 1])) {
    parts.pop();
  }
  return parts.join(' ').trim();
}

function detectLocalForCategory(text: string, category: ItemCategoryMeta): boolean {
  if (category.group === 'jewellery') return false;
  const lower = text.toLowerCase();
  if (category.isWeapon) {
    if (/#% increased physical damage\b/.test(lower)) return true;
    if (/^adds # to # (?:physical|fire|cold|lightning|chaos) damage$/i.test(lower)) return true;
    if (/#% increased attack speed\b/.test(lower)) return true;
    if (/\+#% to critical (?:hit|strike) chance\b/.test(lower)) return true;
    if (/#% increased critical (?:hit|strike) chance\b/.test(lower)) return true;
    if (/\+# to accuracy rating$/i.test(lower)) return true;
  }
  if (category.group === 'armour' || category.group === 'offhand') {
    if (
      /to armour\b|increased armour\b|to evasion rating\b|increased evasion\b|to maximum energy shield\b|increased energy shield\b|to block chance\b/.test(
        lower
      )
    ) {
      return true;
    }
  }
  return false;
}

function roundClean(v: number): number {
  const r = Math.round(v * 1000) / 1000;
  return r === 0 ? 0 : r;
}

interface RollExtractionResult {
  templateText: string;
  isRangeMod: boolean;
  vMax: number;
  rangeMin?: number;
  rangeMax?: number;
  hasNumericRoll: boolean;
}

/**
 * Extracts roll range(s) or fixed numbers from a cleaned mod line and normalizes
 * numeric values into `#` placeholders for PoE 2 Trade stat matching.
 */
export function extractRollAndTemplate(rawModLine: string): RollExtractionResult {
  const normalized = cleanPoe2Markup(rawModLine)
    .replace(/\u00A0/g, ' ')
    .replace(/[–—−]/g, '-')
    .replace(/^(?:[•*▪▸]\s*|t\d+\s+|tier\s*\d+\s+)/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Case 1: Dual range mod e.g. "Adds (10-15) to (20-30) Fire Damage to Attacks" or "Adds [29-42] to [52-74] Physical Damage"
  const dualRangeRx =
    /[\(\[]\s*(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*[\)\]]\s+to\s+[\(\[]\s*(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*[\)\]]/i;
  const dualMatch = normalized.match(dualRangeRx);
  if (dualMatch) {
    const a1 = Number(dualMatch[1]);
    const a2 = Number(dualMatch[2]);
    const b1 = Number(dualMatch[3]);
    const b2 = Number(dualMatch[4]);
    const rangeMin = Math.max(a1, a2);
    const rangeMax = Math.max(b1, b2);
    const vMax = roundClean((rangeMin + rangeMax) / 2);
    const templateText = normalized.replace(dualRangeRx, '# to #');
    return {
      templateText,
      isRangeMod: true,
      vMax,
      rangeMin,
      rangeMax,
      hasNumericRoll: true,
    };
  }

  // Case 2: Mixed or fixed damage range e.g. "Adds 10 to 25 Fire Damage to Attacks" or "Adds (10-15) to 30 Fire Damage"
  const addsRangeRx =
    /\b(Adds|Deals)\s+(?:[\(\[]\s*(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*[\)\]]|(\d+(?:\.\d+)?))\s+to\s+(?:[\(\[]\s*(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*[\)\]]|(\d+(?:\.\d+)?))/i;
  const addsMatch = normalized.match(addsRangeRx);
  if (addsMatch) {
    const verb = addsMatch[1];
    const rangeMin =
      addsMatch[2] !== undefined && addsMatch[3] !== undefined
        ? Math.max(Number(addsMatch[2]), Number(addsMatch[3]))
        : Number(addsMatch[4]);
    const rangeMax =
      addsMatch[5] !== undefined && addsMatch[6] !== undefined
        ? Math.max(Number(addsMatch[5]), Number(addsMatch[6]))
        : Number(addsMatch[7]);
    const vMax = roundClean((rangeMin + rangeMax) / 2);
    const templateText = normalized.replace(addsRangeRx, `${verb} # to #`);
    return {
      templateText,
      isRangeMod: true,
      vMax,
      rangeMin,
      rangeMax,
      hasNumericRoll: true,
    };
  }

  // Case 3: Parenthesized / bracketed single-stat roll range e.g. "Gain (15-20)% of Damage..." or "+(1-2) to Level..."
  const singleRangeRx =
    /(\+)?\s*[\(\[]\s*([+-]?\d+(?:\.\d+)?)\s*-\s*([+-]?\d+(?:\.\d+)?)\s*[\)\]]/g;
  let maxFromRange = 0;
  let foundSingleRange = false;
  let templateAfterSingleRange = normalized.replace(
    singleRangeRx,
    (_m, leadPlus: string | undefined, loStr: string, hiStr: string) => {
      const lo = Number(loStr);
      const hi = Number(hiStr);
      const top = Math.max(Math.abs(lo), Math.abs(hi));
      if (!foundSingleRange) {
        maxFromRange = top;
        foundSingleRange = true;
      }
      return leadPlus ? '+#' : '#';
    }
  );
  if (foundSingleRange && maxFromRange > 0) {
    // Also normalize any secondary fixed number if present (keep primary vMax)
    return {
      templateText: templateAfterSingleRange.replace(/\s+/g, ' ').trim(),
      isRangeMod: false,
      vMax: roundClean(maxFromRange),
      hasNumericRoll: true,
    };
  }

  // Case 4: Unparenthesized dash range e.g. "15-20% increased Attack Speed" or "+25-33 to all Attributes"
  const bareRangeRx = /(\+)?(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)(?=%|\s|$)/g;
  let foundBareRange = false;
  let maxFromBareRange = 0;
  const templateAfterBareRange = normalized.replace(
    bareRangeRx,
    (_m, leadPlus: string | undefined, loStr: string, hiStr: string) => {
      const top = Math.max(Math.abs(Number(loStr)), Math.abs(Number(hiStr)));
      if (!foundBareRange) {
        maxFromBareRange = top;
        foundBareRange = true;
      }
      return leadPlus ? '+#' : '#';
    }
  );
  if (foundBareRange && maxFromBareRange > 0) {
    return {
      templateText: templateAfterBareRange.replace(/\s+/g, ' ').trim(),
      isRangeMod: false,
      vMax: roundClean(maxFromBareRange),
      hasNumericRoll: true,
    };
  }

  // Case 5: Single fixed number e.g. "+2 to Level of all Attack Skills", "10% increased Effect...", "for 4 seconds"
  const fixedNumRx = /(?<![a-zA-Z])(\+|-)?(\d+(?:\.\d+)?)(?=%|\b)/g;
  let foundFixed = false;
  let maxFromFixed = 0;
  const templateAfterFixed = normalized.replace(
    fixedNumRx,
    (_m, sign: string | undefined, numStr: string) => {
      const val = Math.abs(Number(numStr));
      if (!foundFixed && val > 0) {
        maxFromFixed = val;
        foundFixed = true;
      }
      return sign === '+' ? '+#' : '#';
    }
  );
  if (foundFixed && maxFromFixed > 0) {
    return {
      templateText: templateAfterFixed.replace(/\s+/g, ' ').trim(),
      isRangeMod: false,
      vMax: roundClean(maxFromFixed),
      hasNumericRoll: true,
    };
  }

  // Case 6: No numbers (binary/boolean mod — kept only if matched to a Trade stat)
  return {
    templateText: normalized,
    isRangeMod: false,
    vMax: 1,
    hasNumericRoll: false,
  };
}

/**
 * Parses a pasted Essence / Craft of Exile / PoE2DB mod table into structured,
 * Trade-API-matched mod candidates ready for one-click bulk import.
 */
export function parseBulkEssenceTable(params: {
  rawText: string;
  affixMode: BulkAffixMode;
  category: ItemCategoryMeta;
  tradeStats: TradeStatEntry[];
  defaultNote?: string;
}): ParsedBulkModCandidate[] {
  const { rawText, affixMode, category, tradeStats, defaultNote = 'Essence / Custom' } = params;
  if (!rawText.trim()) return [];

  const statIndex = buildStatLookupIndex(tradeStats);
  const forcedAffix: 'prefix' | 'suffix' | null =
    affixMode === 'force_prefix'
      ? 'prefix'
      : affixMode === 'force_suffix'
        ? 'suffix'
        : null;

  let currentAffix: 'prefix' | 'suffix' =
    affixMode === 'auto_suffix' || affixMode === 'force_suffix' ? 'suffix' : 'prefix';
  let currentEssenceNote = '';

  const rawLines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n');

  const deduped = new Map<string, ParsedBulkModCandidate>();

  for (const originalLine of rawLines) {
    const trimmed = originalLine.replace(/\u00A0/g, ' ').trim();
    if (!trimmed) continue;

    // Detect section headers ("Prefix", "Prefixes", "Suffix", "Suffixes")
    if (PREFIX_HEADER_RX.test(trimmed)) {
      if (!forcedAffix) currentAffix = 'prefix';
      continue;
    }
    if (SUFFIX_HEADER_RX.test(trimmed)) {
      if (!forcedAffix) currentAffix = 'suffix';
      continue;
    }

    // Detect standalone Essence title line (e.g. "Perfect Essence of Battle")
    if (!trimmed.includes('\t') && ESSENCE_NAME_RX.test(trimmed)) {
      currentEssenceNote = trimmed;
      continue;
    }

    if (HEADER_LINE_RX.test(trimmed) || isTagPillOnlyText(trimmed)) {
      continue;
    }

    let rowAffix: 'prefix' | 'suffix' = forcedAffix ?? currentAffix;
    let rowNote = currentEssenceNote || defaultNote;
    let modCell = '';

    if (trimmed.includes('\t')) {
      const cells = trimmed
        .split('\t')
        .map((c) => c.trim())
        .filter(Boolean);

      const candidateCells: string[] = [];
      for (const cell of cells) {
        if (PREFIX_HEADER_RX.test(cell)) {
          if (!forcedAffix) rowAffix = 'prefix';
          continue;
        }
        if (SUFFIX_HEADER_RX.test(cell)) {
          if (!forcedAffix) rowAffix = 'suffix';
          continue;
        }
        if (ESSENCE_NAME_RX.test(cell)) {
          rowNote = cell;
          continue;
        }
        if (PURE_NUMBER_OR_TIER_RX.test(cell) || HEADER_LINE_RX.test(cell) || isTagPillOnlyText(cell)) {
          continue;
        }
        candidateCells.push(cell);
      }

      if (candidateCells.length === 0) continue;
      // Prefer the cell containing roll patterns or stat phrasing (longest meaningful cell)
      candidateCells.sort((a, b) => {
        const aScore = (/[#%\d]/.test(a) ? 20 : 0) + a.length;
        const bScore = (/[#%\d]/.test(b) ? 20 : 0) + b.length;
        return bScore - aScore;
      });
      modCell = candidateCells[0];
    } else {
      modCell = stripTrailingTagCluster(trimmed);
    }

    if (!modCell || modCell.length < 5 || isTagPillOnlyText(modCell)) continue;
    // Must contain at least two alphabetic words (skips lone numbers/codes)
    const alphaWords = modCell.match(/[a-zA-Z]{2,}/g);
    if (!alphaWords || alphaWords.length < 2) continue;

    const extracted = extractRollAndTemplate(modCell);
    if (!extracted.templateText) continue;

    const isLocal = detectLocalForCategory(extracted.templateText, category);

    // Build a temporary ModDefinition shell to leverage the exact same Trade stat matcher
    const syntheticMod: ModDefinition = {
      id: 'bulk-probe',
      group: 'bulk',
      categoryId: category.id,
      text: extracted.templateText,
      affixType: rowAffix,
      pool: 'essence',
      isRangeMod: extracted.isRangeMod,
      isLocal,
      tiers: [],
    };
    const matched = matchModToTradeStat(syntheticMod, statIndex, {});

    // If the line had NO numeric roll at all, only accept it when it matches a real Trade stat
    if (!extracted.hasNumericRoll && !matched.statId) {
      continue;
    }

    const dedupeKey = `${rowAffix}::${matched.statId ?? normalizeStatTemplate(extracted.templateText)}`;
    const candidate: ParsedBulkModCandidate = {
      key: dedupeKey,
      rawLine: modCell,
      templateText: matched.statText
        ? matched.statText.replace(/\s*\(local\)\s*$/i, '').trim()
        : extracted.templateText,
      affixType: rowAffix,
      isRangeMod: extracted.isRangeMod,
      vMax: extracted.vMax,
      rangeMin: extracted.rangeMin,
      rangeMax: extracted.rangeMax,
      matchedStatId: matched.statId,
      matchedStatText: matched.statText,
      sourceNote: rowNote || defaultNote,
    };

    const existing = deduped.get(dedupeKey);
    if (!existing || candidate.vMax > existing.vMax) {
      deduped.set(dedupeKey, candidate);
    }
  }

  return Array.from(deduped.values());
}

/**
 * Converts a confirmed bulk-import candidate into a persisted CustomEssenceMod.
 */
export function bulkCandidateToCustomMod(
  candidate: ParsedBulkModCandidate,
  categoryId: string,
  index: number
): CustomEssenceMod | null {
  if (!candidate.matchedStatId || !candidate.matchedStatText) return null;
  if (!Number.isFinite(candidate.vMax) || candidate.vMax <= 0) return null;

  const isRange = Boolean(
    candidate.isRangeMod &&
      typeof candidate.rangeMin === 'number' &&
      typeof candidate.rangeMax === 'number' &&
      candidate.rangeMin > 0 &&
      candidate.rangeMax > 0
  );

  return {
    id: `custom::${categoryId}::${candidate.affixType}::${candidate.matchedStatId}::${Date.now()}-${index}`,
    categoryId,
    tradeStatId: candidate.matchedStatId,
    tradeStatText: candidate.matchedStatText,
    affixType: candidate.affixType,
    isRangeMod: isRange,
    maxRoll: roundClean(candidate.vMax),
    rangeMin: isRange ? candidate.rangeMin : undefined,
    rangeMax: isRange ? candidate.rangeMax : undefined,
    label: candidate.sourceNote?.trim() || 'Essence / Custom',
    createdAt: new Date().toISOString(),
  };
}
