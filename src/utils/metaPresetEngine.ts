import {
  POE2_CATEGORIES,
  getCategoryById,
  getDefenseSubtypeShortLabel,
  isCategoryEligibleForMetaPreset,
} from '../data/categories';
import {
  BaseItemEntry,
  ConcreteDefenseSubtype,
  CustomEssenceMod,
  DefenseSubtype,
  HolisticTargetMode,
  HolisticTargetState,
  ItemCategoryGroup,
  ItemCategoryMeta,
  MetaAutoHolisticArmour,
  MetaAutoHolisticWeapon,
  MetaModMode,
  MetaPresetSection,
  ModDatabase,
  ModDefinition,
  SavedMetaPresetConfig,
  SelectedMetaModConfig,
  SelectedModConfig,
} from '../types/poe2';
import {
  DEFAULT_HOLISTIC_TARGET,
  getActiveHolisticLocalModIds,
  getDefaultActiveHolisticMode,
  getEffectiveDefenseStats,
  getHolisticKind,
  getHolisticModeLabel,
} from './holisticEngine';
import { DEFAULT_MAX_ILVL, mergeCategoryModsWithCustom } from './presetsStorage';
import {
  buildAllPseudoMods,
  getActivePseudoCoverage,
  isModCoveredByPseudo,
  isModifierCountPseudoKind,
  isRemovedMetaPseudoPoolKey,
  PSEUDO_MOD_ORDER,
} from './pseudoResistances';
import {
  StatLookupIndex,
  getOrBuildStatLookupIndex,
  normalizeStatTemplate,
  stripLocalSuffix,
} from './statMatcher';
import {
  formatNumberCompact,
  getAvailableTiers,
  getTierMaxEvaluatedValue,
  getTierMinEvaluatedValue,
  isModEligibleForDefense,
} from './weightCalculator';

export const ALL_CONCRETE_DEFENSE_BASES: ConcreteDefenseSubtype[] = [
  'str',
  'dex',
  'int',
  'str_dex',
  'str_int',
  'dex_int',
];

export const DEFAULT_META_CORE_CATEGORIES: string[] = [
  'armour.chest',
  'armour.helmet',
  'armour.gloves',
  'armour.boots',
  'accessory.amulet',
  'accessory.ring',
  'accessory.belt',
];

const VALID_CONCRETE_DEFENSE_SET = new Set<ConcreteDefenseSubtype>(ALL_CONCRETE_DEFENSE_BASES);
const VALID_META_SECTIONS = new Set<MetaPresetSection>([
  'pseudo',
  'base',
  'desecrated',
  'otherworldly',
  'genesis',
  'essence',
  'corrupted',
]);
const VALID_AUTO_WEAPON = new Set<MetaAutoHolisticWeapon>(['off', 'pdps', 'edps', 'dps']);
const PSEUDO_ORDER_MAP = new Map<string, number>(PSEUDO_MOD_ORDER.map((k, idx) => [k, idx]));

export function createDefaultMetaPresetConfig(
  maxIlvl: number = DEFAULT_MAX_ILVL
): SavedMetaPresetConfig {
  return {
    gearScopeCategories: [...DEFAULT_META_CORE_CATEGORIES],
    defenseBases: [...ALL_CONCRETE_DEFENSE_BASES],
    maxIlvl,
    autoHolisticArmour: 'off',
    autoHolisticWeapon: 'off',
    selectedMods: [],
  };
}

/**
 * Classifies a ModDefinition into one of the 7 Meta-Preset sections.
 */
export function getModMetaSection(mod: ModDefinition): MetaPresetSection {
  if (mod.isPseudo) return 'pseudo';
  if (mod.pool === 'desecrated') return 'desecrated';
  if (mod.pool === 'otherworldly') return 'otherworldly';
  if (mod.pool === 'genesis') return 'genesis';
  if (mod.pool === 'essence' || mod.isCustom) return 'essence';
  if (mod.pool === 'corrupted') return 'corrupted';
  return 'base';
}

/**
 * Strips `(local)` and normalizes template text so local vs global variants
 * (e.g. `#% increased Critical Hit Chance`) deduplicate into a single Meta-Preset row.
 */
export function normalizeMetaModDisplayText(text: string): string {
  return stripLocalSuffix(normalizeStatTemplate(text));
}

/**
 * Canonical deduplication key for Meta-Preset pool rows: `${section}::${normalizedDisplayText}`.
 */
export function buildMetaModPoolKey(section: MetaPresetSection, text: string): string {
  return `${section}::${normalizeMetaModDisplayText(text)}`;
}

/**
 * Checks whether a mod is eligible for a multi-select set of defense bases on an armour category.
 */
