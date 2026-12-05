import {
  BackupPayload,
  CustomEssenceMod,
  ManualStatMappings,
  ModDefinition,
  PresetFolder,
  QuickTradeFilters,
  SavedPreset,
  ThresholdSettings,
  VmaxOverrides,
} from '../types/poe2';
import { normalizeFolders } from './folderTree';
import { DEFAULT_FALLBACK_LEAGUES, pickDefaultLeague } from './leagues';

const FOLDERS_KEY = 'exileweight_folders_v1';
const PRESETS_KEY = 'exileweight_presets_v1';
const MANUAL_MAPPINGS_KEY = 'exileweight_manual_mappings_v1';
const CUSTOM_MODS_KEY = 'exileweight_custom_mods_v1';
const VMAX_OVERRIDES_KEY = 'exileweight_vmax_overrides_v1';
const LEAGUE_KEY = 'exileweight_league_v1';
const SOURCE_URLS_KEY = 'exileweight_source_urls_v1';

export const DEFAULT_REPOE_URL = 'https://repoe-fork.github.io/poe2/';
export const DEFAULT_TRADE_STATS_MIRROR_URL =
  'https://raw.githubusercontent.com/Kvan7/Exiled-Exchange-2/master/renderer/public/data/en/stats.ndjson';
export const DEFAULT_POB2_ESSENCE_URL =
  'https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/dev/src/Data/Essence.lua';

const VALID_RARITY_OPTIONS = new Set([
  'any',
  'nonunique',
  'rare',
  'magic',
  'normal',
  'unique',
]);

export const DEFAULT_MAX_ILVL = 85;

export const DEFAULT_THRESHOLD_SETTINGS: ThresholdSettings = {
  targetMatchedMods: 6,
  targetPerfectionPct: 80,
  manualMinOverride: '',
  isMinCleared: false,
};

export const DEFAULT_QUICK_FILTERS: QuickTradeFilters = {
  league: pickDefaultLeague(DEFAULT_FALLBACK_LEAGUES),
  status: 'online',
  maxPrice: '',
  currency: 'exalted',
  rarity: 'nonunique',
  corrupted: 'any',
  openPrefix: false,
  openSuffix: false,
  minDps: '',
  minPdps: '',
  minEdps: '',
  minArmour: '',
  minEvasion: '',
  minEnergyShield: '',
  minSpirit: '',
  sort: 'weight_desc',
};

export function normalizeQuickTradeFilters(
  raw?: Partial<QuickTradeFilters> | null
): QuickTradeFilters {
  const rarityCandidate = typeof raw?.rarity === 'string' ? raw.rarity : 'any';
  return {
    ...DEFAULT_QUICK_FILTERS,
    ...(raw ?? {}),
    rarity: VALID_RARITY_OPTIONS.has(rarityCandidate)
      ? (rarityCandidate as QuickTradeFilters['rarity'])
      : 'any',
    minDps: typeof raw?.minDps === 'string' ? raw.minDps : '',
    minPdps: typeof raw?.minPdps === 'string' ? raw.minPdps : '',
    minEdps: typeof raw?.minEdps === 'string' ? raw.minEdps : '',
    minArmour: typeof raw?.minArmour === 'string' ? raw.minArmour : '',
    minEvasion: typeof raw?.minEvasion === 'string' ? raw.minEvasion : '',
    minEnergyShield: typeof raw?.minEnergyShield === 'string' ? raw.minEnergyShield : '',
    minSpirit: typeof raw?.minSpirit === 'string' ? raw.minSpirit : '',
  };
}

export function normalizeSavedSelectedMods(
  raw?: SavedPreset['selectedMods'] | null
): SavedPreset['selectedMods'] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m): m is NonNullable<typeof m> => Boolean(m) && typeof m.modId === 'string')
    .map((m) => {
      const safeMult =
        typeof m.multiplier === 'number' && Number.isFinite(m.multiplier) && m.multiplier >= 0
          ? m.multiplier
          : 1.0;
      const required = Boolean(m.required);
      const rawReqMin =
        typeof m.reqMin === 'string'
          ? m.reqMin.trim()
          : typeof m.reqMin === 'number' && Number.isFinite(m.reqMin)
            ? String(m.reqMin)
            : '';
      return {
        modId: m.modId,
        multiplier: safeMult,
        ...(required ? { required: true } : {}),
        ...(required && rawReqMin !== '' ? { reqMin: rawReqMin } : {}),
      };
    });
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues for non-critical settings
  }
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
      icon: 'folder',
      color: 'slate',
      isExpanded: true,
      createdAt: now,
    },
    {
      id: 'folder-crafting-bases',
      name: 'Crafting Bases',
      parentId: null,
      order: 1,
      icon: 'folder',
      color: 'slate',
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
  return stored.map((preset, idx) => ({
    ...preset,
    order: typeof preset.order === 'number' && Number.isFinite(preset.order) ? preset.order : idx,
    selectedMods: normalizeSavedSelectedMods(preset.selectedMods),
    filters: normalizeQuickTradeFilters(preset.filters),
  }));
}

export function savePresets(presets: SavedPreset[]): void {
  safeWriteJson(PRESETS_KEY, presets);
}

export function loadManualMappings(): ManualStatMappings {
  const stored = safeReadJson<ManualStatMappings>(MANUAL_MAPPINGS_KEY, {});
  return stored && typeof stored === 'object' ? stored : {};
}

export function saveManualMappings(mappings: ManualStatMappings): void {
  safeWriteJson(MANUAL_MAPPINGS_KEY, mappings);
}

export function loadCustomMods(): CustomEssenceMod[] {
  const stored = safeReadJson<CustomEssenceMod[]>(CUSTOM_MODS_KEY, []);
  return Array.isArray(stored) ? stored : [];
}

export function saveCustomMods(customMods: CustomEssenceMod[]): void {
  safeWriteJson(CUSTOM_MODS_KEY, customMods);
}

export function loadVmaxOverrides(): VmaxOverrides {
  const stored = safeReadJson<VmaxOverrides>(VMAX_OVERRIDES_KEY, {});
  return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
}

export function saveVmaxOverrides(overrides: VmaxOverrides): void {
  safeWriteJson(VMAX_OVERRIDES_KEY, overrides);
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
    return localStorage.getItem(LEAGUE_KEY) || pickDefaultLeague(DEFAULT_FALLBACK_LEAGUES);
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
  vmaxOverrides: VmaxOverrides = {}
): BackupPayload {
  return {
    schemaVersion: 3,
    exportedAt: new Date().toISOString(),
    folders: normalizeFolders(folders),
    presets,
    manualMappings,
    customMods,
    vmaxOverrides,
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

  return {
    schemaVersion: typeof candidate.schemaVersion === 'number' ? candidate.schemaVersion : 1,
    exportedAt: typeof candidate.exportedAt === 'string' ? candidate.exportedAt : new Date().toISOString(),
    folders: normalizedFolders,
    presets: candidate.presets.map((preset, idx) => ({
      ...preset,
      order: typeof preset.order === 'number' && Number.isFinite(preset.order) ? preset.order : idx,
      selectedMods: normalizeSavedSelectedMods(preset.selectedMods),
      filters: normalizeQuickTradeFilters(preset.filters),
    })),
    manualMappings:
      candidate.manualMappings && typeof candidate.manualMappings === 'object'
        ? candidate.manualMappings
        : {},
    customMods: validCustomMods,
    vmaxOverrides: validVmaxOverrides,
  };
}
