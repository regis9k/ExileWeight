import {
  getDefenseSubtypeShortLabel,
  isWaystoneCategory,
  POE2_CATEGORIES,
} from '../data/categories';
import {
  AppItemMode,
  CountGroupMins,
  CurrencyOption,
  DefenseSubtype,
  HolisticTargetState,
  ItemCategoryMeta,
  ModDefinition,
  QuickTradeFilters,
  SavedCustomConfig,
  SavedMetaPresetConfig,
  SelectedModConfig,
  SelectedUniqueStatConfig,
  SortOption,
  ThresholdSettings,
  UniqueItemRecord,
  UniqueStatLine,
} from '../types/poe2';
import { HolisticCalculationResult, HolisticStatResult } from './holisticEngine';
import { formatDefenseBasesSummary, isAllDefenseBasesSelected } from './metaPresetEngine';
import { getActiveCountGroups, resolveModConstraintMode } from './modConstraintMode';
import { resolveSafeModifiersRange, resolveSafeWaystoneTierRange } from './numberInput';
import { MAX_PRESET_NOTE_LENGTH } from './presetsStorage';
import { WeightedSumTierEstimate } from './tierEstimator';
import { formatSignedNumberCompact, parseWaystoneMinScore } from './weightCalculator';

export const MAX_DEFAULT_PRESET_NAME_LENGTH = 48;
export const MAX_DEFAULT_PRESET_NOTE_LENGTH = MAX_PRESET_NOTE_LENGTH; // 280

export interface DefaultPresetMeta {
  defaultName: string;
  defaultNote: string;
}

export interface PresetMetaModEntry {
  config: SelectedModConfig;
  mod: ModDefinition;
}

export interface GenerateDefaultPresetMetaInput {
  itemMode: AppItemMode;
  // Rare / Craft Mode inputs
  category: ItemCategoryMeta;
  defenseSubtype: DefenseSubtype;
  baseType: string;
  selectedMods: PresetMetaModEntry[];
  countGroupMins: CountGroupMins;
  thresholdSettings: ThresholdSettings;
  weightedSumTierEstimate?: WeightedSumTierEstimate | null;
  holisticTarget?: HolisticTargetState;
  holisticResult?: HolisticCalculationResult | null;
  // Unique Mode inputs
  unique?: UniqueItemRecord | null;
  uniqueRollableStats?: UniqueStatLine[];
  uniqueSelectedStats?: SelectedUniqueStatConfig[];
  uniqueVaalMods?: PresetMetaModEntry[];
  uniqueVaalCountGroupMins?: CountGroupMins;
  uniquePerfectionPct?: number;
  // Meta-Preset Mode inputs
  metaConfig?: SavedMetaPresetConfig | null;
  // Custom Mode inputs
  customConfig?: SavedCustomConfig | null;
  // Active Quick Trade Filters
  filters: QuickTradeFilters;
}

const CURRENCY_SHORT: Record<CurrencyOption, string> = {
  '': 'Ex Eq',
  divine: 'Div',
  exalted: 'Ex',
  chaos: 'Chaos',
  alch: 'Alch',
  regal: 'Regal',
};

const SORT_SHORT: Record<SortOption, string | null> = {
  weight_desc: null,
  price_asc: 'Price',
  ar_desc: 'AR',
  ev_desc: 'EV',
  es_desc: 'ES',
  pdps_desc: 'pDPS',
  edps_desc: 'eDPS',
  dps_desc: 'DPS',
};

const HOLISTIC_STAT_SHORT: Record<HolisticStatResult['key'], string> = {
  ar: 'AR',
  ev: 'EV',
  es: 'ES',
  pdps: 'pDPS',
  edps: 'eDPS',
  dps: 'DPS',
};

function formatCompactNum(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r) ? String(r) : r.toFixed(2).replace(/\.?0+$/, '');
}