export function isModEligibleForDefenseBases(
  mod: ModDefinition,
  categoryHasDefenseSubtypes: boolean,
  defenseBases: ConcreteDefenseSubtype[]
): boolean {
  if (!categoryHasDefenseSubtypes) return true;
  if (!mod.defenseSubtypes || mod.defenseSubtypes.length === 0) return true;
  if (
    defenseBases.length === 0 ||
    defenseBases.length >= ALL_CONCRETE_DEFENSE_BASES.length
  ) {
    return true;
  }
  const activeSet = new Set<DefenseSubtype>(defenseBases);
  return mod.defenseSubtypes.some((sub) => sub === 'all' || activeSet.has(sub));
}

/**
 * Formats selected defense bases cleanly for UI summaries & smart preset names.
 */
export function formatDefenseBasesSummary(
  defenseBases: ConcreteDefenseSubtype[],
  separator = ' · '
): string {
  if (
    defenseBases.length === 0 ||
    defenseBases.length >= ALL_CONCRETE_DEFENSE_BASES.length
  ) {
    return 'ALL';
  }
  const ordered = ALL_CONCRETE_DEFENSE_BASES.filter((b) => defenseBases.includes(b));
  return ordered.map((b) => getDefenseSubtypeShortLabel(b) ?? b.toUpperCase()).join(separator);
}

export function isAllDefenseBasesSelected(defenseBases: ConcreteDefenseSubtype[]): boolean {
  return (
    defenseBases.length === 0 ||
    defenseBases.length >= ALL_CONCRETE_DEFENSE_BASES.length
  );
}

export { normalizeSavedMetaConfig } from './presetsStorage';

// ============================================================================
// Aggregated & Deduplicated Build Mod Pool Engine
// ============================================================================

export interface MetaSlotBreakdownEntry {
  categoryId: string;
  categoryLabel: string;
  minVal: number;
  maxVal: number;
}

export interface AggregatedMetaModEntry {
  poolKey: string;
  section: MetaPresetSection;
  text: string; // Clean display template (without trailing `(local)`)
  normalizedText: string;
  displayAffixType: 'prefix' | 'suffix' | 'implicit';
  isRangeMod: boolean;
  isHybrid: boolean;
  statTexts?: string[];
  isPseudo: boolean;
  pseudoKind?: ModDefinition['pseudoKind'];
  pseudoSubtitle?: string;
  isModifierCount?: boolean;
  isCustom: boolean;
  essenceOrigin?: 'pob2' | 'repoe';
  isExclusiveEssence: boolean;
  globalMin: number;
  globalMax: number;
  rangeDisplay: string; // e.g. "10 – 214", "avg 5.5 – 62.5", or "100 pts / count · native pseudo"
  slotCount: number;
  slotBreakdown: MetaSlotBreakdownEntry[];
}

export interface AggregatedMetaModPool {
  pseudoMods: AggregatedMetaModEntry[];
  basePrefixes: AggregatedMetaModEntry[];
  baseSuffixes: AggregatedMetaModEntry[];
  desecratedPrefixes: AggregatedMetaModEntry[];
  desecratedSuffixes: AggregatedMetaModEntry[];
  otherworldlyPrefixes: AggregatedMetaModEntry[];
  otherworldlySuffixes: AggregatedMetaModEntry[];
  genesisPrefixes: AggregatedMetaModEntry[];
  genesisSuffixes: AggregatedMetaModEntry[];
  essencePrefixes: AggregatedMetaModEntry[];
  essenceSuffixes: AggregatedMetaModEntry[];
  corruptedImplicits: AggregatedMetaModEntry[];
  allEntries: AggregatedMetaModEntry[];
  byPoolKey: Map<string, AggregatedMetaModEntry>;
  /** For each scoped categoryId, set of poolKeys present in that category (all 7 sections) */
  slotKeysByCategory: Map<string, Set<string>>;
  totalEssenceBeforeExclusiveFilter: number;
  hiddenEssenceCount: number;
}

interface RawAccumulator {
  poolKey: string;
  section: MetaPresetSection;
  text: string;
  normalizedText: string;
  prefixCount: number;
  suffixCount: number;
  implicitCount: number;
  isRangeMod: boolean;
  isHybrid: boolean;
  statTexts?: string[];
  isPseudo: boolean;
  pseudoKind?: ModDefinition['pseudoKind'];
  pseudoSubtitle?: string;
  isModifierCount?: boolean;
  isCustom: boolean;
  essenceOrigin?: 'pob2' | 'repoe';
  anyExclusiveEssence: boolean;
  globalMin: number;
  globalMax: number;
  slotByCategoryId: Map<string, MetaSlotBreakdownEntry>;
}

