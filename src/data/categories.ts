import { DefenseSubtype, ItemCategoryMeta } from '../types/poe2';

export const DEFENSE_SUBTYPES: Array<{ id: DefenseSubtype; label: string; shortLabel: string; tags: string[] }> = [
  { id: 'str', label: 'Strength (Armour)', shortLabel: 'STR', tags: ['str_armour', 'str_shield'] },
  { id: 'dex', label: 'Dexterity (Evasion)', shortLabel: 'DEX', tags: ['dex_armour', 'dex_shield'] },
  { id: 'int', label: 'Intelligence (Energy Shield)', shortLabel: 'INT', tags: ['int_armour', 'int_shield'] },
  { id: 'str_dex', label: 'STR / DEX (Armour & Evasion)', shortLabel: 'STR/DEX', tags: ['str_dex_armour', 'str_dex_shield'] },
  { id: 'str_int', label: 'STR / INT (Armour & ES)', shortLabel: 'STR/INT', tags: ['str_int_armour', 'str_int_shield'] },
  { id: 'dex_int', label: 'DEX / INT (Evasion & ES)', shortLabel: 'DEX/INT', tags: ['dex_int_armour', 'dex_int_shield'] },
  { id: 'all', label: 'All Defense Bases', shortLabel: 'All', tags: [] },
];

