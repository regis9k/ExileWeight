export type ItemCategoryGroup =
  | 'armour'
  | 'offhand'
  | 'jewellery'
  | 'jewel'
  | 'flask'
  | 'endgame'
  | 'weapon'
  | 'other';

export type DefenseSubtype =
  | 'all'
  | 'str'
  | 'dex'
  | 'int'
  | 'str_dex'
  | 'str_int'
  | 'dex_int';

export type AffixType = 'prefix' | 'suffix' | 'implicit';

export type ModPoolType =
  | 'base'
  | 'desecrated'
  | 'essence'
  | 'otherworldly'
  | 'genesis'
  | 'corrupted'
  | 'special';

export interface ItemCategoryMeta {
  id: string; // Internal & PoE 2 Trade category ID, e.g., 'armour.gloves', 'weapon.bow'
  label: string;
  group: ItemCategoryGroup;
  hasDefenseSubtypes: boolean;
  isWeapon: boolean;
  defaultTags: string[];
  /** Raw RePoE `item_class` discovered from `base_items.min.json` (e.g. "Trap", "Body Armour") */
  itemClass?: string;
  /** Resolved PoE 2 Trade API `type_filters.category.option` slug (e.g. "weapon.trap") */
  tradeCategorySlug?: string;
  /** Auto-derived from indexed base items: true if bases carry armour, evasion, or energy_shield */
  hasArmourDefense?: boolean;
  /** Auto-derived from indexed base items: true if bases carry attack damage / attack_time */
  hasWeaponDamage?: boolean;
  /** Auto-derived from indexed base items: true if bases carry spirit or equipment Spirit filter applies */
  hasSpirit?: boolean;
  /** Auto-derived from indexed base items: true if equipment supports augmentable sockets */
  hasSockets?: boolean;
  /** Whether this category has character level / attribute requirements (`req_filters`) — false for Jewels, Flasks, Charms, Tablets & Relics */
  hasRequirements?: boolean;
  /** Maximum explicit prefixes allowed on a Rare/Magic item in this category (default 3; 2 for Jewels & Tablets; 1 for Charms, Flasks & Relics) */
  maxPrefixes?: number;
  /** Maximum explicit suffixes allowed on a Rare/Magic item in this category (default 3; 2 for Jewels & Tablets; 1 for Charms, Flasks & Relics) */
  maxSuffixes?: number;
  /** Maximum total explicit modifiers allowed on a Rare/Magic item in this category (default 6; 4 for Jewels & Tablets; 2 for Charms, Flasks & Relics) */
  maxExplicitMods?: number;
  /** Whether selecting a specific Base Type strictly filters the mod pool using RePoE base tags */
  hasBaseTypeTagFiltering?: boolean;
  /** Whether this category supports gear-style PSEUDO MODS (false for Flasks, Charms, Tablets & Relics) */
  hasPseudoMods?: boolean;
  /** Whether this category is excluded from Meta-Preset Build Gear Scope (true for Flasks, Charms, Tablets & Relics) */
  excludeFromMetaPreset?: boolean;
  /** True when dynamically discovered from RePoE base_items.min.json rather than built-in static catalog */
  isDynamic?: boolean;
}

export interface TradeCategoryOption {
  id: string; // Official PoE 2 Trade category slug, e.g. 'weapon.bow', 'weapon.trap'
  text: string; // Official display label, e.g. 'Bow', 'Trap'
}

export type DatabaseSourceKey = 'repoe' | 'tradeStats' | 'tradeFilters' | 'pob2Uniques' | 'leagues';

export type DatabaseSourceTimestamps = Partial<Record<DatabaseSourceKey, string | null>>;

export interface DatabaseSourceStatus {
  status: 'updated' | 'cached' | 'failed';
  detail?: string;
  reason?: string;
}

export interface DatabaseUpdateDiff {
  modsDelta: number;
  totalMods: number;
  basesDelta: number;
  totalBases: number;
  newCategories: string[]; // Labels of newly discovered categories
  tradeStatsDelta: number;
  totalTradeStats: number;
  tradeCategoriesCount: number;
  uniquesDelta: number;
  totalUniques: number;
  leaguesRefreshed: boolean;
  sources: Record<DatabaseSourceKey, DatabaseSourceStatus>;
}

