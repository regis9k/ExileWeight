import {
  POE2_CATEGORIES,
  getDefenseSubtypeShortLabel,
  hasEquipmentSpiritFilter,
  isArmourDefenseCategory,
  isAttackWeaponCategory,
  isSocketableCategory,
  resolveTradeCategorySlug,
} from '../data/categories';
import {
  AffixType,
  BaseItemDefences,
  BaseItemEntry,
  BaseItemRequirements,
  BaseItemWeaponStats,
  BaseStatRange,
  BaseTypeDebugSample,
  DatabaseSourceTimestamps,
  DefenseSubtype,
  DiscoveredCategoryDiagnostic,
  EssenceSourceMode,
  ItemCategoryGroup,
  ItemCategoryMeta,
  ManualStatMappings,
  ModDatabase,
  ModDefinition,
  ModPoolType,
  ModTier,
  Pob2SkippedModEntry,
  Pob2UniquesDiagnostics,
  Pob2UnresolvedModEntry,
  RepoeFilesDiagnostics,
  StrippedBaseDebugSample,
  StrippedBasesDiagnostics,
  TradeCategoryOption,
  TradeStatEntry,
  UniqueItemRecord,
} from '../types/poe2';
import { RepoeEssenceEntry, RepoeTranslationEntry } from './repoeFetcher';
import {
  buildStatLookupIndex,
  cleanPoe2Markup,
  matchModToTradeStat,
  normalizeStatTemplate,
  stripLocalSuffix,
} from './statMatcher';
import { countCorruptedUniqueBaseTypes, parseAllPob2UniquesFiles } from './uniqueParser';

export const CURRENT_REPOE_SCHEMA_VERSION = 17;

type RepoePropValue = number | { min?: number; max?: number };

export interface RepoeBaseItem {
  name?: string;
  item_class?: string;
  tags?: string[];
  domain?: string;
  release_state?: string;
  drop_level?: number;
  drop_weight?: number;
  is_unique_only?: boolean;
  inherits_from?: string;
  implicits?: string[];
  skills_granted?: string[];
  grants_buff?: {
    id?: string;
    stats?: Record<string, number>;
  } | null;
  requirements?: {
    level?: number;
    lvl?: number;
    strength?: number;
    str?: number;
    dexterity?: number;
    dex?: number;
    intelligence?: number;
    int?: number;
  } | null;
  properties?: {
    armour?: RepoePropValue;
    ar?: RepoePropValue;
    evasion?: RepoePropValue;
    ev?: RepoePropValue;
    energy_shield?: RepoePropValue;
    es?: RepoePropValue;
    spirit?: RepoePropValue;
    min_spirit?: RepoePropValue;
    base_spirit?: RepoePropValue;
    physical_damage_min?: number;
    physical_damage_max?: number;
    fire_damage_min?: number;
    fire_damage_max?: number;
    cold_damage_min?: number;
    cold_damage_max?: number;
    lightning_damage_min?: number;
    lightning_damage_max?: number;
    chaos_damage_min?: number;
    chaos_damage_max?: number;
    attack_time?: number;
    critical_strike_chance?: number;
    range?: number;
    reload_time?: number;
    block?: number;
    movement_speed?: number;
    [key: string]: unknown;
  } | null;
}

interface RepoeModStat {
  id: string;
  min: number;
  max: number;
}

interface RepoeSpawnWeight {
  tag: string;
  weight: number;
}

export interface RepoeMod {
  name?: string;
  domain?: string;
  generation_type?: string;
  groups?: string[];
  group?: string;
  required_level?: number;
  stats?: RepoeModStat[];
  grants_effects?: Array<{
    id?: string;
    granted_effect_id?: string;
    level?: number;
  }>;
  spawn_weights?: RepoeSpawnWeight[];
  generation_weights?: RepoeSpawnWeight[];
  implicit_tags?: string[];
  adds_tags?: string[];
  is_essence_only?: boolean;
  type?: string;
  /** Pre-rendered in-game English mod text shipped directly in RePoE Patch 1.0+ `mods.min.json` */
  text?: string;
}

interface TranslationCondition {
  min?: number;
  max?: number;
  negated?: boolean;
}

interface CompiledEnglishVariant {
  template: string;
  lines: string[];
  conditions: TranslationCondition[];
  indexHandlers: string[][];
}

const ITEM_CLASS_TO_CATEGORY: Record<string, string> = {
  Glove: 'armour.gloves',
  Gloves: 'armour.gloves',
  Helmet: 'armour.helmet',
  Helmets: 'armour.helmet',
  'Body Armour': 'armour.chest',
  'Body Armours': 'armour.chest',
  Boot: 'armour.boots',
  Boots: 'armour.boots',
  Shield: 'armour.shield',
  Shields: 'armour.shield',
  Foci: 'armour.focus',
  Focus: 'armour.focus',
  Buckler: 'armour.buckler',
  Bucklers: 'armour.buckler',
  Quiver: 'armour.quiver',
  Quivers: 'armour.quiver',
  Amulet: 'accessory.amulet',
  Amulets: 'accessory.amulet',
  Ring: 'accessory.ring',
  Rings: 'accessory.ring',
  Belt: 'accessory.belt',
  Belts: 'accessory.belt',
  Jewel: 'jewel.standard',
  Jewels: 'jewel.standard',
  UtilityFlask: 'flask.charm',
  'Utility Flask': 'flask.charm',
  'Utility Flasks': 'flask.charm',
  Charm: 'flask.charm',
  Charms: 'flask.charm',
  LifeFlask: 'flask.life',
  'Life Flask': 'flask.life',
  'Life Flasks': 'flask.life',
  ManaFlask: 'flask.mana',
  'Mana Flask': 'flask.mana',
  'Mana Flasks': 'flask.mana',
  Map: 'map.waystone',
  Maps: 'map.waystone',
  Waystone: 'map.waystone',
  Waystones: 'map.waystone',
  TowerAugmentation: 'map.tablet',
  'Tower Augmentation': 'map.tablet',
  Tablet: 'map.tablet',
  Tablets: 'map.tablet',
  'Precursor Tablet': 'map.tablet',
  'Precursor Tablets': 'map.tablet',
  Relic: 'sanctum.relic',
  Relics: 'sanctum.relic',
  Bow: 'weapon.bow',
  Bows: 'weapon.bow',
  Crossbow: 'weapon.crossbow',
  Crossbows: 'weapon.crossbow',
  Quarterstaff: 'weapon.warstaff',
  Quarterstaves: 'weapon.warstaff',
  Warstaff: 'weapon.warstaff',
  Warstaves: 'weapon.warstaff',
  Spear: 'weapon.spear',
  Spears: 'weapon.spear',
  'One Hand Mace': 'weapon.onemace',
  'One Hand Maces': 'weapon.onemace',
  'Two Hand Mace': 'weapon.twomace',
  'Two Hand Maces': 'weapon.twomace',
  Wand: 'weapon.wand',
  Wands: 'weapon.wand',
  Staff: 'weapon.staff',
  Staves: 'weapon.staff',
  Sceptre: 'weapon.sceptre',
  Sceptres: 'weapon.sceptre',
  Flail: 'weapon.flail',
  Flails: 'weapon.flail',
  'One Hand Sword': 'weapon.onesword',
  'One Hand Swords': 'weapon.onesword',
  'Two Hand Sword': 'weapon.twosword',
  'Two Hand Swords': 'weapon.twosword',
  'One Hand Axe': 'weapon.oneaxe',
  'One Hand Axes': 'weapon.oneaxe',
  'Two Hand Axe': 'weapon.twoaxe',
  'Two Hand Axes': 'weapon.twoaxe',
  Dagger: 'weapon.dagger',
  Daggers: 'weapon.dagger',
  Claw: 'weapon.claw',
  Claws: 'weapon.claw',
  Talisman: 'weapon.talisman',
  Talismans: 'weapon.talisman',
};

const NORMALIZED_CLASS_TO_CATEGORY: Record<string, string> = {
  glove: 'armour.gloves',
  gloves: 'armour.gloves',
  helmet: 'armour.helmet',
  helmets: 'armour.helmet',
  'body armour': 'armour.chest',
  'body armours': 'armour.chest',
  chest: 'armour.chest',
  boot: 'armour.boots',
  boots: 'armour.boots',
  shield: 'armour.shield',
  shields: 'armour.shield',
  focus: 'armour.focus',
  foci: 'armour.focus',
  buckler: 'armour.buckler',
  bucklers: 'armour.buckler',
  quiver: 'armour.quiver',
  quivers: 'armour.quiver',
  amulet: 'accessory.amulet',
  amulets: 'accessory.amulet',
  ring: 'accessory.ring',
  rings: 'accessory.ring',
  belt: 'accessory.belt',
  belts: 'accessory.belt',
  jewel: 'jewel.standard',
  jewels: 'jewel.standard',
  'time lost jewel': 'jewel.timelost',
  'time-lost jewel': 'jewel.timelost',
  utilityflask: 'flask.charm',
  'utility flask': 'flask.charm',
  'utility flasks': 'flask.charm',
  charm: 'flask.charm',
  charms: 'flask.charm',
  lifeflask: 'flask.life',
  'life flask': 'flask.life',
  'life flasks': 'flask.life',
  manaflask: 'flask.mana',
  'mana flask': 'flask.mana',
  'mana flasks': 'flask.mana',
  map: 'map.waystone',
  maps: 'map.waystone',
  waystone: 'map.waystone',
  waystones: 'map.waystone',
  toweraugmentation: 'map.tablet',
  'tower augmentation': 'map.tablet',
  tablet: 'map.tablet',
  tablets: 'map.tablet',
  'precursor tablet': 'map.tablet',
  'precursor tablets': 'map.tablet',
  relic: 'sanctum.relic',
  relics: 'sanctum.relic',
  'sanctum relic': 'sanctum.relic',
  'sanctum relics': 'sanctum.relic',
  bow: 'weapon.bow',
  bows: 'weapon.bow',
  crossbow: 'weapon.crossbow',
  crossbows: 'weapon.crossbow',
  quarterstaff: 'weapon.warstaff',
  quarterstaves: 'weapon.warstaff',
  warstaff: 'weapon.warstaff',
  warstaves: 'weapon.warstaff',
  spear: 'weapon.spear',
  spears: 'weapon.spear',
  'one hand mace': 'weapon.onemace',
  'one hand maces': 'weapon.onemace',
  'one handed mace': 'weapon.onemace',
  'one handed maces': 'weapon.onemace',
  '1h mace': 'weapon.onemace',
  'two hand mace': 'weapon.twomace',
  'two hand maces': 'weapon.twomace',
  'two handed mace': 'weapon.twomace',
  'two handed maces': 'weapon.twomace',
  '2h mace': 'weapon.twomace',
  wand: 'weapon.wand',
  wands: 'weapon.wand',
  staff: 'weapon.staff',
  staves: 'weapon.staff',
  sceptre: 'weapon.sceptre',
  sceptres: 'weapon.sceptre',
  flail: 'weapon.flail',
  flails: 'weapon.flail',
  'one hand sword': 'weapon.onesword',
  'one hand swords': 'weapon.onesword',
  'one handed sword': 'weapon.onesword',
  'one handed swords': 'weapon.onesword',
  '1h sword': 'weapon.onesword',
  'two hand sword': 'weapon.twosword',
  'two hand swords': 'weapon.twosword',
  'two handed sword': 'weapon.twosword',
  'two handed swords': 'weapon.twosword',
  '2h sword': 'weapon.twosword',
  'one hand axe': 'weapon.oneaxe',
  'one hand axes': 'weapon.oneaxe',
  'one handed axe': 'weapon.oneaxe',
  'one handed axes': 'weapon.oneaxe',
  '1h axe': 'weapon.oneaxe',
  'two hand axe': 'weapon.twoaxe',
  'two hand axes': 'weapon.twoaxe',
  'two handed axe': 'weapon.twoaxe',
  'two handed axes': 'weapon.twoaxe',
  '2h axe': 'weapon.twoaxe',
  dagger: 'weapon.dagger',
  daggers: 'weapon.dagger',
  claw: 'weapon.claw',
  claws: 'weapon.claw',
  talisman: 'weapon.talisman',
  talismans: 'weapon.talisman',
};

const CATEGORY_ID_SET = new Set(POE2_CATEGORIES.map((c) => c.id));

const VALID_DOMAINS = new Set([
  'item',
  'jewel',
  'misc',
  'flask',
  'area',
  'tablet',
  'sanctum_relic',
  'desecrated',
  'crafted',
  'unveiled',
  'abyss',
  'corrupted',
  'essence',
]);

/**
 * Internal Waystone header-scaling / ground-visual stats attached alongside every
 * RePoE `area` / Waystone mod that feed the Waystone's top properties (Drop %, Rarity %,
 * Pack Size %) rather than separate tradeable explicit mod lines.
 */
const WAYSTONE_INTERNAL_STAT_RE =
  /_final_from_map$|^dummy_stat_display_nothing$|^ground_.*_art_variation$|^map_ground_effect_(?:patches_per_100_tiles|radius)$|^map_abyss_tower_augment_quantity_|^map_ground_.*(?:mana_degeneration|base_[a-z_]+_damage)(?:_to_deal)?_per_minute$/i;

/**
 * Safety-net descriptions for core PoE 2 local weapon/armour stats in case a custom RePoE mirror
 * omits `advanced_mod_stat_descriptions.min.json`.
 */
const BUILTIN_STAT_FALLBACKS: Record<
  string,
  { positive: string; negative?: string; negateOnNegative?: boolean }
> = {
  'local_physical_damage_+%': { positive: '#% increased Physical Damage' },
  'local_attack_speed_+%': { positive: '#% increased Attack Speed' },
  local_accuracy_rating: { positive: '+# to Accuracy Rating' },
  'local_critical_strike_chance_+%': { positive: '#% increased Critical Hit Chance' },
  'local_critical_strike_chance': { positive: '+#% to Critical Hit Chance' },
  'local_attribute_requirements_+%': {
    positive: '#% increased Attribute Requirements',
    negative: '#% reduced Attribute Requirements',
    negateOnNegative: true,
  },
  local_base_physical_damage_reduction_rating: { positive: '+# to Armour' },
  'local_physical_damage_reduction_rating_+%': { positive: '#% increased Armour' },
  local_base_evasion_rating: { positive: '+# to Evasion Rating' },
  'local_evasion_rating_+%': { positive: '#% increased Evasion Rating' },
  local_energy_shield: { positive: '+# to maximum Energy Shield' },
  'local_energy_shield_+%': { positive: '#% increased Energy Shield' },
};

/**
 * Non-equipment RePoE `item_class` patterns excluded from gear category discovery
 * (currency, maps, waystones, tablets, gems, runes, soul cores, omens, catalysts, quest items, etc.).
 */
const NON_EQUIPPABLE_ITEM_CLASS_RE =
  /^(?:stackable\s+currency|currency|socketable|rune|soul\s*core|idol|omen|catalyst|essence|fossil|resonator|oil|delirium|incubator|scarab|splinter|breachstone|emblem|fragment|map\s*fragments?|maps?|waystones?|tablets?|precursor\s*tablets?|quest\s*items?|gems?|active\s*skill\s*gems?|support\s*skill\s*gems?|meta\s*skill\s*gems?|spirit\s*gems?|skill\s*gems?|support\s*gems?|divination\s*cards?|microtransactions?|hideout\s*doodads?|expedition\s*logbooks?|logbooks?|inscribed\s*ultimatums?|ultimatum|trial\s*coins?|barya|djinn\s*barya|relics?|sanctum|vault\s*keys?|keys?|heist|contracts?|blueprints?|trinkets?|corpses?|tinctures?|grafts?|memories?|misc\s*map\s*items?|pinnacle\s*keys?|uncut\s*.*gems?|life\s*flasks?|mana\s*flasks?|hybrid\s*flasks?|utility\s*flasks?|flasks?|charms?|abyss\s*jewels?|fishing\s*rods?|unarmed|hidden\s*items?|hiddenitem|dummy\s*items?|debug\s*items?|instance\s*local\s*items?|gold|coins?)$/i;

const NON_EQUIPPABLE_ITEM_CLASS_SUBSTRING_RE =
  /(?:currency|quest|waystone|tablet|logbook|ultimatum|barya|gem|rune|soul\s*core|omen|catalyst|fragment|splinter|breachstone|scarab|divination|microtransaction|hideout|flask|charm|abyss\s*jewel|relic|pinnacle|vault\s*key|map\s*item|hidden\s*item|hiddenitem|dummy\s*item|debug\s*item|instance\s*local)/i;

const TIMELOST_JEWEL_TAG_SET = new Set([
  'radius_jewel',
  'time_lost_jewel',
  'timelost_jewel',
  'time_lost',
]);

/**
 * Determines whether a RePoE Jewel base item belongs to `jewel.timelost` (`Time-Lost Ruby`,
 * `Time-Lost Emerald`, `Time-Lost Sapphire`, etc.) rather than standard `jewel.standard`.
 */
export function isTimeLostJewelRepoeBase(
  baseId: string,
  item: Pick<RepoeBaseItem, 'name' | 'tags' | 'inherits_from'>
): boolean {
  const name = typeof item.name === 'string' ? item.name.trim() : '';
  if (/^time[-\s]?lost\b/i.test(name)) return true;
  if (Array.isArray(item.tags)) {
    for (const tag of item.tags) {
      const lower = tag.toLowerCase();
      if (TIMELOST_JEWEL_TAG_SET.has(lower) || lower.includes('time_lost') || lower.includes('timelost')) {
        return true;
      }
    }
  }
  if (typeof baseId === 'string' && /time_?lost/i.test(baseId)) return true;
  if (typeof item.inherits_from === 'string' && /time_?lost/i.test(item.inherits_from)) return true;
  return false;
}

/**
 * Resolves a RePoE base item's exact ExileWeight category ID, cleanly splitting `item_class === "Jewel"`
 * into `jewel.standard` vs `jewel.timelost`.
 */
export function resolveRepoeBaseCategoryId(
  baseId: string,
  item: RepoeBaseItem,
  itemClassToCategoryId?: Map<string, string>,
  normalizedClassToCategoryId?: Map<string, string>
): string | undefined {
  if (!item || typeof item.item_class !== 'string') return undefined;
  const rawClass = item.item_class.trim();
  if (!rawClass) return undefined;
  const normalizedClass = rawClass.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const baseCat =
    itemClassToCategoryId?.get(rawClass) ??
    ITEM_CLASS_TO_CATEGORY[rawClass] ??
    normalizedClassToCategoryId?.get(normalizedClass) ??
    NORMALIZED_CLASS_TO_CATEGORY[normalizedClass];

  if (baseCat === 'jewel.standard' || baseCat === 'jewel.timelost') {
    return isTimeLostJewelRepoeBase(baseId, item) ? 'jewel.timelost' : 'jewel.standard';
  }
  return baseCat;
}

export function isExcludedNonEquippableItemClass(itemClass: string): boolean {
  const trimmed = itemClass.trim();
  if (!trimmed) return true;
  if (ITEM_CLASS_TO_CATEGORY[trimmed]) return false;
  const normalized = trimmed.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (NORMALIZED_CLASS_TO_CATEGORY[normalized]) return false;
  return (
    NON_EQUIPPABLE_ITEM_CLASS_RE.test(normalized) ||
    NON_EQUIPPABLE_ITEM_CLASS_SUBSTRING_RE.test(normalized)
  );
}

