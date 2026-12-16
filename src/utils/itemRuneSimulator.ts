import { HolisticTargetMode } from '../types/poe2';

export type WeaponRunePresetId =
  | 'none'
  | 'lesser_iron'
  | 'iron'
  | 'greater_iron'
  | 'as_5'
  | 'as_6'
  | 'storm'
  | 'greater_storm'
  | 'desert'
  | 'greater_desert'
  | 'glacial'
  | 'greater_glacial'
  | 'custom';

export type ArmourRunePresetId =
  | 'none'
  | 'armour_lesser_iron'
  | 'armour_iron'
  | 'armour_greater_iron'
  | 'custom';

export type RunePresetId = WeaponRunePresetId | ArmourRunePresetId;

export interface CustomRuneSpec {
  incPhys: number;
  flatMin: number;
  flatMax: number;
  flatDamageType: 'phys' | 'ele';
  incAs: number;
  incDef: number;
}

export interface RunePresetDefinition {
  id: RunePresetId;
  kind: 'weapon' | 'defence';
  label: string;
  shortLabel: string;
  incPhys?: number;
  flatPhysMin?: number;
  flatPhysMax?: number;
  flatEleMin?: number;
  flatEleMax?: number;
  incAs?: number;
  incDef?: number;
}

export interface SimulatedRuneSlot {
  presetId: RunePresetId;
  custom?: Partial<CustomRuneSpec>;
}

export interface ItemEquipmentSimulationBase {
  kind: 'weapon' | 'defence' | null;
  itemQuality: number;
  // Weapon de-normalized components
  rawPhysMin: number;
  rawPhysMax: number;
  rawEleMin: number;
  rawEleMax: number;
  rawChaosMin: number;
  rawChaosMax: number;
  rawAps: number;
  unscaledPhysMin: number;
  unscaledPhysMax: number;
  cleanEleMin: number;
  cleanEleMax: number;
  cleanChaosMin: number;
  cleanChaosMax: number;
  baseAps: number;
  cleanAps: number;
  explicitIncPhys: number;
  explicitIncAs: number;
  existingRuneIncPhys: number;
  existingRuneIncAs: number;
  normPhysMin: number;
  normPhysMax: number;
  // Defence de-normalized components
  rawArmour: number;
  rawEvasion: number;
  rawEnergyShield: number;
  unscaledArmour: number;
  unscaledEvasion: number;
  unscaledEnergyShield: number;
  explicitIncArmour: number;
  explicitIncEvasion: number;
  explicitIncEnergyShield: number;
  existingRuneIncArmour: number;
  existingRuneIncEvasion: number;
  existingRuneIncEnergyShield: number;
}

export interface EquipmentStatsLike {
  quality: number;
  rawArmour: number;
  rawEvasion: number;
  rawEnergyShield: number;
  rawPdps: number;
  rawEdps: number;
  rawTotalDps: number;
  rawAps: number;
  normalizedArmour: number;
  normalizedEvasion: number;
  normalizedEnergyShield: number;
  normalizedPdps: number;
  normalizedEdps: number;
  normalizedTotalDps: number;
  hasRuneLocalMods: boolean;
  simBase?: ItemEquipmentSimulationBase;
}