export interface DiscoveredCategoryDiagnostic {
  id: string;
  label: string;
  itemClass?: string;
  tradeCategorySlug: string;
  isDynamic: boolean;
  baseCount: number;
  modCount: number;
  hasArmourDefense: boolean;
  hasWeaponDamage: boolean;
  hasSpirit: boolean;
  hasSockets: boolean;
}

export interface ModTier {
  id: string;
  name: string;
  tierNumber: number; // 1 = highest/best tier
  requiredLevel: number;
  /**
   * Stat roll ranges for each numeric placeholder in the mod text.
   * Single-value mod: [{ min: 110, max: 139 }]
   * Range mod (e.g. Adds # to # Fire Damage): [{ min: 21, max: 29 }, { min: 37, max: 49 }]
   */
  values: Array<{ min: number; max: number }>;
  /**
   * Tags that enable this tier to spawn (used to filter by defense subtype).
   * Empty array means eligible for all bases in this category.
   */
  spawnTags?: string[];
}

export interface ModDefinition {
  id: string; // Stable key: category + modGroup + generationType + pool
  group: string;
  categoryId: string;
  text: string; // Normalized human-readable template, e.g. "+# to Maximum Life"
  affixType: AffixType;
  pool: ModPoolType;
  poolLabel?: string; // e.g., "Essence of Torment", "Desecrated", "Vaal"
  isRangeMod: boolean; // True when two values represent a min-to-max damage range
  isHybrid?: boolean; // True when mod grants 2+ distinct stats (e.g. % Phys + Accuracy)
  statTexts?: string[]; // Individual cleaned stat templates for hybrid mods
  isLocal: boolean;
  /**
   * Defense subtypes where this mod can roll. Empty or undefined means all subtypes for the category.
   */
  defenseSubtypes?: DefenseSubtype[];
  /**
   * When present on base-tag-filtered categories (e.g. Jewels), exact Base Type names
   * on which this mod has `spawn_weight > 0` in RePoE.
   */
  eligibleBaseNames?: string[];
  /**
   * Optional RePoE order-dependent `spawn_weights` preserved for Base-Type tag filtering
   * (e.g. Jewels: `str_jewel`, `dex_jewel`, `int_jewel`, `radius_jewel`, etc.).
   */
  spawnWeights?: Array<{ tag: string; weight: number }>;
  tiers: ModTier[];
  /**
   * Auto-matched official PoE 2 Trade stat ID (e.g. "explicit.stat_3299347043").
   * May be undefined if not auto-matched.
   */
  tradeStatId?: string;
  tradeStatText?: string;
  statIds?: string[]; // Raw RePoE stat IDs for diagnostics/matching
  isFallbackText?: boolean; // True when generated from raw stat IDs because stat_translations was missing
  isCustom?: boolean; // True when user-created via Add Essence / Custom Mod
  essenceOrigin?: 'pob2' | 'repoe'; // Source of auto-fetched Essence mod
  isExclusiveEssence?: boolean; // True when this Essence stat does not appear in the category's Base Mods
  isPseudo?: boolean; // True for virtual normalized Pseudo Mod rows shown in the dedicated PSEUDO MODS panel
  pseudoKind?: PseudoModKind;
  pseudoMeta?: {
    vMaxPrimary: number;
    vMaxEle: number; // Backwards-compatible alias for primary T1 cap (and Ele Res T1 cap on resistance pseudos)
    vMaxChaos?: number;
    eleSourceLabel?: string;
    chaosSourceLabel?: string;
    subtitle?: string;
    tooltip?: string;
    isLocalWeapon?: boolean;
    isModifierCount?: boolean;
    nativePseudoStatId?: string;
    nativePseudoStatText?: string;
    components?: PseudoStatComponent[];
  };
}

export type PseudoModKind =
  | 'total_ele_res'
  | 'total_fire_res'
  | 'total_cold_res'
  | 'total_lightning_res'
  | 'total_chaos_res'
  | 'total_attributes'
  | 'total_strength'
  | 'total_dexterity'
  | 'total_intelligence'
  | 'total_max_life'
  | 'total_max_mana'
  | 'total_rarity'
  | 'total_ele_attack_dmg'
  | 'total_extra_ele_dmg'
  | 'count_implicit_mods'
  | 'count_prefix_mods'
  | 'count_suffix_mods'
  | 'count_empty_prefix_mods'
  | 'count_empty_suffix_mods'
  | 'count_empty_mods';

