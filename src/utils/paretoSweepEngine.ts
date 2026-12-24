import { ParetoStepPct, ParetoSweepState } from '../types/poe2';

export type ParetoEquipField = 'dps' | 'pdps' | 'edps' | 'ar' | 'ev' | 'es';

export interface DualDefenceMaxInput {
  primaryMax: number;
  secondaryMax: number;
  primaryField?: 'ar' | 'ev' | 'es';
  secondaryField?: 'ar' | 'ev' | 'es';
}

export type HolisticMaxInput = number | DualDefenceMaxInput;

export interface GenerateParetoBandsParams {
  hybridTargetPct?: number; // T in [10, 95], default 50
  holisticWeightPct?: number; // w_H in [0, 100], step 5, default 50
  stepPct?: ParetoStepPct; // s in {5, 10, 15}, default 10
  floorPct?: number; // F in [0, 70], default 30
  holisticMax: HolisticMaxInput; // exact 100% ceiling from holisticEngine
  weightedMax: number; // exact Top-N Theoretical Max from Weighted Sum
  isDualDefenceBoth: boolean;
  isWeaponDps: boolean;
  equipField?: ParetoEquipField;
  secondaryEquipField?: ParetoEquipField;
}

export interface ParetoBand {
  index: number; // 1-based band index (1..N)
  holisticPctMin: number | null; // null when w_H === 0 (Mods-only)
  holisticPctMax: number | null; // null for top band (∞), w_H === 0, or w_H === 100
  weightedPctMin: number | null; // null when w_H === 100 (Holistic-only)
  weightedThreshold: number | null; // round1(weightedMax * (weightedPctMin / 100)), null if w_H === 100 or weightedMax <= 0
  holisticValMin: number | null;
  holisticValMax: number | null; // strictly disjoint upper bound on single-axis non-top bands; null for top band, Dual-Defence Both, or extremes
  secondaryHolisticValMin: number | null; // populated for Dual-Defence Both mode
  equipField?: ParetoEquipField;
  secondaryEquipField?: ParetoEquipField;
  isHolisticOnly: boolean;
  isModsOnly: boolean;
  overlapPossible: boolean; // true for Dual-Defence Both mode
}

export const DEFAULT_PARETO_SWEEP_STATE: ParetoSweepState = {
  enabled: false,
  hybridTargetPct: 50,
  holisticWeightPct: 50,
  stepPct: 10,
  floorPct: 30,
};

const VALID_STEP_PCTS = new Set<ParetoStepPct>([5, 10, 15]);

function clampNum(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const r = Math.round(value * 10) / 10;
  return Object.is(r, -0) ? 0 : r;
}

export function normalizeParetoSweepState(
  raw?: Partial<ParetoSweepState> | null
): ParetoSweepState {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PARETO_SWEEP_STATE };
  }
  const enabled = raw.enabled === true;
  const hybridTargetPct =
    typeof raw.hybridTargetPct === 'number' && Number.isFinite(raw.hybridTargetPct)
      ? Math.round(clampNum(raw.hybridTargetPct, 10, 95))
      : DEFAULT_PARETO_SWEEP_STATE.hybridTargetPct;
  const holisticWeightPct =
    typeof raw.holisticWeightPct === 'number' && Number.isFinite(raw.holisticWeightPct)
      ? Math.round(clampNum(raw.holisticWeightPct, 0, 100))
      : DEFAULT_PARETO_SWEEP_STATE.holisticWeightPct;
  const stepPct: ParetoStepPct = VALID_STEP_PCTS.has(raw.stepPct as ParetoStepPct)
    ? (raw.stepPct as ParetoStepPct)
    : DEFAULT_PARETO_SWEEP_STATE.stepPct;
  const floorPct =
    typeof raw.floorPct === 'number' && Number.isFinite(raw.floorPct)
      ? Math.round(clampNum(raw.floorPct, 0, 70))
      : DEFAULT_PARETO_SWEEP_STATE.floorPct;

  return {
    enabled,
    hybridTargetPct,
    holisticWeightPct,
    stepPct,
    floorPct,
  };
}

