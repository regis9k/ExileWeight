import {
  AppItemMode,
  ConcreteDefenseSubtype,
  CountGroupMins,
  DefenseSubtype,
  HolisticAsOverride,
  HolisticPrefixOverride,
  HolisticTargetMode,
  HolisticTargetState,
  ManualStatMappings,
  MetaAutoHolisticWeapon,
  MetaModMode,
  MetaPresetSection,
  ModConstraintMode,
  ModDefinition,
  QuickTradeFilters,
  SavedMetaPresetConfig,
  SavedUniqueConfig,
  SelectedModConfig,
  ThresholdSettings,
  UniqueRollDirection,
} from '../types/poe2';
import { normalizeHolisticTarget } from './holisticEngine';
import {
  DEFAULT_MAX_ILVL,
  DEFAULT_QUICK_FILTERS,
  DEFAULT_THRESHOLD_SETTINGS,
  normalizeQuickTradeFilters,
  normalizeSavedMetaConfig,
  normalizeSavedUniqueConfig,
} from './presetsStorage';
import { normalizeCountGroupMins, resolveModConstraintMode } from './modConstraintMode';
import { isRemovedPseudoModId } from './pseudoResistances';
import {
  getPrimaryRepoeStatKey,
  getRepoeManualMappingKey,
  normalizeStatTemplate,
} from './statMatcher';

export const SHARE_HASH_PREFIX = '#s=';

const VALID_DEFENSE_SUBTYPES = new Set<DefenseSubtype>([
  'str',
  'dex',
  'int',
  'str_dex',
  'str_int',
  'dex_int',
  'all',
]);

export interface SharedModDescriptor {
  modId: string;
  multiplier: number;
  mode?: ModConstraintMode;
  countGroup?: number;
  required?: boolean;
  reqMin?: string;
  tradeStatId?: string;
  pool?: string;
  affixType?: string;
  text?: string;
}

export interface SharedSetupState {
  itemMode?: AppItemMode;
  uniqueConfig?: SavedUniqueConfig;
  metaConfig?: SavedMetaPresetConfig;
  categoryId: string;
  defenseSubtype: DefenseSubtype;
  baseType: string;
  maxIlvl: number;
  selectedMods: SharedModDescriptor[];
  countGroupMins: CountGroupMins;
  threshold: ThresholdSettings;
  filters: Partial<QuickTradeFilters>;
  holisticTarget: HolisticTargetState;
}

type CompactModModeToken = 0 | 1 | 'n' | 'c1' | 'c2' | 'c3' | 'c4' | 'c5' | 'c6';

interface CompactUniquePayload {
  id: string;
  n: string;
  b: string;
  vr: number;
  // [statLineId, mult, dir('u'|'d'), req(0|1), reqVal]
  s: Array<[string, number, 'u' | 'd', 0 | 1, string]>;
  p: number;
  mo?: string;
  cl?: 1;
}

interface CompactMetaPayload {
  g: string[]; // gearScopeCategories
  db: ConcreteDefenseSubtype[]; // defenseBases
  i: number; // maxIlvl
  ha: 0 | 1; // autoHolisticArmour
  hw: MetaAutoHolisticWeapon; // autoHolisticWeapon
  // [poolKey, section, text, mult, isNot(0|1)]
  m: Array<[string, MetaPresetSection, string, number, 0 | 1]>;
}

interface CompactSharedPayloadV1 {
  v: 1;
  im?: 'u' | 'm';
  u?: CompactUniquePayload;
  mp?: CompactMetaPayload;
  c: string;
  d: DefenseSubtype;
  b?: string;
  i: number;
  // [modId, multiplier, modeToken(0|1|'n'|'c1'..'c6'), minVal, tradeStatId?, pool?, affixType?, text?]
  m: Array<[string, number, CompactModModeToken, string, string?, string?, string?, string?]>;
  // Optional COUNT group min overrides { [group]: min }
  g?: CountGroupMins;
  // [targetMatchedMods, targetPerfectionPct, manualMinOverride, isMinCleared(0|1)]
  t: [number, number, string, 0 | 1];
  f: Partial<QuickTradeFilters>;
  // Optional Holistic Target tuple: [mode, perfectionPct, prefixOverride, asOverride, excludeInflatingRunes(0|1)?]
  h?: [HolisticTargetMode, number, HolisticPrefixOverride, HolisticAsOverride, (0 | 1)?];
}

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(encoded: string): string {
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);

  if (typeof atob === 'function') {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }
  return Buffer.from(padded, 'base64').toString('utf8');
}

