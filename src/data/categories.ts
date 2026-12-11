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
  other: 'Other Equipment',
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
  'trap tool': 'weapon.trap',
  'trap tools': 'weapon.trap',
};

function normalizeCategoryLookupKey(raw: string): string {
  return raw
    .trim()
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
 * O(1) resolution of a category (or raw class name) to its official PoE 2 Trade API
 * `type_filters.category.option` slug:
 *  0. Explicit user `categorySlugOverrides` (saved in localStorage) — instant launch-day escape hatch.
 *  1. Exact ID or case-insensitive / singular-plural label match against live cached
 *     `/api/trade2/data/filters` options (handles Patch 1.0 Traps & any new class automatically).
 *  2. Category's pre-resolved `tradeCategorySlug` (if present).
 *  3. Static PoE 2 alias dictionary & built-in category ID fallback.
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
    if (!candidate || !candidate.trim()) return undefined;
    const trimmed = candidate.trim();
    const byId = index.byIdLower.get(trimmed.toLowerCase());
    if (byId) return byId;

    const norm = normalizeCategoryLookupKey(trimmed)
      .replace(/\bone handed\b/g, 'one hand')
      .replace(/\btwo handed\b/g, 'two hand');
    const exact = index.byNormalizedLabel.get(norm);
    if (exact) return exact;

    const singular = singularizeCategoryKey(norm);
    return index.bySingularLabel.get(singular);
  };

  if (typeof categoryOrName === 'string') {
    const liveHit = lookupInLiveIndex(categoryOrName);
    if (liveHit) return liveHit;

    const norm = normalizeCategoryLookupKey(categoryOrName);
    const aliasHit =
      STATIC_CATEGORY_SLUG_ALIASES[norm] ??
      STATIC_CATEGORY_SLUG_ALIASES[singularizeCategoryKey(norm)];
    if (aliasHit) {
      return index.byIdLower.get(aliasHit.toLowerCase()) ?? aliasHit;
    }
    return categoryOrName.trim();
  }

  // Object form: try live Trade filters against explicit slug, itemClass, label, and id
  const liveFromSlug = lookupInLiveIndex(categoryOrName.tradeCategorySlug);
  if (liveFromSlug) return liveFromSlug;

  const liveFromItemClass = lookupInLiveIndex(categoryOrName.itemClass);
  if (liveFromItemClass) return liveFromItemClass;

  const liveFromLabel = lookupInLiveIndex(categoryOrName.label);
  if (liveFromLabel) return liveFromLabel;

  const liveFromId = lookupInLiveIndex(categoryOrName.id);
  if (liveFromId) return liveFromId;

  if (categoryOrName.tradeCategorySlug && categoryOrName.tradeCategorySlug.trim()) {
    return categoryOrName.tradeCategorySlug.trim();
  }

  for (const raw of [categoryOrName.itemClass, categoryOrName.label]) {
    if (!raw) continue;
    const norm = normalizeCategoryLookupKey(raw);
    const aliasHit =
      STATIC_CATEGORY_SLUG_ALIASES[norm] ??
      STATIC_CATEGORY_SLUG_ALIASES[singularizeCategoryKey(norm)];
    if (aliasHit) return aliasHit;
  }

  return categoryOrName.id;
}
