import React, { useMemo, useState } from 'react';
import { AlertTriangle, Ban, ChevronDown, ChevronRight, Lock, Trash2, X } from 'lucide-react';
import { ModConstraintMode, ModDefinition, VmaxOverrides } from '../types/poe2';
import { getCountGroupStyle, getModeButtonLabel } from '../utils/modConstraintMode';
import {
  calculateFinalWeight,
  calculateSignedModWeight,
  computeModRollSummary,
} from '../utils/weightCalculator';

export interface ResolvedSelectedMod {
  mod: ModDefinition;
  multiplier: number;
  rawMultiplier?: string;
  mode: ModConstraintMode;
  countGroup?: number;
  required: boolean;
  reqMin: string;
  resolvedStatId?: string;
  duplicateCandidateCount?: number;
  isAmbiguousUnverified?: boolean;
}

interface SelectedModsStripProps {
  selectedItems: ResolvedSelectedMod[];
  maxIlvl: number;
  vmaxOverrides: VmaxOverrides;
  pseudoCoveredModIds?: Set<string>;
  holisticLocalModIds?: Set<string>;
  isWaystone?: boolean;
  onMultiplierChange: (modId: string, rawValue: string) => void;
  onToggleSign?: (modId: string) => void;
  onCycleMode: (modId: string) => void;
  onReqMinChange: (modId: string, rawValue: string) => void;
  onRemove: (modId: string) => void;
  onClearAll: () => void;
  onCloneToCustom?: () => void;
  onOpenMapper: (mod: ModDefinition) => void;
}

