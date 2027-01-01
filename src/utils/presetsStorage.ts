import {
  BackupPayload,
  CategorySlugOverrides,
  ConcreteDefenseSubtype,
  CustomEssenceMod,
  ManualStatMappings,
  MetaAutoHolisticArmour,
  MetaAutoHolisticWeapon,
  MetaModMode,
  MetaPresetSection,
  ModDefinition,
  PresetFolder,
  QuickTradeFilters,
  ResistTunerProfile,
  SavedMetaPresetConfig,
  SavedPreset,
  SavedUniqueConfig,
  ThresholdSettings,
  VmaxOverrides,
} from '../types/poe2';
import {
  getChildFolders,
  normalizeFolders,
  reindexSiblingOrders,
} from './folderTree';
import {
  DEFAULT_FALLBACK_LEAGUES,
  isExcludedLeague,
  isPoisonedPoe1LeagueName,
  pickDefaultLeague,
} from './leagues';
import {
  POE2_CATEGORIES,
  isCategoryEligibleForMetaPreset,
  isWaystoneCategory,
} from '../data/categories';
import { normalizeSavedCustomConfig } from './customModeEngine';
import { normalizeHolisticTarget } from './holisticEngine';
import { normalizeCountGroupMins, resolveModConstraintMode } from './modConstraintMode';
import { normalizeParetoSweepState } from './paretoSweepEngine';
import { isRemovedMetaPseudoPoolKey, isRemovedPseudoModId } from './pseudoResistances';
import { loadResistTunerProfile, normalizeResistTunerProfile } from './resistTuner';
import { appendTradeOverlayHash } from './tradeOverlayContext';
import { buildTradePayload, buildTradeUrl } from './tradeUrlBuilder';

const FOLDERS_KEY = 'exileweight_folders_v1';
const PRESETS_KEY = 'exileweight_presets_v1';
const MANUAL_MAPPINGS_KEY = 'exileweight_manual_mappings_v1';
const CUSTOM_MODS_KEY = 'exileweight_custom_mods_v1';
const VMAX_OVERRIDES_KEY = 'exileweight_vmax_overrides_v1';
const CATEGORY_SLUG_OVERRIDES_KEY = 'exileweight_category_slug_overrides_v1';
const LEAGUE_KEY = 'exileweight_league_v1';
const SOURCE_URLS_KEY = 'exileweight_source_urls_v1';
export const WELCOME_DISMISSED_KEY = 'exileweight_welcome_dismissed_v1';

type StorageWarningListener = (message: string) => void;
const storageWarningListeners = new Set<StorageWarningListener>();

export function subscribeStorageWarnings(listener: StorageWarningListener): () => void {
  storageWarningListeners.add(listener);
  return () => {
    storageWarningListeners.delete(listener);
  };
}

export function emitStorageWarning(message: string): void {
  for (const listener of storageWarningListeners) {
    try {
      listener(message);
    } catch {
      // Never allow listener errors to break storage calls
    }
  }
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number; message?: string };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014 ||
    (typeof e.message === 'string' && /quota/i.test(e.message))
  );
}

function getStorageSafe(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Blocked storage (e.g. private browsing / SecurityError)
  }
  return null;
}

export const DEFAULT_REPOE_URL = 'https://repoe-fork.github.io/poe2/';
export const DEFAULT_TRADE_STATS_MIRROR_URL =
  'https://raw.githubusercontent.com/Kvan7/Exiled-Exchange-2/master/renderer/public/data/en/stats.ndjson';
export const DEFAULT_POB2_ESSENCE_URL =
  'https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/dev/src/Data/Essence.lua';

const VALID_STATUS_OPTIONS = new Set<QuickTradeFilters['status']>([
  'available',
  'securable',
  'onlineleague',
  'online',
  'any',
]);

const VALID_CURRENCY_OPTIONS = new Set<QuickTradeFilters['currency']>([
  '',
  'exalted',
  'divine',
  'chaos',
  'alch',
  'regal',
]);

const VALID_RARITY_OPTIONS = new Set([
  'any',
  'nonunique',
  'rare',
  'magic',
  'normal',
  'unique',
]);

const VALID_SORT_OPTIONS = new Set<QuickTradeFilters['sort']>([
  'weight_desc',
  'price_asc',
  'ar_desc',
  'ev_desc',
  'es_desc',
  'pdps_desc',
  'edps_desc',
  'dps_desc',
]);

export const DEFAULT_MAX_ILVL = 85;

export const DEFAULT_THRESHOLD_SETTINGS: ThresholdSettings = {
  targetMatchedMods: 6,
  targetPerfectionPct: 80,
  manualMinOverride: '',
  isMinCleared: false,
  waystoneMinScore: '',
};

export const DEFAULT_QUICK_FILTERS: QuickTradeFilters = {
  league: pickDefaultLeague(DEFAULT_FALLBACK_LEAGUES),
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
  waystoneTierMin: '',
  waystoneTierMax: '',
  waystoneDropChanceMin: '',
  waystonePackSizeMin: '',
  waystoneItemRarityMin: '',
  waystoneRareMonstersMin: '',
  waystoneMagicMonstersMin: '',
  waystoneRevivesMin: '',
  sort: 'weight_desc',
};