function getModMinMaxAtIlvl(
  mod: ModDefinition,
  maxIlvl: number
): { minVal: number; maxVal: number; hasEligibleTier: boolean } {
  if (mod.isPseudo) {
    const v = mod.pseudoMeta?.vMaxPrimary ?? mod.pseudoMeta?.vMaxEle ?? 0;
    return { minVal: v, maxVal: v, hasEligibleTier: v > 0 };
  }
  const available = getAvailableTiers(mod, maxIlvl);
  if (available.length === 0) {
    return { minVal: 0, maxVal: 0, hasEligibleTier: false };
  }
  let minVal = Infinity;
  let maxVal = -Infinity;
  for (const tier of available) {
    const tMin = getTierMinEvaluatedValue(tier, mod.isRangeMod);
    const tMax = getTierMaxEvaluatedValue(tier, mod.isRangeMod);
    if (tMin < minVal) minVal = tMin;
    if (tMax > maxVal) maxVal = tMax;
  }
  if (!Number.isFinite(minVal)) minVal = 0;
  if (!Number.isFinite(maxVal)) maxVal = 0;
  return { minVal, maxVal, hasEligibleTier: true };
}

function formatMetaRangeDisplay(
  globalMin: number,
  globalMax: number,
  isRangeMod: boolean,
  isPseudo: boolean,
  isModifierCount?: boolean
): string {
  if (isModifierCount) return '100 pts / count · native pseudo';
  if (globalMax <= 0 && globalMin <= 0) return '—';
  const minStr = formatNumberCompact(globalMin);
  const maxStr = formatNumberCompact(globalMax);
  if (isPseudo) {
    return minStr === maxStr ? `T1 ${maxStr}` : `T1 ${minStr} – ${maxStr}`;
  }
  const core = minStr === maxStr ? maxStr : `${minStr} – ${maxStr}`;
  return isRangeMod ? `avg ${core}` : core;
}

/**
 * Pure, memoizable build-wide mod pool aggregator across all scoped gear categories.
 * Strictly independent of `selectedMods` so clicking mods never recomputes the pool.
 */
