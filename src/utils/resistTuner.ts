import {
  CustomEssenceMod,
  ModDatabase,
  ModDefinition,
  PseudoModKind,
  ResistElementKey,
  ResistTunerInputMode,
  ResistTunerProfile,
  ResistValues,
  SelectedModConfig,
} from '../types/poe2';
import { parsePoe2ItemText } from './itemClipboardParser';
import { resolveModConstraintMode } from './modConstraintMode';
import {
  PseudoAtomicDomain,
  getModAtomicPseudoDomains,
} from './pseudoResistances';
import { normalizeStatTemplate, stripLocalSuffix } from './statMatcher';
import { computeModRollSummary } from './weightCalculator';

export const RESIST_TUNER_STORAGE_KEY = 'exileweight_resist_tuner_v1';

export const RESIST_ELEMENTS: readonly ResistElementKey[] = [
  'fire',
  'cold',
  'lightning',
  'chaos',
] as const;

export const RESIST_ELEMENT_LABELS: Record<ResistElementKey, string> = {
  fire: 'Fire',
  cold: 'Cold',
  lightning: 'Lightning',
  chaos: 'Chaos',
};

export const DEFAULT_RESIST_TUNER_PROFILE: ResistTunerProfile = {
  caps: { fire: 75, cold: 75, lightning: 75, chaos: 75 },
  sheetResists: { fire: 75, cold: 75, lightning: 75, chaos: 75 },
  manualWithoutSlot: { fire: 75, cold: 75, lightning: 75, chaos: 75 },
  inputMode: 'sheet',
  subtractPinnedRunes: true,
  baseResMult: 1.0,
};

export interface PinnedResistContribution {
  hasItem: boolean;
  itemName: string;
  baseType: string;
  resists: ResistValues;
  resistsWithoutRunes: ResistValues;
  runeResists: ResistValues;
  socketedRuneCount: number;
}

export interface ResistTunerElementRow {
  element: ResistElementKey;
  label: string;
  cap: number;
  currentSheet: number;
  pinnedContribution: number;
  withoutSlot: number;
  deficit: number;
  t1Max: number;
  rawScale: number;
  clampedScale: number;
  mult: number;
  status: 'capped' | 'needed' | 'high';
}

export interface ResistTunerResult {
  effectiveMode: ResistTunerInputMode;
  hasPinnedItem: boolean;
  rows: Record<ResistElementKey, ResistTunerElementRow>;
  orderedRows: ResistTunerElementRow[];
  useAggregateElePseudo: boolean;
  aggregateEleMult: number;
  hasAnyDeficit: boolean;
  hasAnyActiveWeight: boolean;
}

export interface ApplyResistTunerOutput {
  nextSelectedMods: SelectedModConfig[];
  summaryToast: string;
  prunedCappedModCount: number;
  usedAggregateEle: boolean;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clampFinite(val: unknown, fallback: number, min: number, max: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function normalizeResistValues(
  raw: unknown,
  fallback: ResistValues,
  min: number,
  max: number
): ResistValues {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Partial<Record<ResistElementKey, unknown>>)
    : {};
  return {
    fire: clampFinite(obj.fire, fallback.fire, min, max),
    cold: clampFinite(obj.cold, fallback.cold, min, max),
    lightning: clampFinite(obj.lightning, fallback.lightning, min, max),
    chaos: clampFinite(obj.chaos, fallback.chaos, min, max),
  };
}

export function normalizeResistTunerProfile(raw: unknown): ResistTunerProfile {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      caps: { ...DEFAULT_RESIST_TUNER_PROFILE.caps },
      sheetResists: { ...DEFAULT_RESIST_TUNER_PROFILE.sheetResists },
      manualWithoutSlot: { ...DEFAULT_RESIST_TUNER_PROFILE.manualWithoutSlot },
      inputMode: DEFAULT_RESIST_TUNER_PROFILE.inputMode,
      subtractPinnedRunes: DEFAULT_RESIST_TUNER_PROFILE.subtractPinnedRunes,
      baseResMult: DEFAULT_RESIST_TUNER_PROFILE.baseResMult,
    };
  }
  const candidate = raw as Partial<ResistTunerProfile>;
  return {
    caps: normalizeResistValues(candidate.caps, DEFAULT_RESIST_TUNER_PROFILE.caps, 0, 100),
    sheetResists: normalizeResistValues(
      candidate.sheetResists,
      DEFAULT_RESIST_TUNER_PROFILE.sheetResists,
      -200,
      300
    ),
    manualWithoutSlot: normalizeResistValues(
      candidate.manualWithoutSlot,
      DEFAULT_RESIST_TUNER_PROFILE.manualWithoutSlot,
      -200,
      300
    ),
    inputMode: candidate.inputMode === 'manual' ? 'manual' : 'sheet',
    subtractPinnedRunes:
      typeof candidate.subtractPinnedRunes === 'boolean'
        ? candidate.subtractPinnedRunes
        : DEFAULT_RESIST_TUNER_PROFILE.subtractPinnedRunes,
    baseResMult: round2(clampFinite(candidate.baseResMult, 1.0, 0, 10)),
  };
}