export function normalizeQuickTradeFilters(
  raw?: Partial<QuickTradeFilters> | null
): QuickTradeFilters {
  const statusCandidate = typeof raw?.status === 'string' ? raw.status : 'available';
  const rawCurrencyStr = typeof raw?.currency === 'string' ? raw.currency.trim() : '';
  const rawCurrency = rawCurrencyStr === 'relative' ? '' : rawCurrencyStr;
  const rarityCandidate = typeof raw?.rarity === 'string' ? raw.rarity : 'any';
  const sortCandidate = typeof raw?.sort === 'string' ? raw.sort : 'weight_desc';
  return {
    ...DEFAULT_QUICK_FILTERS,
    ...(raw ?? {}),
    status: VALID_STATUS_OPTIONS.has(statusCandidate as QuickTradeFilters['status'])
      ? (statusCandidate as QuickTradeFilters['status'])
      : 'available',
    currency: VALID_CURRENCY_OPTIONS.has(rawCurrency as QuickTradeFilters['currency'])
      ? (rawCurrency as QuickTradeFilters['currency'])
      : '',
    rarity: VALID_RARITY_OPTIONS.has(rarityCandidate)
      ? (rarityCandidate as QuickTradeFilters['rarity'])
      : 'any',
    sort: VALID_SORT_OPTIONS.has(sortCandidate as QuickTradeFilters['sort'])
      ? (sortCandidate as QuickTradeFilters['sort'])
      : 'weight_desc',
    modifiersMin: typeof raw?.modifiersMin === 'string' ? raw.modifiersMin : '',
    modifiersMax: typeof raw?.modifiersMax === 'string' ? raw.modifiersMax : '',
    minDps: typeof raw?.minDps === 'string' ? raw.minDps : '',
    minPdps: typeof raw?.minPdps === 'string' ? raw.minPdps : '',
    minEdps: typeof raw?.minEdps === 'string' ? raw.minEdps : '',
    minArmour: typeof raw?.minArmour === 'string' ? raw.minArmour : '',
    minEvasion: typeof raw?.minEvasion === 'string' ? raw.minEvasion : '',
    minEnergyShield: typeof raw?.minEnergyShield === 'string' ? raw.minEnergyShield : '',
    minSpirit: typeof raw?.minSpirit === 'string' ? raw.minSpirit : '',
    minSockets: typeof raw?.minSockets === 'string' ? raw.minSockets : '',
    maxSockets: typeof raw?.maxSockets === 'string' ? raw.maxSockets : '',
    maxReqLvl: typeof raw?.maxReqLvl === 'string' ? raw.maxReqLvl : '',
    maxReqStr: typeof raw?.maxReqStr === 'string' ? raw.maxReqStr : '',
    maxReqDex: typeof raw?.maxReqDex === 'string' ? raw.maxReqDex : '',
    maxReqInt: typeof raw?.maxReqInt === 'string' ? raw.maxReqInt : '',
    waystoneTierMin: typeof raw?.waystoneTierMin === 'string' ? raw.waystoneTierMin : '',
    waystoneTierMax: typeof raw?.waystoneTierMax === 'string' ? raw.waystoneTierMax : '',
    waystoneDropChanceMin:
      typeof raw?.waystoneDropChanceMin === 'string' ? raw.waystoneDropChanceMin : '',
    waystonePackSizeMin:
      typeof raw?.waystonePackSizeMin === 'string' ? raw.waystonePackSizeMin : '',
    waystoneItemRarityMin:
      typeof raw?.waystoneItemRarityMin === 'string' ? raw.waystoneItemRarityMin : '',
    waystoneRareMonstersMin:
      typeof raw?.waystoneRareMonstersMin === 'string' ? raw.waystoneRareMonstersMin : '',
    waystoneMagicMonstersMin:
      typeof raw?.waystoneMagicMonstersMin === 'string' ? raw.waystoneMagicMonstersMin : '',
    waystoneRevivesMin:
      typeof raw?.waystoneRevivesMin === 'string' ? raw.waystoneRevivesMin : '',
  };
}

export function normalizeSavedSelectedMods(
  raw?: SavedPreset['selectedMods'] | null,
  allowNegative = false
): SavedPreset['selectedMods'] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (m): m is NonNullable<typeof m> =>
        Boolean(m) && typeof m.modId === 'string' && !isRemovedPseudoModId(m.modId)
    )
    .map((m) => {
      const safeMult =
        typeof m.multiplier === 'number' &&
        Number.isFinite(m.multiplier) &&
        (allowNegative ? m.multiplier >= -100 && m.multiplier <= 100 : m.multiplier >= 0)
          ? Math.min(100, m.multiplier)
          : 1.0;
      const resolved = resolveModConstraintMode(m);
      const rawReqMin =
        typeof m.reqMin === 'string'
          ? m.reqMin.trim()
          : typeof m.reqMin === 'number' && Number.isFinite(m.reqMin)
            ? String(m.reqMin)
            : '';
      const keepMin = (resolved.mode === 'req' || resolved.mode === 'count') && rawReqMin !== '';
      return {
        modId: m.modId,
        multiplier: safeMult,
        ...(resolved.mode !== 'weighted' ? { mode: resolved.mode } : {}),
        ...(resolved.mode === 'count' && resolved.countGroup !== undefined
          ? { countGroup: resolved.countGroup }
          : {}),
        ...(resolved.mode === 'req' ? { required: true } : {}),
        ...(keepMin ? { reqMin: rawReqMin } : {}),
      };
    });
}

export const MAX_PRESET_NOTE_LENGTH = 280;

export function normalizePresetNote(raw?: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, MAX_PRESET_NOTE_LENGTH);
}

export function normalizeSavedUniqueConfig(
  raw?: Partial<SavedUniqueConfig> | null
): SavedUniqueConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const uniqueName = typeof raw.uniqueName === 'string' ? raw.uniqueName.trim() : '';
  const baseType = typeof raw.baseType === 'string' ? raw.baseType.trim() : '';
  const uniqueId =
    typeof raw.uniqueId === 'string' && raw.uniqueId.trim()
      ? raw.uniqueId.trim()
      : uniqueName && baseType
        ? `${uniqueName.toLowerCase()}::${baseType.toLowerCase()}`
        : '';
  if (!uniqueId || !uniqueName) return undefined;

  const variant =
    typeof raw.variant === 'number' && Number.isFinite(raw.variant) && raw.variant >= 1
      ? Math.round(raw.variant)
      : 1;

  const selectedStats = Array.isArray(raw.selectedStats)
    ? raw.selectedStats
        .filter((s): s is NonNullable<typeof s> => Boolean(s) && typeof s.statLineId === 'string')
        .map((s) => {
          const safeMult =
            typeof s.multiplier === 'number' && Number.isFinite(s.multiplier) && s.multiplier >= 0
              ? s.multiplier
              : 1.0;
          const direction: 'up' | 'down' = s.direction === 'down' ? 'down' : 'up';
          const reqVal = typeof s.reqValue === 'string' ? s.reqValue.trim() : '';
          const excluded = Boolean(s.excluded);
          return {
            statLineId: s.statLineId,
            multiplier: safeMult,
            direction,
            ...(excluded ? { excluded: true } : {}),
            ...(!excluded && s.required ? { required: true } : {}),
            ...(!excluded && s.required && reqVal !== '' ? { reqValue: reqVal } : {}),
          };
        })
    : [];

  const vaalMods = normalizeSavedSelectedMods(raw.vaalMods);
  const vaalCountGroupMins = normalizeCountGroupMins(raw.vaalCountGroupMins);
  const perfectionPct =
    typeof raw.perfectionPct === 'number' && Number.isFinite(raw.perfectionPct)
      ? Math.max(0, Math.min(100, Math.round(raw.perfectionPct)))
      : 80;
  const targetMatchedMods =
    typeof raw.targetMatchedMods === 'number' &&
    Number.isFinite(raw.targetMatchedMods) &&
    raw.targetMatchedMods >= 1 &&
    raw.targetMatchedMods <= 6
      ? Math.round(raw.targetMatchedMods)
      : undefined;
  const manualMinOverride =
    typeof raw.manualMinOverride === 'string' ? raw.manualMinOverride.trim() : '';

  return {
    uniqueId,
    uniqueName,
    baseType,
    variant,
    selectedStats,
    ...(vaalMods.length > 0 ? { vaalMods } : {}),
    ...(Object.keys(vaalCountGroupMins).length > 0 ? { vaalCountGroupMins } : {}),
    perfectionPct,
    ...(targetMatchedMods !== undefined ? { targetMatchedMods } : {}),
    ...(manualMinOverride !== '' ? { manualMinOverride } : {}),
    ...(raw.isMinCleared ? { isMinCleared: true } : {}),
  };
}

