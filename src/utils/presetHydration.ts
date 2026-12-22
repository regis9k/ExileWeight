import { POE2_CATEGORIES, isCategoryEligibleForMetaPreset } from '../data/categories';
import {
  CustomEssenceMod,
  DatabaseUpdateDiff,
  DefenseSubtype,
  ModDatabase,
  SavedMetaPresetConfig,
  SavedUniqueConfig,
  SelectedModConfig,
  UniqueItemRecord,
} from '../types/poe2';
import { aggregateMetaModPool, DEFAULT_META_CORE_CATEGORIES } from './metaPresetEngine';
import { mergeCategoryModsWithCustom } from './presetsStorage';
import { buildAllPseudoMods, isRemovedPseudoModId } from './pseudoResistances';
import { isNormalRareDroppableBase } from './repoeParser';
import { getOrBuildStatLookupIndex } from './statMatcher';
import { getActiveUniqueLines } from './uniqueParser';

export interface RarePresetHydrationResult {
  categoryId: string;
  defenseSubtype: DefenseSubtype;
  baseType: string;
  selectedMods: SelectedModConfig[];
  skippedModCount: number;
  baseReset: boolean;
  previousBaseType: string | null;
  categoryFallback: boolean;
  warningMessage: string | null;
}

/**
 * Safely hydrates a Rare / Craft preset or shared link against the active `ModDatabase`:
 * - Falls back missing `categoryId` safely without crashing.
 * - Resets `baseType` to `''` (`Any Base`) if that base was removed or renamed in a patch.
 * - Silently prunes any `selectedMods` whose `modId` no longer exists in the category's pool
 *   (including base, desecrated, essence, Vaal implicits, custom mods, and active pseudo mods).
 * - Returns a concise non-blocking warning message when `>= 1` legacy entry was skipped/reset.
 */
export function hydrateRarePresetAgainstDb(params: {
  presetName?: string;
  categoryId: string;
  defenseSubtype: DefenseSubtype;
  baseType: string;
  maxIlvl: number;
  selectedMods: SelectedModConfig[];
  database: ModDatabase;
  customMods: CustomEssenceMod[];
}): RarePresetHydrationResult {
  const {
    presetName,
    categoryId: rawCategoryId,
    defenseSubtype: rawDefenseSubtype,
    baseType: rawBaseType,
    maxIlvl,
    selectedMods,
    database,
    customMods,
  } = params;

  const categories = database.categories.length > 0 ? database.categories : POE2_CATEGORIES;
  const legacyCategoryAliasMap: Record<string, string> = {
    'other.jewel': 'jewel.standard',
    'other.charm': 'flask.charm',
    'other.tablet': 'map.tablet',
    'other.relic': 'sanctum.relic',
  };
  const normalizedCategoryId = legacyCategoryAliasMap[rawCategoryId] ?? rawCategoryId;
  const matchedCat = categories.find((c) => c.id === normalizedCategoryId);
  const categoryFallback = !matchedCat;
  const resolvedCat = matchedCat ?? categories[0] ?? POE2_CATEGORIES[0];
  const resolvedCategoryId = resolvedCat.id;
  const resolvedDefenseSubtype: DefenseSubtype = resolvedCat.hasDefenseSubtypes
    ? rawDefenseSubtype
    : 'all';

  // Validate baseType against indexed droppable bases (only when bases exist for this category)
  const trimmedBase = (rawBaseType ?? '').trim();
  const droppableBases = (database.basesByCategory?.[resolvedCategoryId] ?? []).filter((b) =>
    isNormalRareDroppableBase(b)
  );
  let resolvedBaseType = trimmedBase;
  let baseReset = false;
  let previousBaseType: string | null = null;
  if (trimmedBase && droppableBases.length > 0) {
    const exactMatch = droppableBases.find(
      (b) => b.name.toLowerCase() === trimmedBase.toLowerCase()
    );
    if (exactMatch) {
      resolvedBaseType = exactMatch.name;
    } else {
      resolvedBaseType = '';
      baseReset = true;
      previousBaseType = trimmedBase;
    }
  }

  // Build valid mod ID set for this category (merged DB + custom + active pseudos)
  const dbMods = database.modsByCategory?.[resolvedCategoryId] ?? [];
  const catCustom = customMods.filter((cm) => cm.categoryId === resolvedCategoryId);
  const mergedMods = mergeCategoryModsWithCustom(dbMods, catCustom);
  const statIndex = getOrBuildStatLookupIndex(database.tradeStats);
  const pseudoMods = buildAllPseudoMods({
    categoryId: resolvedCategoryId,
    categoryMods: mergedMods,
    categoryBaseItems: database.basesByCategory?.[resolvedCategoryId] ?? [],
    maxIlvl,
    tradeStats: database.tradeStats,
    statIndex,
  });

  const validModIds = new Set<string>();
  for (const mod of mergedMods) validModIds.add(mod.id);
  for (const pMod of pseudoMods) validModIds.add(pMod.id);

  // Only prune against DB when DB actually has mods for this category (avoid pruning on empty/unhydrated starter slots)
  let hydratedMods: SelectedModConfig[];
  let skippedModCount = 0;

  if (mergedMods.length > 0 || pseudoMods.length > 0) {
    hydratedMods = [];
    for (const sel of selectedMods) {
      if (isRemovedPseudoModId(sel.modId)) {
        // Silently strip deprecated pre-v1.026 pseudos without counting as a patch-breakage warning
        continue;
      }
      if (validModIds.has(sel.modId)) {
        hydratedMods.push(sel);
      } else {
        skippedModCount += 1;
      }
    }
  } else {
    hydratedMods = selectedMods.filter((sel) => !isRemovedPseudoModId(sel.modId));
  }

  const warningParts: string[] = [];
  if (categoryFallback) {
    warningParts.push(`category "${rawCategoryId}" replaced with ${resolvedCat.label}`);
  }
  if (baseReset && previousBaseType) {
    warningParts.push(`base "${previousBaseType}" reset to Any Base`);
  }
  if (skippedModCount > 0) {
    warningParts.push(
      `skipped ${skippedModCount} legacy ${skippedModCount === 1 ? 'mod' : 'mods'} not in current DB`
    );
  }

  const label = presetName?.trim() ? `Preset "${presetName.trim()}"` : 'Loaded setup';
  const warningMessage =
    warningParts.length > 0 ? `${label} updated for current patch: ${warningParts.join(' · ')}.` : null;

  return {
    categoryId: resolvedCategoryId,
    defenseSubtype: resolvedDefenseSubtype,
    baseType: resolvedBaseType,
    selectedMods: hydratedMods,
    skippedModCount,
    baseReset,
    previousBaseType,
    categoryFallback,
    warningMessage,
  };
}

