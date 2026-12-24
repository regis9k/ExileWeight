import React from 'react';
import { ArrowDown, ArrowUp, Pencil } from 'lucide-react';
import { SelectedUniqueStatConfig, UniqueRollDirection, UniqueStatLine } from '../types/poe2';
import { ComputedUniqueStatWeight } from '../utils/uniqueMath';
import { ResolvedUniqueStatTradeResult } from '../utils/uniqueParser';

interface UniqueStatRowProps {
  stat: UniqueStatLine;
  selectedConfig?: SelectedUniqueStatConfig;
  resolvedTrade?: ResolvedUniqueStatTradeResult;
  computedWeight?: ComputedUniqueStatWeight;
  isVariableModPool?: boolean;
  onToggle: (statLineId: string) => void;
  onDirectionToggle: (statLineId: string) => void;
  onMultiplierChange: (statLineId: string, rawValue: string) => void;
  onToggleRequired: (statLineId: string) => void;
  onToggleExcluded?: (statLineId: string) => void;
  onReqValueChange: (statLineId: string, rawValue: string) => void;
  onOpenMapper: (stat: UniqueStatLine) => void;
}

const RANGE_HIGHLIGHT_RE = /(\(-?\d+(?:\.\d+)?\s*(?:-|to)\s*-?\d+(?:\.\d+)?\))/gi;

