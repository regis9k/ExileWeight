import { HEART_OF_THE_WELL_POOL_MODS } from '../data/heartOfTheWellData';
import {
  CustomFormulaMode,
  CustomModMode,
  CustomModRow,
  CustomTargetN,
  ModDatabase,
  ModDefinition,
  SavedCustomConfig,
  SelectedModConfig,
  SelectedUniqueStatConfig,
  UniqueItemRecord,
  UniqueStatLine,
  VmaxOverrides,
} from '../types/poe2';
import { resolveModConstraintMode } from './modConstraintMode';
import { parseLocaleDecimal } from './numberInput';
import { ResolvedTradeStatResult } from './statMatcher';
import {
  NotFilterEntry,
  RequiredFilterEntry,
  WeightedFilterEntry,
} from './tradeUrlBuilder';
import { ResolvedUniqueStatTradeResult } from './uniqueParser';
import { computeModRollSummary } from './weightCalculator';

export interface CustomDatabaseSearchItem {
  id: string;
  text: string;
  type: string;
  min?: number;
  max?: number;
  searchKey: string;
}

export interface CustomSummaryInput {
  rows: CustomModRow[];
  formula: CustomFormulaMode;
  targetN: CustomTargetN;
  perfectionPct: number;
  manualMinOverride?: string;
  isMinCleared?: boolean;
}

export interface CustomSummaryResult {
  perRowWeightById: Map<string, number>;
  useSpanBounds: boolean;
  hasSignedWeights: boolean;
  effectiveN: number;
  sMin: number;
  sMax: number;
  topNMax: number;
  calculatedMin: number;
  tradeMin: number | undefined;
  isManualOverride: boolean;
  weightedFilters: WeightedFilterEntry[];
  requiredFilters: RequiredFilterEntry[];
  notFilters: NotFilterEntry[];
  activeCount: number;
  mappedActiveCount: number;
  manualActiveCount: number;
  weightedActiveCount: number;
  reqActiveCount: number;
  notActiveCount: number;
  emittedStatCount: number;
}

const VALID_FORMULAS = new Set<CustomFormulaMode>(['standard', 'span']);
const VALID_TARGET_NS = new Set<CustomTargetN>([1, 2, 3, 4, 5, 6, 'all']);
const VALID_MODES = new Set<CustomModMode>(['weighted', 'req', 'not']);

const TYPE_PRIORITY: Record<string, number> = {
  explicit: 0,
  pseudo: 1,
  implicit: 2,
  enchant: 3,
  desecrated: 4,
  fractured: 5,
  sanctum: 6,
  skill: 7,
  rune: 8,
};

function round3(n: number): number {
  const r = Math.round(n * 1000) / 1000;
  return Object.is(r, -0) ? 0 : r;
}

function round1(n: number): number {
  const r = Math.round(n * 10) / 10;
  return Object.is(r, -0) ? 0 : r;
}

let customRowCounter = 0;

export function createCustomRowId(): string {
  customRowCounter += 1;
  return `crow_${Date.now().toString(36)}_${customRowCounter.toString(36)}`;
}

export function createDefaultCustomConfig(): SavedCustomConfig {
  return {
    categoryId: '',
    itemNameOrBase: '',
    formula: 'standard',
    targetN: 4,
    perfectionPct: 80,
    manualMinOverride: '',
    isMinCleared: false,
    rows: [],
  };
}

/**
 * Extracts the group prefix from a PoE 2 Trade stat ID (e.g. `explicit.stat_123` -> `explicit`).
 */
export function extractTradeStatGroup(statId?: string, fallbackType?: string): string {
  if (fallbackType && fallbackType.trim()) return fallbackType.trim().toLowerCase();
  if (!statId) return 'explicit';
  const dot = statId.indexOf('.');
  return dot > 0 ? statId.slice(0, dot).toLowerCase() : 'explicit';
}