export interface UniquePresetHydrationResult {
  unique: UniqueItemRecord | null;
  config: SavedUniqueConfig;
  uniqueMissing: boolean;
  skippedStatCount: number;
  skippedVaalCount: number;
  warningMessage: string | null;
}

/**
 * Safely hydrates a Unique preset or shared Unique link against the active `ModDatabase`:
 * - Resolves by `uniqueId` or case-insensitive `uniqueName`.
 * - Clamps `variant` within bounds and prunes removed stat lines / removed Vaal implicit IDs.
 */
export function hydrateUniquePresetAgainstDb(params: {
  presetName?: string;
  uniqueConfig: SavedUniqueConfig;
  database: ModDatabase;
}): UniquePresetHydrationResult {
  const { presetName, uniqueConfig, database } = params;
  const uniques = database.uniques ?? [];
  const targetId = uniqueConfig.uniqueId.trim().toLowerCase();
  const targetName = uniqueConfig.uniqueName.trim().toLowerCase();

  const found =
    uniques.find((u) => u.id.toLowerCase() === targetId) ??
    uniques.find((u) => u.name.toLowerCase() === targetName) ??
    null;

  const label = presetName?.trim() ? `Unique preset "${presetName.trim()}"` : 'Unique setup';

  if (!found) {
    return {
      unique: null,
      config: uniqueConfig,
      uniqueMissing: true,
      skippedStatCount: 0,
      skippedVaalCount: 0,
      warningMessage:
        uniques.length > 0
          ? `${label}: "${uniqueConfig.uniqueName || uniqueConfig.uniqueId}" was not found in the updated database.`
          : null,
    };
  }

  const safeVariant =
    found.variants.length > 0
      ? Math.max(1, Math.min(found.variants.length, uniqueConfig.variant || found.defaultVariant))
      : 1;
  const { rollableImplicits, rollableExplicits } = getActiveUniqueLines(found, safeVariant);
  const allRollable = [...rollableImplicits, ...rollableExplicits];
  const validStatIds = new Set<string>(allRollable.map((l) => l.id));
  const statIdBySectionTemplate = new Map<string, string>();
  for (const line of allRollable) {
    const key = `${line.section === 'implicit' ? 'imp' : 'exp'}::${line.normalizedTemplate.trim().toLowerCase()}`;
    statIdBySectionTemplate.set(key, line.id);
  }

  const hydratedStats: SavedUniqueConfig['selectedStats'] = [];
  const seenHydratedIds = new Set<string>();
  let skippedStatCount = 0;
  for (const st of uniqueConfig.selectedStats) {
    if (validStatIds.has(st.statLineId)) {
      if (!seenHydratedIds.has(st.statLineId)) {
        seenHydratedIds.add(st.statLineId);
        hydratedStats.push(st);
      }
      continue;
    }
    // Fallback when line ordinal shifted after legacy `{version:...}` removal (e.g. `exp::3::+# to stun threshold` -> `exp::1::+# to stun threshold`)
    const parts = st.statLineId.split('::');
    const fallbackKey =
      parts.length >= 3 ? `${parts[0]}::${parts.slice(2).join('::').trim().toLowerCase()}` : '';
    const remappedId = fallbackKey ? statIdBySectionTemplate.get(fallbackKey) : undefined;
    if (remappedId) {
      if (!seenHydratedIds.has(remappedId)) {
        seenHydratedIds.add(remappedId);
        hydratedStats.push({ ...st, statLineId: remappedId });
      }
    } else {
      skippedStatCount += 1;
    }
  }

  const categoryMods = database.modsByCategory?.[found.categoryId] ?? [];
  const validVaalIds = new Set<string>(
    categoryMods.filter((m) => m.pool === 'corrupted').map((m) => m.id)
  );
  let hydratedVaal = uniqueConfig.vaalMods ?? [];
  let skippedVaalCount = 0;
  if (hydratedVaal.length > 0 && validVaalIds.size > 0) {
    const nextVaal: NonNullable<SavedUniqueConfig['vaalMods']> = [];
    for (const vm of hydratedVaal) {
      if (validVaalIds.has(vm.modId)) {
        nextVaal.push(vm);
      } else {
        skippedVaalCount += 1;
      }
    }
    hydratedVaal = nextVaal;
  }

  const warningParts: string[] = [];
  if (skippedStatCount > 0) {
    warningParts.push(
      `skipped ${skippedStatCount} legacy ${skippedStatCount === 1 ? 'roll line' : 'roll lines'}`
    );
  }
  if (skippedVaalCount > 0) {
    warningParts.push(
      `skipped ${skippedVaalCount} legacy Vaal ${skippedVaalCount === 1 ? 'implicit' : 'implicits'}`
    );
  }

  return {
    unique: found,
    config: {
      ...uniqueConfig,
      uniqueId: found.id,
      uniqueName: found.name,
      baseType: found.baseType,
      variant: safeVariant,
      selectedStats: hydratedStats,
      vaalMods: hydratedVaal,
    },
    uniqueMissing: false,
    skippedStatCount,
    skippedVaalCount,
    warningMessage:
      warningParts.length > 0
        ? `${label} updated for current patch: ${warningParts.join(' · ')}.`
        : null,
  };
}

