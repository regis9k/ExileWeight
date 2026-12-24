import { TradeStatEntry, UniqueItemRecord, UniqueStatLine } from '../types/poe2';

export interface HeartOfTheWellPoolModSpec {
  rawText: string;
  normalizedTemplate: string;
  min: number;
  max: number;
  isPoolSingleValue?: boolean;
  tradeStatId: string;
}

/**
 * Complete verified Heart of the Well (Diamond Unique Jewel) rollable explicit pool
 * sourced from PoB2 `src/Data/ModVeiled.lua` (`UniqueHeart*`) with official global
 * PoE 2 Trade `explicit.stat_*` hashes (zero duplicate Trade Stat IDs).
 */
export const HEART_OF_THE_WELL_POOL_MODS: readonly HeartOfTheWellPoolModSpec[] = [
  { rawText: "Gain (9-15)% of Damage as Extra Fire Damage", normalizedTemplate: "Gain #% of Damage as Extra Fire Damage", min: 9, max: 15, tradeStatId: "explicit.stat_3015669065" },
  { rawText: "Gain (7-13)% of Damage as Extra Chaos Damage", normalizedTemplate: "Gain #% of Damage as Extra Chaos Damage", min: 7, max: 13, tradeStatId: "explicit.stat_3398787959" },
  { rawText: "Gain (9-15)% of Damage as Extra Cold Damage", normalizedTemplate: "Gain #% of Damage as Extra Cold Damage", min: 9, max: 15, tradeStatId: "explicit.stat_2505884597" },
  { rawText: "Gain (9-15)% of Damage as Extra Lightning Damage", normalizedTemplate: "Gain #% of Damage as Extra Lightning Damage", min: 9, max: 15, tradeStatId: "explicit.stat_3278136794" },
  { rawText: "Minions Revive (5-10)% faster", normalizedTemplate: "Minions Revive #% faster", min: 5, max: 10, tradeStatId: "explicit.stat_2639966148" },
  { rawText: "(4-8)% increased Skill Speed", normalizedTemplate: "#% increased Skill Speed", min: 4, max: 8, tradeStatId: "explicit.stat_970213192" },
  { rawText: "(8-16)% increased Mana Cost Efficiency", normalizedTemplate: "#% increased Mana Cost Efficiency", min: 8, max: 16, tradeStatId: "explicit.stat_4101445926" },
  { rawText: "(2-18)% increased Cooldown Recovery Rate", normalizedTemplate: "#% increased Cooldown Recovery Rate", min: 2, max: 18, tradeStatId: "explicit.stat_1004011302" },
  { rawText: "+(30-50)% Surpassing chance to Pierce a target", normalizedTemplate: "+#% Surpassing chance to Pierce a target", min: 30, max: 50, tradeStatId: "explicit.stat_2321178454" },
  { rawText: "(3-15)% increased Skill Effect Duration", normalizedTemplate: "#% increased Skill Effect Duration", min: 3, max: 15, tradeStatId: "explicit.stat_3377888098" },
  { rawText: "Minions gain (10-15)% of their maximum Life as Extra maximum Energy Shield", normalizedTemplate: "Minions gain #% of their maximum Life as Extra maximum Energy Shield", min: 10, max: 15, tradeStatId: "explicit.stat_943702197" },
  { rawText: "Minions Regenerate (1-3)% of maximum Life per second", normalizedTemplate: "Minions Regenerate #% of maximum Life per second", min: 1, max: 3, tradeStatId: "explicit.stat_2479683456" },
  { rawText: "(15-25)% increased Damage while your Companion is in your Presence", normalizedTemplate: "#% increased Damage while your Companion is in your Presence", min: 15, max: 25, tradeStatId: "explicit.stat_693180608" },
  { rawText: "(5-10)% chance to Aggravate Bleeding on targets you Hit with Attacks", normalizedTemplate: "#% chance to Aggravate Bleeding on targets you Hit with Attacks", min: 5, max: 10, tradeStatId: "explicit.stat_2705185939" },
  { rawText: "(15-25)% chance for Lightning Damage with Hits to be Lucky", normalizedTemplate: "#% chance for Lightning Damage with Hits to be Lucky", min: 15, max: 25, tradeStatId: "explicit.stat_2466011626" },
  { rawText: "Recover (2-4)% of maximum Life on Killing a Poisoned Enemy", normalizedTemplate: "Recover #% of maximum Life on Killing a Poisoned Enemy", min: 2, max: 4, tradeStatId: "explicit.stat_1781372024" },
  { rawText: "(8-15)% of Leech is Instant", normalizedTemplate: "#% of Leech is Instant", min: 8, max: 15, tradeStatId: "explicit.stat_3561837752" },
  { rawText: "(40-60)% increased Evasion Rating from Equipped Body Armour", normalizedTemplate: "#% increased Evasion Rating from Equipped Body Armour", min: 40, max: 60, tradeStatId: "explicit.stat_3509362078" },
  { rawText: "(40-60)% increased Armour from Equipped Body Armour", normalizedTemplate: "#% increased Armour from Equipped Body Armour", min: 40, max: 60, tradeStatId: "explicit.stat_1015576579" },
  { rawText: "(40-60)% increased Energy Shield from Equipped Body Armour", normalizedTemplate: "#% increased Energy Shield from Equipped Body Armour", min: 40, max: 60, tradeStatId: "explicit.stat_1195319608" },
  { rawText: "(6-12)% chance for Trigger skills to refund half of Energy Spent", normalizedTemplate: "#% chance for Trigger skills to refund half of Energy Spent", min: 6, max: 12, tradeStatId: "explicit.stat_599320227" },
  { rawText: "(20-30)% increased Mana Regeneration Rate while moving", normalizedTemplate: "#% increased Mana Regeneration Rate while moving", min: 20, max: 30, tradeStatId: "explicit.stat_1327522346" },
  { rawText: "(15-25)% increased Culling Strike Threshold", normalizedTemplate: "#% increased Culling Strike Threshold", min: 15, max: 25, tradeStatId: "explicit.stat_2830644599" },
  { rawText: "(5-10)% of Physical Damage prevented Recouped as Life", normalizedTemplate: "#% of Physical Damage prevented Recouped as Life", min: 5, max: 10, tradeStatId: "explicit.stat_1374654984" },
  { rawText: "+1% to all Maximum Elemental Resistances", normalizedTemplate: "+#% to all Maximum Elemental Resistances", min: 1, max: 1, isPoolSingleValue: true, tradeStatId: "explicit.stat_1978899297" },
  { rawText: "(40-60)% increased Ice Crystal Life", normalizedTemplate: "#% increased Ice Crystal Life", min: 40, max: 60, tradeStatId: "explicit.stat_3274422940" },
  { rawText: "(8-14)% increased speed of Recoup Effects", normalizedTemplate: "#% increased speed of Recoup Effects", min: 8, max: 14, tradeStatId: "explicit.stat_2363593824" },
  { rawText: "Regenerate (1-1.5)% of maximum Life per Second if you've used a Life Flask in the past 10 seconds", normalizedTemplate: "Regenerate #% of maximum Life per Second if you've used a Life Flask in the past 10 seconds", min: 1, max: 1.5, tradeStatId: "explicit.stat_3161573445" },
  { rawText: "Recover (5-10)% of maximum Mana when a Charm is used", normalizedTemplate: "Recover #% of maximum Mana when a Charm is used", min: 5, max: 10, tradeStatId: "explicit.stat_4121454694" },
  { rawText: "(10-15)% chance when a Charm is used to use another Charm without consuming Charges", normalizedTemplate: "#% chance when a Charm is used to use another Charm without consuming Charges", min: 10, max: 15, tradeStatId: "explicit.stat_1949851472" },
  { rawText: "Charms applied to you have (15-25)% increased Effect", normalizedTemplate: "Charms applied to you have #% increased Effect", min: 15, max: 25, tradeStatId: "explicit.stat_3480095574" },
  { rawText: "+(2-4)% to Thorns Critical Hit Chance", normalizedTemplate: "+#% to Thorns Critical Hit Chance", min: 2, max: 4, tradeStatId: "explicit.stat_2715190555" },
  { rawText: "Gain Physical Thorns damage equal to (4-6)% of Item Armour on Equipped Body Armour", normalizedTemplate: "Gain Physical Thorns damage equal to #% of Item Armour on Equipped Body Armour", min: 4, max: 6, tradeStatId: "explicit.stat_1793740180" },
  { rawText: "(5-8)% increased Attack Speed while a Rare or Unique Enemy is in your Presence", normalizedTemplate: "#% increased Attack Speed while a Rare or Unique Enemy is in your Presence", min: 5, max: 8, tradeStatId: "explicit.stat_314741699" },
  { rawText: "(15-25)% increased Exposure Effect", normalizedTemplate: "#% increased Exposure Effect", min: 15, max: 25, tradeStatId: "explicit.stat_2074866941" },
  { rawText: "+1% to Maximum Fire Resistance", normalizedTemplate: "+#% to Maximum Fire Resistance", min: 1, max: 1, isPoolSingleValue: true, tradeStatId: "explicit.stat_4095671657" },
  { rawText: "+1% to Maximum Cold Resistance", normalizedTemplate: "+#% to Maximum Cold Resistance", min: 1, max: 1, isPoolSingleValue: true, tradeStatId: "explicit.stat_3676141501" },
  { rawText: "+1% to Maximum Lightning Resistance", normalizedTemplate: "+#% to Maximum Lightning Resistance", min: 1, max: 1, isPoolSingleValue: true, tradeStatId: "explicit.stat_1011760251" },
  { rawText: "(6-12)% increased Life Regeneration rate", normalizedTemplate: "#% increased Life Regeneration rate", min: 6, max: 12, tradeStatId: "explicit.stat_44972811" },
  { rawText: "(6-12)% increased Stun Buildup", normalizedTemplate: "#% increased Stun Buildup", min: 6, max: 12, tradeStatId: "explicit.stat_239367161" },
  { rawText: "(5-10)% increased Stun Threshold", normalizedTemplate: "#% increased Stun Threshold", min: 5, max: 10, tradeStatId: "explicit.stat_680068163" },
  { rawText: "Gain 1 Rage on Melee Hit", normalizedTemplate: "Gain # Rage on Melee Hit", min: 1, max: 1, isPoolSingleValue: true, tradeStatId: "explicit.stat_2709367754" },
  { rawText: "Gain (1-2) Rage when Hit by an Enemy", normalizedTemplate: "Gain # Rage when Hit by an Enemy", min: 1, max: 2, tradeStatId: "explicit.stat_3292710273" },
  { rawText: "(2-3)% of Skill Mana Costs Converted to Life Costs", normalizedTemplate: "#% of Skill Mana Costs Converted to Life Costs", min: 2, max: 3, tradeStatId: "explicit.stat_2480498143" },
  { rawText: "(4-8)% increased chance to inflict Ailments", normalizedTemplate: "#% increased chance to inflict Ailments", min: 4, max: 8, tradeStatId: "explicit.stat_1772247089" },
  { rawText: "(6-12)% increased Elemental Ailment Threshold", normalizedTemplate: "#% increased Elemental Ailment Threshold", min: 6, max: 12, tradeStatId: "explicit.stat_3544800472" },
  { rawText: "(2-3)% increased Attack Speed", normalizedTemplate: "#% increased Attack Speed", min: 2, max: 3, tradeStatId: "explicit.stat_681332047" },
  { rawText: "Debuffs on you expire (4-8)% faster", normalizedTemplate: "Debuffs on you expire #% faster", min: 4, max: 8, tradeStatId: "explicit.stat_1238227257" },
  { rawText: "Damaging Ailments deal damage (2-4)% faster", normalizedTemplate: "Damaging Ailments deal damage #% faster", min: 2, max: 4, tradeStatId: "explicit.stat_538241406" },
  { rawText: "(1-2)% increased Movement Speed", normalizedTemplate: "#% increased Movement Speed", min: 1, max: 2, tradeStatId: "explicit.stat_2250533757" },
  { rawText: "(5-10)% reduced Slowing Potency of Debuffs on You", normalizedTemplate: "#% reduced Slowing Potency of Debuffs on You", min: 5, max: 10, tradeStatId: "explicit.stat_924253255" },
  { rawText: "(4-8)% increased Flask Charges gained", normalizedTemplate: "#% increased Flask Charges gained", min: 4, max: 8, tradeStatId: "explicit.stat_1836676211" },
  { rawText: "(4-8)% increased Flask Effect Duration", normalizedTemplate: "#% increased Flask Effect Duration", min: 4, max: 8, tradeStatId: "explicit.stat_3741323227" },
  { rawText: "(5-10)% chance to Poison on Hit", normalizedTemplate: "#% chance to Poison on Hit", min: 5, max: 10, tradeStatId: "explicit.stat_795138349" },
  { rawText: "(5-10)% chance to inflict Bleeding", normalizedTemplate: "#% chance to inflict Bleeding", min: 5, max: 10, tradeStatId: "explicit.stat_2174054121" },
  { rawText: "(2-3)% increased Cast Speed", normalizedTemplate: "#% increased Cast Speed", min: 2, max: 3, tradeStatId: "explicit.stat_2891184298" },
  { rawText: "(4-8)% increased Critical Hit Chance", normalizedTemplate: "#% increased Critical Hit Chance", min: 4, max: 8, tradeStatId: "explicit.stat_587431675" },
  { rawText: "(6-12)% increased Critical Damage Bonus", normalizedTemplate: "#% increased Critical Damage Bonus", min: 6, max: 12, tradeStatId: "explicit.stat_3556824919" },
  { rawText: "(6-12)% increased Critical Spell Damage Bonus", normalizedTemplate: "#% increased Critical Spell Damage Bonus", min: 6, max: 12, tradeStatId: "explicit.stat_274716455" },
  { rawText: "(4-8)% increased Critical Hit Chance for Spells", normalizedTemplate: "#% increased Critical Hit Chance for Spells", min: 4, max: 8, tradeStatId: "explicit.stat_737908626" },
  { rawText: "(2-3)% of Damage is taken from Mana before Life", normalizedTemplate: "#% of Damage is taken from Mana before Life", min: 2, max: 3, tradeStatId: "explicit.stat_458438597" },
  { rawText: "Recover (1-2)% of maximum Life on Kill", normalizedTemplate: "Recover #% of maximum Life on Kill", min: 1, max: 2, tradeStatId: "explicit.stat_2023107756" },
  { rawText: "Recover (1-2)% of maximum Mana on Kill", normalizedTemplate: "Recover #% of maximum Mana on Kill", min: 1, max: 2, tradeStatId: "explicit.stat_1604736568" },
  { rawText: "(2-3)% of Damage taken Recouped as Life", normalizedTemplate: "#% of Damage taken Recouped as Life", min: 2, max: 3, tradeStatId: "explicit.stat_1444556985" },
  { rawText: "(4-8)% increased Mana Regeneration Rate", normalizedTemplate: "#% increased Mana Regeneration Rate", min: 4, max: 8, tradeStatId: "explicit.stat_789117908" },
  { rawText: "Minions have (3-12)% additional Physical Damage Reduction", normalizedTemplate: "Minions have #% additional Physical Damage Reduction", min: 3, max: 12, tradeStatId: "explicit.stat_3119612865" },
  { rawText: "Minions have (2-3)% increased Attack and Cast Speed", normalizedTemplate: "Minions have #% increased Attack and Cast Speed", min: 2, max: 3, tradeStatId: "explicit.stat_3091578504" },
  { rawText: "Minions have (6-12)% increased Critical Hit Chance", normalizedTemplate: "Minions have #% increased Critical Hit Chance", min: 6, max: 12, tradeStatId: "explicit.stat_491450213" },
  { rawText: "Minions have +(3-4)% to all Elemental Resistances", normalizedTemplate: "Minions have +#% to all Elemental Resistances", min: 3, max: 4, tradeStatId: "explicit.stat_1423639565" },
  { rawText: "Add (4-10)% of maximum Energy Shield to your Stun Threshold", normalizedTemplate: "Add #% of maximum Energy Shield to your Stun Threshold", min: 4, max: 10, tradeStatId: "explicit.stat_3102607795" },
  { rawText: "Add (4-10)% of maximum Energy Shield to your Ailment Threshold", normalizedTemplate: "Add #% of maximum Energy Shield to your Ailment Threshold", min: 4, max: 10, tradeStatId: "explicit.stat_3248607513" },
];

export const HEART_OF_THE_WELL_TRADE_STATS: TradeStatEntry[] = HEART_OF_THE_WELL_POOL_MODS.map((m) => ({
  id: m.tradeStatId,
  text: m.normalizedTemplate,
  type: 'explicit',
}));

export function createBundledHeartOfTheWellUnique(): UniqueItemRecord {
  const lines: UniqueStatLine[] = HEART_OF_THE_WELL_POOL_MODS.map((mod, idx) => ({
    id: `exp::${idx}::${mod.normalizedTemplate.toLowerCase()}`,
    rawText: mod.rawText,
    normalizedTemplate: mod.normalizedTemplate,
    section: 'explicit',
    isFixed: false,
    isDualRange: false,
    min: mod.min,
    max: mod.max,
    defaultDirection: 'up',
    preferredTradeStatId: mod.tradeStatId,
    ...(mod.isPoolSingleValue ? { isPoolSingleValue: true } : {}),
  }));

  return {
    id: 'heart of the well::diamond',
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