/**
 * Builds a fast pre-indexed search catalog across `database.tradeStats` enriched with
 * RePoE `(min, max)` roll ranges from `database.modsByCategory` + Heart of the Well pool.
 * Intended to be memoized once per `database` reference so autocomplete queries execute in < 1ms.
 */
export function buildCustomDatabaseSearchIndex(
  database: ModDatabase
): CustomDatabaseSearchItem[] {
  const rangeByStatId = new Map<string, { min: number; max: number }>();

  const recordRange = (statId: string | undefined, min: number, max: number) => {
    if (!statId || !Number.isFinite(min) || !Number.isFinite(max)) return;
    const lo = Math.min(min, max);
    const hi = Math.max(min, max);
    const existing = rangeByStatId.get(statId);
    if (!existing) {
      rangeByStatId.set(statId, { min: lo, max: hi });
    } else {
      existing.min = Math.min(existing.min, lo);
      existing.max = Math.max(existing.max, hi);
    }
  };

  const extractMinRoll = (summary: ReturnType<typeof computeModRollSummary>): number => {
    let lo = Infinity;
    for (const tier of summary.availableTiers) {
      const v0 = tier.values?.[0];
      if (v0 && Number.isFinite(v0.min)) {
        lo = Math.min(lo, v0.min);
      }
    }
    return Number.isFinite(lo) ? lo : 0;
  };

  for (const modList of Object.values(database.modsByCategory ?? {})) {
    for (const mod of modList) {
      if (!mod.tradeStatId || !mod.tiers || mod.tiers.length === 0) continue;
      const summary = computeModRollSummary(mod, 100);
      const minRoll = extractMinRoll(summary);
      if (Number.isFinite(minRoll) && Number.isFinite(summary.vMax) && summary.vMax !== 0) {
        recordRange(mod.tradeStatId, minRoll, summary.vMax);
      }
    }
  }

  for (const h of HEART_OF_THE_WELL_POOL_MODS) {
    if (!rangeByStatId.has(h.tradeStatId)) {
      recordRange(h.tradeStatId, h.min, h.max);
    }
  }

  const seenIds = new Set<string>();
  const items: CustomDatabaseSearchItem[] = [];

  for (const stat of database.tradeStats ?? []) {
    if (!stat?.id || !stat.text || seenIds.has(stat.id)) continue;
    seenIds.add(stat.id);
    const range = rangeByStatId.get(stat.id);
    const type = extractTradeStatGroup(stat.id, stat.type);
    items.push({
      id: stat.id,
      text: stat.text,
      type,
      ...(range ? { min: range.min, max: range.max } : {}),
      searchKey: `${stat.text.toLowerCase()} ${stat.id.toLowerCase()} ${type}`,
    });
  }

  items.sort((a, b) => {
    const pa = TYPE_PRIORITY[a.type] ?? 99;
    const pb = TYPE_PRIORITY[b.type] ?? 99;
    if (pa !== pb) return pa - pb;
    return a.text.localeCompare(b.text);
  });

  return items;
}

/**
 * Fast tokenized search over the pre-indexed Custom Database catalog (< 1ms).
 */
export function searchCustomDatabaseStats(
  items: CustomDatabaseSearchItem[],
  query: string,
  limit = 30
): CustomDatabaseSearchItem[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return items.slice(0, limit);
  }
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return items.slice(0, limit);

  const scored: Array<{ item: CustomDatabaseSearchItem; score: number }> = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    let allMatch = true;
    for (let t = 0; t < tokens.length; t++) {
      if (!item.searchKey.includes(tokens[t])) {
        allMatch = false;
        break;
      }
    }
    if (!allMatch) continue;

    const lowerText = item.text.toLowerCase();
    let score = TYPE_PRIORITY[item.type] ?? 20;
    if (lowerText === trimmed) score -= 500;
    else if (lowerText.startsWith(trimmed)) score -= 200;
    else if (lowerText.includes(trimmed)) score -= 80;
    if (item.max !== undefined) score -= 10;
    score += lowerText.length * 0.01;
    scored.push({ item, score });
  }

  scored.sort((a, b) => a.score - b.score);
  return scored.slice(0, limit).map((s) => s.item);
}