export const SelectedModsStrip: React.FC<SelectedModsStripProps> = ({
  selectedItems,
  maxIlvl,
  vmaxOverrides,
  pseudoCoveredModIds,
  holisticLocalModIds,
  isWaystone = false,
  onMultiplierChange,
  onToggleSign,
  onCycleMode,
  onReqMinChange,
  onRemove,
  onClearAll,
  onCloneToCustom,
  onOpenMapper,
}) => {
  // Starts collapsed by default and NEVER auto-expands when selecting mods so BASE MODS never shifts vertically.
  const [isExpanded, setIsExpanded] = useState(false);

  const unmappedCount = selectedItems.filter((item) => !item.resolvedStatId).length;
  const requiredCount = selectedItems.filter((item) => item.mode === 'req').length;
  const notCount = selectedItems.filter((item) => item.mode === 'not').length;
  const countModeCount = selectedItems.filter((item) => item.mode === 'count').length;
  const waystoneBonusCount = isWaystone
    ? selectedItems.filter((item) => item.mode !== 'not' && item.multiplier > 0).length
    : 0;
  const waystonePenaltyCount = isWaystone
    ? selectedItems.filter((item) => item.mode !== 'not' && item.multiplier < 0).length
    : 0;

  const inlineSummary = useMemo(() => {
    if (selectedItems.length === 0) return '';
    let pseudo = 0;
    let pre = 0;
    let suf = 0;
    let des = 0;
    let oth = 0;
    let gen = 0;
    let ess = 0;
    let vaal = 0;
    let other = 0;

    for (const { mod } of selectedItems) {
      if (mod.isPseudo) {
        pseudo += 1;
      } else if (mod.pool === 'corrupted') {
        vaal += 1;
      } else if (mod.pool === 'desecrated') {
        des += 1;
      } else if (mod.pool === 'otherworldly') {
        oth += 1;
      } else if (mod.pool === 'genesis') {
        gen += 1;
      } else if (mod.pool === 'essence') {
        ess += 1;
      } else if (mod.affixType === 'prefix') {
        pre += 1;
      } else if (mod.affixType === 'suffix') {
        suf += 1;
      } else {
        other += 1;
      }
    }

    const parts: string[] = [];
    if (pseudo > 0) parts.push(`${pseudo} PSEUDO`);
    if (pre > 0) parts.push(`${pre} PRE`);
    if (suf > 0) parts.push(`${suf} SUF`);
    if (des > 0) parts.push(`${des} DES`);
    if (oth > 0) parts.push(`${oth} OTH`);
    if (gen > 0) parts.push(`${gen} GEN`);
    if (ess > 0) parts.push(`${ess} ESS`);
    if (vaal > 0) parts.push(`${vaal} VAAL`);
    if (other > 0) parts.push(`${other} OTHER`);
    return parts.join(' · ');
  }, [selectedItems]);

  return (
    <section
      aria-label="Selected Mods Summary"
      data-testid="selected-mods-section"
      className="rounded-lg border border-[#272731] bg-[#131318] overflow-hidden"
    >
      {/* Constant-height single-line header bar (strictly h-10 whether N=0 or N=12 -> 0px layout shift) */}
      <div className="h-10 px-3 flex items-center justify-between gap-2 bg-[#15151c]">
        <button
          type="button"
          data-testid="selected-mods-toggle"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          className="flex items-center gap-2 min-w-0 flex-1 h-full text-left cursor-pointer group focus:outline-none"
        >
          {isExpanded ? (
            <ChevronDown className="w-4 h-4 text-[#c89b3c] shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-[#c89b3c] shrink-0" />
          )}

          <h2 className="text-sm font-semibold text-[#ecebe6] group-hover:text-[#f5e6c4] transition-colors whitespace-nowrap shrink-0">
            Selected Mods ({selectedItems.length})
          </h2>

          {selectedItems.length === 0 ? (
            <span className="text-xs text-[#7c7971] truncate">
              Click any mod below to select
            </span>
          ) : (
            <div className="flex items-center gap-2 min-w-0 overflow-hidden">
              {inlineSummary && (
                <span className="font-mono text-[11px] text-[#a8a49a] whitespace-nowrap truncate">
                  {inlineSummary}
                </span>
              )}
              {isWaystone && waystoneBonusCount > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#10b981]/16 border border-[#10b981]/50 text-[#6ee7b7] whitespace-nowrap shrink-0">
                  +{waystoneBonusCount}
                </span>
              )}
              {isWaystone && waystonePenaltyCount > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#d97766]/18 border border-[#c06050]/60 text-[#fca58a] whitespace-nowrap shrink-0">
                  -{waystonePenaltyCount}
                </span>
              )}
              {requiredCount > 0 && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#c89b3c]/18 border border-[#c89b3c]/60 text-[#f5d07a] whitespace-nowrap shrink-0">
                  <Lock className="w-2.5 h-2.5 shrink-0" />
                  {requiredCount} REQ
                </span>
              )}
              {notCount > 0 && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#f43f5e]/18 border border-[#f43f5e]/60 text-[#fda4af] whitespace-nowrap shrink-0">
                  <Ban className="w-2.5 h-2.5 shrink-0" />
                  {notCount} NOT
                </span>
              )}
              {countModeCount > 0 && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#10b981]/18 border border-[#10b981]/60 text-[#6ee7b7] whitespace-nowrap shrink-0">
                  {countModeCount} COUNT
                </span>
              )}
              {unmappedCount > 0 && (
                <span
                  className="inline-flex items-center gap-1 text-[11px] text-[#fca5a5] whitespace-nowrap shrink-0"
                  title={`${unmappedCount} unmapped (excluded from Trade query)`}
                >
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span className="hidden md:inline">{unmappedCount} unmapped</span>
                </span>
              )}
              <span className="text-[11px] text-[#6d6a63] hidden sm:inline whitespace-nowrap shrink-0">
                · {isExpanded ? 'Click to collapse' : 'Click to expand'}
              </span>
            </div>
          )}
        </button>

        {selectedItems.length > 0 && (
          <div className="flex items-center gap-1 shrink-0">
            {onCloneToCustom && (
              <button
                type="button"
                data-testid="rare-to-custom-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloneToCustom();
                }}
                title="Clone active selected mods into Custom mode for manual Min/Max & weight editing"
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[#93c5fd] hover:text-[#dbeafe] bg-[#111927] hover:bg-[#172336] border border-[#253b5e]/80 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>→ Custom</span>
              </button>
            )}
            <button
              type="button"
              data-testid="selected-mods-clear-all"
              onClick={(e) => {
                e.stopPropagation();
                onClearAll();
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-[#9c9990] hover:text-[#f87171] hover:bg-[#24161a] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Clear All</span>
            </button>
          </div>
        )}
      </div>

      {/* Expandable Body (only rendered when explicitly expanded by user) */}
      {isExpanded && (
        <div
          data-testid="selected-mods-body"
          className="p-3 border-t border-[#24242f]"
        >
          {selectedItems.length === 0 ? (
            <p className="text-xs text-[#85827a] py-0.5">
              Click any mod row below to normalize its weight for a PoE 2 Weighted Sum trade search.
            </p>
          ) : (
            <div className="grid grid-cols-1 2xl:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
          {selectedItems.map(
            ({
              mod,
              multiplier,
              rawMultiplier,
              mode,
              countGroup,
              reqMin,
              resolvedStatId,
              duplicateCandidateCount = 0,
              isAmbiguousUnverified = false,
            }) => {
              const summary = computeModRollSummary(
                mod,
                maxIlvl,
                mod.isPseudo ? undefined : vmaxOverrides[mod.id]
              );
              const weight = calculateSignedModWeight(summary, multiplier, isWaystone);
              const primaryPseudoVMax = mod.pseudoMeta?.vMaxPrimary ?? mod.pseudoMeta?.vMaxEle ?? summary.vMax;
              const eleWeight = mod.isPseudo
                ? calculateFinalWeight(primaryPseudoVMax, multiplier)
                : weight;
              const displayVal =
                rawMultiplier !== undefined
                  ? rawMultiplier
                  : Number.isInteger(multiplier)
                    ? multiplier.toFixed(1)
                    : String(multiplier);

              const isInPseudo = Boolean(pseudoCoveredModIds && pseudoCoveredModIds.has(mod.id));
              const isInHolistic = Boolean(holisticLocalModIds && holisticLocalModIds.has(mod.id));
              const isWeightSuppressed = isInPseudo || isInHolistic;
              const isReqMode = mode === 'req';
              const isNotMode = mode === 'not';
              const isCountMode = mode === 'count';
              const isWaystonePenalty = isWaystone && !isNotMode && multiplier < 0;
              const isWaystoneBonus = isWaystone && !isNotMode && multiplier > 0;
              const isPseudoSuppressedWeighted = isInPseudo && mode === 'weighted';
              const isHolisticSuppressedWeighted = isInHolistic && mode === 'weighted';
              const isRequiredOnly = isReqMode && (multiplier === 0 || isWeightSuppressed);
              const isCountOnly = isCountMode && (multiplier === 0 || isWeightSuppressed);
              const showMinInput = isReqMode || isCountMode;
              const countStyle = isCountMode ? getCountGroupStyle(countGroup) : null;
              const modeLabel = getModeButtonLabel(mode, countGroup);

              const poolColor = mod.isPseudo
                ? 'text-[#93c5fd]'
                : mod.pool === 'corrupted'
                  ? 'text-[#f87171]'
                  : mod.pool === 'desecrated'
                    ? 'text-[#c084fc]'
                    : mod.pool === 'otherworldly'
                      ? 'text-[#a5b4fc]'
                      : mod.pool === 'genesis'
                        ? 'text-[#6ee7b7]'
                        : mod.pool === 'essence'
                          ? 'text-[#22d3ee]'
                          : mod.affixType === 'prefix'
                            ? 'text-[#60a5fa]'
                            : 'text-[#34d399]';

              const poolShort = mod.isPseudo
                ? 'PSEUDO'
                : mod.pool === 'corrupted'
                  ? 'VAAL'
                  : mod.pool === 'desecrated'
                    ? 'DES'
                    : mod.pool === 'otherworldly'
                      ? 'OTH'
                      : mod.pool === 'genesis'
                        ? 'GEN'
                        : mod.pool === 'essence'
                          ? 'ESS'
                          : mod.affixType === 'prefix'
                            ? 'PRE'
                            : 'SUF';

              const cardStyleClass = isNotMode
                ? 'bg-[#211318] border-[#7f1d2d]/80'
                : isWaystonePenalty
                  ? 'bg-[#221515] border-[#8c433a]/75'
                  : isWaystoneBonus
                    ? 'bg-[#121f19] border-[#245c44]/75'
                    : isReqMode
                      ? 'bg-[#1f1c15] border-[#78591a]/80'
                      : countStyle
                        ? countStyle.rowAccentClass
                        : 'bg-[#1a1a22] border-[#282834]';

              return (
                <div
                  key={mod.id}
                  className={`flex flex-wrap items-center gap-x-1.5 gap-y-1 px-2.5 py-1.5 rounded border text-xs ${cardStyleClass}`}
                >
                  <div className="flex items-center gap-2 min-w-[130px] flex-1">
                    <span className={`font-mono text-[10px] font-semibold shrink-0 ${poolColor}`}>
                      {poolShort}
                    </span>

                    <span
                      className={`truncate flex-1 ${isNotMode ? 'text-[#fecdd3]' : 'text-[#e6e4dc]'}`}
                      title={mod.text}
                    >
                      {mod.text}
                    </span>

                    {isInHolistic && (
                      <span
                        className="px-1 py-0.5 rounded text-[8.5px] font-mono font-semibold tracking-wider bg-[#2b2210] text-[#f5c451] border border-[#735720] shrink-0"
                        title="Covered by active Holistic Target — omitted from Weighted Sum (REQ / NOT / COUNT still apply)"
                      >
                        IN HOLISTIC
                      </span>
                    )}

                    {isInPseudo && (
                      <span
                        className="px-1 py-0.5 rounded text-[8.5px] font-mono font-semibold tracking-wider bg-[#102338] text-[#7dd3fc] border border-[#24517a] shrink-0"
                        title="Covered by active PSEUDO mod — omitted from Weighted Sum (REQ / NOT / COUNT still apply)"
                      >
                        IN PSEUDO
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                    {!resolvedStatId && !mod.isPseudo && (
                      <button
                        type="button"
                        onClick={() => onOpenMapper(mod)}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-[#331818] text-[#fca5a5] hover:bg-[#472020] cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        Map ID
                      </button>
                    )}

                    {resolvedStatId && !mod.isPseudo && isAmbiguousUnverified && duplicateCandidateCount > 1 && (
                      <button
                        type="button"
                        onClick={() => onOpenMapper(mod)}
                        title={`${duplicateCandidateCount} unverified Trade stat IDs share this text (${resolvedStatId} active). Click to switch.`}
                        className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#221d14] border border-[#6e5628]/80 text-[#e0b455] hover:bg-[#312819] cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        {duplicateCandidateCount} IDs
                      </button>
                    )}

                    {/* 1. Mult input (+ compact Waystone ± sign toggle; dimmed when NOT, IN PSEUDO, or IN HOLISTIC) */}
                    <div className={`flex items-center gap-0.5 shrink-0 transition-opacity ${isNotMode || isWeightSuppressed ? 'opacity-45' : ''}`}>
                      {isWaystone && onToggleSign && !mod.isPseudo ? (
                        <button
                          type="button"
                          data-testid={`selected-sign-toggle-${mod.id}`}
                          disabled={isNotMode}
                          onClick={() => onToggleSign(mod.id)}
                          title="Flip sign (+/-)"
                          aria-label={`Toggle sign for ${mod.text}`}
                          className={`w-4 h-[22px] inline-flex items-center justify-center rounded border text-[10px] font-mono font-semibold cursor-pointer disabled:opacity-45 ${
                            isWaystonePenalty
                              ? 'bg-[#2c1716] border-[#9b4a3e] text-[#fca58a]'
                              : isWaystoneBonus
                                ? 'bg-[#11261e] border-[#266b4e] text-[#6ee7b7]'
                                : 'bg-[#101015] border-[#2f2f3c] text-[#8f8c83]'
                          }`}
                        >
                          ±
                        </button>
                      ) : (
                        <span className="text-[10px] text-[#7a7870] font-mono">×</span>
                      )}
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`Selected multiplier for ${mod.text}`}
                        title={
                          isNotMode
                            ? 'Excluded (NOT): omitted from Weighted Sum'
                            : isInPseudo
                              ? 'Covered by active PSEUDO mod — weighted score suppressed (REQ / NOT / COUNT still apply)'
                              : isInHolistic
                                ? 'Covered by active Holistic Target — weighted score suppressed (REQ / NOT / COUNT still apply)'
                                : isWaystone
                                  ? 'Signed Waystone multiplier: positive for bonus/harmless, negative for penalty'
                                  : 'Priority Multiplier (default 1.0). Set to 0 with REQ or COUNT to filter without weighting.'
                        }
                        value={displayVal}
                        onChange={(e) => onMultiplierChange(mod.id, e.target.value)}
                        className={`w-12 px-1 py-0.5 text-right text-[11px] font-mono tabular-nums rounded bg-[#101015] border focus:outline-none ${
                          isWaystonePenalty
                            ? 'border-[#9b4a3e] text-[#fca58a] focus:border-[#e07a5f]'
                            : isWaystoneBonus
                              ? 'border-[#266b4e] text-[#6ee7b7] focus:border-[#34d399]'
                              : 'border-[#2f2f3c] text-[#ecebe6] focus:border-[#c89b3c]'
                        }`}
                      />
                    </div>

                    {/* 2. Left-side >= Any min roll input (shown for REQ or COUNT N) */}
                    {showMinInput && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <span
                          className={`text-[10px] font-mono select-none ${
                            countStyle ? countStyle.minSignClass : 'text-[#e0b455]'
                          }`}
                          aria-hidden="true"
                        >
                          ≥
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder="Any"
                          aria-label={`Summary minimum roll for ${mod.text}`}
                          value={reqMin}
                          onChange={(e) => onReqMinChange(mod.id, e.target.value)}
                          title="Optional minimum roll (blank = any roll)"
                          className={`w-12 px-1 py-0.5 text-right text-[10.5px] font-mono tabular-nums rounded bg-[#101015] border focus:outline-none ${
                            countStyle
                              ? `${countStyle.minInputBorderClass} ${countStyle.minInputTextClass}`
                              : 'border-[#8a6522]/70 text-[#f5d07a] placeholder:text-[#7a6b48] focus:border-[#e0b455]'
                          }`}
                        />
                      </div>
                    )}

                    {/* 3. Fixed-width mode button anchored left of W= column */}
                    <button
                      type="button"
                      onClick={() => onCycleMode(mod.id)}
                      aria-pressed={mode !== 'weighted'}
                      aria-label={`Summary constraint mode for ${mod.text}: ${mode === 'weighted' ? 'Off' : modeLabel}`}
                      title="Click to cycle: REQ -> NOT -> COUNT -> Off"
                      className={`w-[82px] shrink-0 inline-flex items-center justify-center gap-1 px-1.5 py-0.5 rounded font-mono text-[10px] border transition-colors cursor-pointer whitespace-nowrap ${
                        isReqMode
                          ? 'bg-[#c89b3c]/20 border-[#c89b3c] text-[#f5d07a] font-semibold'
                          : isNotMode
                            ? 'bg-[#f43f5e]/20 border-[#f43f5e] text-[#fda4af] font-semibold'
                            : countStyle
                              ? countStyle.buttonActiveClass
                              : 'bg-[#101015] border-[#2f2f3c] text-[#85827a] hover:text-[#ecebe6] hover:border-[#4b4b5e]'
                      }`}
                    >
                      {isNotMode ? (
                        <Ban className="w-2.5 h-2.5 shrink-0" />
                      ) : !isCountMode ? (
                        <Lock className="w-2.5 h-2.5 shrink-0" />
                      ) : null}
                      <span>{modeLabel}</span>
                    </button>

                    {/* 4. Fixed-width weight / EXCL column (`w-[62px]`) */}
                    {isNotMode ? (
                      <span
                        className="font-mono text-[10px] font-semibold text-[#f87171]/80 w-[62px] text-right shrink-0 whitespace-nowrap"
                        title="Excluded (NOT): omitted from Weighted Sum"
                      >
                        EXCL
                      </span>
                    ) : isRequiredOnly ? (
                      <span
                        className="font-mono text-[10px] font-semibold text-[#e0b455] w-[62px] text-right shrink-0 whitespace-nowrap"
                        title={
                          isInPseudo
                            ? 'Covered by active PSEUDO mod — REQ filter enforced, weighted score suppressed'
                            : 'Required only (excluded from Weighted Sum)'
                        }
                      >
                        REQ ONLY
                      </span>
                    ) : isCountOnly ? (
                      <span
                        className={`font-mono text-[10px] font-semibold w-[62px] text-right shrink-0 whitespace-nowrap ${
                          countStyle ? countStyle.badgeTextClass : 'text-[#34d399]'
                        }`}
                        title={
                          isInPseudo
                            ? `Covered by active PSEUDO mod — ${modeLabel} filter enforced, weighted score suppressed`
                            : `${modeLabel} only (excluded from Weighted Sum)`
                        }
                      >
                        CNT ONLY
                      </span>
                    ) : isPseudoSuppressedWeighted ? (
                      <span
                        className="font-mono text-[10px] font-semibold text-[#7dd3fc]/85 w-[62px] text-right shrink-0 whitespace-nowrap"
                        title="Covered by active PSEUDO mod — omitted from Weighted Sum"
                      >
                        IN PSEUDO
                      </span>
                    ) : isHolisticSuppressedWeighted ? (
                      <span
                        className="font-mono text-[9.5px] font-semibold text-[#f5c451]/90 w-[62px] text-right shrink-0 whitespace-nowrap"
                        title="Covered by active Holistic Target — omitted from Weighted Sum"
                      >
                        IN HOLISTIC
                      </span>
                    ) : (
                      <span
                        className={`font-mono tabular-nums text-[11px] ${
                          isWaystone ? 'w-[68px]' : 'w-[62px]'
                        } text-right shrink-0 whitespace-nowrap ${
                          isWaystonePenalty
                            ? 'text-[#fca58a]'
                            : isWaystoneBonus
                              ? 'text-[#6ee7b7]'
                              : 'text-[#e0b455]'
                        }`}
                      >
                        w={isWaystone && eleWeight > 0 ? `+${eleWeight.toFixed(3)}` : eleWeight.toFixed(3)}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => onRemove(mod.id)}
                      aria-label={`Remove ${mod.text}`}
                      className="text-[#7a7870] hover:text-[#f87171] transition-colors cursor-pointer p-0.5 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            }
          )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