export const POE2_CATEGORIES: ItemCategoryMeta[] = [
  // Armour
  {
    id: 'armour.gloves',
    label: 'Gloves',
    group: 'armour',
    hasDefenseSubtypes: true,
    isWeapon: false,
    defaultTags: ['gloves', 'armour', 'default'],
  },
  {
    id: 'armour.helmet',
    label: 'Helmet',
    group: 'armour',
    hasDefenseSubtypes: true,
    isWeapon: false,
    defaultTags: ['helmet', 'armour', 'default'],
  },
  {
    id: 'armour.chest',
    label: 'Body Armour',
    group: 'armour',
    hasDefenseSubtypes: true,
    isWeapon: false,
    defaultTags: ['body_armour', 'armour', 'default'],
  },
  {
    id: 'armour.boots',
    label: 'Boots',
    group: 'armour',
    hasDefenseSubtypes: true,
    isWeapon: false,
    defaultTags: ['boots', 'armour', 'default'],
  },
  // Off-hand
  {
    id: 'armour.shield',
    label: 'Shield',
    group: 'offhand',
    hasDefenseSubtypes: true,
    isWeapon: false,
    defaultTags: ['shield', 'armour', 'default'],
  },
  {
    id: 'armour.focus',
    label: 'Focus',
    group: 'offhand',
    hasDefenseSubtypes: false,
    isWeapon: false,
    defaultTags: ['focus', 'int_armour', 'armour', 'default'],
  },
  {
    id: 'armour.buckler',
    label: 'Buckler',
    group: 'offhand',
    hasDefenseSubtypes: false,
    isWeapon: false,
    defaultTags: ['buckler', 'dex_shield', 'shield', 'armour', 'default'],
  },
  {
    id: 'armour.quiver',
    label: 'Quiver',
    group: 'offhand',
    hasDefenseSubtypes: false,
    isWeapon: false,
    defaultTags: ['quiver', 'default'],
  },
  // Jewellery
  {
    id: 'accessory.amulet',
    label: 'Amulet',
    group: 'jewellery',
    hasDefenseSubtypes: false,
    isWeapon: false,
    defaultTags: ['amulet', 'default'],
  },
  {
    id: 'accessory.ring',
    label: 'Ring',
    group: 'jewellery',
    hasDefenseSubtypes: false,
    isWeapon: false,
    defaultTags: ['ring', 'default'],
  },
  {
    id: 'accessory.belt',
    label: 'Belt',
    group: 'jewellery',
    hasDefenseSubtypes: false,
    isWeapon: false,
    defaultTags: ['belt', 'default'],
  },
  // Jewels (2 Prefixes + 2 Suffixes = 4 Explicit Mods max; Base-Type RePoE tag filtering)
  {
    id: 'jewel.standard',
    label: 'Jewel',
    group: 'jewel',
    hasDefenseSubtypes: false,
    isWeapon: false,
    defaultTags: ['jewel', 'default'],
    itemClass: 'Jewel',
    tradeCategorySlug: 'jewel',
    hasArmourDefense: false,
    hasWeaponDamage: false,
    hasSpirit: false,
    hasSockets: false,
    hasRequirements: false,
    maxPrefixes: 2,
    maxSuffixes: 2,
    maxExplicitMods: 4,
    hasBaseTypeTagFiltering: true,
  },
  {
    id: 'jewel.timelost',
    label: 'Time-Lost Jewel',
    group: 'jewel',
    hasDefenseSubtypes: false,
    isWeapon: false,
    defaultTags: ['jewel', 'radius_jewel', 'default'],
    itemClass: 'Jewel',
    tradeCategorySlug: 'jewel',
    hasArmourDefense: false,
    hasWeaponDamage: false,
    hasSpirit: false,
    hasSockets: false,
    hasRequirements: false,
    maxPrefixes: 2,
    maxSuffixes: 2,
    maxExplicitMods: 4,
    hasBaseTypeTagFiltering: true,
  },
  // Flasks & Charms (1 Prefix + 1 Suffix = 2 Explicit Mods max; Base-Type RePoE tag filtering)
  {
    id: 'flask.charm',
    label: 'Charm',
    group: 'flask',
    hasDefenseSubtypes: false,
    isWeapon: false,
    defaultTags: ['utility_flask', 'flask', 'default'],
    itemClass: 'UtilityFlask',
    tradeCategorySlug: 'flask.charm',
    hasArmourDefense: false,
    hasWeaponDamage: false,
    hasSpirit: false,
    hasSockets: false,
    hasRequirements: false,
    maxPrefixes: 1,
    maxSuffixes: 1,
    maxExplicitMods: 2,
    hasBaseTypeTagFiltering: true,
    hasPseudoMods: false,
    excludeFromMetaPreset: true,
  },
  {
    id: 'flask.life',
    label: 'Life Flask',
    group: 'flask',
    hasDefenseSubtypes: false,
    isWeapon: false,
    defaultTags: ['life_flask', 'flask', 'default'],
    itemClass: 'LifeFlask',
    tradeCategorySlug: 'flask.life',
    hasArmourDefense: false,
    hasWeaponDamage: false,
    hasSpirit: false,
    hasSockets: false,
    hasRequirements: false,
    maxPrefixes: 1,
    maxSuffixes: 1,
    maxExplicitMods: 2,
    hasBaseTypeTagFiltering: true,
    hasPseudoMods: false,
    excludeFromMetaPreset: true,
  },
  {
    id: 'flask.mana',
    label: 'Mana Flask',
    group: 'flask',
    hasDefenseSubtypes: false,
    isWeapon: false,
    defaultTags: ['mana_flask', 'flask', 'default'],
    itemClass: 'ManaFlask',
    tradeCategorySlug: 'flask.mana',
    hasArmourDefense: false,
    hasWeaponDamage: false,
    hasSpirit: false,
    hasSockets: false,
    hasRequirements: false,
    maxPrefixes: 1,
    maxSuffixes: 1,
    maxExplicitMods: 2,
    hasBaseTypeTagFiltering: true,
    hasPseudoMods: false,
    excludeFromMetaPreset: true,
  },
  // Endgame / Farming (Waystone 3+3=6, Precursor Tablet 2+2=4, Trial of the Sekhemas Relic 1+1=2)
  {
    id: 'map.waystone',
    label: 'Waystone',
    group: 'endgame',
    hasDefenseSubtypes: false,
    isWeapon: false,
    defaultTags: [
      'map',
      'map_key_low',
      'map_key_medium',
      'map_key_high',
      'map_key_highest',
      'high_level_map',
      'default',
    ],
    itemClass: 'Map',
    tradeCategorySlug: 'map.waystone',
    hasArmourDefense: false,
    hasWeaponDamage: false,
    hasSpirit: false,
    hasSockets: false,
    hasRequirements: false,
    maxPrefixes: 3,
    maxSuffixes: 3,
    maxExplicitMods: 6,
    hasBaseTypeTagFiltering: true,
    hasPseudoMods: false,
    excludeFromMetaPreset: true,
  },
  {
    id: 'map.tablet',
    label: 'Precursor Tablet',
    group: 'endgame',
    hasDefenseSubtypes: false,
    isWeapon: false,
    defaultTags: ['tower_augment', 'default'],
    itemClass: 'TowerAugmentation',
    tradeCategorySlug: 'map.tablet',
    hasArmourDefense: false,
    hasWeaponDamage: false,
    hasSpirit: false,
    hasSockets: false,
    hasRequirements: false,
    maxPrefixes: 2,
    maxSuffixes: 2,
    maxExplicitMods: 4,
    hasBaseTypeTagFiltering: true,
    hasPseudoMods: false,
    excludeFromMetaPreset: true,
  },
  {
    id: 'sanctum.relic',
    label: 'Relic',
    group: 'endgame',
    hasDefenseSubtypes: false,
    isWeapon: false,
    defaultTags: ['small_sanctum_relic', 'medium_sanctum_relic', 'large_sanctum_relic', 'default'],
    itemClass: 'Relic',
    tradeCategorySlug: 'sanctum.relic',
    hasArmourDefense: false,
    hasWeaponDamage: false,
    hasSpirit: false,
    hasSockets: false,
    hasRequirements: false,
    maxPrefixes: 1,
    maxSuffixes: 1,
    maxExplicitMods: 2,
    hasBaseTypeTagFiltering: true,
    hasPseudoMods: false,
    excludeFromMetaPreset: true,
  },
  // Weapons
  {
    id: 'weapon.bow',
    label: 'Bow',
    group: 'weapon',
    hasDefenseSubtypes: false,
    isWeapon: true,
    defaultTags: ['bow', 'ranged', 'two_hand_weapon', 'weapon', 'attack_weapon', 'default'],
  },
  {
    id: 'weapon.crossbow',
    label: 'Crossbow',
    group: 'weapon',
    hasDefenseSubtypes: false,
    isWeapon: true,
    defaultTags: ['crossbow', 'ranged', 'two_hand_weapon', 'weapon', 'attack_weapon', 'default'],
  },
  {
    id: 'weapon.warstaff',
    label: 'Quarterstaff',
    group: 'weapon',
    hasDefenseSubtypes: false,
    isWeapon: true,
    defaultTags: ['warstaff', 'quarterstaff', 'two_hand_weapon', 'weapon', 'attack_weapon', 'default'],
  },
  {
    id: 'weapon.spear',
    label: 'Spear',
    group: 'weapon',
    hasDefenseSubtypes: false,
    isWeapon: true,
    defaultTags: ['spear', 'one_hand_weapon', 'weapon', 'attack_weapon', 'default'],
  },
  {
    id: 'weapon.onemace',
    label: 'One-Hand Mace',
    group: 'weapon',
    hasDefenseSubtypes: false,
    isWeapon: true,
    defaultTags: ['mace', 'one_hand_weapon', 'weapon', 'attack_weapon', 'default'],
  },
  {
    id: 'weapon.twomace',
    label: 'Two-Hand Mace',
    group: 'weapon',
    hasDefenseSubtypes: false,
    isWeapon: true,
    defaultTags: ['mace', 'two_hand_weapon', 'weapon', 'attack_weapon', 'default'],
  },
  {
    id: 'weapon.wand',
    label: 'Wand',
    group: 'weapon',
    hasDefenseSubtypes: false,
    isWeapon: true,
    defaultTags: ['wand', 'one_hand_weapon', 'weapon', 'caster_weapon', 'default'],
  },
  {
    id: 'weapon.staff',
    label: 'Staff',
    group: 'weapon',
    hasDefenseSubtypes: false,
    isWeapon: true,
    defaultTags: ['staff', 'two_hand_weapon', 'weapon', 'caster_weapon', 'default'],
  },
  {
    id: 'weapon.sceptre',
    label: 'Sceptre',
    group: 'weapon',
    hasDefenseSubtypes: false,
    isWeapon: true,
    defaultTags: ['sceptre', 'one_hand_weapon', 'weapon', 'default'],
  },
  {
    id: 'weapon.flail',
    label: 'Flail',
    group: 'weapon',
    hasDefenseSubtypes: false,
    isWeapon: true,
    defaultTags: ['flail', 'one_hand_weapon', 'weapon', 'attack_weapon', 'default'],
  },
  {
    id: 'weapon.onesword',
    label: 'One-Hand Sword',
    group: 'weapon',
    hasDefenseSubtypes: false,
    isWeapon: true,
    defaultTags: ['sword', 'one_hand_weapon', 'weapon', 'attack_weapon', 'default'],
  },
  {
    id: 'weapon.twosword',
    label: 'Two-Hand Sword',
    group: 'weapon',
    hasDefenseSubtypes: false,
    isWeapon: true,
    defaultTags: ['sword', 'two_hand_weapon', 'weapon', 'attack_weapon', 'default'],
  },
  {
    id: 'weapon.oneaxe',
    label: 'One-Hand Axe',
    group: 'weapon',
    hasDefenseSubtypes: false,
    isWeapon: true,
    defaultTags: ['axe', 'one_hand_weapon', 'weapon', 'attack_weapon', 'default'],
  },
  {
    id: 'weapon.twoaxe',
    label: 'Two-Hand Axe',
    group: 'weapon',
    hasDefenseSubtypes: false,
    isWeapon: true,
    defaultTags: ['axe', 'two_hand_weapon', 'weapon', 'attack_weapon', 'default'],
  },
  {
    id: 'weapon.dagger',
    label: 'Dagger',
    group: 'weapon',
    hasDefenseSubtypes: false,
    isWeapon: true,
    defaultTags: ['dagger', 'one_hand_weapon', 'weapon', 'attack_weapon', 'default'],
  },
  {
    id: 'weapon.claw',
    label: 'Claw',
    group: 'weapon',
    hasDefenseSubtypes: false,
    isWeapon: true,
    defaultTags: ['claw', 'one_hand_weapon', 'weapon', 'attack_weapon', 'default'],
  },
  {
    id: 'weapon.talisman',
    label: 'Talisman',
    group: 'weapon',
    hasDefenseSubtypes: false,
    isWeapon: true,
    defaultTags: ['talisman', 'two_hand_weapon', 'weapon', 'attack_weapon', 'default'],
  },
];