/**
 * Computes the exact target weight `w` for a single Custom Mode row:
 * - `standard` (`100 / Max`):
 *     `refRoll = (max <= 0 && min < 0) ? min : max`; if `refRoll === 0` fallback to `1`.
 *     `w = (100 * mult) / refRoll`.
 * - `span` (`100 / (Max - Min)`):
 *     If `max > min`, `w = (100 * mult) / (max - min)`.
 *     Otherwise falls back to `standard`.
 */
export function calculateCustomRowWeight(
  row: Pick<CustomModRow, 'min' | 'max' | 'multiplier'>,
  formula: CustomFormulaMode
): number {
  const mult = Number.isFinite(row.multiplier) ? row.multiplier : 0;
  if (mult === 0) return 0;

  const min = Number.isFinite(row.min) ? row.min : 0;
  const max = Number.isFinite(row.max) ? row.max : 0;

  if (formula === 'span' && max > min) {
    return round3((100 * mult) / (max - min));
  }

  const refRoll = max <= 0 && min < 0 ? min : max;
  const denom = refRoll !== 0 && Number.isFinite(refRoll) ? refRoll : 1;
  return round3((100 * mult) / denom);
}

function computeCeilingFromRows(
  weightedRows: Array<{ row: CustomModRow; weight: number }>,
  formula: CustomFormulaMode,
  targetN: CustomTargetN
): { useSpanBounds: boolean; effectiveN: number; sMin: number; sMax: number } {
  const useSpanBounds = formula === 'span' && targetN === 'all';
  if (weightedRows.length === 0) {
    return { useSpanBounds, effectiveN: 0, sMin: 0, sMax: 0 };
  }

  if (useSpanBounds) {
    let sMin = 0;
    let sMax = 0;
    for (const { row, weight } of weightedRows) {
      const v1 = weight * row.min;
      const v2 = weight * row.max;
      sMin += Math.min(v1, v2);
      sMax += Math.max(v1, v2);
    }
    return {
      useSpanBounds: true,
      effectiveN: weightedRows.length,
      sMin: round1(sMin),
      sMax: round1(sMax),
    };
  }

  // Top-N / Standard ceiling: sum only top N positive-priority contributions (penalties with mult < 0 never inflate ceiling)
  const positiveContributions: number[] = [];
  for (const { row, weight } of weightedRows) {
    if (row.multiplier <= 0) continue;
    const bestRollContribution = Math.max(weight * row.min, weight * row.max);
    if (bestRollContribution > 0 && Number.isFinite(bestRollContribution)) {
      positiveContributions.push(bestRollContribution);
    }
  }

  positiveContributions.sort((a, b) => b - a);
  const effectiveN =
    targetN === 'all'
      ? positiveContributions.length
      : Math.min(targetN, positiveContributions.length);

  let topNSum = 0;
  for (let i = 0; i < effectiveN; i++) {
    topNSum += positiveContributions[i];
  }

  return {
    useSpanBounds: false,
    effectiveN,
    sMin: 0,
    sMax: round1(topNSum),
  };
}

/**
 * Computes full Custom Mode summary: per-row weights, Top-N / Span ceiling, Trade payload filters
 * (DB-mapped rows only), manual-row exclusion counts, and live stat-filter budget.
 */
