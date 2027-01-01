import test from 'node:test';
import assert from 'node:assert/strict';
import { POE2_CATEGORIES } from '../data/categories';
import { createStarterDatabase } from '../data/starterDataset';
import { ModDatabase, ModDefinition, TradeStatEntry } from '../types/poe2';
import { buildCustomDatabaseSearchIndex, cloneRareToCustomConfig, searchCustomDatabaseStats } from './customModeEngine';
import { calculateHolisticTarget } from './holisticEngine';
import { evaluateItemInPreset, parsePoe2ItemText } from './itemClipboardParser';
import {
  aggregateMetaModPool,
  createDefaultMetaPresetConfig,
  getModMetaSection,
  projectMetaPresetToSlot,
} from './metaPresetEngine';
import {
  buildMetaDisabledScopeLookup,
  buildMetaPresetAiPrompt,
  exportMetaPresetToTsv,
  parseMetaPresetTextImport,
  parseSectionToken,
} from './metaPresetTextCodec';
import { normalizeSavedMetaConfig } from './presetsStorage';
import { buildAllPseudoMods, getActivePseudoCoverage, isModCoveredByPseudo } from './pseudoResistances';
import {
  buildRarePresetExportPool,
  exportRarePresetToTsv,
  parseRarePresetTextImport,
} from './rarePresetTextCodec';
import {
  CURRENT_REPOE_SCHEMA_VERSION,
  RepoeBaseItem,
  RepoeMod,
  parseRepoeToDatabase,
} from './repoeParser';
import { decodeSharedSetupFromHash, encodeSharedSetupToHash } from './shareSetup';
import { buildStatLookupIndex, getPreferredPoolTypesForMod, resolveModTradeStat } from './statMatcher';
import { buildTradePayload } from './tradeUrlBuilder';
import { calculateFinalWeight, calculateWeightedSumThreshold, computeModRollSummary } from './weightCalculator';
import { APP_VERSION } from '../version';