export const CATEGORY_GROUP_LABELS: Record<ItemCategoryMeta['group'], string> = {
  armour: 'Armour',
  offhand: 'Off-Hand',
  jewellery: 'Jewellery',
  jewel: 'Jewels',
  flask: 'Flasks & Charms',
  endgame: 'Endgame / Farming',
  weapon: 'Weapons',
  other: 'Other Equipment',
};

export interface CategoryAffixCaps {
  maxPrefixes: number;
  maxSuffixes: number;
  maxExplicitMods: number;
}

export const DEFAULT_CATEGORY_AFFIX_CAPS: CategoryAffixCaps = {
  maxPrefixes: 3,
  maxSuffixes: 3,
  maxExplicitMods: 6,
};

export function isJewelCategory(
  categoryOrId: ItemCategoryMeta | string | undefined | null
): boolean {
  if (!categoryOrId) return false;
  if (typeof categoryOrId === 'string') {
    return (
      categoryOrId === 'jewel.standard' ||
      categoryOrId === 'jewel.timelost' ||
      categoryOrId === 'other.jewel' ||
      categoryOrId.startsWith('jewel.')
    );
  }
  return (
    categoryOrId.group === 'jewel' ||
    categoryOrId.id === 'jewel.standard' ||
    categoryOrId.id === 'jewel.timelost' ||
    categoryOrId.id === 'other.jewel' ||
    categoryOrId.id.startsWith('jewel.')
  );
}

