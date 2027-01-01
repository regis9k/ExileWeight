import { POE2_CATEGORIES, isArmourDefenseCategory, isAttackWeaponCategory } from '../data/categories';
import {
  BaseItemEntry,
  BaseStatRange,
  CountGroupMins,
  DefenseSubtype,
  HolisticAsOverride,
  HolisticPrefixOverride,
  HolisticTargetMode,
  HolisticTargetState,
  ItemCategoryMeta,
  ModDefinition,
  QuickTradeFilters,
  SelectedModConfig,
  SortOption,
} from '../types/poe2';
import { resolveModConstraintMode } from './modConstraintMode';
import { isNormalRareDroppableBase } from './repoeParser';
import {
  TierStep,
  evalAffixTierCurve,
  extractStatIndexTierSteps,
  formatAverageTier,
  formatTierDescriptor,
  solveContinuousTier,
} from './tierEstimator';

const CATEGORY_BY_ID = new Map(POE2_CATEGORIES.map((c) => [c.id, c]));

export type HolisticKind = 'defence' | 'weapon' | null;
export type DefenseStatKey = 'ar' | 'ev' | 'es';
export type EquipmentFilterField =
  | 'minArmour'
  | 'minEvasion'
  | 'minEnergyShield'
  | 'minPdps'
  | 'minEdps'
  | 'minDps';

export const DEFAULT_HOLISTIC_TARGET: HolisticTargetState = {
  mode: 'off',
  perfectionPct: 70,
  prefixOverride: 'auto',
  asOverride: 'auto',
  excludeInflatingRunes: false,
};

const VALID_HOLISTIC_MODES = new Set<HolisticTargetMode>([
  'off',
  'ar',
  'ev',
  'es',
  'both',
  'pdps',
  'edps',
  'dps',
]);

const VALID_PREFIX_OVERRIDES = new Set<HolisticPrefixOverride>(['auto', 3, 2, 1]);
const VALID_AS_OVERRIDES = new Set<HolisticAsOverride>(['auto', 'on', 'off']);

export function normalizeHolisticTarget(
  raw?: Partial<HolisticTargetState> | null
): HolisticTargetState {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_HOLISTIC_TARGET };
  const mode: HolisticTargetMode =
    typeof raw.mode === 'string' && VALID_HOLISTIC_MODES.has(raw.mode as HolisticTargetMode)
      ? (raw.mode as HolisticTargetMode)
      : 'off';
  const pctNum = typeof raw.perfectionPct === 'number' && Number.isFinite(raw.perfectionPct)
    ? Math.round(raw.perfectionPct)
    : DEFAULT_HOLISTIC_TARGET.perfectionPct;
  const perfectionPct = Math.max(0, Math.min(100, pctNum));
  const prefixOverride: HolisticPrefixOverride = VALID_PREFIX_OVERRIDES.has(
    raw.prefixOverride as HolisticPrefixOverride
  )
    ? (raw.prefixOverride as HolisticPrefixOverride)
    : 'auto';
  const asOverride: HolisticAsOverride = VALID_AS_OVERRIDES.has(
    raw.asOverride as HolisticAsOverride
  )
    ? (raw.asOverride as HolisticAsOverride)
    : 'auto';
  const excludeInflatingRunes = raw.excludeInflatingRunes === true;

  return { mode, perfectionPct, prefixOverride, asOverride, excludeInflatingRunes };
}

export function getHolisticKind(
  categoryOrId: string | ItemCategoryMeta,
  categories?: ItemCategoryMeta[]
): HolisticKind {
  const meta =
    typeof categoryOrId === 'string'
      ? categories?.find((c) => c.id === categoryOrId) ?? CATEGORY_BY_ID.get(categoryOrId)
      : categoryOrId;
  if (!meta) return null;
  if (isArmourDefenseCategory(meta)) return 'defence';
  if (isAttackWeaponCategory(meta)) return 'weapon';
  return null;
}

export function getEffectiveDefenseStats(
  categoryId: string,
  defenseSubtype: DefenseSubtype
): DefenseStatKey[] {
  if (categoryId === 'armour.focus') return ['es'];
  if (categoryId === 'armour.buckler') return ['ev'];
  switch (defenseSubtype) {
    case 'str':
      return ['ar'];
    case 'dex':
      return ['ev'];
    case 'int':
      return ['es'];
    case 'str_dex':
      return ['ar', 'ev'];
    case 'str_int':
      return ['ar', 'es'];
    case 'dex_int':
      return ['ev', 'es'];
    case 'all':
    default:
      return ['ar', 'ev', 'es'];
  }
}

export function getAvailableHolisticModes(
  categoryId: string,
  defenseSubtype: DefenseSubtype,
  categories?: ItemCategoryMeta[]
): Exclude<HolisticTargetMode, 'off'>[] {
  const kind = getHolisticKind(categoryId, categories);
  if (kind === 'weapon') return ['pdps', 'edps', 'dps'];
  if (kind === 'defence') {
    const stats = getEffectiveDefenseStats(categoryId, defenseSubtype);
    if (stats.length === 2) {
      return ['both', stats[0], stats[1]];
    }
    return stats;
  }
  return [];
}

export function getDefaultActiveHolisticMode(
  categoryId: string,
  defenseSubtype: DefenseSubtype,
  categories?: ItemCategoryMeta[]
): Exclude<HolisticTargetMode, 'off'> | null {
  const modes = getAvailableHolisticModes(categoryId, defenseSubtype, categories);
  return modes.length > 0 ? modes[0] : null;
}

export function adaptHolisticModeForContext(
  currentMode: HolisticTargetMode,
  categoryId: string,
  defenseSubtype: DefenseSubtype,
  preserveAcrossCategorySwitch = false,
  categories?: ItemCategoryMeta[]
): HolisticTargetMode {
  if (currentMode === 'off') return 'off';
  const available = getAvailableHolisticModes(categoryId, defenseSubtype, categories);
  if (available.length === 0) return 'off';

  const isCurrentDefence =
    currentMode === 'ar' ||
    currentMode === 'ev' ||
    currentMode === 'es' ||
    currentMode === 'both';
  const isCurrentWeapon =
    currentMode === 'pdps' || currentMode === 'edps' || currentMode === 'dps';
  const kind = getHolisticKind(categoryId, categories);

  if (kind === 'defence' && !isCurrentDefence) {
    return preserveAcrossCategorySwitch ? available[0] : 'off';
  }
  if (kind === 'weapon' && !isCurrentWeapon) {
    return preserveAcrossCategorySwitch ? available[0] : 'off';
  }
  if (available.includes(currentMode as Exclude<HolisticTargetMode, 'off'>)) {
    return currentMode;
  }
  return available[0];
}

export function getAvailableSortOptions(
  categoryId: string,
  defenseSubtype: DefenseSubtype,
  categories?: ItemCategoryMeta[]
): SortOption[] {
  const base: SortOption[] = ['weight_desc', 'price_asc'];
  const kind = getHolisticKind(categoryId, categories);
  if (kind === 'weapon') {
    return [...base, 'pdps_desc', 'edps_desc', 'dps_desc'];
  }
  if (kind === 'defence') {
    const stats = getEffectiveDefenseStats(categoryId, defenseSubtype);
    const statSorts: SortOption[] = stats.map((s) =>
      s === 'ar' ? 'ar_desc' : s === 'ev' ? 'ev_desc' : 'es_desc'
    );
    return [...base, ...statSorts];
  }
  return base;
}

export function adaptSortOptionForContext(
  currentSort: SortOption,
  categoryId: string,
  defenseSubtype: DefenseSubtype,
  categories?: ItemCategoryMeta[]
): SortOption {
  const available = getAvailableSortOptions(categoryId, defenseSubtype, categories);
  return available.includes(currentSort) ? currentSort : 'weight_desc';
}

export function getDefenseStatShortLabel(stat: DefenseStatKey): string {
  return stat === 'ar' ? 'AR' : stat === 'ev' ? 'EV' : 'ES';
}

export function getDefenseStatFullLabel(stat: DefenseStatKey): string {
  return stat === 'ar' ? 'Armour' : stat === 'ev' ? 'Evasion' : 'ES';
}

export function getHolisticModeLabel(mode: HolisticTargetMode): string {
  switch (mode) {
    case 'ar':
      return 'Armour';
    case 'ev':
      return 'Evasion';
    case 'es':
      return 'ES';
    case 'both':
      return 'Both';
    case 'pdps':
      return 'pDPS';
    case 'edps':
      return 'eDPS';
    case 'dps':
      return 'Total DPS';
    default:
      return 'Off';
  }
}

export function getHolisticModeShortLabel(mode: HolisticTargetMode): string {
  switch (mode) {
    case 'ar':
      return 'AR';
    case 'ev':
      return 'EV';
    case 'es':
      return 'ES';
    case 'both':
      return 'Both';
    case 'pdps':
      return 'pDPS';
    case 'edps':
      return 'eDPS';
    case 'dps':
      return 'DPS';
    default:
      return 'Off';
  }
}

// ============================================================================
// Local Mod Classification & T1 Value Extraction
// ============================================================================

export interface DefenceStatCurveEntry {
  stat: DefenseStatKey;
  kind: 'flat' | 'inc';
  isHybrid: boolean;
  steps: TierStep[];
}

export interface DefencePrefixContribution {
  modId: string;
  group: string;
  flatAr: number;
  flatEv: number;
  flatEs: number;
  incAr: number;
  incEv: number;
  incEs: number;
  touchesAr: boolean;
  touchesEv: boolean;
  touchesEs: boolean;
  hasNonDefenceCompanion: boolean;
  statCurves: DefenceStatCurveEntry[];
}

export type WeaponLocalRole =
  | 'flatPhys'
  | 'incPhys'
  | 'hybridPhys'
  | 'flatFire'
  | 'flatCold'
  | 'flatLight'
  | 'incAS';

export interface WeaponLocalContribution {
  modId: string;
  group: string;
  role: WeaponLocalRole;
  value: number; // avg damage for flats, max % for incPhys/hybridPhys/incAS
  steps: TierStep[];
}

function stripLocalMarker(text: string): string {
  return text.replace(/\s*\(local\)\s*$/i, '').replace(/\s+/g, ' ').trim();
}