export function aggregateMetaModPool(params: {
  gearScopeCategories: string[];
  defenseBases: ConcreteDefenseSubtype[];
  maxIlvl: number;
  database: ModDatabase;
  customMods: CustomEssenceMod[];
  essenceExclusiveOnly: boolean;
  statIndex?: StatLookupIndex;
}): AggregatedMetaModPool {
  const {
    gearScopeCategories,
    defenseBases,
    maxIlvl,
    database,
    customMods,
    essenceExclusiveOnly,
    statIndex: providedStatIndex,
  } = params;

  const statIndex = providedStatIndex ?? getOrBuildStatLookupIndex(database.tradeStats);
  const categories = database.categories.length > 0 ? database.categories : POE2_CATEGORIES;
  const scopeSet = new Set(gearScopeCategories);
  const orderedScopedCategories = categories.filter(
    (c) => scopeSet.has(c.id) && isCategoryEligibleForMetaPreset(c)
  );

  // Group custom mods by category once
  const customByCategory = new Map<string, CustomEssenceMod[]>();
  for (const cm of customMods) {
    const list = customByCategory.get(cm.categoryId);
    if (list) list.push(cm);
    else customByCategory.set(cm.categoryId, [cm]);
  }

  const accByKey = new Map<string, RawAccumulator>();
  const slotKeysByCategory = new Map<string, Set<string>>();

  const addModInstance = (
    cat: ItemCategoryMeta,
    mod: ModDefinition,
    categoryBaseNormSet: Set<string>
  ) => {
    const section = getModMetaSection(mod);
    const normalizedText = normalizeMetaModDisplayText(mod.text);
    if (!normalizedText) return;
    const poolKey = `${section}::${normalizedText}`;

    const { minVal, maxVal, hasEligibleTier } = getModMinMaxAtIlvl(mod, maxIlvl);
    if (!hasEligibleTier) return;

    const cleanDisplayText = mod.text.replace(/\s*\(local\)\s*$/i, '').replace(/\s+/g, ' ').trim();
    const isExclusiveHere =
      section === 'essence'
        ? Boolean(
            mod.isCustom ||
              mod.isExclusiveEssence ||
              !categoryBaseNormSet.has(normalizedText)
          )
        : false;

    let acc = accByKey.get(poolKey);
    if (!acc) {
      acc = {
        poolKey,
        section,
        text: cleanDisplayText || mod.text,
        normalizedText,
        prefixCount: 0,
        suffixCount: 0,
        implicitCount: 0,
        isRangeMod: Boolean(mod.isRangeMod),
        isHybrid: Boolean(mod.isHybrid),
        statTexts: mod.statTexts ? [...mod.statTexts] : undefined,
        isPseudo: Boolean(mod.isPseudo),
        pseudoKind: mod.pseudoKind,
        pseudoSubtitle: mod.pseudoMeta?.subtitle,
        isModifierCount: Boolean(
          mod.pseudoMeta?.isModifierCount || isModifierCountPseudoKind(mod.pseudoKind)
        ),
        isCustom: Boolean(mod.isCustom),
        essenceOrigin: mod.essenceOrigin,
        anyExclusiveEssence: isExclusiveHere,
        globalMin: minVal,
        globalMax: maxVal,
        slotByCategoryId: new Map(),
      };
      accByKey.set(poolKey, acc);
    } else {
      if (minVal < acc.globalMin) acc.globalMin = minVal;
      if (maxVal > acc.globalMax) acc.globalMax = maxVal;
      if (mod.isRangeMod) acc.isRangeMod = true;
      if (mod.isHybrid) acc.isHybrid = true;
      if (!acc.statTexts && mod.statTexts && mod.statTexts.length > 0) {
        acc.statTexts = [...mod.statTexts];
      }
      if (mod.isCustom) acc.isCustom = true;
      if (mod.essenceOrigin === 'pob2') acc.essenceOrigin = 'pob2';
      else if (!acc.essenceOrigin && mod.essenceOrigin) acc.essenceOrigin = mod.essenceOrigin;
      if (isExclusiveHere) acc.anyExclusiveEssence = true;
      // Prefer a non-fallback display text if available
      if (acc.text.length === 0 && cleanDisplayText) {
        acc.text = cleanDisplayText;
      }
    }

    if (mod.affixType === 'prefix') acc.prefixCount += 1;
    else if (mod.affixType === 'suffix') acc.suffixCount += 1;
    else acc.implicitCount += 1;

    const prevSlot = acc.slotByCategoryId.get(cat.id);
    if (!prevSlot) {
      acc.slotByCategoryId.set(cat.id, {
        categoryId: cat.id,
        categoryLabel: cat.label,
        minVal,
        maxVal,
      });
    } else {
      if (minVal < prevSlot.minVal) prevSlot.minVal = minVal;
      if (maxVal > prevSlot.maxVal) prevSlot.maxVal = maxVal;
    }

    let catKeys = slotKeysByCategory.get(cat.id);
    if (!catKeys) {
      catKeys = new Set<string>();
      slotKeysByCategory.set(cat.id, catKeys);
    }
    catKeys.add(poolKey);
  };

  for (const cat of orderedScopedCategories) {
    slotKeysByCategory.set(cat.id, new Set<string>());

    const dbMods = database.modsByCategory[cat.id] ?? [];
    const catCustom = customByCategory.get(cat.id) ?? [];
    const mergedMods = mergeCategoryModsWithCustom(dbMods, catCustom);
    const eligibleMods = mergedMods.filter((mod) =>
      isModEligibleForDefenseBases(mod, cat.hasDefenseSubtypes, defenseBases)
    );

    // Track base normalized templates in this slot for accurate exclusive-essence classification
    const categoryBaseNormSet = new Set<string>();
    for (const mod of eligibleMods) {
      if (mod.pool === 'base' && !mod.isPseudo) {
        categoryBaseNormSet.add(normalizeMetaModDisplayText(mod.text));
      }
    }

    // 1. Pseudo Mods for this category
    const categoryBases: BaseItemEntry[] = database.basesByCategory?.[cat.id] ?? [];
    const pseudoMods = buildAllPseudoMods({
      categoryId: cat.id,
      categoryMods: eligibleMods,
      categoryBaseItems: categoryBases,
      maxIlvl,
      tradeStats: database.tradeStats,
      statIndex,
    });
    for (const pMod of pseudoMods) {
      addModInstance(cat, pMod, categoryBaseNormSet);
    }

    // 2. Base / Desecrated / Essence / Vaal Implicit mods
    for (const mod of eligibleMods) {
      addModInstance(cat, mod, categoryBaseNormSet);
    }
  }

  const pseudoMods: AggregatedMetaModEntry[] = [];
  const basePrefixes: AggregatedMetaModEntry[] = [];
  const baseSuffixes: AggregatedMetaModEntry[] = [];
  const desecratedPrefixes: AggregatedMetaModEntry[] = [];
  const desecratedSuffixes: AggregatedMetaModEntry[] = [];
  const otherworldlyPrefixes: AggregatedMetaModEntry[] = [];
  const otherworldlySuffixes: AggregatedMetaModEntry[] = [];
  const genesisPrefixes: AggregatedMetaModEntry[] = [];
  const genesisSuffixes: AggregatedMetaModEntry[] = [];
  const essencePrefixes: AggregatedMetaModEntry[] = [];
  const essenceSuffixes: AggregatedMetaModEntry[] = [];
  const corruptedImplicits: AggregatedMetaModEntry[] = [];
  const allEntries: AggregatedMetaModEntry[] = [];
  const byPoolKey = new Map<string, AggregatedMetaModEntry>();

  let totalEssenceBeforeExclusiveFilter = 0;
  let hiddenEssenceCount = 0;

  for (const acc of accByKey.values()) {
    const slotBreakdown = Array.from(acc.slotByCategoryId.values()).sort(
      (a, b) => b.maxVal - a.maxVal || a.categoryLabel.localeCompare(b.categoryLabel)
    );

    // Prefix wins ties for prefix/suffix sections
    let displayAffixType: 'prefix' | 'suffix' | 'implicit';
    if (acc.section === 'corrupted') {
      displayAffixType = 'implicit';
    } else if (acc.section === 'pseudo') {
      displayAffixType = acc.prefixCount > acc.suffixCount ? 'prefix' : 'suffix';
    } else if (acc.prefixCount >= acc.suffixCount && acc.prefixCount > 0) {
      displayAffixType = 'prefix';
    } else if (acc.suffixCount > 0) {
      displayAffixType = 'suffix';
    } else {
      displayAffixType = 'prefix';
    }

    const entry: AggregatedMetaModEntry = {
      poolKey: acc.poolKey,
      section: acc.section,
      text: acc.text,
      normalizedText: acc.normalizedText,
      displayAffixType,
      isRangeMod: acc.isRangeMod,
      isHybrid: acc.isHybrid,
      statTexts: acc.statTexts,
      isPseudo: acc.isPseudo,
      pseudoKind: acc.pseudoKind,
      pseudoSubtitle: acc.pseudoSubtitle,
      isModifierCount: acc.isModifierCount,
      isCustom: acc.isCustom,
      essenceOrigin: acc.essenceOrigin,
      isExclusiveEssence: acc.anyExclusiveEssence,
      globalMin: acc.globalMin,
      globalMax: acc.globalMax,
      rangeDisplay: formatMetaRangeDisplay(
        acc.globalMin,
        acc.globalMax,
        acc.isRangeMod,
        acc.isPseudo,
        acc.isModifierCount
      ),
      slotCount: slotBreakdown.length,
      slotBreakdown,
    };

    // Always index in byPoolKey (even if hidden by essenceExclusiveOnly so selections/coverage work cleanly)
    byPoolKey.set(entry.poolKey, entry);

    if (entry.section === 'essence') {
      totalEssenceBeforeExclusiveFilter += 1;
      if (essenceExclusiveOnly && !entry.isExclusiveEssence) {
        hiddenEssenceCount += 1;
        continue;
      }
    }

    allEntries.push(entry);
    if (entry.section === 'pseudo') {
      pseudoMods.push(entry);
    } else if (entry.section === 'base') {
      if (entry.displayAffixType === 'suffix') baseSuffixes.push(entry);
      else basePrefixes.push(entry);
    } else if (entry.section === 'desecrated') {
      if (entry.displayAffixType === 'suffix') desecratedSuffixes.push(entry);
      else desecratedPrefixes.push(entry);
    } else if (entry.section === 'otherworldly') {
      if (entry.displayAffixType === 'suffix') otherworldlySuffixes.push(entry);
      else otherworldlyPrefixes.push(entry);
    } else if (entry.section === 'genesis') {
      if (entry.displayAffixType === 'suffix') genesisSuffixes.push(entry);
      else genesisPrefixes.push(entry);
    } else if (entry.section === 'essence') {
      if (entry.displayAffixType === 'suffix') essenceSuffixes.push(entry);
      else essencePrefixes.push(entry);
    } else if (entry.section === 'corrupted') {
      corruptedImplicits.push(entry);
    }
  }

  // Deterministic, scannable sorting
  pseudoMods.sort((a, b) => {
    const oa = a.pseudoKind ? (PSEUDO_ORDER_MAP.get(a.pseudoKind) ?? 99) : 99;
    const ob = b.pseudoKind ? (PSEUDO_ORDER_MAP.get(b.pseudoKind) ?? 99) : 99;
    return oa - ob || a.text.localeCompare(b.text);
  });

  const sortBySlotCountThenText = (a: AggregatedMetaModEntry, b: AggregatedMetaModEntry) => {
    if (b.slotCount !== a.slotCount) return b.slotCount - a.slotCount;
    return a.text.localeCompare(b.text);
  };

  basePrefixes.sort(sortBySlotCountThenText);
  baseSuffixes.sort(sortBySlotCountThenText);
  desecratedPrefixes.sort(sortBySlotCountThenText);
  desecratedSuffixes.sort(sortBySlotCountThenText);
  otherworldlyPrefixes.sort(sortBySlotCountThenText);
  otherworldlySuffixes.sort(sortBySlotCountThenText);
  genesisPrefixes.sort(sortBySlotCountThenText);
  genesisSuffixes.sort(sortBySlotCountThenText);
  essencePrefixes.sort(sortBySlotCountThenText);
  essenceSuffixes.sort(sortBySlotCountThenText);
  corruptedImplicits.sort(sortBySlotCountThenText);

  return {
    pseudoMods,
    basePrefixes,
    baseSuffixes,
    desecratedPrefixes,
    desecratedSuffixes,
    otherworldlyPrefixes,
    otherworldlySuffixes,
    genesisPrefixes,
    genesisSuffixes,
    essencePrefixes,
    essenceSuffixes,
    corruptedImplicits,
    allEntries,
    byPoolKey,
    slotKeysByCategory,
    totalEssenceBeforeExclusiveFilter,
    hiddenEssenceCount,
  };
}