function normalizeDynamicClassSlug(itemClass: string): string {
  return itemClass
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function formatDynamicCategoryLabel(itemClass: string): string {
  const cleaned = itemClass
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ');
  return cleaned
    .split(' ')
    .map((word) => (word ? word.charAt(0).toUpperCase() + word.slice(1) : ''))
    .join(' ');
}

export interface DiscoveredCategoriesResult {
  categories: ItemCategoryMeta[];
  itemClassToCategoryId: Map<string, string>;
  normalizedClassToCategoryId: Map<string, string>;
}

/**
 * Dynamically discovers ALL equippable gear categories from RePoE `base_items.min.json`
 * (including any brand-new Patch 1.0 classes such as Traps, Daggers, Swords, Axes, Flails, Claws),
 * auto-derives their capability flags (`hasArmourDefense`, `hasWeaponDamage`, `hasSpirit`, `hasSockets`,
 * `hasDefenseSubtypes`) directly from indexed base item properties, and resolves each category's
 * live PoE 2 Trade API `type_filters.category.option` slug.
 */
export function discoverCategoriesFromBaseItems(
  baseItems: Record<string, RepoeBaseItem>,
  tradeCategories?: TradeCategoryOption[]
): DiscoveredCategoriesResult {
  const itemClassToCategoryId = new Map<string, string>(Object.entries(ITEM_CLASS_TO_CATEGORY));
  const normalizedClassToCategoryId = new Map<string, string>(
    Object.entries(NORMALIZED_CLASS_TO_CATEGORY)
  );

  // Clone built-in categories so static constants are never mutated
  const categoryById = new Map<string, ItemCategoryMeta>();
  const orderedIds: string[] = [];
  for (const cat of POE2_CATEGORIES) {
    const cloned: ItemCategoryMeta = {
      ...cat,
      defaultTags: [...cat.defaultTags],
      tradeCategorySlug: resolveTradeCategorySlug(cat, tradeCategories),
      isDynamic: false,
    };
    categoryById.set(cloned.id, cloned);
    orderedIds.push(cloned.id);
  }

  interface CapabilityStats {
    rawClasses: Set<string>;
    baseCount: number;
    hasArmourProp: boolean;
    hasWeaponDamageProp: boolean;
    hasSpiritProp: boolean;
    hasSocketPropOrTag: boolean;
    hasWeaponTag: boolean;
    hasArmourTag: boolean;
    hasAccessoryTag: boolean;
    defenseSubtypes: Set<Exclude<DefenseSubtype, 'all'>>;
    tagFreq: Map<string, number>;
  }

  const statsByCatId = new Map<string, CapabilityStats>();
  const getOrInitStats = (catId: string): CapabilityStats => {
    let s = statsByCatId.get(catId);
    if (!s) {
      s = {
        rawClasses: new Set(),
        baseCount: 0,
        hasArmourProp: false,
        hasWeaponDamageProp: false,
        hasSpiritProp: false,
        hasSocketPropOrTag: false,
        hasWeaponTag: false,
        hasArmourTag: false,
        hasAccessoryTag: false,
        defenseSubtypes: new Set(),
        tagFreq: new Map(),
      };
      statsByCatId.set(catId, s);
    }
    return s;
  };

  if (baseItems && typeof baseItems === 'object') {
    for (const [baseId, item] of Object.entries(baseItems)) {
      if (!item || typeof item.item_class !== 'string') continue;
      const rawClass = item.item_class.trim();
      if (!rawClass) continue;

      const droppable = checkNormalRareDroppableRepoeBase(baseId, item);
      if (!droppable.ok) continue;

      const normalizedClass = rawClass.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
      let catId = resolveRepoeBaseCategoryId(
        baseId,
        item,
        itemClassToCategoryId,
        normalizedClassToCategoryId
      );

      if (!catId) {
        if (isExcludedNonEquippableItemClass(rawClass)) continue;

        const tags = Array.isArray(item.tags) ? item.tags.map((t) => t.toLowerCase()) : [];
        const props = item.properties;
        const ar = readRepoePropNumber(props?.armour ?? props?.ar);
        const ev = readRepoePropNumber(props?.evasion ?? props?.ev);
        const es = readRepoePropNumber(props?.energy_shield ?? props?.es);
        const hasDef = ar > 0 || ev > 0 || es > 0 || tags.includes('armour');
        const hasPhys =
          readRepoePropNumber(props?.physical_damage_min) > 0 ||
          readRepoePropNumber(props?.physical_damage_max) > 0;
        const hasAtkTime =
          typeof props?.attack_time === 'number' &&
          Number.isFinite(props.attack_time) &&
          props.attack_time > 0;
        const looksWeapon =
          hasPhys ||
          hasAtkTime ||
          tags.includes('weapon') ||
          tags.includes('one_hand_weapon') ||
          tags.includes('two_hand_weapon') ||
          tags.includes('trap') ||
          /\btrap\b/i.test(rawClass);
        const looksAccessory =
          tags.includes('ring') ||
          tags.includes('amulet') ||
          tags.includes('belt') ||
          tags.includes('accessory');

        const liveSlug = resolveTradeCategorySlug(rawClass, tradeCategories);
        const hasDottedSlug = liveSlug.includes('.');
        const slugTail = normalizeDynamicClassSlug(rawClass);
        const looksOffhand =
          tags.includes('shield') ||
          tags.includes('buckler') ||
          tags.includes('focus') ||
          tags.includes('quiver') ||
          /shield|targe|buckler|quiver|focus/i.test(rawClass);
        const inferredGroup: ItemCategoryGroup = looksOffhand
          ? 'offhand'
          : hasDef
            ? 'armour'
            : looksWeapon
              ? 'weapon'
              : looksAccessory
                ? 'jewellery'
                : 'other';

        const derivedDynamicId = `${
          inferredGroup === 'armour' || inferredGroup === 'offhand'
            ? 'armour'
            : inferredGroup === 'weapon'
              ? 'weapon'
              : inferredGroup === 'jewellery'
                ? 'accessory'
                : 'other'
        }.${slugTail}`;

        // Avoid collapsing distinct subclasses (e.g. TowerShield / Targe / CrestShield) into an already-registered
        // built-in category ID like `armour.shield`; keep their own category ID while still resolving `tradeCategorySlug` to `liveSlug`.
        const candidateId =
          hasDottedSlug && !categoryById.has(liveSlug) ? liveSlug : derivedDynamicId;

        catId = candidateId;
        itemClassToCategoryId.set(rawClass, catId);
        normalizedClassToCategoryId.set(normalizedClass, catId);

        if (!categoryById.has(catId)) {
          const newCat: ItemCategoryMeta = {
            id: catId,
            label: formatDynamicCategoryLabel(rawClass),
            group: inferredGroup,
            hasDefenseSubtypes: false,
            isWeapon: inferredGroup === 'weapon',
            defaultTags: Array.from(new Set([...tags, 'default'])),
            itemClass: rawClass,
            tradeCategorySlug: hasDottedSlug ? liveSlug : catId,
            isDynamic: true,
          };
          categoryById.set(catId, newCat);
          orderedIds.push(catId);
        }
      } else if (catId !== 'jewel.timelost') {
        // Also record exact raw item_class for fast O(1) lookup later (keep Jewel -> jewel.standard as default)
        itemClassToCategoryId.set(rawClass, catId);
      }

      const st = getOrInitStats(catId);
      st.rawClasses.add(rawClass);
      st.baseCount += 1;

      const props = item.properties;
      const ar = readRepoePropNumber(props?.armour ?? props?.ar);
      const ev = readRepoePropNumber(props?.evasion ?? props?.ev);
      const es = readRepoePropNumber(props?.energy_shield ?? props?.es);
      if (ar > 0 || ev > 0 || es > 0) {
        st.hasArmourProp = true;
      }

      const physMin = readRepoePropNumber(props?.physical_damage_min);
      const physMax = readRepoePropNumber(props?.physical_damage_max);
      const atkTime =
        typeof props?.attack_time === 'number' && Number.isFinite(props.attack_time)
          ? props.attack_time
          : 0;
      if (physMin > 0 || (physMax > 0 && atkTime > 0)) {
        st.hasWeaponDamageProp = true;
      }

      if (extractSpiritFromProperties(props) > 0) {
        st.hasSpiritProp = true;
      }

      const tags = Array.isArray(item.tags) ? item.tags : [];
      for (const t of tags) {
        const lt = t.toLowerCase();
        st.tagFreq.set(lt, (st.tagFreq.get(lt) ?? 0) + 1);
        if (lt === 'weapon' || lt === 'one_hand_weapon' || lt === 'two_hand_weapon') {
          st.hasWeaponTag = true;
        }
        if (lt === 'armour' || lt === 'shield') {
          st.hasArmourTag = true;
        }
        if (lt === 'ring' || lt === 'amulet' || lt === 'belt' || lt === 'accessory') {
          st.hasAccessoryTag = true;
        }
        if (
          lt === 'weapon' ||
          lt === 'armour' ||
          lt === 'shield' ||
          lt === 'focus' ||
          lt === 'buckler' ||
          lt === 'one_hand_weapon' ||
          lt === 'two_hand_weapon' ||
          lt === 'socketable_equipment'
        ) {
          st.hasSocketPropOrTag = true;
        }
      }

      const exactDef = detectExactDefenseSubtypeFromTags(tags);
      if (exactDef) {
        st.defenseSubtypes.add(exactDef);
      }

      if (
        props &&
        typeof props === 'object' &&
        (typeof (props as Record<string, unknown>).sockets === 'number' ||
          typeof (props as Record<string, unknown>).rune_sockets === 'number' ||
          typeof (props as Record<string, unknown>).max_sockets === 'number')
      ) {
        st.hasSocketPropOrTag = true;
      }
    }
  }

  // Finalize auto-derived capabilities for every discovered category with bases
  const categories: ItemCategoryMeta[] = [];
  for (const id of orderedIds) {
    const cat = categoryById.get(id)!;
    const st = statsByCatId.get(id);

    if (st && st.baseCount > 0) {
      const firstRawClass = Array.from(st.rawClasses)[0];
      if (!cat.itemClass && firstRawClass) {
        cat.itemClass = firstRawClass;
      }

      const derivedHasArmour = cat.isDynamic
        ? st.hasArmourProp
        : st.hasArmourProp || isArmourDefenseCategory(cat);
      const derivedHasWeaponDamage = cat.isDynamic
        ? st.hasWeaponDamageProp
        : st.hasWeaponDamageProp || (cat.isWeapon && st.baseCount > 0 && isAttackWeaponCategory(cat) && !st.hasSpiritProp && cat.id !== 'weapon.wand' && cat.id !== 'weapon.staff' && cat.id !== 'weapon.sceptre');

      // For built-in categories where actual RePoE properties exist (not minimal tag-only unit test fixtures),
      // let observed properties govern; for dynamic categories, strictly trust observed properties!
      const anyBaseHasProps = st.hasArmourProp || st.hasWeaponDamageProp || st.hasSpiritProp;

      if (cat.isDynamic) {
        cat.hasArmourDefense = st.hasArmourProp;
        cat.hasWeaponDamage = st.hasWeaponDamageProp;
        cat.hasDefenseSubtypes = st.hasArmourProp && st.defenseSubtypes.size >= 2;
        cat.isWeapon = st.hasWeaponDamageProp || st.hasWeaponTag || cat.group === 'weapon';
        cat.hasSpirit = st.hasSpiritProp || st.hasArmourProp;
        cat.hasSockets = st.hasSocketPropOrTag || st.hasArmourProp || st.hasWeaponDamageProp;
        if (st.hasArmourProp) {
          cat.group = 'armour';
        } else if (cat.isWeapon) {
          cat.group = 'weapon';
        } else if (st.hasAccessoryTag) {
          cat.group = 'jewellery';
        } else {
          cat.group = 'other';
        }
        // Keep shared tags (present in at least half of bases) for defaultTags
        const sharedTags: string[] = [];
        for (const [tag, count] of st.tagFreq.entries()) {
          if (count * 2 >= st.baseCount) sharedTags.push(tag);
        }
        cat.defaultTags = Array.from(new Set([...sharedTags, 'default']));
      } else if (anyBaseHasProps) {
        cat.hasArmourDefense = derivedHasArmour;
        cat.hasWeaponDamage = st.hasWeaponDamageProp;
        cat.hasSpirit = st.hasSpiritProp || derivedHasArmour || hasEquipmentSpiritFilter(cat);
        cat.hasSockets = isSocketableCategory(cat) || st.hasSocketPropOrTag;
      }

      cat.tradeCategorySlug = resolveTradeCategorySlug(cat, tradeCategories);
    }

    categories.push(cat);
  }

  return {
    categories,
    itemClassToCategoryId,
    normalizedClassToCategoryId,
  };
}

/**
 * Resolves a RePoE item_class or essences.min.json mods key (e.g. "Ring", "Body Armour", "one_hand_mace", "Trap")
 * to an internal PoE 2 category ID (checking both static aliases and dynamically discovered classes).
 */
export function resolveCategoryFromEssenceClass(
  itemClass: string,
  dynamicClassLookup?: {
    itemClassToCategoryId?: Map<string, string>;
    normalizedClassToCategoryId?: Map<string, string>;
    categories?: ItemCategoryMeta[];
  }
): string | null {
  if (!itemClass) return null;
  if (CATEGORY_ID_SET.has(itemClass)) return itemClass;
  if (dynamicClassLookup?.categories?.some((c) => c.id === itemClass)) return itemClass;
  if (dynamicClassLookup?.itemClassToCategoryId?.has(itemClass)) {
    return dynamicClassLookup.itemClassToCategoryId.get(itemClass)!;
  }
  if (ITEM_CLASS_TO_CATEGORY[itemClass]) return ITEM_CLASS_TO_CATEGORY[itemClass];
  const normalized = itemClass
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (dynamicClassLookup?.normalizedClassToCategoryId?.has(normalized)) {
    return dynamicClassLookup.normalizedClassToCategoryId.get(normalized)!;
  }
  if (NORMALIZED_CLASS_TO_CATEGORY[normalized]) {
    return NORMALIZED_CLASS_TO_CATEGORY[normalized];
  }
  if (dynamicClassLookup?.categories) {
    const singular = normalized.endsWith('s') && !normalized.endsWith('ss') ? normalized.slice(0, -1) : normalized;
    for (const cat of dynamicClassLookup.categories) {
      const catLabelNorm = cat.label.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
      const catClassNorm = (cat.itemClass ?? '').toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
      const catLabelSing = catLabelNorm.endsWith('s') && !catLabelNorm.endsWith('ss') ? catLabelNorm.slice(0, -1) : catLabelNorm;
      const catClassSing = catClassNorm.endsWith('s') && !catClassNorm.endsWith('ss') ? catClassNorm.slice(0, -1) : catClassNorm;
      if (
        normalized === catLabelNorm ||
        normalized === catClassNorm ||
        singular === catLabelSing ||
        (catClassSing && singular === catClassSing)
      ) {
        return cat.id;
      }
    }
  }
  return null;
}

/**
 * Rounds a scaled stat value cleanly to at most 2 decimal places (avoiding -0 and float artifacts).
 */
export function roundScaledValue(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round(value * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

/**
 * Applies a single RePoE stat_descriptions index_handler to a numeric value.
 */
export function applyIndexHandler(value: number, rawHandler: string): number {
  const h = rawHandler.trim().toLowerCase();
  if (!h) return value;

  if (h.startsWith('per_minute_to_per_second')) return value / 60;
  if (h === 'divide_by_one_hundred_and_negate') return value / -100;
  if (h.startsWith('divide_by_one_hundred')) return value / 100;
  if (h.startsWith('divide_by_ten') || h === 'deciseconds_to_seconds') return value / 10;
  if (
    h.startsWith('milliseconds_to_seconds') ||
    h.startsWith('divide_by_thousand') ||
    h.startsWith('divide_by_one_thousand')
  ) {
    return value / 1000;
  }
  if (h.startsWith('divide_by_twenty_then_double')) return value / 10;
  if (h.startsWith('divide_by_two')) return value / 2;
  if (h.startsWith('divide_by_four')) return value / 4;
  if (h.startsWith('divide_by_five')) return value / 5;
  if (h.startsWith('divide_by_six')) return value / 6;
  if (h.startsWith('divide_by_twelve')) return value / 12;
  if (h.startsWith('divide_by_fifteen')) return value / 15;
  if (h === 'negate') return value * -1;
  if (h === 'times_twenty') return value * 20;
  if (h === 'times_one_point_five') return value * 1.5;
  if (h === '30%_of_value') return value * 0.3;
  if (h === '60%_of_value') return value * 0.6;

  return value;
}

/**
 * Applies a stat's index_handlers array sequentially to [min, max],
 * ensures min <= max after negation, and rounds cleanly up to 2 decimal places.
 */
export function scaleStatRange(
  min: number,
  max: number,
  handlers?: string[]
): { min: number; max: number } {
  let scaledMin = min;
  let scaledMax = max;

  if (Array.isArray(handlers) && handlers.length > 0) {
    for (const handler of handlers) {
      scaledMin = applyIndexHandler(scaledMin, handler);
      scaledMax = applyIndexHandler(scaledMax, handler);
    }
  }

  const low = roundScaledValue(Math.min(scaledMin, scaledMax));
  const high = roundScaledValue(Math.max(scaledMin, scaledMax));
  return { min: low, max: high };
}

function normalizeIndexHandlers(raw?: Array<string[] | string>): string[][] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    if (Array.isArray(item)) return item.filter((x): x is string => typeof x === 'string');
    if (typeof item === 'string') return [item];
    return [];
  });
}

function compileEnglishVariant(
  rawEntry: NonNullable<RepoeTranslationEntry['English']>[number],
  numIds: number
): CompiledEnglishVariant | null {
  if (!rawEntry?.string) return null;

  let template = rawEntry.string;
  const formats = rawEntry.format ?? [];
  for (let i = 0; i < numIds; i++) {
    const fmt = formats[i] ?? '#';
    const hasPlus = fmt.includes('+');
    const hasPct = fmt.includes('%');
    const replacement = hasPct ? (hasPlus ? '+#%' : '#%') : hasPlus ? '+#' : '#';
    template = template.replace(new RegExp(`\\{${i}\\}`, 'g'), replacement);
  }

  // Preserve explicit line breaks for hybrid multi-stat descriptions before cleaning markup
  const rawLines = template
    .replace(/\{\d+\}/g, '#')
    .replace(/%%/g, '%')
    .split(/\r?\n/)
    .map((line) => cleanPoe2Markup(line))
    .filter(Boolean);

  if (rawLines.length === 0) return null;

  return {
    template: rawLines.join(' / '),
    lines: rawLines,
    conditions: Array.isArray(rawEntry.condition) ? rawEntry.condition : [],
    indexHandlers: normalizeIndexHandlers(rawEntry.index_handlers),
  };
}

/**
 * Checks whether a compiled English variant's condition array matches the given mod stat ranges.
 */
function variantMatchesStats(variant: CompiledEnglishVariant, stats: RepoeModStat[]): boolean {
  if (!variant.conditions || variant.conditions.length === 0) return true;
  for (let i = 0; i < Math.min(variant.conditions.length, stats.length); i++) {
    const cond = variant.conditions[i];
    if (!cond || (cond.min === undefined && cond.max === undefined)) continue;
    const s = stats[i];
    const lo = Math.min(s.min, s.max);
    const hi = Math.max(s.min, s.max);
    // Representative value inside the roll range (use hi for positive ranges, lo for negative ranges)
    const rep = hi < 0 ? hi : lo > 0 ? hi : hi !== 0 ? hi : lo;
    const withinMin = cond.min === undefined || rep >= cond.min;
    const withinMax = cond.max === undefined || rep <= cond.max;
    const matches = withinMin && withinMax;
    if (cond.negated ? matches : !matches) {
      return false;
    }
  }
  return true;
}

function selectBestVariant(
  variants: CompiledEnglishVariant[],
  stats: RepoeModStat[]
): CompiledEnglishVariant | null {
  if (!variants || variants.length === 0) return null;

  // 1. Exact condition match (preferring forms with `#` placeholder over fixed singular forms)
  const matching = variants.filter((v) => variantMatchesStats(v, stats));
  if (matching.length > 0) {
    const isSingularOnly = (v: CompiledEnglishVariant) =>
      v.conditions.some((c) => c.min === 1 && c.max === 1) && !v.template.includes('#');
    return (
      matching.find((v) => !isSingularOnly(v) && v.template.includes('#')) ??
      matching.find((v) => !isSingularOnly(v)) ??
      matching[0]
    );
  }

  // 2. Fallback based on sign of first stat
  const firstNeg = stats[0] && Math.max(stats[0].min, stats[0].max) < 0;
  if (firstNeg) {
    const negVariant = variants.find((v) =>
      v.conditions.some((c) => c.max !== undefined && c.max < 0)
    );
    if (negVariant) return negVariant;
  }

  return (
    variants.find(
      (v) =>
        !v.conditions.some((c) => c.max !== undefined && c.max < 0) && v.template.includes('#')
    ) ?? variants[0]
  );
}

/**
 * Builds a lookup map from RePoE stat ID combinations to ALL compiled English variants
 * (preserving positive, negative/negated, and multi-line forms across merged description files).
 */
function buildTranslationMap(
  statTranslations: RepoeTranslationEntry[]
): {
  byCombo: Map<string, CompiledEnglishVariant[]>;
  bySingle: Map<string, CompiledEnglishVariant[]>;
} {
  const byCombo = new Map<string, CompiledEnglishVariant[]>();
  const bySingle = new Map<string, CompiledEnglishVariant[]>();

  if (!Array.isArray(statTranslations)) {
    return { byCombo, bySingle };
  }

  for (const entry of statTranslations) {
    if (!entry?.ids || !Array.isArray(entry.English) || entry.English.length === 0) continue;

    const compiled: CompiledEnglishVariant[] = [];
    for (const eng of entry.English) {
      const v = compileEnglishVariant(eng, entry.ids.length);
      if (v) compiled.push(v);
    }
    if (compiled.length === 0) continue;

    const comboKey = entry.ids.join('|');
    if (!byCombo.has(comboKey)) {
      byCombo.set(comboKey, compiled);
    }
    if (entry.ids.length === 1 && !bySingle.has(entry.ids[0])) {
      bySingle.set(entry.ids[0], compiled);
    }
  }

  return { byCombo, bySingle };
}