/**
 * Strips default/empty quick filter fields so shared URLs stay compact while
 * explicitly preserving every user-configured filter (including status/rarity).
 */
function compactQuickFilters(filters: QuickTradeFilters): Partial<QuickTradeFilters> {
  const out: Partial<QuickTradeFilters> = {
    status: filters.status,
    rarity: filters.rarity,
    corrupted: filters.corrupted,
    sort: filters.sort,
  };
  if (filters.league.trim()) out.league = filters.league.trim();
  if (filters.maxPrice.trim()) {
    out.maxPrice = filters.maxPrice.trim();
    out.currency = filters.currency;
  }
  if (filters.openPrefix) out.openPrefix = true;
  if (filters.openSuffix) out.openSuffix = true;
  if (filters.minDps.trim()) out.minDps = filters.minDps.trim();
  if (filters.minPdps.trim()) out.minPdps = filters.minPdps.trim();
  if (filters.minEdps.trim()) out.minEdps = filters.minEdps.trim();
  if (filters.minArmour.trim()) out.minArmour = filters.minArmour.trim();
  if (filters.minEvasion.trim()) out.minEvasion = filters.minEvasion.trim();
  if (filters.minEnergyShield.trim()) out.minEnergyShield = filters.minEnergyShield.trim();
  if (filters.minSpirit.trim()) out.minSpirit = filters.minSpirit.trim();
  if (filters.minSockets.trim()) out.minSockets = filters.minSockets.trim();
  if ((filters.maxSockets ?? '').trim()) out.maxSockets = filters.maxSockets.trim();
  if (filters.maxReqLvl.trim()) out.maxReqLvl = filters.maxReqLvl.trim();
  if (filters.maxReqStr.trim()) out.maxReqStr = filters.maxReqStr.trim();
  if (filters.maxReqDex.trim()) out.maxReqDex = filters.maxReqDex.trim();
  if (filters.maxReqInt.trim()) out.maxReqInt = filters.maxReqInt.trim();
  return out;
}

/**
 * Serializes the current editor configuration into a compact URL-safe `#s=...` hash.
 */