// ============================================================================
// Fast Slot Coverage Breakdown
// ============================================================================

export interface MetaSlotCoverageItem {
  categoryId: string;
  label: string;
  group: ItemCategoryGroup;
  matchedCount: number;
  weightedCount: number;
  notCount: number;
}

export function computeMetaSlotCoverage(params: {
  gearScopeCategories: string[];
  selectedMods: SelectedMetaModConfig[];
  slotKeysByCategory: Map<string, Set<string>>;
  categories?: ItemCategoryMeta[];
}): MetaSlotCoverageItem[] {
  const { gearScopeCategories, selectedMods, slotKeysByCategory, categories = POE2_CATEGORIES } =
    params;

  const scopeSet = new Set(gearScopeCategories);
  const ordered = categories.filter((c) => scopeSet.has(c.id));

  return ordered.map((cat) => {
    const catKeys = slotKeysByCategory.get(cat.id);
    let weightedCount = 0;
    let notCount = 0;
    if (catKeys && catKeys.size > 0) {
      for (const sel of selectedMods) {
        if (!catKeys.has(sel.poolKey)) continue;
        if (sel.mode === 'not') notCount += 1;
        else weightedCount += 1;
      }
    }
    return {
      categoryId: cat.id,
      label: cat.label,
      group: cat.group,
      matchedCount: weightedCount + notCount,
      weightedCount,
      notCount,
    };
  });
}