export interface ItemRuneSimulationResult {
  kind: 'weapon' | 'defence' | null;
  targetQuality: number;
  socketCount: number;
  hasSimulatedRunes: boolean;
  // Weapon output
  simPhysMin: number;
  simPhysMax: number;
  simEleMin: number;
  simEleMax: number;
  simChaosMin: number;
  simChaosMax: number;
  simAps: number;
  simPdps: number;
  simEdps: number;
  simChaosDps: number;
  simTotalDps: number;
  basePdps: number;
  baseEdps: number;
  baseTotalDps: number;
  rawPdps: number;
  rawEdps: number;
  rawTotalDps: number;
  deltaPdpsVsBase: number;
  deltaPdpsPctVsBase: number;
  deltaEdpsVsBase: number;
  deltaEdpsPctVsBase: number;
  deltaTotalDpsVsBase: number;
  deltaTotalDpsPctVsBase: number;
  deltaPdpsVsRaw: number;
  deltaEdpsVsRaw: number;
  deltaTotalDpsVsRaw: number;
  // Defence output
  simArmour: number;
  simEvasion: number;
  simEnergyShield: number;
  baseArmour: number;
  baseEvasion: number;
  baseEnergyShield: number;
  rawArmour: number;
  rawEvasion: number;
  rawEnergyShield: number;
  deltaArmourVsBase: number;
  deltaArmourPctVsBase: number;
  deltaEvasionVsBase: number;
  deltaEvasionPctVsBase: number;
  deltaEnergyShieldVsBase: number;
  deltaEnergyShieldPctVsBase: number;
  deltaArmourVsRaw: number;
  deltaEvasionVsRaw: number;
  deltaEnergyShieldVsRaw: number;
}

export const WEAPON_RUNE_PRESETS: RunePresetDefinition[] = [
  { id: 'none', kind: 'weapon', label: 'None (0 Runes)', shortLabel: 'None' },
  {
    id: 'lesser_iron',
    kind: 'weapon',
    label: 'Lesser Iron Rune (+15% Phys)',
    shortLabel: 'Lesser Iron (+15% Phys)',
    incPhys: 15,
  },
  {
    id: 'iron',
    kind: 'weapon',
    label: 'Iron Rune (+20% Phys)',
    shortLabel: 'Iron (+20% Phys)',
    incPhys: 20,
  },
  {
    id: 'greater_iron',
    kind: 'weapon',
    label: 'Greater Iron Rune (+25% Phys)',
    shortLabel: 'Greater Iron (+25% Phys)',
    incPhys: 25,
  },
  {
    id: 'as_5',
    kind: 'weapon',
    label: 'Attack Speed (+5% Local AS)',
    shortLabel: '+5% Local AS',
    incAs: 5,
  },
  {
    id: 'as_6',
    kind: 'weapon',
    label: 'Attack Speed (+6% Local AS)',
    shortLabel: '+6% Local AS',
    incAs: 6,
  },
  {
    id: 'storm',
    kind: 'weapon',
    label: 'Storm Rune (Adds 1–20 Lightning)',
    shortLabel: 'Storm (1–20 Light)',
    flatEleMin: 1,
    flatEleMax: 20,
  },
  {
    id: 'greater_storm',
    kind: 'weapon',
    label: 'Greater Storm Rune (Adds 1–30 Lightning)',
    shortLabel: 'Gr. Storm (1–30 Light)',
    flatEleMin: 1,
    flatEleMax: 30,
  },
  {
    id: 'desert',
    kind: 'weapon',
    label: 'Desert Rune (Adds 7–11 Fire)',
    shortLabel: 'Desert (7–11 Fire)',
    flatEleMin: 7,
    flatEleMax: 11,
  },
  {
    id: 'greater_desert',
    kind: 'weapon',
    label: 'Greater Desert Rune (Adds 11–16 Fire)',
    shortLabel: 'Gr. Desert (11–16 Fire)',
    flatEleMin: 11,
    flatEleMax: 16,
  },
  {
    id: 'glacial',
    kind: 'weapon',
    label: 'Glacial Rune (Adds 6–10 Cold)',
    shortLabel: 'Glacial (6–10 Cold)',
    flatEleMin: 6,
    flatEleMax: 10,
  },
  {
    id: 'greater_glacial',
    kind: 'weapon',
    label: 'Greater Glacial Rune (Adds 9–15 Cold)',
    shortLabel: 'Gr. Glacial (9–15 Cold)',
    flatEleMin: 9,
    flatEleMax: 15,
  },
  {
    id: 'custom',
    kind: 'weapon',
    label: 'Custom Rune...',
    shortLabel: 'Custom',
  },
];

