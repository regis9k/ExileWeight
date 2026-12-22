import { POE2_CATEGORIES } from './categories';
import { BaseItemEntry, ModDatabase, ModDefinition, TradeStatEntry } from '../types/poe2';
import { parseAllPob2UniquesFiles } from '../utils/uniqueParser';

/**
 * Real official Path of Exile 2 Trade API stat IDs for the Starter Demo catalog.
 * Allows immediate testing of Weighted Sum searches, Open Affix filters, and Map ID picker.
 */
export const STARTER_TRADE_STATS: TradeStatEntry[] = [
  // Official PoE 2 Trade API native pseudo.* stats
  { id: 'pseudo.pseudo_total_elemental_resistance', text: '#% total Elemental Resistance', type: 'pseudo' },
  { id: 'pseudo.pseudo_total_fire_resistance', text: '+#% total to Fire Resistance', type: 'pseudo' },
  { id: 'pseudo.pseudo_total_cold_resistance', text: '+#% total to Cold Resistance', type: 'pseudo' },
  { id: 'pseudo.pseudo_total_lightning_resistance', text: '+#% total to Lightning Resistance', type: 'pseudo' },
  { id: 'pseudo.pseudo_total_chaos_resistance', text: '#% total to Chaos Resistance', type: 'pseudo' },
  { id: 'pseudo.pseudo_total_attributes', text: '+# total to Attributes', type: 'pseudo' },
  { id: 'pseudo.pseudo_total_strength', text: '+# total to Strength', type: 'pseudo' },
  { id: 'pseudo.pseudo_total_dexterity', text: '+# total to Dexterity', type: 'pseudo' },
  { id: 'pseudo.pseudo_total_intelligence', text: '+# total to Intelligence', type: 'pseudo' },
  { id: 'pseudo.pseudo_total_life', text: '+# total maximum Life', type: 'pseudo' },
  { id: 'pseudo.pseudo_total_mana', text: '+# total maximum Mana', type: 'pseudo' },
  { id: 'pseudo.pseudo_number_of_implicit_mods', text: '# Implicit Modifiers', type: 'pseudo' },
  { id: 'pseudo.pseudo_number_of_prefix_mods', text: '# Prefix Modifiers', type: 'pseudo' },
  { id: 'pseudo.pseudo_number_of_suffix_mods', text: '# Suffix Modifiers', type: 'pseudo' },
  { id: 'pseudo.pseudo_number_of_empty_prefix_mods', text: '# Empty Prefix Modifiers', type: 'pseudo' },
  { id: 'pseudo.pseudo_number_of_empty_suffix_mods', text: '# Empty Suffix Modifiers', type: 'pseudo' },
  { id: 'pseudo.pseudo_number_of_empty_affix_mods', text: '# Empty Modifiers', type: 'pseudo' },
  { id: 'pseudo.pseudo_number_of_affix_mods', text: '# Modifiers', type: 'pseudo' },

  // Explicit Armour / Life / Defences
  { id: 'explicit.stat_3299347043', text: '+# to maximum Life', type: 'explicit' },
  { id: 'explicit.stat_1050105434', text: '+# to maximum Mana', type: 'explicit' },
  { id: 'explicit.stat_809229260', text: '+# to Armour (Local)', type: 'explicit' },
  { id: 'explicit.stat_1062208444', text: '#% increased Armour (Local)', type: 'explicit' },
  { id: 'explicit.stat_53045048', text: '+# to Evasion Rating (Local)', type: 'explicit' },
  { id: 'explicit.stat_124859000', text: '#% increased Evasion Rating (Local)', type: 'explicit' },
  { id: 'explicit.stat_4052037485', text: '+# to maximum Energy Shield (Local)', type: 'explicit' },
  { id: 'explicit.stat_4015621042', text: '#% increased Energy Shield (Local)', type: 'explicit' },

  // Explicit Flat Added Damage to Attacks
  { id: 'explicit.stat_3032590688', text: 'Adds # to # Physical Damage to Attacks', type: 'explicit' },
  { id: 'explicit.stat_1573130764', text: 'Adds # to # Fire Damage to Attacks', type: 'explicit' },
  { id: 'explicit.stat_4067062424', text: 'Adds # to # Cold Damage to Attacks', type: 'explicit' },
  { id: 'explicit.stat_1754445556', text: 'Adds # to # Lightning Damage to Attacks', type: 'explicit' },
  { id: 'explicit.stat_1570770415', text: 'Adds # to # Chaos Damage to Attacks', type: 'explicit' },
  { id: 'explicit.stat_3639275092', text: '#% reduced Attack Speed', type: 'explicit' },
  { id: 'explicit.stat_2482852589', text: '#% increased Damage taken', type: 'explicit' },

  // Explicit Weapon Local Mods
  { id: 'explicit.stat_1509134228', text: '#% increased Physical Damage (Local)', type: 'explicit' },
  { id: 'explicit.stat_1940865751', text: 'Adds # to # Physical Damage (Local)', type: 'explicit' },
  { id: 'explicit.stat_709508406', text: 'Adds # to # Fire Damage (Local)', type: 'explicit' },
  { id: 'explicit.stat_1037193709', text: 'Adds # to # Cold Damage (Local)', type: 'explicit' },
  { id: 'explicit.stat_3336890334', text: 'Adds # to # Lightning Damage (Local)', type: 'explicit' },
  { id: 'explicit.stat_210067635', text: '#% increased Attack Speed (Local)', type: 'explicit' },
  { id: 'explicit.stat_2375316951', text: '+#% to Critical Hit Chance (Local)', type: 'explicit' },
  { id: 'explicit.stat_587431675', text: '#% increased Critical Hit Chance', type: 'explicit' },
  { id: 'explicit.stat_2866361420', text: '#% increased Armour', type: 'explicit' },
  { id: 'explicit.stat_2106365538', text: '#% increased Evasion Rating', type: 'explicit' },
  { id: 'explicit.stat_4015621042_global', text: '#% increased maximum Energy Shield', type: 'explicit' },
  { id: 'explicit.stat_4147897060', text: '#% increased Block chance', type: 'explicit' },
  { id: 'explicit.stat_2974417149', text: '#% increased Spell Damage', type: 'explicit' },
  { id: 'explicit.stat_210067635_atk', text: '#% increased Attack Damage', type: 'explicit' },
  { id: 'explicit.stat_1839076647', text: '#% increased Projectile Damage', type: 'explicit' },
  { id: 'explicit.stat_3556824919', text: '#% increased Critical Damage Bonus', type: 'explicit' },
  { id: 'explicit.stat_3885405204', text: '+# to Level of all Projectile Skills', type: 'explicit' },
  { id: 'explicit.stat_9187492', text: '+# to Level of all Melee Skills', type: 'explicit' },
  // Time-Lost Jewel & Unique Jewel starter stats
  { id: 'explicit.stat_timelost_notable_ar', text: 'Notable Passive Skills in Radius also grant #% increased Armour', type: 'explicit' },
  { id: 'explicit.stat_timelost_notable_ev', text: 'Notable Passive Skills in Radius also grant #% increased Evasion Rating', type: 'explicit' },
  { id: 'explicit.stat_timelost_notable_es', text: 'Notable Passive Skills in Radius also grant #% increased maximum Energy Shield', type: 'explicit' },
  { id: 'explicit.stat_timelost_notable_crit', text: 'Notable Passive Skills in Radius also grant #% increased Critical Hit Chance', type: 'explicit' },
  { id: 'explicit.stat_timelost_small_as', text: 'Small Passive Skills in Radius also grant #% increased Attack Speed', type: 'explicit' },
  { id: 'explicit.stat_timelost_small_cs', text: 'Small Passive Skills in Radius also grant #% increased Cast Speed', type: 'explicit' },
  { id: 'explicit.stat_timelost_small_eff', text: '#% increased Effect of Small Passive Skills in Radius', type: 'explicit' },
  { id: 'explicit.stat_timelost_notable_res', text: 'Notable Passive Skills in Radius also grant +#% to all Elemental Resistances', type: 'explicit' },
  { id: 'explicit.stat_adorned_magic_jewel', text: '#% increased Effect of Socketed Corrupted Magic Jewels', type: 'explicit' },

  // Charm, Life Flask, Mana Flask & Precursor Tablet starter explicit stats (live PoE 2 Trade IDs)
  { id: 'explicit.stat_1423639565', text: '#% increased Charges', type: 'explicit' },
  { id: 'explicit.stat_1676060246', text: '#% increased Charges gained', type: 'explicit' },
  { id: 'explicit.stat_2485116220', text: '#% reduced Charges per use', type: 'explicit' },
  { id: 'explicit.stat_1389754388', text: '#% increased Duration', type: 'explicit' },
  { id: 'explicit.stat_2128584505', text: 'Gains # Charges per Second', type: 'explicit' },
  { id: 'explicit.stat_2341269061', text: 'Grants # Guard for # seconds when used', type: 'explicit' },
  { id: 'explicit.stat_1875158664', text: '#% increased Amount Recovered', type: 'explicit' },
  { id: 'explicit.stat_3196823591', text: '#% of Recovery applied Instantly', type: 'explicit' },
  { id: 'explicit.stat_3741323227', text: '#% increased Recovery rate', type: 'explicit' },
  { id: 'explicit.stat_1574296990', text: 'Recover #% more Life if used while on Low Life', type: 'explicit' },
  { id: 'explicit.stat_2908688298', text: 'Gains # Charges per Second', type: 'explicit' },
  { id: 'explicit.stat_1484500028', text: '#% increased Quantity of Items found in your Maps', type: 'explicit' },
  { id: 'explicit.stat_3873704640', text: '#% increased Rarity of Items found in your Maps', type: 'explicit' },
  { id: 'explicit.stat_2017682521', text: '#% increased Pack Size in your Maps', type: 'explicit' },
  { id: 'explicit.stat_1739365446', text: '#% increased Quantity of Breach Splinters dropped by Breach Monsters in your Maps', type: 'explicit' },
  { id: 'explicit.stat_2162097452', text: 'Breaches in your Maps have #% increased Monster density', type: 'explicit' },
  { id: 'explicit.stat_2508044078', text: 'Ritual Altars in your Maps allow rerolling Favours an additional time', type: 'explicit' },
  { id: 'explicit.stat_1504901386', text: '#% increased Quantity of Logbooks dropped by Runic Monsters in your Maps', type: 'explicit' },
  { id: 'explicit.stat_3276224428', text: 'Delirium Monsters in your Maps have #% increased Pack Size', type: 'explicit' },
  { id: 'explicit.stat_2836606623', text: 'Map Bosses in your Maps have #% increased chance to drop a Waystone', type: 'explicit' },

  // Trial of the Sekhemas Relic stats (official PoE 2 Trade `sanctum.*` pool)
  { id: 'sanctum.stat_3096543632', text: '+#% to Honour Resistance', type: 'sanctum' },
  { id: 'sanctum.stat_290775436', text: '#% increased maximum Honour', type: 'sanctum' },
  { id: 'sanctum.stat_3879011313', text: '#% increased Defences', type: 'sanctum' },
  { id: 'sanctum.stat_3255008568', text: '#% increased Quantity of Relics dropped by Monsters', type: 'sanctum' },
  { id: 'sanctum.stat_3970123360', text: 'Bosses take #% increased Damage', type: 'sanctum' },
  { id: 'sanctum.stat_1583320325', text: '#% increased Movement Speed', type: 'sanctum' },
  { id: 'sanctum.stat_4057192895', text: 'The Merchant has # additional Choices', type: 'sanctum' },
  { id: 'sanctum.stat_2341269062', text: 'Gain # Sacred Water at the start of the Trial', type: 'sanctum' },

  // Explicit Suffixes — Speed, Attributes, Resistances, Utility
  { id: 'explicit.stat_681332047', text: '#% increased Attack Speed', type: 'explicit' },
  { id: 'explicit.stat_4080418644', text: '+# to Strength', type: 'explicit' },
  { id: 'explicit.stat_3261801346', text: '+# to Dexterity', type: 'explicit' },
  { id: 'explicit.stat_328541901', text: '+# to Intelligence', type: 'explicit' },
  { id: 'explicit.stat_3372524247', text: '+#% to Fire Resistance', type: 'explicit' },
  { id: 'explicit.stat_4220027924', text: '+#% to Cold Resistance', type: 'explicit' },
  { id: 'explicit.stat_1671376347', text: '+#% to Lightning Resistance', type: 'explicit' },
  { id: 'explicit.stat_2923486259', text: '+#% to Chaos Resistance', type: 'explicit' },
  { id: 'explicit.stat_2901986750', text: '+#% to all Elemental Resistances', type: 'explicit' },
  { id: 'explicit.stat_803737631', text: '+# to Accuracy Rating', type: 'explicit' },
  { id: 'explicit.stat_3917489142', text: '#% increased Rarity of Items found', type: 'explicit' },
  { id: 'explicit.stat_2891184298', text: '#% increased Cast Speed', type: 'explicit' },
  { id: 'explicit.stat_3325883026', text: 'Regenerate # Life per second', type: 'explicit' },
  { id: 'explicit.stat_789117908', text: '#% increased Mana Regeneration Rate', type: 'explicit' },
  { id: 'explicit.stat_2250533757', text: '#% increased Movement Speed', type: 'explicit' },
  { id: 'explicit.stat_1263695895', text: 'Leech #% of Physical Attack Damage as Life', type: 'explicit' },
  { id: 'explicit.stat_669069897', text: 'Leech #% of Physical Attack Damage as Mana', type: 'explicit' },

  // Explicit Attributes (Dual & All), Spirit & Extra Elemental Damage
  { id: 'explicit.stat_1379411836', text: '+# to all Attributes', type: 'explicit' },
  { id: 'explicit.stat_2264523604', text: '+# to Strength and Dexterity', type: 'explicit' },
  { id: 'explicit.stat_153777645', text: '+# to Strength and Intelligence', type: 'explicit' },
  { id: 'explicit.stat_2300185227', text: '+# to Dexterity and Intelligence', type: 'explicit' },
  { id: 'explicit.stat_3981240776', text: '+# to Spirit', type: 'explicit' },
  { id: 'explicit.stat_3015669065', text: 'Gain #% of Damage as Extra Fire Damage', type: 'explicit' },
  { id: 'explicit.stat_2505884597', text: 'Gain #% of Damage as Extra Cold Damage', type: 'explicit' },
  { id: 'explicit.stat_3278136794', text: 'Gain #% of Damage as Extra Lightning Damage', type: 'explicit' },
  { id: 'explicit.stat_1613322341', text: '#% increased bonuses gained from Equipped Rings', type: 'explicit' },
  { id: 'explicit.stat_2213584313', text: '#% increased bonuses gained from Equipped Left Ring', type: 'explicit' },
  { id: 'explicit.stat_280731498', text: '#% increased bonuses gained from Equipped Right Ring', type: 'explicit' },
  { id: 'explicit.stat_3544800472', text: '#% increased Bonuses gained from Equipped Quiver', type: 'explicit' },
  { id: 'explicit.stat_3759663284', text: '#% increased Damage taken', type: 'explicit' },
  { id: 'explicit.stat_915769802', text: '+# to Stun Threshold', type: 'explicit' },
  { id: 'explicit.stat_3484657501', text: '+# to Armour', type: 'explicit' },
  { id: 'explicit.stat_2447209493', text: '#% increased Flammability Magnitude', type: 'explicit' },
  { id: 'explicit.stat_293638271', text: '#% increased chance to Shock', type: 'explicit' },

  // Granted Skill stats (official PoE 2 Trade API `skill.*` pool)
  { id: 'skill.rend', text: 'Grants Skill: Level # Rend', type: 'skill' },
  { id: 'skill.crushing_fear', text: 'Grants Skill: Level # Crushing Fear', type: 'skill' },

  // Implicit Resistances, Life, Mana, Attributes, Rarity & Spirit
  { id: 'implicit.stat_3372524247', text: '+#% to Fire Resistance', type: 'implicit' },
  { id: 'implicit.stat_4220027924', text: '+#% to Cold Resistance', type: 'implicit' },
  { id: 'implicit.stat_1671376347', text: '+#% to Lightning Resistance', type: 'implicit' },
  { id: 'implicit.stat_2923486259', text: '+#% to Chaos Resistance', type: 'implicit' },
  { id: 'implicit.stat_2901986750', text: '+#% to all Elemental Resistances', type: 'implicit' },
  { id: 'implicit.stat_3299347043', text: '+# to maximum Life', type: 'implicit' },
  { id: 'implicit.stat_1050105434', text: '+# to maximum Mana', type: 'implicit' },
  { id: 'implicit.stat_4080418644', text: '+# to Strength', type: 'implicit' },
  { id: 'implicit.stat_3261801346', text: '+# to Dexterity', type: 'implicit' },
  { id: 'implicit.stat_328541901', text: '+# to Intelligence', type: 'implicit' },
  { id: 'implicit.stat_1379411836', text: '+# to all Attributes', type: 'implicit' },
  { id: 'implicit.stat_2264523604', text: '+# to Strength and Dexterity', type: 'implicit' },
  { id: 'implicit.stat_153777645', text: '+# to Strength and Intelligence', type: 'implicit' },
  { id: 'implicit.stat_2300185227', text: '+# to Dexterity and Intelligence', type: 'implicit' },
  { id: 'implicit.stat_3917489142', text: '#% increased Rarity of Items found', type: 'implicit' },
  { id: 'implicit.stat_3981240776', text: '+# to Spirit', type: 'implicit' },

  // Desecrated Mods (distinct PoE 2 Desecrated pool)
  { id: 'desecrated.stat_681332047', text: '#% increased Attack Speed', type: 'desecrated' },
  { id: 'desecrated.stat_3299347043', text: '+# to maximum Life', type: 'desecrated' },
  { id: 'desecrated.stat_1050105434', text: '+# to maximum Mana', type: 'desecrated' },
  { id: 'desecrated.stat_4080418644', text: '+# to Strength', type: 'desecrated' },
  { id: 'desecrated.stat_3261801346', text: '+# to Dexterity', type: 'desecrated' },
  { id: 'desecrated.stat_328541901', text: '+# to Intelligence', type: 'desecrated' },
  { id: 'desecrated.stat_1379411836', text: '+# to all Attributes', type: 'desecrated' },
  { id: 'desecrated.stat_2923486259', text: '+#% to Chaos Resistance', type: 'desecrated' },
  { id: 'desecrated.stat_3556824919', text: '#% increased Critical Damage Bonus', type: 'desecrated' },
  { id: 'desecrated.stat_2901986750', text: '+#% to all Elemental Resistances', type: 'desecrated' },
  { id: 'desecrated.stat_3917489142', text: '#% increased Rarity of Items found', type: 'desecrated' },
  { id: 'desecrated.stat_3981240776', text: '+# to Spirit', type: 'desecrated' },

  // Vaal Corruption Enchantments (PoE 2 Trade API `enchant.*` pool)
  { id: 'enchant.stat_124859000', text: '#% increased Evasion Rating (Local)', type: 'enchant' },
  { id: 'enchant.stat_1062208444', text: '#% increased Armour (Local)', type: 'enchant' },
  { id: 'enchant.stat_4015621042', text: '#% increased Energy Shield (Local)', type: 'enchant' },
  { id: 'enchant.stat_3299347043', text: '+# to maximum Life', type: 'enchant' },
  { id: 'enchant.stat_3372524247', text: '+#% to Fire Resistance', type: 'enchant' },
  { id: 'enchant.stat_4220027924', text: '+#% to Cold Resistance', type: 'enchant' },
  { id: 'enchant.stat_1671376347', text: '+#% to Lightning Resistance', type: 'enchant' },
  { id: 'enchant.stat_2923486259', text: '+#% to Chaos Resistance', type: 'enchant' },
  { id: 'enchant.stat_2901986750', text: '+#% to all Elemental Resistances', type: 'enchant' },
  { id: 'enchant.stat_3917489142', text: '#% increased Rarity of Items found', type: 'enchant' },
  { id: 'enchant.stat_3261801346', text: '+# to Dexterity', type: 'enchant' },
  { id: 'enchant.stat_4080418644', text: '+# to Strength', type: 'enchant' },
  { id: 'enchant.stat_328541901', text: '+# to Intelligence', type: 'enchant' },
  { id: 'enchant.stat_1725749947', text: '+#% to all Maximum Elemental Resistances', type: 'enchant' },

  // Socketed Rune / Soul Core stats (PoE 2 Trade API `rune.*` pool)
  { id: 'rune.stat_3321629045', text: '#% increased Armour, Evasion and Energy Shield', type: 'rune' },
  { id: 'rune.stat_1062208444', text: '#% increased Armour', type: 'rune' },
  { id: 'rune.stat_124859000', text: '#% increased Evasion Rating', type: 'rune' },
  { id: 'rune.stat_4015621042', text: '#% increased Energy Shield', type: 'rune' },
  { id: 'rune.stat_1509134228', text: '#% increased Physical Damage', type: 'rune' },
  { id: 'rune.stat_1940865751', text: 'Adds # to # Physical Damage', type: 'rune' },
  { id: 'rune.stat_709508406', text: 'Adds # to # Fire Damage', type: 'rune' },
  { id: 'rune.stat_1037193709', text: 'Adds # to # Cold Damage', type: 'rune' },
  { id: 'rune.stat_3336890334', text: 'Adds # to # Lightning Damage', type: 'rune' },
  { id: 'rune.stat_210067635', text: '#% increased Attack Speed', type: 'rune' },
  // Non-inflating utility/resistance rune (must NEVER be excluded by No Def/DPS Runes)
  { id: 'rune.stat_3372524247', text: '+#% to Fire Resistance', type: 'rune' },
];