export interface MetaPresetHydrationResult {
  config: SavedMetaPresetConfig;
  skippedCategoryCount: number;
  skippedModCount: number;
  warningMessage: string | null;
}

/**
 * Safely hydrates a Meta-Preset (Build Mod Pool) against the active `ModDatabase`:
 * - Keeps valid scoped categories present in `database.categories` (falling back safely if empty).
 * - Prunes any `selectedMods` whose `poolKey` no longer exists in the build's aggregated pool.
 */
export function hydrateMetaPresetAgainstDb(params: {
  presetName?: string;
  metaConfig: SavedMetaPresetConfig;
  database: ModDatabase;
  customMods: CustomEssenceMod[];
}): MetaPresetHydrationResult {
  const { presetName, metaConfig, database, customMods } = params;
  const categories = (database.categories.length > 0 ? database.categories : POE2_CATEGORIES).filter(
    (c) => isCategoryEligibleForMetaPreset(c)
  );
  const validCatIds = new Set(categories.map((c) => c.id));

  const keptCategories = metaConfig.gearScopeCategories.filter(
    (id) => validCatIds.has(id) && isCategoryEligibleForMetaPreset(id, categories)
  );
  const skippedCategoryCount = metaConfig.gearScopeCategories.length - keptCategories.length;
  const resolvedCategories =
    keptCategories.length > 0
      ? keptCategories
      : DEFAULT_META_CORE_CATEGORIES.filter((id) => validCatIds.has(id)).length > 0
        ? DEFAULT_META_CORE_CATEGORIES.filter((id) => validCatIds.has(id))
        : categories.slice(0, 5).map((c) => c.id);

  // Aggregate full pool (including non-exclusive essences) so we don't drop valid essence mods
  const pool = aggregateMetaModPool({
    gearScopeCategories: resolvedCategories,
    defenseBases: metaConfig.defenseBases,
    maxIlvl: metaConfig.maxIlvl,
    database,
    customMods,
    essenceExclusiveOnly: false,
  });

  let hydratedMods = metaConfig.selectedMods;
  let skippedModCount = 0;
  if (pool.byPoolKey.size > 0) {
    hydratedMods = [];
    for (const sel of metaConfig.selectedMods) {
      if (pool.byPoolKey.has(sel.poolKey)) {
        hydratedMods.push(sel);
      } else {
        skippedModCount += 1;
      }
    }
  }

  const warningParts: string[] = [];
  if (skippedCategoryCount > 0) {
    warningParts.push(
      `skipped ${skippedCategoryCount} unavailable ${skippedCategoryCount === 1 ? 'slot' : 'slots'}`
    );
  }
  if (skippedModCount > 0) {
    warningParts.push(
      `skipped ${skippedModCount} legacy ${skippedModCount === 1 ? 'mod' : 'mods'} not in current DB`
    );
  }

  const label = presetName?.trim() ? `Meta-Preset "${presetName.trim()}"` : 'Meta-Preset';

  return {
    config: {
      ...metaConfig,
      gearScopeCategories: resolvedCategories,
      selectedMods: hydratedMods,
    },
    skippedCategoryCount,
    skippedModCount,
    warningMessage:
      warningParts.length > 0
        ? `${label} updated for current patch: ${warningParts.join(' · ')}.`
        : null,
  };
}