export function loadResistTunerProfile(): ResistTunerProfile {
  try {
    const raw =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem(RESIST_TUNER_STORAGE_KEY)
        : null;
    if (!raw) return normalizeResistTunerProfile(null);
    return normalizeResistTunerProfile(JSON.parse(raw));
  } catch {
    return normalizeResistTunerProfile(null);
  }
}

export function saveResistTunerProfile(profile: ResistTunerProfile): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(
        RESIST_TUNER_STORAGE_KEY,
        JSON.stringify(normalizeResistTunerProfile(profile))
      );
    }
  } catch {
    // Ignore storage quota/security errors
  }
}

/**
 * Extracts exact resistance contributions from a pinned item's clipboard text via `parsePoe2ItemText`
 * (zero duplicate math). Strictly excludes `Bonded:` lines regardless of `includeSocketedRunes`.
 */
export function extractPinnedItemResistContributions(
  rawText: string | null | undefined,
  database: ModDatabase,
  includeSocketedRunes: boolean,
  customMods: CustomEssenceMod[] = []
): PinnedResistContribution {
  const zero: ResistValues = { fire: 0, cold: 0, lightning: 0, chaos: 0 };
  if (!rawText || !rawText.trim()) {
    return {
      hasItem: false,
      itemName: '',
      baseType: '',
      resists: { ...zero },
      resistsWithoutRunes: { ...zero },
      runeResists: { ...zero },
      socketedRuneCount: 0,
    };
  }

  const parsedNoRunes = parsePoe2ItemText(rawText, database, customMods, {
    includeSocketedRunes: false,
  });
  const parsedWithRunes = includeSocketedRunes
    ? parsePoe2ItemText(rawText, database, customMods, {
        includeSocketedRunes: true,
      })
    : parsedNoRunes;

  const resistsWithoutRunes: ResistValues = {
    fire: parsedNoRunes.resistances.fireRes ?? 0,
    cold: parsedNoRunes.resistances.coldRes ?? 0,
    lightning: parsedNoRunes.resistances.lightningRes ?? 0,
    chaos: parsedNoRunes.resistances.chaosRes ?? 0,
  };

  const activeResists: ResistValues = {
    fire: parsedWithRunes.resistances.fireRes ?? 0,
    cold: parsedWithRunes.resistances.coldRes ?? 0,
    lightning: parsedWithRunes.resistances.lightningRes ?? 0,
    chaos: parsedWithRunes.resistances.chaosRes ?? 0,
  };

  const runeResists: ResistValues = {
    fire: round1(Math.max(0, activeResists.fire - resistsWithoutRunes.fire)),
    cold: round1(Math.max(0, activeResists.cold - resistsWithoutRunes.cold)),
    lightning: round1(Math.max(0, activeResists.lightning - resistsWithoutRunes.lightning)),
    chaos: round1(Math.max(0, activeResists.chaos - resistsWithoutRunes.chaos)),
  };

  return {
    hasItem: parsedNoRunes.isValid,
    itemName: parsedNoRunes.itemName || 'Pinned Item',
    baseType: parsedNoRunes.baseType || '',
    resists: includeSocketedRunes ? activeResists : resistsWithoutRunes,
    resistsWithoutRunes,
    runeResists,
    socketedRuneCount: parsedNoRunes.socketedRuneCount ?? 0,
  };
}

/**
 * Resolves the active category's T1 maximum roll for each single-element resistance at `maxIlvl`,
 * falling back cleanly to PoE 2 standard endgame caps (`45%` Fire/Cold/Lightning, `27%` Chaos).
 */