function buildRepoeOtherworldlyGenesisFixture() {
  const baseItems: Record<string, RepoeBaseItem> = {
    'Metadata/Items/Rings/Ring1': {
      name: 'Sapphire Ring',
      item_class: 'Ring',
      tags: ['ring', 'default'],
      release_state: 'released',
      drop_level: 12,
    },
    'Metadata/Items/Belts/Belt1': {
      name: 'Heavy Belt',
      item_class: 'Belt',
      tags: ['belt', 'default'],
      release_state: 'released',
      drop_level: 16,
    },
    'Metadata/Items/Amulets/Amulet1': {
      name: 'Solar Amulet',
      item_class: 'Amulet',
      tags: ['amulet', 'default'],
      release_state: 'released',
      drop_level: 20,
    },
    'Metadata/Items/Armours/BodyArmours/BodyDex1': {
      name: 'Sleek Jacket',
      item_class: 'Body Armour',
      tags: ['dex_armour', 'body_armour', 'armour', 'default'],
      release_state: 'released',
      drop_level: 65,
      properties: { evasion: 500 },
    },
  };

  const mods: Record<string, RepoeMod> = {
    // 1. Otherworldly (breach_desecration) across Ring, Belt, Amulet
    GenesisTreeRingSpellDamageAsExtraCold: {
      name: 'Otherworldly',
      domain: 'desecrated',
      generation_type: 'prefix',
      group: 'GenesisTreeRingSpellDamageAsExtraCold',
      required_level: 1,
      stats: [{ id: 'spell_damage_%_to_gain_as_cold', min: 8, max: 12 }],
      spawn_weights: [
        { tag: 'amulet', weight: 0 },
        { tag: 'belt', weight: 0 },
        { tag: 'breach_desecration', weight: 1 },
        { tag: 'default', weight: 0 },
      ],
    },
    // Crafted explicit duplicate with empty spawn_weights MUST be ignored (no duplicate)
    GenesisTreeRingSpellDamageAsExtraColdCrafted: {
      name: 'Otherworldly',
      domain: 'item',
      generation_type: 'prefix',
      group: 'GenesisTreeRingSpellDamageAsExtraCold',
      required_level: 1,
      stats: [{ id: 'spell_damage_%_to_gain_as_cold', min: 8, max: 12 }],
      spawn_weights: [],
    },
    GenesisTreeRingExposureEffect: {
      name: 'of the Otherworldly',
      domain: 'desecrated',
      generation_type: 'suffix',
      group: 'GenesisTreeRingExposureEffect',
      required_level: 1,
      stats: [{ id: 'exposure_effect_+% ', min: 25, max: 35 }].map((s) => ({
        ...s,
        id: s.id.trim(),
      })),
      spawn_weights: [
        { tag: 'amulet', weight: 0 },
        { tag: 'belt', weight: 0 },
        { tag: 'breach_desecration', weight: 1 },
        { tag: 'default', weight: 0 },
      ],
    },
    GenesisTreeBeltArchonDuration: {
      name: 'of the Otherworldly',
      domain: 'desecrated',
      generation_type: 'suffix',
      group: 'GenesisTreeBeltArchonDuration',
      required_level: 1,
      stats: [{ id: 'archon_duration_+%', min: 20, max: 30 }],
      spawn_weights: [
        { tag: 'amulet', weight: 0 },
        { tag: 'ring', weight: 0 },
        { tag: 'breach_desecration', weight: 1 },
        { tag: 'default', weight: 0 },
      ],
    },
    GenesisTreeAmuletPhysAsExtraCold: {
      name: 'Otherworldly',
      domain: 'desecrated',
      generation_type: 'prefix',
      group: 'GenesisTreeAmuletPhysAsExtraCold',
      required_level: 1,
      stats: [{ id: 'non_skill_base_physical_damage_%_to_gain_as_cold', min: 10, max: 20 }],
      spawn_weights: [
        { tag: 'ring', weight: 0 },
        { tag: 'belt', weight: 0 },
        { tag: 'breach_desecration', weight: 1 },
        { tag: 'default', weight: 0 },
      ],
    },

    // 2. Multi-tier Genesis Tree Caster & Minion mods
    SpellDamageRing8: {
      name: 'Runic',
      domain: 'item',
      generation_type: 'prefix',
      group: 'SpellDamage',
      required_level: 82,
      stats: [{ id: 'spell_damage_+%', min: 35, max: 42 }],
      spawn_weights: [
        { tag: 'belt', weight: 0 },
        { tag: 'genesis_tree_caster', weight: 1 },
        { tag: 'default', weight: 0 },
      ],
    },
    SpellDamageRing6: {
      name: "Occultist's",
      domain: 'item',
      generation_type: 'prefix',
      group: 'SpellDamage',
      required_level: 60,
      stats: [{ id: 'spell_damage_+%', min: 22, max: 27 }],
      spawn_weights: [
        { tag: 'belt', weight: 0 },
        { tag: 'genesis_tree_caster', weight: 1 },
        { tag: 'default', weight: 0 },
      ],
    },
    MinionLifeRing6: {
      name: 'Vital',
      domain: 'item',
      generation_type: 'prefix',
      group: 'MinionLife',
      required_level: 78,
      stats: [{ id: 'minion_maximum_life_+%', min: 24, max: 30 }],
      spawn_weights: [
        { tag: 'genesis_tree_minion', weight: 1 },
        { tag: 'default', weight: 0 },
      ],
    },
    MinionGemLevelBelt2: {
      name: 'of the Overlord',
      domain: 'item',
      generation_type: 'suffix',
      group: 'MinionGemLevel',
      required_level: 64,
      stats: [{ id: 'minion_skill_gem_level_plus', min: 2, max: 2 }],
      spawn_weights: [
        { tag: 'ring', weight: 0 },
        { tag: 'genesis_tree_minion', weight: 1 },
        { tag: 'default', weight: 0 },
      ],
    },
    // Hybrid natural + Genesis Tree mod: BASE on Amulet, GENESIS on Belt, excluded on Ring!
    IncreasedEnergyShield10: {
      name: 'Unfaltering',
      domain: 'item',
      generation_type: 'prefix',
      group: 'IncreasedEnergyShield',
      required_level: 79,
      stats: [{ id: 'maximum_energy_shield_+%', min: 35, max: 42 }],
      spawn_weights: [
        { tag: 'amulet', weight: 1000 },
        { tag: 'ring', weight: 0 },
        { tag: 'genesis_tree_caster', weight: 1 },
        { tag: 'default', weight: 0 },
      ],
    },
    // Standard base Life mod for jewellery & armour
    Life8: {
      name: 'Vigorous',
      domain: 'item',
      generation_type: 'prefix',
      group: 'IncreasedLife',
      required_level: 81,
      stats: [{ id: 'base_maximum_life', min: 115, max: 139 }],
      spawn_weights: [
        { tag: 'ring', weight: 1000 },
        { tag: 'belt', weight: 1000 },
        { tag: 'amulet', weight: 1000 },
        { tag: 'body_armour', weight: 1000 },
        { tag: 'default', weight: 0 },
      ],
    },
    // Standard base Evasion mod on Body Armour
    LocalEvasion5: {
      name: 'Vaporous',
      domain: 'item',
      generation_type: 'prefix',
      group: 'LocalIncreasedEvasionRatingPercent',
      required_level: 74,
      stats: [{ id: 'local_evasion_rating_+%', min: 90, max: 110 }],
      spawn_weights: [
        { tag: 'dex_armour', weight: 1000 },
        { tag: 'default', weight: 0 },
      ],
    },
  };

  const statTranslations = [
    {
      ids: ['spell_damage_%_to_gain_as_cold'],
      English: [{ condition: [{}], format: ['#'], string: 'Gain {0}% of Spell Damage as Extra Cold Damage' }],
    },
    {
      ids: ['exposure_effect_+%'],
      English: [{ condition: [{}], format: ['#'], string: '{0}% increased Exposure Effect' }],
    },
    {
      ids: ['archon_duration_+%'],
      English: [{ condition: [{}], format: ['#'], string: '{0}% increased Archon Duration' }],
    },
    {
      ids: ['non_skill_base_physical_damage_%_to_gain_as_cold'],
      English: [{ condition: [{}], format: ['#'], string: 'Gain {0}% of Physical Damage as Extra Cold Damage' }],
    },
    {
      ids: ['spell_damage_+%'],
      English: [{ condition: [{}], format: ['#'], string: '{0}% increased Spell Damage' }],
    },
    {
      ids: ['minion_maximum_life_+%'],
      English: [{ condition: [{}], format: ['#'], string: 'Minions have {0}% increased maximum Life' }],
    },
    {
      ids: ['minion_skill_gem_level_plus'],
      English: [{ condition: [{}], format: ['+#'], string: '{0} to Level of all Minion Skills' }],
    },
    {
      ids: ['maximum_energy_shield_+%'],
      English: [{ condition: [{}], format: ['#'], string: '{0}% increased maximum Energy Shield' }],
    },
    {
      ids: ['base_maximum_life'],
      English: [{ condition: [{}], format: ['+#'], string: '{0} to maximum Life' }],
    },
    {
      ids: ['local_evasion_rating_+%'],
      English: [{ condition: [{}], format: ['#'], string: '{0}% increased Evasion Rating' }],
    },
  ];

  const tradeStats: TradeStatEntry[] = [
    { id: 'desecrated.stat_825116955', text: 'Gain #% of Spell Damage as Extra Cold Damage', type: 'desecrated' },
    { id: 'explicit.stat_825116955', text: 'Gain #% of Spell Damage as Extra Cold Damage', type: 'explicit' },
    { id: 'desecrated.stat_2074866941', text: '#% increased Exposure Effect', type: 'desecrated' },
    { id: 'explicit.stat_2074866941', text: '#% increased Exposure Effect', type: 'explicit' },
    { id: 'desecrated.stat_2158617060', text: '#% increased Archon Duration', type: 'desecrated' },
    { id: 'desecrated.stat_758893621', text: 'Gain #% of Physical Damage as Extra Cold Damage', type: 'desecrated' },
    { id: 'explicit.stat_2974417149', text: '#% increased Spell Damage', type: 'explicit' },
    { id: 'explicit.stat_770672621', text: 'Minions have #% increased maximum Life', type: 'explicit' },
    { id: 'explicit.stat_2162097452', text: '+# to Level of all Minion Skills', type: 'explicit' },
    { id: 'explicit.stat_4015621042', text: '#% increased maximum Energy Shield', type: 'explicit' },
    { id: 'explicit.stat_3299347043', text: '+# to maximum Life', type: 'explicit' },
    { id: 'explicit.stat_124859000', text: '#% increased Evasion Rating (Local)', type: 'explicit' },
    { id: 'explicit.stat_2106365538', text: '#% increased Evasion Rating', type: 'explicit' },
    { id: 'pseudo.pseudo_total_life', text: '+# to total maximum Life', type: 'pseudo' },
  ];

  const db = parseRepoeToDatabase({
    baseItems,
    mods,
    statTranslations,
    tradeStats,
    manualMappings: {},
    repoeBaseUrl: 'test://repoe',
    tradeStatsSource: 'test://trade',
  });

  return { db, tradeStats };
}