function truncateWithEllipsis(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  if (maxLen <= 1) return clean.slice(0, maxLen);
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

/**
 * Turns a verbose PoE 2 stat template or mod label into a crisp, readable shorthand
 * for compact preset notes (e.g. `+# to Dexterity` -> `Dex`, `#% increased Attack Speed` -> `AS`).
 */
export function shortenStatLabelForNote(rawText: string): string {
  const text = rawText
    .replace(/\s*\(local\)\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const lower = text.toLowerCase();

  // Modifier-Count Pseudos
  if (/^#?\s*empty prefix modifiers$/i.test(text)) return 'Empty Pre';
  if (/^#?\s*empty suffix modifiers$/i.test(text)) return 'Empty Suf';
  if (/^#?\s*empty modifiers$/i.test(text)) return 'Empty Mods';
  if (/^#?\s*implicit modifiers$/i.test(text)) return 'Implicits';
  if (/^#?\s*prefix modifiers$/i.test(text)) return 'Prefixes';
  if (/^#?\s*suffix modifiers$/i.test(text)) return 'Suffixes';

  // Pseudo Mods (with or without explicit `[pseudo]` prefix)
  if (lower.includes('[pseudo]') || /\btotal\b/i.test(text)) {
    if (/total all resistances/i.test(text)) return 'Total All Res';
    if (/total elemental resistance/i.test(text)) return 'Total Ele Res';
    if (/total.*chaos resistance/i.test(text)) return 'Total Chaos Res';
    if (/total resistance/i.test(text)) return 'Total Res';
    if (/total.*maximum life/i.test(text)) return 'Total Life';
    if (/total.*maximum mana/i.test(text)) return 'Total Mana';
    if (/total.*energy shield/i.test(text)) return 'Total ES';
    if (/total.*armour/i.test(text)) return 'Total AR';
    if (/total.*evasion/i.test(text)) return 'Total EV';
    if (/total.*spirit/i.test(text)) return 'Total Spirit';
    if (/total.*rarity/i.test(text)) return 'Total Rarity';
    if (/total.*attributes/i.test(text)) return 'Total Attr';
    if (/total.*strength/i.test(text)) return 'Total Str';
    if (/total.*dexterity/i.test(text)) return 'Total Dex';
    if (/total.*intelligence/i.test(text)) return 'Total Int';
    if (/total.*elemental damage/i.test(text)) return 'Total Ele Dmg';
    if (lower.includes('[pseudo]')) {
      return truncateWithEllipsis(text.replace(/\[pseudo\]\s*/i, ''), 20);
    }
  }

  // Resistances
  if (/to all elemental resistances/i.test(text)) return 'All Ele Res';
  if (/to fire and cold resistances/i.test(text)) return 'Fire/Cold Res';
  if (/to fire and lightning resistances/i.test(text)) return 'Fire/Light Res';
  if (/to cold and lightning resistances/i.test(text)) return 'Cold/Light Res';
  if (/to fire resistance/i.test(text)) return 'Fire Res';
  if (/to cold resistance/i.test(text)) return 'Cold Res';
  if (/to lightning resistance/i.test(text)) return 'Light Res';
  if (/to chaos resistance/i.test(text)) return 'Chaos Res';

  // +Skill Levels
  const skillLvlMatch = text.match(/level of all\s+([a-z]+)\s+(?:spell\s+)?skills/i);
  if (skillLvlMatch) {
    const kind = skillLvlMatch[1];
    const cap = kind.charAt(0).toUpperCase() + kind.slice(1).toLowerCase();
    if (cap === 'Projectile') return '+Proj';
    if (cap === 'Lightning') return '+Light';
    if (cap === 'Physical') return '+Phys';
    return `+${cap}`;
  }
  if (/level of all spell skills/i.test(text)) return '+Spells';
  if (/level of all skills/i.test(text)) return '+All Skills';

  // Core Attributes
  if (/to all attributes/i.test(text)) return 'All Attr';
  if (/to strength and dexterity/i.test(text)) return 'Str/Dex';
  if (/to strength and intelligence/i.test(text)) return 'Str/Int';
  if (/to dexterity and intelligence/i.test(text)) return 'Dex/Int';
  if (/^\+?[#(\d\-).]+\s+to dexterity$/i.test(text)) return 'Dex';
  if (/^\+?[#(\d\-).]+\s+to strength$/i.test(text)) return 'Str';
  if (/^\+?[#(\d\-).]+\s+to intelligence$/i.test(text)) return 'Int';

  // Life, Mana, Spirit
  if (/to maximum life/i.test(text) && !/increased/i.test(text)) return 'Life';
  if (/increased maximum life/i.test(text)) return '% Life';
  if (/to maximum mana/i.test(text) && !/increased/i.test(text)) return 'Mana';
  if (/increased maximum mana/i.test(text)) return '% Mana';
  if (/to spirit/i.test(text) && !/increased/i.test(text)) return 'Spirit';
  if (/increased spirit/i.test(text)) return '% Spirit';

  // Defences
  if (/increased armour, evasion and energy shield/i.test(text)) return 'AR/EV/ES';
  if (/increased armour and evasion/i.test(text)) return 'AR/EV';
  if (/increased armour and energy shield/i.test(text)) return 'AR/ES';
  if (/increased evasion and energy shield/i.test(text)) return 'EV/ES';
  if (/increased evasion rating/i.test(text)) return 'Evasion';
  if (/to evasion rating/i.test(text)) return '+Evasion';
  if (/increased armour/i.test(text)) return 'Armour';
  if (/to armour/i.test(text)) return '+Armour';
  if (/increased (?:maximum )?energy shield/i.test(text)) return 'ES';
  if (/to maximum energy shield/i.test(text)) return '+ES';
  if (/block chance/i.test(text)) return 'Block';

  // Speed & Crit
  if (/increased attack speed/i.test(text)) return 'AS';
  if (/increased cast speed/i.test(text)) return 'Cast Spd';
  if (/increased movement speed/i.test(text)) return 'MS';
  if (/critical (?:hit|strike) chance/i.test(text)) return 'Crit Chance';
  if (/critical (?:damage bonus|strike multiplier)/i.test(text)) return 'Crit Dmg';

  // Flat Added Damage
  const addsDmgMatch = text.match(
    /adds\s+.+?\s+to\s+.+?\s+(physical|fire|cold|lightning|chaos)\s+damage/i
  );
  if (addsDmgMatch) {
    const elem = addsDmgMatch[1].toLowerCase();
    if (elem === 'physical') return 'Phys Dmg';
    if (elem === 'lightning') return 'Light Dmg';
    return `${elem.charAt(0).toUpperCase()}${elem.slice(1)} Dmg`;
  }

  // Weapon / Damage / Rarity / Unique Specials
  if (/increased physical damage/i.test(text)) return '% Phys';
  if (/increased elemental damage with attacks/i.test(text)) return 'Ele Dmg Atk';
  if (/increased spell damage/i.test(text)) return 'Spell Dmg';
  if (/increased rarity of items found/i.test(text)) return 'Rarity';
  if (/bonuses gained from equipped left ring/i.test(text)) return 'Left Ring';
  if (/bonuses gained from equipped right ring/i.test(text)) return 'Right Ring';
  if (/bonuses gained from equipped rings/i.test(text)) return 'Ring Bonus';
  if (/bonuses gained from equipped quiver/i.test(text)) return 'Quiver Bonus';
  if (/increased damage taken/i.test(text)) return 'Dmg Taken';
  if (/accuracy rating/i.test(text)) return 'Accuracy';
  if (/mana regeneration/i.test(text)) return 'Mana Regen';
  if (/life regeneration|regenerate.*life/i.test(text)) return 'Life Regen';
  if (/attribute requirements/i.test(text)) return 'Attr Req';
  if (/stun threshold/i.test(text)) return 'Stun Thresh';

  // Generic cleanup fallback
  const cleaned = text
    .replace(/^[+\-]?(?:\([^)]+\)|#|\d+(?:\.\d+)?)%?\s*/i, '')
    .replace(/^(?:increased|reduced|more|less)\s+/i, (m) =>
      m.toLowerCase().startsWith('reduced') ? 'Red. ' : ''
    )
    .replace(/^to\s+(?:maximum\s+)?/i, '')
    .replace(/\s+of\s+items\s+found$/i, '')
    .trim();

  return truncateWithEllipsis(cleaned || text, 22);
}

/**
 * Compacts verbose tier labels like `≈ T1 (mid, 52%)` -> `≈ T1 mid`,
 * `≈ T2 (high, 78%)` -> `≈ T2 high`, preserving short labels like `> T6` or `≤ white base`.
 */
function compactTierLabel(rawLabel: string | undefined): string | null {
  if (!rawLabel) return null;
  const trimmed = rawLabel.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/^(≈\s*T\d+)\s*\((low|mid|high)(?:,\s*\d+%)?\)$/i);
  if (match) {
    return `${match[1]} ${match[2].toLowerCase()}`;
  }
  return trimmed;
}

/**
 * Formats the Holistic floor summary (e.g. `875+ AR`, `1414+ pDPS`, `620+ AR/ES`, or `620/310+ AR/ES`).
 */
function formatHolisticFloorLabel(holistic: HolisticCalculationResult): string | null {
  if (!holistic.isActive || holistic.stats.length === 0) return null;

  if (holistic.stats.length === 1) {
    const s = holistic.stats[0];
    const minVal = Math.round(s.targetFloor);
    if (!(minVal > 0)) return null;
    return `${minVal}+ ${HOLISTIC_STAT_SHORT[s.key]}`;
  }

  // Hybrid "both" mode (2 stats, e.g. AR + ES)
  const s0 = holistic.stats[0];
  const s1 = holistic.stats[1];
  const min0 = Math.round(s0.targetFloor);
  const min1 = Math.round(s1.targetFloor);
  if (!(min0 > 0) && !(min1 > 0)) return null;
  const pairShort = `${HOLISTIC_STAT_SHORT[s0.key]}/${HOLISTIC_STAT_SHORT[s1.key]}`;
  if (min0 === min1) {
    return `${min0}+ ${pairShort}`;
  }
  return `${min0}/${min1}+ ${pairShort}`;
}

function formatWaystoneTierBadge(filters: QuickTradeFilters): string | null {
  const tierRange = resolveSafeWaystoneTierRange(
    filters.waystoneTierMin,
    filters.waystoneTierMax
  );
  if (tierRange.min !== undefined && tierRange.max !== undefined) {
    return tierRange.min === tierRange.max
      ? `T${tierRange.min}`
      : `T${tierRange.min}–${tierRange.max}`;
  }
  if (tierRange.min !== undefined) return `T${tierRange.min}+`;
  if (tierRange.max !== undefined) return `≤T${tierRange.max}`;
  return null;
}

function buildQuickFilterNoteSegments(
  filters: QuickTradeFilters,
  itemMode: AppItemMode,
  category?: ItemCategoryMeta
): string[] {
  const segments: string[] = [];

  if (itemMode === 'rare') {
    if (category && isWaystoneCategory(category)) {
      const tierBadge = formatWaystoneTierBadge(filters);
      if (tierBadge) segments.push(tierBadge);
      const dropMin = (filters.waystoneDropChanceMin ?? '').trim();
      if (dropMin) segments.push(`Drop ${dropMin}%+`);
      const packMin = (filters.waystonePackSizeMin ?? '').trim();
      if (packMin) segments.push(`Pack ${packMin}%+`);
      const rarityMin = (filters.waystoneItemRarityMin ?? '').trim();
      if (rarityMin) segments.push(`Rarity ${rarityMin}%+`);
      const rareMin = (filters.waystoneRareMonstersMin ?? '').trim();
      if (rareMin) segments.push(`Rare ${rareMin}%+`);
      const magicMin = (filters.waystoneMagicMonstersMin ?? '').trim();
      if (magicMin) segments.push(`Magic ${magicMin}%+`);
      const revivesMin = (filters.waystoneRevivesMin ?? '').trim();
      if (revivesMin) segments.push(`Revives ${revivesMin}+`);
    }
    if (filters.openPrefix) segments.push('Open Prefix');
    if (filters.openSuffix) segments.push('Open Suffix');
    const modRange = resolveSafeModifiersRange(filters.modifiersMin, filters.modifiersMax);
    if (modRange.min !== undefined && modRange.max !== undefined) {
      segments.push(
        modRange.min === modRange.max
          ? `${modRange.min} mods`
          : `${modRange.min}–${modRange.max} mods`
      );
    } else if (modRange.min !== undefined) {
      segments.push(`≥${modRange.min} mods`);
    } else if (modRange.max !== undefined) {
      segments.push(`≤${modRange.max} mods`);
    }
  }

  if (filters.corrupted === 'true') {
    segments.push('Corrupted: Yes');
  } else if (filters.corrupted === 'false') {
    segments.push('Corrupted: No');
  }

  const price = filters.maxPrice.trim();
  if (price !== '') {
    const currShort = CURRENCY_SHORT[filters.currency] ?? filters.currency;
    segments.push(`Max ${price} ${currShort}`);
  }

  const minSock = filters.minSockets.trim();
  const maxSock = filters.maxSockets.trim();
  if (minSock !== '' && maxSock !== '') {
    segments.push(minSock === maxSock ? `Sockets ${minSock}` : `Sockets ${minSock}–${maxSock}`);
  } else if (minSock !== '') {
    segments.push(`Sockets ${minSock}+`);
  } else if (maxSock !== '') {
    segments.push(`Sockets <=${maxSock}`);
  }

  const sortShort = SORT_SHORT[filters.sort];
  if (sortShort) {
    segments.push(`Sort: ${sortShort}`);
  }

  return segments;
}

function buildUniquePresetMeta(input: GenerateDefaultPresetMetaInput): DefaultPresetMeta {
  const uniqueName = input.unique?.name?.trim() || 'Unique Item';
  const pct = Math.max(0, Math.min(100, Math.round(input.uniquePerfectionPct ?? 0)));
  const vaalMods = input.uniqueVaalMods ?? [];
  const hasVaal = vaalMods.length > 0;

  // 1. Default Name (<= 48 chars)
  const innerTag = `${pct > 0 ? `${pct}%+` : 'Any Roll'}${hasVaal ? ', Vaal' : ''}`;
  const suffix = ` (${innerTag})`;
  const maxNamePart = Math.max(8, MAX_DEFAULT_PRESET_NAME_LENGTH - suffix.length);
  const defaultName = `${truncateWithEllipsis(uniqueName, maxNamePart)}${suffix}`;

  // 2. Default Note (<= 280 chars)
  const noteSegments: string[] = [];

  const rollableById = new Map<string, UniqueStatLine>(
    (input.uniqueRollableStats ?? []).map((s) => [s.id, s])
  );
  const selectedStats = input.uniqueSelectedStats ?? [];

  if (selectedStats.length > 0) {
    const statChips: string[] = [];
    for (const sel of selectedStats) {
      const statLine = rollableById.get(sel.statLineId);
      if (!statLine) continue;
      let chip = shortenStatLabelForNote(statLine.normalizedTemplate);
      const mult = Number.isFinite(sel.multiplier) ? sel.multiplier : 1;
      if (Math.abs(mult - 1) > 1e-6) {
        chip += ` (${formatCompactNum(mult)}x)`;
      }
      if (sel.required) {
        const reqVal = (sel.reqValue ?? '').trim();
        if (reqVal !== '') {
          chip += ` ${sel.direction === 'down' ? '<=' : '>='}${reqVal}`;
        } else {
          chip += ' REQ';
        }
      }
      statChips.push(chip);
    }
    if (statChips.length > 0) {
      noteSegments.push(`Stats: ${statChips.join(', ')}`);
    }
  }

  if (vaalMods.length > 0) {
    const vaalChips: string[] = [];
    for (const entry of vaalMods) {
      const constraint = resolveModConstraintMode(entry.config);
      const label = shortenStatLabelForNote(entry.mod.text);
      if (constraint.mode === 'not') {
        vaalChips.push(`NOT ${label}`);
      } else if (constraint.mode === 'req') {
        const reqMin = (entry.config.reqMin ?? '').trim();
        vaalChips.push(`REQ ${label}${reqMin ? ` >=${reqMin}` : ''}`);
      } else if (constraint.mode === 'count' && constraint.countGroup) {
        vaalChips.push(`C${constraint.countGroup} ${label}`);
      } else {
        vaalChips.push(label);
      }
    }
    if (vaalChips.length > 0) {
      noteSegments.push(`Vaal: ${vaalChips.join(', ')}`);
    }
  }

  noteSegments.push(...buildQuickFilterNoteSegments(input.filters, 'unique'));

  const defaultNote = truncateWithEllipsis(
    noteSegments.join(' · '),
    MAX_DEFAULT_PRESET_NOTE_LENGTH
  );

  return { defaultName, defaultNote };
}

function buildRarePresetMeta(input: GenerateDefaultPresetMetaInput): DefaultPresetMeta {
  const trimmedBase = input.baseType.trim();
  const baseLabel = trimmedBase
    ? trimmedBase
    : input.category.hasDefenseSubtypes && input.defenseSubtype !== 'all'
      ? `${input.category.label} (${getDefenseSubtypeShortLabel(input.defenseSubtype)})`
      : input.category.label;

  const selectedMods = input.selectedMods;
  const selectedCount = selectedMods.length;
  const pct = Math.max(0, Math.min(100, Math.round(input.thresholdSettings.targetPerfectionPct)));
  const isMinCleared = Boolean(input.thresholdSettings.isMinCleared);

  const isWaystone = isWaystoneCategory(input.category);
  const waystoneTierBadge = isWaystone ? formatWaystoneTierBadge(input.filters) : null;
  const waystoneMinScore = isWaystone
    ? parseWaystoneMinScore(input.thresholdSettings.waystoneMinScore)
    : undefined;

  // Partition mods by constraint mode & weighted eligibility
  const reqEntries: PresetMetaModEntry[] = [];
  const notEntries: PresetMetaModEntry[] = [];
  const countBuckets = new Map<number, PresetMetaModEntry[]>();
  let weightedCount = 0;
  let waystoneBonusCount = 0;
  let waystonePenaltyCount = 0;

  for (const entry of selectedMods) {
    const constraint = resolveModConstraintMode(entry.config);
    if (constraint.mode === 'not') {
      notEntries.push(entry);
      continue;
    }
    if (constraint.mode === 'req') {
      reqEntries.push(entry);
    } else if (constraint.mode === 'count' && constraint.countGroup !== undefined) {
      const bucket = countBuckets.get(constraint.countGroup) ?? [];
      bucket.push(entry);
      countBuckets.set(constraint.countGroup, bucket);
    }
    const mult = Number.isFinite(entry.config.multiplier) ? entry.config.multiplier : 1;
    if (isWaystone) {
      if (mult > 0) {
        weightedCount += 1;
        waystoneBonusCount += 1;
      } else if (mult < 0) {
        weightedCount += 1;
        waystonePenaltyCount += 1;
      }
    } else if (mult > 0) {
      weightedCount += 1;
    }
  }

  const holistic = input.holisticResult;
  const holisticFloor = holistic && holistic.isActive ? formatHolisticFloorLabel(holistic) : null;

  // 1. Default Name (<= 48 chars)
  let nameSuffix = '';
  if (holisticFloor) {
    const hasWeightedThreshold = weightedCount > 0 && !isMinCleared && pct > 0;
    const withPct = hasWeightedThreshold ? ` · ${holisticFloor} · ${pct}%` : ` · ${holisticFloor}`;
    if (baseLabel.length + withPct.length <= MAX_DEFAULT_PRESET_NAME_LENGTH) {
      nameSuffix = withPct;
    } else {
      nameSuffix = ` · ${holisticFloor}`;
    }
  } else if (isWaystone) {
    const tierPart = waystoneTierBadge ? ` · ${waystoneTierBadge}` : '';
    if (weightedCount > 0) {
      if (waystoneMinScore !== undefined) {
        nameSuffix = `${tierPart} · ≥${formatSignedNumberCompact(waystoneMinScore)} (${selectedCount}m)`;
      } else {
        nameSuffix = `${tierPart} · Signed (${selectedCount}m)`;
      }
    } else if (notEntries.length > 0 && reqEntries.length === 0 && countBuckets.size === 0) {
      nameSuffix = `${tierPart} (${notEntries.length} NOT)`;
    } else if (selectedCount > 0) {
      nameSuffix = `${tierPart} (${selectedCount}m)`;
    } else {
      nameSuffix = tierPart;
    }
  } else if (weightedCount > 0) {
    if (pct > 0 && !isMinCleared) {
      nameSuffix = ` · ${pct}% (${selectedCount}m)`;
    } else {
      nameSuffix = ` · Sorted (${selectedCount}m)`;
    }
  } else if (selectedCount > 0) {
    nameSuffix = ` (${selectedCount}m)`;
  }

  const maxBaseLen = Math.max(8, MAX_DEFAULT_PRESET_NAME_LENGTH - nameSuffix.length);
  const defaultName = truncateWithEllipsis(
    `${truncateWithEllipsis(baseLabel, maxBaseLen)}${nameSuffix}`,
    MAX_DEFAULT_PRESET_NAME_LENGTH
  );

  // 2. Default Note (<= 280 chars)
  const noteSegments: string[] = [];

  if (holistic && holistic.isActive && holisticFloor) {
    const detailParts: string[] = [];
    const tierShort = compactTierLabel(holistic.rollQualityLabel);
    if (tierShort) detailParts.push(tierShort);
    detailParts.push(`${holistic.budget.effectivePrefixBudget} Pre`);
    if (input.holisticTarget?.excludeInflatingRunes === true) {
      detailParts.push('No Runes');
    }
    noteSegments.push(`Holistic: ${holisticFloor} (${detailParts.join(', ')})`);
  }

  if (reqEntries.length > 0) {
    const reqChips = reqEntries.map((e) => {
      const lbl = shortenStatLabelForNote(e.mod.text);
      const reqMin = (e.config.reqMin ?? '').trim();
      return reqMin !== '' ? `${lbl} >=${reqMin}` : lbl;
    });
    noteSegments.push(`REQ: ${reqChips.join(', ')}`);
  }

  const activeCountGroups = getActiveCountGroups(
    selectedMods.map((m) => m.config),
    input.countGroupMins
  );
  for (const info of activeCountGroups) {
    const entries = countBuckets.get(info.group);
    if (!entries || entries.length === 0) continue;
    const chips = entries.map((e) => {
      const lbl = shortenStatLabelForNote(e.mod.text);
      const reqMin = (e.config.reqMin ?? '').trim();
      return reqMin !== '' ? `${lbl} >=${reqMin}` : lbl;
    });
    noteSegments.push(`COUNT ${info.group} (min ${info.effectiveMin}): ${chips.join(', ')}`);
  }

  if (notEntries.length > 0) {
    const notChips = notEntries.map((e) => shortenStatLabelForNote(e.mod.text));
    noteSegments.push(`NOT: ${notChips.join(', ')}`);
  }

  if (weightedCount > 0) {
    if (isWaystone) {
      const minLabel =
        waystoneMinScore !== undefined
          ? `Min ≥ ${formatSignedNumberCompact(waystoneMinScore)}`
          : 'Any Min';
      noteSegments.push(
        `Signed (+${waystoneBonusCount}/-${waystonePenaltyCount}, ${minLabel})`
      );
    } else {
      const topN = Math.min(input.thresholdSettings.targetMatchedMods, weightedCount);
      const tierShort = compactTierLabel(input.weightedSumTierEstimate?.label);
      if (!isMinCleared && pct > 0) {
        noteSegments.push(`Top-${topN} ${tierShort ?? `${pct}%`}`);
      } else {
        noteSegments.push(`Weighted (${weightedCount}m, Sorted)`);
      }
    }
  }

  noteSegments.push(...buildQuickFilterNoteSegments(input.filters, 'rare', input.category));

  const defaultNote = truncateWithEllipsis(
    noteSegments.join(' · '),
    MAX_DEFAULT_PRESET_NOTE_LENGTH
  );

  return { defaultName, defaultNote };
}

function buildMetaPresetMeta(input: GenerateDefaultPresetMetaInput): DefaultPresetMeta {
  const cfg = input.metaConfig;
  if (!cfg) {
    return {
      defaultName: 'Build Pool (0m)',
      defaultNote: 'Meta-Preset build mod pool',
    };
  }

  const totalMods = cfg.selectedMods.length;
  const weightedMods = cfg.selectedMods.filter((m) => m.mode !== 'not');
  const notMods = cfg.selectedMods.filter((m) => m.mode === 'not');
  const slotCount = cfg.gearScopeCategories.length;
  const defSummary = formatDefenseBasesSummary(cfg.defenseBases, '/');
  const hasStrictDef = !isAllDefenseBasesSelected(cfg.defenseBases);

  // 1. Default Name (<= 48 chars), e.g. "Build Pool · DEX/INT (28m)" or "Build Pool · 9 slots (28m)"
  const scopeTag = hasStrictDef ? defSummary : `${slotCount} slots`;
  const suffix = ` (${totalMods}m)`;
  const baseTitle = `Build Pool · ${scopeTag}`;
  const maxBaseLen = Math.max(10, MAX_DEFAULT_PRESET_NAME_LENGTH - suffix.length);
  const defaultName = `${truncateWithEllipsis(baseTitle, maxBaseLen)}${suffix}`;

  // 2. Default Note (<= 280 chars): Gear Scope, Auto-Holistic toggles, key weighted/NOT mods
  const noteSegments: string[] = [];

  const catLabelById = new Map(POE2_CATEGORIES.map((c) => [c.id, c.label]));
  const slotLabels = cfg.gearScopeCategories
    .map((id) => {
      const known = catLabelById.get(id);
      if (known) return known;
      const tail = id.includes('.') ? id.split('.').slice(1).join(' ') : id;
      return tail.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
    })
    .slice(0, 4);
  const moreSlots = slotCount > slotLabels.length ? ` +${slotCount - slotLabels.length}` : '';
  noteSegments.push(
    `Scope: ${slotCount} ${slotCount === 1 ? 'slot' : 'slots'}${slotLabels.length > 0 ? ` (${slotLabels.join(', ')}${moreSlots})` : ''} · ${defSummary}`
  );

  const holisticParts: string[] = [];
  if (cfg.autoHolisticArmour === 'on') holisticParts.push('Armour');
  if (cfg.autoHolisticWeapon !== 'off') {
    const wLabel =
      cfg.autoHolisticWeapon === 'pdps'
        ? 'pDPS'
        : cfg.autoHolisticWeapon === 'edps'
          ? 'eDPS'
          : 'Total DPS';
    holisticParts.push(wLabel);
  }
  if (holisticParts.length > 0) {
    noteSegments.push(`Auto-Holistic: ${holisticParts.join(' + ')}`);
  }

  if (weightedMods.length > 0) {
    const sortedWeighted = [...weightedMods].sort((a, b) => b.multiplier - a.multiplier);
    const chips = sortedWeighted.slice(0, 5).map((m) => {
      const lbl = shortenStatLabelForNote(m.text);
      return Math.abs(m.multiplier - 1) > 1e-6 ? `${lbl} (${formatCompactNum(m.multiplier)}x)` : lbl;
    });
    const extra = weightedMods.length > chips.length ? ` +${weightedMods.length - chips.length}` : '';
    noteSegments.push(`Mods: ${chips.join(', ')}${extra}`);
  }

  if (notMods.length > 0) {
    const notChips = notMods.slice(0, 4).map((m) => shortenStatLabelForNote(m.text));
    const extraNot = notMods.length > notChips.length ? ` +${notMods.length - notChips.length}` : '';
    noteSegments.push(`NOT: ${notChips.join(', ')}${extraNot}`);
  }

  const defaultNote = truncateWithEllipsis(
    noteSegments.join(' · '),
    MAX_DEFAULT_PRESET_NOTE_LENGTH
  );

  return { defaultName, defaultNote };
}

function buildCustomPresetMeta(input: GenerateDefaultPresetMetaInput): DefaultPresetMeta {
  const cfg = input.customConfig;
  if (!cfg) {
    return {
      defaultName: 'Custom Weights (0m)',
      defaultNote: 'Custom weighted sum setup',
    };
  }

  const activeRows = cfg.rows.filter((r) => r.enabled);
  const mappedCount = activeRows.filter((r) => Boolean(r.tradeStatId?.trim())).length;
  const manualCount = activeRows.length - mappedCount;
  const catLabel = cfg.categoryId
    ? POE2_CATEGORIES.find((c) => c.id === cfg.categoryId)?.label ?? cfg.categoryId
    : '';
  const nameSubject = cfg.itemNameOrBase.trim() || catLabel || 'Custom Sheet';
  const pct = Math.max(0, Math.min(100, Math.round(cfg.perfectionPct)));
  const suffix =
    activeRows.length > 0
      ? ` · ${pct}% (${activeRows.length}m)`
      : ` (${cfg.rows.length}m)`;
  const baseTitle = `Custom · ${nameSubject}`;
  const maxBaseLen = Math.max(10, MAX_DEFAULT_PRESET_NAME_LENGTH - suffix.length);
  const defaultName = `${truncateWithEllipsis(baseTitle, maxBaseLen)}${suffix}`;

  const noteSegments: string[] = ['Custom'];
  noteSegments.push(cfg.formula === 'span' ? 'Span (100/(Max-Min))' : 'Standard (100/Max)');
  noteSegments.push(cfg.targetN === 'all' ? 'Top-All' : `Top-${cfg.targetN}`);
  if (manualCount > 0) {
    noteSegments.push(`${mappedCount} DB / ${manualCount} manual`);
  }
  const chips = activeRows.slice(0, 4).map((r) => shortenStatLabelForNote(r.label || 'Custom Mod'));
  if (chips.length > 0) {
    const extra = activeRows.length > chips.length ? ` +${activeRows.length - chips.length}` : '';
    noteSegments.push(`Mods: ${chips.join(', ')}${extra}`);
  }
  noteSegments.push(...buildQuickFilterNoteSegments(input.filters, 'custom'));

  return {
    defaultName,
    defaultNote: truncateWithEllipsis(noteSegments.join(' · '), MAX_DEFAULT_PRESET_NOTE_LENGTH),
  };
}

/**
 * Pure helper generating a concise, ready-to-save `defaultName` (<= 48 chars) and
 * `defaultNote` (<= 280 chars) from the active ExileWeight editor state.
 */
export function generateDefaultPresetMeta(
  state: GenerateDefaultPresetMetaInput
): DefaultPresetMeta {
  if (state.itemMode === 'meta') {
    return buildMetaPresetMeta(state);
  }
  if (state.itemMode === 'unique') {
    return buildUniquePresetMeta(state);
  }
  if (state.itemMode === 'custom') {
    return buildCustomPresetMeta(state);
  }
  return buildRarePresetMeta(state);
}