export function calculateCustomSummary(input: CustomSummaryInput): CustomSummaryResult {
  const { rows, formula, targetN, perfectionPct, manualMinOverride, isMinCleared } = input;

  const perRowWeightById = new Map<string, number>();
  const weightedFilters: WeightedFilterEntry[] = [];
  const requiredFilters: RequiredFilterEntry[] = [];
  const notFilters: NotFilterEntry[] = [];

  const allWeightedRows: Array<{ row: CustomModRow; weight: number }> = [];
  const mappedWeightedRows: Array<{ row: CustomModRow; weight: number }> = [];

  let activeCount = 0;
  let mappedActiveCount = 0;
  let manualActiveCount = 0;
  let weightedActiveCount = 0;
  let reqActiveCount = 0;
  let notActiveCount = 0;
  let hasSignedWeights = false;

  const emittedWeightIds = new Set<string>();
  const emittedReqIds = new Set<string>();
  const emittedNotIds = new Set<string>();

  for (const row of rows) {
    const w = calculateCustomRowWeight(row, formula);
    perRowWeightById.set(row.id, w);

    if (!row.enabled) continue;
    activeCount += 1;

    const statId = row.tradeStatId?.trim() || '';
    const isMapped = statId.length > 0;
    if (isMapped) {
      mappedActiveCount += 1;
    } else {
      manualActiveCount += 1;
    }

    if (row.mode === 'not') {
      notActiveCount += 1;
      if (isMapped && !emittedNotIds.has(statId)) {
        emittedNotIds.add(statId);
        notFilters.push({ statId });
      }
      continue;
    }

    if (row.mode === 'req') {
      reqActiveCount += 1;
      if (isMapped && !emittedReqIds.has(statId)) {
        emittedReqIds.add(statId);
        const trimmedReq = (row.reqMin ?? '').trim();
        const parsedReq = trimmedReq !== '' ? parseLocaleDecimal(trimmedReq) : null;
        requiredFilters.push({
          statId,
          ...(parsedReq !== null && Number.isFinite(parsedReq) ? { min: parsedReq } : {}),
        });
      }
      continue;
    }

    if (w !== 0) {
      weightedActiveCount += 1;
      if (w < 0) hasSignedWeights = true;
      allWeightedRows.push({ row, weight: w });
      if (isMapped) {
        mappedWeightedRows.push({ row, weight: w });
        weightedFilters.push({ statId, weight: w });
        emittedWeightIds.add(statId);
      }
    }
  }

  const calcCeiling = computeCeilingFromRows(allWeightedRows, formula, targetN);
  const tradeCeiling =
    manualActiveCount === 0
      ? calcCeiling
      : computeCeilingFromRows(mappedWeightedRows, formula, targetN);

  const clampedPct = Math.max(0, Math.min(100, Number.isFinite(perfectionPct) ? perfectionPct : 0));
  const hasCalcWeighted = allWeightedRows.length > 0;
  const hasTradeWeighted = mappedWeightedRows.length > 0;

  const calculatedMin = hasCalcWeighted
    ? round1(calcCeiling.sMin + (clampedPct / 100) * (calcCeiling.sMax - calcCeiling.sMin))
    : 0;

  const tradeCalculatedMin = hasTradeWeighted
    ? round1(tradeCeiling.sMin + (clampedPct / 100) * (tradeCeiling.sMax - tradeCeiling.sMin))
    : 0;

  const trimmedManual = (manualMinOverride ?? '').trim();
  const parsedManual = trimmedManual !== '' ? parseLocaleDecimal(trimmedManual) : null;
  const isManualOverride =
    !isMinCleared && trimmedManual !== '' && parsedManual !== null && Number.isFinite(parsedManual);

  let tradeMin: number | undefined;
  if (!hasTradeWeighted || isMinCleared) {
    tradeMin = undefined;
  } else if (isManualOverride && parsedManual !== null) {
    tradeMin = parsedManual;
  } else if (clampedPct <= 0) {
    tradeMin = undefined;
  } else {
    tradeMin = tradeCalculatedMin;
  }

  const emittedStatCount =
    emittedWeightIds.size + emittedReqIds.size + emittedNotIds.size;

  return {
    perRowWeightById,
    useSpanBounds: calcCeiling.useSpanBounds,
    hasSignedWeights,
    effectiveN: calcCeiling.effectiveN,
    sMin: calcCeiling.sMin,
    sMax: calcCeiling.sMax,
    topNMax: calcCeiling.sMax,
    calculatedMin,
    tradeMin,
    isManualOverride,
    weightedFilters,
    requiredFilters,
    notFilters,
    activeCount,
    mappedActiveCount,
    manualActiveCount,
    weightedActiveCount,
    reqActiveCount,
    notActiveCount,
    emittedStatCount,
  };
}