const STARTER_GLOVES_MODS: ModDefinition[] = [
  // === BASE PREFIXES ===
  {
    id: 'starter::armour.gloves::max_life',
    group: 'IncreasedLife',
    categoryId: 'armour.gloves',
    text: '+# to maximum Life',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_3299347043',
    tradeStatText: '+# to maximum Life',
    tiers: [
      { id: 'Life9', name: 'Vigorous', tierNumber: 1, requiredLevel: 81, values: [{ min: 115, max: 139 }] },
      { id: 'Life8', name: 'Rapturous', tierNumber: 2, requiredLevel: 72, values: [{ min: 100, max: 114 }] },
      { id: 'Life7', name: 'Athlete\'s', tierNumber: 3, requiredLevel: 64, values: [{ min: 85, max: 99 }] },
      { id: 'Life6', name: 'Virile', tierNumber: 4, requiredLevel: 54, values: [{ min: 70, max: 84 }] },
      { id: 'Life5', name: 'Rotund', tierNumber: 5, requiredLevel: 44, values: [{ min: 55, max: 69 }] },
      { id: 'Life4', name: 'Stout', tierNumber: 6, requiredLevel: 30, values: [{ min: 40, max: 54 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::flat_armour',
    group: 'BaseLocalDefences',
    categoryId: 'armour.gloves',
    text: '+# to Armour (Local)',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    defenseSubtypes: ['str', 'str_dex', 'str_int'],
    tradeStatId: 'explicit.stat_809229260',
    tradeStatText: '+# to Armour (Local)',
    tiers: [
      { id: 'ArmourFlat6', name: 'Carapaced', tierNumber: 1, requiredLevel: 78, values: [{ min: 92, max: 120 }] },
      { id: 'ArmourFlat5', name: 'Plated', tierNumber: 2, requiredLevel: 66, values: [{ min: 68, max: 91 }] },
      { id: 'ArmourFlat4', name: 'Fortified', tierNumber: 3, requiredLevel: 52, values: [{ min: 48, max: 67 }] },
      { id: 'ArmourFlat3', name: 'Reinforced', tierNumber: 4, requiredLevel: 36, values: [{ min: 30, max: 47 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::pct_armour',
    group: 'DefencesPercent',
    categoryId: 'armour.gloves',
    text: '#% increased Armour (Local)',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    defenseSubtypes: ['str'],
    tradeStatId: 'explicit.stat_1062208444',
    tradeStatText: '#% increased Armour (Local)',
    tiers: [
      { id: 'ArmourPct6', name: 'Unassailable', tierNumber: 1, requiredLevel: 82, values: [{ min: 92, max: 110 }] },
      { id: 'ArmourPct5', name: 'Indomitable', tierNumber: 2, requiredLevel: 70, values: [{ min: 74, max: 91 }] },
      { id: 'ArmourPct4', name: 'Dauntless', tierNumber: 3, requiredLevel: 56, values: [{ min: 56, max: 73 }] },
      { id: 'ArmourPct3', name: 'Stalwart', tierNumber: 4, requiredLevel: 40, values: [{ min: 38, max: 55 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::flat_evasion',
    group: 'BaseLocalEvasion',
    categoryId: 'armour.gloves',
    text: '+# to Evasion Rating (Local)',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    defenseSubtypes: ['dex', 'str_dex', 'dex_int'],
    tradeStatId: 'explicit.stat_53045048',
    tradeStatText: '+# to Evasion Rating (Local)',
    tiers: [
      { id: 'EvaFlat6', name: 'Mirage\'s', tierNumber: 1, requiredLevel: 78, values: [{ min: 92, max: 120 }] },
      { id: 'EvaFlat5', name: 'Phantom\'s', tierNumber: 2, requiredLevel: 66, values: [{ min: 68, max: 91 }] },
      { id: 'EvaFlat4', name: 'Vaporous', tierNumber: 3, requiredLevel: 52, values: [{ min: 48, max: 67 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::flat_es',
    group: 'BaseLocalES',
    categoryId: 'armour.gloves',
    text: '+# to maximum Energy Shield (Local)',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    defenseSubtypes: ['int', 'str_int', 'dex_int'],
    tradeStatId: 'explicit.stat_4052037485',
    tradeStatText: '+# to maximum Energy Shield (Local)',
    tiers: [
      { id: 'ESFlat6', name: 'Resplendent', tierNumber: 1, requiredLevel: 78, values: [{ min: 38, max: 49 }] },
      { id: 'ESFlat5', name: 'Incandescent', tierNumber: 2, requiredLevel: 66, values: [{ min: 28, max: 37 }] },
      { id: 'ESFlat4', name: 'Scintillating', tierNumber: 3, requiredLevel: 52, values: [{ min: 20, max: 27 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::add_phys_attacks',
    group: 'PhysicalDamage',
    categoryId: 'armour.gloves',
    text: 'Adds # to # Physical Damage to Attacks',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: true,
    isLocal: false,
    tradeStatId: 'explicit.stat_3032590688',
    tradeStatText: 'Adds # to # Physical Damage to Attacks',
    tiers: [
      { id: 'GlovePhys5', name: 'Flaring', tierNumber: 1, requiredLevel: 77, values: [{ min: 10, max: 14 }, { min: 19, max: 26 }] },
      { id: 'GlovePhys4', name: 'Tempered', tierNumber: 2, requiredLevel: 65, values: [{ min: 8, max: 11 }, { min: 15, max: 21 }] },
      { id: 'GlovePhys3', name: 'Razor-Sharp', tierNumber: 3, requiredLevel: 50, values: [{ min: 6, max: 8 }, { min: 11, max: 15 }] },
      { id: 'GlovePhys2', name: 'Annealed', tierNumber: 4, requiredLevel: 34, values: [{ min: 4, max: 6 }, { min: 8, max: 11 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::add_fire_attacks',
    group: 'FireDamage',
    categoryId: 'armour.gloves',
    text: 'Adds # to # Fire Damage to Attacks',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: true,
    isLocal: false,
    tradeStatId: 'explicit.stat_1573130764',
    tradeStatText: 'Adds # to # Fire Damage to Attacks',
    tiers: [
      { id: 'GloveFire5', name: 'Carbonising', tierNumber: 1, requiredLevel: 77, values: [{ min: 17, max: 24 }, { min: 30, max: 42 }] },
      { id: 'GloveFire4', name: 'Cremating', tierNumber: 2, requiredLevel: 64, values: [{ min: 13, max: 19 }, { min: 23, max: 33 }] },
      { id: 'GloveFire3', name: 'Blasting', tierNumber: 3, requiredLevel: 48, values: [{ min: 9, max: 14 }, { min: 16, max: 24 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::add_cold_attacks',
    group: 'ColdDamage',
    categoryId: 'armour.gloves',
    text: 'Adds # to # Cold Damage to Attacks',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: true,
    isLocal: false,
    tradeStatId: 'explicit.stat_4067062424',
    tradeStatText: 'Adds # to # Cold Damage to Attacks',
    tiers: [
      { id: 'GloveCold5', name: 'Crystallising', tierNumber: 1, requiredLevel: 77, values: [{ min: 16, max: 22 }, { min: 28, max: 38 }] },
      { id: 'GloveCold4', name: 'Entombing', tierNumber: 2, requiredLevel: 64, values: [{ min: 12, max: 17 }, { min: 21, max: 30 }] },
      { id: 'GloveCold3', name: 'Glaciated', tierNumber: 3, requiredLevel: 48, values: [{ min: 8, max: 12 }, { min: 15, max: 22 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::add_lightning_attacks',
    group: 'LightningDamage',
    categoryId: 'armour.gloves',
    text: 'Adds # to # Lightning Damage to Attacks',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: true,
    isLocal: false,
    tradeStatId: 'explicit.stat_1754445556',
    tradeStatText: 'Adds # to # Lightning Damage to Attacks',
    tiers: [
      { id: 'GloveLight5', name: 'Vaporising', tierNumber: 1, requiredLevel: 77, values: [{ min: 2, max: 5 }, { min: 44, max: 63 }] },
      { id: 'GloveLight4', name: 'Electrocuting', tierNumber: 2, requiredLevel: 64, values: [{ min: 2, max: 4 }, { min: 34, max: 48 }] },
      { id: 'GloveLight3', name: 'Discharging', tierNumber: 3, requiredLevel: 48, values: [{ min: 1, max: 3 }, { min: 24, max: 35 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::max_mana',
    group: 'IncreasedMana',
    categoryId: 'armour.gloves',
    text: '+# to maximum Mana',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_1050105434',
    tradeStatText: '+# to maximum Mana',
    tiers: [
      { id: 'Mana7', name: 'Zaffre', tierNumber: 1, requiredLevel: 80, values: [{ min: 95, max: 114 }] },
      { id: 'Mana6', name: 'Blue', tierNumber: 2, requiredLevel: 68, values: [{ min: 76, max: 94 }] },
      { id: 'Mana5', name: 'Mazarine', tierNumber: 3, requiredLevel: 54, values: [{ min: 58, max: 75 }] },
    ],
  },

  // === BASE SUFFIXES ===
  {
    id: 'starter::armour.gloves::attack_speed',
    group: 'IncreasedAttackSpeed',
    categoryId: 'armour.gloves',
    text: '#% increased Attack Speed',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_681332047',
    tradeStatText: '#% increased Attack Speed',
    tiers: [
      { id: 'IAS4', name: 'of Grandmastery', tierNumber: 1, requiredLevel: 78, values: [{ min: 14, max: 16 }] },
      { id: 'IAS3', name: 'of Mastery', tierNumber: 2, requiredLevel: 62, values: [{ min: 11, max: 13 }] },
      { id: 'IAS2', name: 'of Grandeur', tierNumber: 3, requiredLevel: 42, values: [{ min: 8, max: 10 }] },
      { id: 'IAS1', name: 'of Skill', tierNumber: 4, requiredLevel: 18, values: [{ min: 5, max: 7 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::strength',
    group: 'Strength',
    categoryId: 'armour.gloves',
    text: '+# to Strength',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    defenseSubtypes: ['str', 'str_dex', 'str_int'],
    tradeStatId: 'explicit.stat_4080418644',
    tradeStatText: '+# to Strength',
    tiers: [
      { id: 'Str7', name: 'of the Leviathan', tierNumber: 1, requiredLevel: 82, values: [{ min: 31, max: 33 }] },
      { id: 'Str6', name: 'of the Titan', tierNumber: 2, requiredLevel: 74, values: [{ min: 27, max: 30 }] },
      { id: 'Str5', name: 'of the Gorilla', tierNumber: 3, requiredLevel: 62, values: [{ min: 22, max: 26 }] },
      { id: 'Str4', name: 'of the Bear', tierNumber: 4, requiredLevel: 48, values: [{ min: 17, max: 21 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::melee_skills',
    group: 'MeleeSkillGemLevel',
    categoryId: 'armour.gloves',
    text: '+# to Level of all Melee Skills',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_9187492',
    tradeStatText: '+# to Level of all Melee Skills',
    tiers: [
      { id: 'MeleeLvl2', name: 'of the Warlord', tierNumber: 1, requiredLevel: 79, values: [{ min: 2, max: 2 }] },
      { id: 'MeleeLvl1', name: 'of the Bruiser', tierNumber: 2, requiredLevel: 50, values: [{ min: 1, max: 1 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::fire_res',
    group: 'FireResistance',
    categoryId: 'armour.gloves',
    text: '+#% to Fire Resistance',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_3372524247',
    tradeStatText: '+#% to Fire Resistance',
    tiers: [
      { id: 'FireRes8', name: 'of Tzteosh', tierNumber: 1, requiredLevel: 82, values: [{ min: 41, max: 45 }] },
      { id: 'FireRes7', name: 'of the Magma', tierNumber: 2, requiredLevel: 72, values: [{ min: 36, max: 40 }] },
      { id: 'FireRes6', name: 'of the Volcano', tierNumber: 3, requiredLevel: 60, values: [{ min: 30, max: 35 }] },
      { id: 'FireRes5', name: 'of the Furnace', tierNumber: 4, requiredLevel: 46, values: [{ min: 24, max: 29 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::cold_res',
    group: 'ColdResistance',
    categoryId: 'armour.gloves',
    text: '+#% to Cold Resistance',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_4220027924',
    tradeStatText: '+#% to Cold Resistance',
    tiers: [
      { id: 'ColdRes8', name: 'of Haast', tierNumber: 1, requiredLevel: 82, values: [{ min: 41, max: 45 }] },
      { id: 'ColdRes7', name: 'of the Ice', tierNumber: 2, requiredLevel: 72, values: [{ min: 36, max: 40 }] },
      { id: 'ColdRes6', name: 'of the Polar Bear', tierNumber: 3, requiredLevel: 60, values: [{ min: 30, max: 35 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::lightning_res',
    group: 'LightningResistance',
    categoryId: 'armour.gloves',
    text: '+#% to Lightning Resistance',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_1671376347',
    tradeStatText: '+#% to Lightning Resistance',
    tiers: [
      { id: 'LightRes8', name: 'of Ephij', tierNumber: 1, requiredLevel: 82, values: [{ min: 41, max: 45 }] },
      { id: 'LightRes7', name: 'of the Lightning', tierNumber: 2, requiredLevel: 72, values: [{ min: 36, max: 40 }] },
      { id: 'LightRes6', name: 'of the Tempest', tierNumber: 3, requiredLevel: 60, values: [{ min: 30, max: 35 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::chaos_res',
    group: 'ChaosResistance',
    categoryId: 'armour.gloves',
    text: '+#% to Chaos Resistance',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_2923486259',
    tradeStatText: '+#% to Chaos Resistance',
    tiers: [
      { id: 'ChaosRes6', name: 'of Bameth', tierNumber: 1, requiredLevel: 81, values: [{ min: 23, max: 27 }] },
      { id: 'ChaosRes5', name: 'of Exile', tierNumber: 2, requiredLevel: 68, values: [{ min: 18, max: 22 }] },
      { id: 'ChaosRes4', name: 'of Expulsion', tierNumber: 3, requiredLevel: 52, values: [{ min: 13, max: 17 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::crit_damage',
    group: 'CriticalStrikeMultiplier',
    categoryId: 'armour.gloves',
    text: '#% increased Critical Damage Bonus',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_3556824919',
    tradeStatText: '#% increased Critical Damage Bonus',
    tiers: [
      { id: 'CritDmg4', name: 'of Destruction', tierNumber: 1, requiredLevel: 79, values: [{ min: 25, max: 30 }] },
      { id: 'CritDmg3', name: 'of Ferocity', tierNumber: 2, requiredLevel: 64, values: [{ min: 19, max: 24 }] },
      { id: 'CritDmg2', name: 'of Fury', tierNumber: 3, requiredLevel: 44, values: [{ min: 13, max: 18 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::life_leech',
    group: 'LifeLeech',
    categoryId: 'armour.gloves',
    text: 'Leech #% of Physical Attack Damage as Life',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_1263695895',
    tradeStatText: 'Leech #% of Physical Attack Damage as Life',
    tiers: [
      { id: 'LeechLife3', name: 'of the Vampyr', tierNumber: 1, requiredLevel: 75, values: [{ min: 6, max: 8 }] },
      { id: 'LeechLife2', name: 'of the Remora', tierNumber: 2, requiredLevel: 54, values: [{ min: 4, max: 5 }] },
    ],
  },

  // === DESECRATED POOL ===
  {
    id: 'starter::armour.gloves::desecrated_ias',
    group: 'DesecratedAttackSpeed',
    categoryId: 'armour.gloves',
    text: '#% increased Attack Speed',
    affixType: 'suffix',
    pool: 'desecrated',
    poolLabel: 'Desecrated',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'desecrated.stat_681332047',
    tradeStatText: '#% increased Attack Speed',
    tiers: [
      { id: 'DesecIAS2', name: 'of the Abyssal Hand', tierNumber: 1, requiredLevel: 80, values: [{ min: 15, max: 18 }] },
      { id: 'DesecIAS1', name: 'of the Hollow Grip', tierNumber: 2, requiredLevel: 66, values: [{ min: 11, max: 14 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::desecrated_life',
    group: 'DesecratedLife',
    categoryId: 'armour.gloves',
    text: '+# to maximum Life',
    affixType: 'prefix',
    pool: 'desecrated',
    poolLabel: 'Desecrated',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'desecrated.stat_3299347043',
    tradeStatText: '+# to maximum Life',
    tiers: [
      { id: 'DesecLife2', name: 'Abyssal Blood', tierNumber: 1, requiredLevel: 80, values: [{ min: 110, max: 135 }] },
      { id: 'DesecLife1', name: 'Undying Vein', tierNumber: 2, requiredLevel: 65, values: [{ min: 85, max: 109 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::desecrated_chaos_res',
    group: 'DesecratedChaosRes',
    categoryId: 'armour.gloves',
    text: '+#% to Chaos Resistance',
    affixType: 'suffix',
    pool: 'desecrated',
    poolLabel: 'Desecrated',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'desecrated.stat_2923486259',
    tradeStatText: '+#% to Chaos Resistance',
    tiers: [
      { id: 'DesecChaos2', name: 'of Desecration', tierNumber: 1, requiredLevel: 78, values: [{ min: 24, max: 29 }] },
      { id: 'DesecChaos1', name: 'of the Pit', tierNumber: 2, requiredLevel: 62, values: [{ min: 18, max: 23 }] },
    ],
  },

  // === ESSENCE & SPECIAL POOLS ===
  {
    id: 'starter::armour.gloves::essence_rarity',
    group: 'EssenceItemRarity',
    categoryId: 'armour.gloves',
    text: '#% increased Rarity of Items found',
    affixType: 'suffix',
    pool: 'essence',
    poolLabel: 'Essence of Opulence',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_3917489142',
    tradeStatText: '#% increased Rarity of Items found',
    tiers: [
      { id: 'EssRarity2', name: 'of Opulence', tierNumber: 1, requiredLevel: 75, values: [{ min: 22, max: 28 }] },
      { id: 'EssRarity1', name: 'of Fortune', tierNumber: 2, requiredLevel: 50, values: [{ min: 14, max: 21 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::special_unmapped_demo',
    group: 'SpecialRageOnHit',
    categoryId: 'armour.gloves',
    text: 'Gain # Rage on Melee Hit',
    affixType: 'suffix',
    pool: 'special',
    poolLabel: 'Special Pool',
    isRangeMod: false,
    isLocal: false,
    // Intentionally unmapped in starter mode so users can test the "Map ID" manual override picker
    tradeStatId: undefined,
    tiers: [
      { id: 'SpecRage2', name: 'of the Berserker', tierNumber: 1, requiredLevel: 76, values: [{ min: 2, max: 3 }] },
      { id: 'SpecRage1', name: 'of Ire', tierNumber: 2, requiredLevel: 55, values: [{ min: 1, max: 2 }] },
    ],
  },

  // === VAAL CORRUPTED ENCHANTMENTS ===
  {
    id: 'starter::armour.gloves::vaal_pct_evasion',
    group: 'VaalLocalEvasionPercent',
    categoryId: 'armour.gloves',
    text: '#% increased Evasion Rating',
    affixType: 'implicit',
    pool: 'corrupted',
    poolLabel: 'Vaal Implicit',
    isRangeMod: false,
    isLocal: true,
    statIds: ['local_evasion_rating_+%'],
    tradeStatId: 'enchant.stat_124859000',
    tradeStatText: '#% increased Evasion Rating (Local)',
    tiers: [
      { id: 'GlovesVaalEv1', name: 'Corrupted', tierNumber: 1, requiredLevel: 1, values: [{ min: 15, max: 25 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::vaal_max_life',
    group: 'VaalMaxLife',
    categoryId: 'armour.gloves',
    text: '+# to maximum Life',
    affixType: 'implicit',
    pool: 'corrupted',
    poolLabel: 'Vaal Implicit',
    isRangeMod: false,
    isLocal: false,
    statIds: ['base_maximum_life'],
    tradeStatId: 'enchant.stat_3299347043',
    tradeStatText: '+# to maximum Life',
    tiers: [
      { id: 'GlovesVaalLife1', name: 'Corrupted', tierNumber: 1, requiredLevel: 1, values: [{ min: 25, max: 40 }] },
    ],
  },
  {
    id: 'starter::armour.gloves::vaal_max_all_ele_res',
    group: 'VaalMaxAllEleRes',
    categoryId: 'armour.gloves',
    text: '+#% to all Maximum Elemental Resistances',
    affixType: 'implicit',
    pool: 'corrupted',
    poolLabel: 'Vaal Implicit',
    isRangeMod: false,
    isLocal: false,
    statIds: ['additional_maximum_all_elemental_resistances_%'],
    tradeStatId: 'enchant.stat_1725749947',
    tradeStatText: '+#% to all Maximum Elemental Resistances',
    tiers: [
      { id: 'GlovesVaalMaxRes1', name: 'Corrupted', tierNumber: 1, requiredLevel: 1, values: [{ min: 1, max: 2 }] },
    ],
  },
];

const STARTER_BOW_MODS: ModDefinition[] = [
  {
    id: 'starter::weapon.bow::local_pct_phys',
    group: 'LocalPhysicalDamagePercent',
    categoryId: 'weapon.bow',
    text: '#% increased Physical Damage (Local)',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    tradeStatId: 'explicit.stat_1509134228',
    tradeStatText: '#% increased Physical Damage (Local)',
    tiers: [
      { id: 'BowPhysPct8', name: 'Merciless', tierNumber: 1, requiredLevel: 82, values: [{ min: 170, max: 179 }] },
      { id: 'BowPhysPct7', name: 'Tyrannical', tierNumber: 2, requiredLevel: 73, values: [{ min: 155, max: 169 }] },
      { id: 'BowPhysPct6', name: 'Cruel', tierNumber: 3, requiredLevel: 60, values: [{ min: 135, max: 154 }] },
      { id: 'BowPhysPct5', name: 'Bloodthirsty', tierNumber: 4, requiredLevel: 46, values: [{ min: 110, max: 134 }] },
    ],
  },
  {
    id: 'starter::weapon.bow::local_flat_phys',
    group: 'LocalAddedPhysicalDamage',
    categoryId: 'weapon.bow',
    text: 'Adds # to # Physical Damage (Local)',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: true,
    isLocal: true,
    tradeStatId: 'explicit.stat_1940865751',
    tradeStatText: 'Adds # to # Physical Damage (Local)',
    tiers: [
      { id: 'BowFlatPhys8', name: 'Flaring', tierNumber: 1, requiredLevel: 77, values: [{ min: 35, max: 47 }, { min: 71, max: 85 }] },
      { id: 'BowFlatPhys7', name: 'Tempered', tierNumber: 2, requiredLevel: 65, values: [{ min: 27, max: 37 }, { min: 56, max: 69 }] },
      { id: 'BowFlatPhys6', name: 'Razor-Sharp', tierNumber: 3, requiredLevel: 54, values: [{ min: 21, max: 29 }, { min: 44, max: 54 }] },
    ],
  },
  {
    id: 'starter::weapon.bow::local_flat_lightning',
    group: 'LocalAddedLightningDamage',
    categoryId: 'weapon.bow',
    text: 'Adds # to # Lightning Damage (Local)',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: true,
    isLocal: true,
    tradeStatId: 'explicit.stat_3336890334',
    tradeStatText: 'Adds # to # Lightning Damage (Local)',
    tiers: [
      { id: 'BowFlatLight8', name: 'Vaporising', tierNumber: 1, requiredLevel: 82, values: [{ min: 6, max: 13 }, { min: 145, max: 196 }] },
      { id: 'BowFlatLight7', name: 'Electrocuting', tierNumber: 2, requiredLevel: 72, values: [{ min: 5, max: 10 }, { min: 112, max: 152 }] },
    ],
  },
  {
    id: 'starter::weapon.bow::local_ias',
    group: 'LocalIncreasedAttackSpeed',
    categoryId: 'weapon.bow',
    text: '#% increased Attack Speed (Local)',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    tradeStatId: 'explicit.stat_210067635',
    tradeStatText: '#% increased Attack Speed (Local)',
    tiers: [
      { id: 'BowIAS6', name: 'of Celebration', tierNumber: 1, requiredLevel: 82, values: [{ min: 24, max: 27 }] },
      { id: 'BowIAS5', name: 'of Infamy', tierNumber: 2, requiredLevel: 70, values: [{ min: 20, max: 23 }] },
      { id: 'BowIAS4', name: 'of Fame', tierNumber: 3, requiredLevel: 56, values: [{ min: 16, max: 19 }] },
    ],
  },
  {
    id: 'starter::weapon.bow::local_crit_chance',
    group: 'LocalCriticalStrikeChance',
    categoryId: 'weapon.bow',
    text: '+#% to Critical Hit Chance (Local)',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    tradeStatId: 'explicit.stat_2375316951',
    tradeStatText: '+#% to Critical Hit Chance (Local)',
    tiers: [
      { id: 'BowCrit5', name: 'of Incision', tierNumber: 1, requiredLevel: 78, values: [{ min: 4.1, max: 5.0 }] },
      { id: 'BowCrit4', name: 'of Penetrating', tierNumber: 2, requiredLevel: 64, values: [{ min: 3.1, max: 4.0 }] },
    ],
  },
  {
    id: 'starter::weapon.bow::proj_skills',
    group: 'ProjectileSkillGemLevel',
    categoryId: 'weapon.bow',
    text: '+# to Level of all Projectile Skills',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_3885405204',
    tradeStatText: '+# to Level of all Projectile Skills',
    tiers: [
      { id: 'BowProj5', name: 'of the Marksman', tierNumber: 1, requiredLevel: 81, values: [{ min: 4, max: 5 }] },
      { id: 'BowProj4', name: 'of the Ranger', tierNumber: 2, requiredLevel: 68, values: [{ min: 3, max: 3 }] },
      { id: 'BowProj3', name: 'of the Archer', tierNumber: 3, requiredLevel: 50, values: [{ min: 2, max: 2 }] },
    ],
  },
  {
    id: 'starter::weapon.bow::desecrated_crit_dmg',
    group: 'DesecratedCritDamage',
    categoryId: 'weapon.bow',
    text: '#% increased Critical Damage Bonus',
    affixType: 'suffix',
    pool: 'desecrated',
    poolLabel: 'Desecrated',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'desecrated.stat_3556824919',
    tradeStatText: '#% increased Critical Damage Bonus',
    tiers: [
      { id: 'BowDesecCrit2', name: 'of Abyssal Ruin', tierNumber: 1, requiredLevel: 80, values: [{ min: 32, max: 38 }] },
      { id: 'BowDesecCrit1', name: 'of Rending', tierNumber: 2, requiredLevel: 64, values: [{ min: 24, max: 31 }] },
    ],
  },
];

const STARTER_RING_MODS: ModDefinition[] = [
  {
    id: 'starter::accessory.ring::max_life',
    group: 'IncreasedLife',
    categoryId: 'accessory.ring',
    text: '+# to maximum Life',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_3299347043',
    tradeStatText: '+# to maximum Life',
    tiers: [
      { id: 'RingLife8', name: 'Vigorous', tierNumber: 1, requiredLevel: 81, values: [{ min: 115, max: 139 }] },
      { id: 'RingLife7', name: 'Rapturous', tierNumber: 2, requiredLevel: 72, values: [{ min: 100, max: 114 }] },
      { id: 'RingLife6', name: 'Athlete\'s', tierNumber: 3, requiredLevel: 60, values: [{ min: 80, max: 99 }] },
    ],
  },
  {
    id: 'starter::accessory.ring::add_fire_attacks',
    group: 'FireDamage',
    categoryId: 'accessory.ring',
    text: 'Adds # to # Fire Damage to Attacks',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: true,
    isLocal: false,
    tradeStatId: 'explicit.stat_1573130764',
    tradeStatText: 'Adds # to # Fire Damage to Attacks',
    tiers: [
      { id: 'RingFire5', name: 'Carbonising', tierNumber: 1, requiredLevel: 77, values: [{ min: 21, max: 29 }, { min: 37, max: 49 }] },
      { id: 'RingFire4', name: 'Cremating', tierNumber: 2, requiredLevel: 64, values: [{ min: 15, max: 21 }, { min: 27, max: 36 }] },
    ],
  },
  {
    id: 'starter::accessory.ring::all_ele_res',
    group: 'AllResistances',
    categoryId: 'accessory.ring',
    text: '+#% to all Elemental Resistances',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_2901986750',
    tradeStatText: '+#% to all Elemental Resistances',
    tiers: [
      { id: 'RingAllRes4', name: 'of the Rainbow', tierNumber: 1, requiredLevel: 81, values: [{ min: 14, max: 16 }] },
      { id: 'RingAllRes3', name: 'of Variegation', tierNumber: 2, requiredLevel: 66, values: [{ min: 11, max: 13 }] },
      { id: 'RingAllRes2', name: 'of the Prism', tierNumber: 3, requiredLevel: 48, values: [{ min: 8, max: 10 }] },
    ],
  },
  {
    id: 'starter::accessory.ring::cast_speed',
    group: 'IncreasedCastSpeed',
    categoryId: 'accessory.ring',
    text: '#% increased Cast Speed',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_2891184298',
    tradeStatText: '#% increased Cast Speed',
    tiers: [
      { id: 'RingCast4', name: 'of Expertise', tierNumber: 1, requiredLevel: 78, values: [{ min: 14, max: 16 }] },
      { id: 'RingCast3', name: 'of Proficiency', tierNumber: 2, requiredLevel: 62, values: [{ min: 10, max: 13 }] },
    ],
  },
  {
    id: 'starter::accessory.ring::rarity',
    group: 'ItemRarity',
    categoryId: 'accessory.ring',
    text: '#% increased Rarity of Items found',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_3917489142',
    tradeStatText: '#% increased Rarity of Items found',
    tiers: [
      { id: 'RingRarity5', name: 'of Excavation', tierNumber: 1, requiredLevel: 80, values: [{ min: 21, max: 25 }] },
      { id: 'RingRarity4', name: 'of Archaeology', tierNumber: 2, requiredLevel: 65, values: [{ min: 16, max: 20 }] },
    ],
  },
];

const STARTER_BOOTS_MODS: ModDefinition[] = [
  {
    id: 'starter::armour.boots::movement_speed',
    group: 'MovementVelocity',
    categoryId: 'armour.boots',
    text: '#% increased Movement Speed',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_2250533757',
    tradeStatText: '#% increased Movement Speed',
    tiers: [
      { id: 'MoveSpeed6', name: "Hellion's", tierNumber: 1, requiredLevel: 82, values: [{ min: 35, max: 35 }] },
      { id: 'MoveSpeed5', name: "Cheetah's", tierNumber: 2, requiredLevel: 65, values: [{ min: 30, max: 30 }] },
      { id: 'MoveSpeed4', name: "Gazelle's", tierNumber: 3, requiredLevel: 45, values: [{ min: 25, max: 25 }] },
      { id: 'MoveSpeed3', name: "Stallion's", tierNumber: 4, requiredLevel: 30, values: [{ min: 20, max: 20 }] },
      { id: 'MoveSpeed2', name: "Sprinter's", tierNumber: 5, requiredLevel: 15, values: [{ min: 15, max: 15 }] },
    ],
  },
  {
    id: 'starter::armour.boots::max_life',
    group: 'IncreasedLife',
    categoryId: 'armour.boots',
    text: '+# to maximum Life',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_3299347043',
    tradeStatText: '+# to maximum Life',
    tiers: [
      { id: 'BootsLife8', name: 'Vigorous', tierNumber: 1, requiredLevel: 81, values: [{ min: 115, max: 139 }] },
      { id: 'BootsLife7', name: 'Rapturous', tierNumber: 2, requiredLevel: 72, values: [{ min: 100, max: 114 }] },
      { id: 'BootsLife6', name: "Athlete's", tierNumber: 3, requiredLevel: 64, values: [{ min: 85, max: 99 }] },
      { id: 'BootsLife5', name: 'Virile', tierNumber: 4, requiredLevel: 54, values: [{ min: 70, max: 84 }] },
    ],
  },
  {
    id: 'starter::armour.boots::flat_armour',
    group: 'BaseLocalDefences',
    categoryId: 'armour.boots',
    text: '+# to Armour (Local)',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    defenseSubtypes: ['str', 'str_dex', 'str_int'],
    tradeStatId: 'explicit.stat_809229260',
    tradeStatText: '+# to Armour (Local)',
    tiers: [
      { id: 'BootsArmourFlat6', name: 'Carapaced', tierNumber: 1, requiredLevel: 78, values: [{ min: 92, max: 120 }] },
      { id: 'BootsArmourFlat5', name: 'Plated', tierNumber: 2, requiredLevel: 66, values: [{ min: 68, max: 91 }] },
    ],
  },
  {
    id: 'starter::armour.boots::flat_evasion',
    group: 'BaseLocalEvasion',
    categoryId: 'armour.boots',
    text: '+# to Evasion Rating (Local)',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    defenseSubtypes: ['dex', 'str_dex', 'dex_int'],
    tradeStatId: 'explicit.stat_53045048',
    tradeStatText: '+# to Evasion Rating (Local)',
    tiers: [
      { id: 'BootsEvaFlat6', name: "Mirage's", tierNumber: 1, requiredLevel: 78, values: [{ min: 92, max: 120 }] },
      { id: 'BootsEvaFlat5', name: "Phantom's", tierNumber: 2, requiredLevel: 66, values: [{ min: 68, max: 91 }] },
    ],
  },
  {
    id: 'starter::armour.boots::flat_es',
    group: 'BaseLocalES',
    categoryId: 'armour.boots',
    text: '+# to maximum Energy Shield (Local)',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    defenseSubtypes: ['int', 'str_int', 'dex_int'],
    tradeStatId: 'explicit.stat_4052037485',
    tradeStatText: '+# to maximum Energy Shield (Local)',
    tiers: [
      { id: 'BootsESFlat6', name: 'Resplendent', tierNumber: 1, requiredLevel: 78, values: [{ min: 38, max: 49 }] },
      { id: 'BootsESFlat5', name: 'Incandescent', tierNumber: 2, requiredLevel: 66, values: [{ min: 28, max: 37 }] },
    ],
  },
  {
    id: 'starter::armour.boots::fire_res',
    group: 'FireResistance',
    categoryId: 'armour.boots',
    text: '+#% to Fire Resistance',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_3372524247',
    tradeStatText: '+#% to Fire Resistance',
    tiers: [
      { id: 'BootsFireRes8', name: 'of Tzteosh', tierNumber: 1, requiredLevel: 82, values: [{ min: 41, max: 45 }] },
      { id: 'BootsFireRes7', name: 'of the Magma', tierNumber: 2, requiredLevel: 72, values: [{ min: 36, max: 40 }] },
      { id: 'BootsFireRes6', name: 'of the Volcano', tierNumber: 3, requiredLevel: 60, values: [{ min: 30, max: 35 }] },
    ],
  },
  {
    id: 'starter::armour.boots::cold_res',
    group: 'ColdResistance',
    categoryId: 'armour.boots',
    text: '+#% to Cold Resistance',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_4220027924',
    tradeStatText: '+#% to Cold Resistance',
    tiers: [
      { id: 'BootsColdRes8', name: 'of Haast', tierNumber: 1, requiredLevel: 82, values: [{ min: 41, max: 45 }] },
      { id: 'BootsColdRes7', name: 'of the Ice', tierNumber: 2, requiredLevel: 72, values: [{ min: 36, max: 40 }] },
    ],
  },
  {
    id: 'starter::armour.boots::lightning_res',
    group: 'LightningResistance',
    categoryId: 'armour.boots',
    text: '+#% to Lightning Resistance',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_1671376347',
    tradeStatText: '+#% to Lightning Resistance',
    tiers: [
      { id: 'BootsLightRes8', name: 'of Ephij', tierNumber: 1, requiredLevel: 82, values: [{ min: 41, max: 45 }] },
      { id: 'BootsLightRes7', name: 'of the Lightning', tierNumber: 2, requiredLevel: 72, values: [{ min: 36, max: 40 }] },
    ],
  },
  {
    id: 'starter::armour.boots::chaos_res',
    group: 'ChaosResistance',
    categoryId: 'armour.boots',
    text: '+#% to Chaos Resistance',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_2923486259',
    tradeStatText: '+#% to Chaos Resistance',
    tiers: [
      { id: 'BootsChaosRes6', name: 'of Bameth', tierNumber: 1, requiredLevel: 81, values: [{ min: 23, max: 27 }] },
      { id: 'BootsChaosRes5', name: 'of Exile', tierNumber: 2, requiredLevel: 68, values: [{ min: 18, max: 22 }] },
    ],
  },
  {
    id: 'starter::armour.boots::rarity',
    group: 'ItemRarity',
    categoryId: 'armour.boots',
    text: '#% increased Rarity of Items found',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    tradeStatId: 'explicit.stat_3917489142',
    tradeStatText: '#% increased Rarity of Items found',
    tiers: [
      { id: 'BootsRarity5', name: 'of Excavation', tierNumber: 1, requiredLevel: 80, values: [{ min: 21, max: 25 }] },
      { id: 'BootsRarity4', name: 'of Archaeology', tierNumber: 2, requiredLevel: 65, values: [{ min: 16, max: 20 }] },
    ],
  },
];

const STARTER_JEWEL_MODS: ModDefinition[] = [
  // Prefixes (Base-Type RePoE tag filtered across Ruby / Emerald / Sapphire)
  {
    id: 'starter::jewel.standard::armour_pct',
    group: 'JewelArmourPercent',
    categoryId: 'jewel.standard',
    text: '#% increased Armour',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['physical_damage_reduction_rating_+%'],
    eligibleBaseNames: ['Ruby'],
    spawnWeights: [
      { tag: 'strjewel', weight: 500 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_2866361420',
    tradeStatText: '#% increased Armour',
    tiers: [
      { id: 'JewelArmour1', name: 'Armoured', tierNumber: 1, requiredLevel: 1, values: [{ min: 10, max: 20 }] },
    ],
  },
  {
    id: 'starter::jewel.standard::evasion_pct',
    group: 'JewelEvasionPercent',
    categoryId: 'jewel.standard',
    text: '#% increased Evasion Rating',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['evasion_rating_+%'],
    eligibleBaseNames: ['Emerald'],
    spawnWeights: [
      { tag: 'dexjewel', weight: 500 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_2106365538',
    tradeStatText: '#% increased Evasion Rating',
    tiers: [
      { id: 'JewelEvasion1', name: 'Elusive', tierNumber: 1, requiredLevel: 1, values: [{ min: 10, max: 20 }] },
    ],
  },
  {
    id: 'starter::jewel.standard::max_es_pct',
    group: 'JewelMaxEnergyShieldPercent',
    categoryId: 'jewel.standard',
    text: '#% increased maximum Energy Shield',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['maximum_energy_shield_+%'],
    eligibleBaseNames: ['Sapphire'],
    spawnWeights: [
      { tag: 'intjewel', weight: 500 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_4015621042_global',
    tradeStatText: '#% increased maximum Energy Shield',
    tiers: [
      { id: 'JewelMaxES1', name: 'Shimmering', tierNumber: 1, requiredLevel: 1, values: [{ min: 8, max: 15 }] },
    ],
  },
  {
    id: 'starter::jewel.standard::attack_dmg',
    group: 'JewelAttackDamage',
    categoryId: 'jewel.standard',
    text: '#% increased Attack Damage',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['attack_damage_+%'],
    eligibleBaseNames: ['Emerald', 'Ruby'],
    spawnWeights: [
      { tag: 'strjewel', weight: 400 },
      { tag: 'dexjewel', weight: 400 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_210067635_atk',
    tradeStatText: '#% increased Attack Damage',
    tiers: [
      { id: 'JewelAtkDmg1', name: 'Fierce', tierNumber: 1, requiredLevel: 1, values: [{ min: 8, max: 15 }] },
    ],
  },
  {
    id: 'starter::jewel.standard::proj_dmg',
    group: 'JewelProjectileDamage',
    categoryId: 'jewel.standard',
    text: '#% increased Projectile Damage',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['projectile_damage_+%'],
    eligibleBaseNames: ['Emerald'],
    spawnWeights: [
      { tag: 'dexjewel', weight: 450 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_1839076647',
    tradeStatText: '#% increased Projectile Damage',
    tiers: [
      { id: 'JewelProjDmg1', name: 'Piercing', tierNumber: 1, requiredLevel: 1, values: [{ min: 10, max: 18 }] },
    ],
  },
  {
    id: 'starter::jewel.standard::spell_dmg',
    group: 'JewelSpellDamage',
    categoryId: 'jewel.standard',
    text: '#% increased Spell Damage',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['spell_damage_+%'],
    eligibleBaseNames: ['Sapphire'],
    spawnWeights: [
      { tag: 'intjewel', weight: 500 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_2974417149',
    tradeStatText: '#% increased Spell Damage',
    tiers: [
      { id: 'JewelSpellDmg1', name: 'Arcane', tierNumber: 1, requiredLevel: 1, values: [{ min: 10, max: 18 }] },
    ],
  },
  {
    id: 'starter::jewel.standard::block_chance',
    group: 'JewelBlockChance',
    categoryId: 'jewel.standard',
    text: '#% increased Block chance',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['block_chance_+%'],
    eligibleBaseNames: ['Ruby'],
    spawnWeights: [
      { tag: 'strjewel', weight: 400 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_4147897060',
    tradeStatText: '#% increased Block chance',
    tiers: [
      { id: 'JewelBlock1', name: 'Warding', tierNumber: 1, requiredLevel: 1, values: [{ min: 6, max: 12 }] },
    ],
  },
  // Suffixes
  {
    id: 'starter::jewel.standard::crit_chance',
    group: 'JewelCriticalChance',
    categoryId: 'jewel.standard',
    text: '#% increased Critical Hit Chance',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['critical_strike_chance_+%'],
    eligibleBaseNames: ['Emerald', 'Ruby', 'Sapphire'],
    spawnWeights: [
      { tag: 'jewel', weight: 400 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_587431675',
    tradeStatText: '#% increased Critical Hit Chance',
    tiers: [
      { id: 'JewelCrit1', name: 'of Potency', tierNumber: 1, requiredLevel: 1, values: [{ min: 8, max: 15 }] },
    ],
  },
  {
    id: 'starter::jewel.standard::crit_dmg',
    group: 'JewelCriticalDamage',
    categoryId: 'jewel.standard',
    text: '#% increased Critical Damage Bonus',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['base_critical_strike_multiplier_+'],
    eligibleBaseNames: ['Emerald', 'Ruby', 'Sapphire'],
    spawnWeights: [
      { tag: 'jewel', weight: 400 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_3556824919',
    tradeStatText: '#% increased Critical Damage Bonus',
    tiers: [
      { id: 'JewelCritDmg1', name: 'of Ruin', tierNumber: 1, requiredLevel: 1, values: [{ min: 10, max: 18 }] },
    ],
  },
  {
    id: 'starter::jewel.standard::attack_speed',
    group: 'JewelAttackSpeed',
    categoryId: 'jewel.standard',
    text: '#% increased Attack Speed',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['attack_speed_+%'],
    eligibleBaseNames: ['Emerald', 'Ruby'],
    spawnWeights: [
      { tag: 'strjewel', weight: 350 },
      { tag: 'dexjewel', weight: 450 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_681332047',
    tradeStatText: '#% increased Attack Speed',
    tiers: [
      { id: 'JewelAS1', name: 'of Berserking', tierNumber: 1, requiredLevel: 1, values: [{ min: 3, max: 6 }] },
    ],
  },
  {
    id: 'starter::jewel.standard::cast_speed',
    group: 'JewelCastSpeed',
    categoryId: 'jewel.standard',
    text: '#% increased Cast Speed',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['base_cast_speed_+%'],
    eligibleBaseNames: ['Sapphire'],
    spawnWeights: [
      { tag: 'intjewel', weight: 450 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_2891184298',
    tradeStatText: '#% increased Cast Speed',
    tiers: [
      { id: 'JewelCS1', name: 'of Enchanting', tierNumber: 1, requiredLevel: 1, values: [{ min: 3, max: 6 }] },
    ],
  },
  {
    id: 'starter::jewel.standard::all_res',
    group: 'JewelAllElementalResistance',
    categoryId: 'jewel.standard',
    text: '+#% to all Elemental Resistances',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['base_resist_all_elements_%'],
    eligibleBaseNames: ['Emerald', 'Ruby', 'Sapphire'],
    spawnWeights: [
      { tag: 'jewel', weight: 300 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_2901986750',
    tradeStatText: '+#% to all Elemental Resistances',
    tiers: [
      { id: 'JewelAllRes1', name: 'of the Prism', tierNumber: 1, requiredLevel: 1, values: [{ min: 5, max: 10 }] },
    ],
  },
  {
    id: 'starter::jewel.standard::fire_res',
    group: 'JewelFireResistance',
    categoryId: 'jewel.standard',
    text: '+#% to Fire Resistance',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['base_fire_damage_resistance_%'],
    eligibleBaseNames: ['Ruby'],
    spawnWeights: [
      { tag: 'strjewel', weight: 400 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_3372524247',
    tradeStatText: '+#% to Fire Resistance',
    tiers: [
      { id: 'JewelFireRes1', name: 'of the Salamander', tierNumber: 1, requiredLevel: 1, values: [{ min: 8, max: 15 }] },
    ],
  },
  {
    id: 'starter::jewel.standard::lightning_res',
    group: 'JewelLightningResistance',
    categoryId: 'jewel.standard',
    text: '+#% to Lightning Resistance',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['base_lightning_damage_resistance_%'],
    eligibleBaseNames: ['Emerald'],
    spawnWeights: [
      { tag: 'dexjewel', weight: 400 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_1671376347',
    tradeStatText: '+#% to Lightning Resistance',
    tiers: [
      { id: 'JewelLightRes1', name: 'of Grounding', tierNumber: 1, requiredLevel: 1, values: [{ min: 8, max: 15 }] },
    ],
  },
  {
    id: 'starter::jewel.standard::cold_res',
    group: 'JewelColdResistance',
    categoryId: 'jewel.standard',
    text: '+#% to Cold Resistance',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['base_cold_damage_resistance_%'],
    eligibleBaseNames: ['Sapphire'],
    spawnWeights: [
      { tag: 'intjewel', weight: 400 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_4220027924',
    tradeStatText: '+#% to Cold Resistance',
    tiers: [
      { id: 'JewelColdRes1', name: 'of Insulation', tierNumber: 1, requiredLevel: 1, values: [{ min: 8, max: 15 }] },
    ],
  },
  {
    id: 'starter::jewel.standard::corrupted_all_res',
    group: 'JewelCorruptedAllRes',
    categoryId: 'jewel.standard',
    text: '+#% to all Elemental Resistances',
    affixType: 'implicit',
    pool: 'corrupted',
    poolLabel: 'Vaal Implicit',
    isRangeMod: false,
    isLocal: false,
    statIds: ['base_resist_all_elements_%'],
    eligibleBaseNames: ['Emerald', 'Ruby', 'Sapphire'],
    tradeStatId: 'implicit.stat_2901986750',
    tradeStatText: '+#% to all Elemental Resistances',
    tiers: [
      { id: 'JewelVaalAllRes1', name: 'Corrupted', tierNumber: 1, requiredLevel: 1, values: [{ min: 4, max: 8 }] },
    ],
  },
];

const STARTER_TIMELOST_JEWEL_MODS: ModDefinition[] = [
  {
    id: 'starter::jewel.timelost::notable_armour',
    group: 'TimeLostNotableArmour',
    categoryId: 'jewel.timelost',
    text: 'Notable Passive Skills in Radius also grant #% increased Armour',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['timelost_notable_armour_+%'],
    eligibleBaseNames: ['Time-Lost Ruby'],
    spawnWeights: [
      { tag: 'strjewel', weight: 500 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_timelost_notable_ar',
    tradeStatText: 'Notable Passive Skills in Radius also grant #% increased Armour',
    tiers: [
      { id: 'TLNotableAr1', name: 'Time-Lost Fortification', tierNumber: 1, requiredLevel: 1, values: [{ min: 10, max: 15 }] },
    ],
  },
  {
    id: 'starter::jewel.timelost::notable_evasion',
    group: 'TimeLostNotableEvasion',
    categoryId: 'jewel.timelost',
    text: 'Notable Passive Skills in Radius also grant #% increased Evasion Rating',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['timelost_notable_evasion_+%'],
    eligibleBaseNames: ['Time-Lost Emerald'],
    spawnWeights: [
      { tag: 'dexjewel', weight: 500 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_timelost_notable_ev',
    tradeStatText: 'Notable Passive Skills in Radius also grant #% increased Evasion Rating',
    tiers: [
      { id: 'TLNotableEv1', name: 'Time-Lost Reflexes', tierNumber: 1, requiredLevel: 1, values: [{ min: 10, max: 15 }] },
    ],
  },
  {
    id: 'starter::jewel.timelost::notable_es',
    group: 'TimeLostNotableES',
    categoryId: 'jewel.timelost',
    text: 'Notable Passive Skills in Radius also grant #% increased maximum Energy Shield',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['timelost_notable_max_es_+%'],
    eligibleBaseNames: ['Time-Lost Sapphire'],
    spawnWeights: [
      { tag: 'intjewel', weight: 500 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_timelost_notable_es',
    tradeStatText: 'Notable Passive Skills in Radius also grant #% increased maximum Energy Shield',
    tiers: [
      { id: 'TLNotableES1', name: 'Time-Lost Aegis', tierNumber: 1, requiredLevel: 1, values: [{ min: 8, max: 12 }] },
    ],
  },
  {
    id: 'starter::jewel.timelost::notable_crit',
    group: 'TimeLostNotableCrit',
    categoryId: 'jewel.timelost',
    text: 'Notable Passive Skills in Radius also grant #% increased Critical Hit Chance',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['timelost_notable_crit_chance_+%'],
    eligibleBaseNames: ['Time-Lost Emerald', 'Time-Lost Ruby', 'Time-Lost Sapphire'],
    spawnWeights: [
      { tag: 'radius_jewel', weight: 400 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_timelost_notable_crit',
    tradeStatText: 'Notable Passive Skills in Radius also grant #% increased Critical Hit Chance',
    tiers: [
      { id: 'TLNotableCrit1', name: 'Time-Lost Precision', tierNumber: 1, requiredLevel: 1, values: [{ min: 10, max: 15 }] },
    ],
  },
  {
    id: 'starter::jewel.timelost::small_as',
    group: 'TimeLostSmallAttackSpeed',
    categoryId: 'jewel.timelost',
    text: 'Small Passive Skills in Radius also grant #% increased Attack Speed',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['timelost_small_attack_speed_+%'],
    eligibleBaseNames: ['Time-Lost Emerald', 'Time-Lost Ruby'],
    spawnWeights: [
      { tag: 'strjewel', weight: 350 },
      { tag: 'dexjewel', weight: 450 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_timelost_small_as',
    tradeStatText: 'Small Passive Skills in Radius also grant #% increased Attack Speed',
    tiers: [
      { id: 'TLSmallAS1', name: 'of Time-Lost Haste', tierNumber: 1, requiredLevel: 1, values: [{ min: 2, max: 3 }] },
    ],
  },
  {
    id: 'starter::jewel.timelost::small_cs',
    group: 'TimeLostSmallCastSpeed',
    categoryId: 'jewel.timelost',
    text: 'Small Passive Skills in Radius also grant #% increased Cast Speed',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['timelost_small_cast_speed_+%'],
    eligibleBaseNames: ['Time-Lost Sapphire'],
    spawnWeights: [
      { tag: 'intjewel', weight: 450 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_timelost_small_cs',
    tradeStatText: 'Small Passive Skills in Radius also grant #% increased Cast Speed',
    tiers: [
      { id: 'TLSmallCS1', name: 'of Time-Lost Casting', tierNumber: 1, requiredLevel: 1, values: [{ min: 2, max: 3 }] },
    ],
  },
  {
    id: 'starter::jewel.timelost::small_effect',
    group: 'TimeLostSmallEffect',
    categoryId: 'jewel.timelost',
    text: '#% increased Effect of Small Passive Skills in Radius',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['timelost_small_passive_effect_+%'],
    eligibleBaseNames: ['Time-Lost Emerald', 'Time-Lost Ruby', 'Time-Lost Sapphire'],
    spawnWeights: [
      { tag: 'radius_jewel', weight: 350 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_timelost_small_eff',
    tradeStatText: '#% increased Effect of Small Passive Skills in Radius',
    tiers: [
      { id: 'TLSmallEff1', name: 'of Amplification', tierNumber: 1, requiredLevel: 1, values: [{ min: 15, max: 25 }] },
    ],
  },
  {
    id: 'starter::jewel.timelost::notable_all_res',
    group: 'TimeLostNotableAllRes',
    categoryId: 'jewel.timelost',
    text: 'Notable Passive Skills in Radius also grant +#% to all Elemental Resistances',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    statIds: ['timelost_notable_all_res_%'],
    eligibleBaseNames: ['Time-Lost Emerald', 'Time-Lost Ruby', 'Time-Lost Sapphire'],
    spawnWeights: [
      { tag: 'radius_jewel', weight: 350 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_timelost_notable_res',
    tradeStatText: 'Notable Passive Skills in Radius also grant +#% to all Elemental Resistances',
    tiers: [
      { id: 'TLNotableRes1', name: 'of Equilibrium', tierNumber: 1, requiredLevel: 1, values: [{ min: 4, max: 8 }] },
    ],
  },
];

const STARTER_CHARM_MODS: ModDefinition[] = [
  {
    id: 'starter::flask.charm::increased_charges',
    group: 'FlaskIncreasedCharges',
    categoryId: 'flask.charm',
    text: '#% increased Charges',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    tradeStatId: 'explicit.stat_1423639565',
    tradeStatText: '#% increased Charges',
    tiers: [
      { id: 'CharmCharges1', name: 'Ample', tierNumber: 1, requiredLevel: 54, values: [{ min: 35, max: 50 }] },
      { id: 'CharmCharges2', name: 'Plentiful', tierNumber: 2, requiredLevel: 26, values: [{ min: 20, max: 34 }] },
    ],
  },
  {
    id: 'starter::flask.charm::charges_gained',
    group: 'FlaskChargesGained',
    categoryId: 'flask.charm',
    text: '#% increased Charges gained',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    tradeStatId: 'explicit.stat_1676060246',
    tradeStatText: '#% increased Charges gained',
    tiers: [
      { id: 'CharmGain1', name: 'Perpetual', tierNumber: 1, requiredLevel: 52, values: [{ min: 30, max: 40 }] },
      { id: 'CharmGain2', name: 'Replenishing', tierNumber: 2, requiredLevel: 24, values: [{ min: 15, max: 29 }] },
    ],
  },
  {
    id: 'starter::flask.charm::reduced_charges_used',
    group: 'FlaskReducedChargesUsed',
    categoryId: 'flask.charm',
    text: '#% reduced Charges per use',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    tradeStatId: 'explicit.stat_2485116220',
    tradeStatText: '#% reduced Charges per use',
    tiers: [
      { id: 'CharmReduced1', name: 'Chemist\'s', tierNumber: 1, requiredLevel: 50, values: [{ min: 20, max: 25 }] },
      { id: 'CharmReduced2', name: 'Frugal', tierNumber: 2, requiredLevel: 22, values: [{ min: 10, max: 19 }] },
    ],
  },
  {
    id: 'starter::flask.charm::increased_duration',
    group: 'FlaskDuration',
    categoryId: 'flask.charm',
    text: '#% increased Duration',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    tradeStatId: 'explicit.stat_1389754388',
    tradeStatText: '#% increased Duration',
    tiers: [
      { id: 'CharmDur1', name: 'of Persistence', tierNumber: 1, requiredLevel: 56, values: [{ min: 26, max: 35 }] },
      { id: 'CharmDur2', name: 'of Lingering', tierNumber: 2, requiredLevel: 26, values: [{ min: 15, max: 25 }] },
    ],
  },
  {
    id: 'starter::flask.charm::charges_per_second',
    group: 'FlaskChargesPerSecond',
    categoryId: 'flask.charm',
    text: 'Gains # Charges per Second',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    tradeStatId: 'explicit.stat_2128584505',
    tradeStatText: 'Gains # Charges per Second',
    tiers: [
      { id: 'CharmCps1', name: 'of the Well', tierNumber: 1, requiredLevel: 60, values: [{ min: 0.2, max: 0.25 }] },
      { id: 'CharmCps2', name: 'of the Spring', tierNumber: 2, requiredLevel: 30, values: [{ min: 0.1, max: 0.19 }] },
    ],
  },
];

const STARTER_LIFE_FLASK_MODS: ModDefinition[] = [
  {
    id: 'starter::flask.life::amount_recovered',
    group: 'FlaskAmountRecovered',
    categoryId: 'flask.life',
    text: '#% increased Amount Recovered',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    tradeStatId: 'explicit.stat_1875158664',
    tradeStatText: '#% increased Amount Recovered',
    tiers: [
      { id: 'LifeFlaskAmt1', name: 'Saturated', tierNumber: 1, requiredLevel: 60, values: [{ min: 55, max: 70 }] },
      { id: 'LifeFlaskAmt2', name: 'Concentrated', tierNumber: 2, requiredLevel: 32, values: [{ min: 35, max: 54 }] },
    ],
  },
  {
    id: 'starter::flask.life::instant_recovery',
    group: 'FlaskInstantRecovery',
    categoryId: 'flask.life',
    text: '#% of Recovery applied Instantly',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    tradeStatId: 'explicit.stat_3196823591',
    tradeStatText: '#% of Recovery applied Instantly',
    tiers: [
      { id: 'LifeFlaskInst1', name: 'Seething', tierNumber: 1, requiredLevel: 54, values: [{ min: 50, max: 65 }] },
      { id: 'LifeFlaskInst2', name: 'Bubbling', tierNumber: 2, requiredLevel: 26, values: [{ min: 25, max: 49 }] },
    ],
  },
  {
    id: 'starter::flask.life::recovery_rate',
    group: 'FlaskRecoveryRate',
    categoryId: 'flask.life',
    text: '#% increased Recovery rate',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    tradeStatId: 'explicit.stat_3741323227',
    tradeStatText: '#% increased Recovery rate',
    tiers: [
      { id: 'LifeFlaskRate1', name: 'Catalysed', tierNumber: 1, requiredLevel: 50, values: [{ min: 35, max: 50 }] },
      { id: 'LifeFlaskRate2', name: 'Quick', tierNumber: 2, requiredLevel: 22, values: [{ min: 20, max: 34 }] },
    ],
  },
  {
    id: 'starter::flask.life::increased_charges',
    group: 'FlaskIncreasedCharges',
    categoryId: 'flask.life',
    text: '#% increased Charges',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    tradeStatId: 'explicit.stat_1423639565',
    tradeStatText: '#% increased Charges',
    tiers: [
      { id: 'LifeFlaskChg1', name: 'of Abundance', tierNumber: 1, requiredLevel: 58, values: [{ min: 35, max: 50 }] },
      { id: 'LifeFlaskChg2', name: 'of Plenty', tierNumber: 2, requiredLevel: 28, values: [{ min: 20, max: 34 }] },
    ],
  },
  {
    id: 'starter::flask.life::charges_per_second',
    group: 'FlaskChargesPerSecond',
    categoryId: 'flask.life',
    text: 'Gains # Charges per Second',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    tradeStatId: 'explicit.stat_2128584505',
    tradeStatText: 'Gains # Charges per Second',
    tiers: [
      { id: 'LifeFlaskCps1', name: 'of the Oasis', tierNumber: 1, requiredLevel: 62, values: [{ min: 0.2, max: 0.25 }] },
    ],
  },
];

const STARTER_MANA_FLASK_MODS: ModDefinition[] = [
  {
    id: 'starter::flask.mana::amount_recovered',
    group: 'FlaskAmountRecovered',
    categoryId: 'flask.mana',
    text: '#% increased Amount Recovered',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    tradeStatId: 'explicit.stat_1875158664',
    tradeStatText: '#% increased Amount Recovered',
    tiers: [
      { id: 'ManaFlaskAmt1', name: 'Saturated', tierNumber: 1, requiredLevel: 60, values: [{ min: 55, max: 70 }] },
      { id: 'ManaFlaskAmt2', name: 'Concentrated', tierNumber: 2, requiredLevel: 32, values: [{ min: 35, max: 54 }] },
    ],
  },
  {
    id: 'starter::flask.mana::instant_recovery',
    group: 'FlaskInstantRecovery',
    categoryId: 'flask.mana',
    text: '#% of Recovery applied Instantly',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    tradeStatId: 'explicit.stat_3196823591',
    tradeStatText: '#% of Recovery applied Instantly',
    tiers: [
      { id: 'ManaFlaskInst1', name: 'Seething', tierNumber: 1, requiredLevel: 54, values: [{ min: 50, max: 65 }] },
    ],
  },
  {
    id: 'starter::flask.mana::charges_gained',
    group: 'FlaskChargesGained',
    categoryId: 'flask.mana',
    text: '#% increased Charges gained',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    tradeStatId: 'explicit.stat_1676060246',
    tradeStatText: '#% increased Charges gained',
    tiers: [
      { id: 'ManaFlaskGain1', name: 'of the Font', tierNumber: 1, requiredLevel: 54, values: [{ min: 30, max: 40 }] },
    ],
  },
  {
    id: 'starter::flask.mana::reduced_charges_used',
    group: 'FlaskReducedChargesUsed',
    categoryId: 'flask.mana',
    text: '#% reduced Charges per use',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: true,
    tradeStatId: 'explicit.stat_2485116220',
    tradeStatText: '#% reduced Charges per use',
    tiers: [
      { id: 'ManaFlaskRed1', name: 'of Thrift', tierNumber: 1, requiredLevel: 52, values: [{ min: 20, max: 25 }] },
    ],
  },
];

const STARTER_TABLET_MODS: ModDefinition[] = [
  {
    id: 'starter::map.tablet::item_quantity',
    group: 'TabletItemQuantity',
    categoryId: 'map.tablet',
    text: '#% increased Quantity of Items found in your Maps',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    eligibleBaseNames: [
      'Breach Tablet',
      'Delirium Tablet',
      'Expedition Tablet',
      'Irradiated Tablet',
      'Overseer Tablet',
      'Ritual Tablet',
    ],
    spawnWeights: [
      { tag: 'tablet', weight: 600 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_1484500028',
    tradeStatText: '#% increased Quantity of Items found in your Maps',
    tiers: [
      { id: 'TabQuant1', name: 'Bountiful', tierNumber: 1, requiredLevel: 1, values: [{ min: 5, max: 10 }] },
    ],
  },
  {
    id: 'starter::map.tablet::item_rarity',
    group: 'TabletItemRarity',
    categoryId: 'map.tablet',
    text: '#% increased Rarity of Items found in your Maps',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    eligibleBaseNames: [
      'Breach Tablet',
      'Delirium Tablet',
      'Expedition Tablet',
      'Irradiated Tablet',
      'Overseer Tablet',
      'Ritual Tablet',
    ],
    spawnWeights: [
      { tag: 'tablet', weight: 800 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_3873704640',
    tradeStatText: '#% increased Rarity of Items found in your Maps',
    tiers: [
      { id: 'TabRarity1', name: 'Gilded', tierNumber: 1, requiredLevel: 1, values: [{ min: 15, max: 30 }] },
    ],
  },
  {
    id: 'starter::map.tablet::pack_size',
    group: 'TabletPackSize',
    categoryId: 'map.tablet',
    text: '#% increased Pack Size in your Maps',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    eligibleBaseNames: [
      'Breach Tablet',
      'Delirium Tablet',
      'Expedition Tablet',
      'Irradiated Tablet',
      'Overseer Tablet',
      'Ritual Tablet',
    ],
    spawnWeights: [
      { tag: 'tablet', weight: 600 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_2017682521',
    tradeStatText: '#% increased Pack Size in your Maps',
    tiers: [
      { id: 'TabPack1', name: 'Teeming', tierNumber: 1, requiredLevel: 1, values: [{ min: 4, max: 8 }] },
    ],
  },
  {
    id: 'starter::map.tablet::breach_splinters',
    group: 'TabletBreachSplinters',
    categoryId: 'map.tablet',
    text: '#% increased Quantity of Breach Splinters dropped by Breach Monsters in your Maps',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    eligibleBaseNames: ['Breach Tablet'],
    spawnWeights: [
      { tag: 'breach_tablet', weight: 600 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_1739365446',
    tradeStatText: '#% increased Quantity of Breach Splinters dropped by Breach Monsters in your Maps',
    tiers: [
      { id: 'TabBreachSplint1', name: 'of the Breach', tierNumber: 1, requiredLevel: 1, values: [{ min: 15, max: 25 }] },
    ],
  },
  {
    id: 'starter::map.tablet::breach_density',
    group: 'TabletBreachDensity',
    categoryId: 'map.tablet',
    text: 'Breaches in your Maps have #% increased Monster density',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    eligibleBaseNames: ['Breach Tablet'],
    spawnWeights: [
      { tag: 'breach_tablet', weight: 500 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_2162097452',
    tradeStatText: 'Breaches in your Maps have #% increased Monster density',
    tiers: [
      { id: 'TabBreachDens1', name: 'of the Swarm', tierNumber: 1, requiredLevel: 1, values: [{ min: 10, max: 20 }] },
    ],
  },
  {
    id: 'starter::map.tablet::ritual_reroll',
    group: 'TabletRitualReroll',
    categoryId: 'map.tablet',
    text: 'Ritual Altars in your Maps allow rerolling Favours an additional time',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    eligibleBaseNames: ['Ritual Tablet'],
    spawnWeights: [
      { tag: 'ritual_tablet', weight: 400 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_2508044078',
    tradeStatText: 'Ritual Altars in your Maps allow rerolling Favours an additional time',
    tiers: [
      { id: 'TabRitualReroll1', name: 'of Devotion', tierNumber: 1, requiredLevel: 1, values: [{ min: 1, max: 1 }] },
    ],
  },
  {
    id: 'starter::map.tablet::expedition_logbooks',
    group: 'TabletExpeditionLogbooks',
    categoryId: 'map.tablet',
    text: '#% increased Quantity of Logbooks dropped by Runic Monsters in your Maps',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    eligibleBaseNames: ['Expedition Tablet'],
    spawnWeights: [
      { tag: 'expedition_tablet', weight: 500 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_1504901386',
    tradeStatText: '#% increased Quantity of Logbooks dropped by Runic Monsters in your Maps',
    tiers: [
      { id: 'TabExpLog1', name: 'of the Runes', tierNumber: 1, requiredLevel: 1, values: [{ min: 15, max: 30 }] },
    ],
  },
  {
    id: 'starter::map.tablet::delirium_pack_size',
    group: 'TabletDeliriumPackSize',
    categoryId: 'map.tablet',
    text: 'Delirium Monsters in your Maps have #% increased Pack Size',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    eligibleBaseNames: ['Delirium Tablet'],
    spawnWeights: [
      { tag: 'delirium_tablet', weight: 500 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'explicit.stat_3276224428',
    tradeStatText: 'Delirium Monsters in your Maps have #% increased Pack Size',
    tiers: [
      { id: 'TabDeliPack1', name: 'of Delusion', tierNumber: 1, requiredLevel: 1, values: [{ min: 10, max: 20 }] },
    ],
  },
];

const STARTER_RELIC_MODS: ModDefinition[] = [
  {
    id: 'starter::sanctum.relic::honour_resistance',
    group: 'SanctumHonourResistance',
    categoryId: 'sanctum.relic',
    text: '+#% to Honour Resistance',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    eligibleBaseNames: [
      'Urn Relic',
      'Seal Relic',
      'Amphora Relic',
      'Tapestry Relic',
      'Vase Relic',
      'Coffer Relic',
      'Incense Relic',
    ],
    spawnWeights: [
      { tag: 'sanctum_relic', weight: 800 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'sanctum.stat_3096543632',
    tradeStatText: '+#% to Honour Resistance',
    tiers: [
      { id: 'RelicHonRes1', name: 'Enduring', tierNumber: 1, requiredLevel: 60, values: [{ min: 30, max: 40 }] },
      { id: 'RelicHonRes2', name: 'Steadfast', tierNumber: 2, requiredLevel: 20, values: [{ min: 16, max: 29 }] },
    ],
  },
  {
    id: 'starter::sanctum.relic::max_honour',
    group: 'SanctumMaxHonour',
    categoryId: 'sanctum.relic',
    text: '#% increased maximum Honour',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    eligibleBaseNames: [
      'Urn Relic',
      'Seal Relic',
      'Amphora Relic',
      'Tapestry Relic',
      'Vase Relic',
      'Coffer Relic',
      'Incense Relic',
    ],
    spawnWeights: [
      { tag: 'sanctum_relic', weight: 800 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'sanctum.stat_290775436',
    tradeStatText: '#% increased maximum Honour',
    tiers: [
      { id: 'RelicMaxHon1', name: 'Noble', tierNumber: 1, requiredLevel: 60, values: [{ min: 25, max: 35 }] },
      { id: 'RelicMaxHon2', name: 'Proud', tierNumber: 2, requiredLevel: 20, values: [{ min: 12, max: 24 }] },
    ],
  },
  {
    id: 'starter::sanctum.relic::relic_quantity',
    group: 'SanctumRelicQuantity',
    categoryId: 'sanctum.relic',
    text: '#% increased Quantity of Relics dropped by Monsters',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    eligibleBaseNames: ['Urn Relic', 'Seal Relic'],
    spawnWeights: [
      { tag: 'small_sanctum_relic', weight: 600 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'sanctum.stat_3255008568',
    tradeStatText: '#% increased Quantity of Relics dropped by Monsters',
    tiers: [
      { id: 'RelicQuant1', name: 'Archaeologist\'s', tierNumber: 1, requiredLevel: 60, values: [{ min: 15, max: 20 }] },
    ],
  },
  {
    id: 'starter::sanctum.relic::boss_damage',
    group: 'SanctumBossDamage',
    categoryId: 'sanctum.relic',
    text: 'Bosses take #% increased Damage',
    affixType: 'prefix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    eligibleBaseNames: ['Amphora Relic', 'Tapestry Relic'],
    spawnWeights: [
      { tag: 'medium_sanctum_relic', weight: 500 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'sanctum.stat_3970123360',
    tradeStatText: 'Bosses take #% increased Damage',
    tiers: [
      { id: 'RelicBoss1', name: 'Vanquisher\'s', tierNumber: 1, requiredLevel: 60, values: [{ min: 15, max: 25 }] },
    ],
  },
  {
    id: 'starter::sanctum.relic::merchant_choices',
    group: 'SanctumMerchantChoices',
    categoryId: 'sanctum.relic',
    text: 'The Merchant has # additional Choices',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    eligibleBaseNames: ['Vase Relic', 'Coffer Relic', 'Incense Relic'],
    spawnWeights: [
      { tag: 'large_sanctum_relic', weight: 400 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'sanctum.stat_4057192895',
    tradeStatText: 'The Merchant has # additional Choices',
    tiers: [
      { id: 'RelicMerch1', name: 'of the Bazaar', tierNumber: 1, requiredLevel: 60, values: [{ min: 2, max: 3 }] },
    ],
  },
  {
    id: 'starter::sanctum.relic::movement_speed',
    group: 'SanctumMovementSpeed',
    categoryId: 'sanctum.relic',
    text: '#% increased Movement Speed',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    eligibleBaseNames: [
      'Urn Relic',
      'Seal Relic',
      'Amphora Relic',
      'Tapestry Relic',
      'Vase Relic',
      'Coffer Relic',
      'Incense Relic',
    ],
    spawnWeights: [
      { tag: 'sanctum_relic', weight: 500 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'sanctum.stat_1583320325',
    tradeStatText: '#% increased Movement Speed',
    tiers: [
      { id: 'RelicMove1', name: 'of the Wind', tierNumber: 1, requiredLevel: 60, values: [{ min: 6, max: 10 }] },
    ],
  },
  {
    id: 'starter::sanctum.relic::increased_defences',
    group: 'SanctumDefences',
    categoryId: 'sanctum.relic',
    text: '#% increased Defences',
    affixType: 'suffix',
    pool: 'base',
    isRangeMod: false,
    isLocal: false,
    eligibleBaseNames: [
      'Urn Relic',
      'Seal Relic',
      'Amphora Relic',
      'Tapestry Relic',
      'Vase Relic',
      'Coffer Relic',
      'Incense Relic',
    ],
    spawnWeights: [
      { tag: 'sanctum_relic', weight: 600 },
      { tag: 'default', weight: 0 },
    ],
    tradeStatId: 'sanctum.stat_3879011313',
    tradeStatText: '#% increased Defences',
    tiers: [
      { id: 'RelicDef1', name: 'of the Citadel', tierNumber: 1, requiredLevel: 60, values: [{ min: 35, max: 50 }] },
    ],
  },
];

const STARTER_BASES_BY_CATEGORY: Record<string, BaseItemEntry[]> = {
  'armour.gloves': [
    { name: 'Stocky Mitts', dropLevel: 1, defenseSubtype: 'str', sortPower: 22, summary: 'Lvl 1 · 22 AR', requirements: { level: 1 }, defences: { armour: { min: 22, max: 22 } } },
    { name: 'Suede Bracers', dropLevel: 1, defenseSubtype: 'dex', sortPower: 20, summary: 'Lvl 1 · 20 EV', requirements: { level: 1 }, defences: { evasion: { min: 20, max: 20 } } },
    { name: 'Torn Gloves', dropLevel: 1, defenseSubtype: 'int', sortPower: 11, summary: 'Lvl 1 · 11 ES', requirements: { level: 1 }, defences: { energyShield: { min: 11, max: 11 } } },
    { name: 'Riveted Mitts', dropLevel: 16, defenseSubtype: 'str', sortPower: 58, summary: 'Lvl 16 · 58 AR', requirements: { level: 16, str: 24 }, defences: { armour: { min: 58, max: 58 } } },
    { name: 'Ringmail Gauntlets', dropLevel: 26, defenseSubtype: 'str_dex', sortPower: 76, summary: 'Lvl 26 · 38 AR / 38 EV', requirements: { level: 26, str: 20, dex: 20 }, defences: { armour: { min: 38, max: 38 }, evasion: { min: 38, max: 38 } } },
    { name: 'Tempered Mitts', dropLevel: 33, defenseSubtype: 'str', sortPower: 98, summary: 'Lvl 33 · 98 AR', requirements: { level: 33, str: 44 }, defences: { armour: { min: 98, max: 98 } } },
    { name: 'Moulded Mitts', dropLevel: 45, defenseSubtype: 'str', sortPower: 132, summary: 'Lvl 45 · 132 AR', requirements: { level: 45, str: 60 }, defences: { armour: { min: 132, max: 132 } } },
    { name: 'Expert Riveted Mitts', dropLevel: 54, defenseSubtype: 'str', sortPower: 164, summary: 'Lvl 54 · 164 AR', requirements: { level: 54, str: 78 }, defences: { armour: { min: 164, max: 164 } } },
    { name: 'Expert Spined Bracers', dropLevel: 58, defenseSubtype: 'dex', sortPower: 158, summary: 'Lvl 58 · 158 EV', requirements: { level: 58, dex: 82 }, defences: { evasion: { min: 158, max: 158 } } },
    { name: 'Expert Sombre Gloves', dropLevel: 60, defenseSubtype: 'int', sortPower: 74, summary: 'Lvl 60 · 74 ES', requirements: { level: 60, int: 86 }, defences: { energyShield: { min: 74, max: 74 } } },
    { name: 'Expert Moulded Mitts', dropLevel: 72, defenseSubtype: 'str', sortPower: 214, summary: 'Lvl 72 · 214 AR', requirements: { level: 72, str: 104 }, defences: { armour: { min: 214, max: 214 } } },
  ],
  'armour.boots': [
    { name: 'Rough Greaves', dropLevel: 1, defenseSubtype: 'str', sortPower: 24, summary: 'Lvl 1 · 24 AR', requirements: { level: 1 }, defences: { armour: { min: 24, max: 24 } } },
    { name: 'Rawhide Boots', dropLevel: 1, defenseSubtype: 'dex', sortPower: 22, summary: 'Lvl 1 · 22 EV', requirements: { level: 1 }, defences: { evasion: { min: 22, max: 22 } } },
    { name: 'Straw Sandals', dropLevel: 1, defenseSubtype: 'int', sortPower: 12, summary: 'Lvl 1 · 12 ES', requirements: { level: 1 }, defences: { energyShield: { min: 12, max: 12 } } },
    { name: 'Iron Greaves', dropLevel: 16, defenseSubtype: 'str', sortPower: 64, summary: 'Lvl 16 · 64 AR', requirements: { level: 16, str: 26 }, defences: { armour: { min: 64, max: 64 } } },
    { name: 'Bronze Greaves', dropLevel: 33, defenseSubtype: 'str', sortPower: 108, summary: 'Lvl 33 · 108 AR', requirements: { level: 33, str: 46 }, defences: { armour: { min: 108, max: 108 } } },
    { name: 'Expert Iron Greaves', dropLevel: 54, defenseSubtype: 'str', sortPower: 178, summary: 'Lvl 54 · 178 AR', requirements: { level: 54, str: 80 }, defences: { armour: { min: 178, max: 178 } } },
    { name: 'Expert Lizardscale Boots', dropLevel: 58, defenseSubtype: 'dex', sortPower: 172, summary: 'Lvl 58 · 172 EV', requirements: { level: 58, dex: 84 }, defences: { evasion: { min: 172, max: 172 } } },
    { name: 'Expert Silk Slippers', dropLevel: 62, defenseSubtype: 'int', sortPower: 82, summary: 'Lvl 62 · 82 ES', requirements: { level: 62, int: 90 }, defences: { energyShield: { min: 82, max: 82 } } },
    { name: 'Expert Stone Greaves', dropLevel: 72, defenseSubtype: 'str', sortPower: 230, summary: 'Lvl 72 · 230 AR', requirements: { level: 72, str: 108 }, defences: { armour: { min: 230, max: 230 } } },
  ],
  'weapon.bow': [
    { name: 'Crude Bow', dropLevel: 1, sortPower: 11, summary: 'Lvl 1 · 6-12 dmg · 1.2 APS · 5% Crit', requirements: { level: 1 }, weapon: { physMin: 6, physMax: 12, attacksPerSecond: 1.2, critChance: 5, range: 12 } },
    { name: 'Shortbow', dropLevel: 5, sortPower: 16, summary: 'Lvl 5 · 8-18 dmg · 1.25 APS · 5% Crit', requirements: { level: 5, dex: 14 }, weapon: { physMin: 8, physMax: 18, attacksPerSecond: 1.25, critChance: 5, range: 12 } },
    { name: 'Warden Bow', dropLevel: 16, sortPower: 31, summary: 'Lvl 16 · 16-34 dmg · 1.2 APS · 5% Crit', requirements: { level: 16, dex: 36 }, weapon: { physMin: 16, physMax: 34, attacksPerSecond: 1.2, critChance: 5, range: 12 } },
    { name: 'Composite Bow', dropLevel: 28, sortPower: 48, summary: 'Lvl 28 · 24-52 dmg · 1.2 APS · 5% Crit', requirements: { level: 28, dex: 58 }, weapon: { physMin: 24, physMax: 52, attacksPerSecond: 1.2, critChance: 5, range: 12 } },
    { name: 'Dualstring Bow', dropLevel: 45, sortPower: 74, summary: 'Lvl 45 · 34-68 dmg · 1.15 APS · 5% Crit', requirements: { level: 45, dex: 94 }, weapon: { physMin: 34, physMax: 68, attacksPerSecond: 1.15, critChance: 5, range: 12 }, implicitsFull: ['Bow Attacks fire an additional Arrow'] },
    { name: 'Expert Zealot Bow', dropLevel: 62, sortPower: 108, summary: 'Lvl 62 · 52-94 dmg · 1.2 APS · 5% Crit', requirements: { level: 62, dex: 142 }, weapon: { physMin: 52, physMax: 94, attacksPerSecond: 1.2, critChance: 5, range: 12 } },
    { name: 'Expert Dualstring Bow', dropLevel: 78, sortPower: 132, summary: 'Lvl 78 · 61-114 dmg · 1.15 APS · 5% Crit', requirements: { level: 78, dex: 212 }, weapon: { physMin: 61, physMax: 114, attacksPerSecond: 1.15, critChance: 5, range: 12 }, implicitsFull: ['Bow Attacks fire an additional Arrow'] },
  ],
  'accessory.ring': [
    { name: 'Iron Ring', dropLevel: 1, sortPower: 0, summary: 'Lvl 1 · Phys Dmg', requirements: { level: 1 }, implicitsFull: ['Adds 1 to 4 Physical Damage to Attacks'] },
    { name: 'Lazuli Ring', dropLevel: 1, sortPower: 0, summary: 'Lvl 1 · +Mana', requirements: { level: 1 }, implicitsFull: ['+(20-30) to maximum Mana'] },
    { name: 'Ruby Ring', dropLevel: 8, sortPower: 0, summary: 'Lvl 8 · Fire Res', requirements: { level: 8 }, implicitsFull: ['+(20-30)% to Fire Resistance'] },
    { name: 'Sapphire Ring', dropLevel: 8, sortPower: 0, summary: 'Lvl 8 · Cold Res', requirements: { level: 8 }, implicitsFull: ['+(20-30)% to Cold Resistance'] },
    { name: 'Topaz Ring', dropLevel: 8, sortPower: 0, summary: 'Lvl 8 · Light Res', requirements: { level: 8 }, implicitsFull: ['+(20-30)% to Lightning Resistance'] },
    { name: 'Amethyst Ring', dropLevel: 20, sortPower: 0, summary: 'Lvl 20 · Chaos Res', requirements: { level: 20 }, implicitsFull: ['+(7-13)% to Chaos Resistance'] },
    { name: 'Prismatic Ring', dropLevel: 35, sortPower: 0, summary: 'Lvl 35 · All Ele Res', requirements: { level: 35 }, implicitsFull: ['+(7-10)% to all Elemental Resistances'] },
    { name: 'Breach Ring', dropLevel: 65, sortPower: 0, summary: 'Lvl 65 · Max 50% Qual', requirements: { level: 65 }, implicitsFull: ['Maximum Quality is 50%'] },
  ],
  'jewel.standard': [
    { name: 'Emerald', dropLevel: 1, sortPower: 0, summary: 'DEX Jewel', tags: ['dexjewel', 'jewel', 'default'] },
    { name: 'Ruby', dropLevel: 1, sortPower: 0, summary: 'STR Jewel', tags: ['strjewel', 'jewel', 'default'] },
    { name: 'Sapphire', dropLevel: 1, sortPower: 0, summary: 'INT Jewel', tags: ['intjewel', 'jewel', 'default'] },
  ],
  'jewel.timelost': [
    { name: 'Time-Lost Emerald', dropLevel: 1, sortPower: 0, summary: 'DEX Time-Lost', tags: ['dexjewel', 'radius_jewel', 'jewel', 'default'] },
    { name: 'Time-Lost Ruby', dropLevel: 1, sortPower: 0, summary: 'STR Time-Lost', tags: ['strjewel', 'radius_jewel', 'jewel', 'default'] },
    { name: 'Time-Lost Sapphire', dropLevel: 1, sortPower: 0, summary: 'INT Time-Lost', tags: ['intjewel', 'radius_jewel', 'jewel', 'default'] },
  ],
  'flask.charm': [
    { name: 'Thawing Charm', dropLevel: 12, sortPower: 0, summary: 'Lvl 12 · Charm', tags: ['utility_flask', 'flask', 'default'] },
    { name: 'Staunching Charm', dropLevel: 12, sortPower: 0, summary: 'Lvl 12 · Charm', tags: ['utility_flask', 'flask', 'default'] },
    { name: 'Stone Charm', dropLevel: 16, sortPower: 0, summary: 'Lvl 16 · Charm', tags: ['utility_flask', 'flask', 'default'] },
    { name: 'Golden Charm', dropLevel: 24, sortPower: 0, summary: 'Lvl 24 · Charm', tags: ['utility_flask', 'flask', 'default'] },
    { name: 'Silver Charm', dropLevel: 24, sortPower: 0, summary: 'Lvl 24 · Charm', tags: ['utility_flask', 'flask', 'default'] },
    { name: 'Amethyst Charm', dropLevel: 20, sortPower: 0, summary: 'Lvl 20 · Charm', tags: ['utility_flask', 'flask', 'default'] },
  ],
  'flask.life': [
    { name: 'Lesser Life Flask', dropLevel: 1, sortPower: 0, summary: 'Lvl 1 · Life Flask', tags: ['life_flask', 'flask', 'default'] },
    { name: 'Colossal Life Flask', dropLevel: 40, sortPower: 0, summary: 'Lvl 40 · Life Flask', tags: ['life_flask', 'flask', 'default'] },
    { name: 'Ultimate Life Flask', dropLevel: 60, sortPower: 0, summary: 'Lvl 60 · Life Flask', tags: ['life_flask', 'flask', 'default'] },
  ],
  'flask.mana': [
    { name: 'Lesser Mana Flask', dropLevel: 1, sortPower: 0, summary: 'Lvl 1 · Mana Flask', tags: ['mana_flask', 'flask', 'default'] },
    { name: 'Colossal Mana Flask', dropLevel: 40, sortPower: 0, summary: 'Lvl 40 · Mana Flask', tags: ['mana_flask', 'flask', 'default'] },
    { name: 'Ultimate Mana Flask', dropLevel: 60, sortPower: 0, summary: 'Lvl 60 · Mana Flask', tags: ['mana_flask', 'flask', 'default'] },
  ],
  'map.tablet': [
    { name: 'Breach Tablet', dropLevel: 65, sortPower: 0, summary: 'Breach Tablet', tags: ['breach_tablet', 'tablet', 'default'] },
    { name: 'Delirium Tablet', dropLevel: 65, sortPower: 0, summary: 'Delirium Tablet', tags: ['delirium_tablet', 'tablet', 'default'] },
    { name: 'Expedition Tablet', dropLevel: 65, sortPower: 0, summary: 'Expedition Tablet', tags: ['expedition_tablet', 'tablet', 'default'] },
    { name: 'Irradiated Tablet', dropLevel: 65, sortPower: 0, summary: 'Atlas Tablet', tags: ['precursor_tablet', 'tablet', 'default'] },
    { name: 'Overseer Tablet', dropLevel: 65, sortPower: 0, summary: 'Boss Tablet', tags: ['boss_tablet', 'tablet', 'default'] },
    { name: 'Ritual Tablet', dropLevel: 65, sortPower: 0, summary: 'Ritual Tablet', tags: ['ritual_tablet', 'tablet', 'default'] },
  ],
  'sanctum.relic': [
    { name: 'Urn Relic', dropLevel: 1, sortPower: 0, summary: 'Small Relic', tags: ['small_sanctum_relic', 'sanctum_relic', 'default'] },
    { name: 'Seal Relic', dropLevel: 1, sortPower: 0, summary: 'Small Relic', tags: ['small_sanctum_relic', 'sanctum_relic', 'default'] },
    { name: 'Amphora Relic', dropLevel: 1, sortPower: 0, summary: 'Medium Relic', tags: ['medium_sanctum_relic', 'sanctum_relic', 'default'] },
    { name: 'Tapestry Relic', dropLevel: 1, sortPower: 0, summary: 'Medium Relic', tags: ['medium_sanctum_relic', 'sanctum_relic', 'default'] },
    { name: 'Vase Relic', dropLevel: 1, sortPower: 0, summary: 'Large Relic', tags: ['large_sanctum_relic', 'sanctum_relic', 'default'] },
    { name: 'Coffer Relic', dropLevel: 1, sortPower: 0, summary: 'Large Relic', tags: ['large_sanctum_relic', 'sanctum_relic', 'default'] },
    { name: 'Incense Relic', dropLevel: 1, sortPower: 0, summary: 'Large Relic', tags: ['large_sanctum_relic', 'sanctum_relic', 'default'] },
  ],
};

const STARTER_UNIQUES_LUA = `
[[
Fellflight
Stellar Amulet
League: Conquerors of Wraeclast
Requires Level 42
Implicits: 2
Grants Skill: Level (1-20) Rend
{tags:attribute}+(5-7) to all Attributes
{tags:elemental_damage,damage,elemental,fire,attack}Adds (5-8) to (11-15) Fire damage to Attacks
{tags:elemental_damage,damage,elemental,lightning,attack}Adds 1 to (17-21) Lightning damage to Attacks
{tags:elemental,fire,ailment}(30-40)% increased Flammability Magnitude
{tags:elemental,lightning,ailment}(20-30)% increased chance to Shock
{tags:power_charge}Gain a Power Charge every 3 seconds while Sprinting
Gain 2 Rage per second while Sprinting
Feral
]],
[[
Legionstride
Rough Greaves
Version: Pre 0.1.1
Version: Pre 1.0.0
Version: Current
{version:2,3}{tags:defences,armour}+(50-70) to Armour
{version:1}{tags:defences,armour}(50-80)% increased Armour
{version:1}+(30-50) to Stun Threshold
{version:2,3}+(50-70) to Stun Threshold
{tags:block}+10% to Block chance
{tags:physical,attack}-10 Physical damage taken from Projectile Attacks
{version:3}100% increased Block chance while Sprinting
{version:3}{tags:speed}20% increased Movement Speed while Sprinting
]],
[[
Horror's Flight
Spined Bracers
Implicits: 1
Grants Skill: Level (1-20) Crushing Fear
(200-300)% increased Evasion Rating
+(13-23) to Dexterity
Adds (19-23) to (31-37) Chaos Damage to Attacks
(10-20)% increased Attack Speed
Cannot be Poisoned
]],
[[
Ingenuity
Utility Belt
Variant: Pre 0.2.0
Variant: Current
Implicits: 1
(20-30)% increased Rarity of Items found
{variant:1}(40-80)% increased bonuses gained from Equipped Rings
{variant:2}(20-30)% increased bonuses gained from Equipped Left Ring
{variant:2}(20-30)% increased bonuses gained from Equipped Right Ring
{variant:2}+(-20-20)% to Chaos Resistance
]],
[[
Ventor's Gamble
Gold Ring
Implicits: 1
(6-15)% increased Rarity of Items found
+(0-80) to maximum Life
+(-40-40)% to Fire Resistance
+(-40-40)% to Cold Resistance
+(-40-40)% to Lightning Resistance
(5-15)% increased Damage taken
]],
[[
Widowhail
Crude Bow
Implicits: 0
(150-250)% increased Bonuses gained from Equipped Quiver
+(20-40) to Dexterity
]],
[[
Wanderlust
Rawhide Boots
Implicits: 0
+(10-20) to maximum Energy Shield
+(5-15) to Dexterity
20% increased Movement Speed
Cannot be Frozen
]],
[[
Pillar of the Caged God
Long Quarterstaff
Variant: Pre 0.2.0
Variant: Current
Implicits: 0
{variant:1}10% increased Weapon Damage per 5 Strength
{variant:2}10% increased Weapon Damage per 10 Strength
+(15-30) to all Attributes
(10-20)% increased Attack Speed
]],
[[
The Adorned
Diamond
Limited to: 1
Implicits: 0
(0-100)% increased Effect of Socketed Corrupted Magic Jewels
]],
[[
Against the Darkness
Time-Lost Diamond
Limited to: 1
Radius: Large
Implicits: 0
Notable Passive Skills in Radius also grant +(4-8)% to all Elemental Resistances
Notable Passive Skills in Radius also grant (10-15)% increased Critical Hit Chance
]],
[[
Controlled Metamorphosis
Diamond
Limited to: 1
Radius: Medium-Large Ring
Implicits: 0
+(-20--5)% to all Elemental Resistances
+(-23--3)% to Chaos Resistance
]],
[[
Heart of the Well
Diamond
Limited to: 1
Implicits: 0
(8-15)% increased Critical Hit Chance
(10-18)% increased Critical Damage Bonus
]],
[[
Grand Spectrum
Ruby
Limited to: 3
Implicits: 0
+(4-6)% to all Elemental Resistances per Socketed Grand Spectrum
]],
[[
Olroth's Resolve
Ultimate Life Flask
Implicits: 0
(100-150)% increased Charges
Instant Recovery
Excess Life Recovery added as Guard for 10 seconds
]],
[[
Melting Maelstrom
Ultimate Mana Flask
Implicits: 0
(200-250)% increased Duration
Effect is not removed when Unreserved Mana is Filled
]],
[[
Arakaali's Gift
Antidote Charm
Implicits: 0
(15-25)% increased Charges gained
(10-20)% increased Duration
]],
[[
The Last Flame
Incense Relic
Implicits: 0
(15-25)% increased Quantity of Relics dropped by Monsters
(6-10)% increased Movement Speed
]],
`;

export function createStarterDatabase(): ModDatabase {
  const starterCategoryIds = new Set([
    'armour.gloves',
    'armour.boots',
    'weapon.bow',
    'accessory.ring',
    'jewel.standard',
    'jewel.timelost',
    'flask.charm',
    'flask.life',
    'flask.mana',
    'map.tablet',
    'sanctum.relic',
  ]);
  const categories = POE2_CATEGORIES.filter((c) => starterCategoryIds.has(c.id));
  const starterUniques = parseAllPob2UniquesFiles(
    [{ fileName: 'special.lua', luaText: STARTER_UNIQUES_LUA }],
    STARTER_BASES_BY_CATEGORY
  );

  return {
    version: 1,
    source: 'starter',
    updatedAt: null,
    categories,
    modsByCategory: {
      'armour.gloves': STARTER_GLOVES_MODS,
      'armour.boots': STARTER_BOOTS_MODS,
      'weapon.bow': STARTER_BOW_MODS,
      'accessory.ring': STARTER_RING_MODS,
      'jewel.standard': STARTER_JEWEL_MODS,
      'jewel.timelost': STARTER_TIMELOST_JEWEL_MODS,
      'flask.charm': STARTER_CHARM_MODS,
      'flask.life': STARTER_LIFE_FLASK_MODS,
      'flask.mana': STARTER_MANA_FLASK_MODS,
      'map.tablet': STARTER_TABLET_MODS,
      'sanctum.relic': STARTER_RELIC_MODS,
    },
    basesByCategory: STARTER_BASES_BY_CATEGORY,
    uniques: starterUniques,
    tradeStats: STARTER_TRADE_STATS,
    emptyPrefixStatId: 'pseudo.pseudo_number_of_empty_prefix_mods',
    emptySuffixStatId: 'pseudo.pseudo_number_of_empty_suffix_mods',
  };
}