const ALL_CONCRETE_DEFENSE_LIST: ConcreteDefenseSubtype[] = [
  'str',
  'dex',
  'int',
  'str_dex',
  'str_int',
  'dex_int',
];
const VALID_CONCRETE_DEFENSE_SET = new Set<ConcreteDefenseSubtype>(ALL_CONCRETE_DEFENSE_LIST);
const DEFAULT_META_SCOPE_LIST = [
  'armour.chest',
  'armour.helmet',
  'armour.gloves',
  'armour.boots',
  'accessory.amulet',
  'accessory.ring',
  'accessory.belt',
];
const VALID_CATEGORY_ID_RE = /^[a-z0-9_]+(?:\.[a-z0-9_]+)*$/i;
const VALID_META_SECTION_SET = new Set<MetaPresetSection>([
  'pseudo',
  'base',
  'desecrated',
  'otherworldly',
  'genesis',
  'essence',
  'corrupted',
]);
const VALID_META_AUTO_WEAPON_SET = new Set<MetaAutoHolisticWeapon>(['off', 'pdps', 'edps', 'dps']);

export function normalizeSavedMetaConfig(
  raw?: Partial<SavedMetaPresetConfig> | null
): SavedMetaPresetConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;

  const gearScopeCategories = Array.isArray(raw.gearScopeCategories)
    ? Array.from(
        new Set(
          raw.gearScopeCategories
            .filter((id): id is string => typeof id === 'string')
            .map((id) => id.trim())
            .filter(
              (id) =>
                id.length > 0 &&
                id.length <= 64 &&
                VALID_CATEGORY_ID_RE.test(id) &&
                isCategoryEligibleForMetaPreset(id)
            )
        )
      )
    : [...DEFAULT_META_SCOPE_LIST];

  const rawDef = Array.isArray(raw.defenseBases)
    ? Array.from(
        new Set(
          raw.defenseBases.filter((d): d is ConcreteDefenseSubtype =>
            VALID_CONCRETE_DEFENSE_SET.has(d as ConcreteDefenseSubtype)
          )
        )
      )
    : [];
  const defenseBases: ConcreteDefenseSubtype[] =
    rawDef.length === 0 ? [...ALL_CONCRETE_DEFENSE_LIST] : rawDef;

  const maxIlvl =
    typeof raw.maxIlvl === 'number' && Number.isFinite(raw.maxIlvl)
      ? Math.max(1, Math.min(85, Math.round(raw.maxIlvl)))
      : DEFAULT_MAX_ILVL;

  const autoHolisticArmour: MetaAutoHolisticArmour =
    raw.autoHolisticArmour === 'on' ? 'on' : 'off';

  const autoHolisticWeapon: MetaAutoHolisticWeapon = VALID_META_AUTO_WEAPON_SET.has(
    raw.autoHolisticWeapon as MetaAutoHolisticWeapon
  )
    ? (raw.autoHolisticWeapon as MetaAutoHolisticWeapon)
    : 'off';

  const seenKeys = new Set<string>();
  const selectedMods: SavedMetaPresetConfig['selectedMods'] = [];
  if (Array.isArray(raw.selectedMods)) {
    for (const item of raw.selectedMods) {
      if (!item || typeof item !== 'object') continue;
      const section: MetaPresetSection | null =
        typeof item.section === 'string' &&
        VALID_META_SECTION_SET.has(item.section as MetaPresetSection)
          ? (item.section as MetaPresetSection)
          : typeof item.poolKey === 'string' && item.poolKey.includes('::')
            ? (() => {
                const candidate = item.poolKey.split('::')[0] as MetaPresetSection;
                return VALID_META_SECTION_SET.has(candidate) ? candidate : null;
              })()
            : null;
      if (!section) continue;
      const poolKey = typeof item.poolKey === 'string' ? item.poolKey.trim() : '';
      if (!poolKey || seenKeys.has(poolKey)) continue;
      if (section === 'pseudo' && isRemovedMetaPseudoPoolKey(poolKey)) continue;
      seenKeys.add(poolKey);
      const text =
        typeof item.text === 'string' && item.text.trim()
          ? item.text.trim()
          : poolKey.split('::').slice(1).join('::');
      const mult =
        typeof item.multiplier === 'number' && Number.isFinite(item.multiplier) && item.multiplier >= 0
          ? item.multiplier
          : 1.0;
      const mode: MetaModMode = item.mode === 'not' ? 'not' : 'weighted';
      selectedMods.push({
        poolKey,
        section,
        text,
        multiplier: mult,
        mode,
      });
    }
  }

  return {
    gearScopeCategories,
    defenseBases,
    maxIlvl,
    autoHolisticArmour,
    autoHolisticWeapon,
    selectedMods,
  };
}