/**
 * Formats a concise, scannable launch-day diff summary for the post-update toast/banner.
 */
export function formatDatabaseUpdateDiffSummary(diff: DatabaseUpdateDiff): {
  headline: string;
  cachedNotes: string[];
  hasCachedFallbacks: boolean;
} {
  const fmtDelta = (delta: number, total: number, singular: string, plural: string): string => {
    const unit = Math.abs(delta) === 1 ? singular : plural;
    if (delta > 0) return `+${delta.toLocaleString()} ${unit}`;
    if (delta < 0) return `${delta.toLocaleString()} ${unit}`;
    return `${total.toLocaleString()} ${plural}`;
  };

  const parts: string[] = [];
  if (diff.sources.repoe.status === 'updated') {
    parts.push(fmtDelta(diff.modsDelta, diff.totalMods, 'mod', 'mods'));
    parts.push(fmtDelta(diff.basesDelta, diff.totalBases, 'base', 'bases'));
  }
  if (diff.newCategories.length > 0) {
    const preview = diff.newCategories.slice(0, 3).join(', ');
    const more = diff.newCategories.length > 3 ? ` +${diff.newCategories.length - 3}` : '';
    parts.push(`New: ${preview}${more}`);
  }
  if (diff.sources.pob2Uniques.status === 'updated') {
    parts.push(fmtDelta(diff.uniquesDelta, diff.totalUniques, 'unique', 'uniques'));
  }
  if (diff.sources.tradeStats.status === 'updated' && diff.tradeStatsDelta !== 0) {
    parts.push(fmtDelta(diff.tradeStatsDelta, diff.totalTradeStats, 'trade stat', 'trade stats'));
  }
  if (diff.sources.tradeFilters.status === 'updated' && diff.tradeCategoriesCount > 0) {
    parts.push(`${diff.tradeCategoriesCount} live slugs`);
  }

  const cachedNotes: string[] = [];
  if (diff.sources.repoe.status === 'cached') cachedNotes.push('RePoE kept from cache');
  if (diff.sources.tradeStats.status === 'cached') cachedNotes.push('Trade Stats kept from cache');
  if (diff.sources.pob2Uniques.status === 'cached') cachedNotes.push('PoB2 Uniques kept from cache');
  if (diff.sources.leagues.status === 'cached') cachedNotes.push('Leagues kept from cache');

  const headline =
    parts.length > 0
      ? `Database updated: ${parts.join(' · ')}`
      : 'Database checked — existing cached data preserved';

  return {
    headline,
    cachedNotes,
    hasCachedFallbacks: cachedNotes.length > 0,
  };
}
