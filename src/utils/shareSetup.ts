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
  ParetoStepPct,
  ParetoSweepState,
  QuickTradeFilters,
  SavedCustomConfig,
  SavedMetaPresetConfig,
  SavedUniqueConfig,
  SelectedModConfig,
  ThresholdSettings,
  UniqueRollDirection,
} from '../types/poe2';
import { isWaystoneCategory } from '../data/categories';
import { normalizeSavedCustomConfig } from './customModeEngine';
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
import { parseBoundedInt } from './numberInput';
import { normalizeParetoSweepState } from './paretoSweepEngine';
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
  customConfig?: SavedCustomConfig;
  categoryId: string;
  defenseSubtype: DefenseSubtype;
  baseType: string;
  maxIlvl: number;
  selectedMods: SharedModDescriptor[];
  countGroupMins: CountGroupMins;
  threshold: ThresholdSettings;
  filters: Partial<QuickTradeFilters>;
  holisticTarget: HolisticTargetState;
  paretoSweep?: ParetoSweepState;
}

type CompactModModeToken = 0 | 1 | 'n' | 'c1' | 'c2' | 'c3' | 'c4' | 'c5' | 'c6';

interface CompactUniquePayload {
  id: string;
  n: string;
  b: string;
  vr: number;
  // [statLineId, mult, dir('u'|'d'), req(0|1), reqVal, excluded?(1)]
  s: Array<[string, number, 'u' | 'd', 0 | 1, string, (1)?]>;
  p: number;
  tn?: number;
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

interface CompactCustomPayload {
  c: string | null; // categoryId
  n: string; // itemNameOrBase
  f: 's' | 'd'; // 's' = standard, 'd' = span
  tn: number | 'a'; // targetN ('a' = 'all')
  p: number; // perfectionPct
  mo?: string;
  cl?: 1;
  // [id, label, tradeStatId, min, max, mult, mode('w'|'r'|'n'), reqMin, enabled(0|1)]
  r: Array<[string, string, string, number, number, number, 'w' | 'r' | 'n', string, 0 | 1]>;
}

interface CompactSharedPayloadV1 {
  v: 1;
  im?: 'u' | 'm' | 'c';
  u?: CompactUniquePayload;
  mp?: CompactMetaPayload;
  cu?: CompactCustomPayload;
  c: string;
  d: DefenseSubtype;
  b?: string;
  i: number;
  // [modId, multiplier, modeToken(0|1|'n'|'c1'..'c6'), minVal, tradeStatId?, pool?, affixType?, text?]
  m: Array<[string, number, CompactModModeToken, string, string?, string?, string?, string?]>;
  // Optional COUNT group min overrides { [group]: min }
  g?: CountGroupMins;
  // [targetMatchedMods, targetPerfectionPct, manualMinOverride, isMinCleared(0|1), waystoneMinScore?]
  t: [number, number, string, 0 | 1, string?];
  f: Partial<QuickTradeFilters>;
  // Optional Holistic Target tuple: [mode, perfectionPct, prefixOverride, asOverride, excludeInflatingRunes(0|1)?]
  h?: [HolisticTargetMode, number, HolisticPrefixOverride, HolisticAsOverride, (0 | 1)?];
  // Optional Pareto Sweep tuple: [enabled(0|1), hybridTargetPct, holisticWeightPct, stepPct, floorPct]
  ps?: [0 | 1, number, number, ParetoStepPct, number];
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
  const cleanModMin = parseBoundedInt(filters.modifiersMin, 0, 12);
  const cleanModMax = parseBoundedInt(filters.modifiersMax, 0, 12);
  if (cleanModMin !== null) out.modifiersMin = String(cleanModMin);
  if (cleanModMax !== null) out.modifiersMax = String(cleanModMax);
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
  const cleanTierMin = parseBoundedInt(filters.waystoneTierMin, 1, 16);
  const cleanTierMax = parseBoundedInt(filters.waystoneTierMax, 1, 16);
  if (cleanTierMin !== null) out.waystoneTierMin = String(cleanTierMin);
  if (cleanTierMax !== null) out.waystoneTierMax = String(cleanTierMax);
  if ((filters.waystoneDropChanceMin ?? '').trim()) {
    out.waystoneDropChanceMin = (filters.waystoneDropChanceMin ?? '').trim();
  }
  if ((filters.waystonePackSizeMin ?? '').trim()) {
    out.waystonePackSizeMin = (filters.waystonePackSizeMin ?? '').trim();
  }
  if ((filters.waystoneItemRarityMin ?? '').trim()) {
    out.waystoneItemRarityMin = (filters.waystoneItemRarityMin ?? '').trim();
  }
  if ((filters.waystoneRareMonstersMin ?? '').trim()) {
    out.waystoneRareMonstersMin = (filters.waystoneRareMonstersMin ?? '').trim();
  }
  if ((filters.waystoneMagicMonstersMin ?? '').trim()) {
    out.waystoneMagicMonstersMin = (filters.waystoneMagicMonstersMin ?? '').trim();
  }
  const cleanRevives = parseBoundedInt(filters.waystoneRevivesMin, 1, 6);
  if (cleanRevives !== null) out.waystoneRevivesMin = String(cleanRevives);
  return out;
}

/**
 * Serializes the current editor configuration into a compact URL-safe `#s=...` hash.
 */
export function encodeSharedSetupToHash(input: {
  itemMode?: AppItemMode;
  uniqueConfig?: SavedUniqueConfig;
  metaConfig?: SavedMetaPresetConfig;
  customConfig?: SavedCustomConfig;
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
  paretoSweep?: ParetoSweepState;
}): string {
  const cleanBaseType = (input.baseType ?? '').trim();
  const cleanCountMins = normalizeCountGroupMins(input.countGroupMins);
  const cleanHolistic = normalizeHolisticTarget(input.holisticTarget);
  const cleanPareto = input.paretoSweep ? normalizeParetoSweepState(input.paretoSweep) : undefined;
  const isMeta = input.itemMode === 'meta' && Boolean(input.metaConfig);
  const isUnique = !isMeta && input.itemMode === 'unique' && Boolean(input.uniqueConfig);
  const isCustom = !isMeta && !isUnique && input.itemMode === 'custom' && Boolean(input.customConfig);
  const uCfg = isUnique ? input.uniqueConfig! : undefined;
  const mCfg = isMeta ? input.metaConfig! : undefined;
  const cCfg = isCustom ? input.customConfig! : undefined;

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
              s: uCfg.selectedStats.map((st) => {
                const row: [string, number, 'u' | 'd', 0 | 1, string, (1)?] = [
                  st.statLineId,
                  Number.isFinite(st.multiplier) ? st.multiplier : 1,
                  st.direction === 'down' ? 'd' : 'u',
                  !st.excluded && st.required ? 1 : 0,
                  !st.excluded && st.required && st.reqValue ? st.reqValue.trim() : '',
                ];
                if (st.excluded) row.push(1);
                return row;
              }),
              p: Math.max(0, Math.min(100, Math.round(uCfg.perfectionPct))),
              ...(uCfg.targetMatchedMods !== undefined ? { tn: uCfg.targetMatchedMods } : {}),
              ...(uCfg.manualMinOverride?.trim() ? { mo: uCfg.manualMinOverride.trim() } : {}),
              ...(uCfg.isMinCleared ? { cl: 1 } : {}),
            },
          }
        : cCfg
          ? {
              im: 'c' as const,
              cu: {
                c: cCfg.categoryId,
                n: cCfg.itemNameOrBase,
                f: cCfg.formula === 'span' ? 'd' : 's',
                tn: cCfg.targetN === 'all' ? 'a' : cCfg.targetN,
                p: Math.max(0, Math.min(100, Math.round(cCfg.perfectionPct))),
                ...(cCfg.manualMinOverride?.trim() ? { mo: cCfg.manualMinOverride.trim() } : {}),
                ...(cCfg.isMinCleared ? { cl: 1 } : {}),
                r: cCfg.rows.map((r) => [
                  r.id,
                  r.label,
                  r.tradeStatId ?? '',
                  r.min,
                  r.max,
                  r.multiplier,
                  r.mode === 'req' ? 'r' : r.mode === 'not' ? 'n' : 'w',
                  r.mode === 'req' ? (r.reqMin ?? '') : '',
                  r.enabled ? 1 : 0,
                ]),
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
    t:
      (input.threshold.waystoneMinScore ?? '').trim() !== ''
        ? [
            input.threshold.targetMatchedMods,
            input.threshold.targetPerfectionPct,
            input.threshold.manualMinOverride,
            input.threshold.isMinCleared ? 1 : 0,
            (input.threshold.waystoneMinScore ?? '').trim(),
          ]
        : [
            input.threshold.targetMatchedMods,
            input.threshold.targetPerfectionPct,
            input.threshold.manualMinOverride,
            input.threshold.isMinCleared ? 1 : 0,
          ],
    f: compactQuickFilters(input.filters),
    ...(cleanHolistic.mode !== 'off'
      ? {
          h: (cleanHolistic.excludeInflatingRunes === true
            ? [
                cleanHolistic.mode,
                cleanHolistic.perfectionPct,
                cleanHolistic.prefixOverride,
                cleanHolistic.asOverride,
                1,
              ]
            : [
                cleanHolistic.mode,
                cleanHolistic.perfectionPct,
                cleanHolistic.prefixOverride,
                cleanHolistic.asOverride,
              ]) as [HolisticTargetMode, number, HolisticPrefixOverride, HolisticAsOverride, (0 | 1)?],
        }
      : {}),
    ...(!isMeta && !isUnique && cleanPareto?.enabled
      ? {
          ps: [
            1,
            cleanPareto.hybridTargetPct,
            cleanPareto.holisticWeightPct,
            cleanPareto.stepPct,
            cleanPareto.floorPct,
          ] as [0 | 1, number, number, ParetoStepPct, number],
        }
      : {}),
  };

  return `${SHARE_HASH_PREFIX}${toBase64Url(JSON.stringify(payload))}`;
}