export interface CategoryBaseProfiles {
  /** Deduplicated per-base-item tag sets for all matching released base items in this category */
  baseItemTagSets: Set<string>[];
  /** Per-defense-subtype deduplicated per-base-item tag sets (for armour & shield categories) */
  byDefense: Map<DefenseSubtype, Set<string>[]>;
  /** Exact per-base-name RePoE tag sets (used for Base-Type tag filtering on Jewels) */
  byBaseName: Map<string, Set<string>>;
}

const PURE_AND_HYBRID_DEFENSE_SUBTYPES: DefenseSubtype[] = [
  'str',
  'dex',
  'int',
  'str_dex',
  'str_int',
  'dex_int',
];

/**
 * Strictly classifies a released Armour/Shield base item into its exact defense subtype
 * from its real RePoE `tags` array — never allowing Focus or mismatched hybrid tags to bleed in.
 */
export function detectExactDefenseSubtypeFromTags(
  tags: string[]
): Exclude<DefenseSubtype, 'all'> | null {
  const tagSet = new Set(tags);

  // Never allow Focus or triple-hybrid bases into standard 6 defense subtypes
  if (tagSet.has('focus')) return null;
  if (tagSet.has('str_dex_int_armour') || tagSet.has('str_dex_int_shield')) return null;

  const hasStrDex = tagSet.has('str_dex_armour') || tagSet.has('str_dex_shield');
  const hasStrInt = tagSet.has('str_int_armour') || tagSet.has('str_int_shield');
  const hasDexInt = tagSet.has('dex_int_armour') || tagSet.has('dex_int_shield');

  const hasStr = tagSet.has('str_armour') || tagSet.has('str_shield');
  const hasDex = tagSet.has('dex_armour') || tagSet.has('dex_shield');
  const hasInt = tagSet.has('int_armour') || tagSet.has('int_shield');

  // Exact hybrid checks (mutually exclusive with the third attribute)
  if (hasStrDex || (hasStr && hasDex && !hasInt)) {
    if (hasInt || hasStrInt || hasDexInt) return null;
    return 'str_dex';
  }
  if (hasStrInt || (hasStr && hasInt && !hasDex)) {
    if (hasDex || hasStrDex || hasDexInt) return null;
    return 'str_int';
  }
  if (hasDexInt || (hasDex && hasInt && !hasStr)) {
    if (hasStr || hasStrDex || hasStrInt) return null;
    return 'dex_int';
  }

  // Exact pure defense checks (must NOT contain any other defense tag)
  if (hasStr && !hasDex && !hasInt) return 'str';
  if (hasDex && !hasStr && !hasInt) return 'dex';
  if (hasInt && !hasStr && !hasDex) return 'int';

  return null;
}

/**
 * Extracts individual released base item tag sets per category & exact defense subtype
 * strictly from RePoE `base_items.min.json`.
 * - Rule A: Never mixes item_class across categories, skips unreleased/unique_only/legacy bases,
 *   never injects synthetic/hardcoded tag sets, and filters armour defense subtypes strictly.
 */
function buildCategoryBaseProfiles(
  baseItems: Record<string, RepoeBaseItem>,
  categories: ItemCategoryMeta[] = POE2_CATEGORIES,
  itemClassToCategoryId?: Map<string, string>
): Map<string, CategoryBaseProfiles> {
  const profiles = new Map<string, CategoryBaseProfiles>();
  const seenKeysByCat = new Map<string, Set<string>>();
  const seenKeysByDef = new Map<string, Map<DefenseSubtype, Set<string>>>();
  const categoryById = new Map<string, ItemCategoryMeta>();

  for (const cat of categories) {
    const byDefense = new Map<DefenseSubtype, Set<string>[]>();
    const defSeen = new Map<DefenseSubtype, Set<string>>();
    for (const defId of PURE_AND_HYBRID_DEFENSE_SUBTYPES) {
      byDefense.set(defId, []);
      defSeen.set(defId, new Set());
    }
    profiles.set(cat.id, {
      baseItemTagSets: [],
      byDefense,
      byBaseName: new Map<string, Set<string>>(),
    });
    seenKeysByCat.set(cat.id, new Set());
    seenKeysByDef.set(cat.id, defSeen);
    categoryById.set(cat.id, cat);
  }

  if (!baseItems || typeof baseItems !== 'object') {
    return profiles;
  }

  for (const [baseId, item] of Object.entries(baseItems)) {
    if (!item || typeof item.item_class !== 'string' || !Array.isArray(item.tags)) continue;
    // Strictly require released base items (skip unreleased, unique_only, legacy, etc.)
    if (item.release_state && item.release_state !== 'released') continue;
    // Rule A: Strict exact item_class lookup (splitting Jewel -> jewel.standard vs jewel.timelost)
    const catId = resolveRepoeBaseCategoryId(baseId, item, itemClassToCategoryId);
    if (!catId) continue;

    const isJewelCat = catId === 'jewel.standard' || catId === 'jewel.timelost';
    const isFlaskCat =
      catId === 'flask.charm' || catId === 'flask.life' || catId === 'flask.mana';
    const isWaystoneCat = catId === 'map.waystone';
    const isTabletCat = catId === 'map.tablet';
    const isRelicCat = catId === 'sanctum.relic';
    // Only equippable item-domain bases (or exact category-specific PoE 2 domains)
    if (item.domain) {
      if (isJewelCat) {
        if (item.domain !== 'item' && item.domain !== 'jewel' && item.domain !== 'misc') continue;
      } else if (isFlaskCat) {
        if (item.domain !== 'flask') continue;
      } else if (isWaystoneCat) {
        if (item.domain !== 'area') continue;
      } else if (isTabletCat) {
        if (item.domain !== 'tablet') continue;
      } else if (isRelicCat) {
        if (item.domain !== 'sanctum_relic') continue;
      } else if (item.domain !== 'item') {
        continue;
      }
    }

    const profile = profiles.get(catId);
    const catMeta = categoryById.get(catId);
    if (!profile || !catMeta) continue;

    // For base-tag-filtered categories (Jewels), strictly apply the droppability filter so
    // unique-only bases (e.g. Diamond / Time-Lost Diamond / Prismatic / Timeless) never leak into base profiles
    if (catMeta.hasBaseTypeTagFiltering && !checkNormalRareDroppableRepoeBase(baseId, item).ok) {
      continue;
    }

    // Build this individual base item's real tag set (+ "default")
    const baseTags = new Set<string>(item.tags);
    baseTags.add('default');

    // Never let a base item tagged 'focus' into non-Focus armour/shield categories
    if (catMeta.hasDefenseSubtypes && baseTags.has('focus')) {
      continue;
    }

    const baseName = typeof item.name === 'string' ? item.name.trim() : '';
    if (baseName) {
      const existingBaseTags = profile.byBaseName.get(baseName);
      if (!existingBaseTags) {
        profile.byBaseName.set(baseName, baseTags);
      } else {
        for (const t of baseTags) existingBaseTags.add(t);
      }
    }

    const dedupKey = Array.from(baseTags).sort().join('|');
    const catSeen = seenKeysByCat.get(catId)!;
    if (!catSeen.has(dedupKey)) {
      catSeen.add(dedupKey);
      profile.baseItemTagSets.push(baseTags);
    }

    if (catMeta.hasDefenseSubtypes) {
      const exactDef = detectExactDefenseSubtypeFromTags(item.tags);
      if (exactDef) {
        const defSeenSet = seenKeysByDef.get(catId)!.get(exactDef)!;
        if (!defSeenSet.has(dedupKey)) {
          defSeenSet.add(dedupKey);
          profile.byDefense.get(exactDef)!.push(baseTags);
        }
      }
    }
  }

  return profiles;
}

const EXCLUDED_BASE_ITEM_TAGS = new Set([
  'quest',
  'quest_item',
  'hidden',
  'unique_only',
  'unobtainable',
  'not_for_sale',
  'no_drop',
  'cannot_drop',
  'runeforged',
  'runemastered',
  'foulborn',
  'sanctified_unique',
  'demigods',
  'expedition_logbook',
  'ezomyte_basetype_unique',
  'maraketh_basetype_unique',
  'vaal_basetype_unique',
]);

const EXCLUDED_BASE_TAG_SUBSTRING_RE =
  /(?:unique_only|no_drop|cannot_drop|unobtainable|runeforged|runemastered|foulborn|sanctified_unique|demigod)/i;

const NON_RARE_BASE_NAME_PREFIX_RE =
  /^(?:runeforged|runemastered|foulborn|sanctified|demigod'?s?)\s+/i;

const NON_RARE_BASE_NAME_MARKER_RE = /\[(dnt|unused|wip)\]|\(unused\)/i;

const NON_RARE_BASE_ID_RE =
  /(?:^|\/|_)(?:unique|unique_only|runeforged|runemastered|foulborn|sanctified|demigod|no_?drop|cannot_?drop|unobtainable)(?:$|\/|_|[0-9])/i;

/**
 * Defensive UI/engine predicate that rejects unique-only and non-droppable special
 * variant base names (e.g. `Runeforged Conqueror Plate`, `Runemastered Stocky Mitts`).
 */
export function isNormalRareDroppableBase(
  base: { name?: string | null } | BaseItemEntry | null | undefined
): boolean {
  const name = typeof base?.name === 'string' ? base.name.trim() : '';
  if (!name) return false;
  if (NON_RARE_BASE_NAME_MARKER_RE.test(name)) return false;
  if (NON_RARE_BASE_NAME_PREFIX_RE.test(name)) return false;
  return true;
}

/**
 * Strict RePoE `base_items.min.json` droppability filter for normal/magic/rare base items.
 * Returns `{ ok: true }` only for released `domain === 'item'` droppable non-unique bases.
 */
export function checkNormalRareDroppableRepoeBase(
  id: string,
  item: RepoeBaseItem | null | undefined
): { ok: boolean; reason?: string } {
  if (!item || typeof item.item_class !== 'string') {
    return { ok: false, reason: 'missing_item_class' };
  }
  if (item.release_state !== 'released') {
    return { ok: false, reason: `release_state=${item.release_state ?? 'unknown'}` };
  }
  const rawClassTrimmed = item.item_class.trim();
  const isJewelClass = /^jewels?$/i.test(rawClassTrimmed);
  const isFlaskClass = /^(?:life\s*flasks?|mana\s*flasks?|utility\s*flasks?|charms?)$/i.test(rawClassTrimmed);
  const isWaystoneClass = /^(?:maps?|waystones?)$/i.test(rawClassTrimmed);
  const isTabletClass = /^(?:tower\s*augmentation|precursor\s*tablets?|tablets?)$/i.test(rawClassTrimmed);
  const isRelicClass = /^relics?$/i.test(rawClassTrimmed);
  if (item.domain !== undefined) {
    if (isJewelClass) {
      if (item.domain !== 'item' && item.domain !== 'jewel' && item.domain !== 'misc') {
        return { ok: false, reason: `domain=${item.domain}` };
      }
    } else if (isFlaskClass) {
      if (item.domain !== 'flask') {
        return { ok: false, reason: `domain=${item.domain}` };
      }
    } else if (isWaystoneClass) {
      if (item.domain !== 'area') {
        return { ok: false, reason: `domain=${item.domain}` };
      }
    } else if (isTabletClass) {
      if (item.domain !== 'tablet') {
        return { ok: false, reason: `domain=${item.domain}` };
      }
    } else if (isRelicClass) {
      if (item.domain !== 'sanctum_relic') {
        return { ok: false, reason: `domain=${item.domain}` };
      }
    } else if (item.domain !== 'item') {
      return { ok: false, reason: `domain=${item.domain}` };
    }
  }
  const name = typeof item.name === 'string' ? item.name.trim() : '';
  if (!name) {
    return { ok: false, reason: 'empty_name' };
  }
  if (/^(?:diamond|time[-\s]?lost\s+diamond|prismatic\s+jewel|timeless\s+jewel|unique\s+jewel)$/i.test(name)) {
    return { ok: false, reason: 'unique_only_jewel_base' };
  }
  if (/^anemic\s+flask$/i.test(name)) {
    return { ok: false, reason: 'unique_only_flask_base' };
  }
  if (NON_RARE_BASE_NAME_MARKER_RE.test(name)) {
    return { ok: false, reason: 'unused_marker' };
  }
  if (NON_RARE_BASE_NAME_PREFIX_RE.test(name)) {
    return { ok: false, reason: 'non_rare_variant_prefix' };
  }
  const tags = Array.isArray(item.tags) ? item.tags : [];
  for (const tag of tags) {
    const lower = tag.toLowerCase();
    // PoE 2 marks craftable Time-Lost Ruby/Emerald/Sapphire bases with `not_for_sale` (non-vendorable)
    if (isJewelClass && lower === 'not_for_sale') continue;
    if (EXCLUDED_BASE_ITEM_TAGS.has(lower) || EXCLUDED_BASE_TAG_SUBSTRING_RE.test(lower)) {
      return { ok: false, reason: `excluded_tag:${tag}` };
    }
  }
  if (typeof id === 'string' && NON_RARE_BASE_ID_RE.test(id)) {
    return { ok: false, reason: 'non_rare_metadata_id' };
  }
  if (typeof item.inherits_from === 'string' && NON_RARE_BASE_ID_RE.test(item.inherits_from)) {
    return { ok: false, reason: 'non_rare_inherits_from' };
  }
  if (item.is_unique_only === true) {
    return { ok: false, reason: 'is_unique_only' };
  }
  if (typeof item.drop_weight === 'number' && Number.isFinite(item.drop_weight) && item.drop_weight <= 0) {
    return { ok: false, reason: 'zero_drop_weight' };
  }
  return { ok: true };
}

function readRepoePropRange(val: unknown): BaseStatRange | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) {
    const n = Math.max(0, Math.round(val));
    return n > 0 ? { min: n, max: n } : undefined;
  }
  if (val && typeof val === 'object') {
    const obj = val as { min?: unknown; max?: unknown };
    const rawMin = typeof obj.min === 'number' && Number.isFinite(obj.min) ? obj.min : undefined;
    const rawMax = typeof obj.max === 'number' && Number.isFinite(obj.max) ? obj.max : undefined;
    const min = Math.max(0, Math.round(rawMin ?? rawMax ?? 0));
    const max = Math.max(0, Math.round(rawMax ?? rawMin ?? 0));
    if (max <= 0 && min <= 0) return undefined;
    return { min: Math.min(min, max), max: Math.max(min, max) };
  }
  return undefined;
}

function readRepoePropNumber(val: unknown): number {
  const range = readRepoePropRange(val);
  if (!range) return 0;
  return Math.round((range.min + range.max) / 2);
}

function formatCompactDecimal(val: number, maxDecimals = 2): string {
  const factor = 10 ** maxDecimals;
  const rounded = Math.round(val * factor) / factor;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function formatBaseRangeCompact(range: BaseStatRange): string {
  return range.min === range.max ? `${range.max}` : `${range.min}-${range.max}`;
}

function extractMovementPenaltyPct(props: RepoeBaseItem['properties']): number | undefined {
  if (!props || typeof props !== 'object') return undefined;
  const raw = props.movement_speed;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw === 0) return undefined;
  // RePoE PoE 2 stores movement_speed penalty in basis points (e.g. -500 -> -5%, -150 -> -1.5%)
  const pct = Math.abs(raw) >= 50 ? raw / 100 : raw;
  const rounded = Math.round(pct * 100) / 100;
  return rounded !== 0 ? rounded : undefined;
}

function extractRequirements(item: RepoeBaseItem): BaseItemRequirements | undefined {
  const r = item.requirements;
  if (!r || typeof r !== 'object') return undefined;
  const level = Math.max(0, Math.round(r.level ?? r.lvl ?? 0));
  const str = Math.max(0, Math.round(r.strength ?? r.str ?? 0));
  const dex = Math.max(0, Math.round(r.dexterity ?? r.dex ?? 0));
  const int = Math.max(0, Math.round(r.intelligence ?? r.int ?? 0));
  if (level <= 0 && str <= 0 && dex <= 0 && int <= 0) return undefined;
  return {
    ...(level > 0 ? { level } : {}),
    ...(str > 0 ? { str } : {}),
    ...(dex > 0 ? { dex } : {}),
    ...(int > 0 ? { int } : {}),
  };
}

function formatStatRollToken(val: { min: number; max: number }): string {
  const lo = Math.min(val.min, val.max);
  const hi = Math.max(val.min, val.max);
  if (Math.abs(lo - hi) < 1e-6) {
    return formatCompactDecimal(Math.abs(hi), 2);
  }
  return `(${formatCompactDecimal(Math.abs(lo), 2)}-${formatCompactDecimal(Math.abs(hi), 2)})`;
}

function interpolateImplicitTemplate(
  template: string,
  values: Array<{ min: number; max: number }>
): string {
  const clean = cleanPoe2Markup(template).replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (!values || values.length === 0 || !clean.includes('#')) return clean;

  // Handle "Adds # to # ..." range pair cleanly: "Adds 1 to 4 ..." or "Adds (1-2) to (4-6) ..."
  let idx = 0;
  return clean.replace(/#/g, () => {
    const v = values[idx] ?? values[values.length - 1];
    idx += 1;
    if (!v) return '#';
    return formatStatRollToken(v);
  });
}

function extractSpiritFromProperties(props: RepoeBaseItem['properties']): number {
  if (!props || typeof props !== 'object') return 0;
  let best = readRepoePropNumber(props.spirit);
  for (const [key, val] of Object.entries(props)) {
    if (!/spirit/i.test(key)) continue;
    const num = readRepoePropNumber(val);
    if (num > best) best = num;
  }
  return best;
}

function detectDefenseSubtypeFromBaseProperties(
  item: RepoeBaseItem,
  cat: ItemCategoryMeta
): Exclude<DefenseSubtype, 'all'> | undefined {
  if (!cat.hasDefenseSubtypes) return undefined;
  const props = item.properties;
  const ar = readRepoePropNumber(props?.armour ?? props?.ar);
  const ev = readRepoePropNumber(props?.evasion ?? props?.ev);
  const es = readRepoePropNumber(props?.energy_shield ?? props?.es);

  const hasAr = ar > 0;
  const hasEv = ev > 0;
  const hasEs = es > 0;

  if (hasAr && hasEv && !hasEs) return 'str_dex';
  if (hasAr && hasEs && !hasEv) return 'str_int';
  if (hasEv && hasEs && !hasAr) return 'dex_int';
  if (hasAr && !hasEv && !hasEs) return 'str';
  if (hasEv && !hasAr && !hasEs) return 'dex';
  if (hasEs && !hasAr && !hasEv) return 'int';

  if (Array.isArray(item.tags)) {
    return detectExactDefenseSubtypeFromTags(item.tags) ?? undefined;
  }
  return undefined;
}

const IMPLICIT_SUMMARY_CATEGORIES = new Set([
  'weapon.sceptre',
  'weapon.wand',
  'weapon.staff',
  'accessory.ring',
  'accessory.amulet',
  'accessory.belt',
]);

function truncateImplicitHint(text: string, maxLen = 22): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

const LOWERCASE_TITLE_WORDS = new Set(['of', 'the', 'and', 'in', 'on', 'to', 'for', 'as', 'from', 'with']);

/**
 * Cleanly humanizes a RePoE skill gem path, granted_effect_id, or implicit mod ID
 * into a short readable Title Case skill label (e.g. `SkeletalWarrior` -> `Skeletal Warrior`,
 * `Metadata/Items/Gems/SkillGemChaosbolt` -> `Chaosbolt`, `GrantsSkillChaosBoltPlayer1` -> `Chaos Bolt`).
 */