/**
 * Formats the Custom Mode weight table as clean Excel/Sheets-ready TSV:
 * `Mod\tMin\tMax\tMult\tWeight\tMode`
 */
export function formatCustomWeightsTsv(
  rows: CustomModRow[],
  perRowWeightById: Map<string, number>
): string {
  const header = 'Mod\tMin\tMax\tMult\tWeight\tMode';
  const enabledRows = rows.filter((r) => r.enabled);
  const targetRows = enabledRows.length > 0 ? enabledRows : rows;
  const lines = targetRows.map((row) => {
    const cleanLabel = row.label.replace(/[\t\r\n]+/g, ' ').trim() || '(unnamed mod)';
    const w = row.mode === 'not' || row.mode === 'req' ? 0 : perRowWeightById.get(row.id) ?? 0;
    const modeLabel =
      row.mode === 'not'
        ? 'NOT'
        : row.mode === 'req'
          ? row.reqMin?.trim()
            ? `REQ >= ${row.reqMin.trim()}`
            : 'REQ'
          : 'Weighted';
    return `${cleanLabel}\t${row.min}\t${row.max}\t${row.multiplier}\t${w}\t${modeLabel}`;
  });
  return [header, ...lines].join('\n');
}

/**
 * 1-click bridge: Clones the currently selected Rare / Craft mods into a ready-to-edit Custom Mode config.
 */
export function cloneRareToCustomConfig(params: {
  categoryId: string;
  baseType: string;
  maxIlvl: number;
  targetMatchedMods: number;
  targetPerfectionPct: number;
  selectedMods: SelectedModConfig[];
  availableMods: ModDefinition[];
  resolvedTradeByModId: Map<string, ResolvedTradeStatResult>;
  vmaxOverrides: VmaxOverrides;
}): SavedCustomConfig {
  const {
    categoryId,
    baseType,
    maxIlvl,
    targetMatchedMods,
    targetPerfectionPct,
    selectedMods,
    availableMods,
    resolvedTradeByModId,
    vmaxOverrides,
  } = params;

  const modById = new Map<string, ModDefinition>(availableMods.map((m) => [m.id, m]));
  const rows: SavedCustomConfig['rows'] = [];

  for (const sel of selectedMods) {
    const mod = modById.get(sel.modId);
    if (!mod) continue;
    const resolved = resolvedTradeByModId.get(mod.id);
    const summary = computeModRollSummary(mod, maxIlvl);
    const override = vmaxOverrides[mod.id];
    const effectiveMax =
      typeof override === 'number' && Number.isFinite(override) && override > 0
        ? override
        : summary.vMax;
    const tierMins = summary.availableTiers
      .map((t) => t.values?.[0]?.min)
      .filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
    const effectiveMin = tierMins.length > 0 ? Math.min(...tierMins) : 0;
    const constraint = resolveModConstraintMode(sel);
    const customMode: CustomModMode =
      constraint.mode === 'not' ? 'not' : constraint.mode === 'req' ? 'req' : 'weighted';
    const statId = resolved?.statId;

    rows.push({
      id: createCustomRowId(),
      enabled: true,
      label: resolved?.statText || mod.text,
      ...(statId ? { tradeStatId: statId, tradeStatType: extractTradeStatGroup(statId) } : {}),
      min: Number.isFinite(effectiveMin) ? effectiveMin : 0,
      max: Number.isFinite(effectiveMax) && effectiveMax !== 0 ? effectiveMax : 100,
      multiplier: Number.isFinite(sel.multiplier) ? sel.multiplier : 1,
      mode: customMode,
      ...(customMode === 'req' && sel.reqMin?.trim() ? { reqMin: sel.reqMin.trim() } : {}),
    });
  }

  const clampedN = Math.max(1, Math.min(6, Math.floor(targetMatchedMods || 4))) as CustomTargetN;

  return {
    categoryId,
    itemNameOrBase: baseType.trim(),
    formula: 'standard',
    targetN: clampedN,
    perfectionPct: Math.max(0, Math.min(100, Math.round(targetPerfectionPct))),
    manualMinOverride: '',
    isMinCleared: false,
    rows,
  };
}