test('v1.049: APP_VERSION and CURRENT_REPOE_SCHEMA_VERSION are bumped', () => {
  assert.equal(APP_VERSION, '1.049');
  assert.equal(CURRENT_REPOE_SCHEMA_VERSION, 17);
});

test('v1.049: RePoE pipeline ingests Otherworldly & Genesis Tree cleanly with zero cross-slot bleed and exact BASE vs GENESIS separation', () => {
  const { db } = buildRepoeOtherworldlyGenesisFixture();

  const ringMods = db.modsByCategory['accessory.ring'] ?? [];
  const beltMods = db.modsByCategory['accessory.belt'] ?? [];
  const amuletMods = db.modsByCategory['accessory.amulet'] ?? [];
  const chestMods = db.modsByCategory['armour.chest'] ?? [];

  // Ring: 2 Otherworldly (Spell Extra Cold + Exposure), 2 Genesis (Spell Damage 2-tier + Minion Life), NO Belt/Amulet bleed
  const ringOth = ringMods.filter((m) => m.pool === 'otherworldly');
  const ringGen = ringMods.filter((m) => m.pool === 'genesis');
  assert.equal(ringOth.length, 2);
  assert.ok(ringOth.some((m) => m.text === 'Gain #% of Spell Damage as Extra Cold Damage' && m.affixType === 'prefix'));
  assert.ok(ringOth.some((m) => m.text === '#% increased Exposure Effect' && m.affixType === 'suffix'));
  assert.equal(ringGen.length, 2);
  const spellDmg = ringGen.find((m) => m.text === '#% increased Spell Damage');
  assert.ok(spellDmg);
  assert.equal(spellDmg.tiers.length, 2);
  assert.equal(spellDmg.poolLabel, 'Genesis Tree');

  // Verify Max ilvl tier clamping on multi-tier Genesis Tree mod (ilvl 70 drops T1 req 82 -> max 27!)
  const summary82 = computeModRollSummary(spellDmg, 82);
  const summary70 = computeModRollSummary(spellDmg, 70);
  assert.equal(summary82.vMax, 42);
  assert.equal(summary70.vMax, 27);
  assert.equal(calculateFinalWeight(summary82.vMax, 1.0), 2.381);
  assert.equal(calculateFinalWeight(summary70.vMax, 1.0), 3.704);

  // Belt: 1 Otherworldly (Archon Duration), 3 Genesis (Minion Life shared + Minion Gem Level + IncreasedEnergyShield)
  const beltOth = beltMods.filter((m) => m.pool === 'otherworldly');
  const beltGen = beltMods.filter((m) => m.pool === 'genesis');
  assert.equal(beltOth.length, 1);
  assert.equal(beltOth[0].text, '#% increased Archon Duration');
  assert.equal(beltGen.length, 3);
  assert.ok(beltGen.some((m) => m.text === 'Minions have #% increased maximum Life'));
  assert.ok(beltGen.some((m) => m.text === '+# to Level of all Minion Skills'));
  assert.ok(beltGen.some((m) => m.text === '#% increased maximum Energy Shield'));

  // Amulet: 1 Otherworldly (Phys as Extra Cold), 0 Genesis, IncreasedEnergyShield stays strictly BASE
  const amuletOth = amuletMods.filter((m) => m.pool === 'otherworldly');
  const amuletGen = amuletMods.filter((m) => m.pool === 'genesis');
  const amuletBaseEs = amuletMods.find((m) => m.text === '#% increased maximum Energy Shield');
  assert.equal(amuletOth.length, 1);
  assert.equal(amuletOth[0].text, 'Gain #% of Physical Damage as Extra Cold Damage');
  assert.equal(amuletGen.length, 0);
  assert.ok(amuletBaseEs);
  assert.equal(amuletBaseEs.pool, 'base');

  // Body Armour: zero Otherworldly / zero Genesis leakage
  assert.equal(chestMods.filter((m) => m.pool === 'otherworldly' || m.pool === 'genesis').length, 0);
});