// ============================================================================
// Explicit 1-Click Apply Projection Logic
// ============================================================================

export interface ProjectMetaPresetInput {
  metaConfig: SavedMetaPresetConfig;
  metaPresetName?: string;
  targetCategoryId: string;
  currentCategoryId: string;
  currentDefenseSubtype: DefenseSubtype;
  currentBaseType: string;
  currentHolisticTarget: HolisticTargetState;
  rareMaxIlvl: number;
  database: ModDatabase;
  customMods: CustomEssenceMod[];
  statIndex?: StatLookupIndex;
}

export interface ProjectMetaPresetResult {
  categoryId: string;
  defenseSubtype: DefenseSubtype;
  baseType: string;
  selectedMods: SelectedModConfig[];
  holisticTarget: HolisticTargetState;
  matchedWeightedCount: number;
  matchedNotCount: number;
  skippedHolisticLocalCount: number;
  skippedPseudoCoveredCount: number;
  toastMessage: string;
}

/**
 * Pure 1-click projection of a Meta-Preset onto a concrete Rare / Craft item slot:
 * 1. Smart Defense Base alignment (only overrides when target has defense subtypes & Meta-Preset uses a strict subset)
 * 2. Matches all 5 sections by `(section, normalizedDisplayText)`, ignoring Prefix/Suffix column differences
 * 3. Configures Auto-Holistic Armour / Weapon and skips overlapping local weighted mods (never skipping NOT mods)
 */