export function humanizeGrantedEffectId(rawId: string): string {
  if (!rawId || typeof rawId !== 'string') return '';
  // Take final segment when given a Metadata path like `Metadata/Items/Gems/SkillGemSkeletalWarriorWeaponSkill`
  let cleaned = rawId.trim().split('/').pop() ?? rawId.trim();
  cleaned = cleaned.replace(/\.(?:ot|it|json)$/i, '');

  // Iteratively strip technical prefixes
  const prefixRx =
    /^(?:GrantsSkill|ItemGranted|WeaponSkill|SkillGem|Implicit|Innate|Unique|Player|Granted|Base|Aura|Sceptre|Wand|Staff|Skill)[_-]?/i;
  for (let i = 0; i < 4; i++) {
    const next = cleaned.replace(prefixRx, '');
    if (!next || next === cleaned) break;
    cleaned = next;
  }

  // Strip trailing tier/number suffixes and technical suffixes
  cleaned = cleaned.replace(/[_-]?\d+$/, '');
  const suffixRx =
    /[_-]?(?:WeaponSkill|Player|Item|Aura|Skill|Implicit|Innate|Unique|Staff|Wand|Sceptre)$/;
  for (let i = 0; i < 4; i++) {
    const next = cleaned.replace(suffixRx, '').replace(/[_-]?\d+$/, '');
    if (!next || next === cleaned) break;
    cleaned = next;
  }

  cleaned = cleaned
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  return cleaned
    .split(' ')
    .map((word, idx) => {
      const lower = word.toLowerCase();
      if (idx > 0 && LOWERCASE_TITLE_WORDS.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

function stripGrantsSkillPrefix(rawText: string): string | null {
  const clean = cleanPoe2Markup(rawText).trim();
  if (!/^grants\s+(?:skill|level)/i.test(clean)) return null;
  let stripped = clean
    .replace(/^grants\s+skill:\s*(?:level\s+(?:#|\d+)\s+)?/i, '')
    .replace(/^grants\s+level\s+(?:#|\d+)\s+/i, '')
    .replace(/\s+skill$/i, '')
    .trim();
  if (!stripped) return null;
  // Remove leading punctuation/colons if any
  stripped = stripped.replace(/^[:\-\s]+/, '').trim();
  return stripped || null;
}

function abbreviateImplicitText(rawText: string): string {
  const clean = cleanPoe2Markup(rawText).replace(/\s+/g, ' ').trim();
  if (!clean) return '';

  // Check Grants Skill first (Sceptres, Wands, Staves)
  const grantedSkill = stripGrantsSkillPrefix(clean);
  if (grantedSkill) {
    return truncateImplicitHint(grantedSkill, 22);
  }

  const lower = clean.toLowerCase();

  // Common PoE 2 Ring / Amulet / Belt / Caster implicit abbreviations
  if (/all elemental resistances/.test(lower)) return 'All Ele Res';
  if (/fire and cold resistance/.test(lower)) return 'Fire/Cold Res';
  if (/fire and lightning resistance/.test(lower)) return 'Fire/Light Res';
  if (/cold and lightning resistance/.test(lower)) return 'Cold/Light Res';
  if (/to fire resistance/.test(lower)) return 'Fire Res';
  if (/to cold resistance/.test(lower)) return 'Cold Res';
  if (/to lightning resistance/.test(lower)) return 'Light Res';
  if (/to chaos resistance/.test(lower)) return 'Chaos Res';
  if (/to maximum life/.test(lower)) return '+Life';
  if (/to maximum mana/.test(lower)) return '+Mana';
  if (/to spirit/.test(lower)) return '+Spirit';
  if (/to all attributes/.test(lower)) return '+All Attr';
  if (/to strength and dexterity/.test(lower)) return '+Str/Dex';
  if (/to strength and intelligence/.test(lower)) return '+Str/Int';
  if (/to dexterity and intelligence/.test(lower)) return '+Dex/Int';
  if (/to strength\b/.test(lower)) return '+Str';
  if (/to dexterity\b/.test(lower)) return '+Dex';
  if (/to intelligence\b/.test(lower)) return '+Int';
  if (/physical damage to attacks/.test(lower)) return 'Phys Dmg';
  if (/increased cast speed/.test(lower)) return 'Cast Speed';
  if (/increased attack speed/.test(lower)) return 'Atk Speed';
  if (/increased spell damage/.test(lower)) return 'Spell Dmg';
  if (/rarity of items found/.test(lower)) return 'Rarity';
  if (/mana regeneration rate/.test(lower)) return 'Mana Regen';
  if (/regenerate .* life per second/.test(lower)) return 'Life Regen';
  if (/charm slot/.test(lower)) return 'Charm Slot';
  if (/reduced charm charges used/.test(lower)) return 'Charm Charges';
  if (/increased charm effect duration/.test(lower)) return 'Charm Dur';
  if (/life recovery from flasks/.test(lower)) return 'Flask Life';
  if (/mana recovery from flasks/.test(lower)) return 'Flask Mana';
  if (/increased movement speed/.test(lower)) return 'Move Speed';
  if (/critical (?:hit|strike) chance/.test(lower)) return 'Crit Chance';
  if (/to maximum energy shield/.test(lower)) return '+ES';
  if (/to evasion rating/.test(lower)) return '+Evasion';
  if (/to armour/.test(lower)) return '+Armour';
  if (/stun threshold/.test(lower)) return 'Stun Thresh';
  if (/item quantity|gold found/.test(lower)) return 'Gold Found';

  // Generic cleanup: strip boilerplate prefixes so concise keywords remain
  const simplified = clean
    .replace(/^(?:\+#%?|#%?)\s+(?:to|increased|reduced|more)\s+/i, '')
    .replace(/^adds\s+#\s+to\s+#\s+/i, '')
    .replace(/\bresistances?\b/gi, 'Res')
    .replace(/\bmaximum\b/gi, 'Max')
    .replace(/\bregeneration\b/gi, 'Regen')
    .replace(/\bdamage\b/gi, 'Dmg')
    .replace(/\s+/g, ' ')
    .trim();

  return truncateImplicitHint(simplified || clean, 22);
}

function resolveSkillIdToDisplayName(
  skillRef: string,
  baseItems: Record<string, RepoeBaseItem>,
  skillDisplayNames?: Record<string, string>
): string | null {
  const trimmed = skillRef.trim();
  if (!trimmed) return null;

  const fromSkillMap = skillDisplayNames?.[trimmed];
  if (fromSkillMap && !/\[(dnt|unused|wip)\]/i.test(fromSkillMap)) {
    return fromSkillMap.trim();
  }

  const fromBaseItems = baseItems[trimmed]?.name?.trim();
  if (fromBaseItems && !/\[(dnt|unused|wip)\]/i.test(fromBaseItems)) {
    return fromBaseItems;
  }

  const humanized = humanizeGrantedEffectId(trimmed);
  return humanized || null;
}

function resolveImplicitSummaryInfo(
  item: RepoeBaseItem,
  baseItems: Record<string, RepoeBaseItem>,
  mods?: Record<string, RepoeMod>,
  translations?: {
    byCombo: Map<string, CompiledEnglishVariant[]>;
    bySingle: Map<string, CompiledEnglishVariant[]>;
  },
  skillDisplayNames?: Record<string, string>
): {
  implicitSpirit: number;
  implicitHint: string | null;
  implicitsFull: string[];
  implicitMovementPenalty?: number;
} {
  let implicitSpirit = 0;
  let skillHint: string | null = null;
  let statHint: string | null = null;
  let implicitMovementPenalty: number | undefined;
  const implicitsFull: string[] = [];

  const pushFullLine = (line: string) => {
    const trimmed = line.replace(/\s+/g, ' ').trim();
    if (!trimmed) return;
    if (!implicitsFull.includes(trimmed)) {
      implicitsFull.push(trimmed);
    }
  };

  // 1. PoE 2 RePoE stores innate Wand, Staff, Sceptre, Shield & Buckler skills in `base.skills_granted`
  if (Array.isArray(item.skills_granted) && item.skills_granted.length > 0) {
    for (const skillRef of item.skills_granted) {
      if (typeof skillRef !== 'string') continue;
      const resolved = resolveSkillIdToDisplayName(skillRef, baseItems, skillDisplayNames);
      if (resolved) {
        if (!skillHint) {
          skillHint = truncateImplicitHint(resolved, 22);
        }
        pushFullLine(`Grants Skill: ${resolved}`);
      }
    }
  }

  // 2. Inspect `item.implicits` via `mods.min.json` (stats + translations, grants_effects, mod.name, or modId)
  if (Array.isArray(item.implicits) && item.implicits.length > 0) {
    for (const modId of item.implicits) {
      const mod = mods?.[modId];
      let producedTextFromStats = false;

      if (mod && Array.isArray(mod.stats) && mod.stats.length > 0) {
        for (const s of mod.stats) {
          if (
            /spirit/i.test(s.id) &&
            !/(_\+%$|increased|reduced|reservation|cost|regen)/i.test(s.id)
          ) {
            const val = Math.max(s.min, s.max);
            if (val > implicitSpirit) implicitSpirit = Math.round(val);
          }
          if (
            implicitMovementPenalty === undefined &&
            /movement_velocity|movement_speed/i.test(s.id) &&
            Math.min(s.min, s.max) < 0
          ) {
            const rawNeg = Math.min(s.min, s.max);
            implicitMovementPenalty = Math.abs(rawNeg) >= 50 ? rawNeg / 100 : rawNeg;
          }
        }

        if (translations) {
          const formatted = formatModTextAndScale(mod.stats, translations, mod.text);
          if (formatted.statTexts.length > 0) {
            let valueOffset = 0;
            for (const line of formatted.statTexts) {
              const placeholderCount = (line.match(/#/g) ?? []).length;
              const lineVals = formatted.values.slice(
                valueOffset,
                valueOffset + Math.max(placeholderCount, 1)
              );
              valueOffset += placeholderCount;

              const fullInterpolated = interpolateImplicitTemplate(line, lineVals);
              const granted = stripGrantsSkillPrefix(line);
              if (granted) {
                if (!skillHint) {
                  skillHint = truncateImplicitHint(granted, 22);
                }
                pushFullLine(fullInterpolated || `Grants Skill: ${granted}`);
                producedTextFromStats = true;
                continue;
              }
              // Capture pure Spirit implicit numerically AND keep full untruncated text for tooltip
              if (/\+#\s+to\s+spirit\b/i.test(line)) {
                const spiritStat = mod.stats[0];
                if (spiritStat && implicitSpirit === 0) {
                  implicitSpirit = Math.max(0, Math.round(Math.max(spiritStat.min, spiritStat.max)));
                }
                pushFullLine(fullInterpolated);
                producedTextFromStats = true;
                continue;
              }
              if (!formatted.isFallbackText) {
                pushFullLine(fullInterpolated);
                if (!statHint) {
                  const abbr = abbreviateImplicitText(line);
                  if (abbr) {
                    statHint = abbr;
                  }
                }
                producedTextFromStats = true;
              }
            }
          }
        }
      }

      // Fallback when mod has empty `stats` or `stat_translations` yielded no text
      if (!producedTextFromStats) {
        let fallbackSkill: string | null = null;
        if (mod && Array.isArray(mod.grants_effects) && mod.grants_effects.length > 0) {
          const geRef = mod.grants_effects[0]?.granted_effect_id ?? mod.grants_effects[0]?.id;
          if (typeof geRef === 'string' && geRef.trim()) {
            fallbackSkill = resolveSkillIdToDisplayName(geRef, baseItems, skillDisplayNames);
          }
        }

        if (!fallbackSkill && mod?.name && mod.name.trim() && !/\[(dnt|unused|wip)\]/i.test(mod.name)) {
          fallbackSkill = stripGrantsSkillPrefix(mod.name) ?? mod.name.trim();
        }

        if (!fallbackSkill && typeof modId === 'string' && modId.trim()) {
          // Skip purely technical display-only implicit tags like SpearImplicitDisplaySpearThrow1
          if (!/ImplicitDisplay|WeaponRange/i.test(modId)) {
            fallbackSkill = humanizeGrantedEffectId(modId);
          }
        }

        if (fallbackSkill) {
          if (!skillHint) {
            skillHint = truncateImplicitHint(fallbackSkill, 22);
          }
          pushFullLine(
            mod?.grants_effects?.length ? `Grants Skill: ${fallbackSkill}` : fallbackSkill
          );
        }
      }
    }
  }

  // 3. Fallback to `item.grants_buff` if present
  if (item.grants_buff?.id) {
    const resolved = resolveSkillIdToDisplayName(item.grants_buff.id, baseItems, skillDisplayNames);
    if (resolved) {
      if (!skillHint) {
        skillHint = truncateImplicitHint(resolved, 22);
      }
      pushFullLine(`Grants Skill: ${resolved}`);
    }
  }

  return {
    implicitSpirit,
    implicitHint: skillHint ?? statHint,
    implicitsFull,
    implicitMovementPenalty,
  };
}

export interface ExtractBaseItemsOptions {
  mods?: Record<string, RepoeMod>;
  statTranslations?: RepoeTranslationEntry[];
  compiledTranslations?: {
    byCombo: Map<string, CompiledEnglishVariant[]>;
    bySingle: Map<string, CompiledEnglishVariant[]>;
  };
  skillDisplayNames?: Record<string, string>;
  categories?: ItemCategoryMeta[];
  itemClassToCategoryId?: Map<string, string>;
  onStrippedNonRareBase?: (sample: StrippedBaseDebugSample) => void;
}

/**
 * Extracts all released equippable normal/magic/rare base items per equipment category
 * from RePoE `base_items.min.json`, strictly excluding unique-only / special non-droppable
 * variants, deduplicated by exact `name`, and sorted strictly ascending by progression:
 *   1. `dropLevel` asc
 *   2. `sortPower` asc (armour/evasion/ES sum, weapon damage/DPS, or sceptre spirit)
 *   3. `name` asc
 */
export function extractCategoryBaseItems(
  baseItems: Record<string, RepoeBaseItem>,
  options?: ExtractBaseItemsOptions
): Record<string, BaseItemEntry[]> {
  const result: Record<string, BaseItemEntry[]> = {};
  if (!baseItems || typeof baseItems !== 'object') {
    return result;
  }

  const mods = options?.mods;
  const translations =
    options?.compiledTranslations ??
    (options?.statTranslations ? buildTranslationMap(options.statTranslations) : undefined);
  const skillDisplayNames = options?.skillDisplayNames;
  const activeCategories = options?.categories ?? POE2_CATEGORIES;
  const itemClassToCategoryId = options?.itemClassToCategoryId;

  const categoryById = new Map<string, ItemCategoryMeta>();
  const dedupByCategory = new Map<
    string,
    Map<string, { entry: BaseItemEntry; hints: string[]; implicitsFull: string[]; spirit: number }>
  >();
  for (const cat of activeCategories) {
    categoryById.set(cat.id, cat);
    dedupByCategory.set(cat.id, new Map());
  }

  for (const [baseId, item] of Object.entries(baseItems)) {
    if (!item || typeof item.item_class !== 'string') continue;
    const catId = resolveRepoeBaseCategoryId(baseId, item, itemClassToCategoryId);
    if (!catId) continue;

    const droppableCheck = checkNormalRareDroppableRepoeBase(baseId, item);
    if (!droppableCheck.ok) {
      const rawName = typeof item.name === 'string' ? item.name.trim() : '';
      if (rawName && options?.onStrippedNonRareBase) {
        options.onStrippedNonRareBase({
          id: baseId,
          name: rawName,
          releaseState: String(item.release_state ?? 'unknown'),
          tags: Array.isArray(item.tags) ? item.tags.slice(0, 8) : [],
          reason: droppableCheck.reason ?? 'excluded',
        });
      }
      continue;
    }

    const name = item.name!.trim();
    const tags = Array.isArray(item.tags) ? item.tags : [];

    const catMeta = categoryById.get(catId);
    if (!catMeta) continue;
    if (catMeta.hasDefenseSubtypes && tags.includes('focus')) continue;

    const rawDrop =
      typeof item.drop_level === 'number' && Number.isFinite(item.drop_level)
        ? item.drop_level
        : undefined;
    const rawReqLvl =
      typeof item.requirements?.level === 'number' && Number.isFinite(item.requirements.level)
        ? item.requirements.level
        : typeof item.requirements?.lvl === 'number' && Number.isFinite(item.requirements.lvl)
          ? item.requirements.lvl
          : undefined;
    const dropLevel = Math.max(0, Math.round(rawDrop ?? rawReqLvl ?? 0));

    const defenseSubtype = detectDefenseSubtypeFromBaseProperties(item, catMeta);
    const props = item.properties;
    const requirements = extractRequirements(item);
    const implicitInfo = resolveImplicitSummaryInfo(
      item,
      baseItems,
      mods,
      translations,
      skillDisplayNames
    );

    let sortPower = 0;
    let summary = `Lvl ${dropLevel}`;
    let resolvedSpirit = 0;
    let defences: BaseItemDefences | undefined;
    let weapon: BaseItemWeaponStats | undefined;

    if (catMeta.group === 'armour' || catMeta.group === 'offhand') {
      const arRange = readRepoePropRange(props?.armour ?? props?.ar);
      const evRange = readRepoePropRange(props?.evasion ?? props?.ev);
      const esRange = readRepoePropRange(props?.energy_shield ?? props?.es);
      const ar = arRange ? Math.round((arRange.min + arRange.max) / 2) : 0;
      const ev = evRange ? Math.round((evRange.min + evRange.max) / 2) : 0;
      const es = esRange ? Math.round((esRange.min + esRange.max) / 2) : 0;
      const blockChance =
        typeof props?.block === 'number' && Number.isFinite(props.block) && props.block > 0
          ? Math.round(props.block * 10) / 10
          : undefined;
      const movementPenalty =
        extractMovementPenaltyPct(props) ?? implicitInfo.implicitMovementPenalty;
      const spirit = extractSpiritFromProperties(props) || implicitInfo.implicitSpirit;
      resolvedSpirit = spirit;
      sortPower = ar + ev + es + spirit + (blockChance ?? 0);

      if (arRange || evRange || esRange || blockChance !== undefined || movementPenalty !== undefined) {
        defences = {
          ...(arRange ? { armour: arRange } : {}),
          ...(evRange ? { evasion: evRange } : {}),
          ...(esRange ? { energyShield: esRange } : {}),
          ...(blockChance !== undefined ? { blockChance } : {}),
          ...(movementPenalty !== undefined ? { movementPenalty } : {}),
        };
      }

      const defParts: string[] = [];
      if (arRange) defParts.push(`${formatBaseRangeCompact(arRange)} AR`);
      if (evRange) defParts.push(`${formatBaseRangeCompact(evRange)} EV`);
      if (esRange) defParts.push(`${formatBaseRangeCompact(esRange)} ES`);

      const summaryParts: string[] = [`Lvl ${dropLevel}`];
      if (defParts.length > 0) summaryParts.push(defParts.join(' / '));
      if (spirit > 0) summaryParts.push(`${spirit} Spirit`);
      if (blockChance !== undefined) summaryParts.push(`${formatCompactDecimal(blockChance, 1)}% Block`);
      if (movementPenalty !== undefined) {
        summaryParts.push(`${movementPenalty > 0 ? '+' : ''}${formatCompactDecimal(movementPenalty, 1)}% MS`);
      }
      if (defParts.length === 0 && spirit === 0 && blockChance === undefined && implicitInfo.implicitHint) {
        summaryParts.push(implicitInfo.implicitHint);
      }
      summary = summaryParts.join(' · ');
    } else if (catMeta.isWeapon) {
      const propSpirit = extractSpiritFromProperties(props);
      const spirit = propSpirit > 0 ? propSpirit : implicitInfo.implicitSpirit;
      resolvedSpirit = spirit;
      const physMin = readRepoePropNumber(props?.physical_damage_min);
      const physMax = readRepoePropNumber(props?.physical_damage_max);
      const fireMin = readRepoePropNumber(props?.fire_damage_min);
      const fireMax = readRepoePropNumber(props?.fire_damage_max);
      const coldMin = readRepoePropNumber(props?.cold_damage_min);
      const coldMax = readRepoePropNumber(props?.cold_damage_max);
      const lightMin = readRepoePropNumber(props?.lightning_damage_min);
      const lightMax = readRepoePropNumber(props?.lightning_damage_max);
      const chaosMin = readRepoePropNumber(props?.chaos_damage_min);
      const chaosMax = readRepoePropNumber(props?.chaos_damage_max);

      const totalMin = physMin + fireMin + coldMin + lightMin + chaosMin;
      const totalMax = physMax + fireMax + coldMax + lightMax + chaosMax;
      const avgDmg = (totalMin + totalMax) / 2;
      const attackTimeMs =
        typeof props?.attack_time === 'number' && props.attack_time > 0 ? props.attack_time : 0;
      const attacksPerSecond =
        attackTimeMs > 0 ? Math.round((1000 / attackTimeMs) * 100) / 100 : undefined;
      const rawCrit =
        typeof props?.critical_strike_chance === 'number' && props.critical_strike_chance > 0
          ? props.critical_strike_chance
          : 0;
      const critChance =
        rawCrit > 0
          ? Math.round((rawCrit >= 100 ? rawCrit / 100 : rawCrit) * 100) / 100
          : undefined;
      const rawRange =
        typeof props?.range === 'number' && Number.isFinite(props.range) && props.range > 0
          ? props.range
          : undefined;
      const range =
        rawRange !== undefined ? Math.round((rawRange / 10) * 10) / 10 : undefined;
      const rawReload =
        typeof props?.reload_time === 'number' && Number.isFinite(props.reload_time) && props.reload_time > 0
          ? props.reload_time
          : undefined;
      const reloadTime =
        rawReload !== undefined
          ? Math.round((rawReload >= 50 ? rawReload / 1000 : rawReload) * 100) / 100
          : undefined;

      if (totalMax > 0 || attacksPerSecond !== undefined || critChance !== undefined) {
        weapon = {
          ...(totalMax > 0 ? { physMin: Math.round(totalMin), physMax: Math.round(totalMax) } : {}),
          ...(critChance !== undefined ? { critChance } : {}),
          ...(attacksPerSecond !== undefined ? { attacksPerSecond } : {}),
          ...(range !== undefined ? { range } : {}),
          ...(reloadTime !== undefined ? { reloadTime } : {}),
        };
      }

      if (catId === 'weapon.sceptre') {
        sortPower = spirit;
        const sceptreParts: string[] = [`Lvl ${dropLevel}`];
        if (spirit > 0) sceptreParts.push(`${spirit} Spirit`);
        if (implicitInfo.implicitHint) sceptreParts.push(implicitInfo.implicitHint);
        summary = sceptreParts.join(' · ');
      } else if (totalMax > 0) {
        sortPower =
          attackTimeMs > 0
            ? Math.round(((avgDmg * 1000) / attackTimeMs) * 10) / 10
            : Math.round(avgDmg * 10) / 10;
        const weaponParts: string[] = [
          `Lvl ${dropLevel}`,
          `${Math.round(totalMin)}-${Math.round(totalMax)} dmg`,
        ];
        if (attacksPerSecond !== undefined) {
          weaponParts.push(`${formatCompactDecimal(attacksPerSecond, 2)} APS`);
        }
        if (critChance !== undefined) {
          weaponParts.push(`${formatCompactDecimal(critChance, 2)}% Crit`);
        }
        summary = weaponParts.join(' · ');
      } else if (spirit > 0 || implicitInfo.implicitHint) {
        sortPower = spirit;
        const casterParts: string[] = [`Lvl ${dropLevel}`];
        if (spirit > 0) casterParts.push(`${spirit} Spirit`);
        if (implicitInfo.implicitHint) casterParts.push(implicitInfo.implicitHint);
        summary = casterParts.join(' · ');
      }
    } else if (catMeta.group === 'jewel') {
      const lowerTags = new Set(tags.map((t) => t.toLowerCase()));
      const isStr = lowerTags.has('strjewel') || lowerTags.has('str_jewel') || /\bruby\b/i.test(name);
      const isDex = lowerTags.has('dexjewel') || lowerTags.has('dex_jewel') || /\bemerald\b/i.test(name);
      const isInt = lowerTags.has('intjewel') || lowerTags.has('int_jewel') || /\bsapphire\b/i.test(name);
      const attrTag = isStr ? 'STR' : isDex ? 'DEX' : isInt ? 'INT' : '';
      const baseKindLabel = catId === 'jewel.timelost' ? 'Time-Lost' : 'Jewel';
      summary = attrTag ? `${attrTag} ${baseKindLabel}` : baseKindLabel;
    } else if (catId === 'sanctum.relic') {
      const lowerTags = new Set(tags.map((t) => t.toLowerCase()));
      const sizeLabel = lowerTags.has('small_sanctum_relic')
        ? 'Small Relic'
        : lowerTags.has('medium_sanctum_relic')
          ? 'Medium Relic'
          : lowerTags.has('large_sanctum_relic')
            ? 'Large Relic'
            : 'Relic';
      summary = sizeLabel;
    } else if (catId === 'map.waystone') {
      const tierMatch = name.match(/\bTier\s*(\d+)\b/i);
      const tierNum = tierMatch ? parseInt(tierMatch[1], 10) : 0;
      sortPower = tierNum;
      summary = tierNum > 0 ? `Tier ${tierNum} · Area Lvl ${64 + tierNum}` : 'Waystone';
    } else if (catId === 'map.tablet') {
      const lowerTags = new Set(tags.map((t) => t.toLowerCase()));
      const mechLabel = lowerTags.has('tower_augment_breach')
        ? 'Breach'
        : lowerTags.has('tower_augment_delirium')
          ? 'Delirium'
          : lowerTags.has('tower_augment_expedition')
            ? 'Expedition'
            : lowerTags.has('tower_augment_ritual')
              ? 'Ritual'
              : lowerTags.has('tower_augment_map_boss')
                ? 'Boss / Overseer'
                : lowerTags.has('tower_augment_abyss')
                  ? 'Abyss'
                  : lowerTags.has('tower_augment_incursion')
                    ? 'Temple'
                    : 'Atlas';
      summary = `${mechLabel} Tablet`;
    } else if (catId === 'flask.charm') {
      summary = dropLevel > 0 ? `Lvl ${dropLevel} · Charm` : 'Charm';
    } else if (catId === 'flask.life') {
      summary = dropLevel > 0 ? `Lvl ${dropLevel} · Life Flask` : 'Life Flask';
    } else if (catId === 'flask.mana') {
      summary = dropLevel > 0 ? `Lvl ${dropLevel} · Mana Flask` : 'Mana Flask';
    } else if (IMPLICIT_SUMMARY_CATEGORIES.has(catId)) {
      if (implicitInfo.implicitHint) {
        summary = `Lvl ${dropLevel} · ${implicitInfo.implicitHint}`;
      }
    }

    const storedTags =
      catMeta.hasBaseTypeTagFiltering && tags.length > 0
        ? Array.from(new Set(tags))
        : undefined;

    const entry: BaseItemEntry = {
      name,
      dropLevel,
      ...(defenseSubtype ? { defenseSubtype } : {}),
      sortPower,
      summary,
      ...(requirements ? { requirements } : {}),
      ...(defences ? { defences } : {}),
      ...(weapon ? { weapon } : {}),
      ...(resolvedSpirit > 0 ? { spirit: resolvedSpirit } : {}),
      ...(storedTags ? { tags: storedTags } : {}),
      ...(implicitInfo.implicitsFull.length > 0 ? { implicitsFull: implicitInfo.implicitsFull } : {}),
    };

    const catMap = dedupByCategory.get(catId)!;
    const existing = catMap.get(name);
    if (!existing) {
      catMap.set(name, {
        entry,
        hints: implicitInfo.implicitHint ? [implicitInfo.implicitHint] : [],
        implicitsFull: [...implicitInfo.implicitsFull],
        spirit: resolvedSpirit,
      });
    } else {
      if (implicitInfo.implicitHint && !existing.hints.includes(implicitInfo.implicitHint)) {
        existing.hints.push(implicitInfo.implicitHint);
      }
      for (const impLine of implicitInfo.implicitsFull) {
        if (!existing.implicitsFull.includes(impLine)) {
          existing.implicitsFull.push(impLine);
        }
      }
      if (resolvedSpirit > existing.spirit) {
        existing.spirit = resolvedSpirit;
      }
      if (
        entry.dropLevel > existing.entry.dropLevel ||
        (entry.dropLevel === existing.entry.dropLevel && entry.sortPower > existing.entry.sortPower)
      ) {
        existing.entry = entry;
      }
      if (existing.implicitsFull.length > 0) {
        existing.entry = {
          ...existing.entry,
          implicitsFull: [...existing.implicitsFull],
        };
      }
      // If multiple variants share the exact same base name (e.g. Shrine Sceptre variants),
      // surface the primary skill + variant count cleanly (e.g. `Purity of Fire (+3)`).
      if (IMPLICIT_SUMMARY_CATEGORIES.has(catId) && existing.hints.length > 1) {
        const suffix = ` (+${existing.hints.length - 1})`;
        const baseHint = truncateImplicitHint(existing.hints[0], Math.max(8, 22 - suffix.length));
        const parts: string[] = [`Lvl ${existing.entry.dropLevel}`];
        if (existing.spirit > 0) parts.push(`${existing.spirit} Spirit`);
        parts.push(`${baseHint}${suffix}`);
        existing.entry = {
          ...existing.entry,
          ...(existing.spirit > 0 ? { spirit: existing.spirit } : {}),
          summary: parts.join(' · '),
        };
      }
    }
  }

  for (const [catId, map] of dedupByCategory.entries()) {
    if (map.size === 0) continue;
    const entries = Array.from(map.values())
      .map((item) => item.entry)
      .sort((a, b) => {
        if (catId === 'map.waystone' && a.sortPower !== b.sortPower) {
          return a.sortPower - b.sortPower;
        }
        if (a.dropLevel !== b.dropLevel) return a.dropLevel - b.dropLevel;
        if (a.sortPower !== b.sortPower) return a.sortPower - b.sortPower;
        return a.name.localeCompare(b.name);
      });
    result[catId] = entries;
  }

  return result;
}

/**
 * Collects 1 sample Sceptre, 1 Wand, and 1 Staff raw metadata + resolved summary
 * for the collapsible RePoE & PoB2 Files Diagnostics panel.
 */
export function collectCasterBaseDebugSamples(
  baseItems: Record<string, RepoeBaseItem>,
  basesByCategory: Record<string, BaseItemEntry[]>
): BaseTypeDebugSample[] {
  if (!baseItems || typeof baseItems !== 'object') return [];

  const targets: Array<{
    catId: string;
    categoryLabel: string;
    preferredName: string;
  }> = [
    { catId: 'weapon.sceptre', categoryLabel: 'Sceptre', preferredName: 'Rattling Sceptre' },
    { catId: 'weapon.wand', categoryLabel: 'Wand', preferredName: 'Withered Wand' },
    { catId: 'weapon.staff', categoryLabel: 'Staff', preferredName: 'Ashen Staff' },
  ];

  const samples: BaseTypeDebugSample[] = [];
  const allItems = Object.entries(baseItems)
    .filter(([id, item]) => checkNormalRareDroppableRepoeBase(id, item).ok)
    .map(([, item]) => item);

  for (const target of targets) {
    const matching = allItems.filter(
      (item) => typeof item.item_class === 'string' && ITEM_CLASS_TO_CATEGORY[item.item_class] === target.catId
    );
    if (matching.length === 0) continue;

    const chosen =
      matching.find((item) => item.name?.trim() === target.preferredName) ??
      matching.find((item) => (item.skills_granted?.length ?? 0) > 0 || (item.implicits?.length ?? 0) > 0) ??
      matching[0];

    const chosenName = chosen.name!.trim();
    const resolvedEntry = (basesByCategory[target.catId] ?? []).find((b) => b.name === chosenName);
    const propsKeys =
      chosen.properties && typeof chosen.properties === 'object'
        ? Object.keys(chosen.properties)
        : [];
    const implicits = Array.isArray(chosen.implicits) ? chosen.implicits : [];
    const skillsGranted = Array.isArray(chosen.skills_granted)
      ? chosen.skills_granted.map((s) => s.split('/').pop() ?? s)
      : [];

    samples.push({
      categoryLabel: target.categoryLabel,
      baseName: chosenName,
      propsKeys,
      implicits,
      skillsGranted,
      resolvedSummary: resolvedEntry?.summary ?? `Lvl ${chosen.drop_level ?? 0}`,
    });
  }

  return samples;
}

/**
 * Filters a category's sorted base item list by the active `Defense Base` subtype,
 * while defensively stripping any non-rare/unique-only variant bases.
 */
export function filterBaseItemsForCategory(
  bases: BaseItemEntry[] | undefined,
  category: ItemCategoryMeta,
  defenseSubtype: DefenseSubtype
): BaseItemEntry[] {
  if (!Array.isArray(bases) || bases.length === 0) return [];
  const droppable = bases.filter((b) => isNormalRareDroppableBase(b));
  if (!category.hasDefenseSubtypes || defenseSubtype === 'all') {
    return droppable;
  }
  return droppable.filter((b) => b.defenseSubtype === defenseSubtype);
}

/**
 * Formats a Base Type dropdown option cleanly:
 * e.g. `Expert Steel Plate (Lvl 65 · 245 AR)` or `Expert Steel Plate [STR] (Lvl 65 · 245 AR)` when All is active.
 */
export function formatBaseTypeOptionLabel(
  entry: BaseItemEntry,
  showDefenseTag: boolean
): string {
  const defTag =
    showDefenseTag && entry.defenseSubtype
      ? ` [${getDefenseSubtypeShortLabel(entry.defenseSubtype)}]`
      : '';
  return `${entry.name}${defTag} (${entry.summary})`;
}

/**
 * Rule B: Strictly evaluates RePoE `spawn_weights` in order from index 0 on a SINGLE base item.
 * The FIRST matching tag in `spawn_weights` decides the outcome:
 * - weight > 0 -> allowed (true)
 * - weight <= 0 (e.g. `gloves: 0`, `wand: 0`, `no_attack_mods: 0`, `no_caster_mods: 0`) -> rejected (false)
 */
export function canModSpawnOnBaseItem(
  spawnWeights: RepoeSpawnWeight[] | undefined,
  baseItemTags: Set<string>
): boolean {
  if (!Array.isArray(spawnWeights) || spawnWeights.length === 0) return false;
  for (const sw of spawnWeights) {
    if (baseItemTags.has(sw.tag)) {
      return sw.weight > 0;
    }
  }
  return false;
}

/**
 * Rule C: Evaluates Rule B independently for every matching released base item in the
 * category/subtype and returns the union (true if at least one individual base item allows the mod).
 */
export function canModSpawnOnAnyBase(
  spawnWeights: RepoeSpawnWeight[] | undefined,
  baseItemTagSets: Set<string>[]
): boolean {
  if (!baseItemTagSets || baseItemTagSets.length === 0) return false;
  for (const baseTags of baseItemTagSets) {
    if (canModSpawnOnBaseItem(spawnWeights, baseTags)) {
      return true;
    }
  }
  return false;
}

function isEssenceModCandidate(modId: string, mod: RepoeMod): boolean {
  if (mod.is_essence_only) return true;
  const lowerId = modId.toLowerCase();
  const lowerDomain = (mod.domain ?? '').toLowerCase();
  const lowerType = (mod.type ?? '').toLowerCase();
  const groups = Array.isArray(mod.groups) ? mod.groups : mod.group ? [mod.group] : [];

  if (lowerDomain === 'essence' || lowerId.includes('essence') || lowerType.includes('essence')) {
    return true;
  }
  if (groups.some((g) => g.toLowerCase().includes('essence'))) {
    return true;
  }
  if (
    Array.isArray(mod.spawn_weights) &&
    mod.spawn_weights.some((sw) => sw.weight > 0 && sw.tag.toLowerCase().includes('essence'))
  ) {
    return true;
  }
  return false;
}


function getTierSortMaxValue(tier: ModTier, isRangeMod: boolean): number {
  if (!tier.values || tier.values.length === 0) return 0;
  if (isRangeMod && tier.values.length >= 2) {
    return (Math.abs(tier.values[0].max) + Math.abs(tier.values[1].max)) / 2;
  }
  return Math.max(Math.abs(tier.values[0].max), Math.abs(tier.values[0].min));
}

function getNormalizedEssenceTextKey(text: string): string {
  return stripLocalSuffix(normalizeStatTemplate(text));
}

/**
 * Merges local vs. global variants (e.g. `local_accuracy_rating` + `accuracy_rating` -> `+# to Accuracy Rating`)
 * and deduplicates Essence mods across Prefix/Suffix slots WITHOUT dropping tiers:
 * every Essence tier (`Lesser`, normal, `Greater`, `Perfect`) is preserved, re-sorted, and re-numbered.
 */
function mergeAndDeduplicateEssenceMods(mods: ModDefinition[]): ModDefinition[] {
  const canonicalSlotByStatKey = new Map<string, AffixType>();
  const baseTradeStatByTextKey = new Map<string, { id: string; text?: string }>();

  for (const m of mods) {
    if ((m.pool === 'base' || m.pool === 'desecrated') && (m.affixType === 'prefix' || m.affixType === 'suffix')) {
      const normKey = getNormalizedEssenceTextKey(m.text);
      if (!canonicalSlotByStatKey.has(normKey)) {
        canonicalSlotByStatKey.set(normKey, m.affixType);
      }
      if (m.tradeStatId && !canonicalSlotByStatKey.has(m.tradeStatId)) {
        canonicalSlotByStatKey.set(m.tradeStatId, m.affixType);
      }
      if (m.pool === 'base' && m.tradeStatId && !baseTradeStatByTextKey.has(normKey)) {
        baseTradeStatByTextKey.set(normKey, { id: m.tradeStatId, text: m.tradeStatText });
      }
    }
  }

  const essenceMods: ModDefinition[] = [];
  const nonEssence: ModDefinition[] = [];

  for (const m of mods) {
    if (m.pool !== 'essence') {
      nonEssence.push(m);
    } else {
      essenceMods.push(m);
    }
  }

  if (essenceMods.length <= 1) {
    return [...nonEssence, ...essenceMods];
  }

  // Transitive union-find grouping by shared normalized display text OR shared tradeStatId
  const parent = essenceMods.map((_, i) => i);
  const find = (i: number): number => {
    let curr = i;
    while (parent[curr] !== curr) {
      parent[curr] = parent[parent[curr]];
      curr = parent[curr];
    }
    return curr;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const firstIdxByTextKey = new Map<string, number>();
  const firstIdxByTradeId = new Map<string, number>();

  essenceMods.forEach((m, idx) => {
    const normKey = getNormalizedEssenceTextKey(m.text);
    const prevTextIdx = firstIdxByTextKey.get(normKey);
    if (prevTextIdx !== undefined) {
      union(prevTextIdx, idx);
    } else {
      firstIdxByTextKey.set(normKey, idx);
    }

    if (m.tradeStatId) {
      const prevIdIdx = firstIdxByTradeId.get(m.tradeStatId);
      if (prevIdIdx !== undefined) {
        union(prevIdIdx, idx);
      } else {
        firstIdxByTradeId.set(m.tradeStatId, idx);
      }
    }
  });

  const grouped = new Map<number, ModDefinition[]>();
  essenceMods.forEach((m, idx) => {
    const root = find(idx);
    const list = grouped.get(root);
    if (list) list.push(m);
    else grouped.set(root, [m]);
  });

  const mergedEssence: ModDefinition[] = [];

  for (const group of grouped.values()) {
    if (group.length === 1) {
      mergedEssence.push(group[0]);
      continue;
    }

    const normKey = getNormalizedEssenceTextKey(group[0].text);
    let preferredSlot: AffixType | undefined = canonicalSlotByStatKey.get(normKey);
    if (!preferredSlot) {
      for (const item of group) {
        if (item.tradeStatId && canonicalSlotByStatKey.has(item.tradeStatId)) {
          preferredSlot = canonicalSlotByStatKey.get(item.tradeStatId);
          break;
        }
      }
    }

    const baseTradeInfo = baseTradeStatByTextKey.get(normKey);

    let winner = group[0];
    if (preferredSlot) {
      const slotMatches = group.filter((m) => m.affixType === preferredSlot);
      if (slotMatches.length > 0) {
        winner =
          slotMatches.find((m) => baseTradeInfo && m.tradeStatId === baseTradeInfo.id) ??
          slotMatches.find((m) => m.isLocal) ??
          slotMatches[0];
      }
    } else {
      const preferSuffix = /range|speed|resist|attribute|critical|requirement|accuracy|leech/i.test(
        group[0].text
      );
      winner = [...group].sort((a, b) => {
        if (b.tiers.length !== a.tiers.length) return b.tiers.length - a.tiers.length;
        if (preferSuffix) {
          if (a.affixType === 'suffix' && b.affixType !== 'suffix') return -1;
          if (b.affixType === 'suffix' && a.affixType !== 'suffix') return 1;
        }
        return a.affixType.localeCompare(b.affixType);
      })[0];
    }

    // Merge ALL tiers across all grouped variants (preserving Lesser, normal, Greater, Perfect)
    const mergedTiers: ModTier[] = [];
    const seenTierKeys = new Set<string>();
    const mergedStatIdSet = new Set<string>();

    for (const item of group) {
      for (const sid of item.statIds ?? []) {
        mergedStatIdSet.add(sid);
      }
      for (const tier of item.tiers) {
        const tierKey = `${tier.id}::${tier.name}`;
        if (seenTierKeys.has(tierKey)) continue;
        seenTierKeys.add(tierKey);
        mergedTiers.push(tier);
      }
    }

    const isRangeMod = winner.isRangeMod || group.some((m) => m.isRangeMod);
    mergedTiers.sort((a, b) => {
      const aVal = getTierSortMaxValue(a, isRangeMod);
      const bVal = getTierSortMaxValue(b, isRangeMod);
      if (bVal !== aVal) return bVal - aVal;
      return b.requiredLevel - a.requiredLevel;
    });

    const numberedTiers = mergedTiers.map((t, idx) => ({
      ...t,
      tierNumber: idx + 1,
    }));

    const anyLocal = group.some((m) => m.isLocal);
    const preferredTradeSource =
      (baseTradeInfo
        ? group.find((m) => m.tradeStatId === baseTradeInfo.id)
        : undefined) ??
      (anyLocal
        ? group.find((m) => m.tradeStatId && m.tradeStatText && /\(local\)/i.test(m.tradeStatText))
        : undefined) ??
      (winner.tradeStatId ? winner : group.find((m) => Boolean(m.tradeStatId)));

    mergedEssence.push({
      ...winner,
      isRangeMod,
      isLocal: anyLocal,
      statIds: Array.from(mergedStatIdSet),
      tiers: numberedTiers,
      tradeStatId: preferredTradeSource?.tradeStatId ?? winner.tradeStatId,
      tradeStatText: preferredTradeSource?.tradeStatText ?? winner.tradeStatText,
    });
  }

  return [...nonEssence, ...mergedEssence];
}

const OTHERWORLDLY_SPAWN_TAG_RE = /^(?:breach_desecration|otherworldly)/i;
const GENESIS_TREE_SPAWN_TAG_RE = /^genesis_tree_/i;

function getOtherworldlySpawnTags(mod: RepoeMod): string[] {
  if (!Array.isArray(mod.spawn_weights) || mod.spawn_weights.length === 0) return [];
  const tags: string[] = [];
  for (const sw of mod.spawn_weights) {
    if (sw && sw.weight > 0 && typeof sw.tag === 'string' && OTHERWORLDLY_SPAWN_TAG_RE.test(sw.tag)) {
      tags.push(sw.tag);
    }
  }
  return tags;
}

function getGenesisTreeSpawnTags(mod: RepoeMod): string[] {
  if (!Array.isArray(mod.spawn_weights) || mod.spawn_weights.length === 0) return [];
  const tags: string[] = [];
  for (const sw of mod.spawn_weights) {
    if (sw && sw.weight > 0 && typeof sw.tag === 'string' && GENESIS_TREE_SPAWN_TAG_RE.test(sw.tag)) {
      tags.push(sw.tag);
    }
  }
  return tags;
}

function isCategoryEligibleForOtherworldlyMod(cat: ItemCategoryMeta, mod: RepoeMod): boolean {
  const weights = mod.spawn_weights ?? [];
  const explicitPositiveTags = weights
    .filter(
      (sw) =>
        sw &&
        sw.weight > 0 &&
        typeof sw.tag === 'string' &&
        sw.tag.toLowerCase() !== 'default' &&
        !OTHERWORLDLY_SPAWN_TAG_RE.test(sw.tag)
    )
    .map((sw) => sw.tag.toLowerCase());

  if (explicitPositiveTags.length > 0) {
    // Explicit slot tags exist alongside the Otherworldly tag — let base tag evaluation decide
    return true;
  }

  // Pure virtual-tag Otherworldly mod (e.g. `{ ring: 0, belt: 0, breach_desecration: 1, default: 0 }`).
  // Infer eligible category group(s) dynamically from sibling `weight: 0` exclusions.
  const zeroTags = weights
    .filter(
      (sw) =>
        sw &&
        sw.weight === 0 &&
        typeof sw.tag === 'string' &&
        sw.tag.toLowerCase() !== 'default'
    )
    .map((sw) => sw.tag.toLowerCase());

  if (zeroTags.length === 0) {
    return cat.group === 'jewellery';
  }

  const matchedGroups = new Set<ItemCategoryGroup>();
  for (const zt of zeroTags) {
    if (zt === 'ring' || zt === 'amulet' || zt === 'belt' || zt.includes('jewellery') || zt.includes('jewelry')) {
      matchedGroups.add('jewellery');
    } else if (
      zt === 'helmet' ||
      zt === 'body_armour' ||
      zt === 'gloves' ||
      zt === 'boots' ||
      zt === 'armour'
    ) {
      matchedGroups.add('armour');
    } else if (zt === 'shield' || zt === 'quiver' || zt === 'focus' || zt === 'buckler') {
      matchedGroups.add('offhand');
    } else if (zt.includes('jewel')) {
      matchedGroups.add('jewel');
    } else if (
      zt.includes('weapon') ||
      zt === 'bow' ||
      zt === 'crossbow' ||
      zt === 'wand' ||
      zt === 'staff' ||
      zt === 'sceptre' ||
      zt === 'spear' ||
      zt === 'quarterstaff' ||
      zt === 'talisman' ||
      zt.includes('sword') ||
      zt.includes('axe') ||
      zt.includes('mace') ||
      zt.includes('dagger') ||
      zt.includes('claw') ||
      zt.includes('flail')
    ) {
      matchedGroups.add('weapon');
    }
  }

  if (matchedGroups.size === 0) {
    return cat.group === 'jewellery';
  }
  return matchedGroups.has(cat.group);
}

function getEligibleGenesisTagsForCategory(cat: ItemCategoryMeta, genesisTags: string[]): string[] {
  const matched: string[] = [];
  for (const tag of genesisTags) {
    const lower = tag.toLowerCase();
    if (lower === 'genesis_tree_caster' || lower === 'genesis_tree_minion') {
      if (cat.id === 'accessory.ring' || cat.id === 'accessory.belt') {
        matched.push(tag);
      }
      continue;
    }
    if (lower.includes('amulet')) {
      if (cat.id === 'accessory.amulet') matched.push(tag);
      continue;
    }
    if (lower.includes('ring')) {
      if (cat.id === 'accessory.ring') matched.push(tag);
      continue;
    }
    if (lower.includes('belt')) {
      if (cat.id === 'accessory.belt') matched.push(tag);
      continue;
    }
    if (lower.includes('jewellery') || lower.includes('jewelry')) {
      if (cat.group === 'jewellery') matched.push(tag);
      continue;
    }
    if (lower.includes('armour') || lower.includes('armor')) {
      if (cat.group === 'armour') matched.push(tag);
      continue;
    }
    if (lower.includes('offhand') || lower.includes('shield') || lower.includes('focus') || lower.includes('quiver')) {
      if (cat.group === 'offhand') matched.push(tag);
      continue;
    }
    if (lower.includes('weapon')) {
      if (cat.group === 'weapon') matched.push(tag);
      continue;
    }
    if (lower.includes('jewel')) {
      if (cat.group === 'jewel') matched.push(tag);
      continue;
    }
    // Generic future genesis_tree_* tag: allow standard gear slots (rings/belts/jewellery/armour/weapons/offhand)
    if (
      cat.group === 'jewellery' ||
      cat.group === 'armour' ||
      cat.group === 'offhand' ||
      cat.group === 'weapon' ||
      cat.group === 'jewel'
    ) {
      matched.push(tag);
    }
  }
  return matched;
}

function appendVirtualTags(baseTags: Set<string>, virtualTags: string[]): Set<string> {
  if (virtualTags.length === 0) return baseTags;
  const set = new Set(baseTags);
  for (const vt of virtualTags) set.add(vt);
  return set;
}

function classifyModPool(modId: string, mod: RepoeMod): { pool: ModPoolType; poolLabel?: string } {
  const lowerId = modId.toLowerCase();
  const lowerDomain = (mod.domain ?? '').toLowerCase();

  if (mod.generation_type === 'corrupted') {
    return { pool: 'corrupted', poolLabel: 'Vaal Implicit' };
  }
  if (lowerDomain === 'area' && mod.generation_type === 'instilled') {
    return { pool: 'corrupted', poolLabel: 'Instilled Delirium' };
  }
  if (lowerDomain === 'area') {
    return { pool: 'base' };
  }
  // Dedicated non-gear domains (Flasks/Charms, Precursor Tablets, Sanctum Relics) keep all
  // natural prefixes & suffixes cleanly in the Base pool (e.g. Breach/Delirium/Ritual/Abyss tablets).
  if (lowerDomain === 'tablet' || lowerDomain === 'flask' || lowerDomain === 'sanctum_relic') {
    return { pool: 'base' };
  }
  if (getOtherworldlySpawnTags(mod).length > 0) {
    return { pool: 'otherworldly', poolLabel: 'Otherworldly' };
  }
  if (lowerDomain === 'desecrated' || lowerId.includes('desecrat') || lowerId.includes('abyss')) {
    return { pool: 'desecrated', poolLabel: 'Desecrated' };
  }
  if (isEssenceModCandidate(modId, mod)) {
    return { pool: 'essence', poolLabel: 'Essence' };
  }
  if (lowerId.includes('corrupt') || lowerId.includes('vaal')) {
    return { pool: 'corrupted', poolLabel: 'Vaal Implicit' };
  }
  if (
    lowerId.includes('delirium') ||
    lowerId.includes('breach') ||
    lowerId.includes('ritual') ||
    lowerId.includes('expedition') ||
    lowerId.includes('special') ||
    lowerDomain === 'crafted'
  ) {
    return { pool: 'special', poolLabel: 'Special Pool' };
  }
  return { pool: 'base' };
}

/**
 * Determines whether a mod represents a LOCAL weapon/armour item property so Trade matching
 * strictly prioritizes `(Local)` stat IDs.
 */
function detectIsLocalMod(
  statIds: string[],
  text: string,
  cat: ItemCategoryMeta
): boolean {
  if (cat.group === 'jewellery') return false;
  if (!(cat.isWeapon || cat.group === 'armour' || cat.group === 'offhand')) return false;

  if (statIds.some((id) => /^local_/i.test(id))) return true;

  const lower = text.toLowerCase();
  if (cat.isWeapon) {
    if (cat.id === 'weapon.sceptre' && /#% increased spirit\b/.test(lower)) return true;
    if (/#% increased physical damage\b/.test(lower)) return true;
    if (/^adds # to # (?:physical|fire|cold|lightning|chaos) damage$/i.test(lower)) return true;
    if (/#% increased attack speed\b/.test(lower)) return true;
    if (/\+#% to critical (?:hit|strike) chance\b/.test(lower)) return true;
    if (/#% increased critical (?:hit|strike) chance\b/.test(lower)) return true;
  }

  if (cat.group === 'armour' || cat.group === 'offhand') {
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

/**
 * Infers standard PoE 2 value-scaling index_handlers from known RePoE stat ID suffixes
 * when `stat_translations` is unavailable or empty (e.g. Patch 1.0 `per_minute` regen -> `/ 60`).
 */
export function inferKnownStatScaleHandlers(statId: string): string[] {
  const lower = statId.toLowerCase();
  if (lower.endsWith('_per_minute') || lower.includes('_per_minute_')) {
    return ['per_minute_to_per_second'];
  }
  if (lower.endsWith('_permyriad') || lower.includes('_permyriad_')) {
    return ['divide_by_one_hundred'];
  }
  if (lower.endsWith('_ms') || lower.endsWith('_milliseconds')) {
    return ['milliseconds_to_seconds'];
  }
  if (lower.endsWith('_tenths_of_a_second')) {
    return ['divide_by_ten'];
  }
  return [];
}

const CONSTANT_NUMBER_PREFIX_RE =
  /\b(?:per|for|every|within|last|past|first|next|after|before|at\s+least|up\s+to|maximum\s+of|minimum\s+of)\s+$/i;

function approxMatchesStatMagnitude(num: number, stat?: RepoeModStat): boolean {
  if (!stat) return false;
  const target = Math.abs(num);
  const rawMin = Math.abs(stat.min);
  const rawMax = Math.abs(stat.max);
  const candidates = [
    rawMin,
    rawMax,
    rawMin / 60,
    rawMax / 60,
    rawMin / 100,
    rawMax / 100,
    rawMin / 10,
    rawMax / 10,
    rawMin / 1000,
    rawMax / 1000,
  ];
  return candidates.some((c) => Math.abs(c - target) <= 0.05);
}

/**
 * Templatizes a pre-rendered PoE 2 `mods.min.json` `mod.text` string into clean `#` placeholders
 * and extracts the already-scaled `[min, max]` roll ranges (preserving constant numbers such as
 * `per 10 Dexterity` or `for 4 seconds`, splitting multi-line hybrid mods, and normalizing reversed ranges).
 */
export function parseRepoeModText(
  rawModText: string,
  stats: RepoeModStat[]
): {
  text: string;
  statTexts: string[];
  isRangeMod: boolean;
  isHybrid: boolean;
  values: Array<{ min: number; max: number }>;
} | null {
  if (typeof rawModText !== 'string' || !rawModText.trim()) return null;

  const rawLines = rawModText
    .split(/\r?\n/)
    .map((line) => cleanPoe2Markup(line))
    .filter(Boolean);

  if (rawLines.length === 0) return null;

  const statTexts: string[] = [];
  const extractedValues: Array<{ min: number; max: number }> = [];
  let hasAddsDamageRange = false;
  let statCursor = 0;

  // Estimate expected stat count per line (handles 2-stat "Adds X to Y" lines cleanly)
  const expectedPerLine = rawLines.map((line) =>
    /\bAdds\s+(?:\(\s*-?\d+(?:\.\d+)?\s*(?:-|to)\s*-?\d+(?:\.\d+)?\s*\)|-?\d+(?:\.\d+)?)\s+to\s+(?:\(\s*-?\d+(?:\.\d+)?\s*(?:-|to)\s*-?\d+(?:\.\d+)?\s*\)|-?\d+(?:\.\d+)?)/i.test(
      line
    )
      ? 2
      : 1
  );

  for (let lineIdx = 0; lineIdx < rawLines.length; lineIdx++) {
    let line = rawLines[lineIdx];
    const lineValues: Array<{ min: number; max: number }> = [];
    const expectedCount =
      rawLines.length === 1 ? Math.max(stats.length, expectedPerLine[lineIdx]) : expectedPerLine[lineIdx];

    // 1. Handle dual-endpoint "Adds X to Y ..." damage ranges first
    const addsRangeRe =
      /\b(Adds\s+)(?:\(\s*(-?\d+(?:\.\d+)?)\s*(?:-|to)\s*(-?\d+(?:\.\d+)?)\s*\)|(-?\d+(?:\.\d+)?))(\s+to\s+)(?:\(\s*(-?\d+(?:\.\d+)?)\s*(?:-|to)\s*(-?\d+(?:\.\d+)?)\s*\)|(-?\d+(?:\.\d+)?))/i;
    const addsMatch = addsRangeRe.exec(line);
    if (addsMatch) {
      const a1 = Number(addsMatch[2] ?? addsMatch[4]);
      const a2 = Number(addsMatch[3] ?? addsMatch[4]);
      const b1 = Number(addsMatch[6] ?? addsMatch[8]);
      const b2 = Number(addsMatch[7] ?? addsMatch[8]);
      if (Number.isFinite(a1) && Number.isFinite(a2) && Number.isFinite(b1) && Number.isFinite(b2)) {
        hasAddsDamageRange = true;
        lineValues.push(
          { min: roundScaledValue(Math.min(a1, a2)), max: roundScaledValue(Math.max(a1, a2)) },
          { min: roundScaledValue(Math.min(b1, b2)), max: roundScaledValue(Math.max(b1, b2)) }
        );
        line =
          line.slice(0, addsMatch.index) +
          `${addsMatch[1]}#${addsMatch[5]}#` +
          line.slice(addsMatch.index + addsMatch[0].length);
      }
    }

    // 2. Replace all remaining parenthesized roll ranges `(a-b)` or `(a to b)` -> `#`
    const parenRangeRe = /\(\s*(-?\d+(?:\.\d+)?)\s*(?:-|to)\s*(-?\d+(?:\.\d+)?)\s*\)/gi;
    line = line.replace(parenRangeRe, (_full, rawA: string, rawB: string) => {
      const a = Number(rawA);
      const b = Number(rawB);
      if (Number.isFinite(a) && Number.isFinite(b)) {
        lineValues.push({
          min: roundScaledValue(Math.min(a, b)),
          max: roundScaledValue(Math.max(a, b)),
        });
      }
      return '#';
    });

    // 3. If fixed-roll stats (min === max, rendered without parens like "+1 to Trap Limit" or "15% reduced Attribute Requirements")
    //    still need placeholders on this line, replace matching non-constant standalone numbers with `#`.
    while (lineValues.length < expectedCount) {
      const expectedStat = stats[statCursor + lineValues.length];
      const numRe = /(?<![a-zA-Z0-9.#])(-?\d+(?:\.\d+)?)(?![a-zA-Z0-9.])/g;
      const matches: Array<{ index: number; length: number; raw: string; val: number; isConstantCtx: boolean }> = [];
      let m: RegExpExecArray | null;
      while ((m = numRe.exec(line)) !== null) {
        const val = Number(m[1]);
        if (!Number.isFinite(val)) continue;
        const prefix = line.slice(0, m.index);
        matches.push({
          index: m.index,
          length: m[0].length,
          raw: m[0],
          val,
          isConstantCtx: CONSTANT_NUMBER_PREFIX_RE.test(prefix),
        });
      }
      if (matches.length === 0) break;

      const chosen =
        matches.find((c) => !c.isConstantCtx && approxMatchesStatMagnitude(c.val, expectedStat)) ??
        matches.find((c) => !c.isConstantCtx) ??
        (lineValues.length === 0
          ? matches.find((c) => approxMatchesStatMagnitude(c.val, expectedStat))
          : undefined);

      if (!chosen) break;

      const absVal = roundScaledValue(Math.abs(chosen.val));
      // If the raw token carried a leading '-' and wasn't preceded by '+' (e.g. "-5%"), normalize to signed value or positive magnitude
      const replacement = chosen.raw.startsWith('-') ? '-#' : '#';
      line =
        line.slice(0, chosen.index) +
        replacement +
        line.slice(chosen.index + chosen.length);
      lineValues.push({
        min: chosen.raw.startsWith('-') ? roundScaledValue(chosen.val) : absVal,
        max: chosen.raw.startsWith('-') ? roundScaledValue(chosen.val) : absVal,
      });
    }

    const cleanedLine = line.replace(/\s+/g, ' ').trim();
    if (cleanedLine) {
      statTexts.push(cleanedLine);
    }
    extractedValues.push(...lineValues);
    statCursor += Math.max(lineValues.length, expectedCount);
  }

  if (statTexts.length === 0) return null;

  const isRangeMod =
    stats.length === 2 &&
    statTexts.length === 1 &&
    (hasAddsDamageRange || /#\s+to\s+#/i.test(statTexts[0]));
  const isSingleLineSingleValue =
    statTexts.length === 1 && !isRangeMod && extractedValues.length === 1;
  const nonZeroStats = stats.filter((s) => s.min !== 0 || s.max !== 0);
  const isSingleLineFixedFlagWithSentinel =
    statTexts.length === 1 &&
    !isRangeMod &&
    extractedValues.length === 0 &&
    stats.length >= 2 &&
    nonZeroStats.length === 1;

  // Align values array with stats.length (prefer already-scaled extracted values;
  // for single-line single-value mods with hidden companion stats like Precursor Tablets,
  // keep only the single visible roll value so no bogus "/ 0" or HYBRID badge appears).
  const values: Array<{ min: number; max: number }> =
    isSingleLineSingleValue || extractedValues.length === stats.length
      ? extractedValues
      : isSingleLineFixedFlagWithSentinel
        ? nonZeroStats.map((s) => {
            const handlers = inferKnownStatScaleHandlers(s.id);
            return scaleStatRange(s.min, s.max, handlers.length > 0 ? handlers : undefined);
          })
        : stats.map((s, idx) => {
            const ext = extractedValues[idx];
            if (ext) return ext;
            const handlers = inferKnownStatScaleHandlers(s.id);
            return scaleStatRange(s.min, s.max, handlers.length > 0 ? handlers : undefined);
          });

  const isHybrid =
    statTexts.length >= 2 ||
    (!isRangeMod && !isSingleLineSingleValue && !isSingleLineFixedFlagWithSentinel && stats.length >= 2);
  const text = cleanPoe2Markup(statTexts.join(' / '));

  return {
    text,
    statTexts,
    isRangeMod,
    isHybrid,
    values,
  };
}

function formatSingleFallbackStat(
  s: RepoeModStat,
  fallbackTemplatesByStatId?: Map<string, string>
): {
  text: string;
  value: { min: number; max: number };
  usedRawFallback: boolean;
} {
  const knownHandlers = inferKnownStatScaleHandlers(s.id);
  const builtin = BUILTIN_STAT_FALLBACKS[s.id];
  if (builtin) {
    const isNeg = Math.max(s.min, s.max) < 0;
    if (isNeg && builtin.negative) {
      const value = builtin.negateOnNegative
        ? scaleStatRange(s.min, s.max, [...knownHandlers, 'negate'])
        : scaleStatRange(s.min, s.max, knownHandlers.length > 0 ? knownHandlers : undefined);
      return { text: builtin.negative, value, usedRawFallback: false };
    }
    return {
      text: builtin.positive,
      value: scaleStatRange(s.min, s.max, knownHandlers.length > 0 ? knownHandlers : undefined),
      usedRawFallback: false,
    };
  }

  const learnedTemplate = fallbackTemplatesByStatId?.get(s.id);
  if (learnedTemplate) {
    return {
      text: learnedTemplate,
      value: scaleStatRange(s.min, s.max, knownHandlers.length > 0 ? knownHandlers : undefined),
      usedRawFallback: false,
    };
  }

  const isPct = s.id.includes('_%') || s.id.endsWith('_pct');
  const cleaned = s.id
    .replace(/^local_/, '')
    .replace(/_+%$/, '')
    .replace(/_%$/, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (l) => l.toUpperCase());

  return {
    text: isPct ? `#% ${cleaned}` : `+# ${cleaned}`,
    value: scaleStatRange(s.min, s.max, knownHandlers.length > 0 ? knownHandlers : undefined),
    usedRawFallback: true,
  };
}

function formatModTextAndScale(
  stats: RepoeModStat[],
  translations: {
    byCombo: Map<string, CompiledEnglishVariant[]>;
    bySingle: Map<string, CompiledEnglishVariant[]>;
  },
  rawModText?: string,
  fallbackTemplatesByStatId?: Map<string, string>
): {
  text: string;
  statTexts: string[];
  isRangeMod: boolean;
  isHybrid: boolean;
  isFallbackText: boolean;
  values: Array<{ min: number; max: number }>;
} {
  if (!stats || stats.length === 0) {
    return {
      text: '',
      statTexts: [],
      isRangeMod: false,
      isHybrid: false,
      isFallbackText: false,
      values: [],
    };
  }

  const statIds = stats.map((s) => s.id);
  const comboKey = statIds.join('|');
  const comboVariants = translations.byCombo.get(comboKey);

  // Tier 1: Non-empty RePoE stat_translations combo match
  if (comboVariants && comboVariants.length > 0) {
    const chosen = selectBestVariant(comboVariants, stats);
    if (chosen) {
      const isRange = stats.length === 2 && /#\s+to\s+#/i.test(chosen.template);
      const isHybrid = stats.length >= 2 && !isRange;
      const values = stats.map((s, idx) =>
        scaleStatRange(s.min, s.max, chosen.indexHandlers[idx])
      );
      return {
        text: chosen.template,
        statTexts: chosen.lines,
        isRangeMod: isRange,
        isHybrid,
        isFallbackText: false,
        values,
      };
    }
  }

  // Tier 2: Pre-rendered `mod.text` shipped directly inside RePoE `mods.min.json`
  // (automatically recovers exact Patch 1.0 English text & already-scaled values when stat_translations is empty)
  if (rawModText && rawModText.trim()) {
    const parsedFromModText = parseRepoeModText(rawModText, stats);
    if (parsedFromModText && parsedFromModText.text) {
      return {
        text: parsedFromModText.text,
        statTexts: parsedFromModText.statTexts,
        isRangeMod: parsedFromModText.isRangeMod,
        isHybrid: parsedFromModText.isHybrid,
        isFallbackText: false,
        values: parsedFromModText.values,
      };
    }
  }

  // Check if 2-stat min/max damage pair without combo translation or mod.text
  if (stats.length === 2 && statIds[0].includes('minimum') && statIds[1].includes('maximum')) {
    const learnedRange = fallbackTemplatesByStatId?.get(statIds[0]);
    const values = stats.map((s) => {
      const singleVariants = translations.bySingle.get(s.id);
      const chosen = singleVariants ? selectBestVariant(singleVariants, [s]) : null;
      const handlers = chosen?.indexHandlers[0] ?? inferKnownStatScaleHandlers(s.id);
      return scaleStatRange(s.min, s.max, handlers.length > 0 ? handlers : undefined);
    });
    if (learnedRange && /#\s+to\s+#/i.test(learnedRange)) {
      const cleanLearned = cleanPoe2Markup(learnedRange);
      return {
        text: cleanLearned,
        statTexts: [cleanLearned],
        isRangeMod: true,
        isHybrid: false,
        isFallbackText: false,
        values,
      };
    }
    const cleanName = statIds[0]
      .replace(/^local_/, '')
      .replace(/minimum_/, '')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (l) => l.toUpperCase());
    const text = cleanPoe2Markup(`Adds # to # ${cleanName}`);
    return {
      text,
      statTexts: [text],
      isRangeMod: true,
      isHybrid: false,
      isFallbackText: true,
      values,
    };
  }

  let usedFallback = false;
  const parts: string[] = [];
  const values: Array<{ min: number; max: number }> = [];

  for (const s of stats) {
    const singleVariants = translations.bySingle.get(s.id);
    const chosen = singleVariants ? selectBestVariant(singleVariants, [s]) : null;
    if (chosen) {
      parts.push(chosen.template);
      values.push(scaleStatRange(s.min, s.max, chosen.indexHandlers[0]));
    } else {
      const fb = formatSingleFallbackStat(s, fallbackTemplatesByStatId);
      if (fb.usedRawFallback) usedFallback = true;
      parts.push(fb.text);
      values.push(fb.value);
    }
  }

  const isHybrid = stats.length >= 2;
  const joined = cleanPoe2Markup(parts.join(' / '));

  return {
    text: joined,
    statTexts: parts,
    isRangeMod: false,
    isHybrid,
    isFallbackText: usedFallback,
    values,
  };
}

export interface RepoeParseInput {
  baseItems: Record<string, RepoeBaseItem>;
  mods: Record<string, RepoeMod>;
  statTranslations: RepoeTranslationEntry[];
  essences?: Record<string, RepoeEssenceEntry> | null;
  pob2Essences?: Record<string, RepoeEssenceEntry> | null;
  pob2EssenceMeta?: {
    sourceUrl: string | null;
    branchUsed: string | null;
    totalEssencesParsed: number;
    totalModMappings: number;
    warning?: string | null;
  } | null;
  pob2UniquesFiles?: Array<{ fileName: string; luaText: string }> | null;
  pob2ModVeiledLuaText?: string | null;
  pob2UniquesMeta?: Omit<Pob2UniquesDiagnostics, 'totalUniquesParsed'> | null;
  existingUniques?: UniqueItemRecord[];
  repoeDiagnostics?: RepoeFilesDiagnostics;
  skillDisplayNames?: Record<string, string>;
  tradeStats: TradeStatEntry[];
  tradeCategories?: TradeCategoryOption[];
  tradeCategoriesSource?: string | null;
  sourceTimestamps?: DatabaseSourceTimestamps;
  manualMappings: ManualStatMappings;
  emptyPrefixStatId?: string;
  emptySuffixStatId?: string;
  repoeBaseUrl: string;
  tradeStatsSource: string;
}

interface ModFamilyBucket {
  group: string;
  text: string;
  statTexts: string[];
  affixType: AffixType;
  pool: ModPoolType;
  poolLabel?: string;
  essenceOrigin?: 'pob2' | 'repoe';
  isRangeMod: boolean;
  isHybrid: boolean;
  isLocal: boolean;
  isFallbackText: boolean;
  statIds: string[];
  defenseSet: Set<DefenseSubtype>;
  eligibleBaseNamesSet: Set<string>;
  spawnWeights?: RepoeSpawnWeight[];
  tiers: ModTier[];
  seenTierIds: Set<string>;
}

/**
 * Transforms raw RePoE PoE 2 JSON files (plus optional Path of Building PoE 2 Essence.lua mappings)
 * into a compact, category-indexed ModDatabase ready for IndexedDB persistence.
 */
export function parseRepoeToDatabase(input: RepoeParseInput): ModDatabase {
  const {
    baseItems,
    mods,
    statTranslations,
    essences,
    pob2Essences,
    pob2EssenceMeta,
    pob2UniquesFiles,
    pob2ModVeiledLuaText,
    pob2UniquesMeta,
    existingUniques,
    repoeDiagnostics,
    skillDisplayNames,
    tradeStats,
    tradeCategories,
    tradeCategoriesSource,
    sourceTimestamps,
    manualMappings = {},
    emptyPrefixStatId,
    emptySuffixStatId,
    repoeBaseUrl = '',
    tradeStatsSource = '',
  } = input;

  const translations = buildTranslationMap(statTranslations);
  const discovered = discoverCategoriesFromBaseItems(baseItems, tradeCategories);
  const allCategories = discovered.categories;
  const baseProfiles = buildCategoryBaseProfiles(
    baseItems,
    allCategories,
    discovered.itemClassToCategoryId
  );
  const allStrippedNonRare: StrippedBaseDebugSample[] = [];
  const basesByCategory = extractCategoryBaseItems(baseItems, {
    mods,
    compiledTranslations: translations,
    skillDisplayNames,
    categories: allCategories,
    itemClassToCategoryId: discovered.itemClassToCategoryId,
    onStrippedNonRareBase: (sample) => {
      allStrippedNonRare.push(sample);
    },
  });
  const strippedNonRareBases: StrippedBasesDiagnostics | undefined =
    allStrippedNonRare.length > 0
      ? (() => {
          const priorityScore = (s: StrippedBaseDebugSample): number => {
            const lower = s.name.toLowerCase();
            if (lower === 'runeforged conqueror plate') return 100;
            if (lower === 'runemastered stocky mitts') return 95;
            if (lower.startsWith('runeforged ')) return 80;
            if (lower.startsWith('runemastered ')) return 75;
            if (s.releaseState === 'unique_only') return 60;
            return 20;
          };
          const sortedSamples = [...allStrippedNonRare].sort(
            (a, b) => priorityScore(b) - priorityScore(a) || a.name.localeCompare(b.name)
          );
          const dedupSamples: StrippedBaseDebugSample[] = [];
          const seenIds = new Set<string>();
          for (const s of sortedSamples) {
            if (seenIds.has(s.id)) continue;
            seenIds.add(s.id);
            dedupSamples.push(s);
            if (dedupSamples.length >= 3) break;
          }
          return {
            count: allStrippedNonRare.length,
            samples: dedupSamples,
          };
        })()
      : undefined;
  const casterBaseSamples = collectCasterBaseDebugSamples(baseItems, basesByCategory);
  const statIndex = buildStatLookupIndex(tradeStats);

  // Build secondary stat-ID -> clean English template map from Trade stats (`repoeStatId`)
  // and single-stat mods with pre-rendered `mod.text` for mods that lack `mod.text`
  const fallbackTemplatesByStatId = new Map<string, string>();
  for (const entry of tradeStats) {
    if (entry.repoeStatId && !fallbackTemplatesByStatId.has(entry.repoeStatId)) {
      const label = cleanPoe2Markup(entry.text);
      if (label) fallbackTemplatesByStatId.set(entry.repoeStatId, label);
    }
  }
  for (const rawMod of Object.values(mods)) {
    if (!rawMod?.text || !rawMod.stats || rawMod.stats.length !== 1) continue;
    const sid = rawMod.stats[0].id;
    if (fallbackTemplatesByStatId.has(sid)) continue;
    const parsed = parseRepoeModText(rawMod.text, rawMod.stats);
    if (parsed && parsed.statTexts.length === 1 && parsed.statTexts[0]) {
      fallbackTemplatesByStatId.set(sid, parsed.statTexts[0]);
    }
  }

  const hasPob2EssenceMap = Boolean(
    pob2Essences && typeof pob2Essences === 'object' && Object.keys(pob2Essences).length > 0
  );
  const hasRepoeEssenceMap = Boolean(
    essences && typeof essences === 'object' && Object.keys(essences).length > 0
  );
  const activeEssenceMap = hasPob2EssenceMap
    ? pob2Essences
    : hasRepoeEssenceMap
      ? essences
      : null;
  const activeEssenceOrigin: 'pob2' | 'repoe' | undefined = hasPob2EssenceMap
    ? 'pob2'
    : hasRepoeEssenceMap
      ? 'repoe'
      : undefined;
  const essenceSource: EssenceSourceMode = hasPob2EssenceMap
    ? 'pob2'
    : hasRepoeEssenceMap
      ? 'exact'
      : 'custom';

  const bucketsByCategory = new Map<string, Map<string, ModFamilyBucket>>();
  const categoryById = new Map<string, ItemCategoryMeta>();
  for (const cat of allCategories) {
    bucketsByCategory.set(cat.id, new Map());
    categoryById.set(cat.id, cat);
  }

  const addModToBucket = (params: {
    cat: ItemCategoryMeta;
    modId: string;
    mod: RepoeMod;
    affixType: AffixType;
    pool: ModPoolType;
    poolLabel?: string;
    essenceOrigin?: 'pob2' | 'repoe';
    eligibleDefenses?: DefenseSubtype[];
    eligibleBaseNames?: string[];
    tierNameOverride?: string;
  }): { added: boolean; skipReason?: string } => {
    const {
      cat,
      modId,
      mod,
      affixType,
      pool,
      poolLabel,
      essenceOrigin,
      eligibleDefenses = [],
      eligibleBaseNames = [],
      tierNameOverride,
    } = params;
    if (!mod.stats || mod.stats.length === 0) {
      return { added: false, skipReason: 'Mod has no stats array' };
    }

    const effectiveStats =
      cat.id === 'map.waystone'
        ? mod.stats.filter(
            (s) =>
              Boolean(s.id) &&
              !WAYSTONE_INTERNAL_STAT_RE.test(s.id) &&
              !(s.min === 0 && s.max === 0)
          )
        : mod.stats;
    if (effectiveStats.length === 0) {
      return { added: false, skipReason: 'Waystone mod has only internal header/art stats' };
    }

    const { text, statTexts, isRangeMod, isHybrid, isFallbackText, values } = formatModTextAndScale(
      effectiveStats,
      translations,
      cat.id === 'map.waystone' ? undefined : mod.text,
      fallbackTemplatesByStatId
    );
    if (!text) {
      return { added: false, skipReason: 'Empty translated stat description' };
    }
    if (values.every((v) => v.min === 0 && v.max === 0)) {
      return { added: false, skipReason: 'All stat roll values are 0' };
    }

    const statIds = effectiveStats.map((s) => s.id);
    const isLocal = detectIsLocalMod(statIds, text, cat);
    const group = (Array.isArray(mod.groups) && mod.groups[0]) || mod.group || modId;

    // For Essence pool, group by normalized display label so local vs. global stat variants
    // (e.g. local_accuracy_rating + accuracy_rating -> "+# to Accuracy Rating") merge cleanly.
    // For Base/Desecrated/Vaal pools, group strictly by full sorted stat-ID tuple so pure and
    // hybrid mods never collide.
    let familyKey: string;
    if (pool === 'essence') {
      const essenceTextKey =
        isHybrid && statTexts.length >= 2
          ? statTexts
              .map((line) => getNormalizedEssenceTextKey(line))
              .sort()
              .join('|')
          : getNormalizedEssenceTextKey(text);
      familyKey = `${pool}::${affixType}::${essenceTextKey}`;
    } else {
      const sortedStatIdsKey = [...statIds].sort().join('|');
      const canonicalTextKey =
        statIds.length >= 2 && statTexts.length === statIds.length
          ? statIds
              .map((id, i) => `${id}=${(statTexts[i] ?? '').toLowerCase()}`)
              .sort()
              .join('|')
          : text.toLowerCase();
      familyKey = `${pool}::${affixType}::${sortedStatIdsKey}::${canonicalTextKey}`;
    }

    const catMap = bucketsByCategory.get(cat.id)!;
    let family = catMap.get(familyKey);
    if (!family) {
      family = {
        group,
        text,
        statTexts,
        affixType,
        pool,
        poolLabel,
        essenceOrigin,
        isRangeMod,
        isHybrid,
        isLocal,
        isFallbackText,
        statIds: [...statIds],
        defenseSet: new Set<DefenseSubtype>(),
        eligibleBaseNamesSet: new Set<string>(),
        spawnWeights:
          cat.hasBaseTypeTagFiltering && Array.isArray(mod.spawn_weights) && mod.spawn_weights.length > 0
            ? mod.spawn_weights.map((sw) => ({ tag: sw.tag, weight: sw.weight }))
            : undefined,
        tiers: [],
        seenTierIds: new Set<string>(),
      };
      catMap.set(familyKey, family);
    } else if (pool === 'essence') {
      // Preserve local awareness and union of statIds when merging local + global Essence tiers
      if (isLocal) family.isLocal = true;
      for (const sid of statIds) {
        if (!family.statIds.includes(sid)) {
          family.statIds.push(sid);
        }
      }
    }

    for (const def of eligibleDefenses) {
      family.defenseSet.add(def);
    }
    for (const bn of eligibleBaseNames) {
      family.eligibleBaseNamesSet.add(bn);
    }

    const tierDedupKey = pool === 'essence' && tierNameOverride ? `${modId}::${tierNameOverride}` : modId;
    if (family.seenTierIds.has(tierDedupKey)) {
      return { added: false, skipReason: 'Duplicate tier entry in bucket' };
    }
    family.seenTierIds.add(tierDedupKey);

    // Align multi-stat tier values to the bucket's canonical statIds order in case tiers list stats in different order
    let alignedValues = values;
    if (isHybrid && statIds.length >= 2 && statIds.length === family.statIds.length) {
      const orderDiffers = statIds.some((id, idx) => id !== family!.statIds[idx]);
      if (orderDiffers) {
        const valueByStatId = new Map<string, { min: number; max: number }>();
        statIds.forEach((id, idx) => {
          if (values[idx]) valueByStatId.set(id, values[idx]);
        });
        const reordered = family.statIds.map((id) => valueByStatId.get(id));
        if (reordered.every((v): v is { min: number; max: number } => Boolean(v))) {
          alignedValues = reordered;
        }
      }
    }

    family.tiers.push({
      id: modId,
      name: tierNameOverride || mod.name || modId,
      tierNumber: 1, // Recomputed after sorting
      requiredLevel: typeof mod.required_level === 'number' ? mod.required_level : 1,
      values: alignedValues,
    });

    return { added: true };
  };

  // Pass 1: Natural mods (Base Prefixes/Suffixes, Desecrated, Otherworldly, Genesis Tree, Vaal Implicits)
  for (const [modId, mod] of Object.entries(mods)) {
    if (!mod || !mod.stats || mod.stats.length === 0) continue;
    const domain = (mod.domain ?? 'item').toLowerCase();
    if (!VALID_DOMAINS.has(domain)) continue;

    let affixType: AffixType | null = null;
    if (mod.generation_type === 'prefix') affixType = 'prefix';
    else if (mod.generation_type === 'suffix') affixType = 'suffix';
    else if (mod.generation_type === 'corrupted') affixType = 'implicit';
    else if (domain === 'area' && mod.generation_type === 'instilled') affixType = 'implicit';
    else continue;

    const { pool, poolLabel } = classifyModPool(modId, mod);

    // Never guess Essence mods from mods.min.json — official Essence mappings are handled in Pass 2
    // when RePoE exports essences.min.json / essences.json; otherwise users add exact Essence/Custom mods via UI.
    if (pool === 'essence') {
      continue;
    }

    const otherworldlyTags = pool === 'otherworldly' ? getOtherworldlySpawnTags(mod) : [];
    const genesisTags =
      pool !== 'otherworldly' && pool !== 'corrupted' ? getGenesisTreeSpawnTags(mod) : [];

    for (const cat of allCategories) {
      const isJewelCategoryGroup = cat.group === 'jewel';
      const isFlaskCategoryGroup = cat.group === 'flask';
      const isWaystoneCat = cat.id === 'map.waystone';
      const isTabletCat = cat.id === 'map.tablet';
      const isRelicCat = cat.id === 'sanctum.relic';

      // Strictly isolate specialized RePoE domains to their exact categories
      if (domain === 'flask') {
        if (!isFlaskCategoryGroup) continue;
      } else if (isFlaskCategoryGroup) {
        continue;
      }

      if (domain === 'area') {
        if (!isWaystoneCat) continue;
      } else if (isWaystoneCat && domain !== 'desecrated') {
        continue;
      }

      if (domain === 'tablet') {
        if (!isTabletCat) continue;
      } else if (isTabletCat) {
        continue;
      }

      if (domain === 'sanctum_relic') {
        if (!isRelicCat) continue;
      } else if (isRelicCat) {
        continue;
      }

      if ((domain === 'misc' || domain === 'jewel') && !isJewelCategoryGroup) continue;
      if (domain === 'item' && isJewelCategoryGroup) continue;

      const profile = baseProfiles.get(cat.id);
      if (!profile || profile.baseItemTagSets.length === 0) continue;

      const evaluateEligibility = (
        virtualTags: string[]
      ): {
        eligible: boolean;
        eligibleDefenses: DefenseSubtype[];
        eligibleBaseNames: string[];
      } => {
        let eligible = false;
        const eligibleDefenses: DefenseSubtype[] = [];
        const eligibleBaseNames: string[] = [];

        if (isWaystoneCat && domain === 'area' && mod.generation_type === 'instilled') {
          eligible = true;
          for (const baseName of profile.byBaseName.keys()) {
            eligibleBaseNames.push(baseName);
          }
          return { eligible, eligibleDefenses, eligibleBaseNames };
        }

        if (cat.hasDefenseSubtypes) {
          let hasAnyTypedDefenseBase = false;
          for (const [defId, defBaseTagSets] of profile.byDefense.entries()) {
            if (defBaseTagSets.length === 0) continue;
            hasAnyTypedDefenseBase = true;
            const augmentedSets =
              virtualTags.length > 0
                ? defBaseTagSets.map((ts) => appendVirtualTags(ts, virtualTags))
                : defBaseTagSets;
            if (canModSpawnOnAnyBase(mod.spawn_weights, augmentedSets)) {
              eligible = true;
              eligibleDefenses.push(defId);
            }
          }
          if (!hasAnyTypedDefenseBase) {
            const augmentedSets =
              virtualTags.length > 0
                ? profile.baseItemTagSets.map((ts) => appendVirtualTags(ts, virtualTags))
                : profile.baseItemTagSets;
            eligible = canModSpawnOnAnyBase(mod.spawn_weights, augmentedSets);
          }
          return { eligible, eligibleDefenses, eligibleBaseNames };
        }

        if (cat.hasBaseTypeTagFiltering && profile.byBaseName.size > 0) {
          for (const [baseName, baseTags] of profile.byBaseName.entries()) {
            const augmented = appendVirtualTags(baseTags, virtualTags);
            if (canModSpawnOnBaseItem(mod.spawn_weights, augmented)) {
              eligible = true;
              eligibleBaseNames.push(baseName);
            }
          }
          return { eligible, eligibleDefenses, eligibleBaseNames };
        }

        const augmentedSets =
          virtualTags.length > 0
            ? profile.baseItemTagSets.map((ts) => appendVirtualTags(ts, virtualTags))
            : profile.baseItemTagSets;
        eligible = canModSpawnOnAnyBase(mod.spawn_weights, augmentedSets);
        return { eligible, eligibleDefenses, eligibleBaseNames };
      };

      let effectivePool: ModPoolType = pool;
      let effectivePoolLabel = poolLabel;
      let evalResult: {
        eligible: boolean;
        eligibleDefenses: DefenseSubtype[];
        eligibleBaseNames: string[];
      };

      if (pool === 'otherworldly') {
        if (!isCategoryEligibleForOtherworldlyMod(cat, mod)) continue;
        evalResult = evaluateEligibility(otherworldlyTags);
      } else {
        // First evaluate natural spawn tags (keeps mods like IncreasedEnergyShield on Amulet
        // and ManaRegeneration on Ring/Amulet/Focus/Wand/Sceptre cleanly in the BASE pool).
        evalResult = evaluateEligibility([]);
        if (!evalResult.eligible && genesisTags.length > 0) {
          const catGenesisTags = getEligibleGenesisTagsForCategory(cat, genesisTags);
          if (catGenesisTags.length > 0) {
            evalResult = evaluateEligibility(catGenesisTags);
            if (evalResult.eligible) {
              effectivePool = 'genesis';
              effectivePoolLabel = 'Genesis Tree';
            }
          }
        }
      }

      if (!evalResult.eligible) continue;

      addModToBucket({
        cat,
        modId,
        mod,
        affixType,
        pool: effectivePool,
        poolLabel: effectivePoolLabel,
        eligibleDefenses: evalResult.eligibleDefenses,
        eligibleBaseNames: evalResult.eligibleBaseNames,
      });
    }
  }

  // Pass 2: Official Essence mapping table (PoB2 `Essence.lua` or RePoE `essences.min.json`)
  // Never filters explicitly mapped Essence ModIds by RePoE `spawn_weights` — if Essence.lua
  // assigns a ModId to a slot and it exists in `mods.min.json`, always include it.
  let resolvedModCount = 0;
  let unresolvedModCount = 0;
  const unresolvedByModId = new Map<string, { essenceNames: Set<string>; reason: string }>();
  const skippedEntries: Pob2SkippedModEntry[] = [];
  const unrecognizedSlotSet = new Set<string>();
  let totalMappingsSeen = 0;

  const recordUnresolved = (modId: string, essenceName: string, reason: string) => {
    unresolvedModCount += 1;
    let entry = unresolvedByModId.get(modId);
    if (!entry) {
      entry = { essenceNames: new Set<string>(), reason };
      unresolvedByModId.set(modId, entry);
    }
    if (essenceName) entry.essenceNames.add(essenceName);
  };

  if (activeEssenceMap) {
    const modsByLowerKey = new Map<string, { id: string; mod: RepoeMod }>();
    for (const [k, m] of Object.entries(mods)) {
      if (m) {
        modsByLowerKey.set(k.toLowerCase(), { id: k, mod: m });
      }
    }

    for (const [essenceKey, essence] of Object.entries(activeEssenceMap)) {
      if (!essence || !essence.mods || typeof essence.mods !== 'object') continue;
      const essenceName = essence.name?.trim() || essenceKey;

      for (const [rawItemClass, modRef] of Object.entries(essence.mods)) {
        const modIds = Array.isArray(modRef) ? modRef : typeof modRef === 'string' ? [modRef] : [];
        const catId = resolveCategoryFromEssenceClass(rawItemClass, {
          itemClassToCategoryId: discovered.itemClassToCategoryId,
          normalizedClassToCategoryId: discovered.normalizedClassToCategoryId,
          categories: allCategories,
        });
        if (!catId) {
          unrecognizedSlotSet.add(rawItemClass);
          continue;
        }
        const cat = categoryById.get(catId);
        if (!cat) {
          unrecognizedSlotSet.add(rawItemClass);
          continue;
        }
        const catProfile = baseProfiles.get(catId);
        if (catId === 'weapon.talisman' && (!catProfile || catProfile.baseItemTagSets.length === 0)) {
          // Recognized PoB2 slot key, but RePoE base_items.min.json has no released Talismans yet.
          continue;
        }

        for (const rawModId of modIds) {
          const trimmedModId = typeof rawModId === 'string' ? rawModId.trim() : '';
          if (!trimmedModId) continue;
          totalMappingsSeen += 1;

          let resolvedId = trimmedModId;
          let mod = mods[trimmedModId];
          if (!mod) {
            const ciHit = modsByLowerKey.get(trimmedModId.toLowerCase());
            if (ciHit) {
              resolvedId = ciHit.id;
              mod = ciHit.mod;
            }
          }

          if (!mod) {
            recordUnresolved(trimmedModId, essenceName, 'Not found in RePoE mods.min.json');
            continue;
          }
          if (!mod.stats || mod.stats.length === 0) {
            recordUnresolved(trimmedModId, essenceName, 'Mod entry has no stats');
            continue;
          }
          if (
            mod.generation_type !== 'prefix' &&
            mod.generation_type !== 'suffix' &&
            mod.generation_type !== 'corrupted'
          ) {
            const genLabel = mod.generation_type || 'unknown';
            recordUnresolved(
              trimmedModId,
              essenceName,
              `Unsupported generation_type "${genLabel}"`
            );
            continue;
          }

          const affixType: AffixType =
            mod.generation_type === 'suffix'
              ? 'suffix'
              : mod.generation_type === 'corrupted'
                ? 'implicit'
                : 'prefix';

          // Preserve the Essence name (e.g., "Greater Essence of Battle") on each resolved tier
          const tierLabel = essenceName || mod.name || resolvedId;

          // Armour Essence mods pass empty eligibleDefenses => eligible for all Defense Subtypes
          // (STR, DEX, INT, STR/DEX, STR/INT, DEX/INT, All) of that armour slot.
          const bucketRes = addModToBucket({
            cat,
            modId: resolvedId,
            mod,
            affixType,
            pool: 'essence',
            poolLabel: activeEssenceOrigin === 'pob2' ? 'PoB2 Essence' : 'Essence',
            essenceOrigin: activeEssenceOrigin,
            tierNameOverride: tierLabel,
          });

          if (bucketRes.added) {
            resolvedModCount += 1;
          } else {
            skippedEntries.push({
              modId: resolvedId,
              essenceName,
              slot: rawItemClass,
              reason: bucketRes.skipReason || 'Skipped during bucketing',
            });
          }
        }
      }
    }
  }

  const modsByCategory: Record<string, ModDefinition[]> = {};
  const availableCategories: ItemCategoryMeta[] = [];

  for (const cat of allCategories) {
    const catMap = bucketsByCategory.get(cat.id)!;
    const list: ModDefinition[] = [];

    for (const [familyKey, family] of catMap.entries()) {
      family.tiers.sort((a, b) => {
        const aVal =
          family.isRangeMod && a.values.length >= 2
            ? (Math.abs(a.values[0].max) + Math.abs(a.values[1].max)) / 2
            : Math.max(Math.abs(a.values[0]?.max ?? 0), Math.abs(a.values[0]?.min ?? 0));
        const bVal =
          family.isRangeMod && b.values.length >= 2
            ? (Math.abs(b.values[0].max) + Math.abs(b.values[1].max)) / 2
            : Math.max(Math.abs(b.values[0]?.max ?? 0), Math.abs(b.values[0]?.min ?? 0));
        if (bVal !== aVal) return bVal - aVal;
        return b.requiredLevel - a.requiredLevel;
      });

      const numberedTiers = family.tiers.map((t, idx) => ({
        ...t,
        tierNumber: idx + 1,
      }));

      const stableId = `${cat.id}::${familyKey}`;
      const defList = Array.from(family.defenseSet);
      const eligibleBaseList = Array.from(family.eligibleBaseNamesSet).sort();

      const modDef: ModDefinition = {
        id: stableId,
        group: family.group,
        categoryId: cat.id,
        text: family.text,
        statTexts: family.statTexts.length >= 2 ? family.statTexts : undefined,
        affixType: family.affixType,
        pool: family.pool,
        poolLabel: family.poolLabel,
        essenceOrigin: family.essenceOrigin,
        isRangeMod: family.isRangeMod,
        isHybrid: family.isHybrid || undefined,
        isLocal: family.isLocal,
        isFallbackText: family.isFallbackText,
        defenseSubtypes:
          cat.hasDefenseSubtypes && defList.length > 0 && defList.length < 6 ? defList : undefined,
        ...(cat.hasBaseTypeTagFiltering && eligibleBaseList.length > 0
          ? { eligibleBaseNames: eligibleBaseList }
          : {}),
        ...(cat.hasBaseTypeTagFiltering && family.spawnWeights
          ? { spawnWeights: family.spawnWeights }
          : {}),
        tiers: numberedTiers,
        statIds: family.statIds,
      };

      const matched = matchModToTradeStat(modDef, statIndex, manualMappings);
      modDef.tradeStatId = matched.statId;
      modDef.tradeStatText = matched.statText;
      if (matched.resolvedDisplayText) {
        modDef.text = cleanPoe2Markup(matched.resolvedDisplayText);
        modDef.isFallbackText = false;
      } else if (modDef.isFallbackText && !modDef.isHybrid && matched.statText) {
        modDef.text = cleanPoe2Markup(matched.statText);
        modDef.isFallbackText = false;
      }

      list.push(modDef);
    }

    const dedupedList = mergeAndDeduplicateEssenceMods(list);

    // For base-tag-filtered categories (Jewels), prune any base item that has ZERO craftable explicit mods
    // (automatically excluding unique-only jewel bases such as Diamond/Prismatic if RePoE has no rollable mods for them).
    if (cat.hasBaseTypeTagFiltering && Array.isArray(basesByCategory[cat.id]) && basesByCategory[cat.id].length > 0) {
      const craftableBaseNames = new Set<string>();
      for (const m of dedupedList) {
        if (
          m.pool !== 'base' &&
          m.pool !== 'desecrated' &&
          m.pool !== 'essence' &&
          m.pool !== 'otherworldly' &&
          m.pool !== 'genesis'
        ) {
          continue;
        }
        if (Array.isArray(m.eligibleBaseNames)) {
          for (const bn of m.eligibleBaseNames) {
            craftableBaseNames.add(bn);
          }
        }
      }
      if (craftableBaseNames.size > 0) {
        basesByCategory[cat.id] = basesByCategory[cat.id].filter((b) =>
          craftableBaseNames.has(b.name)
        );
        for (const m of dedupedList) {
          if (Array.isArray(m.eligibleBaseNames)) {
            m.eligibleBaseNames = m.eligibleBaseNames.filter((bn) => craftableBaseNames.has(bn));
          }
        }
      }
    }

    // Mark Essence mods whose stat does not appear in this category's Base Mods as `isExclusiveEssence`
    const baseStatSignatures = new Set<string>();
    const baseSingleStatIds = new Set<string>();
    const baseTradeIds = new Set<string>();
    const baseTextSet = new Set<string>();
    for (const m of dedupedList) {
      if (m.pool !== 'base') continue;
      if (m.statIds && m.statIds.length > 0) {
        baseStatSignatures.add([...m.statIds].sort().join('|'));
        if (m.statIds.length === 1) {
          baseSingleStatIds.add(m.statIds[0]);
        }
      }
      if (m.tradeStatId) {
        baseTradeIds.add(m.tradeStatId);
      }
      baseTextSet.add(getNormalizedEssenceTextKey(m.text));
    }
    for (const m of dedupedList) {
      if (m.pool !== 'essence') continue;
      const sig = m.statIds && m.statIds.length > 0 ? [...m.statIds].sort().join('|') : '';
      const hasSharedSingleStat =
        !m.isHybrid &&
        Array.isArray(m.statIds) &&
        m.statIds.some((sid) => baseSingleStatIds.has(sid));
      const inBase =
        (sig && baseStatSignatures.has(sig)) ||
        hasSharedSingleStat ||
        (m.tradeStatId && baseTradeIds.has(m.tradeStatId)) ||
        baseTextSet.has(getNormalizedEssenceTextKey(m.text));
      m.isExclusiveEssence = !inBase;
    }

    dedupedList.sort((a, b) => a.text.localeCompare(b.text));
    const hasRollableExplicitMod = dedupedList.some(
      (m) =>
        m.pool === 'base' ||
        m.pool === 'desecrated' ||
        m.pool === 'essence' ||
        m.pool === 'otherworldly' ||
        m.pool === 'genesis'
    );
    const baseCount = basesByCategory[cat.id]?.length ?? 0;
    if (cat.isDynamic && (baseCount === 0 || !hasRollableExplicitMod)) {
      delete basesByCategory[cat.id];
      continue;
    }

    modsByCategory[cat.id] = dedupedList;
    if (dedupedList.length > 0) {
      availableCategories.push(cat);
    }
  }

  const allUnresolvedEntries: Pob2UnresolvedModEntry[] = Array.from(unresolvedByModId.entries())
    .map(([modId, info]) => ({
      modId,
      essenceNames: Array.from(info.essenceNames).sort(),
      reason: info.reason,
    }))
    .sort((a, b) => a.modId.localeCompare(b.modId));

  // Index PoB2 Uniques against the fresh RePoE basesByCategory (preserve existing uniques if fetch failed)
  const parsedUniques: UniqueItemRecord[] =
    pob2UniquesFiles && pob2UniquesFiles.length > 0
      ? parseAllPob2UniquesFiles(
          pob2UniquesFiles,
          basesByCategory,
          availableCategories,
          pob2ModVeiledLuaText
        )
      : existingUniques ?? [];

  const pob2UniquesDiag: Pob2UniquesDiagnostics | undefined =
    pob2UniquesMeta || parsedUniques.length > 0
      ? {
          sourceLabel: pob2UniquesMeta?.sourceLabel ?? null,
          branchUsed: pob2UniquesMeta?.branchUsed ?? null,
          filesFetched: pob2UniquesMeta?.filesFetched ?? 0,
          filesFailed: pob2UniquesMeta?.filesFailed ?? 0,
          totalUniquesParsed: parsedUniques.length,
          corruptedBaseTypesCount: countCorruptedUniqueBaseTypes(parsedUniques),
          warning: pob2UniquesMeta?.warning ?? null,
        }
      : undefined;

  const finalCategories = availableCategories.length > 0 ? availableCategories : POE2_CATEGORIES;
  const discoveredCategoriesDiag: DiscoveredCategoryDiagnostic[] = finalCategories.map((cat) => ({
    id: cat.id,
    label: cat.label,
    ...(cat.itemClass ? { itemClass: cat.itemClass } : {}),
    tradeCategorySlug: resolveTradeCategorySlug(cat, tradeCategories),
    isDynamic: Boolean(cat.isDynamic),
    baseCount: basesByCategory[cat.id]?.length ?? 0,
    modCount: modsByCategory[cat.id]?.length ?? 0,
    hasArmourDefense: isArmourDefenseCategory(cat),
    hasWeaponDamage: isAttackWeaponCategory(cat),
    hasSpirit: hasEquipmentSpiritFilter(cat),
    hasSockets: isSocketableCategory(cat),
  }));

  const finalDiagnostics: RepoeFilesDiagnostics | undefined =
    repoeDiagnostics ||
    pob2EssenceMeta ||
    hasPob2EssenceMap ||
    pob2UniquesDiag ||
    casterBaseSamples.length > 0 ||
    strippedNonRareBases ||
    discoveredCategoriesDiag.length > 0
      ? {
          rootFilesChecked: repoeDiagnostics?.rootFilesChecked ?? false,
          totalRootFiles: repoeDiagnostics?.totalRootFiles ?? 0,
          matchedEssenceOrCraftingFiles: repoeDiagnostics?.matchedEssenceOrCraftingFiles ?? [],
          essenceMappingFileUsed: repoeDiagnostics?.essenceMappingFileUsed ?? null,
          ...(casterBaseSamples.length > 0 ? { casterBaseSamples } : {}),
          ...(strippedNonRareBases ? { strippedNonRareBases } : {}),
          ...(pob2UniquesDiag ? { pob2Uniques: pob2UniquesDiag } : {}),
          discoveredCategories: discoveredCategoriesDiag,
          tradeCategoriesCount: tradeCategories?.length ?? 0,
          tradeCategoriesSource: tradeCategoriesSource ?? null,
          pob2Essence:
            pob2EssenceMeta || hasPob2EssenceMap
              ? {
                  sourceUrl: pob2EssenceMeta?.sourceUrl ?? null,
                  branchUsed: pob2EssenceMeta?.branchUsed ?? null,
                  totalEssencesParsed:
                    pob2EssenceMeta?.totalEssencesParsed ??
                    (pob2Essences ? Object.keys(pob2Essences).length : 0),
                  totalMappingsCount: pob2EssenceMeta?.totalModMappings ?? totalMappingsSeen,
                  resolvedModCount,
                  unresolvedModCount,
                  sampleUnresolvedModIds: allUnresolvedEntries.map((u) => u.modId),
                  unresolvedEntries: allUnresolvedEntries,
                  skippedEntries,
                  unrecognizedSlotKeys: Array.from(unrecognizedSlotSet).sort(),
                  warning: pob2EssenceMeta?.warning ?? null,
                }
              : undefined,
        }
      : undefined;

  return {
    version: CURRENT_REPOE_SCHEMA_VERSION,
    source: 'repoe',
    updatedAt: new Date().toISOString(),
    repoeBaseUrl,
    tradeStatsSource,
    essenceSource,
    repoeDiagnostics: finalDiagnostics,
    categories: finalCategories,
    modsByCategory,
    basesByCategory,
    uniques: parsedUniques,
    tradeStats,
    ...(tradeCategories && tradeCategories.length > 0 ? { tradeCategories } : {}),
    ...(sourceTimestamps ? { sourceTimestamps } : {}),
    emptyPrefixStatId,
    emptySuffixStatId,
  };
}