export function isTimeLostJewelCategory(
  categoryOrId: ItemCategoryMeta | string | undefined | null
): boolean {
  if (!categoryOrId) return false;
  const id = typeof categoryOrId === 'string' ? categoryOrId : categoryOrId.id;
  return id === 'jewel.timelost';
}

export function isFlaskOrCharmCategory(
  categoryOrId: ItemCategoryMeta | string | undefined | null
): boolean {
  if (!categoryOrId) return false;
  if (typeof categoryOrId === 'string') {
    return (
      categoryOrId === 'flask.charm' ||
      categoryOrId === 'flask.life' ||
      categoryOrId === 'flask.mana' ||
      categoryOrId === 'other.charm' ||
      categoryOrId === 'other.flask' ||
      categoryOrId.startsWith('flask.')
    );
  }
  return (
    categoryOrId.group === 'flask' ||
    categoryOrId.id === 'other.charm' ||
    categoryOrId.id === 'other.flask' ||
    categoryOrId.id.startsWith('flask.')
  );
}

export function isTabletCategory(
  categoryOrId: ItemCategoryMeta | string | undefined | null
): boolean {
  if (!categoryOrId) return false;
  const id = typeof categoryOrId === 'string' ? categoryOrId : categoryOrId.id;
  return id === 'map.tablet' || id === 'other.tablet';
}

export function isRelicCategory(
  categoryOrId: ItemCategoryMeta | string | undefined | null
): boolean {
  if (!categoryOrId) return false;
  const id = typeof categoryOrId === 'string' ? categoryOrId : categoryOrId.id;
  return id === 'sanctum.relic' || id === 'other.relic';
}

export function isWaystoneCategory(
  categoryOrId: ItemCategoryMeta | string | undefined | null
): boolean {
  if (!categoryOrId) return false;
  const id = typeof categoryOrId === 'string' ? categoryOrId : categoryOrId.id;
  return id === 'map.waystone' || id === 'map' || id === 'other.waystone';
}

export function isEndgameFarmingCategory(
  categoryOrId: ItemCategoryMeta | string | undefined | null
): boolean {
  if (!categoryOrId) return false;
  if (typeof categoryOrId !== 'string' && categoryOrId.group === 'endgame') return true;
  return (
    isWaystoneCategory(categoryOrId) ||
    isTabletCategory(categoryOrId) ||
    isRelicCategory(categoryOrId)
  );
}