export function encodeSharedSetupToHash(input: {
  itemMode?: AppItemMode;
  uniqueConfig?: SavedUniqueConfig;
  metaConfig?: SavedMetaPresetConfig;
  categoryId: string;
  defenseSubtype: DefenseSubtype;
  baseType?: string;
  maxIlvl: number;
  selectedMods: SelectedModConfig[];
  countGroupMins?: CountGroupMins;
  categoryModById: Map<string, ModDefinition>;
  manualMappings: ManualStatMappings;
  threshold: ThresholdSettings;
  filters: QuickTradeFilters;
  holisticTarget?: HolisticTargetState;
}): string {
  const cleanBaseType = (input.baseType ?? '').trim();
  const cleanCountMins = normalizeCountGroupMins(input.countGroupMins);
  const cleanHolistic = normalizeHolisticTarget(input.holisticTarget);
  const isMeta = input.itemMode === 'meta' && Boolean(input.metaConfig);
  const isUnique = !isMeta && input.itemMode === 'unique' && Boolean(input.uniqueConfig);
  const uCfg = isUnique ? input.uniqueConfig! : undefined;
  const mCfg = isMeta ? input.metaConfig! : undefined;

  const payload: CompactSharedPayloadV1 = {
    v: 1,
    ...(mCfg
      ? {
          im: 'm' as const,
          mp: {
            g: mCfg.gearScopeCategories,
            db: mCfg.defenseBases,
            i: Math.max(1, Math.min(85, Math.round(mCfg.maxIlvl))),
            ha: mCfg.autoHolisticArmour === 'on' ? 1 : 0,
            hw: mCfg.autoHolisticWeapon,
            m: mCfg.selectedMods.map((sel) => [
              sel.poolKey,
              sel.section,
              sel.text,
              Number.isFinite(sel.multiplier) ? sel.multiplier : 1,
              sel.mode === 'not' ? 1 : 0,
            ]),
          },
        }
      : uCfg
        ? {
            im: 'u' as const,
            u: {
              id: uCfg.uniqueId,
              n: uCfg.uniqueName,
              b: uCfg.baseType,
              vr: uCfg.variant,
              s: uCfg.selectedStats.map((st) => [
                st.statLineId,
                Number.isFinite(st.multiplier) ? st.multiplier : 1,
                st.direction === 'down' ? 'd' : 'u',
                st.required ? 1 : 0,
                st.required && st.reqValue ? st.reqValue.trim() : '',
              ]),
              p: Math.max(0, Math.min(100, Math.round(uCfg.perfectionPct))),
              ...(uCfg.manualMinOverride?.trim() ? { mo: uCfg.manualMinOverride.trim() } : {}),
              ...(uCfg.isMinCleared ? { cl: 1 } : {}),
            },
          }
        : {}),
    c: input.categoryId,
    d: input.defenseSubtype,
    ...(cleanBaseType ? { b: cleanBaseType } : {}),
    i: Math.max(1, Math.min(85, Math.round(input.maxIlvl))),
    m: input.selectedMods.map((sel) => {
      const mod = input.categoryModById.get(sel.modId);
      const primaryRepoeKey = mod ? getPrimaryRepoeStatKey(mod) : undefined;
      const statId = mod
        ? input.manualMappings[mod.id]?.statId ??
          (primaryRepoeKey
            ? input.manualMappings[getRepoeManualMappingKey(primaryRepoeKey)]?.statId
            : undefined) ??
          mod.tradeStatId ??
          ''
        : '';
      const resolved = resolveModConstraintMode(sel);
      const modeToken: CompactModModeToken =
        resolved.mode === 'req'
          ? 1
          : resolved.mode === 'not'
            ? 'n'
            : resolved.mode === 'count'
              ? (`c${resolved.countGroup ?? 1}` as CompactModModeToken)
              : 0;
      const keepMin = resolved.mode === 'req' || resolved.mode === 'count';
      const entry: [string, number, CompactModModeToken, string, string?, string?, string?, string?] = [
        sel.modId,
        Number.isFinite(sel.multiplier) ? sel.multiplier : 1,
        modeToken,
        keepMin && sel.reqMin ? sel.reqMin.trim() : '',
      ];
      if (mod) {
        entry.push(statId || undefined, mod.pool, mod.affixType, mod.text);
      }
      return entry;
    }),
    ...(Object.keys(cleanCountMins).length > 0 ? { g: cleanCountMins } : {}),
    t: [
      input.threshold.targetMatchedMods,
      input.threshold.targetPerfectionPct,
      input.threshold.manualMinOverride,
      input.threshold.isMinCleared ? 1 : 0,
    ],
    f: compactQuickFilters(input.filters),
    ...(cleanHolistic.mode !== 'off'
      ? {
          h: (cleanHolistic.excludeInflatingRunes === false
            ? [
                cleanHolistic.mode,
                cleanHolistic.perfectionPct,
                cleanHolistic.prefixOverride,
                cleanHolistic.asOverride,
                0,
              ]
            : [
                cleanHolistic.mode,
                cleanHolistic.perfectionPct,
                cleanHolistic.prefixOverride,
                cleanHolistic.asOverride,
              ]) as [HolisticTargetMode, number, HolisticPrefixOverride, HolisticAsOverride, (0 | 1)?],
        }
      : {}),
  };

  return `${SHARE_HASH_PREFIX}${toBase64Url(JSON.stringify(payload))}`;
}

/**
 * Decodes and validates a `#s=...` URL hash into a `SharedSetupState`.
 * Returns `null` if the hash is absent or malformed.
 */