function getModLines(mod: ModDefinition): string[] {
  if (mod.statTexts && mod.statTexts.length > 0) {
    return mod.statTexts.map(stripLocalMarker).filter(Boolean);
  }
  return mod.text
    .split(/\s*\/\s*/)
    .map(stripLocalMarker)
    .filter(Boolean);
}

function getBestEligibleTier(mod: ModDefinition, maxIlvl: number) {
  const eligible = mod.tiers.filter((t) => t.requiredLevel <= maxIlvl);
  if (eligible.length === 0) return null;
  // Tiers are ordered T1 first (highest roll), pick highest value / lowest tierNumber
  let best = eligible[0];
  for (let i = 1; i < eligible.length; i++) {
    const cur = eligible[i];
    if (cur.tierNumber < best.tierNumber) {
      best = cur;
    } else if (cur.tierNumber === best.tierNumber && cur.requiredLevel > best.requiredLevel) {
      best = cur;
    }
  }
  return best;
}

function countPlaceholders(line: string): number {
  const matches = line.match(/#/g);
  return matches ? matches.length : 1;
}

const NON_LOCAL_DEFENCE_LINE_RE =
  /\b(thorns|rarity|light radius|spirit|accuracy|damage|attacks|spells|minions|from equipped|while|if you|recently|attribute|strength|dexterity|intelligence|resistance|movement|leech|regeneration|flask|charm|ailment|chill|freeze|shock|ignite)\b/i;

const COMPANION_HYBRID_DEFENCE_LINE_RE =
  /^(?:\+?#\s+to\s+maximum\s+(?:life|mana)|\+?#\s+to\s+stun\s+threshold|#%\s+increased\s+stun(?:\s+and\s+block)?\s+(?:threshold|recovery)|#%\s+increased\s+block\s+recovery)$/i;

const FLAT_AR_RE = /^\+?#\s+to\s+armour$/i;
const FLAT_EV_RE = /^\+?#\s+to\s+evasion(?:\s+rating)?$/i;
const FLAT_ES_RE = /^\+?#\s+to\s+(?:maximum\s+)?energy\s+shield$/i;
const FLAT_AR_EV_RE = /^\+?#\s+to\s+armour\s+and\s+evasion(?:\s+rating)?$/i;
const FLAT_AR_ES_RE = /^\+?#\s+to\s+armour\s+and\s+(?:maximum\s+)?energy\s+shield$/i;
const FLAT_EV_ES_RE = /^\+?#\s+to\s+evasion(?:\s+rating)?\s+and\s+(?:maximum\s+)?energy\s+shield$/i;

const INC_AR_RE = /^#%\s+increased\s+armour$/i;
const INC_EV_RE = /^#%\s+increased\s+evasion(?:\s+rating)?$/i;
const INC_ES_RE = /^#%\s+increased\s+(?:maximum\s+)?energy\s+shield$/i;
const INC_AR_EV_RE = /^#%\s+increased\s+armour\s+and\s+evasion(?:\s+rating)?$/i;
const INC_AR_ES_RE = /^#%\s+increased\s+armour\s+and\s+(?:maximum\s+)?energy\s+shield$/i;
const INC_EV_ES_RE = /^#%\s+increased\s+evasion(?:\s+rating)?\s+and\s+(?:maximum\s+)?energy\s+shield$/i;
const INC_ALL_DEF_RE =
  /^#%\s+increased\s+armour,\s*evasion(?:\s+rating)?\s+and\s+(?:maximum\s+)?energy\s+shield$/i;

/**
 * Classifies a BASE MODS prefix on a defence item into its local Armour / Evasion / ES
 * contribution at `maxIlvl`. Includes local defence hybrid prefixes with Life, Mana, or
 * Stun/Block companion lines (extracting ONLY their local defence flat / % increased values).
 */
export function classifyDefenceLocalPrefix(
  mod: ModDefinition,
  maxIlvl: number
): DefencePrefixContribution | null {
  if (mod.pool !== 'base' || mod.affixType !== 'prefix') return null;

  const lines = getModLines(mod);
  if (lines.length === 0) return null;

  const tier = getBestEligibleTier(mod, maxIlvl);
  if (!tier || tier.values.length === 0) return null;

  let flatAr = 0;
  let flatEv = 0;
  let flatEs = 0;
  let incAr = 0;
  let incEv = 0;
  let incEs = 0;
  let hasNonDefenceCompanion = false;
  let valueIdx = 0;
  const rawStatCurves: Array<{ stat: DefenseStatKey; kind: 'flat' | 'inc'; steps: TierStep[] }> = [];

  for (const line of lines) {
    if (NON_LOCAL_DEFENCE_LINE_RE.test(line)) {
      return null;
    }
    const placeholders = countPlaceholders(line);
    const currentValIdx = Math.min(valueIdx, tier.values.length - 1);
    const valObj = tier.values[currentValIdx];
    const val = Math.max(0, valObj?.max ?? 0);
    valueIdx += Math.max(1, placeholders);

    const addCurve = (stat: DefenseStatKey, kind: 'flat' | 'inc') => {
      const steps = extractStatIndexTierSteps(mod, maxIlvl, currentValIdx, false);
      if (steps.length > 0) {
        rawStatCurves.push({ stat, kind, steps });
      }
    };

    if (FLAT_AR_RE.test(line)) {
      flatAr += val;
      addCurve('ar', 'flat');
    } else if (FLAT_EV_RE.test(line)) {
      flatEv += val;
      addCurve('ev', 'flat');
    } else if (FLAT_ES_RE.test(line)) {
      flatEs += val;
      addCurve('es', 'flat');
    } else if (FLAT_AR_EV_RE.test(line)) {
      flatAr += val;
      flatEv += val;
      addCurve('ar', 'flat');
      addCurve('ev', 'flat');
    } else if (FLAT_AR_ES_RE.test(line)) {
      flatAr += val;
      flatEs += val;
      addCurve('ar', 'flat');
      addCurve('es', 'flat');
    } else if (FLAT_EV_ES_RE.test(line)) {
      flatEv += val;
      flatEs += val;
      addCurve('ev', 'flat');
      addCurve('es', 'flat');
    } else if (INC_AR_RE.test(line)) {
      incAr += val;
      addCurve('ar', 'inc');
    } else if (INC_EV_RE.test(line)) {
      incEv += val;
      addCurve('ev', 'inc');
    } else if (INC_ES_RE.test(line)) {
      incEs += val;
      addCurve('es', 'inc');
    } else if (INC_AR_EV_RE.test(line)) {
      incAr += val;
      incEv += val;
      addCurve('ar', 'inc');
      addCurve('ev', 'inc');
    } else if (INC_AR_ES_RE.test(line)) {
      incAr += val;
      incEs += val;
      addCurve('ar', 'inc');
      addCurve('es', 'inc');
    } else if (INC_EV_ES_RE.test(line)) {
      incEv += val;
      incEs += val;
      addCurve('ev', 'inc');
      addCurve('es', 'inc');
    } else if (INC_ALL_DEF_RE.test(line)) {
      incAr += val;
      incEv += val;
      incEs += val;
      addCurve('ar', 'inc');
      addCurve('ev', 'inc');
      addCurve('es', 'inc');
    } else if (COMPANION_HYBRID_DEFENCE_LINE_RE.test(line)) {
      // Valid local defence hybrid companion (e.g. +# to maximum Life / Mana / Stun Threshold)
      hasNonDefenceCompanion = true;
    } else {
      // Any other unknown secondary stat disqualifies local defence classification
      return null;
    }
  }

  const touchesAr = flatAr > 0 || incAr > 0;
  const touchesEv = flatEv > 0 || incEv > 0;
  const touchesEs = flatEs > 0 || incEs > 0;
  if (!touchesAr && !touchesEv && !touchesEs) return null;

  const statCurves: DefenceStatCurveEntry[] = rawStatCurves.map((c) => ({
    ...c,
    isHybrid: hasNonDefenceCompanion,
  }));

  return {
    modId: mod.id,
    group: mod.group || mod.id,
    flatAr,
    flatEv,
    flatEs,
    incAr,
    incEv,
    incEs,
    touchesAr,
    touchesEv,
    touchesEs,
    hasNonDefenceCompanion,
    statCurves,
  };
}

const DISQUALIFYING_WEAPON_LINE_RE =
  /\b(to attacks|to spells|with bows|with maces|with swords|with axes|with spears|with crossbows|with quarterstaves|while|if you|recently|minions|as extra|elemental damage with|critical|chaos)\b/i;

const WEAPON_FLAT_PHYS_RE = /^adds\s+#\s+to\s+#\s+physical\s+damage$/i;
const WEAPON_FLAT_FIRE_RE = /^adds\s+#\s+to\s+#\s+fire\s+damage$/i;
const WEAPON_FLAT_COLD_RE = /^adds\s+#\s+to\s+#\s+cold\s+damage$/i;
const WEAPON_FLAT_LIGHT_RE = /^adds\s+#\s+to\s+#\s+lightning\s+damage$/i;
const WEAPON_INC_PHYS_RE = /^#%\s+increased\s+physical\s+damage$/i;
const WEAPON_ACCURACY_RE = /^\+?#\s+to\s+accuracy\s+rating$/i;
const WEAPON_INC_AS_RE = /^#%\s+increased\s+attack\s+speed$/i;

/**
 * Classifies a BASE MODS weapon affix into its local DPS role at `maxIlvl`.
 */
export function classifyWeaponLocalMod(
  mod: ModDefinition,
  maxIlvl: number
): WeaponLocalContribution | null {
  if (mod.pool !== 'base') return null;

  const lines = getModLines(mod);
  if (lines.length === 0) return null;

  const tier = getBestEligibleTier(mod, maxIlvl);
  if (!tier || tier.values.length === 0) return null;

  if (mod.affixType === 'suffix') {
    if (lines.length !== 1) return null;
    const line = lines[0];
    if (DISQUALIFYING_WEAPON_LINE_RE.test(line)) return null;
    if (WEAPON_INC_AS_RE.test(line)) {
      const val = Math.max(0, tier.values[0]?.max ?? 0);
      if (val <= 0) return null;
      return {
        modId: mod.id,
        group: mod.group || mod.id,
        role: 'incAS',
        value: val,
        steps: extractStatIndexTierSteps(mod, maxIlvl, 0, false),
      };
    }
    return null;
  }

  if (mod.affixType !== 'prefix') return null;

  if (lines.length === 1) {
    const line = lines[0];
    if (DISQUALIFYING_WEAPON_LINE_RE.test(line)) return null;

    const isRange = tier.values.length >= 2;
    const rangeAvg = isRange
      ? (Math.max(0, tier.values[0].max) + Math.max(0, tier.values[1].max)) / 2
      : Math.max(0, tier.values[0]?.max ?? 0);

    if (WEAPON_FLAT_PHYS_RE.test(line) && rangeAvg > 0) {
      return {
        modId: mod.id,
        group: mod.group || mod.id,
        role: 'flatPhys',
        value: rangeAvg,
        steps: extractStatIndexTierSteps(mod, maxIlvl, 0, isRange),
      };
    }
    if (WEAPON_FLAT_FIRE_RE.test(line) && rangeAvg > 0) {
      return {
        modId: mod.id,
        group: mod.group || mod.id,
        role: 'flatFire',
        value: rangeAvg,
        steps: extractStatIndexTierSteps(mod, maxIlvl, 0, isRange),
      };
    }
    if (WEAPON_FLAT_COLD_RE.test(line) && rangeAvg > 0) {
      return {
        modId: mod.id,
        group: mod.group || mod.id,
        role: 'flatCold',
        value: rangeAvg,
        steps: extractStatIndexTierSteps(mod, maxIlvl, 0, isRange),
      };
    }
    if (WEAPON_FLAT_LIGHT_RE.test(line) && rangeAvg > 0) {
      return {
        modId: mod.id,
        group: mod.group || mod.id,
        role: 'flatLight',
        value: rangeAvg,
        steps: extractStatIndexTierSteps(mod, maxIlvl, 0, isRange),
      };
    }
    if (WEAPON_INC_PHYS_RE.test(line)) {
      const val = Math.max(0, tier.values[0]?.max ?? 0);
      if (val > 0) {
        return {
          modId: mod.id,
          group: mod.group || mod.id,
          role: 'incPhys',
          value: val,
          steps: extractStatIndexTierSteps(mod, maxIlvl, 0, false),
        };
      }
    }
    return null;
  }

  // Hybrid % Increased Physical Damage + Accuracy Rating
  if (lines.length === 2) {
    let physLineIdx = -1;
    let hasAccuracy = false;
    for (let i = 0; i < lines.length; i++) {
      if (DISQUALIFYING_WEAPON_LINE_RE.test(lines[i])) return null;
      if (WEAPON_INC_PHYS_RE.test(lines[i])) physLineIdx = i;
      else if (WEAPON_ACCURACY_RE.test(lines[i])) hasAccuracy = true;
    }
    if (physLineIdx >= 0 && hasAccuracy) {
      let valIdx = 0;
      for (let i = 0; i < physLineIdx; i++) {
        valIdx += Math.max(1, countPlaceholders(lines[i]));
      }
      const clampedIdx = Math.min(valIdx, tier.values.length - 1);
      const val = Math.max(0, tier.values[clampedIdx]?.max ?? 0);
      if (val > 0) {
        return {
          modId: mod.id,
          group: mod.group || mod.id,
          role: 'hybridPhys',
          value: val,
          steps: extractStatIndexTierSteps(mod, maxIlvl, clampedIdx, false),
        };
      }
    }
  }

  return null;
}

const WEAPON_FLAT_CHAOS_RE = /^adds\s+#\s+to\s+#\s+chaos\s+damage$/i;
const DISQUALIFYING_WEAPON_SUPPRESSION_LINE_RE =
  /\b(to attacks|to spells|with bows|with maces|with swords|with axes|with spears|with crossbows|with quarterstaves|while|if you|recently|minions|as extra|elemental damage with|critical)\b/i;

function classifyDefenceLocalModForHolisticSuppression(
  mod: ModDefinition
): { touchesAr: boolean; touchesEv: boolean; touchesEs: boolean } | null {
  if (mod.isPseudo) return null;
  if (
    mod.pool !== 'base' &&
    mod.pool !== 'desecrated' &&
    mod.pool !== 'essence' &&
    mod.pool !== 'otherworldly' &&
    mod.pool !== 'genesis' &&
    mod.pool !== 'corrupted'
  ) {
    return null;
  }

  const lines = getModLines(mod);
  if (lines.length === 0) return null;

  let touchesAr = false;
  let touchesEv = false;
  let touchesEs = false;

  for (const line of lines) {
    if (NON_LOCAL_DEFENCE_LINE_RE.test(line)) {
      return null;
    }
    if (FLAT_AR_RE.test(line) || INC_AR_RE.test(line)) {
      touchesAr = true;
    } else if (FLAT_EV_RE.test(line) || INC_EV_RE.test(line)) {
      touchesEv = true;
    } else if (FLAT_ES_RE.test(line) || INC_ES_RE.test(line)) {
      touchesEs = true;
    } else if (FLAT_AR_EV_RE.test(line) || INC_AR_EV_RE.test(line)) {
      touchesAr = true;
      touchesEv = true;
    } else if (FLAT_AR_ES_RE.test(line) || INC_AR_ES_RE.test(line)) {
      touchesAr = true;
      touchesEs = true;
    } else if (FLAT_EV_ES_RE.test(line) || INC_EV_ES_RE.test(line)) {
      touchesEv = true;
      touchesEs = true;
    } else if (INC_ALL_DEF_RE.test(line)) {
      touchesAr = true;
      touchesEv = true;
      touchesEs = true;
    } else if (COMPANION_HYBRID_DEFENCE_LINE_RE.test(line)) {
      // Valid local defence hybrid companion (Life/Mana/Stun/Block)
    } else {
      return null;
    }
  }

  if (!touchesAr && !touchesEv && !touchesEs) return null;
  return { touchesAr, touchesEv, touchesEs };
}

type WeaponHolisticSuppressionRole = WeaponLocalRole | 'flatChaos';

function classifyWeaponLocalModForHolisticSuppression(
  mod: ModDefinition
): WeaponHolisticSuppressionRole | null {
  if (mod.isPseudo) return null;
  if (
    mod.pool !== 'base' &&
    mod.pool !== 'desecrated' &&
    mod.pool !== 'essence' &&
    mod.pool !== 'otherworldly' &&
    mod.pool !== 'genesis' &&
    mod.pool !== 'corrupted'
  ) {
    return null;
  }

  const lines = getModLines(mod);
  if (lines.length === 0) return null;

  if (lines.length === 1) {
    const line = lines[0];
    if (DISQUALIFYING_WEAPON_SUPPRESSION_LINE_RE.test(line)) return null;
    if (WEAPON_INC_AS_RE.test(line)) return 'incAS';
    if (WEAPON_FLAT_PHYS_RE.test(line)) return 'flatPhys';
    if (WEAPON_FLAT_FIRE_RE.test(line)) return 'flatFire';
    if (WEAPON_FLAT_COLD_RE.test(line)) return 'flatCold';
    if (WEAPON_FLAT_LIGHT_RE.test(line)) return 'flatLight';
    if (WEAPON_FLAT_CHAOS_RE.test(line)) return 'flatChaos';
    if (WEAPON_INC_PHYS_RE.test(line)) return 'incPhys';
    return null;
  }

  if (lines.length === 2) {
    let hasPhys = false;
    let hasAccuracy = false;
    for (const line of lines) {
      if (DISQUALIFYING_WEAPON_SUPPRESSION_LINE_RE.test(line)) return null;
      if (WEAPON_INC_PHYS_RE.test(line)) hasPhys = true;
      else if (WEAPON_ACCURACY_RE.test(line)) hasAccuracy = true;
    }
    if (hasPhys && hasAccuracy) return 'hybridPhys';
  }

  return null;
}

/**
 * Returns the set of local mod IDs across BASE, DESECRATED, ESSENCE, and VAAL pools that belong
 * to the currently active Holistic Target (used for slot-budget exclusion, `IN HOLISTIC` row badges,
 * Weighted Sum / Top-N suppression, Auto-Holistic skipping, and `Exclude K local mods`).
 */
export function getActiveHolisticLocalModIds(
  categoryMods: ModDefinition[],
  categoryId: string,
  defenseSubtype: DefenseSubtype,
  mode: HolisticTargetMode,
  maxIlvl: number,
  includeWeaponAs: boolean,
  categories?: ItemCategoryMeta[]
): Set<string> {
  const result = new Set<string>();
  if (mode === 'off') return result;

  const kind = getHolisticKind(categoryId, categories);
  if (kind === 'defence') {
    const activeStats: DefenseStatKey[] =
      mode === 'both'
        ? getEffectiveDefenseStats(categoryId, defenseSubtype)
        : mode === 'ar' || mode === 'ev' || mode === 'es'
          ? [mode]
          : [];
    if (activeStats.length === 0) return result;

    for (const mod of categoryMods) {
      if (!isModAllowedForSubtype(mod, categoryId, defenseSubtype)) continue;
      const contrib =
        classifyDefenceLocalPrefix(mod, maxIlvl) ??
        classifyDefenceLocalModForHolisticSuppression(mod);
      if (!contrib) continue;
      if (
        (activeStats.includes('ar') && contrib.touchesAr) ||
        (activeStats.includes('ev') && contrib.touchesEv) ||
        (activeStats.includes('es') && contrib.touchesEs)
      ) {
        result.add(mod.id);
      }
    }
    return result;
  }

  if (kind === 'weapon') {
    for (const mod of categoryMods) {
      const role: WeaponHolisticSuppressionRole | null =
        classifyWeaponLocalMod(mod, maxIlvl)?.role ??
        classifyWeaponLocalModForHolisticSuppression(mod);
      if (!role) continue;
      if (role === 'incAS') {
        if (includeWeaponAs) result.add(mod.id);
        continue;
      }
      if (mode === 'pdps') {
        if (role === 'flatPhys' || role === 'incPhys' || role === 'hybridPhys') {
          result.add(mod.id);
        }
      } else if (mode === 'edps') {
        if (role === 'flatFire' || role === 'flatCold' || role === 'flatLight') {
          result.add(mod.id);
        }
      } else if (mode === 'dps') {
        result.add(mod.id);
      }
    }
  }

  return result;
}

function isModAllowedForSubtype(
  mod: ModDefinition,
  categoryId: string,
  defenseSubtype: DefenseSubtype
): boolean {
  if (!mod.defenseSubtypes || mod.defenseSubtypes.length === 0) return true;
  if (categoryId === 'armour.focus') return mod.defenseSubtypes.includes('int');
  if (categoryId === 'armour.buckler') return mod.defenseSubtypes.includes('dex');
  if (defenseSubtype === 'all') return true;
  return mod.defenseSubtypes.includes(defenseSubtype);
}

// ============================================================================
// Conservative Local Slot Budget (`Auto` + Manual Override)
// ============================================================================

export interface LocalSlotBudgetInput {
  selectedMods: SelectedModConfig[];
  modMap: Map<string, ModDefinition>;
  localModIds: Set<string>;
  countGroupMins: CountGroupMins;
  openPrefix: boolean;
  openSuffix: boolean;
  targetMatchedMods: number;
  prefixOverride: HolisticPrefixOverride;
  asOverride: HolisticAsOverride;
}

export interface LocalSlotBudgetResult {
  hardPre: number;
  softPre: number;
  autoPrefixBudget: number; // 0..3
  effectivePrefixBudget: number; // 0..3
  hardSuf: number;
  autoAsBudget: 0 | 1;
  effectiveAsBudget: 0 | 1;
}

export function computeLocalSlotBudget(input: LocalSlotBudgetInput): LocalSlotBudgetResult {
  const {
    selectedMods,
    modMap,
    localModIds,
    countGroupMins,
    openPrefix,
    openSuffix,
    targetMatchedMods,
    prefixOverride,
    asOverride,
  } = input;

  let hardPre = openPrefix ? 1 : 0;
  let hardSuf = openSuffix ? 1 : 0;
  let hardNonPrefixCount = 0;
  let wPre = 0;
  let wOther = 0;

  // Group non-local COUNT mods by group index
  const countGroups = new Map<number, { prefixes: number; nonPrefixes: number; suffixes: number }>();

  for (const cfg of selectedMods) {
    const resolved = resolveModConstraintMode(cfg);
    if (resolved.mode === 'not') continue; // NOT mods reserve 0 slots
    if (localModIds.has(cfg.modId)) continue; // Ignore local mods belonging to active holistic target

    const modDef = modMap.get(cfg.modId);
    const isPseudo = cfg.modId.includes('::pseudo::') || Boolean(modDef?.isPseudo);
    const isPrefix = !isPseudo && modDef?.affixType === 'prefix';
    const isSuffix = !isPseudo && modDef?.affixType === 'suffix';

    if (resolved.mode === 'req') {
      if (isPrefix) {
        hardPre += 1;
      } else {
        hardNonPrefixCount += 1;
        if (isSuffix) hardSuf += 1;
      }
    } else if (resolved.mode === 'count') {
      const grp = resolved.countGroup ?? 1;
      const entry = countGroups.get(grp) ?? { prefixes: 0, nonPrefixes: 0, suffixes: 0 };
      if (isPrefix) entry.prefixes += 1;
      else entry.nonPrefixes += 1;
      if (isSuffix) entry.suffixes += 1;
      countGroups.set(grp, entry);
    } else {
      // mode === 'weighted'
      if (cfg.multiplier > 0) {
        if (isPrefix) wPre += 1;
        else wOther += 1;
      }
    }
  }

  for (const [grp, entry] of countGroups.entries()) {
    const groupMin = Math.max(1, countGroupMins[grp] ?? 1);
    const forcedPrefixes = Math.min(entry.prefixes, Math.max(0, groupMin - entry.nonPrefixes));
    const forcedSuffixes = Math.min(entry.suffixes, Math.max(0, groupMin - entry.prefixes));
    hardPre += forcedPrefixes;
    hardSuf += forcedSuffixes;
    hardNonPrefixCount += Math.min(entry.nonPrefixes, groupMin);
  }

  const softPre = Math.max(0, Math.min(wPre, targetMatchedMods - wOther - hardNonPrefixCount));
  const autoPrefixBudget = hardPre >= 3 ? 0 : Math.max(1, 3 - hardPre - softPre);
  const effectivePrefixBudget =
    prefixOverride === 'auto' ? autoPrefixBudget : prefixOverride;

  const autoAsBudget: 0 | 1 = hardSuf >= 3 ? 0 : 1;
  const effectiveAsBudget: 0 | 1 =
    asOverride === 'auto' ? autoAsBudget : asOverride === 'on' ? 1 : 0;

  return {
    hardPre,
    softPre,
    autoPrefixBudget,
    effectivePrefixBudget,
    hardSuf,
    autoAsBudget,
    effectiveAsBudget,
  };
}

// ============================================================================
// Reference Base Selection & Exact 100% Ceiling Calculations (20% Q, 0 Runes)
// ============================================================================

function getBaseStatValue(range?: BaseStatRange): number {
  if (!range) return 0;
  return Math.max(0, range.max ?? range.min ?? 0);
}

function getBaseDefenceValue(base: BaseItemEntry, stat: DefenseStatKey): number {
  if (!base.defences) return 0;
  if (stat === 'ar') return getBaseStatValue(base.defences.armour);
  if (stat === 'ev') return getBaseStatValue(base.defences.evasion);
  return getBaseStatValue(base.defences.energyShield);
}

function getBaseRequiredLevel(base: BaseItemEntry): number {
  return base.requirements?.level ?? base.dropLevel ?? 0;
}

function filterBasesByLevel(bases: BaseItemEntry[], maxReqLvl: string): BaseItemEntry[] {
  const parsed = Number.parseInt(maxReqLvl.trim(), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return bases;
  const filtered = bases.filter(
    (b) => (b.dropLevel ?? 0) <= parsed && getBaseRequiredLevel(b) <= parsed
  );
  return filtered.length > 0 ? filtered : bases;
}

function getEligibleDefenceBasePool(
  categoryBases: BaseItemEntry[],
  categoryId: string,
  defenseSubtype: DefenseSubtype,
  mode: HolisticTargetMode,
  selectedBaseType: string,
  maxReqLvl: string
): { candidates: BaseItemEntry[]; isExplicitBase: boolean } {
  const droppableBases = categoryBases.filter((b) => isNormalRareDroppableBase(b));
  if (selectedBaseType) {
    const found = droppableBases.find((b) => b.name === selectedBaseType);
    if (found) return { candidates: [found], isExplicitBase: true };
  }
  if (droppableBases.length === 0) return { candidates: [], isExplicitBase: false };

  let pool = droppableBases;
  if (categoryId === 'armour.focus') {
    const esBases = pool.filter((b) => getBaseDefenceValue(b, 'es') > 0);
    if (esBases.length > 0) pool = esBases;
  } else if (categoryId === 'armour.buckler') {
    const evBases = pool.filter((b) => getBaseDefenceValue(b, 'ev') > 0);
    if (evBases.length > 0) pool = evBases;
  } else if (defenseSubtype !== 'all') {
    const bySubtype = pool.filter((b) => b.defenseSubtype === defenseSubtype);
    if (bySubtype.length > 0) {
      pool = bySubtype;
    } else {
      const reqStats = getEffectiveDefenseStats(categoryId, defenseSubtype);
      const byDef = pool.filter((b) => reqStats.every((s) => getBaseDefenceValue(b, s) > 0));
      if (byDef.length > 0) pool = byDef;
    }
  } else if (mode === 'ar' || mode === 'ev' || mode === 'es') {
    const byStat = pool.filter((b) => getBaseDefenceValue(b, mode) > 0);
    if (byStat.length > 0) pool = byStat;
  }

  return { candidates: filterBasesByLevel(pool, maxReqLvl), isExplicitBase: false };
}

function getEligibleWeaponBasePool(
  categoryBases: BaseItemEntry[],
  selectedBaseType: string,
  maxReqLvl: string
): { candidates: BaseItemEntry[]; isExplicitBase: boolean } {
  const droppableBases = categoryBases.filter((b) => isNormalRareDroppableBase(b));
  if (selectedBaseType) {
    const found = droppableBases.find((b) => b.name === selectedBaseType);
    if (found) return { candidates: [found], isExplicitBase: true };
  }
  const weaponBases = droppableBases.filter(
    (b) => (b.weapon?.physMax ?? 0) > 0 && (b.weapon?.attacksPerSecond ?? 0) > 0
  );
  const pool = weaponBases.length > 0 ? weaponBases : droppableBases;
  return { candidates: filterBasesByLevel(pool, maxReqLvl), isExplicitBase: false };
}

function generateValidDefenceCombos(
  prefixPool: DefencePrefixContribution[],
  maxSize: number
): DefencePrefixContribution[][] {
  const cap = Math.min(maxSize, prefixPool.length);
  if (cap <= 0) return [[]];
  for (let size = cap; size >= 1; size--) {
    const valid = generateCombinations(prefixPool, size).filter((combo) => {
      let companionCount = 0;
      for (const c of combo) {
        if (c.hasNonDefenceCompanion) {
          companionCount += 1;
          if (companionCount > 1) return false;
        }
      }
      return true;
    });
    if (valid.length > 0) return valid;
  }
  return [[]];
}

function generateCombinations<T>(items: T[], maxSize: number): T[][] {
  const k = Math.min(maxSize, items.length);
  if (k <= 0) return [[]];
  const results: T[][] = [];
  const current: T[] = [];

  function backtrack(start: number, targetLen: number) {
    if (current.length === targetLen) {
      results.push([...current]);
      return;
    }
    for (let i = start; i <= items.length - (targetLen - current.length); i++) {
      current.push(items[i]);
      backtrack(i + 1, targetLen);
      current.pop();
    }
  }

  backtrack(0, k);
  return results;
}

function evalSingleDefenceAtScale(
  baseVal: number,
  flatVal: number,
  incVal: number,
  scale: number
): number {
  const safeBase = Number.isFinite(baseVal) && baseVal > 0 ? baseVal : 0;
  const safeFlat = Number.isFinite(flatVal) && flatVal > 0 ? flatVal : 0;
  const safeInc = Number.isFinite(incVal) && incVal > 0 ? incVal : 0;
  const safeScale = Number.isFinite(scale) ? Math.max(0, scale) : 0;
  return Math.floor((safeBase + safeFlat * safeScale) * (1 + (safeInc * safeScale) / 100) * 1.2);
}

function solveRollQualityRatio(
  targetFloor: number,
  evalFn: (r: number) => number
): { isAtOrBelowBase: boolean; ratio: number } {
  const baseVal = evalFn(0);
  const maxVal = evalFn(1);
  if (targetFloor <= baseVal || maxVal <= baseVal) {
    return { isAtOrBelowBase: true, ratio: 0 };
  }
  if (targetFloor >= maxVal) {
    return { isAtOrBelowBase: false, ratio: 1 };
  }
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    if (evalFn(mid) < targetFloor) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return { isAtOrBelowBase: false, ratio: (lo + hi) / 2 };
}

// ============================================================================
// Main Calculation Entrypoint
// ============================================================================

export interface HolisticCalculationInput {
  categoryId: string;
  defenseSubtype: DefenseSubtype;
  selectedBaseType: string;
  maxIlvl: number;
  maxReqLvl: string;
  categoryBases: BaseItemEntry[];
  categoryMods: ModDefinition[];
  selectedMods: SelectedModConfig[];
  modMap: Map<string, ModDefinition>;
  countGroupMins: CountGroupMins;
  openPrefix: boolean;
  openSuffix: boolean;
  targetMatchedMods: number;
  state: HolisticTargetState;
  categories?: ItemCategoryMeta[];
}

export interface HolisticDefenceCurveMod {
  kind: 'flat' | 'inc';
  isHybrid: boolean;
  steps: TierStep[];
}

export interface HolisticWeaponCurveMod {
  role: WeaponLocalRole;
  steps: TierStep[];
}

export type HolisticStatCurveParams =
  | {
      kind: 'defence';
      stat: DefenseStatKey;
      baseVal: number;
      flatVal: number;
      incVal: number;
      modCurves: HolisticDefenceCurveMod[];
    }
  | {
      kind: 'weapon';
      mode: 'pdps' | 'edps' | 'dps';
      basePhysAvg: number;
      baseAPS: number;
      flatPhys: number;
      incPhys: number;
      flatEle: number;
      incAS: number;
      S: 0 | 1;
      modCurves: HolisticWeaponCurveMod[];
    };

export interface HolisticStatResult {
  key: 'ar' | 'ev' | 'es' | 'pdps' | 'edps' | 'dps';
  shortLabel: string;
  filterField: EquipmentFilterField;
  maxCeiling: number;
  targetFloor: number;
  curveParams?: HolisticStatCurveParams;
}

export interface HolisticCalculationResult {
  isSupported: boolean;
  kind: HolisticKind;
  isActive: boolean;
  mode: HolisticTargetMode;
  availableModes: Exclude<HolisticTargetMode, 'off'>[];
  referenceBaseName: string | null;
  isExplicitBase: boolean;
  budget: LocalSlotBudgetResult;
  stats: HolisticStatResult[];
  rollQualityLabel: string; // e.g. "≈ T2 (high, 78%)", "≈ T1 (high, 100%)", "> T6", or "≤ white base"
  rollQualityTier?: number | null;
  rollQualityTooltip?: string;
  rollQualityPct: number | null; // null if ≤ white base
  localModIds: Set<string>;
  overlappingSelectedModIds: string[]; // Checked non-NOT local mods that overlap
  equipmentOverrides: Partial<Record<EquipmentFilterField, string>>;
}

function getFieldForStatKey(key: HolisticStatResult['key']): EquipmentFilterField {
  switch (key) {
    case 'ar':
      return 'minArmour';
    case 'ev':
      return 'minEvasion';
    case 'es':
      return 'minEnergyShield';
    case 'pdps':
      return 'minPdps';
    case 'edps':
      return 'minEdps';
    case 'dps':
      return 'minDps';
  }
}

export function calculateHolisticTarget(
  input: HolisticCalculationInput
): HolisticCalculationResult {
  const {
    categoryId,
    defenseSubtype,
    selectedBaseType,
    maxIlvl,
    maxReqLvl,
    categoryBases,
    categoryMods,
    selectedMods,
    modMap,
    countGroupMins,
    openPrefix,
    openSuffix,
    targetMatchedMods,
    state,
    categories,
  } = input;

  const kind = getHolisticKind(categoryId, categories);
  const availableModes = getAvailableHolisticModes(categoryId, defenseSubtype, categories);
  const isSupported = kind !== null && availableModes.length > 0;

  const emptyBudget: LocalSlotBudgetResult = {
    hardPre: 0,
    softPre: 0,
    autoPrefixBudget: 3,
    effectivePrefixBudget: 3,
    hardSuf: 0,
    autoAsBudget: 1,
    effectiveAsBudget: 1,
  };

  if (!isSupported || state.mode === 'off') {
    return {
      isSupported,
      kind,
      isActive: false,
      mode: 'off',
      availableModes,
      referenceBaseName: null,
      isExplicitBase: false,
      budget: emptyBudget,
      stats: [],
      rollQualityLabel: '',
      rollQualityPct: null,
      localModIds: new Set<string>(),
      overlappingSelectedModIds: [],
      equipmentOverrides: {},
    };
  }

  const effectiveMode = adaptHolisticModeForContext(
    state.mode,
    categoryId,
    defenseSubtype,
    true,
    categories
  );
  if (effectiveMode === 'off') {
    return {
      isSupported,
      kind,
      isActive: false,
      mode: 'off',
      availableModes,
      referenceBaseName: null,
      isExplicitBase: false,
      budget: emptyBudget,
      stats: [],
      rollQualityLabel: '',
      rollQualityPct: null,
      localModIds: new Set<string>(),
      overlappingSelectedModIds: [],
      equipmentOverrides: {},
    };
  }

  // First pass: collect local mod IDs (with AS tentatively included for weapons so AS itself isn't treated as a non-local suffix)
  const tentativeLocalModIds = getActiveHolisticLocalModIds(
    categoryMods,
    categoryId,
    defenseSubtype,
    effectiveMode,
    maxIlvl,
    true,
    categories
  );

  const budget = computeLocalSlotBudget({
    selectedMods,
    modMap,
    localModIds: tentativeLocalModIds,
    countGroupMins,
    openPrefix,
    openSuffix,
    targetMatchedMods,
    prefixOverride: state.prefixOverride,
    asOverride: state.asOverride,
  });

  // Final local mod IDs (for weapons, only mark incAS as in-holistic when effectiveAsBudget === 1)
  const localModIds =
    kind === 'weapon' && budget.effectiveAsBudget === 0
      ? getActiveHolisticLocalModIds(
          categoryMods,
          categoryId,
          defenseSubtype,
          effectiveMode,
          maxIlvl,
          false,
          categories
        )
      : tentativeLocalModIds;

  const overlappingSelectedModIds = selectedMods
    .filter((cfg) => resolveModConstraintMode(cfg).mode !== 'not' && localModIds.has(cfg.modId))
    .map((cfg) => cfg.modId);

  const rawPct = Number.isFinite(state.perfectionPct) ? state.perfectionPct : 0;
  const pct = Math.max(0, Math.min(100, rawPct));
  const P = Math.max(0, Math.min(3, Number.isFinite(budget.effectivePrefixBudget) ? budget.effectivePrefixBudget : 0));

  if (kind === 'defence') {
    return computeDefenceHolistic({
      categoryId,
      defenseSubtype,
      selectedBaseType,
      maxIlvl,
      maxReqLvl,
      categoryBases,
      categoryMods,
      effectiveMode,
      availableModes,
      budget,
      pct,
      P,
      localModIds,
      overlappingSelectedModIds,
    });
  }

  return computeWeaponHolistic({
    categoryBases,
    categoryMods,
    selectedBaseType,
    maxIlvl,
    maxReqLvl,
    effectiveMode,
    availableModes,
    budget,
    pct,
    P,
    localModIds,
    overlappingSelectedModIds,
  });
}

function computeDefenceHolistic(params: {
  categoryId: string;
  defenseSubtype: DefenseSubtype;
  selectedBaseType: string;
  maxIlvl: number;
  maxReqLvl: string;
  categoryBases: BaseItemEntry[];
  categoryMods: ModDefinition[];
  effectiveMode: Exclude<HolisticTargetMode, 'off'>;
  availableModes: Exclude<HolisticTargetMode, 'off'>[];
  budget: LocalSlotBudgetResult;
  pct: number;
  P: number;
  localModIds: Set<string>;
  overlappingSelectedModIds: string[];
}): HolisticCalculationResult {
  const {
    categoryId,
    defenseSubtype,
    selectedBaseType,
    maxIlvl,
    maxReqLvl,
    categoryBases,
    categoryMods,
    effectiveMode,
    availableModes,
    budget,
    pct,
    P,
    localModIds,
    overlappingSelectedModIds,
  } = params;

  const { candidates: basePool, isExplicitBase } = getEligibleDefenceBasePool(
    categoryBases,
    categoryId,
    defenseSubtype,
    effectiveMode,
    selectedBaseType,
    maxReqLvl
  );

  // Deduplicate qualifying defence prefixes by `mod.group` (PoE 2 disallows two mods from same group)
  const groupBest = new Map<string, DefencePrefixContribution>();
  const activeStats: DefenseStatKey[] =
    effectiveMode === 'both'
      ? getEffectiveDefenseStats(categoryId, defenseSubtype)
      : [effectiveMode as DefenseStatKey];

  for (const mod of categoryMods) {
    if (!isModAllowedForSubtype(mod, categoryId, defenseSubtype)) continue;
    const contrib = classifyDefenceLocalPrefix(mod, maxIlvl);
    if (!contrib) continue;

    // Must touch at least one active stat
    const relevant =
      (activeStats.includes('ar') && contrib.touchesAr) ||
      (activeStats.includes('ev') && contrib.touchesEv) ||
      (activeStats.includes('es') && contrib.touchesEs);
    if (!relevant) continue;

    const existing = groupBest.get(contrib.group);
    const contribScore =
      (activeStats.includes('ar') ? contrib.flatAr + contrib.incAr * 2 : 0) +
      (activeStats.includes('ev') ? contrib.flatEv + contrib.incEv * 2 : 0) +
      (activeStats.includes('es') ? contrib.flatEs * 2 + contrib.incEs * 2 : 0);
    const existingScore = existing
      ? (activeStats.includes('ar') ? existing.flatAr + existing.incAr * 2 : 0) +
        (activeStats.includes('ev') ? existing.flatEv + existing.incEv * 2 : 0) +
        (activeStats.includes('es') ? existing.flatEs * 2 + existing.incEs * 2 : 0)
      : -1;

    if (!existing || contribScore > existingScore) {
      groupBest.set(contrib.group, contrib);
    }
  }

  const prefixPool = Array.from(groupBest.values());
  const combos = generateValidDefenceCombos(prefixPool, P);

  if (basePool.length === 0) {
    return {
      isSupported: true,
      kind: 'defence',
      isActive: true,
      mode: effectiveMode,
      availableModes,
      referenceBaseName: null,
      isExplicitBase,
      budget,
      stats: [],
      rollQualityLabel: 'No base data available',
      rollQualityPct: null,
      localModIds,
      overlappingSelectedModIds,
      equipmentOverrides: {},
    };
  }

  if (effectiveMode === 'both' && activeStats.length === 2) {
    const [stat1, stat2] = activeStats;
    // Pick highest-tier hybrid base by combined 20%-Q base defences (ES weighted x2.5 for scale parity)
    let bestBase = basePool[0];
    let bestBaseScore = -1;
    for (const b of basePool) {
      const b1 = getBaseDefenceValue(b, stat1) * 1.2;
      const b2 = getBaseDefenceValue(b, stat2) * 1.2;
      const w1 = stat1 === 'es' ? b1 * 2.5 : b1;
      const w2 = stat2 === 'es' ? b2 * 2.5 : b2;
      const score = w1 + w2;
      if (score > bestBaseScore || (score === bestBaseScore && b.sortPower > bestBase.sortPower)) {
        bestBaseScore = score;
        bestBase = b;
      }
    }

    const base1 = getBaseDefenceValue(bestBase, stat1);
    const base2 = getBaseDefenceValue(bestBase, stat2);

    const sumCombo = (combo: DefencePrefixContribution[], stat: DefenseStatKey) => {
      let flat = 0;
      let inc = 0;
      for (const c of combo) {
        if (stat === 'ar') {
          flat += c.flatAr;
          inc += c.incAr;
        } else if (stat === 'ev') {
          flat += c.flatEv;
          inc += c.incEv;
        } else {
          flat += c.flatEs;
          inc += c.incEs;
        }
      }
      return { flat, inc };
    };

    // Solo ceilings for normalized dual optimization so ES is never sacrificed for larger AR numbers
    let soloMax1 = Math.max(1, evalSingleDefenceAtScale(base1, 0, 0, 1));
    let soloMax2 = Math.max(1, evalSingleDefenceAtScale(base2, 0, 0, 1));
    for (const combo of combos) {
      const s1 = sumCombo(combo, stat1);
      const s2 = sumCombo(combo, stat2);
      soloMax1 = Math.max(soloMax1, evalSingleDefenceAtScale(base1, s1.flat, s1.inc, 1));
      soloMax2 = Math.max(soloMax2, evalSingleDefenceAtScale(base2, s2.flat, s2.inc, 1));
    }

    let bestCombo: DefencePrefixContribution[] = combos[0] ?? [];
    let bestNormScore = -1;
    let bestCeil1 = evalSingleDefenceAtScale(base1, 0, 0, 1);
    let bestCeil2 = evalSingleDefenceAtScale(base2, 0, 0, 1);

    for (const combo of combos) {
      const s1 = sumCombo(combo, stat1);
      const s2 = sumCombo(combo, stat2);
      const v1 = evalSingleDefenceAtScale(base1, s1.flat, s1.inc, 1);
      const v2 = evalSingleDefenceAtScale(base2, s2.flat, s2.inc, 1);
      const normScore = v1 / soloMax1 + v2 / soloMax2;
      if (normScore > bestNormScore) {
        bestNormScore = normScore;
        bestCombo = combo;
        bestCeil1 = v1;
        bestCeil2 = v2;
      }
    }

    const s1 = sumCombo(bestCombo, stat1);
    const s2 = sumCombo(bestCombo, stat2);
    const floor1 = Math.round(bestCeil1 * (pct / 100));
    const floor2 = Math.round(bestCeil2 * (pct / 100));

    const rq1 = solveRollQualityRatio(floor1, (r) =>
      evalSingleDefenceAtScale(base1, s1.flat, s1.inc, r)
    );
    const rq2 = solveRollQualityRatio(floor2, (r) =>
      evalSingleDefenceAtScale(base2, s2.flat, s2.inc, r)
    );

    const modCurves1 = extractDefenceComboCurves(bestCombo, stat1);
    const modCurves2 = extractDefenceComboCurves(bestCombo, stat2);

    const curve1: HolisticStatCurveParams = {
      kind: 'defence',
      stat: stat1,
      baseVal: base1,
      flatVal: s1.flat,
      incVal: s1.inc,
      modCurves: modCurves1,
    };
    const curve2: HolisticStatCurveParams = {
      kind: 'defence',
      stat: stat2,
      baseVal: base2,
      flatVal: s2.flat,
      incVal: s2.inc,
      modCurves: modCurves2,
    };

    const tierSolved = solveCombinedCurvesTier([
      { targetValue: floor1, curve: curve1 },
      { targetValue: floor2, curve: curve2 },
    ]);

    const bothBase = tierSolved.isAtOrBelowBase;
    const avgPct =
      bothBase || (rq1.isAtOrBelowBase && rq2.isAtOrBelowBase)
        ? null
        : Math.round(((rq1.ratio + rq2.ratio) / 2) * 100);

    const stats: HolisticStatResult[] = [
      {
        key: stat1,
        shortLabel: getDefenseStatShortLabel(stat1),
        filterField: getFieldForStatKey(stat1),
        maxCeiling: bestCeil1,
        targetFloor: floor1,
        curveParams: curve1,
      },
      {
        key: stat2,
        shortLabel: getDefenseStatShortLabel(stat2),
        filterField: getFieldForStatKey(stat2),
        maxCeiling: bestCeil2,
        targetFloor: floor2,
        curveParams: curve2,
      },
    ];

    const equipmentOverrides: Partial<Record<EquipmentFilterField, string>> = {};
    for (const st of stats) {
      if (st.targetFloor > 0) {
        equipmentOverrides[st.filterField] = String(st.targetFloor);
      }
    }

    return {
      isSupported: true,
      kind: 'defence',
      isActive: true,
      mode: effectiveMode,
      availableModes,
      referenceBaseName: bestBase.name,
      isExplicitBase,
      budget,
      stats,
      rollQualityLabel: tierSolved.label,
      rollQualityTier: tierSolved.tier,
      rollQualityTooltip: tierSolved.tooltip,
      rollQualityPct: avgPct,
      localModIds,
      overlappingSelectedModIds,
      equipmentOverrides,
    };
  }

  // Single defence stat (`ar` | `ev` | `es`)
  const stat = (effectiveMode === 'both' ? activeStats[0] : effectiveMode) as DefenseStatKey;
  let bestBase = basePool[0];
  let bestCombo: DefencePrefixContribution[] = combos[0] ?? [];
  let bestCeil = -1;
  let bestFlat = 0;
  let bestInc = 0;

  for (const base of basePool) {
    const baseVal = getBaseDefenceValue(base, stat);
    for (const combo of combos) {
      let flat = 0;
      let inc = 0;
      for (const c of combo) {
        if (stat === 'ar') {
          flat += c.flatAr;
          inc += c.incAr;
        } else if (stat === 'ev') {
          flat += c.flatEv;
          inc += c.incEv;
        } else {
          flat += c.flatEs;
          inc += c.incEs;
        }
      }
      const ceil = evalSingleDefenceAtScale(baseVal, flat, inc, 1);
      if (ceil > bestCeil || (ceil === bestCeil && base.sortPower > bestBase.sortPower)) {
        bestCeil = ceil;
        bestBase = base;
        bestCombo = combo;
        bestFlat = flat;
        bestInc = inc;
      }
    }
  }

  const bestBaseVal = getBaseDefenceValue(bestBase, stat);
  const maxCeiling = Math.max(0, bestCeil);
  const targetFloor = Math.round(maxCeiling * (pct / 100));
  const rq = solveRollQualityRatio(targetFloor, (r) =>
    evalSingleDefenceAtScale(bestBaseVal, bestFlat, bestInc, r)
  );

  const singleCurve: HolisticStatCurveParams = {
    kind: 'defence',
    stat,
    baseVal: bestBaseVal,
    flatVal: bestFlat,
    incVal: bestInc,
    modCurves: extractDefenceComboCurves(bestCombo, stat),
  };
  const tierSolved = solveCombinedCurvesTier([{ targetValue: targetFloor, curve: singleCurve }]);
  const rollQualityPct =
    tierSolved.isAtOrBelowBase || rq.isAtOrBelowBase ? null : Math.round(rq.ratio * 100);

  const filterField = getFieldForStatKey(stat);
  const equipmentOverrides: Partial<Record<EquipmentFilterField, string>> =
    targetFloor > 0 ? { [filterField]: String(targetFloor) } : {};

  return {
    isSupported: true,
    kind: 'defence',
    isActive: true,
    mode: stat,
    availableModes,
    referenceBaseName: bestBase.name,
    isExplicitBase,
    budget,
    stats: [
      {
        key: stat,
        shortLabel: getDefenseStatShortLabel(stat),
        filterField,
        maxCeiling,
        targetFloor,
        curveParams: singleCurve,
      },
    ],
    rollQualityLabel: tierSolved.label,
    rollQualityTier: tierSolved.tier,
    rollQualityTooltip: tierSolved.tooltip,
    rollQualityPct,
    localModIds,
    overlappingSelectedModIds,
    equipmentOverrides,
  };
}

function computeWeaponHolistic(params: {
  categoryBases: BaseItemEntry[];
  categoryMods: ModDefinition[];
  selectedBaseType: string;
  maxIlvl: number;
  maxReqLvl: string;
  effectiveMode: Exclude<HolisticTargetMode, 'off'>;
  availableModes: Exclude<HolisticTargetMode, 'off'>[];
  budget: LocalSlotBudgetResult;
  pct: number;
  P: number;
  localModIds: Set<string>;
  overlappingSelectedModIds: string[];
}): HolisticCalculationResult {
  const {
    categoryBases,
    categoryMods,
    selectedBaseType,
    maxIlvl,
    maxReqLvl,
    effectiveMode,
    availableModes,
    budget,
    pct,
    P,
    localModIds,
    overlappingSelectedModIds,
  } = params;

  const { candidates: basePool, isExplicitBase } = getEligibleWeaponBasePool(
    categoryBases,
    selectedBaseType,
    maxReqLvl
  );

  // Extract highest T1 max per weapon role (deduped by role & group)
  const roleBest = new Map<WeaponLocalRole, WeaponLocalContribution>();
  for (const mod of categoryMods) {
    const contrib = classifyWeaponLocalMod(mod, maxIlvl);
    if (!contrib) continue;
    const prev = roleBest.get(contrib.role);
    if (!prev || contrib.value > prev.value) {
      roleBest.set(contrib.role, contrib);
    }
  }

  const incAS = roleBest.get('incAS')?.value ?? 0;
  const S = budget.effectiveAsBudget;

  const prefixCandidates: WeaponLocalContribution[] = [];
  const allowedRoles: WeaponLocalRole[] =
    effectiveMode === 'pdps'
      ? ['flatPhys', 'incPhys', 'hybridPhys']
      : effectiveMode === 'edps'
        ? ['flatFire', 'flatCold', 'flatLight']
        : ['flatPhys', 'incPhys', 'hybridPhys', 'flatFire', 'flatCold', 'flatLight'];

  for (const role of allowedRoles) {
    const c = roleBest.get(role);
    if (c && c.value > 0) {
      prefixCandidates.push(c);
    }
  }

  const combos = generateCombinations(prefixCandidates, P);

  if (basePool.length === 0) {
    return {
      isSupported: true,
      kind: 'weapon',
      isActive: true,
      mode: effectiveMode,
      availableModes,
      referenceBaseName: null,
      isExplicitBase,
      budget,
      stats: [],
      rollQualityLabel: 'No base data available',
      rollQualityPct: null,
      localModIds,
      overlappingSelectedModIds,
      equipmentOverrides: {},
    };
  }

  const evalWeaponComboAtScale = (
    basePhysAvg: number,
    baseAPS: number,
    combo: WeaponLocalContribution[],
    scale: number
  ): number => {
    let flatPhys = 0;
    let incPhys = 0;
    let hybridPhys = 0;
    let flatEle = 0;
    for (const c of combo) {
      if (c.role === 'flatPhys') flatPhys += c.value;
      else if (c.role === 'incPhys') incPhys += c.value;
      else if (c.role === 'hybridPhys') hybridPhys += c.value;
      else if (c.role === 'flatFire' || c.role === 'flatCold' || c.role === 'flatLight') {
        flatEle += c.value;
      }
    }

    const effAPS = baseAPS * (1 + (S * incAS * scale) / 100);
    // CRITICAL: 20% Quality (* 1.2) multiplies ONLY Physical Damage — NEVER elemental damage!
    const physHit =
      (basePhysAvg + flatPhys * scale) * (1 + ((incPhys + hybridPhys) * scale) / 100) * 1.2;
    const eleHit = flatEle * scale;

    if (effectiveMode === 'pdps') return physHit * effAPS;
    if (effectiveMode === 'edps') return eleHit * effAPS;
    return (physHit + eleHit) * effAPS;
  };

  let bestBase = basePool[0];
  let bestCombo: WeaponLocalContribution[] = combos[0] ?? [];
  let bestRawCeil = -1;

  for (const base of basePool) {
    const basePhysAvg = ((base.weapon?.physMin ?? 0) + (base.weapon?.physMax ?? 0)) / 2;
    const baseAPS = base.weapon?.attacksPerSecond ?? 1.2;
    for (const combo of combos) {
      const val = evalWeaponComboAtScale(basePhysAvg, baseAPS, combo, 1);
      if (val > bestRawCeil || (val === bestRawCeil && base.sortPower > bestBase.sortPower)) {
        bestRawCeil = val;
        bestBase = base;
        bestCombo = combo;
      }
    }
  }

  const bestBasePhysAvg = ((bestBase.weapon?.physMin ?? 0) + (bestBase.weapon?.physMax ?? 0)) / 2;
  const bestBaseAPS = bestBase.weapon?.attacksPerSecond ?? 1.2;
  const maxCeiling = Math.max(0, Math.round(bestRawCeil));
  const targetFloor = Math.round(maxCeiling * (pct / 100));

  const rq = solveRollQualityRatio(targetFloor, (r) =>
    evalWeaponComboAtScale(bestBasePhysAvg, bestBaseAPS, bestCombo, r)
  );

  const statKey = effectiveMode as 'pdps' | 'edps' | 'dps';
  const filterField = getFieldForStatKey(statKey);
  const equipmentOverrides: Partial<Record<EquipmentFilterField, string>> =
    targetFloor > 0 ? { [filterField]: String(targetFloor) } : {};

  let bestFlatPhys = 0;
  let bestIncPhys = 0;
  let bestFlatEle = 0;
  const weaponModCurves: HolisticWeaponCurveMod[] = [];
  for (const c of bestCombo) {
    if (c.steps.length > 0) {
      weaponModCurves.push({ role: c.role, steps: c.steps });
    }
    if (c.role === 'flatPhys') bestFlatPhys += c.value;
    else if (c.role === 'incPhys' || c.role === 'hybridPhys') bestIncPhys += c.value;
    else if (c.role === 'flatFire' || c.role === 'flatCold' || c.role === 'flatLight') {
      bestFlatEle += c.value;
    }
  }
  const asContrib = roleBest.get('incAS');
  if (S === 1 && asContrib && asContrib.steps.length > 0) {
    weaponModCurves.push({ role: 'incAS', steps: asContrib.steps });
  }

  const weaponCurve: HolisticStatCurveParams = {
    kind: 'weapon',
    mode: statKey,
    basePhysAvg: bestBasePhysAvg,
    baseAPS: bestBaseAPS,
    flatPhys: bestFlatPhys,
    incPhys: bestIncPhys,
    flatEle: bestFlatEle,
    incAS,
    S,
    modCurves: weaponModCurves,
  };
  const tierSolved = solveCombinedCurvesTier([{ targetValue: targetFloor, curve: weaponCurve }]);
  const rollQualityPct =
    tierSolved.isAtOrBelowBase || rq.isAtOrBelowBase ? null : Math.round(rq.ratio * 100);

  return {
    isSupported: true,
    kind: 'weapon',
    isActive: true,
    mode: statKey,
    availableModes,
    referenceBaseName: bestBase.name,
    isExplicitBase,
    budget,
    stats: [
      {
        key: statKey,
        shortLabel: getHolisticModeShortLabel(statKey),
        filterField,
        maxCeiling,
        targetFloor,
        curveParams: weaponCurve,
      },
    ],
    rollQualityLabel: tierSolved.label,
    rollQualityTier: tierSolved.tier,
    rollQualityTooltip: tierSolved.tooltip,
    rollQualityPct,
    localModIds,
    overlappingSelectedModIds,
    equipmentOverrides,
  };
}

/**
 * Merges active Holistic Target equipment floor overrides into QuickTradeFilters
 * without mutating the user's underlying manual filter state.
 */
export function applyHolisticEquipmentOverrides(
  filters: QuickTradeFilters,
  overrides: Partial<Record<EquipmentFilterField, string>>
): QuickTradeFilters {
  const keys = Object.keys(overrides) as EquipmentFilterField[];
  if (keys.length === 0) return filters;
  const next = { ...filters };
  for (const key of keys) {
    const val = overrides[key];
    if (val !== undefined) {
      next[key] = val;
    }
  }
  return next;
}

// ============================================================================
// Paste Item (Ctrl+C) Holistic Helpers
// ============================================================================

export function autoDetectHolisticModeForItem(params: {
  categoryId: string;
  defenseSubtype: DefenseSubtype;
  armour: number;
  evasion: number;
  energyShield: number;
  pdps: number;
  edps: number;
  totalDps: number;
  categories?: ItemCategoryMeta[];
}): Exclude<HolisticTargetMode, 'off'> | null {
  const { categoryId, defenseSubtype, armour, evasion, energyShield, pdps, edps, totalDps, categories } = params;
  const kind = getHolisticKind(categoryId, categories);
  if (!kind) return null;

  if (kind === 'defence') {
    const available = getAvailableHolisticModes(categoryId, defenseSubtype, categories);
    if (available.length === 0) return null;
    if (defenseSubtype !== 'all') {
      return available[0]; // 'both' for hybrid, 'ar'|'ev'|'es' for pure/Focus/Buckler
    }
    const present: DefenseStatKey[] = [];
    if (armour > 0) present.push('ar');
    if (evasion > 0) present.push('ev');
    if (energyShield > 0) present.push('es');
    if (present.length >= 2) return 'both';
    if (present.length === 1) return present[0];
    return available[0];
  }

  // Weapon: compare normalized pDPS vs eDPS
  if (totalDps > 0) {
    if (pdps >= totalDps * 0.7) return 'pdps';
    if (edps >= totalDps * 0.7) return 'edps';
    return 'dps';
  }
  return 'dps';
}

export interface HolisticItemStatBenchmark {
  key: 'ar' | 'ev' | 'es' | 'pdps' | 'edps' | 'dps';
  shortLabel: string;
  itemNormalizedValue: number;
  maxCeiling: number;
  targetFloor: number;
  ceilingPct: number;
  passed: boolean;
}

export interface HolisticItemBenchmark {
  kind: Exclude<HolisticKind, null>;
  mode: Exclude<HolisticTargetMode, 'off'>;
  modeLabel: string;
  referenceBaseName: string | null;
  stats: HolisticItemStatBenchmark[];
  overallCeilingPct: number;
  rollQualityLabel: string;
  rollQualityTier?: number | null;
  rollQualityTooltip?: string;
  rollQualityPct: number | null;
  passed: boolean;
}

function extractDefenceComboCurves(
  combo: DefencePrefixContribution[],
  stat: DefenseStatKey
): HolisticDefenceCurveMod[] {
  const curves: HolisticDefenceCurveMod[] = [];
  for (const c of combo) {
    for (const sc of c.statCurves) {
      if (sc.stat === stat && sc.steps.length > 0) {
        curves.push({
          kind: sc.kind,
          isHybrid: sc.isHybrid,
          steps: sc.steps,
        });
      }
    }
  }
  return curves;
}

function evalCurveAtScale(curve: HolisticStatCurveParams, scale: number): number {
  if (curve.kind === 'defence') {
    return evalSingleDefenceAtScale(curve.baseVal, curve.flatVal, curve.incVal, scale);
  }
  const effAPS = curve.baseAPS * (1 + (curve.S * curve.incAS * scale) / 100);
  const physHit =
    (curve.basePhysAvg + curve.flatPhys * scale) * (1 + (curve.incPhys * scale) / 100) * 1.2;
  const eleHit = curve.flatEle * scale;
  if (curve.mode === 'pdps') return physHit * effAPS;
  if (curve.mode === 'edps') return eleHit * effAPS;
  return (physHit + eleHit) * effAPS;
}

function evalCurveAtTier(curve: HolisticStatCurveParams, t: number): number {
  if (curve.kind === 'defence') {
    let flat = 0;
    let inc = 0;
    for (const mc of curve.modCurves) {
      const val = evalAffixTierCurve(mc.steps, t);
      if (mc.kind === 'flat') flat += val;
      else inc += val;
    }
    return Math.floor((curve.baseVal + flat) * (1 + inc / 100) * 1.2);
  }

  let flatPhys = 0;
  let incPhys = 0;
  let flatEle = 0;
  let incAS = 0;
  for (const mc of curve.modCurves) {
    const val = evalAffixTierCurve(mc.steps, t);
    if (mc.role === 'flatPhys') flatPhys += val;
    else if (mc.role === 'incPhys' || mc.role === 'hybridPhys') incPhys += val;
    else if (mc.role === 'flatFire' || mc.role === 'flatCold' || mc.role === 'flatLight') {
      flatEle += val;
    } else if (mc.role === 'incAS' && curve.S === 1) {
      incAS += val;
    }
  }
  const effAPS = curve.baseAPS * (1 + incAS / 100);
  const physHit = (curve.basePhysAvg + flatPhys) * (1 + incPhys / 100) * 1.2;
  const eleHit = flatEle;
  if (curve.mode === 'pdps') return physHit * effAPS;
  if (curve.mode === 'edps') return eleHit * effAPS;
  return (physHit + eleHit) * effAPS;
}

function formatCurveModRollList(curve: HolisticStatCurveParams, t: number): string[] {
  if (curve.kind === 'defence') {
    const statTag = getDefenseStatShortLabel(curve.stat);
    return curve.modCurves.map((mc) => {
      const val = Math.round(evalAffixTierCurve(mc.steps, t));
      if (mc.kind === 'flat') {
        return `+${val} ${mc.isHybrid ? 'Hybrid ' : 'Flat '}${statTag}`;
      }
      return `+${val}% ${mc.isHybrid ? 'Hybrid ' : ''}${statTag}`;
    });
  }

  const items: string[] = [];
  for (const mc of curve.modCurves) {
    const val = Math.round(evalAffixTierCurve(mc.steps, t));
    switch (mc.role) {
      case 'flatPhys':
        items.push(`+${val} Avg Flat Phys`);
        break;
      case 'incPhys':
        items.push(`+${val}% Phys`);
        break;
      case 'hybridPhys':
        items.push(`+${val}% Hybrid Phys`);
        break;
      case 'flatFire':
        items.push(`+${val} Avg Fire`);
        break;
      case 'flatCold':
        items.push(`+${val} Avg Cold`);
        break;
      case 'flatLight':
        items.push(`+${val} Avg Light`);
        break;
      case 'incAS':
        if (curve.S === 1) items.push(`+${val}% AS`);
        break;
    }
  }
  return items;
}

function getCurveBaseZeroValue(curve: HolisticStatCurveParams): number {
  if (curve.kind === 'defence') {
    return Math.floor(curve.baseVal * 1.2);
  }
  if (curve.mode === 'edps') return 0;
  return curve.basePhysAvg * 1.2 * curve.baseAPS;
}

function getCurveMaxTier(curve: HolisticStatCurveParams): number {
  let maxT = 1;
  for (const mc of curve.modCurves) {
    if (mc.steps.length > maxT) maxT = mc.steps.length;
  }
  return maxT;
}

function solveCombinedCurvesTier(
  entries: Array<{ targetValue: number; curve: HolisticStatCurveParams }>
): {
  isAtOrBelowBase: boolean;
  tier: number | null;
  label: string;
  tooltip: string;
} {
  if (entries.length === 0) {
    return { isAtOrBelowBase: true, tier: null, label: '', tooltip: '' };
  }

  const solvedList = entries.map(({ targetValue, curve }) => {
    const maxTier = getCurveMaxTier(curve);
    const baseZeroValue = getCurveBaseZeroValue(curve);
    return {
      curve,
      solved: solveContinuousTier({
        targetValue,
        maxTier,
        evalAtTier: (t) => evalCurveAtTier(curve, t),
        baseZeroValue,
      }),
    };
  });

  if (solvedList.every((item) => item.solved.isAtOrBelowBase)) {
    return {
      isAtOrBelowBase: true,
      tier: null,
      label: '≤ white base',
      tooltip: 'Target is at or below the 20% Quality white base (no local affixes required).',
    };
  }

  const maxTierOverall = Math.max(...solvedList.map((item) => item.solved.maxTier));
  const activeSolved = solvedList.filter((item) => !item.solved.isAtOrBelowBase && item.solved.tier !== null);
  const allBelowLowest = activeSolved.length > 0 && activeSolved.every((item) => item.solved.belowLowestTier);
  const avgU =
    activeSolved.length > 0
      ? activeSolved.reduce((acc, item) => acc + (item.solved.tier ?? maxTierOverall), 0) /
        activeSolved.length
      : maxTierOverall;

  const label = formatAverageTier(avgU, maxTierOverall, {
    belowLowestTier: allBelowLowest,
  });

  const tierHeading = allBelowLowest
    ? `> T${maxTierOverall}`
    : formatTierDescriptor(avgU, maxTierOverall);

  let tooltip = '';
  if (solvedList.length === 1) {
    const parts = formatCurveModRollList(solvedList[0].curve, avgU);
    tooltip = parts.length > 0 ? `At ${tierHeading}: ${parts.join(' · ')}` : `At ${tierHeading}`;
  } else {
    const lines = [`At ${tierHeading}:`];
    for (const item of solvedList) {
      const parts = formatCurveModRollList(item.curve, avgU);
      const prefix =
        item.curve.kind === 'defence'
          ? getDefenseStatShortLabel(item.curve.stat)
          : getHolisticModeShortLabel(item.curve.mode);
      if (parts.length > 0) {
        lines.push(`${prefix}: ${parts.join(' · ')}`);
      }
    }
    tooltip = lines.join('\n');
  }

  return {
    isAtOrBelowBase: false,
    tier: avgU,
    label,
    tooltip,
  };
}

/**
 * Benchmarks a pasted item's normalized 20%-Quality, 0-Rune stats against an active
 * `HolisticCalculationResult`, returning `% of Max Ceiling`, continuous average tier
 * (`≈ T2 (high, 78%)` / `≈ T1 (high, 100%)`), and per-stat / overall Pass/Fail status.
 */
export function evaluateItemAgainstHolisticResult(params: {
  holisticResult: HolisticCalculationResult;
  itemValues: Partial<Record<'ar' | 'ev' | 'es' | 'pdps' | 'edps' | 'dps', number>>;
}): HolisticItemBenchmark | null {
  const { holisticResult, itemValues } = params;
  if (
    !holisticResult.isActive ||
    !holisticResult.kind ||
    holisticResult.mode === 'off' ||
    holisticResult.stats.length === 0
  ) {
    return null;
  }

  const statBenchmarks: HolisticItemStatBenchmark[] = [];
  const rollRatios: Array<{ isAtOrBelowBase: boolean; ratio: number }> = [];
  const curveEntries: Array<{ targetValue: number; curve: HolisticStatCurveParams }> = [];

  for (const st of holisticResult.stats) {
    const rawVal = itemValues[st.key] ?? 0;
    const itemVal = Math.max(0, Math.round(rawVal));
    const ceilingPct =
      st.maxCeiling > 0 ? Math.round((itemVal / st.maxCeiling) * 1000) / 10 : 0;
    const passed = st.targetFloor <= 0 ? true : itemVal >= st.targetFloor;

    statBenchmarks.push({
      key: st.key,
      shortLabel: st.shortLabel,
      itemNormalizedValue: itemVal,
      maxCeiling: st.maxCeiling,
      targetFloor: st.targetFloor,
      ceilingPct,
      passed,
    });

    if (st.curveParams) {
      const rq = solveRollQualityRatio(itemVal, (r) => evalCurveAtScale(st.curveParams!, r));
      rollRatios.push(rq);
      curveEntries.push({ targetValue: itemVal, curve: st.curveParams });
    }
  }

  const overallCeilingPct =
    statBenchmarks.length > 0
      ? Math.round(
          (statBenchmarks.reduce((acc, s) => acc + s.ceilingPct, 0) / statBenchmarks.length) * 10
        ) / 10
      : 0;

  let rollQualityPct: number | null = null;
  let rollQualityLabel = '';
  let rollQualityTier: number | null = null;
  let rollQualityTooltip = '';

  if (curveEntries.length > 0) {
    const tierSolved = solveCombinedCurvesTier(curveEntries);
    rollQualityLabel = tierSolved.label;
    rollQualityTier = tierSolved.tier;
    rollQualityTooltip = tierSolved.tooltip;

    const allBase = tierSolved.isAtOrBelowBase || rollRatios.every((r) => r.isAtOrBelowBase);
    if (!allBase && rollRatios.length > 0) {
      const avgRatio =
        rollRatios.reduce((acc, r) => acc + r.ratio, 0) / rollRatios.length;
      rollQualityPct = Math.round(avgRatio * 100);
    }
  }

  const passed = statBenchmarks.every((s) => s.passed);

  return {
    kind: holisticResult.kind,
    mode: holisticResult.mode,
    modeLabel: getHolisticModeLabel(holisticResult.mode),
    referenceBaseName: holisticResult.referenceBaseName,
    stats: statBenchmarks,
    overallCeilingPct,
    rollQualityLabel,
    rollQualityTier,
    rollQualityTooltip,
    rollQualityPct,
    passed,
  };
}