export interface PseudoStatComponent {
  statId: string;
  primaryFactor: number; // Multiplied by w_primary (e.g. 1 flat Life, 2 Str on Effective Life, 3 All Ele Res)
  chaosFactor?: number; // Optional legacy factor
  rawReqFactor: number; // Unnormalized raw unit factor for REQ Min constraints (1, 2, 3, or 4)
}

export interface TradeStatEntry {
  id: string; // e.g., "explicit.stat_3299347043"
  text: string; // e.g., "+# to maximum Life"
  type: string; // "explicit" | "desecrated" | "pseudo" | "implicit" | "enchant" | "fractured" | ...
  ref?: string; // Original Exiled Exchange 2 `ref` metadata when imported from stats.ndjson
  repoeStatId?: string; // Exact RePoE stat ID from Exiled Exchange 2 `id` field (e.g. "local_base_physical_damage_reduction_rating")
  aliases?: string[]; // Alternate matcher strings (e.g. negated forms from Exiled Exchange 2)
  option?: {
    options: Array<{ id: number | string; text: string }>;
  };
}

export type EssenceSourceMode = 'pob2' | 'exact' | 'custom' | 'starter';

export interface Pob2UnresolvedModEntry {
  modId: string;
  essenceNames: string[];
  reason?: string;
}

export interface Pob2SkippedModEntry {
  modId: string;
  essenceName: string;
  slot: string;
  reason: string;
}

export interface Pob2EssenceDiagnostics {
  sourceUrl: string | null;
  branchUsed: string | null;
  totalEssencesParsed: number;
  totalMappingsCount: number;
  resolvedModCount: number;
  unresolvedModCount: number;
  sampleUnresolvedModIds: string[];
  unresolvedEntries?: Pob2UnresolvedModEntry[];
  skippedEntries?: Pob2SkippedModEntry[];
  unrecognizedSlotKeys: string[];
  warning?: string | null;
}

export interface BaseTypeDebugSample {
  categoryLabel: string;
  baseName: string;
  propsKeys: string[];
  implicits: string[];
  skillsGranted: string[];
  resolvedSummary: string;
}

export interface StrippedBaseDebugSample {
  id: string;
  name: string;
  releaseState: string;
  tags: string[];
  reason: string;
}

export interface StrippedBasesDiagnostics {
  count: number;
  samples: StrippedBaseDebugSample[];
}

export interface Pob2UniquesDiagnostics {
  sourceLabel: string | null;
  branchUsed: string | null;
  filesFetched: number;
  filesFailed: number;
  totalUniquesParsed: number;
  corruptedBaseTypesCount?: number;
  warning?: string | null;
}

export interface RepoeFilesDiagnostics {
  rootFilesChecked: boolean;
  totalRootFiles: number;
  matchedEssenceOrCraftingFiles: string[];
  essenceMappingFileUsed: string | null;
  pob2Essence?: Pob2EssenceDiagnostics;
  pob2Uniques?: Pob2UniquesDiagnostics;
  casterBaseSamples?: BaseTypeDebugSample[];
  strippedNonRareBases?: StrippedBasesDiagnostics;
  discoveredCategories?: DiscoveredCategoryDiagnostic[];
  tradeCategoriesCount?: number;
  tradeCategoriesSource?: string | null;
}

export interface BaseStatRange {
  min: number;
  max: number;
}

export interface BaseItemRequirements {
  level?: number;
  str?: number;
  dex?: number;
  int?: number;
}

export interface BaseItemDefences {
  armour?: BaseStatRange;
  evasion?: BaseStatRange;
  energyShield?: BaseStatRange;
  blockChance?: number; // percentage, e.g. 26
  movementPenalty?: number; // signed percentage, e.g. -5 or -3
}

export interface BaseItemWeaponStats {
  physMin?: number;
  physMax?: number;
  critChance?: number; // percentage, e.g. 6.5
  attacksPerSecond?: number; // e.g. 1.45
  range?: number; // metres, e.g. 1.5
  reloadTime?: number; // seconds, if present
}

export interface BaseItemEntry {
  name: string;
  dropLevel: number;
  defenseSubtype?: Exclude<DefenseSubtype, 'all'>;
  sortPower: number;
  summary: string;
  requirements?: BaseItemRequirements;
  defences?: BaseItemDefences;
  weapon?: BaseItemWeaponStats;
  spirit?: number;
  /** Exact RePoE tags on this base item (used for Base-Type tag filtering on Jewels, e.g. `str_jewel`, `dex_jewel`, `int_jewel`) */
  tags?: string[];
  implicitsFull?: string[];
}

