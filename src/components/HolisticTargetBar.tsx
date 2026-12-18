import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ExternalLink,
  Layers,
  RotateCcw,
  Shield,
  Swords,
} from 'lucide-react';
import {
  HolisticAsOverride,
  HolisticPrefixOverride,
  HolisticTargetMode,
  HolisticTargetState,
  ParetoStepPct,
  ParetoSweepState,
} from '../types/poe2';
import {
  HolisticCalculationResult,
  getHolisticModeLabel,
  getHolisticModeShortLabel,
} from '../utils/holisticEngine';
import { ParetoBand } from '../utils/paretoSweepEngine';
import { InflatingRuneStat } from '../utils/statMatcher';
import { PerfectionSlider } from './PerfectionSlider';

interface HolisticTargetBarProps {
  state: HolisticTargetState;
  result: HolisticCalculationResult;
  excludedRuneStats: InflatingRuneStat[];
  onChange: (patch: Partial<HolisticTargetState>) => void;
  onExcludeLocalMods: (modIds: string[]) => void;
  // Pareto Sweep (v1.036)
  paretoState: ParetoSweepState;
  paretoBands: ParetoBand[];
  paretoOpenedIndices: ReadonlySet<number>;
  paretoNextBand: ParetoBand | null;
  weightedMax: number;
  onParetoChange: (patch: Partial<ParetoSweepState>) => void;
  onOpenParetoBand: (band: ParetoBand) => void;
  onOpenNextParetoBand: () => void;
  onResetParetoOpened: () => void;
}

function formatInt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

function formatCompactVal(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '');
}

function formatParetoBandPillLabel(
  band: ParetoBand,
  metricLabel: string
): { hText: string; wText: string } {
  if (band.isHolisticOnly) {
    const valStr =
      band.secondaryHolisticValMin !== null && band.holisticValMin !== null
        ? `${formatCompactVal(band.holisticValMin)}/${formatCompactVal(band.secondaryHolisticValMin)}+`
        : band.holisticValMin !== null
          ? `${formatCompactVal(band.holisticValMin)}+`
          : '—';
    return {
      hText: `${band.holisticPctMin ?? 0}%+ (${valStr})`,
      wText: 'Any Mods',
    };
  }

  if (band.isModsOnly) {
    const wValStr =
      band.weightedThreshold !== null ? ` (${formatCompactVal(band.weightedThreshold)})` : '';
    return {
      hText: `Any ${metricLabel}`,
      wText: `≥${formatCompactVal(band.weightedPctMin)}%${wValStr}`,
    };
  }

  const pctRange =
    band.holisticPctMax === null
      ? `${band.holisticPctMin ?? 0}%+`
      : `${band.holisticPctMin ?? 0}–${band.holisticPctMax}%`;

  let valRange = '';
  if (band.secondaryHolisticValMin !== null && band.holisticValMin !== null) {
    valRange = ` (${formatCompactVal(band.holisticValMin)}/${formatCompactVal(band.secondaryHolisticValMin)}+)`;
  } else if (band.holisticValMin !== null) {
    valRange =
      band.holisticValMax !== null
        ? ` (${formatCompactVal(band.holisticValMin)}–${formatCompactVal(band.holisticValMax)})`
        : ` (${formatCompactVal(band.holisticValMin)}+)`;
  }

  const wValStr =
    band.weightedThreshold !== null ? ` (${formatCompactVal(band.weightedThreshold)})` : '';

  return {
    hText: `${pctRange}${valRange}`,
    wText: `≥${formatCompactVal(band.weightedPctMin)}%${wValStr}`,
  };
}