test('v1.049: Stat matching maps Otherworldly -> desecrated.stat_* and Genesis Tree -> explicit.stat_* without (Local) hijacking', () => {
  const { db } = buildRepoeOtherworldlyGenesisFixture();
  const statIndex = buildStatLookupIndex(db.tradeStats);

  const ringMods = db.modsByCategory['accessory.ring'] ?? [];
  const othSpellCold = ringMods.find((m) => m.pool === 'otherworldly' && m.text.includes('Extra Cold'));
  const genSpellDmg = ringMods.find((m) => m.pool === 'genesis' && m.text.includes('Spell Damage'));
  assert.ok(othSpellCold && genSpellDmg);

  assert.equal(getPreferredPoolTypesForMod(othSpellCold)[0], 'desecrated');
  assert.equal(getPreferredPoolTypesForMod(genSpellDmg)[0], 'explicit');

  const resolvedOth = resolveModTradeStat(othSpellCold, statIndex, {});
  const resolvedGen = resolveModTradeStat(genSpellDmg, statIndex, {});
  assert.equal(resolvedOth.statId, 'desecrated.stat_825116955');
  assert.equal(resolvedGen.statId, 'explicit.stat_2974417149');
  assert.equal(resolvedGen.isLocal, false);
});

test('v1.049: Top-N prefix/suffix cap and Trade URL builder include Otherworldly & Genesis Tree mods accurately', () => {
  const { db } = buildRepoeOtherworldlyGenesisFixture();
  const ringMods = db.modsByCategory['accessory.ring'] ?? [];
  const baseLife = ringMods.find((m) => m.pool === 'base' && m.affixType === 'prefix')!;
  const othPre = ringMods.find((m) => m.pool === 'otherworldly' && m.affixType === 'prefix')!;
  const genPre1 = ringMods.find((m) => m.pool === 'genesis' && m.text.includes('Spell Damage'))!;
  const genPre2 = ringMods.find((m) => m.pool === 'genesis' && m.text.includes('Minions'))!;
  const othSuf = ringMods.find((m) => m.pool === 'otherworldly' && m.affixType === 'suffix')!;

  // 4 prefixes (2.0, 1.5, 1.0, 0.8) + 1 suffix (1.2), maxPrefixes=3, targetN=4 -> Top 3 prefixes (2.0+1.5+1.0=450) + 1 suffix (120) = 570
  const result = calculateWeightedSumThreshold(
    [2.0, 1.5, 1.0, 0.8, 1.2],
    {
      targetMatchedMods: 4,
      targetPerfectionPct: 80,
      manualMinOverride: '',
      isMinCleared: false,
    },
    {
      maxPrefixes: 3,
      maxSuffixes: 3,
      maxExplicitMods: 6,
      weightedItems: [
        { affixType: baseLife.affixType, multiplier: 2.0, isPseudo: false },
        { affixType: othPre.affixType, multiplier: 1.5, isPseudo: false },
        { affixType: genPre1.affixType, multiplier: 1.0, isPseudo: false },
        { affixType: genPre2.affixType, multiplier: 0.8, isPseudo: false },
        { affixType: othSuf.affixType, multiplier: 1.2, isPseudo: false },
      ],
    }
  );
  assert.equal(result.maxScoreN, 570);
  assert.equal(result.calculatedMin, 456);

  const ringCat = POE2_CATEGORIES.find((c) => c.id === 'accessory.ring')!;
  const payload = buildTradePayload({
    category: ringCat,
    weightedFilters: [
      { statId: othPre.tradeStatId!, weight: 12.5 },
      { statId: genPre1.tradeStatId!, weight: 2.381 },
    ],
    minWeightSum: 100,
    filters: {
      league: 'Standard',
      status: 'available',
      maxPrice: '',
      currency: '',
      rarity: 'nonunique',
      corrupted: 'any',
      openPrefix: false,
      openSuffix: false,
      modifiersMin: '',
      modifiersMax: '',
      minDps: '',
      minPdps: '',
      minEdps: '',
      minArmour: '',
      minEvasion: '',
      minEnergyShield: '',
      minSpirit: '',
      minSockets: '',
      maxSockets: '',
      maxReqLvl: '',
      maxReqStr: '',
      maxReqDex: '',
      maxReqInt: '',
      sort: 'weight_desc',
    },
  });
  const weightGroup = payload.query.stats.find((g) => g.type === 'weight');
  assert.ok(weightGroup);
  assert.deepEqual(
    weightGroup.filters.map((f) => f.id),
    ['desecrated.stat_825116955', 'explicit.stat_2974417149']
  );
});

