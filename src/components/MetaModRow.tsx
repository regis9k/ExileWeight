import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ban } from 'lucide-react';
import { MetaModMode } from '../types/poe2';
import { AggregatedMetaModEntry } from '../utils/metaPresetEngine';
import { formatNumberCompact } from '../utils/weightCalculator';
import { shouldToggleModRowClick } from './ModRow';

interface MetaModRowProps {
  entry: AggregatedMetaModEntry;
  maxIlvl: number;
  isSelected: boolean;
  isInPseudo?: boolean;
  multiplier: number;
  rawMultiplier?: string;
  mode: MetaModMode;
  onToggle: (poolKey: string) => void;
  onMultiplierChange: (poolKey: string, rawValue: string) => void;
  onToggleNotMode: (poolKey: string) => void;
}

function renderFormattedModText(text: string): React.ReactNode {
  const parts = text.split(/(#)/g);
  return parts.map((part, idx) =>
    part === '#' ? (
      <span key={idx} className="text-[#e0b455] font-mono font-semibold">
        #
      </span>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

interface TooltipPos {
  left: number;
  top: number;
  placement: 'above' | 'below';
}

const MetaModRowInner: React.FC<MetaModRowProps> = ({
  entry,
  maxIlvl,
  isSelected,
  isInPseudo = false,
  multiplier,
  rawMultiplier,
  mode,
  onToggle,
  onMultiplierChange,
  onToggleNotMode,
}) => {
  const pillRef = useRef<HTMLButtonElement | null>(null);
  const [tooltipPos, setTooltipPos] = useState<TooltipPos | null>(null);

  const isNotMode = isSelected && mode === 'not';
  const inputDisplayValue =
    rawMultiplier !== undefined
      ? rawMultiplier
      : Number.isInteger(multiplier)
        ? multiplier.toFixed(1)
        : String(multiplier);

  const checkboxId = `meta-mod-check-${entry.poolKey}`;
  const multId = `meta-mod-mult-${entry.poolKey}`;

  const computeTooltipPos = useCallback(() => {
    const el = pillRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const tooltipWidth = 310;
    const margin = 10;
    const left = Math.max(
      margin,
      Math.min(rect.left, window.innerWidth - tooltipWidth - margin)
    );
    const spaceBelow = window.innerHeight - rect.bottom;
    const placement: 'above' | 'below' = spaceBelow < 140 && rect.top > 140 ? 'above' : 'below';
    const top = placement === 'below' ? rect.bottom + 6 : rect.top - 6;
    setTooltipPos({ left, top, placement });
  }, []);

  const hideTooltip = useCallback(() => {
    setTooltipPos(null);
  }, []);

  useEffect(() => {
    if (!tooltipPos) return;
    const handleScrollOrResize = () => setTooltipPos(null);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [tooltipPos]);

  const handleRowClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const selectedText =
      typeof window !== 'undefined' ? window.getSelection()?.toString() ?? '' : '';
    if (!shouldToggleModRowClick(e.target, selectedText, true)) {
      return;
    }
    onToggle(entry.poolKey);
  };

  const rowBgClass = !isSelected
    ? 'hover:bg-[#1d1d27]'
    : isNotMode
      ? 'bg-[#f43f5e]/[0.09] hover:bg-[#f43f5e]/[0.14]'
      : 'bg-[#c89b3c]/[0.09] hover:bg-[#c89b3c]/[0.14]';

  return (
    <div
      data-testid={`meta-mod-row-${entry.poolKey}`}
      className={`group border-b border-[#22222c] last:border-b-0 transition-colors duration-150 ${rowBgClass}`}
    >
      <div
        onClick={handleRowClick}
        className="flex flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-1.5 min-h-[36px] cursor-pointer"
      >
        {/* Checkbox + Mod Text + Badges + Global Range & Slot Pill */}
        <div className="flex items-start gap-2 min-w-[180px] flex-1">
          <input
            id={checkboxId}
            type="checkbox"
            checked={isSelected}
            onChange={() => onToggle(entry.poolKey)}
            className={`mt-0.5 h-4 w-4 shrink-0 rounded border-[#3e3e4d] bg-[#111116] cursor-pointer focus-visible:outline-2 ${
              isNotMode
                ? 'accent-[#f43f5e] focus-visible:outline-[#f43f5e]'
                : 'accent-[#c89b3c] focus-visible:outline-[#c89b3c]'
            }`}
          />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <label
                htmlFor={checkboxId}
                className={`text-[13px] leading-snug cursor-pointer select-none ${
                  isNotMode
                    ? 'text-[#fecdd3] font-medium'
                    : isSelected
                      ? 'text-[#f5f3ec] font-medium'
                      : 'text-[#dad7ce]'
                }`}
              >
                {renderFormattedModText(entry.text)}
              </label>

              {entry.isPseudo && (
                <span className="px-1 py-0.5 rounded text-[9px] font-mono font-semibold tracking-wider bg-[#172542] text-[#93c5fd] border border-[#2c4a82]">
                  PSEUDO
                </span>
              )}

              {entry.isCustom && (
                <span className="px-1 py-0.5 rounded text-[9px] font-mono font-semibold tracking-wider bg-[#0f2d36] text-[#67e8f9] border border-[#1f5c6e]">
                  CUSTOM
                </span>
              )}

              {!entry.isCustom && entry.section === 'essence' && entry.essenceOrigin === 'pob2' && (
                <span className="px-1 py-0.5 rounded text-[9px] font-mono font-semibold tracking-wider bg-[#0e262e] text-[#5eead4] border border-[#1a4a57]">
                  POB2
                </span>
              )}

              {!entry.isCustom && entry.section === 'essence' && entry.isExclusiveEssence && (
                <span className="px-1 py-0.5 rounded text-[9px] font-mono font-semibold tracking-wider bg-[#291f0f] text-[#f5c451] border border-[#5e4618]">
                  EXCLUSIVE
                </span>
              )}

              {entry.isHybrid && (
                <span className="px-1 py-0.5 rounded text-[9px] font-mono font-semibold tracking-wider bg-[#221f33] text-[#c4b5fd] border border-[#3d3460]">
                  HYBRID
                </span>
              )}

              {isInPseudo && (
                <span
                  data-testid={`meta-in-pseudo-badge-${entry.poolKey}`}
                  className="px-1 py-0.5 rounded text-[9px] font-mono font-semibold tracking-wider bg-[#102338] text-[#7dd3fc] border border-[#24517a]"
                  title="Covered by active PSEUDO mod — automatically skipped as a plain-weighted mod when applying to slots (NOT exclusions still apply)"
                >
                  IN PSEUDO
                </span>
              )}
            </div>

            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#9c9990]">
              <span className="font-mono tabular-nums text-[#a8a49a]">
                {entry.rangeDisplay}
              </span>

              <button
                ref={pillRef}
                type="button"
                data-row-interactive="true"
                onClick={(e) => {
                  e.stopPropagation();
                  if (tooltipPos) hideTooltip();
                  else computeTooltipPos();
                }}
                onMouseEnter={computeTooltipPos}
                onMouseLeave={hideTooltip}
                onFocus={computeTooltipPos}
                onBlur={hideTooltip}
                aria-label={`${entry.slotCount} matching ${entry.slotCount === 1 ? 'slot' : 'slots'} for ${entry.text}`}
                className="px-1.5 py-[1px] rounded text-[10px] font-mono tabular-nums bg-[#1a1b24] border border-[#2d2f3e] text-[#9c9990] hover:text-[#e0b455] hover:border-[#6e5628] transition-colors cursor-default whitespace-nowrap"
              >
                {entry.slotCount} {entry.slotCount === 1 ? 'slot' : 'slots'}
              </button>
            </div>
          </div>
        </div>

        {/* Right Controls Cluster: Priority Multiplier + Fixed-Width NOT Toggle */}
        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
          <div
            data-row-interactive="true"
            onClick={(e) => e.stopPropagation()}
            className={`flex items-center gap-1 shrink-0 cursor-default transition-opacity ${
              isNotMode || (isSelected && isInPseudo) ? 'opacity-45' : ''
            }`}
          >
            <label htmlFor={multId} className="sr-only">
              Priority multiplier for {entry.text}
            </label>
            <span className="text-[11px] text-[#7a7870] font-mono select-none" aria-hidden="true">
              ×
            </span>
            <input
              id={multId}
              type="number"
              step="0.1"
              min="0"
              max="10"
              value={inputDisplayValue}
              onChange={(e) => onMultiplierChange(entry.poolKey, e.target.value)}
              title={
                isNotMode
                  ? 'Excluded (NOT): item must NOT have this mod when applied'
                  : isSelected && isInPseudo
                    ? 'Covered by active PSEUDO mod — skipped when applying weighted mods to slots'
                    : 'Default priority multiplier transferred when applied to a slot (default 1.0)'
              }
              className="w-12 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded bg-[#101015] border border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none transition-colors"
            />
          </div>

          <button
            type="button"
            data-row-interactive="true"
            data-testid={`meta-not-btn-${entry.poolKey}`}
            aria-pressed={isNotMode}
            aria-label={
              isNotMode
                ? `Remove NOT exclusion for ${entry.text}`
                : `Exclude ${entry.text} with NOT`
            }
            onClick={(e) => {
              e.stopPropagation();
              onToggleNotMode(entry.poolKey);
            }}
            title={
              isNotMode
                ? 'Excluded (NOT): click to switch back to Weighted'
                : 'Mark as NOT exclusion when applied to matching slots'
            }
            className={`w-[58px] shrink-0 inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded text-[10.5px] font-mono border transition-colors cursor-pointer whitespace-nowrap ${
              isNotMode
                ? 'bg-[#f43f5e]/20 border-[#f43f5e] text-[#fda4af] hover:bg-[#f43f5e]/30 font-semibold'
                : 'bg-[#101015] border-[#2d2d39] text-[#7f7c74] hover:text-[#fda4af] hover:border-[#7f1d2d]'
            }`}
          >
            <Ban className="w-2.5 h-2.5 shrink-0" />
            <span>NOT</span>
          </button>
        </div>
      </div>

      {/* Floating Fixed Portal Tooltip for Per-Slot Max Breakdown */}
      {tooltipPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            style={{
              position: 'fixed',
              left: `${tooltipPos.left}px`,
              top: `${tooltipPos.top}px`,
              transform: tooltipPos.placement === 'above' ? 'translateY(-100%)' : undefined,
              width: '310px',
            }}
            className="z-[80] pointer-events-none rounded-md border border-[#3a3d4e] bg-[#101118]/98 px-2.5 py-2 shadow-2xl shadow-black/80"
          >
            <div className="flex items-center justify-between gap-2 pb-1 mb-1 border-b border-[#252736]">
              <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#e0b455]">
                Slot Max Rolls (ilvl {maxIlvl})
              </span>
              <span className="text-[10px] font-mono text-[#8f8c83]">
                {entry.slotCount} {entry.slotCount === 1 ? 'slot' : 'slots'}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-[#dad7ce] font-mono tabular-nums">
              {entry.slotBreakdown
                .map((slot) => `${slot.categoryLabel}: ${formatNumberCompact(slot.maxVal)}`)
                .join(' · ')}
            </p>
          </div>,
          document.body
        )}
    </div>
  );
};

export const MetaModRow = React.memo(MetaModRowInner);