export const HolisticTargetBar: React.FC<HolisticTargetBarProps> = ({
  state,
  result,
  excludedRuneStats,
  onChange,
  onExcludeLocalMods,
  paretoState,
  paretoBands,
  paretoOpenedIndices,
  paretoNextBand,
  weightedMax,
  onParetoChange,
  onOpenParetoBand,
  onOpenNextParetoBand,
  onResetParetoOpened,
}) => {
  const [draftPct, setDraftPct] = useState(String(state.perfectionPct));
  const [draftHybridTarget, setDraftHybridTarget] = useState(String(paretoState.hybridTargetPct));
  const [draftFloorPct, setDraftFloorPct] = useState(String(paretoState.floorPct));

  useEffect(() => {
    setDraftPct(String(state.perfectionPct));
  }, [state.perfectionPct]);

  useEffect(() => {
    setDraftHybridTarget(String(paretoState.hybridTargetPct));
  }, [paretoState.hybridTargetPct]);

  useEffect(() => {
    setDraftFloorPct(String(paretoState.floorPct));
  }, [paretoState.floorPct]);

  if (!result.isSupported) {
    return null;
  }

  const isWeapon = result.kind === 'weapon';
  const titleText = isWeapon ? 'HOLISTIC DPS' : 'HOLISTIC DEFENCE';
  const Icon = isWeapon ? Swords : Shield;

  // Collapsed compact bar (~34px) when Off
  if (!result.isActive || state.mode === 'off') {
    return (
      <section
        aria-label={isWeapon ? 'Holistic Weapon DPS Target' : 'Holistic Defence Target'}
        data-testid="holistic-target-bar"
        data-holistic-active="false"
        className="rounded-lg border border-[#272731] bg-[#131319] px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 min-h-[34px]"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Icon className="w-3.5 h-3.5 text-[#c89b3c] shrink-0" />
          <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#d9cba6] whitespace-nowrap">
            {titleText}
          </span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#1b1b24] text-[#85827a] border border-[#2a2a36]">
            Off
          </span>
          <span className="text-[11px] text-[#7f7c73] truncate hidden sm:inline">
            Enable 20% Q base + affix % ceiling floor
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {result.availableModes.map((mode) => (
            <button
              key={mode}
              type="button"
              data-testid={`holistic-enable-${mode}`}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onChange({ mode, excludeInflatingRunes: false });
              }}
              className="px-2 py-0.5 rounded text-[10.5px] font-medium bg-[#1b1b24] hover:bg-[#c89b3c]/20 text-[#d8d3c8] hover:text-[#f5d78e] border border-[#2e2e3a] hover:border-[#c89b3c]/60 transition-colors cursor-pointer whitespace-nowrap"
              title={`Enable ${titleText} targeting ${getHolisticModeLabel(mode)}`}
            >
              {isWeapon || result.availableModes.length <= 2
                ? getHolisticModeLabel(mode)
                : getHolisticModeShortLabel(mode)}
            </button>
          ))}
        </div>
      </section>
    );
  }

  const commitDraftPct = (raw: string) => {
    const parsed = Number.parseInt(raw.trim(), 10);
    if (Number.isFinite(parsed)) {
      const clamped = Math.max(0, Math.min(100, parsed));
      onChange({ perfectionPct: clamped });
      setDraftPct(String(clamped));
    } else {
      setDraftPct(String(state.perfectionPct));
    }
  };

  const commitDraftHybridTarget = (raw: string) => {
    const parsed = Number.parseInt(raw.trim(), 10);
    if (Number.isFinite(parsed)) {
      const clamped = Math.max(10, Math.min(95, parsed));
      onParetoChange({ hybridTargetPct: clamped });
      setDraftHybridTarget(String(clamped));
    } else {
      setDraftHybridTarget(String(paretoState.hybridTargetPct));
    }
  };

  const commitDraftFloorPct = (raw: string) => {
    const parsed = Number.parseInt(raw.trim(), 10);
    if (Number.isFinite(parsed)) {
      const clamped = Math.max(0, Math.min(70, parsed));
      onParetoChange({ floorPct: clamped });
      setDraftFloorPct(String(clamped));
    } else {
      setDraftFloorPct(String(paretoState.floorPct));
    }
  };

  const prefixOptions: Array<{ value: HolisticPrefixOverride; label: string }> = [
    { value: 'auto', label: `Auto (${result.budget.autoPrefixBudget} Pre)` },
    { value: 3, label: '3' },
    { value: 2, label: '2' },
    { value: 1, label: '1' },
  ];

  const asOptions: Array<{ value: HolisticAsOverride; label: string }> = [
    { value: 'auto', label: `Auto (${result.budget.autoAsBudget === 1 ? 'On' : 'Off'})` },
    { value: 'on', label: 'On' },
    { value: 'off', label: 'Off' },
  ];

  const maxCeilingSummary =
    result.stats.length > 0
      ? result.stats.map((s) => `${formatInt(s.maxCeiling)} ${s.shortLabel}`).join(' / ')
      : '—';

  const targetFloorSummary =
    result.stats.length > 0
      ? `Min ${result.stats.map((s) => `${formatInt(s.targetFloor)} ${s.shortLabel}`).join(' · ')}`
      : 'No base data';

  const overlapCount = result.overlappingSelectedModIds.length;
  const activeMetricShortLabel =
    result.stats.length > 1
      ? result.stats.map((s) => s.shortLabel).join('/')
      : result.stats[0]?.shortLabel ?? getHolisticModeShortLabel(result.mode);

  const runeToggleChecked = state.excludeInflatingRunes === true;
  const runeToggleLabel = isWeapon ? 'No DPS Runes' : 'No Def Runes';
  const runeCount = excludedRuneStats.length;
  const runeTooltip =
    runeCount > 0
      ? `Excludes ${runeCount} inflating ${isWeapon ? 'weapon DPS' : 'defence'} rune stat${
          runeCount === 1 ? '' : 's'
        } via Trade NOT (0-socket, empty-socket, and non-inflating resistance/utility runes still pass):\n${excludedRuneStats
          .map((r) => `• ${r.text}`)
          .join('\n')}`
      : `Excludes inflating ${isWeapon ? 'weapon DPS' : 'defence'} rune.stat_* mods via Trade NOT when available in the loaded Trade catalog.`;

  const renderSafeguardControls = () => (
    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
      <label
        title={runeTooltip}
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10.5px] cursor-pointer select-none whitespace-nowrap transition-colors ${
          runeToggleChecked
            ? 'bg-[#171722] border-[#353546] text-[#d9d5cb] hover:border-[#c89b3c]/50'
            : 'bg-[#0e0e13] border-[#24242f] text-[#7c7970] hover:text-[#b7b4aa]'
        }`}
      >
        <input
          type="checkbox"
          data-testid="holistic-exclude-runes-checkbox"
          checked={runeToggleChecked}
          onChange={(e) => onChange({ excludeInflatingRunes: e.target.checked })}
          className="w-3 h-3 rounded border-[#3a3a4a] bg-[#0c0c10] accent-[#c89b3c] cursor-pointer"
        />
        <span>{runeToggleLabel}</span>
      </label>

      {overlapCount > 0 && (
        <button
          type="button"
          data-testid="holistic-exclude-local-btn"
          onClick={(e) => {
            if (e.detail > 0) e.currentTarget.blur();
            onExcludeLocalMods(result.overlappingSelectedModIds);
          }}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-medium bg-[#f59e0b]/15 hover:bg-[#f59e0b]/25 text-[#fbbf24] border border-[#f59e0b]/45 transition-colors cursor-pointer whitespace-nowrap"
          title="Uncheck selected local defence/weapon mods already covered by Holistic Target to avoid double-counting in Weighted Sum"
        >
          <AlertTriangle className="w-3 h-3 shrink-0" />
          <span>
            Exclude {overlapCount} local mod{overlapCount === 1 ? '' : 's'}
          </span>
        </button>
      )}
    </div>
  );

  const wH = paretoState.holisticWeightPct;
  const wMods = 100 - wH;
  const balanceReadout =
    wH === 100
      ? `100% ${activeMetricShortLabel} only`
      : wH === 0
        ? '100% Mods only'
        : `${wH}% ${activeMetricShortLabel} · ${wMods}% Mods`;
  const needsWeightedMods = paretoState.enabled && wH < 100 && weightedMax <= 0;
  const totalBands = paretoBands.length;
  const allBandsOpened = totalBands > 0 && paretoNextBand === null;
  const hasOverlapHint = paretoBands.some((b) => b.overlapPossible);
  const stepOptions: ParetoStepPct[] = [5, 10, 15];

  return (
    <section
      aria-label={isWeapon ? 'Holistic Weapon DPS Target' : 'Holistic Defence Target'}
      data-testid="holistic-target-bar"
      data-holistic-active="true"
      className="rounded-lg border border-[#c89b3c]/40 bg-[#14131a] px-2.5 py-1.5 space-y-1.5"
    >
      {/* Row 1: Mode selector + Slot budget + Pareto Sweep toggle + 100% Max reference */}
      <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#e0b455] whitespace-nowrap">
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{titleText}</span>
          </span>

          {/* Mode Pills */}
          <div className="inline-flex items-center p-0.5 rounded bg-[#0e0e13] border border-[#262632]">
            <button
              type="button"
              data-testid="holistic-mode-off"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onChange({ mode: 'off' });
              }}
              className="px-1.5 py-0.5 rounded text-[10px] font-medium text-[#8d8a81] hover:text-[#ecebe6] transition-colors cursor-pointer"
            >
              Off
            </button>
            {result.availableModes.map((m: Exclude<HolisticTargetMode, 'off'>) => {
              const active = result.mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  data-testid={`holistic-mode-${m}`}
                  aria-pressed={active}
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    onChange({ mode: m });
                  }}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#c89b3c]/25 text-[#f7dca0] border border-[#c89b3c]/60'
                      : 'text-[#9c9990] hover:text-[#ecebe6] border border-transparent'
                  }`}
                >
                  {isWeapon || result.availableModes.length <= 2
                    ? getHolisticModeLabel(m)
                    : getHolisticModeShortLabel(m)}
                </button>
              );
            })}
          </div>

          {/* Prefix Slot Budget Pills */}
          <div
            className="inline-flex items-center p-0.5 rounded bg-[#0e0e13] border border-[#262632]"
            title={`Local prefix slots budgeted for 100% ceiling (Hard reserved: ${result.budget.hardPre}, Soft weighted: ${result.budget.softPre})`}
          >
            {prefixOptions.map((opt) => {
              const active = state.prefixOverride === opt.value;
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  data-testid={`holistic-prefix-${opt.value}`}
                  aria-pressed={active}
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    onChange({ prefixOverride: opt.value });
                  }}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#262634] text-[#f2e8cf] border border-[#c89b3c]/50'
                      : 'text-[#8c8980] hover:text-[#ecebe6] border border-transparent'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Weapon Local Attack Speed Suffix Toggle */}
          {isWeapon && (
            <div
              className="inline-flex items-center gap-0.5 p-0.5 rounded bg-[#0e0e13] border border-[#262632]"
              title={`Local Attack Speed suffix slot (Hard reserved non-local suffixes: ${result.budget.hardSuf})`}
            >
              <span className="px-1 text-[9.5px] font-mono text-[#7c7970]">AS:</span>
              {asOptions.map((opt) => {
                const active = state.asOverride === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    data-testid={`holistic-as-${opt.value}`}
                    aria-pressed={active}
                    onClick={(e) => {
                      if (e.detail > 0) e.currentTarget.blur();
                      onChange({ asOverride: opt.value });
                    }}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#262634] text-[#f2e8cf] border border-[#c89b3c]/50'
                        : 'text-[#8c8980] hover:text-[#ecebe6] border border-transparent'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Pareto Sweep Pill Toggle */}
          <button
            type="button"
            data-testid="pareto-sweep-toggle"
            aria-pressed={paretoState.enabled}
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              onParetoChange({ enabled: !paretoState.enabled });
            }}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              paretoState.enabled
                ? 'bg-[#c89b3c]/25 text-[#f7dca0] border-[#c89b3c]/70'
                : 'bg-[#1a1a23] text-[#c7c3b8] border-[#303040] hover:border-[#c89b3c]/50 hover:text-[#f5d78e]'
            }`}
            title="Pareto Sweep — slice Holistic DPS/Defence into disjoint search bands traded off against Weighted Sum"
          >
            <Layers className="w-3 h-3 shrink-0" />
            <span>Pareto Sweep</span>
          </button>
        </div>

        {/* 100% Theoretical Max Reference Readout */}
        <div
          data-testid="holistic-max-readout"
          className="text-[11px] text-[#9c9990] flex items-center gap-1.5 min-w-0"
          title="100% theoretical ceiling at 20% Quality with zero runes/socketables"
        >
          <span className="text-[#85827a] shrink-0">100% Max:</span>
          <span className="font-mono font-semibold text-[#ecebe6] tabular-nums whitespace-nowrap">
            {maxCeilingSummary}
          </span>
          {result.referenceBaseName && (
            <span className="text-[10.5px] text-[#7c7970] truncate max-w-[230px]">
              ({result.referenceBaseName} @ 20% Q)
            </span>
          )}
        </div>
      </div>

      {/* Row 2: Standard Holistic controls OR Inline Pareto Sweep Tray */}
      {!paretoState.enabled ? (
        <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 pt-1 border-t border-[#22222c]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <div className="inline-flex items-center gap-2">
              <span className="text-[10.5px] text-[#9c9990] whitespace-nowrap">Target %</span>
              <PerfectionSlider
                value={state.perfectionPct}
                onChange={(next) => onChange({ perfectionPct: next })}
                ariaLabel="Holistic target perfection slider"
                testId="holistic-perfection-slider"
                title="Drag 0–100% to dial in your Holistic ceiling target"
              />
              <div className="inline-flex items-center relative">
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  aria-label="Holistic target perfection percent"
                  data-testid="holistic-pct-input"
                  value={draftPct}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraftPct(val);
                    const parsed = Number.parseInt(val, 10);
                    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
                      onChange({ perfectionPct: parsed });
                    }
                  }}
                  onBlur={() => commitDraftPct(draftPct)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      commitDraftPct(draftPct);
                      (e.target as HTMLInputElement).blur();
                    }
                  }}
                  className="w-12 h-6 pl-1.5 pr-4 rounded bg-[#0e0e13] border border-[#2f2f3c] text-[11px] font-mono tabular-nums text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
                />
                <span className="pointer-events-none absolute right-1.5 text-[10px] font-mono text-[#7c7970]">
                  %
                </span>
              </div>
            </div>

            {/* Highlighted Output Floor Pill */}
            <span
              data-testid="holistic-floor-pill"
              className="inline-flex items-center px-2 py-0.5 rounded bg-[#c89b3c]/15 border border-[#c89b3c]/55 text-[#f7dca0] text-[11px] font-mono font-semibold tabular-nums whitespace-nowrap"
              title="Auto-synced into Equipment Filters in the Trade search payload"
            >
              {targetFloorSummary}
            </span>

            {/* Muted Equivalent Average Tier Readout with Hover Roll Breakdown */}
            {result.rollQualityLabel && (
              <span
                data-testid="holistic-roll-quality"
                title={result.rollQualityTooltip || undefined}
                className={`text-[10.5px] font-mono text-[#a39f95] whitespace-nowrap ${
                  result.rollQualityTooltip
                    ? 'cursor-help underline decoration-dotted decoration-[#5b5952] underline-offset-2'
                    : ''
                }`}
              >
                {result.rollQualityLabel}
              </span>
            )}
          </div>

          {renderSafeguardControls()}
        </div>
      ) : (
        <div
          data-testid="pareto-sweep-tray"
          className="rounded-md border border-[#c89b3c]/30 bg-[#0e0e14] px-2.5 py-2 space-y-2"
        >
          {/* Pareto Controls Strip */}
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              {/* Hybrid Target % */}
              <div className="inline-flex items-center gap-1.5">
                <span className="text-[10.5px] text-[#9c9990] whitespace-nowrap">
                  Hybrid Target
                </span>
                <input
                  type="range"
                  min={10}
                  max={95}
                  step={1}
                  aria-label="Pareto hybrid target percent slider"
                  data-testid="pareto-target-slider"
                  value={paretoState.hybridTargetPct}
                  onChange={(e) => {
                    const next = Number.parseInt(e.target.value, 10);
                    if (Number.isFinite(next)) {
                      onParetoChange({ hybridTargetPct: next });
                    }
                  }}
                  className="w-20 accent-[#c89b3c] cursor-pointer"
                />
                <div className="inline-flex items-center relative">
                  <input
                    type="number"
                    min={10}
                    max={95}
                    step={1}
                    aria-label="Pareto hybrid target percent"
                    data-testid="pareto-target-input"
                    value={draftHybridTarget}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftHybridTarget(val);
                      const parsed = Number.parseInt(val, 10);
                      if (Number.isFinite(parsed) && parsed >= 10 && parsed <= 95) {
                        onParetoChange({ hybridTargetPct: parsed });
                      }
                    }}
                    onBlur={() => commitDraftHybridTarget(draftHybridTarget)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.stopPropagation();
                        commitDraftHybridTarget(draftHybridTarget);
                        (e.target as HTMLInputElement).blur();
                      }
                    }}
                    className="w-12 h-6 pl-1.5 pr-4 rounded bg-[#14141d] border border-[#2f2f3c] text-[11px] font-mono tabular-nums text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
                  />
                  <span className="pointer-events-none absolute right-1.5 text-[10px] font-mono text-[#7c7970]">
                    %
                  </span>
                </div>
              </div>

              {/* Balance Slider (0..100 step 5) + Quick 50/50 Reset + Live Readout */}
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="pareto-balance-reset"
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    onParetoChange({ holisticWeightPct: 50 });
                  }}
                  title="Click to snap Balance back to 50/50"
                  className={`text-[10.5px] whitespace-nowrap transition-colors cursor-pointer ${
                    wH === 50
                      ? 'text-[#9c9990] hover:text-[#ecebe6]'
                      : 'text-[#e0b455] hover:text-[#f7dca0] underline decoration-dotted underline-offset-2'
                  }`}
                >
                  Balance (50/50)
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  aria-label="Pareto holistic vs mods balance slider"
                  data-testid="pareto-balance-slider"
                  value={wH}
                  onChange={(e) => {
                    const next = Number.parseInt(e.target.value, 10);
                    if (Number.isFinite(next)) {
                      onParetoChange({ holisticWeightPct: next });
                    }
                  }}
                  className="w-24 accent-[#c89b3c] cursor-pointer"
                />
                <span
                  data-testid="pareto-balance-readout"
                  className="text-[10.5px] font-mono font-medium text-[#f2e8cf] bg-[#161620] border border-[#2c2c3a] px-1.5 py-0.5 rounded tabular-nums whitespace-nowrap"
                >
                  {balanceReadout}
                </span>
              </div>

              {/* Step Pills (5% | 10% | 15%) */}
              <div className="inline-flex items-center gap-1">
                <span className="text-[10.5px] text-[#9c9990] whitespace-nowrap">Step</span>
                <div className="inline-flex items-center p-0.5 rounded bg-[#14141d] border border-[#262632]">
                  {stepOptions.map((step) => {
                    const active = paretoState.stepPct === step;
                    return (
                      <button
                        key={step}
                        type="button"
                        data-testid={`pareto-step-${step}`}
                        aria-pressed={active}
                        onClick={(e) => {
                          if (e.detail > 0) e.currentTarget.blur();
                          onParetoChange({ stepPct: step });
                        }}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#c89b3c]/25 text-[#f7dca0] border border-[#c89b3c]/60'
                            : 'text-[#8c8980] hover:text-[#ecebe6] border border-transparent'
                        }`}
                      >
                        {step}%
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Floor % */}
              <div className="inline-flex items-center gap-1">
                <span className="text-[10.5px] text-[#9c9990] whitespace-nowrap">Floor</span>
                <div className="inline-flex items-center relative">
                  <input
                    type="number"
                    min={0}
                    max={70}
                    step={5}
                    aria-label="Pareto minimum axis floor percent"
                    data-testid="pareto-floor-input"
                    value={draftFloorPct}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftFloorPct(val);
                      const parsed = Number.parseInt(val, 10);
                      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 70) {
                        onParetoChange({ floorPct: parsed });
                      }
                    }}
                    onBlur={() => commitDraftFloorPct(draftFloorPct)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.stopPropagation();
                        commitDraftFloorPct(draftFloorPct);
                        (e.target as HTMLInputElement).blur();
                      }
                    }}
                    className="w-12 h-6 pl-1.5 pr-4 rounded bg-[#14141d] border border-[#2f2f3c] text-[11px] font-mono tabular-nums text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
                  />
                  <span className="pointer-events-none absolute right-1.5 text-[10px] font-mono text-[#7c7970]">
                    %
                  </span>
                </div>
              </div>
            </div>

            {renderSafeguardControls()}
          </div>

          {/* Crisp Amber Warning when weightedMax === 0 and Balance < 100% Holistic */}
          {needsWeightedMods && (
            <div
              data-testid="pareto-no-mods-warning"
              className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#f59e0b]/12 border border-[#f59e0b]/40 text-[11px] text-[#fbbf24]"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>Select ≥1 weighted mod or set Balance to 100% Holistic</span>
            </div>
          )}

          {/* Execution & Band Queue Row */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#1f1f2b]">
            {/* Primary Action Button */}
            <button
              type="button"
              data-testid="pareto-open-next-btn"
              disabled={needsWeightedMods}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                if (allBandsOpened) {
                  onResetParetoOpened();
                } else {
                  onOpenNextParetoBand();
                }
              }}
              className={`h-7 inline-flex items-center gap-1.5 px-2.5 rounded text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                needsWeightedMods
                  ? 'bg-[#25242e] text-[#7c7970] border border-[#323240] cursor-not-allowed'
                  : allBandsOpened
                    ? 'bg-[#34d399]/18 hover:bg-[#34d399]/28 text-[#6ee7b7] border border-[#34d399]/50 cursor-pointer'
                    : 'bg-[#c89b3c] hover:bg-[#d9ac4c] text-[#0c0c0e] cursor-pointer'
              }`}
              title={
                needsWeightedMods
                  ? 'Select at least 1 weighted mod or set Balance to 100% Holistic'
                  : allBandsOpened
                    ? 'All Pareto bands opened — click to reset queue'
                    : 'Open next unopened Pareto band on PoE 2 Trade (Shortcut: Enter)'
              }
            >
              {allBandsOpened ? (
                <>
                  <RotateCcw className="w-3 h-3 shrink-0" />
                  <span>All {totalBands} Opened · Reset</span>
                </>
              ) : (
                <>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                  <span>
                    Open Next ({paretoNextBand?.index ?? 1}/{totalBands}) ↵
                  </span>
                </>
              )}
            </button>

            {/* Subtle Reset Button */}
            {paretoOpenedIndices.size > 0 && !allBandsOpened && (
              <button
                type="button"
                data-testid="pareto-reset-btn"
                onClick={(e) => {
                  if (e.detail > 0) e.currentTarget.blur();
                  onResetParetoOpened();
                }}
                className="h-7 inline-flex items-center gap-1 px-2 rounded text-[10.5px] font-medium bg-[#171722] hover:bg-[#222230] text-[#b4b0a5] hover:text-[#ecebe6] border border-[#2c2c3a] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Clear opened checkmarks and restart from Band #1"
              >
                <RotateCcw className="w-3 h-3 shrink-0" />
                <span>Reset</span>
              </button>
            )}

            {/* Clickable Band Pills */}
            <div className="flex flex-wrap items-center gap-1 flex-1 min-w-0">
              {paretoBands.map((band) => {
                const isOpened = paretoOpenedIndices.has(band.index);
                const isNext = paretoNextBand?.index === band.index;
                const { hText, wText } = formatParetoBandPillLabel(band, activeMetricShortLabel);
                return (
                  <button
                    key={band.index}
                    type="button"
                    data-testid={`pareto-band-pill-${band.index}`}
                    data-band-opened={isOpened ? 'true' : 'false'}
                    data-band-active={isNext ? 'true' : 'false'}
                    disabled={needsWeightedMods}
                    onClick={(e) => {
                      if (e.detail > 0) e.currentTarget.blur();
                      onOpenParetoBand(band);
                    }}
                    title={`Open Band #${band.index} on PoE 2 Trade: ${hText} · ${wText}`}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-mono tabular-nums border transition-colors whitespace-nowrap ${
                      needsWeightedMods
                        ? 'bg-[#13131b] border-[#252532] text-[#6d6a63] cursor-not-allowed'
                        : isOpened
                          ? 'bg-[#34d399]/10 border-[#34d399]/45 text-[#6ee7b7] hover:bg-[#34d399]/18 cursor-pointer'
                          : isNext
                            ? 'bg-[#c89b3c]/18 border-[#c89b3c] text-[#f7dca0] hover:bg-[#c89b3c]/28 cursor-pointer'
                            : 'bg-[#14141d] border-[#2a2a36] text-[#c7c3b8] hover:border-[#c89b3c]/50 hover:text-[#ecebe6] cursor-pointer'
                    }`}
                  >
                    {isOpened ? (
                      <Check className="w-3 h-3 text-[#34d399] shrink-0" />
                    ) : (
                      <span
                        className={
                          isNext ? 'text-[#e0b455] font-semibold' : 'text-[#85827a]'
                        }
                      >
                        #{band.index}
                      </span>
                    )}
                    <span>{hText}</span>
                    <span className="text-[#5e5c56]">·</span>
                    <span>{wText}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {hasOverlapHint && (
            <p
              data-testid="pareto-both-overlap-hint"
              className="text-[10px] text-[#8d8a81] leading-tight"
            >
              Dual-defence Both omits upper max so high-primary/mid-secondary hybrids aren&apos;t
              dropped (minor overlap across bands possible).
            </p>
          )}
        </div>
      )}
    </section>
  );
};