export const ARMOUR_RUNE_PRESETS: RunePresetDefinition[] = [
  { id: 'none', kind: 'defence', label: 'None (0 Runes)', shortLabel: 'None' },
  {
    id: 'armour_lesser_iron',
    kind: 'defence',
    label: 'Lesser Iron Rune (+15% AR/EV/ES)',
    shortLabel: 'Lesser Iron (+15%)',
    incDef: 15,
  },
  {
    id: 'armour_iron',
    kind: 'defence',
    label: 'Iron Rune (+20% AR/EV/ES)',
    shortLabel: 'Iron (+20%)',
    incDef: 20,
  },
  {
    id: 'armour_greater_iron',
    kind: 'defence',
    label: 'Greater Iron Rune (+25% AR/EV/ES)',
    shortLabel: 'Greater Iron (+25%)',
    incDef: 25,
  },
  {
    id: 'custom',
    kind: 'defence',
    label: 'Custom Rune...',
    shortLabel: 'Custom',
  },
];

const WEAPON_PRESET_MAP = new Map<RunePresetId, RunePresetDefinition>(
  WEAPON_RUNE_PRESETS.map((p) => [p.id, p])
);

const ARMOUR_PRESET_MAP = new Map<RunePresetId, RunePresetDefinition>(
  ARMOUR_RUNE_PRESETS.map((p) => [p.id, p])
);

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function pctDelta(delta: number, base: number): number {
  if (base <= 0) return 0;
  return round1((delta / base) * 100);
}

export function createDefaultCustomRuneSpec(): CustomRuneSpec {
  return {
    incPhys: 20,
    flatMin: 0,
    flatMax: 0,
    flatDamageType: 'phys',
    incAs: 0,
    incDef: 20,
  };
}

export function createEmptySimulationBase(): ItemEquipmentSimulationBase {
  return {
    kind: null,
    itemQuality: 0,
    rawPhysMin: 0,
    rawPhysMax: 0,
    rawEleMin: 0,
    rawEleMax: 0,
    rawChaosMin: 0,
    rawChaosMax: 0,
    rawAps: 0,
    unscaledPhysMin: 0,
    unscaledPhysMax: 0,
    cleanEleMin: 0,
    cleanEleMax: 0,
    cleanChaosMin: 0,
    cleanChaosMax: 0,
    baseAps: 0,
    cleanAps: 0,
    explicitIncPhys: 0,
    explicitIncAs: 0,
    existingRuneIncPhys: 0,
    existingRuneIncAs: 0,
    normPhysMin: 0,
    normPhysMax: 0,
    rawArmour: 0,
    rawEvasion: 0,
    rawEnergyShield: 0,
    unscaledArmour: 0,
    unscaledEvasion: 0,
    unscaledEnergyShield: 0,
    explicitIncArmour: 0,
    explicitIncEvasion: 0,
    explicitIncEnergyShield: 0,
    existingRuneIncArmour: 0,
    existingRuneIncEvasion: 0,
    existingRuneIncEnergyShield: 0,
  };
}

/**
 * Default socket count for the Quality & Runes Simulator:
 * - If the pasted item already has `Sockets: S ...` (> 0), use that count (clamped 1–3).
 * - Otherwise default to 2 for 2H weapons / Body Armours, and 1 for 1H weapons / Trap Tools / Gloves / Boots / Helmets / Shields.
 */
export function getDefaultSimulatorSockets(
  parsedSockets: number,
  categoryId: string | null
): number {
  if (Number.isFinite(parsedSockets) && parsedSockets > 0) {
    return Math.min(3, Math.max(1, Math.round(parsedSockets)));
  }
  if (!categoryId) return 1;
  const normalized = categoryId.toLowerCase();
  if (
    normalized === 'armour.chest' ||
    normalized === 'weapon.bow' ||
    normalized === 'weapon.crossbow' ||
    normalized === 'weapon.warstaff' ||
    normalized === 'weapon.staff' ||
    normalized === 'weapon.twohandmace' ||
    normalized === 'weapon.twohandsword' ||
    normalized === 'weapon.twohandaxe' ||
    normalized.includes('twohand') ||
    normalized.includes('quarterstaff')
  ) {
    return 2;
  }
  return 1;
}