const MAX_SHARE_HASH_LENGTH = 32768;
const MAX_SHARED_ITEMS = 128;
const MAX_SHARED_STRING_LEN = 256;

function clampSharedString(raw: unknown, maxLen = MAX_SHARED_STRING_LEN): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function clampSharedMultiplier(raw: unknown, allowNegative = false): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 1;
  if (allowNegative) {
    return Math.max(-100, Math.min(100, raw));
  }
  if (raw < 0) return 1;
  return Math.min(100, raw);
}

/**
 * Decodes and validates a `#s=...` URL hash into a `SharedSetupState`.
 * Returns `null` if the hash is absent, oversized, or malformed.
 */
export function decodeSharedSetupFromHash(hash: string): SharedSetupState | null {
  if (typeof hash !== 'string' || !hash.startsWith(SHARE_HASH_PREFIX)) return null;
  if (hash.length > MAX_SHARE_HASH_LENGTH) return null;
  const encoded = hash.slice(SHARE_HASH_PREFIX.length).trim();
  if (!encoded || encoded.length > MAX_SHARE_HASH_LENGTH) return null;
  if (!/^[A-Za-z0-9\-_=]+$/.test(encoded)) return null;

  try {
    const rawJson = fromBase64Url(encoded);
    if (!rawJson || rawJson.length > MAX_SHARE_HASH_LENGTH * 2) return null;
    const parsed = JSON.parse(rawJson) as Partial<CompactSharedPayloadV1>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || parsed.v !== 1) {
      return null;
    }

    const cleanCategoryId = clampSharedString(parsed.c, 96);
    if (!cleanCategoryId) return null;

    if (parsed.im !== undefined && parsed.im !== 'u' && parsed.im !== 'm' && parsed.im !== 'c') {
      return null;
    }

    const defenseSubtype: DefenseSubtype = VALID_DEFENSE_SUBTYPES.has(
      parsed.d as DefenseSubtype
    )
      ? (parsed.d as DefenseSubtype)
      : 'all';

    const maxIlvl =
      typeof parsed.i === 'number' && Number.isFinite(parsed.i)
        ? Math.max(1, Math.min(85, Math.round(parsed.i)))
        : DEFAULT_MAX_ILVL;

    const isWaystone = isWaystoneCategory(cleanCategoryId);
    const rawMods = Array.isArray(parsed.m) ? parsed.m.slice(0, MAX_SHARED_ITEMS) : [];
    const selectedMods: SharedModDescriptor[] = [];
    for (const row of rawMods) {
      if (!Array.isArray(row)) continue;
      const modId = clampSharedString(row[0], 180);
      if (!modId) continue;
      if (isRemovedPseudoModId(modId)) continue;
      const mult = clampSharedMultiplier(row[1], isWaystone);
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
      const reqMin = clampSharedString(row[3], 32);
      const keepMin = (mode === 'req' || mode === 'count') && reqMin !== '';
      const tradeStatId = clampSharedString(row[4], 128);
      const pool = clampSharedString(row[5], 32);
      const affixType = clampSharedString(row[6], 32);
      const text = clampSharedString(row[7], MAX_SHARED_STRING_LEN);
      selectedMods.push({
        modId,
        multiplier: mult,
        ...(mode !== 'weighted' ? { mode } : {}),
        ...(mode === 'count' && countGroup !== undefined ? { countGroup } : {}),
        ...(mode === 'req' ? { required: true } : {}),
        ...(keepMin ? { reqMin } : {}),
        ...(tradeStatId ? { tradeStatId } : {}),
        ...(pool ? { pool } : {}),
        ...(affixType ? { affixType } : {}),
        ...(text ? { text } : {}),
      });
    }

    const rawThreshold = Array.isArray(parsed.t) ? parsed.t : null;
    const threshold: ThresholdSettings = rawThreshold
      ? {
          targetMatchedMods:
            typeof rawThreshold[0] === 'number' &&
            Number.isFinite(rawThreshold[0]) &&
            rawThreshold[0] >= 1 &&
            rawThreshold[0] <= 6
              ? Math.round(rawThreshold[0])
              : DEFAULT_THRESHOLD_SETTINGS.targetMatchedMods,
          targetPerfectionPct:
            typeof rawThreshold[1] === 'number' &&
            Number.isFinite(rawThreshold[1]) &&
            rawThreshold[1] >= 0 &&
            rawThreshold[1] <= 100
              ? Math.round(rawThreshold[1])
              : DEFAULT_THRESHOLD_SETTINGS.targetPerfectionPct,
          manualMinOverride: clampSharedString(rawThreshold[2], 32),
          isMinCleared: rawThreshold[3] === 1,
          waystoneMinScore: clampSharedString(rawThreshold[4], 32),
        }
      : { ...DEFAULT_THRESHOLD_SETTINGS };

    const rawSharedFilters =
      parsed.f && typeof parsed.f === 'object' && !Array.isArray(parsed.f)
        ? (parsed.f as Record<string, unknown>)
        : null;
    const sanitizeSharedModBound = (val: unknown): string => {
      if (typeof val === 'number') {
        return Number.isSafeInteger(val) && val >= 0 && val <= 12 ? String(val) : '';
      }
      if (typeof val === 'string') {
        const parsedInt = parseBoundedInt(val, 0, 12);
        return parsedInt !== null ? String(parsedInt) : '';
      }
      return '';
    };
    const sanitizeSharedBoundedInt = (val: unknown, min: number, max: number): string => {
      if (typeof val === 'number') {
        return Number.isSafeInteger(val) && val >= min && val <= max ? String(val) : '';
      }
      if (typeof val === 'string') {
        const parsedInt = parseBoundedInt(val, min, max);
        return parsedInt !== null ? String(parsedInt) : '';
      }
      return '';
    };
    const filters: Partial<QuickTradeFilters> = rawSharedFilters
      ? normalizeQuickTradeFilters({
          ...DEFAULT_QUICK_FILTERS,
          ...(rawSharedFilters as Partial<QuickTradeFilters>),
          modifiersMin: sanitizeSharedModBound(rawSharedFilters.modifiersMin),
          modifiersMax: sanitizeSharedModBound(rawSharedFilters.modifiersMax),
          waystoneTierMin: sanitizeSharedBoundedInt(rawSharedFilters.waystoneTierMin, 1, 16),
          waystoneTierMax: sanitizeSharedBoundedInt(rawSharedFilters.waystoneTierMax, 1, 16),
          waystoneRevivesMin: sanitizeSharedBoundedInt(rawSharedFilters.waystoneRevivesMin, 1, 6),
        })
      : { ...DEFAULT_QUICK_FILTERS };

    const baseType = clampSharedString(parsed.b, 128);
    const countGroupMins = normalizeCountGroupMins(parsed.g);
    const rawH = Array.isArray(parsed.h) ? parsed.h : null;
    const holisticTarget = rawH
      ? normalizeHolisticTarget({
          mode: rawH[0] as HolisticTargetMode,
          perfectionPct:
            typeof rawH[1] === 'number' && Number.isFinite(rawH[1]) ? rawH[1] : undefined,
          prefixOverride: rawH[2] as HolisticPrefixOverride,
          asOverride: rawH[3] as HolisticAsOverride,
          excludeInflatingRunes: rawH[4] === 1,
        })
      : normalizeHolisticTarget(null);
    const rawPs = Array.isArray(parsed.ps) ? parsed.ps : null;
    const paretoSweep =
      rawPs && rawPs[0] === 1
        ? normalizeParetoSweepState({
            enabled: true,
            hybridTargetPct: typeof rawPs[1] === 'number' ? rawPs[1] : undefined,
            holisticWeightPct: typeof rawPs[2] === 'number' ? rawPs[2] : undefined,
            stepPct: rawPs[3] as ParetoStepPct,
            floorPct: typeof rawPs[4] === 'number' ? rawPs[4] : undefined,
          })
        : undefined;

    let uniqueConfig: SavedUniqueConfig | undefined;
    if (
      parsed.im === 'u' &&
      parsed.u &&
      typeof parsed.u === 'object' &&
      !Array.isArray(parsed.u)
    ) {
      const rawU = parsed.u;
      const statsList = Array.isArray(rawU.s)
        ? rawU.s
            .slice(0, MAX_SHARED_ITEMS)
            .filter(
              (row): row is [string, number, 'u' | 'd', 0 | 1, string, (1)?] =>
                Array.isArray(row) && typeof row[0] === 'string' && row[0].trim().length > 0
            )
            .map((row) => ({
              statLineId: clampSharedString(row[0], 180),
              multiplier: clampSharedMultiplier(row[1]),
              direction: (row[2] === 'd' ? 'down' : 'up') as UniqueRollDirection,
              ...(row[5] === 1 ? { excluded: true } : {}),
              ...(row[5] !== 1 && row[3] === 1 ? { required: true } : {}),
              ...(row[5] !== 1 && row[3] === 1 && clampSharedString(row[4], 32)
                ? { reqValue: clampSharedString(row[4], 32) }
                : {}),
            }))
        : [];
      uniqueConfig = normalizeSavedUniqueConfig({
        uniqueId: clampSharedString(rawU.id, 180),
        uniqueName: clampSharedString(rawU.n, 160),
        baseType: clampSharedString(rawU.b, 128),
        variant:
          typeof rawU.vr === 'number' && Number.isFinite(rawU.vr) ? Math.max(1, Math.round(rawU.vr)) : 1,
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
        perfectionPct:
          typeof rawU.p === 'number' && Number.isFinite(rawU.p) ? rawU.p : 80,
        ...(typeof rawU.tn === 'number' && Number.isFinite(rawU.tn)
          ? { targetMatchedMods: rawU.tn }
          : {}),
        manualMinOverride: clampSharedString(rawU.mo, 32),
        isMinCleared: rawU.cl === 1,
      });
    }

    let metaConfig: SavedMetaPresetConfig | undefined;
    if (
      parsed.im === 'm' &&
      parsed.mp &&
      typeof parsed.mp === 'object' &&
      !Array.isArray(parsed.mp)
    ) {
      const rawMp = parsed.mp;
      const metaMods: SavedMetaPresetConfig['selectedMods'] = Array.isArray(rawMp.m)
        ? rawMp.m
            .slice(0, MAX_SHARED_ITEMS)
            .filter(
              (row): row is [string, MetaPresetSection, string, number, 0 | 1] =>
                Array.isArray(row) && typeof row[0] === 'string' && row[0].trim().length > 0
            )
            .map((row) => ({
              poolKey: clampSharedString(row[0], MAX_SHARED_STRING_LEN),
              section: row[1],
              text: clampSharedString(row[2], MAX_SHARED_STRING_LEN) || clampSharedString(row[0], MAX_SHARED_STRING_LEN),
              multiplier: clampSharedMultiplier(row[3]),
              mode: (row[4] === 1 ? 'not' : 'weighted') as MetaModMode,
            }))
        : [];
      metaConfig = normalizeSavedMetaConfig({
        gearScopeCategories: Array.isArray(rawMp.g) ? rawMp.g.slice(0, 64) : undefined,
        defenseBases: Array.isArray(rawMp.db) ? rawMp.db.slice(0, 12) : undefined,
        maxIlvl:
          typeof rawMp.i === 'number' && Number.isFinite(rawMp.i) ? rawMp.i : DEFAULT_MAX_ILVL,
        autoHolisticArmour: rawMp.ha === 1 ? 'on' : 'off',
        autoHolisticWeapon: rawMp.hw,
        selectedMods: metaMods,
      });
    }

    let customConfig: SavedCustomConfig | undefined;
    if (
      parsed.im === 'c' &&
      parsed.cu &&
      typeof parsed.cu === 'object' &&
      !Array.isArray(parsed.cu)
    ) {
      const rawCu = parsed.cu;
      const rows = Array.isArray(rawCu.r)
        ? rawCu.r
            .slice(0, MAX_SHARED_ITEMS)
            .filter((row): row is [string, string, string, number, number, number, 'w' | 'r' | 'n', string, 0 | 1] =>
              Array.isArray(row) && typeof row[0] === 'string'
            )
            .map((row) => ({
              id: clampSharedString(row[0], 128),
              label: clampSharedString(row[1], MAX_SHARED_STRING_LEN),
              ...(clampSharedString(row[2], 128) ? { tradeStatId: clampSharedString(row[2], 128) } : {}),
              min: Number.isFinite(Number(row[3])) ? Number(row[3]) : 0,
              max: Number.isFinite(Number(row[4])) ? Number(row[4]) : 100,
              multiplier: Number.isFinite(Number(row[5])) ? Number(row[5]) : 1,
              mode: (row[6] === 'r' ? 'req' : row[6] === 'n' ? 'not' : 'weighted') as 'weighted' | 'req' | 'not',
              ...(row[6] === 'r' && clampSharedString(row[7], 32) ? { reqMin: clampSharedString(row[7], 32) } : {}),
              enabled: row[8] !== 0,
            }))
        : [];
      customConfig = normalizeSavedCustomConfig({
        categoryId: typeof rawCu.c === 'string' ? clampSharedString(rawCu.c, 96) : '',
        itemNameOrBase: clampSharedString(rawCu.n, 160),
        formula: rawCu.f === 'd' ? 'span' : 'standard',
        targetN: rawCu.tn === 'a' ? 'all' : (rawCu.tn as SavedCustomConfig['targetN']),
        perfectionPct: typeof rawCu.p === 'number' && Number.isFinite(rawCu.p) ? rawCu.p : 70,
        manualMinOverride: clampSharedString(rawCu.mo, 32),
        isMinCleared: rawCu.cl === 1,
        rows,
      });
    }

    return {
      ...(metaConfig
        ? { itemMode: 'meta' as const, metaConfig }
        : uniqueConfig
          ? { itemMode: 'unique' as const, uniqueConfig }
          : customConfig
            ? { itemMode: 'custom' as const, customConfig }
            : { itemMode: 'rare' as const }),
      categoryId: cleanCategoryId,
      defenseSubtype,
      baseType,
      maxIlvl,
      selectedMods,
      countGroupMins,
      threshold,
      filters,
      holisticTarget,
      ...(paretoSweep ? { paretoSweep } : {}),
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