function resolveMaxValues(
  holisticMax: HolisticMaxInput,
  equipField?: ParetoEquipField,
  secondaryEquipField?: ParetoEquipField
): {
  primaryMax: number;
  secondaryMax: number;
  resolvedPrimaryField?: ParetoEquipField;
  resolvedSecondaryField?: ParetoEquipField;
} {
  if (typeof holisticMax === 'number') {
    return {
      primaryMax: Number.isFinite(holisticMax) && holisticMax > 0 ? holisticMax : 0,
      secondaryMax: 0,
      resolvedPrimaryField: equipField,
      resolvedSecondaryField: secondaryEquipField,
    };
  }
  const primaryMax =
    Number.isFinite(holisticMax.primaryMax) && holisticMax.primaryMax > 0
      ? holisticMax.primaryMax
      : 0;
  const secondaryMax =
    Number.isFinite(holisticMax.secondaryMax) && holisticMax.secondaryMax > 0
      ? holisticMax.secondaryMax
      : 0;
  return {
    primaryMax,
    secondaryMax,
    resolvedPrimaryField: equipField ?? holisticMax.primaryField,
    resolvedSecondaryField: secondaryEquipField ?? holisticMax.secondaryField,
  };
}

/**
 * Pure, deterministic Pareto Sweep band generator.
 * Solves the trade-off between Holistic DPS/Defence (H%) and Weighted Sum (W%):
 *   alpha * H% + beta * W% >= T%
 * while slicing Holistic into strictly disjoint strips so zero items appear across multiple tabs
 * (in single-axis modes; Dual-Defence `Both` omits upper `max` and flags `overlapPossible: true`).
 */
export function generateParetoBands(params: GenerateParetoBandsParams): ParetoBand[] {
  const T = Math.round(clampNum(params.hybridTargetPct ?? 50, 10, 95));
  const wH = Math.round(clampNum(params.holisticWeightPct ?? 50, 0, 100));
  const stepPct: ParetoStepPct = VALID_STEP_PCTS.has(params.stepPct as ParetoStepPct)
    ? (params.stepPct as ParetoStepPct)
    : 10;
  const rawFloor = Math.round(clampNum(params.floorPct ?? 30, 0, 70));
  const effectiveFloor = Math.min(rawFloor, T);

  const safeWeightedMax =
    Number.isFinite(params.weightedMax) && params.weightedMax > 0 ? params.weightedMax : 0;

  const { primaryMax, secondaryMax, resolvedPrimaryField, resolvedSecondaryField } =
    resolveMaxValues(params.holisticMax, params.equipField, params.secondaryEquipField);

  const isDualBoth = Boolean(params.isDualDefenceBoth);
  const isWeaponDps = Boolean(params.isWeaponDps);

  // Slider Extreme 1 (w_H === 100): Holistic-only -> 1 band (Holistic >= T%, W.Sum unconstrained)
  if (wH === 100) {
    const holisticValMin = primaryMax > 0 ? Math.round(primaryMax * (T / 100)) : null;
    const secondaryHolisticValMin =
      isDualBoth && secondaryMax > 0 ? Math.round(secondaryMax * (T / 100)) : null;
    return [
      {
        index: 1,
        holisticPctMin: T,
        holisticPctMax: null,
        weightedPctMin: null,
        weightedThreshold: null,
        holisticValMin,
        holisticValMax: null,
        secondaryHolisticValMin,
        equipField: resolvedPrimaryField,
        secondaryEquipField: isDualBoth ? resolvedSecondaryField : undefined,
        isHolisticOnly: true,
        isModsOnly: false,
        overlapPossible: false,
      },
    ];
  }

  // Slider Extreme 2 (w_H === 0): Mods-only -> 1 band (Holistic unconstrained, W.Sum >= T%)
  if (wH === 0) {
    return [
      {
        index: 1,
        holisticPctMin: null,
        holisticPctMax: null,
        weightedPctMin: T,
        weightedThreshold: safeWeightedMax > 0 ? round1(safeWeightedMax * (T / 100)) : null,
        holisticValMin: null,
        holisticValMax: null,
        secondaryHolisticValMin: null,
        equipField: resolvedPrimaryField,
        secondaryEquipField: isDualBoth ? resolvedSecondaryField : undefined,
        isHolisticOnly: false,
        isModsOnly: true,
        overlapPossible: false,
      },
    ];
  }

  // Hybrid Mode (0 < w_H < 100)
  const alpha = wH / 100;
  const beta = (100 - wH) / 100;
  const EPS = 1e-9;

  const hMin = Math.max(effectiveFloor, Math.ceil((T - 100 * beta) / alpha - EPS));
  const hMax = Math.min(100, Math.floor((T - beta * effectiveFloor) / alpha + EPS));

  const pctRanges: Array<{ min: number; max: number | null }> = [];
  if (hMax <= hMin) {
    pctRanges.push({ min: Math.min(100, Math.max(0, hMin)), max: null });
  } else {
    pctRanges.push({ min: hMax, max: null });
    let prevMin = hMax;
    while (prevMin > hMin) {
      const nextMin = Math.max(hMin, prevMin - stepPct);
      pctRanges.push({ min: nextMin, max: prevMin });
      if (nextMin === prevMin) break;
      prevMin = nextMin;
    }
  }

  const bands: ParetoBand[] = [];
  for (let i = 0; i < pctRanges.length; i += 1) {
    const { min: holisticPctMin, max: holisticPctMax } = pctRanges[i];
    const rawWeightedPct = (T - alpha * holisticPctMin) / beta;
    const clampedWeightedPct = clampNum(rawWeightedPct, effectiveFloor, 100);
    const weightedPctMin = round1(clampedWeightedPct);
    const weightedThreshold =
      safeWeightedMax > 0 ? round1(safeWeightedMax * (clampedWeightedPct / 100)) : null;

    const holisticValMin =
      primaryMax > 0 ? Math.round(primaryMax * (holisticPctMin / 100)) : null;
    const secondaryHolisticValMin =
      isDualBoth && secondaryMax > 0 ? Math.round(secondaryMax * (holisticPctMin / 100)) : null;

    let holisticValMax: number | null = null;
    if (i > 0 && !isDualBoth) {
      const prevBand = bands[i - 1];
      if (prevBand.holisticValMin !== null && prevBand.holisticValMin > 0) {
        const rawUpper = isWeaponDps
          ? Number((prevBand.holisticValMin - 0.1).toFixed(1))
          : prevBand.holisticValMin - 1;
        if (rawUpper > 0) {
          // Ensure min <= max even on tiny ceilings
          holisticValMax =
            holisticValMin !== null && rawUpper < holisticValMin ? holisticValMin : rawUpper;
        }
      }
    }

    bands.push({
      index: i + 1,
      holisticPctMin,
      holisticPctMax,
      weightedPctMin,
      weightedThreshold,
      holisticValMin,
      holisticValMax,
      secondaryHolisticValMin,
      equipField: resolvedPrimaryField,
      secondaryEquipField: isDualBoth ? resolvedSecondaryField : undefined,
      isHolisticOnly: false,
      isModsOnly: false,
      overlapPossible: isDualBoth && pctRanges.length > 1,
    });
  }

  return bands;
}

