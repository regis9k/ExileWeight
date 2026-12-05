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
  weapon: 'Weapons',
};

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
 * True for martial / attack weapons that deal hit DPS (excludes caster weapons: Wand, Staff, Sceptre).
 */
export function isAttackWeaponCategory(category: ItemCategoryMeta): boolean {
  return category.isWeapon && !NON_ATTACK_WEAPON_CATEGORY_IDS.has(category.id);
}

export function isArmourDefenseCategory(category: ItemCategoryMeta): boolean {
  return ARMOUR_DEFENSE_CATEGORY_IDS.has(category.id);
}

/**
 * True for categories that support equipment-level Spirit filtering in PoE 2 Trade
 * (Sceptres + Armour & Defensive Offhands).
 */
export function hasEquipmentSpiritFilter(category: ItemCategoryMeta): boolean {
  return category.id === 'weapon.sceptre' || isArmourDefenseCategory(category);
}

/**
 * True for equipment categories that can have Augmentable Sockets (Runes / Soul Cores):
 * Body Armour, Helmet, Gloves, Boots, Shields, Bucklers, Focuses, and all Weapons.
 * Excludes Rings, Amulets, Belts, Quivers, Charms, and Jewels.
 */
export function isSocketableCategory(category: ItemCategoryMeta): boolean {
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

export function getCategoryById(id: string, categories: ItemCategoryMeta[] = POE2_CATEGORIES): ItemCategoryMeta | undefined {
  return categories.find((c) => c.id === id);
}