test('v1.049: IN HOLISTIC and IN PSEUDO suppression cover Otherworldly & Genesis Tree mods', () => {
  const { db } = buildRepoeOtherworldlyGenesisFixture();
  const chestCat = POE2_CATEGORIES.find((c) => c.id === 'armour.chest')!;
  const chestBase = db.basesByCategory!['armour.chest']![0];

  const syntheticOthLocalEv: ModDefinition = {
    id: 'test::armour.chest::oth_local_ev',
    group: 'OthEv',
    categoryId: 'armour.chest',
    text: '#% increased Evasion Rating',
    affixType: 'prefix',
    pool: 'otherworldly',
    poolLabel: 'Otherworldly',
    isRangeMod: false,
    isLocal: true,
    tiers: [{ id: 't1', name: 'Oth', tierNumber: 1, requiredLevel: 1, values: [{ min: 30, max: 40 }] }],
  };
  const syntheticGenLocalEv: ModDefinition = {
    id: 'test::armour.chest::gen_local_ev',
    group: 'GenEv',
    categoryId: 'armour.chest',
    text: '+# to Evasion Rating',
    affixType: 'prefix',
    pool: 'genesis',
    poolLabel: 'Genesis Tree',
    isRangeMod: false,
    isLocal: true,
    tiers: [{ id: 't1', name: 'Gen', tierNumber: 1, requiredLevel: 1, values: [{ min: 100, max: 120 }] }],
  };

  const chestModsAll = [...(db.modsByCategory['armour.chest'] ?? []), syntheticOthLocalEv, syntheticGenLocalEv];
  const plan = calculateHolisticTarget({
    categoryId: chestCat.id,
    defenseSubtype: 'dex',
    selectedBaseType: chestBase.name,
    maxIlvl: 82,
    maxReqLvl: '',
    categoryBases: db.basesByCategory!['armour.chest']!,
    categoryMods: chestModsAll,
    selectedMods: [],
    modMap: new Map(chestModsAll.map((m) => [m.id, m])),
    countGroupMins: {},
    openPrefix: false,
    openSuffix: false,
    targetMatchedMods: 4,
    state: { mode: 'ev', perfectionPct: 70, prefixOverride: 'auto', asOverride: 'auto' },
    categories: POE2_CATEGORIES,
  });

  assert.ok(plan.localModIds.has(syntheticOthLocalEv.id));
  assert.ok(plan.localModIds.has(syntheticGenLocalEv.id));

  // Verify PSEUDO coverage works on Genesis Tree flat Life mod
  const genLifeMod: ModDefinition = {
    id: 'test::accessory.ring::gen_life',
    group: 'GenLife',
    categoryId: 'accessory.ring',
    text: '+# to maximum Life',
    affixType: 'prefix',
    pool: 'genesis',
    poolLabel: 'Genesis Tree',
    isRangeMod: false,
    isLocal: false,
    tiers: [{ id: 't1', name: 'Gen', tierNumber: 1, requiredLevel: 60, values: [{ min: 70, max: 90 }] }],
  };
  const pseudos = buildAllPseudoMods({
    categoryId: 'accessory.ring',
    categoryMods: [genLifeMod],
    categoryBaseItems: db.basesByCategory!['accessory.ring']!,
    tradeStats: db.tradeStats,
    maxIlvl: 82,
  });
  const totalLifePseudo = pseudos.find((p) => p.pseudoKind === 'total_max_life');
  assert.ok(totalLifePseudo);
  const cov = getActivePseudoCoverage([{ mod: totalLifePseudo, mode: 'weighted', multiplier: 1.0 }]);
  assert.equal(isModCoveredByPseudo(genLifeMod, cov.coveredDomains, cov.activeWeightedPseudoKinds), true);
});