export interface GlobalEnterGuardParams {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  repeat: boolean;
  hasOpenModal: boolean;
  itemMode: 'rare' | 'unique' | 'meta' | 'custom';
  activeTagName: string | null;
  activeIsContentEditable: boolean;
  activeIsFocusVisibleInteractive: boolean;
  targetTagName?: string | null;
  targetIsContentEditable?: boolean;
  defaultPrevented?: boolean;
}

/**
 * Pure safety gate for the global `Enter` keyboard shortcut.
 * Returns `true` ONLY when pressing `Enter` should fire a Trade search or advance a Pareto Sweep band.
 */
export function shouldTriggerGlobalEnterSearch(params: GlobalEnterGuardParams): boolean {
  if (params.defaultPrevented) return false;
  if (params.key !== 'Enter') return false;
  if (params.ctrlKey || params.metaKey || params.altKey || params.shiftKey) return false;
  if (params.repeat) return false;
  if (params.hasOpenModal) return false;
  if (params.itemMode === 'meta') return false;
  if (params.activeIsContentEditable || params.targetIsContentEditable) return false;

  const activeTag = (params.activeTagName ?? '').toUpperCase();
  const targetTag = (params.targetTagName ?? '').toUpperCase();
  if (
    activeTag === 'INPUT' ||
    activeTag === 'TEXTAREA' ||
    activeTag === 'SELECT' ||
    targetTag === 'INPUT' ||
    targetTag === 'TEXTAREA' ||
    targetTag === 'SELECT'
  ) {
    return false;
  }
  if ((activeTag === 'BUTTON' || activeTag === 'A') && params.activeIsFocusVisibleInteractive) {
    return false;
  }

  return true;
}