export function projectMetaPresetToSlot(
  input: ProjectMetaPresetInput
): ProjectMetaPresetResult {
  const {
    metaConfig,
    metaPresetName,
    targetCategoryId,
    currentCategoryId,
    currentDefenseSubtype,
    currentBaseType,
    currentHolisticTarget,
    rareMaxIlvl,
    database,
    customMods,
    statIndex: providedStatIndex,
  } = input;

  const categories = database.categories.length > 0 ? database.categories : POE2_CATEGORIES;
  const targetCategory =
    getCategoryById(targetCategoryId, categories) ??
    getCategoryById(currentCategoryId, categories) ??
    categories[0];

  // 1. Smart Defense Base alignment
  let nextDefenseSubtype: DefenseSubtype = 'all';
  if (targetCategory.hasDefenseSubtypes) {
    const isStrictSubset =
      metaConfig.defenseBases.length > 0 &&
      metaConfig.defenseBases.length < ALL_CONCRETE_DEFENSE_BASES.length;
    if (isStrictSubset) {
      const currentIsInSubset =
        currentDefenseSubtype !== 'all' &&
        metaConfig.defenseBases.includes(currentDefenseSubtype);
      nextDefenseSubtype = currentIsInSubset
        ? currentDefenseSubtype
        : metaConfig.defenseBases[0];
    } else {
      nextDefenseSubtype = currentDefenseSubtype;
    }
  }

  // 2. Preserve baseType only if staying on same category and compatible with nextDefenseSubtype
  let nextBaseType = '';
  if (targetCategory.id === currentCategoryId && currentBaseType.trim()) {
    const bases = database.basesByCategory?.[targetCategory.id] ?? [];
    const found = bases.find((b) => b.name === currentBaseType.trim());
    if (
      found &&
      (!targetCategory.hasDefenseSubtypes ||
        nextDefenseSubtype === 'all' ||
        found.defenseSubtype === nextDefenseSubtype)
    ) {
      nextBaseType = found.name;
    }
  }

  // 3. Gather all target category mods (eligible for nextDefenseSubtype) across all 5 sections
  const statIndex = providedStatIndex ?? getOrBuildStatLookupIndex(database.tradeStats);
  const dbMods = database.modsByCategory[targetCategory.id] ?? [];
  const catCustom = customMods.filter((cm) => cm.categoryId === targetCategory.id);
  const mergedMods = mergeCategoryModsWithCustom(dbMods, catCustom);
  const eligibleMods = mergedMods.filter((mod) =>
    isModEligibleForDefense(mod, nextDefenseSubtype)
  );
  const pseudoMods = buildAllPseudoMods({
    categoryId: targetCategory.id,
    categoryMods: eligibleMods,
    categoryBaseItems: database.basesByCategory?.[targetCategory.id] ?? [],
    maxIlvl: rareMaxIlvl,
    tradeStats: database.tradeStats,
    statIndex,
  });

  // 4. Determine Auto-Holistic configuration & active local mod IDs to avoid double-counting
  const holisticKind = getHolisticKind(targetCategory, categories);
  const preservedPct =
    currentHolisticTarget.mode !== 'off' &&
    Number.isFinite(currentHolisticTarget.perfectionPct)
      ? Math.max(0, Math.min(100, Math.round(currentHolisticTarget.perfectionPct)))
      : 60;

  let nextHolisticTarget: HolisticTargetState = {
    ...DEFAULT_HOLISTIC_TARGET,
    mode: 'off',
  };

  if (holisticKind === 'defence' && metaConfig.autoHolisticArmour === 'on') {
    const effStats = getEffectiveDefenseStats(targetCategory.id, nextDefenseSubtype);
    const nextMode: HolisticTargetMode =
      effStats.length === 2
        ? 'both'
        : effStats.length === 1
          ? effStats[0]
          : getDefaultActiveHolisticMode(targetCategory.id, nextDefenseSubtype, categories) ?? 'ar';
    nextHolisticTarget = {
      mode: nextMode,
      perfectionPct: preservedPct,
      prefixOverride: 'auto',
      asOverride: 'auto',
      excludeInflatingRunes: false,
    };
  } else if (holisticKind === 'weapon' && metaConfig.autoHolisticWeapon !== 'off') {
    nextHolisticTarget = {
      mode: metaConfig.autoHolisticWeapon,
      perfectionPct: preservedPct,
      prefixOverride: 'auto',
      asOverride: 'auto',
      excludeInflatingRunes: false,
    };
  }

  const activeLocalModIds =
    nextHolisticTarget.mode !== 'off'
      ? getActiveHolisticLocalModIds(
          eligibleMods,
          targetCategory.id,
          nextDefenseSubtype,
          nextHolisticTarget.mode,
          rareMaxIlvl,
          true,
          categories
        )
      : new Set<string>();

  // 5. Index target category mods by `${section}::${normalizedDisplayText}`
  const targetModsByPoolKey = new Map<string, ModDefinition[]>();
  const indexMod = (mod: ModDefinition) => {
    const sec = getModMetaSection(mod);
    const key = buildMetaModPoolKey(sec, mod.text);
    const list = targetModsByPoolKey.get(key);
    if (list) list.push(mod);
    else targetModsByPoolKey.set(key, [mod]);
  };
  for (const pMod of pseudoMods) indexMod(pMod);
  for (const mod of eligibleMods) indexMod(mod);

  // 6. Compute active weighted PSEUDO coverage on this target slot so plain-weighted covered sub-mods are skipped cleanly
  const projectedPseudoInputs: Array<{
    mod: ModDefinition;
    mode: MetaModMode;
    multiplier: number;
  }> = [];
  for (const sel of metaConfig.selectedMods) {
    if (isRemovedMetaPseudoPoolKey(sel.poolKey)) continue;
    if (sel.mode === 'not') continue;
    const safeMult =
      Number.isFinite(sel.multiplier) && sel.multiplier >= 0 ? sel.multiplier : 1.0;
    if (safeMult <= 0) continue;
    const matches = targetModsByPoolKey.get(sel.poolKey);
    if (!matches) continue;
    for (const mod of matches) {
      if (mod.isPseudo) {
        projectedPseudoInputs.push({ mod, mode: sel.mode, multiplier: safeMult });
      }
    }
  }
  const { coveredDomains, activeWeightedPseudoKinds } =
    getActivePseudoCoverage(projectedPseudoInputs);

  // 7. Project every selected Meta-Preset mod onto this slot
  const projectedMods: SelectedModConfig[] = [];
  const seenModIds = new Set<string>();
  let matchedWeightedCount = 0;
  let matchedNotCount = 0;
  let skippedHolisticLocalCount = 0;
  let skippedPseudoCoveredCount = 0;

  for (const sel of metaConfig.selectedMods) {
    if (isRemovedMetaPseudoPoolKey(sel.poolKey)) continue;
    const matches = targetModsByPoolKey.get(sel.poolKey);
    if (!matches || matches.length === 0) continue;

    for (const mod of matches) {
      if (seenModIds.has(mod.id)) continue;

      if (sel.mode !== 'not' && activeLocalModIds.has(mod.id)) {
        // Avoid double-counting local defence/DPS weighted mods when Auto-Holistic is active
        skippedHolisticLocalCount += 1;
        continue;
      }

      if (
        sel.mode !== 'not' &&
        isModCoveredByPseudo(mod, coveredDomains, activeWeightedPseudoKinds)
      ) {
        // Avoid double-counting sub-mods (or conflicting Str/Dex/Int pseudos) covered by active PSEUDO mods
        skippedPseudoCoveredCount += 1;
        continue;
      }

      seenModIds.add(mod.id);
      const isNot = sel.mode === 'not';
      const safeMult =
        Number.isFinite(sel.multiplier) && sel.multiplier >= 0 ? sel.multiplier : 1.0;

      projectedMods.push({
        modId: mod.id,
        multiplier: safeMult,
        mode: isNot ? 'not' : 'weighted',
        required: false,
        reqMin: '',
      });

      if (isNot) matchedNotCount += 1;
      else matchedWeightedCount += 1;
    }
  }

  // 8. Build concise non-blocking toast summary
  const sourceLabel = metaPresetName?.trim() ? `"${metaPresetName.trim()}"` : 'Meta-Preset';
  const defTag =
    targetCategory.hasDefenseSubtypes && nextDefenseSubtype !== 'all'
      ? ` (${getDefenseSubtypeShortLabel(nextDefenseSubtype)})`
      : '';
  const totalMatched = matchedWeightedCount + matchedNotCount;
  const modCountStr =
    matchedNotCount > 0 && matchedWeightedCount > 0
      ? `${matchedWeightedCount} weighted · ${matchedNotCount} NOT`
      : matchedNotCount > 0
        ? `${matchedNotCount} NOT`
        : `${totalMatched} ${totalMatched === 1 ? 'mod' : 'mods'}`;
  const holisticPart =
    nextHolisticTarget.mode !== 'off'
      ? ` · Holistic ${getHolisticModeLabel(nextHolisticTarget.mode)}`
      : '';

  const toastMessage = `Applied ${sourceLabel} to ${targetCategory.label}${defTag}: ${modCountStr}${holisticPart}`;

  return {
    categoryId: targetCategory.id,
    defenseSubtype: nextDefenseSubtype,
    baseType: nextBaseType,
    selectedMods: projectedMods,
    holisticTarget: nextHolisticTarget,
    matchedWeightedCount,
    matchedNotCount,
    skippedHolisticLocalCount,
    skippedPseudoCoveredCount,
    toastMessage,
  };
}