export function canSimulateEquipment(stats?: EquipmentStatsLike | null): boolean {
  if (!stats) return false;
  if (stats.simBase?.kind === 'weapon') {
    return (
      stats.simBase.rawAps > 0 &&
      (stats.simBase.rawPhysMax > 0 ||
        stats.simBase.rawEleMax > 0 ||
        stats.simBase.rawChaosMax > 0)
    );
  }
  if (stats.simBase?.kind === 'defence') {
    return (
      stats.simBase.rawArmour > 0 ||
      stats.simBase.rawEvasion > 0 ||
      stats.simBase.rawEnergyShield > 0
    );
  }
  return (
    stats.rawTotalDps > 0 ||
    stats.rawArmour > 0 ||
    stats.rawEvasion > 0 ||
    stats.rawEnergyShield > 0
  );
}

/**
 * Formats a metric-accurate raw readout note for a Holistic card:
 * e.g. `HOLISTIC PDPS` -> `raw: 382 pDPS @ 0% Q`, `HOLISTIC EDPS` -> `raw: 33 eDPS @ 0% Q`,
 * `HOLISTIC TOTAL DPS` -> `raw: 415 DPS @ 0% Q`.
 */
export function formatHolisticRawDiffNote(
  stats: EquipmentStatsLike,
  mode?: HolisticTargetMode
): string | null {
  const q = stats.quality;
  const isDefence =
    mode === 'ar' ||
    mode === 'ev' ||
    mode === 'es' ||
    mode === 'both' ||
    (!mode && stats.simBase?.kind === 'defence');

  if (isDefence) {
    const differs =
      q !== 20 ||
      stats.hasRuneLocalMods ||
      stats.normalizedArmour !== stats.rawArmour ||
      stats.normalizedEvasion !== stats.rawEvasion ||
      stats.normalizedEnergyShield !== stats.rawEnergyShield;
    if (!differs) return null;

    const rawParts: string[] = [];
    if (stats.rawArmour > 0 && (!mode || mode === 'ar' || mode === 'both')) {
      rawParts.push(`${stats.rawArmour} AR`);
    }
    if (stats.rawEvasion > 0 && (!mode || mode === 'ev' || mode === 'both')) {
      rawParts.push(`${stats.rawEvasion} EV`);
    }
    if (stats.rawEnergyShield > 0 && (!mode || mode === 'es' || mode === 'both')) {
      rawParts.push(`${stats.rawEnergyShield} ES`);
    }
    if (rawParts.length === 0) {
      if (stats.rawArmour > 0) rawParts.push(`${stats.rawArmour} AR`);
      if (stats.rawEvasion > 0) rawParts.push(`${stats.rawEvasion} EV`);
      if (stats.rawEnergyShield > 0) rawParts.push(`${stats.rawEnergyShield} ES`);
    }

    const parts: string[] = [];
    if (rawParts.length > 0) {
      parts.push(`raw: ${rawParts.join(' / ')} @ ${q}% Q`);
    }
    if (stats.hasRuneLocalMods) {
      parts.push('runes excluded');
    }
    return parts.length > 0 ? parts.join(' · ') : null;
  }

  // Weapon DPS
  const differs =
    q !== 20 ||
    stats.hasRuneLocalMods ||
    stats.normalizedTotalDps !== stats.rawTotalDps ||
    stats.normalizedPdps !== stats.rawPdps ||
    stats.normalizedEdps !== stats.rawEdps;
  if (!differs) return null;

  const parts: string[] = [];
  if (mode === 'pdps') {
    if (stats.rawPdps > 0 || stats.rawTotalDps > 0) {
      parts.push(`raw: ${Math.round(stats.rawPdps)} pDPS @ ${q}% Q`);
    }
  } else if (mode === 'edps') {
    if (stats.rawEdps > 0 || stats.rawTotalDps > 0) {
      parts.push(`raw: ${Math.round(stats.rawEdps)} eDPS @ ${q}% Q`);
    }
  } else if (stats.rawTotalDps > 0) {
    parts.push(`raw: ${Math.round(stats.rawTotalDps)} DPS @ ${q}% Q`);
  }

  if (stats.hasRuneLocalMods) {
    parts.push('runes excluded');
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

export function formatWeaponDpsBreakdown(
  pdps: number,
  edps: number,
  totalDps: number
): string | null {
  if (totalDps <= 0) return null;
  const parts: string[] = [];
  if (pdps > 0) parts.push(`${round1(pdps).toFixed(1)} pDPS`);
  if (edps > 0) parts.push(`${round1(edps).toFixed(1)} eDPS`);
  if (parts.length < 2) return null;
  parts.push(`${round1(totalDps).toFixed(1)} Total`);
  return parts.join(' · ');
}

/**
 * Pure, O(1) "What-If" Quality & Runes simulator for both Weapons and Armours.
 * Operates strictly on the item's de-normalized 0%-Q, 0-Rune base (`simBase`) so existing
 * socketed `(rune)` lines are NEVER double-counted and Quality multiplies ONLY Weapon Physical
 * Damage and Armour Defences (never Elemental or Chaos damage).
 */
export function simulateItemWithRunes(
  stats: EquipmentStatsLike,
  targetQualityInput: number,
  selectedRunes: SimulatedRuneSlot[]
): ItemRuneSimulationResult {
  const targetQuality = Number.isFinite(targetQualityInput)
    ? Math.max(0, Math.min(40, targetQualityInput))
    : 20;
  const simBase = stats.simBase;

  const emptyResult: ItemRuneSimulationResult = {
    kind: null,
    targetQuality,
    socketCount: selectedRunes.length,
    hasSimulatedRunes: false,
    simPhysMin: 0,
    simPhysMax: 0,
    simEleMin: 0,
    simEleMax: 0,
    simChaosMin: 0,
    simChaosMax: 0,
    simAps: 0,
    simPdps: 0,
    simEdps: 0,
    simChaosDps: 0,
    simTotalDps: 0,
    basePdps: stats.normalizedPdps,
    baseEdps: stats.normalizedEdps,
    baseTotalDps: stats.normalizedTotalDps,
    rawPdps: stats.rawPdps,
    rawEdps: stats.rawEdps,
    rawTotalDps: stats.rawTotalDps,
    deltaPdpsVsBase: 0,
    deltaPdpsPctVsBase: 0,
    deltaEdpsVsBase: 0,
    deltaEdpsPctVsBase: 0,
    deltaTotalDpsVsBase: 0,
    deltaTotalDpsPctVsBase: 0,
    deltaPdpsVsRaw: 0,
    deltaEdpsVsRaw: 0,
    deltaTotalDpsVsRaw: 0,
    simArmour: 0,
    simEvasion: 0,
    simEnergyShield: 0,
    baseArmour: stats.normalizedArmour,
    baseEvasion: stats.normalizedEvasion,
    baseEnergyShield: stats.normalizedEnergyShield,
    rawArmour: stats.rawArmour,
    rawEvasion: stats.rawEvasion,
    rawEnergyShield: stats.rawEnergyShield,
    deltaArmourVsBase: 0,
    deltaArmourPctVsBase: 0,
    deltaEvasionVsBase: 0,
    deltaEvasionPctVsBase: 0,
    deltaEnergyShieldVsBase: 0,
    deltaEnergyShieldPctVsBase: 0,
    deltaArmourVsRaw: 0,
    deltaEvasionVsRaw: 0,
    deltaEnergyShieldVsRaw: 0,
  };

  if (!simBase || !simBase.kind) {
    return emptyResult;
  }

  const qMult = 1 + targetQuality / 100;

  if (simBase.kind === 'weapon') {
    let simIncPhys = 0;
    let simFlatPhysMin = 0;
    let simFlatPhysMax = 0;
    let simFlatEleMin = 0;
    let simFlatEleMax = 0;
    let simIncAs = 0;
    let hasSimulatedRunes = false;

    for (const slot of selectedRunes) {
      if (!slot || slot.presetId === 'none') continue;
      if (slot.presetId === 'custom') {
        const c = slot.custom ?? {};
        const incP = Number.isFinite(c.incPhys) ? Number(c.incPhys) : 0;
        const incA = Number.isFinite(c.incAs) ? Number(c.incAs) : 0;
        const fMin = Number.isFinite(c.flatMin) ? Math.max(0, Number(c.flatMin)) : 0;
        const fMax = Number.isFinite(c.flatMax) ? Math.max(fMin, Number(c.flatMax)) : fMin;
        simIncPhys += incP;
        simIncAs += incA;
        if (c.flatDamageType === 'ele') {
          simFlatEleMin += fMin;
          simFlatEleMax += fMax;
        } else {
          simFlatPhysMin += fMin;
          simFlatPhysMax += fMax;
        }
        if (incP !== 0 || incA !== 0 || fMin > 0 || fMax > 0) {
          hasSimulatedRunes = true;
        }
      } else {
        const preset = WEAPON_PRESET_MAP.get(slot.presetId);
        if (!preset) continue;
        simIncPhys += preset.incPhys ?? 0;
        simFlatPhysMin += preset.flatPhysMin ?? 0;
        simFlatPhysMax += preset.flatPhysMax ?? 0;
        simFlatEleMin += preset.flatEleMin ?? 0;
        simFlatEleMax += preset.flatEleMax ?? 0;
        simIncAs += preset.incAs ?? 0;
        hasSimulatedRunes = true;
      }
    }

    const physScale = Math.max(0, 1 + (simBase.explicitIncPhys + simIncPhys) / 100) * qMult;
    const hasPhys =
      simBase.unscaledPhysMax > 0 || simFlatPhysMax > 0 || simBase.unscaledPhysMin > 0 || simFlatPhysMin > 0;
    const simPhysMin = hasPhys ? Math.round((simBase.unscaledPhysMin + simFlatPhysMin) * physScale) : 0;
    const simPhysMax = hasPhys ? Math.round((simBase.unscaledPhysMax + simFlatPhysMax) * physScale) : 0;

    // Elemental and Chaos damage are NEVER multiplied by weapon Quality in PoE 2!
    const simEleMin = Math.round(simBase.cleanEleMin + simFlatEleMin);
    const simEleMax = Math.round(simBase.cleanEleMax + simFlatEleMax);
    const simChaosMin = Math.round(simBase.cleanChaosMin);
    const simChaosMax = Math.round(simBase.cleanChaosMax);

    const simAps =
      simIncAs === 0
        ? simBase.cleanAps
        : simBase.baseAps * Math.max(0.1, 1 + (simBase.explicitIncAs + simIncAs) / 100);

    const physAvg = (simPhysMin + simPhysMax) / 2;
    const eleAvg = (simEleMin + simEleMax) / 2;
    const chaosAvg = (simChaosMin + simChaosMax) / 2;

    const simPdps = simAps > 0 && physAvg > 0 ? round1(physAvg * simAps) : 0;
    const simEdps = simAps > 0 && eleAvg > 0 ? round1(eleAvg * simAps) : 0;
    const simChaosDps = simAps > 0 && chaosAvg > 0 ? round1(chaosAvg * simAps) : 0;
    const simTotalDps =
      simAps > 0 && physAvg + eleAvg + chaosAvg > 0
        ? round1((physAvg + eleAvg + chaosAvg) * simAps)
        : 0;

    const deltaPdpsVsBase = round1(simPdps - stats.normalizedPdps);
    const deltaEdpsVsBase = round1(simEdps - stats.normalizedEdps);
    const deltaTotalDpsVsBase = round1(simTotalDps - stats.normalizedTotalDps);

    return {
      ...emptyResult,
      kind: 'weapon',
      hasSimulatedRunes,
      simPhysMin,
      simPhysMax,
      simEleMin,
      simEleMax,
      simChaosMin,
      simChaosMax,
      simAps,
      simPdps,
      simEdps,
      simChaosDps,
      simTotalDps,
      deltaPdpsVsBase,
      deltaPdpsPctVsBase: pctDelta(deltaPdpsVsBase, stats.normalizedPdps),
      deltaEdpsVsBase,
      deltaEdpsPctVsBase: pctDelta(deltaEdpsVsBase, stats.normalizedEdps),
      deltaTotalDpsVsBase,
      deltaTotalDpsPctVsBase: pctDelta(deltaTotalDpsVsBase, stats.normalizedTotalDps),
      deltaPdpsVsRaw: round1(simPdps - stats.rawPdps),
      deltaEdpsVsRaw: round1(simEdps - stats.rawEdps),
      deltaTotalDpsVsRaw: round1(simTotalDps - stats.rawTotalDps),
    };
  }

  // Armour / Shield Defence simulation
  let simIncDef = 0;
  let hasSimulatedRunes = false;

  for (const slot of selectedRunes) {
    if (!slot || slot.presetId === 'none') continue;
    if (slot.presetId === 'custom') {
      const incD = Number.isFinite(slot.custom?.incDef) ? Number(slot.custom?.incDef) : 0;
      simIncDef += incD;
      if (incD !== 0) hasSimulatedRunes = true;
    } else {
      const preset = ARMOUR_PRESET_MAP.get(slot.presetId);
      if (!preset) continue;
      simIncDef += preset.incDef ?? 0;
      hasSimulatedRunes = true;
    }
  }

  const simArmour =
    simBase.unscaledArmour > 0
      ? Math.round(
          simBase.unscaledArmour *
            Math.max(0, 1 + (simBase.explicitIncArmour + simIncDef) / 100) *
            qMult
        )
      : 0;
  const simEvasion =
    simBase.unscaledEvasion > 0
      ? Math.round(
          simBase.unscaledEvasion *
            Math.max(0, 1 + (simBase.explicitIncEvasion + simIncDef) / 100) *
            qMult
        )
      : 0;
  const simEnergyShield =
    simBase.unscaledEnergyShield > 0
      ? Math.round(
          simBase.unscaledEnergyShield *
            Math.max(0, 1 + (simBase.explicitIncEnergyShield + simIncDef) / 100) *
            qMult
        )
      : 0;

  const deltaArmourVsBase = simArmour - stats.normalizedArmour;
  const deltaEvasionVsBase = simEvasion - stats.normalizedEvasion;
  const deltaEnergyShieldVsBase = simEnergyShield - stats.normalizedEnergyShield;

  return {
    ...emptyResult,
    kind: 'defence',
    hasSimulatedRunes,
    simArmour,
    simEvasion,
    simEnergyShield,
    deltaArmourVsBase,
    deltaArmourPctVsBase: pctDelta(deltaArmourVsBase, stats.normalizedArmour),
    deltaEvasionVsBase,
    deltaEvasionPctVsBase: pctDelta(deltaEvasionVsBase, stats.normalizedEvasion),
    deltaEnergyShieldVsBase,
    deltaEnergyShieldPctVsBase: pctDelta(deltaEnergyShieldVsBase, stats.normalizedEnergyShield),
    deltaArmourVsRaw: simArmour - stats.rawArmour,
    deltaEvasionVsRaw: simEvasion - stats.rawEvasion,
    deltaEnergyShieldVsRaw: simEnergyShield - stats.rawEnergyShield,
  };
}