export function decodeSharedSetupFromHash(hash: string): SharedSetupState | null {
  if (!hash || !hash.startsWith(SHARE_HASH_PREFIX)) return null;
  const encoded = hash.slice(SHARE_HASH_PREFIX.length).trim();
  if (!encoded) return null;

  try {
    const rawJson = fromBase64Url(encoded);
    const parsed = JSON.parse(rawJson) as Partial<CompactSharedPayloadV1>;
    if (!parsed || typeof parsed !== 'object' || parsed.v !== 1) return null;
    if (typeof parsed.c !== 'string' || !parsed.c.trim()) return null;

    const defenseSubtype: DefenseSubtype = VALID_DEFENSE_SUBTYPES.has(
      parsed.d as DefenseSubtype
    )
      ? (parsed.d as DefenseSubtype)
      : 'all';

    const maxIlvl =
      typeof parsed.i === 'number' && Number.isFinite(parsed.i)
        ? Math.max(1, Math.min(85, Math.round(parsed.i)))
        : DEFAULT_MAX_ILVL;

    const rawMods = Array.isArray(parsed.m) ? parsed.m : [];
    const selectedMods: SharedModDescriptor[] = [];
    for (const row of rawMods) {
      if (!Array.isArray(row) || typeof row[0] !== 'string' || !row[0].trim()) continue;
      if (isRemovedPseudoModId(row[0])) continue;
      const mult =
        typeof row[1] === 'number' && Number.isFinite(row[1]) && row[1] >= 0 ? row[1] : 1;
      const rawFlag = row[2];
      let mode: ModConstraintMode = 'weighted';
      let countGroup: number | undefined;
      if (rawFlag === 1) {
        mode = 'req';
      } else if (rawFlag === 'n') {
        mode = 'not';
      } else if (typeof rawFlag === 'string' && /^c[1-6]$/.test(rawFlag)) {
        mode = 'count';
        countGroup = Number(rawFlag.slice(1));
      }
      const reqMin = typeof row[3] === 'string' ? row[3].trim() : '';
      const keepMin = (mode === 'req' || mode === 'count') && reqMin !== '';
      selectedMods.push({
        modId: row[0],
        multiplier: mult,
        ...(mode !== 'weighted' ? { mode } : {}),
        ...(mode === 'count' && countGroup !== undefined ? { countGroup } : {}),
        ...(mode === 'req' ? { required: true } : {}),
        ...(keepMin ? { reqMin } : {}),
        ...(typeof row[4] === 'string' && row[4] ? { tradeStatId: row[4] } : {}),
        ...(typeof row[5] === 'string' && row[5] ? { pool: row[5] } : {}),
        ...(typeof row[6] === 'string' && row[6] ? { affixType: row[6] } : {}),
        ...(typeof row[7] === 'string' && row[7] ? { text: row[7] } : {}),
      });
    }

    const rawThreshold = Array.isArray(parsed.t) ? parsed.t : null;
    const threshold: ThresholdSettings = rawThreshold
      ? {
          targetMatchedMods:
            typeof rawThreshold[0] === 'number' && rawThreshold[0] >= 1 && rawThreshold[0] <= 6
              ? Math.round(rawThreshold[0])
              : DEFAULT_THRESHOLD_SETTINGS.targetMatchedMods,
          targetPerfectionPct:
            typeof rawThreshold[1] === 'number' && rawThreshold[1] >= 0 && rawThreshold[1] <= 100
              ? Math.round(rawThreshold[1])
              : DEFAULT_THRESHOLD_SETTINGS.targetPerfectionPct,
          manualMinOverride: typeof rawThreshold[2] === 'string' ? rawThreshold[2] : '',
          isMinCleared: rawThreshold[3] === 1,
        }
      : { ...DEFAULT_THRESHOLD_SETTINGS };

    const filters: Partial<QuickTradeFilters> =
      parsed.f && typeof parsed.f === 'object'
        ? normalizeQuickTradeFilters({
            ...DEFAULT_QUICK_FILTERS,
            ...parsed.f,
          })
        : { ...DEFAULT_QUICK_FILTERS };

    const baseType = typeof parsed.b === 'string' ? parsed.b.trim() : '';
    const countGroupMins = normalizeCountGroupMins(parsed.g);
    const rawH = Array.isArray(parsed.h) ? parsed.h : null;
    const holisticTarget = rawH
      ? normalizeHolisticTarget({
          mode: rawH[0] as HolisticTargetMode,
          perfectionPct: typeof rawH[1] === 'number' ? rawH[1] : undefined,
          prefixOverride: rawH[2] as HolisticPrefixOverride,
          asOverride: rawH[3] as HolisticAsOverride,
          excludeInflatingRunes: rawH[4] === 0 ? false : true,
        })
      : normalizeHolisticTarget(null);

    let uniqueConfig: SavedUniqueConfig | undefined;
    if (parsed.im === 'u' && parsed.u && typeof parsed.u === 'object') {
      const rawU = parsed.u;
      const statsList = Array.isArray(rawU.s)
        ? rawU.s
            .filter((row): row is [string, number, 'u' | 'd', 0 | 1, string] =>
              Array.isArray(row) && typeof row[0] === 'string' && row[0].trim().length > 0
            )
            .map((row) => ({
              statLineId: row[0],
              multiplier:
                typeof row[1] === 'number' && Number.isFinite(row[1]) && row[1] >= 0 ? row[1] : 1,
              direction: (row[2] === 'd' ? 'down' : 'up') as UniqueRollDirection,
              ...(row[3] === 1 ? { required: true } : {}),
              ...(row[3] === 1 && typeof row[4] === 'string' && row[4].trim()
                ? { reqValue: row[4].trim() }
                : {}),
            }))
        : [];
      uniqueConfig = normalizeSavedUniqueConfig({
        uniqueId: rawU.id,
        uniqueName: rawU.n,
        baseType: rawU.b,
        variant: rawU.vr,
        selectedStats: statsList,
        vaalMods: selectedMods.map((m) => ({
          modId: m.modId,
          multiplier: m.multiplier,
          ...(m.mode ? { mode: m.mode } : {}),
          ...(m.countGroup !== undefined ? { countGroup: m.countGroup } : {}),
          ...(m.required ? { required: true } : {}),
          ...(m.reqMin ? { reqMin: m.reqMin } : {}),
        })),
        vaalCountGroupMins: countGroupMins,
        perfectionPct: rawU.p,
        manualMinOverride: rawU.mo,
        isMinCleared: rawU.cl === 1,
      });
    }

    let metaConfig: SavedMetaPresetConfig | undefined;
    if (parsed.im === 'm' && parsed.mp && typeof parsed.mp === 'object') {
      const rawMp = parsed.mp;
      const metaMods: SavedMetaPresetConfig['selectedMods'] = Array.isArray(rawMp.m)
        ? rawMp.m
            .filter(
              (row): row is [string, MetaPresetSection, string, number, 0 | 1] =>
                Array.isArray(row) && typeof row[0] === 'string' && row[0].trim().length > 0
            )
            .map((row) => ({
              poolKey: row[0],
              section: row[1],
              text: typeof row[2] === 'string' ? row[2] : row[0],
              multiplier:
                typeof row[3] === 'number' && Number.isFinite(row[3]) && row[3] >= 0 ? row[3] : 1,
              mode: (row[4] === 1 ? 'not' : 'weighted') as MetaModMode,
            }))
        : [];
      metaConfig = normalizeSavedMetaConfig({
        gearScopeCategories: rawMp.g,
        defenseBases: rawMp.db,
        maxIlvl: rawMp.i,
        autoHolisticArmour: rawMp.ha === 1 ? 'on' : 'off',
        autoHolisticWeapon: rawMp.hw,
        selectedMods: metaMods,
      });
    }

    return {
      ...(metaConfig
        ? { itemMode: 'meta' as const, metaConfig }
        : uniqueConfig
          ? { itemMode: 'unique' as const, uniqueConfig }
          : { itemMode: 'rare' as const }),
      categoryId: parsed.c.trim(),
      defenseSubtype,
      baseType,
      maxIlvl,
      selectedMods,
      countGroupMins,
      threshold,
      filters,
      holisticTarget,
    };
  } catch {
    return null;
  }
}