test('v1.049: Meta-Preset aggregation, Apply projection, TSV Export/Import, aliases & disabled-scope detection work for Otherworldly & Genesis Tree', () => {
  const { db } = buildRepoeOtherworldlyGenesisFixture();

  assert.equal(
    getModMetaSection(db.modsByCategory['accessory.ring']!.find((m) => m.pool === 'otherworldly')!),
    'otherworldly'
  );
  assert.equal(
    getModMetaSection(db.modsByCategory['accessory.ring']!.find((m) => m.pool === 'genesis')!),
    'genesis'
  );

  // Full jewellery scope (Ring + Belt + Amulet)
  const fullPool = aggregateMetaModPool({
    database: db,
    gearScopeCategories: ['accessory.ring', 'accessory.belt', 'accessory.amulet'],
    defenseBases: ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int'],
    maxIlvl: 82,
    customMods: [],
    essenceExclusiveOnly: true,
  });

  assert.equal(fullPool.otherworldlyPrefixes.length, 2); // Ring Spell Extra Cold + Amulet Phys Extra Cold
  assert.equal(fullPool.otherworldlySuffixes.length, 2); // Ring Exposure + Belt Archon Duration
  assert.equal(fullPool.genesisPrefixes.length, 3); // Ring Spell Dmg + Ring/Belt Minion Life (2 slots!) + Belt ES
  assert.equal(fullPool.genesisSuffixes.length, 1); // Belt Minion Gem Level

  const sharedMinionLife = fullPool.genesisPrefixes.find((e) =>
    e.text.includes('Minions have #% increased maximum Life')
  );
  assert.ok(sharedMinionLife);
  assert.equal(sharedMinionLife.slotCount, 2);

  // Export Meta-Preset TSV and verify OTHERWORLDLY_PRE/SUF & GENESIS_PRE/SUF sections + AI Prompt Auto-Holistic text
  const exp = exportMetaPresetToTsv({
    pool: fullPool,
    selectedMods: [
      {
        poolKey: sharedMinionLife.poolKey,
        section: 'genesis',
        text: sharedMinionLife.text,
        multiplier: 1.8,
        mode: 'weighted',
      },
    ],
    scope: 'full',
    decimalSeparator: '.',
  });
  assert.ok(exp.tsvText.includes('OTHERWORLDLY_PRE\tGain #% of Spell Damage as Extra Cold Damage'));
  assert.ok(exp.tsvText.includes('OTHERWORLDLY_SUF\t#% increased Exposure Effect'));
  assert.ok(exp.tsvText.includes('GENESIS_PRE\tMinions have #% increased maximum Life\t1.8'));
  assert.ok(exp.tsvText.includes('GENESIS_SUF\t+# to Level of all Minion Skills'));

  const aiPrompt = buildMetaPresetAiPrompt(exp.tsvText, {
    gearScopeLabels: ['Ring', 'Belt', 'Amulet'],
    defenseBasesSummary: 'ALL',
    autoHolisticArmour: 'on',
    autoHolisticWeapon: 'off',
  });
  assert.ok(aiPrompt.includes('BASE/DESEC/OTHERWORLDLY/GENESIS/ESSENCE/VAAL'));

  // Verify section aliases (`OTH_PRE`, `OTH_SUF`, `GEN_PRE`, `GENESIS_TREE_SUF`)
  assert.equal(parseSectionToken('OTH_PRE').exactCode, 'OTHERWORLDLY_PRE');
  assert.equal(parseSectionToken('OTH_SUF').exactCode, 'OTHERWORLDLY_SUF');
  assert.equal(parseSectionToken('GEN_PRE').exactCode, 'GENESIS_PRE');
  assert.equal(parseSectionToken('GENESIS_TREE_SUF').exactCode, 'GENESIS_SUF');
  assert.equal(parseSectionToken('GENESIS_TREE').family, 'genesis');

  const importRes = parseMetaPresetTextImport(
    [
      'Section\tMod\tMult\tMode',
      'OTH_PRE\tGain #% of Spell Damage as Extra Cold Damage\t1.6\t',
      'GEN_PRE\t#% increased Spell Damage\t2.0\t',
      'GENESIS_TREE_SUF\t+# to Level of all Minion Skills\t2.4\t',
    ].join('\n'),
    fullPool,
    'replace',
    []
  );
  assert.equal(importRes.warnings.length, 0);
  assert.equal(importRes.nextSelectedMods.length, 3);
  assert.ok(importRes.nextSelectedMods.some((s) => s.section === 'otherworldly' && s.multiplier === 1.6));
  assert.ok(importRes.nextSelectedMods.some((s) => s.section === 'genesis' && s.multiplier === 2.0));
  assert.ok(importRes.nextSelectedMods.some((s) => s.section === 'genesis' && s.multiplier === 2.4));

  // Verify disabled-scope detection when Belt is disabled and user pastes Belt-only GENESIS_SUF
  const ringOnlyPool = aggregateMetaModPool({
    database: db,
    gearScopeCategories: ['accessory.ring'],
    defenseBases: ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int'],
    maxIlvl: 82,
    customMods: [],
    essenceExclusiveOnly: true,
  });
  const disabledPool = aggregateMetaModPool({
    database: db,
    gearScopeCategories: ['accessory.belt', 'accessory.amulet'],
    defenseBases: ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int'],
    maxIlvl: 82,
    customMods: [],
    essenceExclusiveOnly: true,
  });
  const disabledLookup = buildMetaDisabledScopeLookup(disabledPool);
  const missingBeltImport = parseMetaPresetTextImport(
    'Section\tMod\tMult\tMode\nGENESIS_SUF\t+# to Level of all Minion Skills\t2.0\t',
    ringOnlyPool,
    'replace',
    [],
    disabledLookup
  );
  assert.equal(missingBeltImport.missingScopeCategories.length, 1);
  assert.equal(missingBeltImport.missingScopeCategories[0].categoryId, 'accessory.belt');

  // Project Meta-Preset to Ring and verify Otherworldly + Genesis Tree apply cleanly
  const metaCfg = {
    ...createDefaultMetaPresetConfig(82),
    gearScopeCategories: ['accessory.ring', 'accessory.belt'],
    selectedMods: importRes.nextSelectedMods.map(({ poolKey, section, text, multiplier, mode }) => ({
      poolKey,
      section,
      text,
      multiplier,
      mode,
    })),
  };
  const proj = projectMetaPresetToSlot({
    metaConfig: metaCfg,
    targetCategoryId: 'accessory.ring',
    currentCategoryId: 'accessory.ring',
    currentDefenseSubtype: 'all',
    currentBaseType: '',
    currentHolisticTarget: { mode: 'off', perfectionPct: 60, prefixOverride: 'auto', asOverride: 'auto' },
    rareMaxIlvl: 82,
    database: db,
    customMods: [],
  });
  assert.equal(proj.selectedMods.length, 2); // Ring Spell Extra Cold (OTH) + Ring Spell Damage (GEN), Belt Minion Gem Level skipped!
  assert.ok(proj.selectedMods.some((s) => s.multiplier === 1.6));
  assert.ok(proj.selectedMods.some((s) => s.multiplier === 2.0));
});