function normalizePinnedItem(
  raw: SavedPreset['pinnedItem']
): SavedPreset['pinnedItem'] {
  if (!raw || typeof raw !== 'object') return undefined;
  const rawText = typeof raw.rawText === 'string' ? raw.rawText.trim() : '';
  if (!rawText) return undefined;
  const pinnedAt =
    typeof raw.pinnedAt === 'number' && Number.isFinite(raw.pinnedAt) && raw.pinnedAt > 0
      ? Math.floor(raw.pinnedAt)
      : Date.now();
  return { rawText, pinnedAt };
}

function normalizeSavedPresetRecord(preset: SavedPreset, fallbackOrder: number): SavedPreset {
  const cleanCountMins = normalizeCountGroupMins(preset.countGroupMins);
  const cleanHolistic = normalizeHolisticTarget(preset.holisticTarget);
  const cleanPareto = preset.paretoSweep ? normalizeParetoSweepState(preset.paretoSweep) : undefined;
  const cleanUnique = normalizeSavedUniqueConfig(preset.uniqueConfig);
  const cleanMeta = normalizeSavedMetaConfig(preset.metaConfig);
  const cleanCustom = preset.customConfig
    ? normalizeSavedCustomConfig(preset.customConfig)
    : undefined;

  const isMeta = (preset.presetType === 'meta' || preset.itemMode === 'meta') && Boolean(cleanMeta);
  const isUnique = !isMeta && preset.itemMode === 'unique' && Boolean(cleanUnique);
  const isCustom =
    !isMeta &&
    !isUnique &&
    (preset.presetType === 'custom' || preset.itemMode === 'custom') &&
    Boolean(cleanCustom);
  const cleanPinned = isMeta || isCustom ? undefined : normalizePinnedItem(preset.pinnedItem);
  const keepPareto =
    !isMeta && !isUnique && !isCustom && cleanPareto?.enabled ? cleanPareto : undefined;

  const modeFields: Pick<
    SavedPreset,
    'presetType' | 'itemMode' | 'uniqueConfig' | 'metaConfig' | 'customConfig'
  > = isMeta
    ? {
        presetType: 'meta',
        itemMode: 'meta',
        metaConfig: cleanMeta,
        uniqueConfig: undefined,
        customConfig: undefined,
      }
    : isUnique
      ? {
          presetType: 'unique',
          itemMode: 'unique',
          uniqueConfig: cleanUnique,
          metaConfig: undefined,
          customConfig: undefined,
        }
      : isCustom
        ? {
            presetType: 'custom',
            itemMode: 'custom',
            customConfig: cleanCustom,
            uniqueConfig: undefined,
            metaConfig: undefined,
          }
        : {
            presetType: undefined,
            itemMode: undefined,
            uniqueConfig: undefined,
            metaConfig: undefined,
            customConfig: undefined,
          };

  const {
    pinnedItem: _discardRawPinned,
    paretoSweep: _discardRawPareto,
    ...presetWithoutPinned
  } = preset;

  const allowNegative = !isMeta && !isUnique && !isCustom && isWaystoneCategory(preset.categoryId);
  const cleanThreshold: ThresholdSettings = {
    ...DEFAULT_THRESHOLD_SETTINGS,
    ...(preset.threshold ?? {}),
    waystoneMinScore:
      typeof preset.threshold?.waystoneMinScore === 'string'
        ? preset.threshold.waystoneMinScore.trim()
        : '',
  };

  return {
    ...presetWithoutPinned,
    note: normalizePresetNote(preset.note),
    baseType: typeof preset.baseType === 'string' ? preset.baseType.trim() : '',
    order:
      typeof preset.order === 'number' && Number.isFinite(preset.order)
        ? preset.order
        : fallbackOrder,
    selectedMods: normalizeSavedSelectedMods(preset.selectedMods, allowNegative),
    threshold: cleanThreshold,
    ...(Object.keys(cleanCountMins).length > 0 ? { countGroupMins: cleanCountMins } : {}),
    ...(cleanHolistic.mode !== 'off' ? { holisticTarget: cleanHolistic } : {}),
    ...(keepPareto ? { paretoSweep: keepPareto } : {}),
    ...modeFields,
    ...(cleanPinned ? { pinnedItem: cleanPinned } : {}),
    filters: normalizeQuickTradeFilters(preset.filters),
  };
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const storage = getStorageSafe();
    if (!storage) return fallback;
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed === null || parsed === undefined ? fallback : (parsed as T);
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown, critical = true): boolean {
  try {
    const storage = getStorageSafe();
    if (!storage) {
      if (critical) {
        emitStorageWarning(
          'Browser localStorage is unavailable (private browsing or blocked storage). Export a .json backup to preserve your presets.'
        );
      }
      return false;
    }
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    if (isQuotaExceededError(err)) {
      emitStorageWarning(
        'Browser storage quota exceeded — recent changes could not be saved locally. Export a .json backup or remove unused presets.'
      );
    } else if (critical) {
      emitStorageWarning(
        'Browser storage blocked this save. Export a .json backup to keep your presets safe.'
      );
    }
    return false;
  }
}