export type AppItemMode = 'rare' | 'unique' | 'meta' | 'custom';

export type CustomFormulaMode = 'standard' | 'span';

export type CustomTargetN = 1 | 2 | 3 | 4 | 5 | 6 | 'all';

export type CustomModMode = 'weighted' | 'req' | 'not';

export interface CustomModRow {
  id: string;
  enabled: boolean;
  label: string;
  tradeStatId?: string;
  tradeStatType?: string;
  min: number;
  max: number;
  rawMin?: string;
  rawMax?: string;
  multiplier: number;
  rawMultiplier?: string;
  mode: CustomModMode;
  reqMin?: string;
}

export interface SavedCustomConfig {
  categoryId: string; // '' = Any Category
  itemNameOrBase: string;
  formula: CustomFormulaMode;
  targetN: CustomTargetN;
  perfectionPct: number;
  manualMinOverride?: string;
  isMinCleared?: boolean;
  rows: Array<{
    id: string;
    enabled: boolean;
    label: string;
    tradeStatId?: string;
    tradeStatType?: string;
    min: number;
    max: number;
    multiplier: number;
    mode: CustomModMode;
    reqMin?: string;
  }>;
}

export type MetaPresetSection =
  | 'pseudo'
  | 'base'
  | 'desecrated'
  | 'essence'
  | 'otherworldly'
  | 'genesis'
  | 'corrupted';

export type ConcreteDefenseSubtype = Exclude<DefenseSubtype, 'all'>;

export type MetaAutoHolisticArmour = 'off' | 'on';

export type MetaAutoHolisticWeapon = 'off' | 'pdps' | 'edps' | 'dps';

export type MetaModMode = 'weighted' | 'not';

export interface SelectedMetaModConfig {
  poolKey: string; // `${section}::${normalizedDisplayText}`
  section: MetaPresetSection;
  text: string; // Human-readable canonical template (e.g. "+# to maximum Life")
  multiplier: number; // Default 1.0
  rawMultiplier?: string;
  mode: MetaModMode; // 'weighted' | 'not'
}

export interface SavedMetaPresetConfig {
  gearScopeCategories: string[]; // Enabled category IDs (e.g. ['armour.chest', ...])
  defenseBases: ConcreteDefenseSubtype[]; // Empty or all 6 = ALL
  maxIlvl: number;
  autoHolisticArmour: MetaAutoHolisticArmour;
  autoHolisticWeapon: MetaAutoHolisticWeapon;
  selectedMods: Array<{
    poolKey: string;
    section: MetaPresetSection;
    text: string;
    multiplier: number;
    mode: MetaModMode;
  }>;
}

export type UniqueRollDirection = 'up' | 'down';

export interface UniqueStatLine {
  id: string; // Stable within a unique item, e.g. "exp::0::#% increased Evasion Rating"
  rawText: string; // Cleaned text with ranges preserved, e.g. "(200-300)% increased Evasion Rating"
  normalizedTemplate: string; // Normalized template with # placeholders, e.g. "#% increased Evasion Rating"
  section: 'implicit' | 'explicit';
  variantNumbers?: number[]; // 1-based PoB variant indices; undefined/empty = all variants
  isFixed: boolean; // True when stat has no roll range (or max <= min)
  isDualRange: boolean; // True for "Adds (a-b) to (c-d) ... Damage"
  min?: number; // Single range min, or (a + c) / 2 for dual range
  max?: number; // Single range max, or (b + d) / 2 for dual range
  rawRanges?: [[number, number], [number, number]]; // Original [[a, b], [c, d]] for dual-range display
  defaultDirection: UniqueRollDirection;
  /** True when the stat scales with item level (e.g. `Grants Skill: Level (1-20) Rend`) */
  ilvlScaled?: boolean;
  /** Optional authoritative Trade Stat ID (e.g. from PoB2 `ModVeiled.lua` `tradeHashes`) */
  preferredTradeStatId?: string;
  /** True for single-value rollable mods in a Variable-Mod-Pool Unique (e.g. `+1% to all Maximum Elemental Resistances`) */
  isPoolSingleValue?: boolean;
}