test('v1.049: Rare/Craft Export/Import, Paste Item, Custom mode, persistence & Share Setup support Otherworldly & Genesis Tree', () => {
  const starterDb = createStarterDatabase();
  const ringCat = starterDb.categories.find((c) => c.id === 'accessory.ring')!;
  const ringMods = starterDb.modsByCategory['accessory.ring'] ?? [];

  assert.ok(ringMods.some((m) => m.pool === 'otherworldly'));
  assert.ok(ringMods.some((m) => m.pool === 'genesis'));

  // Rare / Craft Export & Import round-trip with aliases
  const rarePool = buildRarePresetExportPool({
    category: ringCat,
    baseType: '',
    defenseSubtype: 'all',
    maxIlvl: 82,
    categoryMods: ringMods,
  });
  const rareExp = exportRarePresetToTsv({
    pool: rarePool,
    selectedMods: [],
    scope: 'full',
    decimalSeparator: '.',
  });
  assert.ok(rareExp.tsvText.includes('OTHERWORLDLY_PRE\tGain #% of Spell Damage as Extra Cold Damage'));
  assert.ok(rareExp.tsvText.includes('GENESIS_PRE\t#% increased Spell Damage'));
  assert.ok(rareExp.tsvText.includes('GENESIS_SUF\t+# to Level of all Spell Skills'));

  const rareImp = parseRarePresetTextImport(
    [
      'Section\tMod\tMult\tMode',
      'OTH_PRE\tGain #% of Spell Damage as Extra Cold Damage\t1.5\tREQ:10',
      'GEN_SUF\t+# to Level of all Spell Skills\t2.2\t',
    ].join('\n'),
    rarePool,
    'replace',
    []
  );
  assert.equal(rareImp.warnings.length, 0);
  assert.equal(rareImp.nextSelectedMods.length, 2);
  assert.ok(rareImp.nextSelectedMods.some((s) => s.mode === 'req' && s.reqMin === '10' && s.multiplier === 1.5));
  assert.ok(rareImp.nextSelectedMods.some((s) => s.multiplier === 2.2));

  // Paste Item scoring on a Ring with both Otherworldly (desecrated) and Genesis Tree explicit mod
  const pastedRing = [
    'Item Class: Rings',
    'Rarity: Rare',
    'Pandemonium Loop',
    'Sapphire Ring',
    '--------',
    'Item Level: 82',
    '--------',
    '+25% to Cold Resistance (implicit)',
    '--------',
    '38% increased Spell Damage',
    '+1 to Level of all Spell Skills',
    'Gain 11% of Spell Damage as Extra Cold Damage (desecrated)',
  ].join('\n');
  const statIndex = buildStatLookupIndex(starterDb.tradeStats);
  const parsedRing = parsePoe2ItemText(pastedRing, starterDb, []);
  assert.ok(parsedRing);
  assert.equal(parsedRing.categoryId, 'accessory.ring');
  const ringModById = new Map(ringMods.map((m) => [m.id, m]));
  const resolvedSelectedMods = rareImp.nextSelectedMods
    .map((sel) => {
      const mod = ringModById.get(sel.modId);
      if (!mod) return null;
      return {
        mod,
        multiplier: sel.multiplier,
        mode: sel.mode,
        countGroup: sel.countGroup,
        required: Boolean(sel.required),
        reqMin: sel.reqMin ?? '',
        resolvedStatId: resolveModTradeStat(mod, statIndex, {}).statId,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  const thresholdCalc = calculateWeightedSumThreshold(
    resolvedSelectedMods.map((r) => r.multiplier),
    {
      targetMatchedMods: 4,
      targetPerfectionPct: 80,
      manualMinOverride: '',
      isMinCleared: false,
    }
  );
  const evalRes = evaluateItemInPreset({
    parsed: parsedRing,
    activeCategoryId: 'accessory.ring',
    activeCategoryLabel: 'Ring',
    resolvedSelectedMods,
    maxIlvl: 82,
    vmaxOverrides: {},
    thresholdCalc,
    database: starterDb,
    manualMappings: {},
  });
  assert.ok(evalRes.rows.some((r) => r.mod.pool === 'otherworldly' && r.matched));
  assert.ok(evalRes.rows.some((r) => r.mod.pool === 'genesis' && r.matched));

  // Custom mode DB search & -> Custom cloning
  const dbSearch = buildCustomDatabaseSearchIndex(starterDb);
  const hits = searchCustomDatabaseStats(dbSearch, 'extra cold spell');
  assert.ok(hits.some((h) => h.id === 'desecrated.stat_825116955'));

  const resolvedTradeByModId = new Map(
    ringMods.map((mod) => [mod.id, resolveModTradeStat(mod, statIndex, {})])
  );
  const cloned = cloneRareToCustomConfig({
    categoryId: 'accessory.ring',
    baseType: 'Sapphire Ring',
    maxIlvl: 82,
    targetMatchedMods: 4,
    targetPerfectionPct: 80,
    selectedMods: rareImp.nextSelectedMods,
    availableMods: ringMods,
    resolvedTradeByModId,
    vmaxOverrides: {},
  });
  assert.equal(cloned.rows.length, 2);
  assert.ok(cloned.rows.some((r) => r.tradeStatId === 'desecrated.stat_825116955'));
  assert.ok(cloned.rows.some((r) => r.tradeStatId === 'explicit.stat_124131830'));

  // Persistence & Share Setup round-trip for Meta-Preset with otherworldly & genesis sections
  const normalizedMeta = normalizeSavedMetaConfig({
    gearScopeCategories: ['accessory.ring'],
    defenseBases: ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int'],
    maxIlvl: 82,
    autoHolisticArmour: 'off',
    autoHolisticWeapon: 'off',
    selectedMods: [
      {
        poolKey: 'otherworldly::gain #% of spell damage as extra cold damage',
        section: 'otherworldly',
        text: 'Gain #% of Spell Damage as Extra Cold Damage',
        multiplier: 1.5,
        mode: 'weighted',
      },
      {
        poolKey: 'genesis::#% increased spell damage',
        section: 'genesis',
        text: '#% increased Spell Damage',
        multiplier: 2.0,
        mode: 'weighted',
      },
    ],
  });
  assert.ok(normalizedMeta);
  assert.equal(normalizedMeta.selectedMods.length, 2);

  const encodedHash = encodeSharedSetupToHash({
    itemMode: 'meta',
    categoryId: 'accessory.ring',
    defenseSubtype: 'all',
    maxIlvl: 82,
    selectedMods: [],
    categoryModById: ringModById,
    manualMappings: {},
    threshold: {
      targetMatchedMods: 4,
      targetPerfectionPct: 80,
      manualMinOverride: '',
      isMinCleared: false,
    },
    filters: {
      league: 'Standard',
      status: 'available',
      maxPrice: '',
      currency: '',
      rarity: 'nonunique',
      corrupted: 'any',
      openPrefix: false,
      openSuffix: false,
      modifiersMin: '',
      modifiersMax: '',
      minDps: '',
      minPdps: '',
      minEdps: '',
      minArmour: '',
      minEvasion: '',
      minEnergyShield: '',
      minSpirit: '',
      minSockets: '',
      maxSockets: '',
      maxReqLvl: '',
      maxReqStr: '',
      maxReqDex: '',
      maxReqInt: '',
      sort: 'weight_desc',
    },
    metaConfig: normalizedMeta,
  });
  const decoded = decodeSharedSetupFromHash(encodedHash);
  assert.ok(decoded);
  assert.equal(decoded.metaConfig?.selectedMods.length, 2);
  assert.equal(decoded.metaConfig?.selectedMods[0].section, 'otherworldly');
  assert.equal(decoded.metaConfig?.selectedMods[1].section, 'genesis');
});