export function getCategoryMaxSingleElementResistT1(
  categoryMods: ModDefinition[],
  maxIlvl: number
): ResistValues {
  let fire = 0;
  let cold = 0;
  let lightning = 0;
  let chaos = 0;

  for (const mod of categoryMods) {
    if (mod.isPseudo || mod.isHybrid || mod.pool !== 'base') continue;
    const norm = stripLocalSuffix(normalizeStatTemplate(mod.text)).replace(/\+#/g, '#');
    if (
      norm !== '#% to fire resistance' &&
      norm !== '#% to cold resistance' &&
      norm !== '#% to lightning resistance' &&
      norm !== '#% to chaos resistance'
    ) {
      continue;
    }
    const vMax = computeModRollSummary(mod, maxIlvl).vMax;
    if (vMax <= 0) continue;
    if (norm === '#% to fire resistance' && vMax > fire) fire = vMax;
    else if (norm === '#% to cold resistance' && vMax > cold) cold = vMax;
    else if (norm === '#% to lightning resistance' && vMax > lightning) lightning = vMax;
    else if (norm === '#% to chaos resistance' && vMax > chaos) chaos = vMax;
  }

  const maxAnyEle = Math.max(fire, cold, lightning);
  return {
    fire: fire > 0 ? fire : maxAnyEle > 0 ? maxAnyEle : 45,
    cold: cold > 0 ? cold : maxAnyEle > 0 ? maxAnyEle : 45,
    lightning: lightning > 0 ? lightning : maxAnyEle > 0 ? maxAnyEle : 45,
    chaos: chaos > 0 ? chaos : 27,
  };
}

/**
 * Option A Deficit & Weight Formula:
 *   withoutSlot[e] = (mode === 'sheet' && hasPinnedItem) ? sheetResists[e] - pinned[e] : manualWithoutSlot[e]
 *   deficit[e]     = max(0, cap[e] - withoutSlot[e])
 *   if deficit[e] <= 0 -> mult = 0 (CAPPED)
 *   else               -> rawScale = deficit[e] / t1Max[e]
 *                         clampedScale = clamp(rawScale, 0.15, 1.50)
 *                         mult = round2(clampedScale * baseResMult)
 */
export function computeResistTunerResult(params: {
  profile: ResistTunerProfile;
  pinnedContribution?: { hasItem: boolean; resists: ResistValues } | null;
  t1Max: ResistValues;
}): ResistTunerResult {
  const { profile, pinnedContribution, t1Max } = params;
  const hasPinnedItem = Boolean(pinnedContribution?.hasItem);
  const effectiveMode: ResistTunerInputMode =
    profile.inputMode === 'sheet' && hasPinnedItem ? 'sheet' : 'manual';
  const baseMult = Number.isFinite(profile.baseResMult) && profile.baseResMult >= 0
    ? profile.baseResMult
    : 1.0;

  const rows = {} as Record<ResistElementKey, ResistTunerElementRow>;
  const orderedRows: ResistTunerElementRow[] = [];

  for (const element of RESIST_ELEMENTS) {
    const cap = profile.caps[element];
    const currentSheet = profile.sheetResists[element];
    const pinned = hasPinnedItem && pinnedContribution ? pinnedContribution.resists[element] : 0;
    const withoutSlot =
      effectiveMode === 'sheet'
        ? round1(currentSheet - pinned)
        : profile.manualWithoutSlot[element];
    const deficit = Math.max(0, round1(cap - withoutSlot));
    const elementT1 =
      t1Max[element] > 0 ? t1Max[element] : element === 'chaos' ? 27 : 45;

    let rawScale = 0;
    let clampedScale = 0;
    let mult = 0;
    let status: 'capped' | 'needed' | 'high' = 'capped';

    if (deficit > 0) {
      rawScale = deficit / elementT1;
      clampedScale = Math.min(1.5, Math.max(0.15, rawScale));
      mult = round2(clampedScale * baseMult);
      status = clampedScale >= 1.5 - 1e-9 ? 'high' : 'needed';
    }

    const row: ResistTunerElementRow = {
      element,
      label: RESIST_ELEMENT_LABELS[element],
      cap,
      currentSheet,
      pinnedContribution: pinned,
      withoutSlot,
      deficit,
      t1Max: elementT1,
      rawScale: round2(rawScale),
      clampedScale: round2(clampedScale),
      mult,
      status,
    };
    rows[element] = row;
    orderedRows.push(row);
  }

  const eleRows = [rows.fire, rows.cold, rows.lightning];
  const allThreeEleNeeded = eleRows.every((r) => r.deficit > 0 && r.mult > 0);
  const eleMults = eleRows.map((r) => r.mult);
  const eleSpread = Math.max(...eleMults) - Math.min(...eleMults);
  const useAggregateElePseudo = allThreeEleNeeded && eleSpread <= 0.05 + 1e-9;
  const aggregateEleMult = useAggregateElePseudo
    ? round2((eleMults[0] + eleMults[1] + eleMults[2]) / 3)
    : 0;

  return {
    effectiveMode,
    hasPinnedItem,
    rows,
    orderedRows,
    useAggregateElePseudo,
    aggregateEleMult,
    hasAnyDeficit: orderedRows.some((r) => r.deficit > 0),
    hasAnyActiveWeight: orderedRows.some((r) => r.mult > 0),
  };
}

const ELEMENT_TO_PSEUDO_KIND: Record<ResistElementKey, PseudoModKind> = {
  fire: 'total_fire_res',
  cold: 'total_cold_res',
  lightning: 'total_lightning_res',
  chaos: 'total_chaos_res',
};

const ELEMENT_TO_ATOMIC_DOMAIN: Record<ResistElementKey, PseudoAtomicDomain> = {
  fire: 'fire_res',
  cold: 'cold_res',
  lightning: 'lightning_res',
  chaos: 'chaos_res',
};

function isPlainWeightedSelection(sel: SelectedModConfig): boolean {
  return resolveModConstraintMode(sel).mode === 'weighted';
}

function formatMultCompact(m: number): string {
  return m.toFixed(2).replace(/0$/, '');
}

/**
 * Applies a computed `ResistTunerResult` to the current Rare / Craft editor selection:
 * - If all 3 elemental deficits > 0 and their computed `Mult` values are within 0.05 of each other,
 *   enables `+#% total Elemental Resistance` with their average `Mult` and unchecks plain-weighted individual ele pseudos.
 * - Otherwise unchecks plain-weighted `+#% total Elemental Resistance`, enables ONLY individual ele pseudos with `Mult > 0`,
 *   and unchecks plain-weighted capped individual ele pseudos.
 * - Enables/updates `+#% total Chaos Resistance` when `chaos.mult > 0`, else unchecks plain-weighted Chaos pseudo.
 * - Prunes plain-weighted single-element base/desecrated/essence/vaal mods for any capped element (`deficit === 0`),
 *   strictly preserving `REQ`, `NOT`, and `COUNT` constraints.
 */
export function applyResistTunerToSelectedMods(params: {
  selectedMods: SelectedModConfig[];
  categoryMods: ModDefinition[];
  pseudoMods: ModDefinition[];
  tunerResult: ResistTunerResult;
}): ApplyResistTunerOutput {
  const { selectedMods, categoryMods, pseudoMods, tunerResult } = params;

  const pseudoByKind = new Map<PseudoModKind, ModDefinition>();
  for (const pm of pseudoMods) {
    if (pm.isPseudo && pm.pseudoKind) {
      pseudoByKind.set(pm.pseudoKind, pm);
    }
  }

  let next = [...selectedMods];

  const uncheckIfPlainWeighted = (modId: string | undefined): boolean => {
    if (!modId) return false;
    let removed = false;
    next = next.filter((sel) => {
      if (sel.modId === modId && isPlainWeightedSelection(sel)) {
        removed = true;
        return false;
      }
      return true;
    });
    return removed;
  };

  const upsertWeightedPseudo = (modId: string | undefined, mult: number): void => {
    if (!modId || mult <= 0) return;
    const idx = next.findIndex((sel) => sel.modId === modId);
    if (idx >= 0) {
      const existing = next[idx];
      // Preserve NOT constraint untouched; update multiplier on weighted/req/count
      if (resolveModConstraintMode(existing).mode === 'not') return;
      next[idx] = {
        ...existing,
        multiplier: mult,
        rawMultiplier: undefined,
      };
      return;
    }
    next.push({
      modId,
      multiplier: mult,
      mode: 'weighted',
      required: false,
      reqMin: '',
    });
  };

  // 1. Elemental Resistances
  const elePseudo = pseudoByKind.get('total_ele_res');
  const firePseudo = pseudoByKind.get('total_fire_res');
  const coldPseudo = pseudoByKind.get('total_cold_res');
  const lightningPseudo = pseudoByKind.get('total_lightning_res');

  if (tunerResult.useAggregateElePseudo && elePseudo) {
    upsertWeightedPseudo(elePseudo.id, tunerResult.aggregateEleMult);
    uncheckIfPlainWeighted(firePseudo?.id);
    uncheckIfPlainWeighted(coldPseudo?.id);
    uncheckIfPlainWeighted(lightningPseudo?.id);
  } else {
    uncheckIfPlainWeighted(elePseudo?.id);
    for (const el of ['fire', 'cold', 'lightning'] as const) {
      const row = tunerResult.rows[el];
      const pMod = pseudoByKind.get(ELEMENT_TO_PSEUDO_KIND[el]);
      if (row.mult > 0 && pMod) {
        upsertWeightedPseudo(pMod.id, row.mult);
      } else {
        uncheckIfPlainWeighted(pMod?.id);
      }
    }
  }

  // 2. Chaos Resistance
  const chaosPseudo = pseudoByKind.get('total_chaos_res');
  if (tunerResult.rows.chaos.mult > 0 && chaosPseudo) {
    upsertWeightedPseudo(chaosPseudo.id, tunerResult.rows.chaos.mult);
  } else {
    uncheckIfPlainWeighted(chaosPseudo?.id);
  }

  // 3. Prune plain-weighted single-element base/desecrated/essence/vaal mods for any capped element
  const cappedDomains = new Set<PseudoAtomicDomain>();
  for (const el of RESIST_ELEMENTS) {
    if (tunerResult.rows[el].deficit <= 0) {
      cappedDomains.add(ELEMENT_TO_ATOMIC_DOMAIN[el]);
    }
  }

  let prunedCappedModCount = 0;
  if (cappedDomains.size > 0) {
    const cappedSingleModIds = new Set<string>();
    for (const mod of categoryMods) {
      if (mod.isPseudo) continue;
      const domains = getModAtomicPseudoDomains(mod);
      if (domains && domains.length === 1 && cappedDomains.has(domains[0])) {
        cappedSingleModIds.add(mod.id);
      }
    }
    if (cappedSingleModIds.size > 0) {
      next = next.filter((sel) => {
        if (cappedSingleModIds.has(sel.modId) && isPlainWeightedSelection(sel)) {
          prunedCappedModCount += 1;
          return false;
        }
        return true;
      });
    }
  }

  // 4. Build concise confirmation toast
  const activeParts: string[] = [];
  const cappedLabels: string[] = [];

  if (tunerResult.useAggregateElePseudo && elePseudo) {
    activeParts.push(`All Ele ${formatMultCompact(tunerResult.aggregateEleMult)}x`);
  } else {
    for (const el of ['fire', 'cold', 'lightning'] as const) {
      const row = tunerResult.rows[el];
      if (row.mult > 0) {
        activeParts.push(`${row.label} ${formatMultCompact(row.mult)}x`);
      } else if (row.deficit <= 0) {
        cappedLabels.push(row.label);
      }
    }
  }

  if (tunerResult.rows.chaos.mult > 0) {
    activeParts.push(`Chaos ${formatMultCompact(tunerResult.rows.chaos.mult)}x`);
  } else if (tunerResult.rows.chaos.deficit <= 0) {
    cappedLabels.push('Chaos');
  }

  let summaryToast: string;
  if (activeParts.length === 0) {
    summaryToast = 'Resist Tuner applied: All resistances capped (plain res weights cleared)';
  } else if (cappedLabels.length > 0) {
    const cappedText =
      cappedLabels.length === 1
        ? `${cappedLabels[0]} capped`
        : `${cappedLabels.slice(0, -1).join(', ')} & ${cappedLabels[cappedLabels.length - 1]} capped`;
    summaryToast = `Resist Tuner applied: ${activeParts.join(' · ')} (${cappedText})`;
  } else {
    summaryToast = `Resist Tuner applied: ${activeParts.join(' · ')}`;
  }

  return {
    nextSelectedMods: next,
    summaryToast,
    prunedCappedModCount,
    usedAggregateEle: Boolean(tunerResult.useAggregateElePseudo && elePseudo),
  };
}