export interface UniqueItemRecord {
  id: string; // Stable slug, e.g. "horror's flight::spined bracers"
  name: string;
  baseType: string;
  baseTypeByVariant?: Record<number, string>; // 1-based variant index -> clean base type name
  categoryId: string; // Matched ExileWeight categoryId (e.g. 'armour.gloves', 'jewel.standard', 'jewel.timelost') or 'other.charm' / 'other.flask'
  categoryLabel: string; // Human-readable label, e.g. 'Gloves', 'Body Armour', 'Jewel'
  sourceFile: string; // e.g. 'gloves.lua'
  variants: string[]; // Variant labels from "Variant:" lines (empty if single variant)
  defaultVariant: number; // 1-based "Current" variant if present, else latest/highest variant (1 when no variants)
  /** True for variable-pool Uniques (e.g. Heart of the Well) that roll up to `maxRolledMods` from a large pool */
  variableModPool?: boolean;
  /** Maximum number of explicit modifiers that can roll simultaneously on a variable-pool Unique (e.g. 4) */
  maxRolledMods?: number;
  lines: UniqueStatLine[]; // All parsed implicit & explicit lines (filterable by variant)
}

export interface SelectedUniqueStatConfig {
  statLineId: string;
  multiplier: number; // Default 1.0 (0 allowed with REQ)
  rawMultiplier?: string;
  direction: UniqueRollDirection;
  required?: boolean;
  excluded?: boolean; // Supported for Variable-Mod-Pool Uniques (emits Trade `not` filter)
  reqValue?: string; // Optional numeric threshold string ('' = Any; min for 'up', max for 'down')
}

export interface SavedUniqueConfig {
  uniqueId: string;
  uniqueName: string;
  baseType: string;
  variant: number; // 1-based variant index
  selectedStats: Array<{
    statLineId: string;
    multiplier: number;
    direction: UniqueRollDirection;
    required?: boolean;
    excluded?: boolean;
    reqValue?: string;
  }>;
  vaalMods?: Array<{
    modId: string;
    multiplier: number;
    mode?: ModConstraintMode;
    countGroup?: number;
    required?: boolean;
    reqMin?: string;
  }>;
  vaalCountGroupMins?: CountGroupMins;
  /** Target matched mods (1..maxRolledMods) for Variable-Mod-Pool Uniques */
  targetMatchedMods?: number;
  perfectionPct: number; // 0..100
  manualMinOverride?: string;
  isMinCleared?: boolean;
}

export interface ModDatabase {
  version: number;
  source: 'starter' | 'repoe';
  updatedAt: string | null; // ISO string or null for starter
  repoeBaseUrl?: string;
  tradeStatsSource?: string;
  essenceSource?: EssenceSourceMode;
  repoeDiagnostics?: RepoeFilesDiagnostics;
  categories: ItemCategoryMeta[];
  modsByCategory: Record<string, ModDefinition[]>;
  basesByCategory?: Record<string, BaseItemEntry[]>;
  uniques?: UniqueItemRecord[];
  tradeStats: TradeStatEntry[];
  /** Live PoE 2 Trade `type_filters.category` options cached from `/api/trade2/data/filters` */
  tradeCategories?: TradeCategoryOption[];
  /** Per-source ISO timestamps for partial-failure resilience & launch-day diagnostics */
  sourceTimestamps?: DatabaseSourceTimestamps;
  emptyPrefixStatId?: string;
  emptySuffixStatId?: string;
}

export type ModConstraintMode = 'weighted' | 'req' | 'not' | 'count';

export type CountGroupMins = Record<number, number>;

export interface SelectedModConfig {
  modId: string;
  multiplier: number; // Default 1.0 (0 allowed with REQ/COUNT for filter-only mode)
  rawMultiplier?: string; // Preserves user typing like "1." or "0.5" or "0"
  mode?: ModConstraintMode; // Default 'weighted' (migrated from legacy `required: true` -> 'req')
  countGroup?: number; // 1..6 when mode === 'count'
  required?: boolean; // Legacy boolean mirror (`mode === 'req'`) for backwards compatibility
  reqMin?: string; // Optional numeric minimum roll string ('' = any roll; used by REQ and COUNT N)
}