/**
 * 1-click bridge: Clones the currently selected Unique stats (and Vaal implicits) into a ready-to-edit Custom Mode config.
 */
export function cloneUniqueToCustomConfig(params: {
  unique: UniqueItemRecord;
  rollableStats: UniqueStatLine[];
  selectedStats: SelectedUniqueStatConfig[];
  resolvedStatByLineId: Map<string, ResolvedUniqueStatTradeResult>;
  vaalMods?: ModDefinition[];
  selectedVaalMods?: SelectedModConfig[];
  vaalResolvedTradeByModId?: Map<string, ResolvedTradeStatResult>;
  maxIlvl: number;
  vmaxOverrides: VmaxOverrides;
  targetMatchedMods?: number;
  perfectionPct: number;
}): SavedCustomConfig {
  const {
    unique,
    rollableStats,
    selectedStats,
    resolvedStatByLineId,
    vaalMods = [],
    selectedVaalMods = [],
    vaalResolvedTradeByModId,
    maxIlvl,
    vmaxOverrides,
    targetMatchedMods,
    perfectionPct,
  } = params;

  const isVariablePool = Boolean(unique.variableModPool);
  const statById = new Map<string, UniqueStatLine>(rollableStats.map((s) => [s.id, s]));
  const rows: SavedCustomConfig['rows'] = [];

  for (const sel of selectedStats) {
    const stat = statById.get(sel.statLineId);
    if (!stat) continue;
    const resolved = resolvedStatByLineId.get(stat.id);
    const statId = resolved?.statId;
    const signedMult =
      sel.direction === 'down' ? -Math.abs(sel.multiplier) : Math.abs(sel.multiplier);
    const mode: CustomModMode = sel.excluded ? 'not' : sel.required ? 'req' : 'weighted';

    rows.push({
      id: createCustomRowId(),
      enabled: true,
      label: stat.rawText,
      ...(statId ? { tradeStatId: statId, tradeStatType: extractTradeStatGroup(statId) } : {}),
      min: stat.min ?? 0,
      max: stat.max ?? 1,
      multiplier: Number.isFinite(signedMult) ? signedMult : 1,
      mode,
      ...(mode === 'req' && sel.reqValue?.trim() ? { reqMin: sel.reqValue.trim() } : {}),
    });
  }

  const vaalById = new Map<string, ModDefinition>(vaalMods.map((m) => [m.id, m]));
  for (const sel of selectedVaalMods) {
    const mod = vaalById.get(sel.modId);
    if (!mod) continue;
    const resolved = vaalResolvedTradeByModId?.get(mod.id);
    const statId = resolved?.statId;
    const summary = computeModRollSummary(mod, maxIlvl);
    const override = vmaxOverrides[mod.id];
    const effectiveMax =
      typeof override === 'number' && Number.isFinite(override) && override > 0
        ? override
        : summary.vMax;
    const constraint = resolveModConstraintMode(sel);
    const mode: CustomModMode =
      constraint.mode === 'not' ? 'not' : constraint.mode === 'req' ? 'req' : 'weighted';

    const vaalTierMins = summary.availableTiers
      .map((t) => t.values?.[0]?.min)
      .filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
    const vaalMin = vaalTierMins.length > 0 ? Math.min(...vaalTierMins) : 0;

    rows.push({
      id: createCustomRowId(),
      enabled: true,
      label: resolved?.statText || mod.text,
      ...(statId ? { tradeStatId: statId, tradeStatType: extractTradeStatGroup(statId) } : {}),
      min: vaalMin,
      max: effectiveMax || 1,
      multiplier: Number.isFinite(sel.multiplier) ? sel.multiplier : 1,
      mode,
      ...(mode === 'req' && sel.reqMin?.trim() ? { reqMin: sel.reqMin.trim() } : {}),
    });
  }

  const targetN: CustomTargetN = isVariablePool
    ? (Math.max(1, Math.min(6, Math.floor(targetMatchedMods ?? unique.maxRolledMods ?? 4))) as CustomTargetN)
    : 'all';

  return {
    categoryId: unique.categoryId || '',
    itemNameOrBase: unique.name,
    formula: isVariablePool ? 'standard' : 'span',
    targetN,
    perfectionPct: Math.max(0, Math.min(100, Math.round(perfectionPct))),
    manualMinOverride: '',
    isMinCleared: false,
    rows,
  };
}