function renderHighlightedStatText(rawText: string): React.ReactNode {
  const parts = rawText.split(RANGE_HIGHLIGHT_RE);
  if (parts.length <= 1) return rawText;
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <span key={idx} className="font-mono font-semibold text-[#e7bd65]">
        {part}
      </span>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

function formatSignedWeight(w: number): string {
  const abs = Math.abs(w);
  const formatted =
    abs >= 100
      ? abs.toFixed(1)
      : abs >= 1
        ? abs.toFixed(2)
        : abs.toFixed(3);
  return `${w < 0 ? '-' : '+'}${formatted}`;
}

export const UniqueStatRow: React.FC<UniqueStatRowProps> = React.memo(
  ({
    stat,
    selectedConfig,
    resolvedTrade,
    computedWeight,
    isVariableModPool = false,
    onToggle,
    onDirectionToggle,
    onMultiplierChange,
    onToggleRequired,
    onToggleExcluded,
    onReqValueChange,
    onOpenMapper,
  }) => {
    const isChecked = Boolean(selectedConfig);
    const direction: UniqueRollDirection = selectedConfig?.direction ?? stat.defaultDirection;
    const isDown = direction === 'down';
    const isExcluded = Boolean(isVariableModPool && selectedConfig?.excluded);
    const isReq = Boolean(!isExcluded && selectedConfig?.required);
    const isMapped = Boolean(resolvedTrade?.statId);
    const multDisplay =
      selectedConfig?.rawMultiplier !== undefined
        ? selectedConfig.rawMultiplier
        : selectedConfig
          ? String(selectedConfig.multiplier)
          : '1';

    const showWeight =
      isChecked &&
      !isExcluded &&
      isMapped &&
      computedWeight &&
      selectedConfig &&
      selectedConfig.multiplier > 0 &&
      computedWeight.roundedWeight !== 0;

    return (
      <div
        data-testid={`unique-stat-row-${stat.id}`}
        onClick={() => onToggle(stat.id)}
        className={`group flex flex-wrap sm:flex-nowrap items-center gap-x-2 gap-y-1.5 px-2.5 py-2 border-b border-[#1f1f29] last:border-b-0 transition-colors cursor-pointer select-none ${
          isExcluded
            ? 'bg-[#221318] hover:bg-[#2a161d]'
            : isChecked
              ? 'bg-[#1a1814] hover:bg-[#201d18]'
              : 'bg-transparent hover:bg-[#16161e]'
        }`}
      >
        {/* Checkbox + Mod Text */}
        <div className="flex items-start gap-2 flex-1 min-w-0">
          <input
            type="checkbox"
            checked={isChecked}
            onChange={() => onToggle(stat.id)}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Include ${stat.rawText}`}
            className="mt-0.5 h-3.5 w-3.5 rounded accent-[#c89b3c] cursor-pointer shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div
              className={`text-[12.5px] leading-snug break-words ${
                isExcluded ? 'text-[#fda4af] line-through decoration-[#f43f5e]/60' : 'text-[#ecebe6]'
              }`}
            >
              {renderHighlightedStatText(stat.rawText)}
              {stat.ilvlScaled && (
                <span
                  data-testid={`unique-ilvl-badge-${stat.id}`}
                  title="Granted skill level scales with item level (ilvl)"
                  className="ml-1.5 inline-flex items-center px-1 py-0 rounded text-[9.5px] font-mono uppercase tracking-wide bg-[#182132] border border-[#324669] text-[#93c5fd] align-middle"
                >
                  ilvl
                </span>
              )}
              {stat.isPoolSingleValue && (
                <span
                  title="Single-value pool mod (min = max; weighted as 100 × Mult / max)"
                  className="ml-1.5 inline-flex items-center px-1 py-0 rounded text-[9.5px] font-mono uppercase tracking-wide bg-[#182420] border border-[#2a4a3d] text-[#6ee7b7] align-middle"
                >
                  fixed value
                </span>
              )}
              {stat.isDualRange && stat.min !== undefined && stat.max !== undefined && (
                <span
                  className="ml-1.5 text-[10.5px] font-mono text-[#9c9990]"
                  title={`Average flat damage rolls from ${stat.min} to ${stat.max} (Δ = ${(stat.max - stat.min).toFixed(1)})`}
                >
                  · avg {stat.min}–{stat.max}
                </span>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
              {!isMapped ? (
                <span className="px-1.5 py-0 rounded bg-[#272732] border border-[#3a3a48] text-[#9c9990] font-mono">
                  Unmapped
                </span>
              ) : (
                <span
                  className="font-mono text-[#76746c] truncate max-w-[300px]"
                  title={`${resolvedTrade?.statId} — ${resolvedTrade?.statText ?? ''}`}
                >
                  {resolvedTrade?.statId}
                  {resolvedTrade?.isManual ? ' (manual)' : ''}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right Controls Cluster (fixed positions, zero layout shift) */}
        <div
          className="flex items-center gap-1.5 shrink-0 ml-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Direction Toggle (↑ Higher is better / ↓ Lower is better) */}
          {!isVariableModPool && (
            <button
              type="button"
              data-testid={`unique-dir-btn-${stat.id}`}
              onClick={() => onDirectionToggle(stat.id)}
              aria-label={
                isDown
                  ? `Direction: lower is better for ${stat.rawText}. Click to flip to higher is better`
                  : `Direction: higher is better for ${stat.rawText}. Click to flip to lower is better`
              }
              title={
                isDown
                  ? 'Lower is better (negative Trade weight). Click to flip to Higher is better.'
                  : 'Higher is better (positive Trade weight). Click to flip to Lower is better.'
              }
              className={`h-6 w-6 inline-flex items-center justify-center rounded border text-xs font-mono transition-colors cursor-pointer shrink-0 ${
                isDown
                  ? 'bg-[#2a151b] border-[#f43f5e]/60 text-[#fb7185] hover:bg-[#381b23]'
                  : 'bg-[#12241e] border-[#10b981]/55 text-[#34d399] hover:bg-[#183028]'
              }`}
            >
              {isDown ? <ArrowDown className="w-3.5 h-3.5" /> : <ArrowUp className="w-3.5 h-3.5" />}
            </button>
          )}

          {/* Multiplier Input */}
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-[#7a7870] hidden md:inline">Mult</span>
            <input
              type="text"
              inputMode="decimal"
              disabled={!isChecked || isExcluded}
              value={isExcluded ? '—' : multDisplay}
              onChange={(e) => onMultiplierChange(stat.id, e.target.value)}
              aria-label={`Multiplier for ${stat.rawText}`}
              title="Priority Multiplier (default 1.0; set 0 with REQ for filter-only)"
              className={`w-12 h-6 px-1 text-right text-[11px] font-mono tabular-nums rounded border focus:outline-none ${
                isChecked && !isExcluded
                  ? 'bg-[#0e0e13] border-[#323242] text-[#ecebe6] focus:border-[#c89b3c]'
                  : 'bg-[#111116] border-[#22222c] text-[#5e5c56] opacity-60 cursor-not-allowed'
              }`}
            />
          </div>

          {/* Left-side REQ min/max input (only when REQ is active, keeping REQ button horizontally anchored) */}
          {isChecked && isReq && (
            <div className="flex items-center gap-0.5">
              <span
                className="text-[10.5px] font-mono text-[#c89b3c]"
                title={isDown ? 'Maximum allowed roll (Trade API max)' : 'Minimum required roll (Trade API min)'}
              >
                {isDown ? '≤' : '≥'}
              </span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="Any"
                value={selectedConfig?.reqValue ?? ''}
                onChange={(e) => onReqValueChange(stat.id, e.target.value)}
                aria-label={
                  isDown
                    ? `Maximum roll for ${stat.rawText}`
                    : `Minimum roll for ${stat.rawText}`
                }
                className="w-14 h-6 px-1 text-right text-[11px] font-mono tabular-nums rounded bg-[#0e0e13] border border-[#c89b3c]/60 text-[#f5e3b3] placeholder:text-[#66645e] focus:border-[#e0b455] focus:outline-none"
              />
            </div>
          )}

          {/* Fixed-width REQ toggle button */}
          <button
            type="button"
            data-testid={`unique-req-btn-${stat.id}`}
            disabled={!isChecked}
            onClick={() => onToggleRequired(stat.id)}
            aria-pressed={isReq}
            title={
              isReq
                ? `Hard Required (${isDown ? '≤ max' : '≥ min'} in PoE 2 Trade AND group)`
                : 'Require this stat with an optional roll bound in Trade AND group'
            }
            className={`h-6 w-[44px] inline-flex items-center justify-center rounded border text-[10px] font-mono font-semibold transition-colors shrink-0 ${
              !isChecked
                ? 'bg-[#111116] border-[#22222c] text-[#55534d] opacity-50 cursor-not-allowed'
                : isReq
                  ? 'bg-[#c89b3c]/20 border-[#c89b3c] text-[#f5d88e] cursor-pointer'
                  : 'bg-[#14141c] border-[#2c2c38] text-[#8f8c83] hover:text-[#ecebe6] hover:border-[#424255] cursor-pointer'
            }`}
          >
            REQ
          </button>

          {/* Variable-Mod-Pool NOT exclusion button (1-click auto-selects as NOT) */}
          {isVariableModPool && onToggleExcluded && (
            <button
              type="button"
              data-testid={`unique-not-btn-${stat.id}`}
              onClick={() => onToggleExcluded(stat.id)}
              aria-pressed={isExcluded}
              title={
                isExcluded
                  ? 'Excluded in PoE 2 Trade NOT group (omitted from Weighted Sum)'
                  : '1-click exclude items rolling this pool mod (Trade NOT group)'
              }
              className={`h-6 w-[42px] inline-flex items-center justify-center rounded border text-[10px] font-mono font-semibold transition-colors shrink-0 cursor-pointer ${
                isExcluded
                  ? 'bg-[#f43f5e]/20 border-[#f43f5e] text-[#fda4af]'
                  : 'bg-[#14141c] border-[#2c2c38] text-[#8f8c83] hover:text-[#fda4af] hover:border-[#f43f5e]/60'
              }`}
            >
              NOT
            </button>
          )}

          {/* Fixed-width signed Weight readout */}
          <span
            data-testid={`unique-weight-readout-${stat.id}`}
            className={`w-[62px] text-right text-[11px] font-mono tabular-nums shrink-0 ${
              isExcluded
                ? 'text-[#fb7185] font-semibold'
                : showWeight
                  ? computedWeight!.signedWeight < 0
                    ? 'text-[#fb7185] font-semibold'
                    : 'text-[#e0b455] font-semibold'
                  : 'text-[#5c5a54]'
            }`}
            title={
              isExcluded
                ? 'Excluded via Trade NOT filter'
                : showWeight
                  ? isVariableModPool
                    ? `Max = ${stat.max} · Weight = 100 × Mult / ${stat.max} = ${computedWeight!.signedWeight.toFixed(3)}`
                    : `Delta = ${computedWeight!.delta} · Weight = ${computedWeight!.signedWeight.toFixed(3)} · Range contribution: ${computedWeight!.worst.toFixed(1)} → ${computedWeight!.best.toFixed(1)}`
                  : isMapped
                    ? 'Unchecked or Mult = 0'
                    : 'Click pencil to map Trade Stat ID'
            }
          >
            {isExcluded ? 'NOT' : showWeight ? `W=${formatSignedWeight(computedWeight!.signedWeight)}` : '—'}
          </span>

          {/* Manual Trade Stat ID Mapper Pencil */}
          <button
            type="button"
            onClick={() => onOpenMapper(stat)}
            aria-label={`Map Trade stat ID for ${stat.rawText}`}
            title={
              isMapped
                ? `Mapped to ${resolvedTrade?.statId}. Click to override.`
                : 'Unmapped stat — click to assign PoE 2 Trade Stat ID'
            }
            className={`h-6 w-6 inline-flex items-center justify-center rounded border transition-colors cursor-pointer shrink-0 ${
              !isMapped
                ? 'bg-[#2a1f14] border-[#c89b3c]/60 text-[#e0b455] hover:bg-[#382918]'
                : resolvedTrade?.isManual
                  ? 'bg-[#172133] border-[#60a5fa]/50 text-[#93c5fd] hover:bg-[#1f2e47]'
                  : 'bg-transparent border-transparent text-[#6f6d66] hover:text-[#ecebe6] hover:bg-[#232330]'
            }`}
          >
            <Pencil className="w-3 h-3" />
          </button>
        </div>
      </div>
    );
  }
);

UniqueStatRow.displayName = 'UniqueStatRow';