export function getCategoryAffixCaps(
  categoryOrId?: ItemCategoryMeta | string | null,
  categories?: readonly ItemCategoryMeta[]
): CategoryAffixCaps {
  if (!categoryOrId) return DEFAULT_CATEGORY_AFFIX_CAPS;
  const category =
    typeof categoryOrId === 'string'
      ? (categories?.find((c) => c.id === categoryOrId) ??
          POE2_CATEGORIES.find((c) => c.id === categoryOrId))
      : categoryOrId;
  if (
    category &&
    (typeof category.maxPrefixes === 'number' ||
      typeof category.maxSuffixes === 'number' ||
      typeof category.maxExplicitMods === 'number')
  ) {
    const maxPrefixes = Math.max(1, Math.floor(category.maxPrefixes ?? 3));
    const maxSuffixes = Math.max(1, Math.floor(category.maxSuffixes ?? 3));
    const maxExplicitMods = Math.max(
      1,
      Math.floor(category.maxExplicitMods ?? maxPrefixes + maxSuffixes)
    );
    return { maxPrefixes, maxSuffixes, maxExplicitMods };
  }
  const target = category ?? categoryOrId;
  if (isFlaskOrCharmCategory(target) || isRelicCategory(target)) {
    return { maxPrefixes: 1, maxSuffixes: 1, maxExplicitMods: 2 };
  }
  if (isJewelCategory(target) || isTabletCategory(target)) {
    return { maxPrefixes: 2, maxSuffixes: 2, maxExplicitMods: 4 };
  }
  return DEFAULT_CATEGORY_AFFIX_CAPS;
}

export function hasCategoryRequirements(
  category?: ItemCategoryMeta | null
): boolean {
  if (!category) return true;
  if (typeof category.hasRequirements === 'boolean') return category.hasRequirements;
  return (
    !isJewelCategory(category) &&
    !isFlaskOrCharmCategory(category) &&
    !isEndgameFarmingCategory(category)
  );
}

export function hasBaseTypeTagFiltering(
  category?: ItemCategoryMeta | null
): boolean {
  if (!category) return false;
  if (typeof category.hasBaseTypeTagFiltering === 'boolean') {
    return category.hasBaseTypeTagFiltering;
  }
  return (
    isJewelCategory(category) ||
    isFlaskOrCharmCategory(category) ||
    isEndgameFarmingCategory(category)
  );
}

/**
 * Returns true when a category supports gear-style PSEUDO MODS.
 * Flasks, Charms, Precursor Tablets, and Relics do not roll character gear pseudos.
 */
export function hasCategoryPseudoMods(
  categoryOrId?: ItemCategoryMeta | string | null,
  categories?: readonly ItemCategoryMeta[]
): boolean {
  if (!categoryOrId) return true;
  const category =
    typeof categoryOrId === 'string'
      ? (categories?.find((c) => c.id === categoryOrId) ??
          POE2_CATEGORIES.find((c) => c.id === categoryOrId))
      : categoryOrId;
  if (category && typeof category.hasPseudoMods === 'boolean') {
    return category.hasPseudoMods;
  }
  const target = category ?? categoryOrId;
  return !isFlaskOrCharmCategory(target) && !isEndgameFarmingCategory(target);
}

/**
 * Returns true when a category belongs in Meta-Preset Build Gear Scope.
 * Excludes Flasks, Charms, Precursor Tablets, and Relics so combat build Meta-Presets stay clean.
 */
export function isCategoryEligibleForMetaPreset(
  categoryOrId?: ItemCategoryMeta | string | null,
  categories?: readonly ItemCategoryMeta[]
): boolean {
  if (!categoryOrId) return false;
  const category =
    typeof categoryOrId === 'string'
      ? (categories?.find((c) => c.id === categoryOrId) ??
          POE2_CATEGORIES.find((c) => c.id === categoryOrId))
      : categoryOrId;
  if (category && typeof category.excludeFromMetaPreset === 'boolean') {
    return !category.excludeFromMetaPreset;
  }
  const target = category ?? categoryOrId;
  return !isFlaskOrCharmCategory(target) && !isEndgameFarmingCategory(target);
}

const ARMOUR_DEFENSE_CATEGORY_IDS = new Set([
  'armour.helmet',
  'armour.chest',
  'armour.gloves',
  'armour.boots',
  'armour.shield',
  'armour.buckler',
  'armour.focus',
]);

const NON_ATTACK_WEAPON_CATEGORY_IDS = new Set([
  'weapon.wand',
  'weapon.staff',
  'weapon.sceptre',
]);

/**
 * True for martial / attack weapons that deal hit DPS (excludes caster/utility tools without attack damage).
 * Prefers data-driven `hasWeaponDamage` derived from indexed RePoE base items when present.
 */
export function isAttackWeaponCategory(category: ItemCategoryMeta): boolean {
  if (typeof category.hasWeaponDamage === 'boolean') {
    return category.hasWeaponDamage;
  }
  return category.isWeapon && !NON_ATTACK_WEAPON_CATEGORY_IDS.has(category.id);
}

/**
 * True for armour/defensive equipment categories carrying Armour, Evasion, or Energy Shield.
 * Prefers data-driven `hasArmourDefense` derived from indexed RePoE base items when present.
 */
export function isArmourDefenseCategory(category: ItemCategoryMeta): boolean {
  if (typeof category.hasArmourDefense === 'boolean') {
    return category.hasArmourDefense;
  }
  return ARMOUR_DEFENSE_CATEGORY_IDS.has(category.id);
}