/**
 * Resolves saved or shared `selectedMods` against the active database's `categoryMods`.
 * Supports:
 * 1. Exact `modId` matches
 * 2. Semantic starter/portable IDs (`semantic::<categoryId>::<pool>::<tradeStatId>`)
 * 3. Fallback matching by `tradeStatId` (preferring matching `pool` & `affixType`) or normalized mod text
 * so example presets and shared `#s=...` links work seamlessly across Starter Demo and Full RePoE databases.
 */
export function resolveSelectedModsForCategory(
  descriptors: Array<
    Pick<
      SharedModDescriptor,
      | 'modId'
      | 'multiplier'
      | 'mode'
      | 'countGroup'
      | 'required'
      | 'reqMin'
      | 'tradeStatId'
      | 'pool'
      | 'affixType'
      | 'text'
    >
  >,
  categoryMods: ModDefinition[],
  manualMappings: ManualStatMappings = {}
): SelectedModConfig[] {
  const byId = new Map<string, ModDefinition>();
  for (const mod of categoryMods) {
    byId.set(mod.id, mod);
  }

  const resolved: SelectedModConfig[] = [];
  const seenResolvedIds = new Set<string>();

  for (const item of descriptors) {
    if (isRemovedPseudoModId(item.modId)) continue;
    let matchedMod: ModDefinition | undefined = byId.get(item.modId);

    // Parse portable semantic ID format: semantic::<categoryId>::<pool>::<tradeStatId>
    let targetPool = item.pool;
    let targetStatId = item.tradeStatId;
    if (!matchedMod && item.modId.startsWith('semantic::')) {
      const parts = item.modId.split('::');
      if (parts.length >= 4) {
        targetPool = targetPool ?? parts[2];
        targetStatId = targetStatId ?? parts.slice(3).join('::');
      }
    }

    // Fallback 1: Match by Trade Stat ID (preferring same pool & affixType)
    if (!matchedMod && targetStatId) {
      const statMatches = categoryMods.filter((m) => {
        const primaryKey = getPrimaryRepoeStatKey(m);
        const effectiveId =
          manualMappings[m.id]?.statId ??
          (primaryKey ? manualMappings[getRepoeManualMappingKey(primaryKey)]?.statId : undefined) ??
          m.tradeStatId;
        return effectiveId === targetStatId;
      });
      if (statMatches.length > 0) {
        matchedMod =
          statMatches.find(
            (m) =>
              (!targetPool || m.pool === targetPool) &&
              (!item.affixType || m.affixType === item.affixType)
          ) ??
          statMatches.find((m) => !targetPool || m.pool === targetPool) ??
          statMatches[0];
      }
    }

    // Fallback 2: Match by normalized display text
    if (!matchedMod && item.text) {
      const targetNorm = normalizeStatTemplate(item.text);
      const textMatches = categoryMods.filter(
        (m) => normalizeStatTemplate(m.text) === targetNorm
      );
      if (textMatches.length > 0) {
        matchedMod =
          textMatches.find(
            (m) =>
              (!targetPool || m.pool === targetPool) &&
              (!item.affixType || m.affixType === item.affixType)
          ) ??
          textMatches.find((m) => !targetPool || m.pool === targetPool) ??
          textMatches[0];
      }
    }

    const finalId = matchedMod ? matchedMod.id : item.modId;
    if (seenResolvedIds.has(finalId)) continue;
    seenResolvedIds.add(finalId);

    const resolvedMode = resolveModConstraintMode(item);
    resolved.push({
      modId: finalId,
      multiplier: item.multiplier,
      mode: resolvedMode.mode,
      ...(resolvedMode.mode === 'count' && resolvedMode.countGroup !== undefined
        ? { countGroup: resolvedMode.countGroup }
        : {}),
      required: resolvedMode.mode === 'req',
      reqMin: item.reqMin ?? '',
    });
  }

  return resolved;
}