/**
 * Sanitizes and normalizes a persisted or shared `SavedCustomConfig`.
 */
export function normalizeSavedCustomConfig(raw: unknown): SavedCustomConfig | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;

  const formula: CustomFormulaMode = VALID_FORMULAS.has(obj.formula as CustomFormulaMode)
    ? (obj.formula as CustomFormulaMode)
    : 'standard';

  const rawN = obj.targetN;
  const targetN: CustomTargetN = VALID_TARGET_NS.has(rawN as CustomTargetN)
    ? (rawN as CustomTargetN)
    : 4;

  const rawPct = typeof obj.perfectionPct === 'number' ? obj.perfectionPct : 80;
  const perfectionPct = Number.isFinite(rawPct) ? Math.max(0, Math.min(100, Math.round(rawPct))) : 80;

  const rawRows = Array.isArray(obj.rows) ? obj.rows : [];
  const rows: SavedCustomConfig['rows'] = [];
  for (const item of rawRows) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const r = item as Record<string, unknown>;
    const label = typeof r.label === 'string' ? r.label : '';
    const min = typeof r.min === 'number' && Number.isFinite(r.min) ? r.min : 0;
    const max = typeof r.max === 'number' && Number.isFinite(r.max) ? r.max : 100;
    const multiplier =
      typeof r.multiplier === 'number' && Number.isFinite(r.multiplier) ? r.multiplier : 1;
    const mode: CustomModMode = VALID_MODES.has(r.mode as CustomModMode)
      ? (r.mode as CustomModMode)
      : 'weighted';
    const tradeStatId =
      typeof r.tradeStatId === 'string' && r.tradeStatId.trim()
        ? r.tradeStatId.trim()
        : undefined;
    const tradeStatType =
      typeof r.tradeStatType === 'string' && r.tradeStatType.trim()
        ? r.tradeStatType.trim()
        : tradeStatId
          ? extractTradeStatGroup(tradeStatId)
          : undefined;
    const reqMin = typeof r.reqMin === 'string' && r.reqMin.trim() ? r.reqMin.trim() : undefined;

    rows.push({
      id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : createCustomRowId(),
      enabled: typeof r.enabled === 'boolean' ? r.enabled : true,
      label,
      ...(tradeStatId ? { tradeStatId } : {}),
      ...(tradeStatType ? { tradeStatType } : {}),
      min,
      max,
      multiplier,
      mode,
      ...(reqMin ? { reqMin } : {}),
    });
  }

  return {
    categoryId: typeof obj.categoryId === 'string' ? obj.categoryId.trim() : '',
    itemNameOrBase: typeof obj.itemNameOrBase === 'string' ? obj.itemNameOrBase.trim() : '',
    formula,
    targetN,
    perfectionPct,
    ...(typeof obj.manualMinOverride === 'string' && obj.manualMinOverride.trim()
      ? { manualMinOverride: obj.manualMinOverride.trim() }
      : {}),
    ...(obj.isMinCleared === true ? { isMinCleared: true } : {}),
    rows,
  };
}