/**
 * True for categories that support equipment-level Spirit filtering in PoE 2 Trade
 * (Sceptres, Armour & Defensive Offhands, or any newly discovered class whose bases carry Spirit).
 */
export function hasEquipmentSpiritFilter(category: ItemCategoryMeta): boolean {
  if (typeof category.hasSpirit === 'boolean') {
    return category.hasSpirit;
  }
  return category.id === 'weapon.sceptre' || isArmourDefenseCategory(category);
}

/**
 * True for equipment categories that can have Augmentable Sockets (Runes / Soul Cores):
 * Body Armour, Helmet, Gloves, Boots, Shields, Bucklers, Focuses, Weapons, or any dynamic class
 * whose bases support sockets. Excludes Rings, Amulets, Belts, Quivers, Charms, and Jewels.
 */
export function isSocketableCategory(category: ItemCategoryMeta): boolean {
  if (typeof category.hasSockets === 'boolean') {
    return category.hasSockets;
  }
  return isArmourDefenseCategory(category) || category.isWeapon;
}

const DEFENSE_SHORT_LABELS: Record<Exclude<DefenseSubtype, 'all'>, string> = {
  str: 'STR',
  dex: 'DEX',
  int: 'INT',
  str_dex: 'STR/DEX',
  str_int: 'STR/INT',
  dex_int: 'DEX/INT',
};

export function getDefenseSubtypeShortLabel(
  subtype?: Exclude<DefenseSubtype, 'all'>
): string | null {
  return subtype ? DEFENSE_SHORT_LABELS[subtype] ?? null : null;
}

export function getCategoryById(
  id: string,
  categories: ItemCategoryMeta[] = POE2_CATEGORIES
): ItemCategoryMeta | undefined {
  return categories.find((c) => c.id === id);
}

// ============================================================================
// O(1) Dynamic PoE 2 Trade Category Slug Resolution
// ============================================================================

const STATIC_CATEGORY_SLUG_ALIASES: Record<string, string> = {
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
  focuses: 'armour.focus',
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
  jewel: 'jewel',
  jewels: 'jewel',
  'time lost jewel': 'jewel',
  'time-lost jewel': 'jewel',
  charm: 'flask.charm',
  charms: 'flask.charm',
  utilityflask: 'flask.charm',
  'utility flask': 'flask.charm',
  'utility flasks': 'flask.charm',
  'life flask': 'flask.life',
  'life flasks': 'flask.life',
  lifeflask: 'flask.life',
  'mana flask': 'flask.mana',
  'mana flasks': 'flask.mana',
  manaflask: 'flask.mana',
  waystone: 'map.waystone',
  waystones: 'map.waystone',
  map: 'map.waystone',
  maps: 'map.waystone',
  tablet: 'map.tablet',
  tablets: 'map.tablet',
  'precursor tablet': 'map.tablet',
  'precursor tablets': 'map.tablet',
  toweraugmentation: 'map.tablet',
  'tower augmentation': 'map.tablet',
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
  'one-hand mace': 'weapon.onemace',
  'one-handed mace': 'weapon.onemace',
  'two hand mace': 'weapon.twomace',
  'two hand maces': 'weapon.twomace',
  'two-hand mace': 'weapon.twomace',
  'two-handed mace': 'weapon.twomace',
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
  'one-hand sword': 'weapon.onesword',
  'one-handed sword': 'weapon.onesword',
  'two hand sword': 'weapon.twosword',
  'two hand swords': 'weapon.twosword',
  'two-hand sword': 'weapon.twosword',
  'two-handed sword': 'weapon.twosword',
  'one hand axe': 'weapon.oneaxe',
  'one hand axes': 'weapon.oneaxe',
  'one-hand axe': 'weapon.oneaxe',
  'one-handed axe': 'weapon.oneaxe',
  'two hand axe': 'weapon.twoaxe',
  'two hand axes': 'weapon.twoaxe',
  'two-hand axe': 'weapon.twoaxe',
  'two-handed axe': 'weapon.twoaxe',
  dagger: 'weapon.dagger',
  daggers: 'weapon.dagger',
  claw: 'weapon.claw',
  claws: 'weapon.claw',
  talisman: 'weapon.talisman',
  talismans: 'weapon.talisman',
  trap: 'weapon.trap',
  traps: 'weapon.trap',
  traptool: 'weapon.trap',
  'trap tool': 'weapon.trap',
  'trap tools': 'weapon.trap',
  'tower shield': 'armour.shield',
  'tower shields': 'armour.shield',
  towershield: 'armour.shield',
  'crest shield': 'armour.shield',
  'crest shields': 'armour.shield',
  crestshield: 'armour.shield',
  targe: 'armour.shield',
  targes: 'armour.shield',
};

const SHIELD_SUBCLASS_RE = /\b(?:tower\s*shield|crest\s*shield|targe)s?\b/i;