export type ListingStatusOption = 'available' | 'securable' | 'onlineleague' | 'online' | 'any';
export type CurrencyOption = '' | 'exalted' | 'divine' | 'chaos' | 'alch' | 'regal';
export type ItemRarityOption = 'any' | 'nonunique' | 'rare' | 'magic' | 'normal' | 'unique';
export type CorruptedOption = 'any' | 'false' | 'true';
export type SortOption =
  | 'weight_desc'
  | 'price_asc'
  | 'ar_desc'
  | 'ev_desc'
  | 'es_desc'
  | 'pdps_desc'
  | 'edps_desc'
  | 'dps_desc';

export type HolisticTargetMode = 'off' | 'ar' | 'ev' | 'es' | 'both' | 'pdps' | 'edps' | 'dps';
export type HolisticPrefixOverride = 'auto' | 3 | 2 | 1;
export type HolisticAsOverride = 'auto' | 'on' | 'off';

export interface HolisticTargetState {
  mode: HolisticTargetMode;
  perfectionPct: number; // 0..100, default 70
  prefixOverride: HolisticPrefixOverride;
  asOverride: HolisticAsOverride;
  excludeInflatingRunes?: boolean; // default false: opt-in to exclude inflating rune.stat_* via Trade NOT
}

export type ParetoStepPct = 5 | 10 | 15;

export interface ParetoSweepState {
  enabled: boolean;
  hybridTargetPct: number; // 10..95, default 50
  holisticWeightPct: number; // 0..100 (step 5), default 50
  stepPct: ParetoStepPct; // 5 | 10 | 15, default 10
  floorPct: number; // 0..70, default 30
}

export interface QuickTradeFilters {
  league: string;
  status: ListingStatusOption;
  maxPrice: string; // Numeric string or ''
  currency: CurrencyOption;
  rarity: ItemRarityOption;
  corrupted: CorruptedOption;
  openPrefix: boolean;
  openSuffix: boolean;
  modifiersMin: string;
  modifiersMax: string;
  minDps: string;
  minPdps: string;
  minEdps: string;
  minArmour: string;
  minEvasion: string;
  minEnergyShield: string;
  minSpirit: string;
  minSockets: string;
  maxSockets: string;
  maxReqLvl: string;
  maxReqStr: string;
  maxReqDex: string;
  maxReqInt: string;
  waystoneTierMin?: string;
  waystoneTierMax?: string;
  waystoneDropChanceMin?: string;
  waystonePackSizeMin?: string;
  waystoneItemRarityMin?: string;
  waystoneRareMonstersMin?: string;
  waystoneMagicMonstersMin?: string;
  waystoneRevivesMin?: string;
  sort: SortOption;
}

export interface ThresholdSettings {
  targetMatchedMods: number; // 1..6, default 4
  targetPerfectionPct: number; // default 85
  manualMinOverride: string; // '' means use calculated or cleared; explicit override string
  isMinCleared: boolean; // When true, omits value.min from Trade payload
  /** Optional signed Min Score cutoff for Waystone signed scoring ('' = Any / sort-only) */
  waystoneMinScore?: string;
}

export type FolderColorId =
  | 'slate'
  | 'gold'
  | 'crimson'
  | 'emerald'
  | 'sapphire'
  | 'violet'
  | 'cyan'
  | 'amber';

export type FolderIconId =
  | 'folder'
  | 'sword'
  | 'shield'
  | 'crown'
  | 'flame'
  | 'gem'
  | 'sparkles'
  | 'hammer'
  | 'coins'
  | 'skull'
  | 'star'
  | 'compass'
  | 'target'
  | 'zap'
  | 'scroll'
  | 'bookmark';

export interface PresetFolder {
  id: string;
  name: string;
  parentId: string | null;
  order: number;
  icon?: FolderIconId;
  color?: FolderColorId;
  isExpanded: boolean;
  createdAt: string;
}

export interface PinnedEquippedItem {
  rawText: string;
  pinnedAt: number;
}