export function isWelcomeGuideDismissed(): boolean {
  try {
    return localStorage.getItem(WELCOME_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setWelcomeGuideDismissed(dismissed: boolean): void {
  try {
    if (dismissed) {
      localStorage.setItem(WELCOME_DISMISSED_KEY, '1');
    } else {
      localStorage.removeItem(WELCOME_DISMISSED_KEY);
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function createExampleBootsPreset(
  folderId: string = 'folder-endgame-upgrades',
  league: string = pickDefaultLeague(DEFAULT_FALLBACK_LEAGUES)
): SavedPreset {
  const now = new Date().toISOString();
  const bootsCategory =
    POE2_CATEGORIES.find((c) => c.id === 'armour.boots') ?? {
      id: 'armour.boots',
      label: 'Boots',
      group: 'armour' as const,
      hasDefenseSubtypes: true,
      isWeapon: false,
      defaultTags: ['boots', 'armour'],
    };

  const filters: QuickTradeFilters = {
    ...DEFAULT_QUICK_FILTERS,
    league,
    status: 'available',
    rarity: 'nonunique',
  };

  const payload = buildTradePayload({
    category: bootsCategory,
    weightedFilters: [
      { statId: 'explicit.stat_2250533757', weight: 2.857 }, // #% increased Movement Speed (V_max 35 -> 100/35)
      { statId: 'explicit.stat_3299347043', weight: 0.719 }, // +# to maximum Life (V_max 139 -> 100/139)
      { statId: 'pseudo.pseudo_total_elemental_resistance', weight: 2.174 }, // Total Ele Res (V_max 46 -> 100/46)
    ],
    requiredFilters: [{ statId: 'explicit.stat_2250533757', min: 25 }],
    minWeightSum: 480,
    filters,
  });

  return {
    id: 'preset-example-endgame-boots',
    name: 'Example: Endgame Boots',
    folderId,
    order: 0,
    createdAt: now,
    updatedAt: now,
    categoryId: 'armour.boots',
    defenseSubtype: 'all',
    maxIlvl: DEFAULT_MAX_ILVL,
    selectedMods: [
      {
        modId: 'semantic::armour.boots::base::explicit.stat_2250533757',
        multiplier: 1.0,
        required: true,
        reqMin: '25',
      },
      {
        modId: 'semantic::armour.boots::base::explicit.stat_3299347043',
        multiplier: 1.0,
      },
      {
        modId: 'armour.boots::pseudo::total_ele_res',
        multiplier: 1.0,
      },
    ],
    threshold: {
      ...DEFAULT_THRESHOLD_SETTINGS,
      targetMatchedMods: 6,
      targetPerfectionPct: 80,
      manualMinOverride: '',
      isMinCleared: false,
    },
    filters,
    tradeUrl: appendTradeOverlayHash(buildTradeUrl(league, payload), {
      v: 1,
      m: 'r',
      n: 'Example: Endgame Boots',
      wMax: 300,
      hw: 50,
    }),
  };
}

/**
 * Loads folders & presets atomically on app startup.
 * ONLY seeds the starter `Endgame Upgrades` folder + `Example: Endgame Boots` preset
 * when NEITHER folders NOR presets have ever been stored in localStorage (brand-new visitor).
 * Existing users' data (even if they deleted all presets/folders) is NEVER overwritten.
 */
export function loadInitialFoldersAndPresets(
  league: string = pickDefaultLeague(DEFAULT_FALLBACK_LEAGUES)
): {
  folders: PresetFolder[];
  presets: SavedPreset[];
  seededFirstVisit: boolean;
} {
  let rawFolders: string | null = null;
  let rawPresets: string | null = null;
  try {
    rawFolders = localStorage.getItem(FOLDERS_KEY);
    rawPresets = localStorage.getItem(PRESETS_KEY);
  } catch {
    // Ignore storage read errors
  }

  if (rawFolders === null && rawPresets === null) {
    const now = new Date().toISOString();
    const starterFolderId = 'folder-endgame-upgrades';
    const starterFolders = normalizeFolders([
      {
        id: starterFolderId,
        name: 'Endgame Upgrades',
        parentId: null,
        order: 0,
        icon: 'crown',
        color: 'gold',
        isExpanded: true,
        createdAt: now,
      },
    ]);
    const starterPresets = [createExampleBootsPreset(starterFolderId, league)];
    return {
      folders: starterFolders,
      presets: starterPresets,
      seededFirstVisit: true,
    };
  }

  const parsedFolders = rawFolders !== null ? safeReadJson<unknown>(FOLDERS_KEY, []) : [];
  const parsedPresets = rawPresets !== null ? safeReadJson<SavedPreset[]>(PRESETS_KEY, []) : [];

  return {
    folders: Array.isArray(parsedFolders) ? normalizeFolders(parsedFolders) : [],
    presets: Array.isArray(parsedPresets)
      ? parsedPresets.map((preset, idx) => normalizeSavedPresetRecord(preset, idx))
      : [],
    seededFirstVisit: false,
  };
}

export function loadFolders(): PresetFolder[] {
  const stored = safeReadJson<unknown>(FOLDERS_KEY, null);
  if (Array.isArray(stored)) {
    return normalizeFolders(stored);
  }
  const now = new Date().toISOString();
  return normalizeFolders([
    {
      id: 'folder-endgame-upgrades',
      name: 'Endgame Upgrades',
      parentId: null,
      order: 0,
      icon: 'crown',
      color: 'gold',
      isExpanded: true,
      createdAt: now,
    },
  ]);
}

export function saveFolders(folders: PresetFolder[]): void {
  safeWriteJson(FOLDERS_KEY, folders);
}

export function loadPresets(): SavedPreset[] {
  const stored = safeReadJson<SavedPreset[]>(PRESETS_KEY, []);
  if (!Array.isArray(stored)) return [];
  return stored.map((preset, idx) => normalizeSavedPresetRecord(preset, idx));
}

export function savePresets(presets: SavedPreset[]): void {
  safeWriteJson(PRESETS_KEY, presets);
}

export function loadManualMappings(): ManualStatMappings {
  const stored = safeReadJson<unknown>(MANUAL_MAPPINGS_KEY, {});
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
  const clean: ManualStatMappings = {};
  for (const [k, v] of Object.entries(stored as Record<string, unknown>)) {
    if (
      v &&
      typeof v === 'object' &&
      !Array.isArray(v) &&
      typeof (v as { statId?: unknown }).statId === 'string' &&
      (v as { statId: string }).statId.trim().length > 0
    ) {
      const rec = v as { statId: string; statText?: unknown };
      clean[k] = {
        statId: rec.statId.trim(),
        statText: typeof rec.statText === 'string' ? rec.statText : rec.statId.trim(),
      };
    }
  }
  return clean;
}

export function saveManualMappings(mappings: ManualStatMappings): void {
  safeWriteJson(MANUAL_MAPPINGS_KEY, mappings);
}

/**
 * Clears all custom Trade stat_id overrides (`repoe::*` and legacy `mod.id` keys) from localStorage
 * without touching folders, presets, custom Essences, Vmax overrides, or league state.
 */
export function clearAllManualMappings(): void {
  try {
    const storage = getStorageSafe();
    storage?.removeItem(MANUAL_MAPPINGS_KEY);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function loadCustomMods(): CustomEssenceMod[] {
  const stored = safeReadJson<unknown>(CUSTOM_MODS_KEY, []);
  if (!Array.isArray(stored)) return [];
  return stored.filter(
    (m): m is CustomEssenceMod =>
      Boolean(m) &&
      typeof m === 'object' &&
      !Array.isArray(m) &&
      typeof (m as CustomEssenceMod).id === 'string' &&
      typeof (m as CustomEssenceMod).categoryId === 'string' &&
      typeof (m as CustomEssenceMod).tradeStatId === 'string' &&
      typeof (m as CustomEssenceMod).tradeStatText === 'string' &&
      typeof (m as CustomEssenceMod).maxRoll === 'number' &&
      Number.isFinite((m as CustomEssenceMod).maxRoll) &&
      (m as CustomEssenceMod).maxRoll > 0
  );
}

export function saveCustomMods(customMods: CustomEssenceMod[]): void {
  safeWriteJson(CUSTOM_MODS_KEY, customMods);
}

export function loadVmaxOverrides(): VmaxOverrides {
  const stored = safeReadJson<unknown>(VMAX_OVERRIDES_KEY, {});
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
  const clean: VmaxOverrides = {};
  for (const [k, v] of Object.entries(stored as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      clean[k] = v;
    }
  }
  return clean;
}

export function saveVmaxOverrides(overrides: VmaxOverrides): void {
  safeWriteJson(VMAX_OVERRIDES_KEY, overrides);
}

export function loadCategorySlugOverrides(): CategorySlugOverrides {
  const stored = safeReadJson<unknown>(CATEGORY_SLUG_OVERRIDES_KEY, {});
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
  const clean: CategorySlugOverrides = {};
  for (const [k, v] of Object.entries(stored as Record<string, unknown>)) {
    if (typeof k === 'string' && k.trim() && typeof v === 'string' && v.trim()) {
      clean[k.trim()] = v.trim();
    }
  }
  return clean;
}

export function saveCategorySlugOverrides(overrides: CategorySlugOverrides): void {
  safeWriteJson(CATEGORY_SLUG_OVERRIDES_KEY, overrides);
}

/**
 * Reads user presets, folders, manual mappings, custom mods, Vmax overrides, and category slug overrides
 * directly from raw `localStorage` so Emergency Backup in ErrorBoundary works even if React state crashed.
 */
export function buildEmergencyBackupJsonFromLocalStorage(): string {
  const payload = createBackupPayload(
    loadFolders(),
    loadPresets(),
    loadManualMappings(),
    loadCustomMods(),
    loadVmaxOverrides(),
    loadCategorySlugOverrides(),
    loadResistTunerProfile()
  );
  return JSON.stringify(payload, null, 2);
}

/**
 * Converts a user-saved CustomEssenceMod into a standard ModDefinition so it works
 * identically with weight calculation, selection, presets, and PoE 2 Trade URL building.
 */
export function customModToModDefinition(custom: CustomEssenceMod): ModDefinition {
  const isRange = Boolean(
    custom.isRangeMod &&
      typeof custom.rangeMin === 'number' &&
      typeof custom.rangeMax === 'number' &&
      custom.rangeMin > 0 &&
      custom.rangeMax > 0
  );

  const values = isRange
    ? [
        { min: custom.rangeMin!, max: custom.rangeMin! },
        { min: custom.rangeMax!, max: custom.rangeMax! },
      ]
    : [{ min: custom.maxRoll, max: custom.maxRoll }];

  return {
    id: custom.id,
    group: `Custom::${custom.tradeStatId}`,
    categoryId: custom.categoryId,
    text: custom.tradeStatText.replace(/\s*\(local\)\s*$/i, '').trim(),
    affixType: custom.affixType,
    pool: 'essence',
    poolLabel: custom.label?.trim() || 'Essence / Custom',
    isRangeMod: isRange,
    isLocal: /\(local\)/i.test(custom.tradeStatText),
    isCustom: true,
    tradeStatId: custom.tradeStatId,
    tradeStatText: custom.tradeStatText,
    tiers: [
      {
        id: `${custom.id}::t1`,
        name: custom.label?.trim() || 'Custom / Essence',
        tierNumber: 1,
        requiredLevel: 1,
        values,
      },
    ],
  };
}

/**
 * Merges auto-fetched DB mods with user-saved Custom/Essence mods for a category without
 * duplicating any auto-fetched Essence mod that already provides the exact same (affixType, tradeStatId).
 * Any currently selected custom mod is always preserved so active selections/presets stay intact.
 */
export function mergeCategoryModsWithCustom(
  dbMods: ModDefinition[],
  categoryCustomMods: CustomEssenceMod[],
  selectedModIds?: Set<string>
): ModDefinition[] {
  if (categoryCustomMods.length === 0) return dbMods;

  const existingEssenceKeys = new Set<string>();
  const existingEssenceTextKeys = new Set<string>();
  for (const mod of dbMods) {
    if (mod.pool !== 'essence') continue;
    if (mod.tradeStatId) {
      existingEssenceKeys.add(`${mod.affixType}::${mod.tradeStatId}`);
    }
    existingEssenceTextKeys.add(`${mod.affixType}::${mod.text.trim().toLowerCase()}`);
  }

  const extras: ModDefinition[] = [];
  for (const cm of categoryCustomMods) {
    const def = customModToModDefinition(cm);
    const isSelected = Boolean(selectedModIds && selectedModIds.has(cm.id));
    if (!isSelected) {
      const statKey = `${cm.affixType}::${cm.tradeStatId}`;
      const textKey = `${cm.affixType}::${def.text.trim().toLowerCase()}`;
      if (existingEssenceKeys.has(statKey) || existingEssenceTextKeys.has(textKey)) {
        continue;
      }
    }
    extras.push(def);
  }

  if (extras.length === 0) return dbMods;
  return [...dbMods, ...extras];
}

export function loadSavedLeague(): string {
  try {
    const saved = localStorage.getItem(LEAGUE_KEY);
    if (saved && saved.trim() && !isPoisonedPoe1LeagueName(saved) && !isExcludedLeague(saved)) {
      return saved.trim();
    }
    return pickDefaultLeague(DEFAULT_FALLBACK_LEAGUES);
  } catch {
    return pickDefaultLeague(DEFAULT_FALLBACK_LEAGUES);
  }
}

export function saveLeague(league: string): void {
  try {
    localStorage.setItem(LEAGUE_KEY, league);
  } catch {
    // Ignore
  }
}

export function loadSourceUrls(): {
  repoeUrl: string;
  tradeStatsUrl: string;
  pob2EssenceUrl: string;
} {
  const stored = safeReadJson(SOURCE_URLS_KEY, {
    repoeUrl: DEFAULT_REPOE_URL,
    tradeStatsUrl: DEFAULT_TRADE_STATS_MIRROR_URL,
    pob2EssenceUrl: DEFAULT_POB2_ESSENCE_URL,
  });
  const tradeUrl = (stored.tradeStatsUrl || '').trim();
  const isLegacyBrokenUrl =
    tradeUrl.endsWith('/renderer/public/data/') ||
    tradeUrl.endsWith('/renderer/public/data') ||
    tradeUrl ===
      'https://raw.githubusercontent.com/Kvan7/Exiled-Exchange-2/main/renderer/public/data/en/stats.ndjson';
  return {
    repoeUrl: stored.repoeUrl || DEFAULT_REPOE_URL,
    tradeStatsUrl: isLegacyBrokenUrl ? DEFAULT_TRADE_STATS_MIRROR_URL : stored.tradeStatsUrl,
    pob2EssenceUrl:
      typeof stored.pob2EssenceUrl === 'string' && stored.pob2EssenceUrl.trim()
        ? stored.pob2EssenceUrl.trim()
        : DEFAULT_POB2_ESSENCE_URL,
  };
}

export function saveSourceUrls(urls: {
  repoeUrl: string;
  tradeStatsUrl: string;
  pob2EssenceUrl: string;
}): void {
  safeWriteJson(SOURCE_URLS_KEY, urls);
}

export function createBackupPayload(
  folders: PresetFolder[],
  presets: SavedPreset[],
  manualMappings: ManualStatMappings,
  customMods: CustomEssenceMod[] = [],
  vmaxOverrides: VmaxOverrides = {},
  categorySlugOverrides: CategorySlugOverrides = {},
  resistTunerProfile?: ResistTunerProfile
): BackupPayload {
  return {
    schemaVersion: 3,
    exportedAt: new Date().toISOString(),
    folders: normalizeFolders(folders),
    presets,
    manualMappings,
    customMods,
    vmaxOverrides,
    ...(Object.keys(categorySlugOverrides).length > 0 ? { categorySlugOverrides } : {}),
    ...(resistTunerProfile
      ? { resistTunerProfile: normalizeResistTunerProfile(resistTunerProfile) }
      : {}),
  };
}

export function parseBackupJson(rawText: string): BackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid JSON file. Please select a valid ExileWeight backup (.json).');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup file format is invalid.');
  }

  const candidate = parsed as Partial<BackupPayload>;
  if (!Array.isArray(candidate.folders) || !Array.isArray(candidate.presets)) {
    throw new Error('Backup JSON must contain "folders" and "presets" arrays.');
  }

  const normalizedFolders = normalizeFolders(candidate.folders);

  const validCustomMods = Array.isArray(candidate.customMods)
    ? candidate.customMods.filter(
        (m): m is CustomEssenceMod =>
          Boolean(m) &&
          typeof m === 'object' &&
          typeof m.id === 'string' &&
          typeof m.categoryId === 'string' &&
          typeof m.tradeStatId === 'string' &&
          typeof m.tradeStatText === 'string' &&
          typeof m.maxRoll === 'number' &&
          Number.isFinite(m.maxRoll) &&
          m.maxRoll > 0
      )
    : [];

  const validVmaxOverrides: VmaxOverrides = {};
  if (candidate.vmaxOverrides && typeof candidate.vmaxOverrides === 'object' && !Array.isArray(candidate.vmaxOverrides)) {
    for (const [k, v] of Object.entries(candidate.vmaxOverrides)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        validVmaxOverrides[k] = v;
      }
    }
  }

  const validSlugOverrides: CategorySlugOverrides = {};
  if (
    candidate.categorySlugOverrides &&
    typeof candidate.categorySlugOverrides === 'object' &&
    !Array.isArray(candidate.categorySlugOverrides)
  ) {
    for (const [k, v] of Object.entries(candidate.categorySlugOverrides)) {
      if (typeof k === 'string' && k.trim() && typeof v === 'string' && v.trim()) {
        validSlugOverrides[k.trim()] = v.trim();
      }
    }
  }

  return {
    schemaVersion: typeof candidate.schemaVersion === 'number' ? candidate.schemaVersion : 1,
    exportedAt: typeof candidate.exportedAt === 'string' ? candidate.exportedAt : new Date().toISOString(),
    folders: normalizedFolders,
    presets: candidate.presets.map((preset, idx) => normalizeSavedPresetRecord(preset, idx)),
    manualMappings:
      candidate.manualMappings && typeof candidate.manualMappings === 'object' && !Array.isArray(candidate.manualMappings)
        ? candidate.manualMappings
        : {},
    customMods: validCustomMods,
    vmaxOverrides: validVmaxOverrides,
    ...(Object.keys(validSlugOverrides).length > 0
      ? { categorySlugOverrides: validSlugOverrides }
      : {}),
    ...(candidate.resistTunerProfile &&
    typeof candidate.resistTunerProfile === 'object' &&
    !Array.isArray(candidate.resistTunerProfile)
      ? { resistTunerProfile: normalizeResistTunerProfile(candidate.resistTunerProfile) }
      : {}),
  };
}

export interface MergeBackupState {
  folders: PresetFolder[];
  presets: SavedPreset[];
  manualMappings: ManualStatMappings;
  customMods: CustomEssenceMod[];
  vmaxOverrides: VmaxOverrides;
  categorySlugOverrides?: CategorySlugOverrides;
  resistTunerProfile?: ResistTunerProfile;
}

export interface MergeBackupResult extends MergeBackupState {
  categorySlugOverrides: CategorySlugOverrides;
  addedFolderCount: number;
  addedPresetCount: number;
  addedCustomModCount: number;
  addedVmaxOverrideCount: number;
}

/**
 * Merges an imported `.json` backup into the user's existing folders, presets,
 * manual stat mappings, custom essence mods, and Vmax overrides without deleting
 * any existing items. Generates collision-safe fresh IDs for imported folders/presets
 * while preserving the imported nested subfolder hierarchy and preset assignments.
 */
export function mergeImportedBackup(
  existing: MergeBackupState,
  imported: BackupPayload,
  idSuffix: string = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
): MergeBackupResult {
  const existingFolderIds = new Set(existing.folders.map((f) => f.id));
  const folderIdMap = new Map<string, string>();

  const normalizedImportedFolders = normalizeFolders(imported.folders);
  normalizedImportedFolders.forEach((folder, idx) => {
    let nextId = folder.id;
    if (existingFolderIds.has(nextId)) {
      let attempt = 0;
      do {
        nextId = `${folder.id}-imp-${idSuffix}-${idx}${attempt > 0 ? `-${attempt}` : ''}`;
        attempt += 1;
      } while (existingFolderIds.has(nextId));
    }
    existingFolderIds.add(nextId);
    folderIdMap.set(folder.id, nextId);
  });

  const existingRootCount = getChildFolders(null, existing.folders).length;
  let importedRootOffset = 0;

  const remappedImportedFolders: PresetFolder[] = normalizedImportedFolders.map((folder) => {
    const newId = folderIdMap.get(folder.id) ?? folder.id;
    const newParentId = folder.parentId ? folderIdMap.get(folder.parentId) ?? null : null;
    const order =
      newParentId === null ? existingRootCount + importedRootOffset++ : folder.order;
    return {
      ...folder,
      id: newId,
      parentId: newParentId,
      order,
    };
  });

  const mergedFolders = reindexSiblingOrders([...existing.folders, ...remappedImportedFolders]);

  const existingPresetIds = new Set(existing.presets.map((p) => p.id));
  const validMergedFolderIds = new Set(mergedFolders.map((f) => f.id));

  // Track next order per destination folder so imported presets append cleanly
  const nextOrderByFolder = new Map<string, number>();
  for (const p of existing.presets) {
    const key = p.folderId && validMergedFolderIds.has(p.folderId) ? p.folderId : '__UNFILED__';
    const curr = nextOrderByFolder.get(key) ?? 0;
    nextOrderByFolder.set(key, curr + 1);
  }

  const remappedImportedPresets: SavedPreset[] = imported.presets.map((preset, idx) => {
    let nextId = preset.id;
    if (existingPresetIds.has(nextId)) {
      let attempt = 0;
      do {
        nextId = `${preset.id}-imp-${idSuffix}-${idx}${attempt > 0 ? `-${attempt}` : ''}`;
        attempt += 1;
      } while (existingPresetIds.has(nextId));
    }
    existingPresetIds.add(nextId);

    const remappedFolderId =
      preset.folderId && folderIdMap.has(preset.folderId)
        ? folderIdMap.get(preset.folderId)!
        : preset.folderId && validMergedFolderIds.has(preset.folderId)
          ? preset.folderId
          : null;

    const bucketKey = remappedFolderId ?? '__UNFILED__';
    const nextOrder = nextOrderByFolder.get(bucketKey) ?? 0;
    nextOrderByFolder.set(bucketKey, nextOrder + 1);

    const normalized = normalizeSavedPresetRecord(preset, nextOrder);
    return {
      ...normalized,
      id: nextId,
      folderId: remappedFolderId,
      order: nextOrder,
    };
  });

  const mergedPresets = [...existing.presets, ...remappedImportedPresets];

  // Merge manual mappings (existing entries win on conflict)
  const mergedManualMappings: ManualStatMappings = {
    ...(imported.manualMappings ?? {}),
    ...existing.manualMappings,
  };

  // Merge custom mods (deduplicated by categoryId + affixType + tradeStatId)
  const existingCustomKeys = new Set(
    existing.customMods.map((m) => `${m.categoryId}::${m.affixType}::${m.tradeStatId}`)
  );
  const existingCustomIds = new Set(existing.customMods.map((m) => m.id));
  const addedCustomMods: CustomEssenceMod[] = [];
  for (const cm of imported.customMods ?? []) {
    const key = `${cm.categoryId}::${cm.affixType}::${cm.tradeStatId}`;
    if (existingCustomKeys.has(key)) continue;
    existingCustomKeys.add(key);
    let cmId = cm.id;
    if (existingCustomIds.has(cmId)) {
      cmId = `${cm.id}-imp-${idSuffix}`;
    }
    existingCustomIds.add(cmId);
    addedCustomMods.push({ ...cm, id: cmId });
  }
  const mergedCustomMods = [...existing.customMods, ...addedCustomMods];

  // Merge Vmax overrides (existing entries win on conflict)
  let addedVmaxOverrideCount = 0;
  const mergedVmaxOverrides: VmaxOverrides = { ...existing.vmaxOverrides };
  for (const [k, v] of Object.entries(imported.vmaxOverrides ?? {})) {
    if (!(k in mergedVmaxOverrides)) {
      mergedVmaxOverrides[k] = v;
      addedVmaxOverrideCount += 1;
    }
  }

  // Merge category slug overrides (existing entries win on conflict)
  const mergedSlugOverrides: CategorySlugOverrides = {
    ...(imported.categorySlugOverrides ?? {}),
    ...(existing.categorySlugOverrides ?? {}),
  };

  return {
    folders: mergedFolders,
    presets: mergedPresets,
    manualMappings: mergedManualMappings,
    customMods: mergedCustomMods,
    vmaxOverrides: mergedVmaxOverrides,
    categorySlugOverrides: mergedSlugOverrides,
    resistTunerProfile: (() => {
      if (!imported.resistTunerProfile) return existing.resistTunerProfile;
      if (!existing.resistTunerProfile) return imported.resistTunerProfile;
      const isExistingDefault =
        JSON.stringify(normalizeResistTunerProfile(existing.resistTunerProfile)) ===
        JSON.stringify(normalizeResistTunerProfile(null));
      return isExistingDefault ? imported.resistTunerProfile : existing.resistTunerProfile;
    })(),
    addedFolderCount: remappedImportedFolders.length,
    addedPresetCount: remappedImportedPresets.length,
    addedCustomModCount: addedCustomMods.length,
    addedVmaxOverrideCount,
  };
}