function normalizeCategoryLookupKey(raw: string): string {
  return raw
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function singularizeCategoryKey(key: string): string {
  if (key.endsWith('staves')) return `${key.slice(0, -6)}staff`;
  if (key.endsWith('foci')) return `${key.slice(0, -4)}focus`;
  if (key.endsWith('ies') && key.length > 4) return `${key.slice(0, -3)}y`;
  if (key.endsWith('ses') || key.endsWith('xes') || key.endsWith('ches') || key.endsWith('shes')) {
    return key.slice(0, -2);
  }
  if (key.endsWith('s') && !key.endsWith('ss') && key.length > 3) {
    return key.slice(0, -1);
  }
  return key;
}

export interface TradeCategorySlugIndex {
  byIdLower: Map<string, string>;
  byNormalizedLabel: Map<string, string>;
  bySingularLabel: Map<string, string>;
}

const tradeSlugIndexCache = new WeakMap<readonly { id: string; text: string }[], TradeCategorySlugIndex>();

/**
 * Builds (and caches per array reference) an O(1) lookup index over official
 * `/api/trade2/data/filters` `type_filters.category` options (`{ id, text }`).
 */
export function buildTradeCategorySlugIndex(
  cachedTradeCategories?: ReadonlyArray<{ id: string; text: string }>
): TradeCategorySlugIndex {
  if (cachedTradeCategories) {
    const cached = tradeSlugIndexCache.get(cachedTradeCategories);
    if (cached) return cached;
  }

  const byIdLower = new Map<string, string>();
  const byNormalizedLabel = new Map<string, string>();
  const bySingularLabel = new Map<string, string>();

  if (cachedTradeCategories) {
    for (const opt of cachedTradeCategories) {
      const id = opt?.id?.trim();
      const text = opt?.text?.trim();
      if (!id) continue;
      byIdLower.set(id.toLowerCase(), id);
      if (text) {
        const norm = normalizeCategoryLookupKey(text);
        if (norm && !byNormalizedLabel.has(norm)) {
          byNormalizedLabel.set(norm, id);
        }
        const singular = singularizeCategoryKey(norm);
        if (singular && !bySingularLabel.has(singular)) {
          bySingularLabel.set(singular, id);
        }
        // Also normalize "One-Handed X" <-> "One Hand X" and "Two-Handed X" <-> "Two Hand X"
        const handNorm = norm
          .replace(/\bone handed\b/g, 'one hand')
          .replace(/\btwo handed\b/g, 'two hand');
        if (handNorm !== norm) {
          if (!byNormalizedLabel.has(handNorm)) byNormalizedLabel.set(handNorm, id);
          const handSingular = singularizeCategoryKey(handNorm);
          if (handSingular && !bySingularLabel.has(handSingular)) {
            bySingularLabel.set(handSingular, id);
          }
        }
      }
    }
  }

  const built: TradeCategorySlugIndex = { byIdLower, byNormalizedLabel, bySingularLabel };
  if (cachedTradeCategories) {
    tradeSlugIndexCache.set(cachedTradeCategories, built);
  }
  return built;
}

/**
 * O(1) check whether a resolved Trade category slug actually exists in the live synced
 * `/api/trade2/data/filters` options list (used by Diagnostics to flag derived guesses).
 */
export function isSlugInLiveTradeCategories(
  slug: string | undefined,
  cachedTradeCategories?: ReadonlyArray<{ id: string; text: string }>
): boolean {
  if (!slug || !slug.trim() || !cachedTradeCategories || cachedTradeCategories.length === 0) {
    return false;
  }
  const index = buildTradeCategorySlugIndex(cachedTradeCategories);
  return index.byIdLower.has(slug.trim().toLowerCase());
}

/**
 * O(1) resolution of a category (or raw class name) to its official PoE 2 Trade API
 * `type_filters.category.option` slug:
 *  0. Explicit user `categorySlugOverrides` (saved in localStorage) — instant launch-day escape hatch.
 *  1. Exact ID or case-insensitive / CamelCase / singular-plural / trailing-"Tool" / shield-subclass
 *     match against live cached `/api/trade2/data/filters` options.
 *  2. Static PoE 2 alias dictionary (never inventing bogus `armour.towershield` / `weapon.traptool`).
 *  3. Category's pre-resolved `tradeCategorySlug` or built-in category ID fallback.
 */
export function resolveTradeCategorySlug(
  categoryOrName: string | Pick<ItemCategoryMeta, 'id' | 'label' | 'itemClass' | 'tradeCategorySlug'>,
  cachedTradeCategories?: ReadonlyArray<{ id: string; text: string }>,
  categorySlugOverrides?: Readonly<Record<string, string>>
): string {
  // Priority 0: Explicit user slug override (O(1) key lookup)
  if (categorySlugOverrides) {
    const overrideKey = typeof categoryOrName === 'string' ? categoryOrName : categoryOrName.id;
    const directOverride = categorySlugOverrides[overrideKey];
    if (typeof directOverride === 'string' && directOverride.trim()) {
      return directOverride.trim();
    }
  }

  const index = buildTradeCategorySlugIndex(cachedTradeCategories);

  const lookupInLiveIndex = (candidate?: string): string | undefined => {
    if (!candidate || !candidate.trim() || index.byIdLower.size === 0) return undefined;
    const trimmed = candidate.trim();

    // 1. Exact case-insensitive match on live Trade slug ID
    const byId = index.byIdLower.get(trimmed.toLowerCase());
    if (byId) return byId;

    // 2. Normalized CamelCase + hyphen/space + "One-Handed" <-> "One Hand" match on live text
    const norm = normalizeCategoryLookupKey(trimmed)
      .replace(/\bone handed\b/g, 'one hand')
      .replace(/\btwo handed\b/g, 'two hand');
    const exact = index.byNormalizedLabel.get(norm);
    if (exact) return exact;

    // 3. Singular/plural normalization (Trap <-> Traps, Shield <-> Shields, Targe <-> Targes, Focus <-> Foci, etc.)
    const singular = singularizeCategoryKey(norm);
    const bySingular = index.bySingularLabel.get(singular);
    if (bySingular) return bySingular;

    // 4. Strip trailing " Tool" / " Tools" (e.g. "Trap Tool" / "TrapTool" -> "Trap" / "Traps")
    const withoutTool = norm.replace(/\s+tools?$/i, '').trim();
    if (withoutTool && withoutTool !== norm) {
      const toolExact = index.byNormalizedLabel.get(withoutTool);
      if (toolExact) return toolExact;
      const toolSingular = index.bySingularLabel.get(singularizeCategoryKey(withoutTool));
      if (toolSingular) return toolSingular;
    }

    // 5. Shield subclasses (Tower Shield, Crest Shield, Targe): exact dedicated subclass slug was already
    //    checked in steps 1-3 above; if absent in live Trade filters, cleanly fall back to live `armour.shield`.
    if (SHIELD_SUBCLASS_RE.test(norm)) {
      const liveShield =
        index.byIdLower.get('armour.shield') ?? index.bySingularLabel.get('shield');
      if (liveShield) return liveShield;
    }

    return undefined;
  };

  if (typeof categoryOrName === 'string') {
    const liveHit = lookupInLiveIndex(categoryOrName);
    if (liveHit) return liveHit;

    const norm = normalizeCategoryLookupKey(categoryOrName);
    const withoutTool = norm.replace(/\s+tools?$/i, '').trim();
    const aliasHit =
      STATIC_CATEGORY_SLUG_ALIASES[norm] ??
      STATIC_CATEGORY_SLUG_ALIASES[singularizeCategoryKey(norm)] ??
      (withoutTool ? STATIC_CATEGORY_SLUG_ALIASES[withoutTool] : undefined);
    if (aliasHit) {
      return index.byIdLower.get(aliasHit.toLowerCase()) ?? aliasHit;
    }
    return categoryOrName.trim();
  }

  // Object form: try live Trade filters against explicit slug, itemClass, label, and id FIRST
  const liveFromSlug = lookupInLiveIndex(categoryOrName.tradeCategorySlug);
  if (liveFromSlug) return liveFromSlug;

  const liveFromItemClass = lookupInLiveIndex(categoryOrName.itemClass);
  if (liveFromItemClass) return liveFromItemClass;

  const liveFromLabel = lookupInLiveIndex(categoryOrName.label);
  if (liveFromLabel) return liveFromLabel;

  const liveFromId = lookupInLiveIndex(categoryOrName.id);
  if (liveFromId) return liveFromId;

  // Check static aliases (e.g. Trap Tool -> weapon.trap, Tower Shield / Targe / Crest Shield -> armour.shield)
  // before falling back to a stale/derived `tradeCategorySlug`
  for (const raw of [categoryOrName.itemClass, categoryOrName.label]) {
    if (!raw) continue;
    const norm = normalizeCategoryLookupKey(raw);
    const withoutTool = norm.replace(/\s+tools?$/i, '').trim();
    const aliasHit =
      STATIC_CATEGORY_SLUG_ALIASES[norm] ??
      STATIC_CATEGORY_SLUG_ALIASES[singularizeCategoryKey(norm)] ??
      (withoutTool ? STATIC_CATEGORY_SLUG_ALIASES[withoutTool] : undefined);
    if (aliasHit) {
      return index.byIdLower.get(aliasHit.toLowerCase()) ?? aliasHit;
    }
  }

  if (categoryOrName.tradeCategorySlug && categoryOrName.tradeCategorySlug.trim()) {
    return categoryOrName.tradeCategorySlug.trim();
  }

  return categoryOrName.id;
}