export interface SavedPreset {
  id: string;
  name: string;
  note?: string;
  folderId: string | null; // null = Unfiled / Root
  order?: number;
  createdAt: string;
  updatedAt: string;
  categoryId: string;
  defenseSubtype: DefenseSubtype;
  baseType?: string;
  maxIlvl: number;
  selectedMods: Array<{
    modId: string;
    multiplier: number;
    mode?: ModConstraintMode;
    countGroup?: number;
    required?: boolean;
    reqMin?: string;
  }>;
  countGroupMins?: CountGroupMins;
  threshold: ThresholdSettings;
  filters: QuickTradeFilters;
  holisticTarget?: HolisticTargetState;
  paretoSweep?: ParetoSweepState;
  presetType?: 'rare' | 'unique' | 'meta' | 'custom';
  itemMode?: AppItemMode;
  uniqueConfig?: SavedUniqueConfig;
  metaConfig?: SavedMetaPresetConfig;
  customConfig?: SavedCustomConfig;
  pinnedItem?: PinnedEquippedItem;
  tradeUrl: string;
}

export type ManualStatMappings = Record<string, { statId: string; statText: string }>;

export interface CustomEssenceMod {
  id: string;
  categoryId: string;
  tradeStatId: string;
  tradeStatText: string;
  affixType: 'prefix' | 'suffix';
  isRangeMod: boolean;
  maxRoll: number;
  rangeMin?: number;
  rangeMax?: number;
  label?: string;
  createdAt: string;
}

export type VmaxOverrides = Record<string, number>;

export type CategorySlugOverrides = Record<string, string>;

export type ResistElementKey = 'fire' | 'cold' | 'lightning' | 'chaos';

export interface ResistValues {
  fire: number;
  cold: number;
  lightning: number;
  chaos: number;
}

export type ResistTunerInputMode = 'sheet' | 'manual';

export interface ResistTunerProfile {
  caps: ResistValues;
  sheetResists: ResistValues;
  manualWithoutSlot: ResistValues;
  inputMode: ResistTunerInputMode;
  subtractPinnedRunes: boolean;
  baseResMult: number;
}

export interface BackupPayload {
  schemaVersion: number;
  exportedAt: string;
  folders: PresetFolder[];
  presets: SavedPreset[];
  manualMappings: ManualStatMappings;
  customMods?: CustomEssenceMod[];
  vmaxOverrides?: VmaxOverrides;
  categorySlugOverrides?: CategorySlugOverrides;
  resistTunerProfile?: ResistTunerProfile;
}

export interface TradeWeightFilter {
  id: string;
  value: {
    weight: number;
  };
}

export interface TradeStatGroup {
  type: 'weight' | 'and' | 'not' | 'count';
  value?: {
    min?: number;
  };
  filters: Array<{
    id: string;
    value?: {
      weight?: number;
      min?: number;
      max?: number;
    };
  }>;
}

export interface Poe2TradePayload {
  query: {
    status: {
      option: ListingStatusOption;
    };
    name?: string;
    type?: string;
    stats: TradeStatGroup[];
    filters: {
      type_filters: {
        filters: {
          category?: {
            option: string;
          };
          rarity?: {
            option: Exclude<ItemRarityOption, 'any'>;
          };
        };
      };
      trade_filters?: {
        filters: {
          price?: {
            max: number;
            option?: Exclude<CurrencyOption, ''>;
          };
        };
      };
      misc_filters?: {
        filters: {
          corrupted?: {
            option: 'true' | 'false';
          };
        };
      };
      equipment_filters?: {
        filters: {
          dps?: { min?: number; max?: number };
          pdps?: { min?: number; max?: number };
          edps?: { min?: number; max?: number };
          ar?: { min?: number; max?: number };
          ev?: { min?: number; max?: number };
          es?: { min?: number; max?: number };
          spirit?: { min: number };
          rune_sockets?: { min?: number; max?: number };
        };
      };
      req_filters?: {
        filters: {
          lvl?: { max: number };
          str?: { max: number };
          dex?: { max: number };
          int?: { max: number };
        };
      };
      map_filters?: {
        filters: {
          map_tier?: { min?: number; max?: number };
          map_bonus?: { min?: number; max?: number };
          map_packsize?: { min?: number; max?: number };
          map_iir?: { min?: number; max?: number };
          map_rare_monsters?: { min?: number; max?: number };
          map_magic_monsters?: { min?: number; max?: number };
          map_revives?: { min?: number; max?: number };
        };
      };
    };
  };
  sort:
    | { 'statgroup.0': 'desc' }
    | { price: 'asc' }
    | { ar: 'desc' }
    | { ev: 'desc' }
    | { es: 'desc' }
    | { pdps: 'desc' }
    | { edps: 'desc' }
    | { dps: 'desc' };
}
