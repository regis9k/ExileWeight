import React, { useEffect, useState } from 'react';
import { AlertTriangle, Shield, Swords } from 'lucide-react';
import {
  HolisticAsOverride,
  HolisticPrefixOverride,
  HolisticTargetMode,
  HolisticTargetState,
} from '../types/poe2';
import {
  HolisticCalculationResult,
  getHolisticModeLabel,
  getHolisticModeShortLabel,
} from '../utils/holisticEngine';
import { InflatingRuneStat } from '../utils/statMatcher';

interface HolisticTargetBarProps {
  state: HolisticTargetState;
  result: HolisticCalculationResult;
  excludedRuneStats: InflatingRuneStat[];
  onChange: (patch: Partial<HolisticTargetState>) => void;
  onExcludeLocalMods: (modIds: string[]) => void;
}

const QUICK_PERFECTION_PCTS = [50, 60, 70, 80];

function formatInt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

export const HolisticTargetBar: React.FC<HolisticTargetBarProps> = ({
  state,
  result,
  excludedRuneStats,
  onChange,
  onExcludeLocalMods,
}) => {
  const [draftPct, setDraftPct] = useState(String(state.perfectionPct));

  useEffect(() => {
    setDraftPct(String(state.perfectionPct));
  }, [state.perfectionPct]);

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
              onClick={() => onChange({ mode, excludeInflatingRunes: true })}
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
      const clamped = Math.max(1, Math.min(100, parsed));
      onChange({ perfectionPct: clamped });
      setDraftPct(String(clamped));
    } else {
      setDraftPct(String(state.perfectionPct));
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

  return (
    <section
      aria-label={isWeapon ? 'Holistic Weapon DPS Target' : 'Holistic Defence Target'}
      data-testid="holistic-target-bar"
      data-holistic-active="true"
      className="rounded-lg border border-[#c89b3c]/40 bg-[#14131a] px-2.5 py-1.5 space-y-1.5"
    >
      {/* Row 1: Mode selector + Slot budget + 100% Max reference */}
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
              onClick={() => onChange({ mode: 'off' })}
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
                  onClick={() => onChange({ mode: m })}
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
                  onClick={() => onChange({ prefixOverride: opt.value })}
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
                    onClick={() => onChange({ asOverride: opt.value })}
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

      {/* Row 2: % Perfection quick buttons + input + output floor pill + avg T1 rolls + Exclude local safeguard */}
      <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 pt-1 border-t border-[#22222c]">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <div className="inline-flex items-center gap-1">
            <span className="text-[10.5px] text-[#9c9990] whitespace-nowrap">Target %</span>
            <div className="inline-flex items-center gap-0.5">
              {QUICK_PERFECTION_PCTS.map((pct) => {
                const active = state.perfectionPct === pct;
                return (
                  <button
                    key={pct}
                    type="button"
                    data-testid={`holistic-pct-${pct}`}
                    onClick={() => onChange({ perfectionPct: pct })}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#c89b3c]/25 text-[#f7dca0] border border-[#c89b3c]/60'
                        : 'bg-[#0e0e13] text-[#9c9990] hover:text-[#ecebe6] border border-[#262632]'
                    }`}
                  >
                    {pct}%
                  </button>
                );
              })}
            </div>
            <div className="inline-flex items-center relative">
              <input
                type="number"
                min={1}
                max={100}
                step={1}
                aria-label="Holistic target perfection percent"
                data-testid="holistic-pct-input"
                value={draftPct}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraftPct(val);
                  const parsed = Number.parseInt(val, 10);
                  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 100) {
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

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Contextual Inflating-Rune Exclusion Toggle (Trade API NOT on inflating rune.stat_*) */}
          {(() => {
            const runeToggleChecked = state.excludeInflatingRunes !== false;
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
            return (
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
            );
          })()}

          {/* Double-counting safeguard button */}
          {overlapCount > 0 && (
            <button
              type="button"
              data-testid="holistic-exclude-local-btn"
              onClick={() => onExcludeLocalMods(result.overlappingSelectedModIds)}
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
      </div>
    </section>
  );
};
