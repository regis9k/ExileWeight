import React, { useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  ChevronDown,
  ChevronRight,
  Link2,
  Lock,
  Pencil,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { ModConstraintMode, ModDefinition } from '../types/poe2';
import { getCountGroupStyle, getModeButtonLabel } from '../utils/modConstraintMode';
import { parseLocaleDecimal } from '../utils/numberInput';
import { TradeStatResolutionTier } from '../utils/statMatcher';
import {
  calculateFinalWeight,
  calculateSignedModWeight,
  computeModRollSummary,
  formatNumberCompact,
  formatTierRoll,
  getTierMaxEvaluatedValue,
} from '../utils/weightCalculator';

interface ModRowProps {
  mod: ModDefinition;
  maxIlvl: number;
  isSelected: boolean;
  multiplier: number;
  rawMultiplier?: string;
  mode: ModConstraintMode;
  countGroup?: number;
  reqMin: string;
  resolvedStatId?: string;
  resolvedStatText?: string;
  isManualMapping: boolean;
  resolutionTier?: TradeStatResolutionTier;
  isAmbiguousUnverified: boolean;
  duplicateCandidateCount: number;
  vmaxOverride?: number;
  isInHolistic?: boolean;
  isInPseudo?: boolean;
  isWaystone?: boolean;
  baseAffinityBadges?: string[];
  onToggle: (modId: string) => void;
  onMultiplierChange: (modId: string, rawValue: string) => void;
  onToggleSign?: (modId: string) => void;
  onCycleMode: (modId: string) => void;
  onReqMinChange: (modId: string, rawValue: string) => void;
  onOpenMapper: (mod: ModDefinition) => void;
  onSetVmaxOverride: (modId: string, vMax: number) => void;
  onClearVmaxOverride: (modId: string) => void;
  onDeleteCustomMod?: (modId: string) => void;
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

export function shouldToggleModRowClick(
  target: EventTarget | null,
  selectionText: string,
  hasAvailableTiers: boolean
): boolean {
  if (!hasAvailableTiers) return false;
  if (selectionText.trim().length > 0) return false;
  if (!target || typeof (target as HTMLElement).closest !== 'function') return true;
  const el = target as HTMLElement;
  if (
    el.closest(
      'input, button, a, select, textarea, label, [data-row-interactive="true"]'
    )
  ) {
    return false;
  }
  return true;
}

function getBaseAffinityBadgeStyle(baseLabel: string): string {
  const lower = baseLabel.toLowerCase();
  if (lower.includes('ruby')) {
    return 'bg-[#2b1417] text-[#fca5a5] border-[#7f1d1d]/75';
  }
  if (lower.includes('emerald')) {
    return 'bg-[#10261b] text-[#6ee7b7] border-[#065f46]/75';
  }
  if (lower.includes('sapphire')) {
    return 'bg-[#111e33] text-[#93c5fd] border-[#1e40af]/75';
  }
  // Precursor Tablet mechanics
  if (lower.includes('breach')) {
    return 'bg-[#261430] text-[#d8b4fe] border-[#6b21a8]/75';
  }
  if (lower.includes('delirium')) {
    return 'bg-[#1d222b] text-[#cbd5e1] border-[#475569]/75';
  }
  if (lower.includes('expedition')) {
    return 'bg-[#11242b] text-[#67e8f9] border-[#0e7490]/75';
  }
  if (lower.includes('ritual')) {
    return 'bg-[#2b1514] text-[#fda4af] border-[#9f1239]/75';
  }
  if (lower.includes('abyss')) {
    return 'bg-[#102619] text-[#86efac] border-[#15803d]/75';
  }
  if (lower.includes('overseer') || lower.includes('boss')) {
    return 'bg-[#2b1d12] text-[#fdba74] border-[#9a3412]/75';
  }
  // Trial of the Sekhemas Relic shapes (Small / Medium / Large)
  if (lower === 'small' || lower === 'urn' || lower === 'seal') {
    return 'bg-[#132426] text-[#99f6e4] border-[#115e59]/75';
  }
  if (lower === 'medium' || lower === 'amphora' || lower === 'tapestry') {
    return 'bg-[#192033] text-[#a5b4fc] border-[#3730a3]/75';
  }
  if (lower === 'large' || lower === 'vase' || lower === 'coffer' || lower === 'incense') {
    return 'bg-[#292014] text-[#fcd34d] border-[#92400e]/75';
  }
  return 'bg-[#242014] text-[#fde68a] border-[#78591a]/75';
}

const ModRowInner: React.FC<ModRowProps> = ({
  mod,
  maxIlvl,
  isSelected,
  multiplier,
  rawMultiplier,
  mode,
  countGroup,
  reqMin,
  resolvedStatId,
  resolvedStatText,
  isManualMapping,
  resolutionTier,
  isAmbiguousUnverified,
  duplicateCandidateCount,
  vmaxOverride,
  isInHolistic = false,
  isInPseudo = false,
  isWaystone = false,
  baseAffinityBadges,
  onToggle,
  onMultiplierChange,
  onToggleSign,
  onCycleMode,
  onReqMinChange,
  onOpenMapper,
  onSetVmaxOverride,
  onClearVmaxOverride,
  onDeleteCustomMod,
}) => {
  const [showTiers, setShowTiers] = useState(false);
  const [editingVmax, setEditingVmax] = useState(false);
  const [draftVmax, setDraftVmax] = useState('');

  const summary = computeModRollSummary(mod, maxIlvl, mod.isPseudo ? undefined : vmaxOverride);
  const weight = calculateSignedModWeight(summary, multiplier, isWaystone);
  const pseudoPrimaryVMax = mod.pseudoMeta?.vMaxPrimary ?? mod.pseudoMeta?.vMaxEle ?? summary.vMax;
  const pseudoPrimaryWeight = mod.isPseudo
    ? calculateFinalWeight(pseudoPrimaryVMax, multiplier)
    : weight;
  const hasAvailableTiers = summary.availableTiers.length > 0;
  const isUnmapped = !resolvedStatId;
  const isMappedLocal = Boolean(resolvedStatId && resolvedStatText && /\(local\)/i.test(resolvedStatText));
  const inputDisplayValue =
    rawMultiplier !== undefined
      ? rawMultiplier
      : Number.isInteger(multiplier)
        ? multiplier.toFixed(1)
        : String(multiplier);

  const checkboxId = `mod-check-${mod.id}`;
  const multId = `mod-mult-${mod.id}`;
  const reqMinId = `mod-reqmin-${mod.id}`;
  const isNotMode = isSelected && mode === 'not';
  const isReqMode = isSelected && mode === 'req';
  const isCountMode = isSelected && mode === 'count';
  const isPseudoSuppressedWeighted = isSelected && isInPseudo && mode === 'weighted';
  const isHolisticSuppressedWeighted = isSelected && isInHolistic && mode === 'weighted';
  const isWeightSuppressed = isInPseudo || isInHolistic;
  const isRequiredOnly = isReqMode && (multiplier === 0 || isWeightSuppressed);
  const isCountOnly = isCountMode && (multiplier === 0 || isWeightSuppressed);
  const showMinInput = isReqMode || isCountMode;
  const countStyle = isCountMode ? getCountGroupStyle(countGroup) : null;
  const modeLabel = getModeButtonLabel(mode, countGroup);

  const startEditingVmax = () => {
    setDraftVmax(summary.vMax > 0 ? formatNumberCompact(summary.vMax) : '');
    setEditingVmax(true);
  };

  const commitVmax = () => {
    const parsed = parseLocaleDecimal(draftVmax);
    if (parsed !== null && Number.isFinite(parsed) && parsed > 0) {
      if (Math.abs(parsed - summary.baseVMax) < 1e-6) {
        onClearVmaxOverride(mod.id);
      } else {
        onSetVmaxOverride(mod.id, Math.round(parsed * 100) / 100);
      }
    }
    setEditingVmax(false);
  };

  const handleRowClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const selectedText =
      typeof window !== 'undefined' ? window.getSelection()?.toString() ?? '' : '';
    if (!shouldToggleModRowClick(e.target, selectedText, hasAvailableTiers)) {
      return;
    }
    onToggle(mod.id);
  };

  const isWaystonePenalty = isWaystone && isSelected && !isNotMode && multiplier < 0;
  const isWaystoneBonus = isWaystone && isSelected && !isNotMode && multiplier > 0;

  const rowBgClass = !isSelected
    ? 'hover:bg-[#1d1d27]'
    : isNotMode
      ? 'bg-[#f43f5e]/[0.09] hover:bg-[#f43f5e]/[0.14]'
      : isWaystonePenalty
        ? 'bg-[#d97766]/[0.09] hover:bg-[#d97766]/[0.14]'
        : isWaystoneBonus
          ? 'bg-[#10b981]/[0.08] hover:bg-[#10b981]/[0.13]'
          : 'bg-[#c89b3c]/[0.09] hover:bg-[#c89b3c]/[0.14]';

  return (
    <div
      data-testid={`mod-row-${mod.id}`}
      data-waystone-tone={
        isNotMode ? 'not' : isWaystonePenalty ? 'penalty' : isWaystoneBonus ? 'bonus' : undefined
      }
      className={`group border-b border-[#22222c] last:border-b-0 transition-colors duration-150 ${rowBgClass} ${
        !hasAvailableTiers ? 'opacity-45' : ''
      }`}
    >
      <div
        onClick={handleRowClick}
        className={`flex flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-1.5 min-h-[36px] ${
          hasAvailableTiers ? 'cursor-pointer' : 'cursor-not-allowed'
        }`}
      >
        {/* Checkbox + Mod Text + Roll Range + Inline Vmax Override + Map ID */}
        <div className="flex items-start gap-2 min-w-[180px] flex-1">
          <input
            id={checkboxId}
            type="checkbox"
            checked={isSelected}
            disabled={!hasAvailableTiers}
            onChange={() => onToggle(mod.id)}
            className={`mt-0.5 h-4 w-4 shrink-0 rounded border-[#3e3e4d] bg-[#111116] cursor-pointer focus-visible:outline-2 ${
              isNotMode
                ? 'accent-[#f43f5e] focus-visible:outline-[#f43f5e]'
                : isWaystonePenalty
                  ? 'accent-[#e07a5f] focus-visible:outline-[#e07a5f]'
                  : isWaystoneBonus
                    ? 'accent-[#34d399] focus-visible:outline-[#34d399]'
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
                  : isWaystonePenalty
                    ? 'text-[#f8d7ce] font-medium'
                    : isWaystoneBonus
                      ? 'text-[#d9f7ea] font-medium'
                      : isSelected
                        ? 'text-[#f5f3ec] font-medium'
                        : 'text-[#dad7ce]'
              }`}
            >
              {renderFormattedModText(mod.text)}
            </label>

            {mod.isPseudo && (
              <span
                className="px-1 py-0.5 rounded text-[9px] font-mono font-semibold tracking-wider bg-[#172542] text-[#93c5fd] border border-[#2c4a82]"
                title={
                  `${mod.pseudoMeta?.tooltip || 'Normalized Pseudo Mod: combines equivalent PoE 2 stats across explicits, implicits & desecrated mods'}${
                    resolvedStatId && resolvedStatId.startsWith('pseudo.')
                      ? `\nNative Trade stat: ${resolvedStatText || mod.text} (${resolvedStatId})`
                      : isManualMapping && resolvedStatId
                        ? `\nCustom override: ${resolvedStatText || mod.text} (${resolvedStatId})`
                        : ''
                  }`
                }
              >
                PSEUDO
              </span>
            )}

            {mod.isCustom && (
              <span
                className="px-1 py-0.5 rounded text-[9px] font-mono font-semibold tracking-wider bg-[#0f2d36] text-[#67e8f9] border border-[#1f5c6e]"
                title={mod.poolLabel || 'User-added Essence / Custom Mod'}
              >
                CUSTOM
              </span>
            )}

            {!mod.isCustom && mod.pool === 'essence' && mod.essenceOrigin === 'pob2' && (
              <span
                className="px-1 py-0.5 rounded text-[9px] font-mono font-semibold tracking-wider bg-[#0e262e] text-[#5eead4] border border-[#1a4a57]"
                title="Auto-mapped from Path of Building PoE 2 Essence.lua and resolved against RePoE mods.min.json"
              >
                POB2
              </span>
            )}

            {!mod.isCustom && mod.pool === 'essence' && mod.isExclusiveEssence && (
              <span
                className="px-1 py-0.5 rounded text-[9px] font-mono font-semibold tracking-wider bg-[#291f0f] text-[#f5c451] border border-[#5e4618]"
                title="Essence-exclusive modifier (not in this item category's standard Base Mod pool)"
              >
                EXCLUSIVE
              </span>
            )}

            {mod.isHybrid && (
              <span
                className="px-1 py-0.5 rounded text-[9px] font-mono font-semibold tracking-wider bg-[#221f33] text-[#c4b5fd] border border-[#3d3460]"
                title="Hybrid multi-stat modifier"
              >
                HYBRID
              </span>
            )}

            {isInHolistic && (
              <span
                data-testid={`in-holistic-badge-${mod.id}`}
                className="px-1 py-0.5 rounded text-[9px] font-mono font-semibold tracking-wider bg-[#2b2210] text-[#f5c451] border border-[#735720]"
                title="Covered by active Holistic Target — automatically excluded from Weighted Sum, Top-N Max, and Trade query to prevent double-counting (REQ / NOT / COUNT still apply)"
              >
                IN HOLISTIC
              </span>
            )}

            {isInPseudo && (
              <span
                data-testid={`in-pseudo-badge-${mod.id}`}
                className="px-1 py-0.5 rounded text-[9px] font-mono font-semibold tracking-wider bg-[#102338] text-[#7dd3fc] border border-[#24517a]"
                title="Covered by active PSEUDO mod — automatically excluded from Weighted Sum and Top-N Max to prevent double-counting (REQ / NOT / COUNT still apply)"
              >
                IN PSEUDO
              </span>
            )}

            {baseAffinityBadges && baseAffinityBadges.length > 0 && (
              <span
                data-testid={`base-affinity-badges-${mod.id}`}
                className="inline-flex items-center gap-0.5"
                title={`Rolls only on: ${baseAffinityBadges.join(', ')}`}
              >
                {baseAffinityBadges.map((badge) => (
                  <span
                    key={badge}
                    className={`px-1 py-0.2 rounded text-[9px] font-mono font-medium border leading-tight ${getBaseAffinityBadgeStyle(badge)}`}
                  >
                    {badge}
                  </span>
                ))}
              </span>
            )}

            {isManualMapping && (
              <button
                type="button"
                onClick={() => onOpenMapper(mod)}
                className="text-[10px] font-mono text-[#c89b3c] hover:underline cursor-pointer"
                title={`Manually mapped to ${resolvedStatId} — click to change`}
              >
                [custom ID]
              </button>
            )}
          </div>

          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#9c9990]">
            {/* Roll Range / Tier Breakdown Toggle */}
            <button
              type="button"
              onClick={() => setShowTiers((prev) => !prev)}
              aria-expanded={showTiers}
              aria-label={`Toggle tier breakdown for ${mod.text}`}
              title={
                mod.isPseudo
                  ? `${mod.tradeStatText || 'Implicits + Explicits · 1 T1 = 100 pts'} — Click to inspect normalization`
                  : mod.pool === 'essence' && !mod.isCustom && summary.availableTiers.length > 0
                    ? `Granted by: ${summary.availableTiers.map((t) => t.name).join(', ')} — Click to expand tier breakdown`
                    : 'Click to inspect tier rolls and item level requirements'
              }
              className="inline-flex items-center gap-1 font-mono tabular-nums text-[#a8a49a] hover:text-[#e0b455] transition-colors cursor-pointer whitespace-nowrap"
            >
              {showTiers ? <ChevronDown className="w-3 h-3 shrink-0" /> : <ChevronRight className="w-3 h-3 shrink-0" />}
              {mod.isPseudo ? (
                <span className={mod.pseudoMeta?.isModifierCount ? 'text-[#8da7cf]' : 'text-[#93c5fd]/90'}>
                  {mod.pseudoMeta?.subtitle
                    ? mod.pseudoMeta.subtitle
                    : `Implicits+Explicits · T1 ${formatNumberCompact(pseudoPrimaryVMax)}`}
                </span>
              ) : (
                <>
                  <span className={summary.isVMaxOverridden ? 'line-through text-[#6f6d66]' : ''}>
                    {summary.rangeDisplay}
                  </span>
                  {!mod.isCustom && (
                    <span className="text-[#6f6d66]">({summary.availableTiers.length}T)</span>
                  )}
                </>
              )}
            </button>

            {/* Inline Vmax Override Editor / Badge (hidden for virtual Pseudo rows) */}
            {hasAvailableTiers && !mod.isPseudo && (
              editingVmax ? (
                <span
                  data-row-interactive="true"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 cursor-default"
                >
                  <span className="text-[10px] font-mono text-[#c89b3c]">Vmax=</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoFocus
                    aria-label={`Override Vmax for ${mod.text}`}
                    value={draftVmax}
                    onChange={(e) => setDraftVmax(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitVmax();
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        setEditingVmax(false);
                      }
                    }}
                    className="w-16 px-1.5 py-0.5 text-right text-[11px] font-mono tabular-nums rounded bg-[#0c0c10] border border-[#c89b3c] text-[#f5f3ec] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={commitVmax}
                    aria-label={`Save Vmax override for ${mod.text}`}
                    title="Save Vmax override"
                    className="p-0.5 rounded text-[#34d399] hover:bg-[#143026] cursor-pointer"
                  >
                    <Check className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingVmax(false)}
                    aria-label={`Cancel Vmax override for ${mod.text}`}
                    title="Cancel"
                    className="p-0.5 rounded text-[#9c9990] hover:text-[#ecebe6] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ) : summary.isVMaxOverridden ? (
                <span className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={startEditingVmax}
                    aria-label={`Edit overridden Vmax for ${mod.text}`}
                    title={`Overridden Vmax = ${formatNumberCompact(summary.vMax)} (RePoE: ${formatNumberCompact(summary.baseVMax)}). Click to edit.`}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono text-[10px] bg-[#2a2110] border border-[#8a6522] text-[#fbbf24] hover:bg-[#382c15] cursor-pointer whitespace-nowrap"
                  >
                    <span>Vmax={formatNumberCompact(summary.vMax)}</span>
                    <Pencil className="w-2.5 h-2.5 shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onClearVmaxOverride(mod.id)}
                    aria-label={`Reset Vmax override for ${mod.text}`}
                    title={`Reset Vmax to RePoE value (${formatNumberCompact(summary.baseVMax)})`}
                    className="p-0.5 rounded text-[#9c9990] hover:text-[#f87171] transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3 shrink-0" />
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={startEditingVmax}
                  aria-label={`Override Vmax for ${mod.text}`}
                  title={`Override Vmax (currently ${formatNumberCompact(summary.vMax)})`}
                  className="inline-flex items-center p-0.5 rounded text-[#5c5a54] opacity-70 group-hover:opacity-100 hover:text-[#e0b455] transition-colors cursor-pointer"
                >
                  <Pencil className="w-2.5 h-2.5 shrink-0" />
                </button>
              )
            )}

            {/* Trade stat ID link / mapper button (including native pseudo.* stat ID inspection & override) */}
            {mod.isPseudo ? (
              <button
                type="button"
                onClick={() => onOpenMapper(mod)}
                aria-label={`Inspect or override Trade stat ID for ${mod.text}`}
                title={
                  isManualMapping && resolvedStatId
                    ? `Trade stat: ${resolvedStatText || mod.text}\nID: ${resolvedStatId}\nSource: User override\nClick to inspect or switch Trade stat ID`
                    : resolvedStatId && resolvedStatId.startsWith('pseudo.')
                      ? `Native PoE 2 Pseudo stat: ${resolvedStatText || mod.text}\nID: ${resolvedStatId}\nEmits 1 clean Trade filter\nClick to inspect or override`
                      : `${mod.tradeStatText || 'Auto-expands to constituent Trade stats'}\nFallback constituent expansion (no native pseudo.* ID in active catalog)\nClick to inspect or override`
                }
                className={`inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  isManualMapping
                    ? 'text-[#c89b3c] hover:text-[#f5d07a]'
                    : resolvedStatId && resolvedStatId.startsWith('pseudo.')
                      ? 'text-[#60a5fa]/85 hover:text-[#93c5fd]'
                      : 'text-[#78756d] hover:text-[#e0b455]'
                }`}
              >
                <Link2 className="w-3 h-3 shrink-0" />
              </button>
            ) : isUnmapped ? (
              <button
                type="button"
                onClick={() => onOpenMapper(mod)}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#331818] border border-[#6e2b2b] text-[#fca5a5] hover:bg-[#472020] transition-colors cursor-pointer whitespace-nowrap"
                title="No Trade API stat ID matched automatically. Click to map manually."
              >
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>Map ID</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpenMapper(mod)}
                  aria-label={`Change Trade stat ID mapping for ${mod.text}`}
                  title={`Trade stat: ${resolvedStatText || mod.text}\nID: ${resolvedStatId}${
                    resolutionTier === 'user_override'
                      ? '\nSource: User override'
                      : resolutionTier === 'verified_map'
                        ? '\nSource: Verified PoE 2 mapping'
                        : resolutionTier === 'ee2_local_hint'
                          ? '\nSource: EE2 (Local) metadata'
                          : ''
                  }\nClick to inspect or switch Trade stat ID`}
                  className={`inline-flex items-center gap-1 transition-colors cursor-pointer ${
                    isManualMapping
                      ? 'text-[#c89b3c] hover:text-[#f5d07a]'
                      : 'text-[#78756d] hover:text-[#e0b455]'
                  }`}
                >
                  <Link2 className="w-3 h-3 shrink-0" />
                </button>
                {isAmbiguousUnverified && duplicateCandidateCount > 1 && (
                  <button
                    type="button"
                    onClick={() => onOpenMapper(mod)}
                    aria-label={`Switch among ${duplicateCandidateCount} matching Trade stat IDs for ${mod.text}`}
                    title={`${duplicateCandidateCount} unverified Trade stats share this text (${resolvedStatId} active). Click to inspect or switch IDs.`}
                    className="px-1.5 py-0.5 rounded text-[9.5px] font-mono font-semibold bg-[#221d14] border border-[#6e5628]/80 text-[#e0b455] hover:bg-[#312819] hover:border-[#c89b3c] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {duplicateCandidateCount} IDs
                  </button>
                )}
                {isMappedLocal && (
                  <span
                    className="px-1 py-0.5 rounded text-[9px] font-mono font-semibold tracking-wider bg-[#251f12] text-[#e0b455] border border-[#524322]"
                    title={`Mapped to local Trade stat: ${resolvedStatText} (${resolvedStatId})`}
                  >
                    LOCAL
                  </span>
                )}
              </span>
            )}

            {/* Delete button for saved Custom / Essence mods */}
            {mod.isCustom && onDeleteCustomMod && (
              <button
                type="button"
                onClick={() => onDeleteCustomMod(mod.id)}
                aria-label={`Delete custom mod ${mod.text}`}
                title="Remove saved custom/essence mod"
                className="inline-flex items-center p-0.5 rounded text-[#7a7870] hover:text-[#f87171] transition-colors cursor-pointer"
              >
                <Trash2 className="w-3 h-3 shrink-0" />
              </button>
            )}
          </div>
          </div>
        </div>

        {/* Right Controls Cluster: Priority Multiplier + Left-Side >= Any + Fixed-Width Mode Button + Fixed-Width W= Column */}
        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
          {/* Priority Multiplier Input (+ compact Waystone ± sign toggle) */}
          <div
            data-row-interactive="true"
            onClick={(e) => e.stopPropagation()}
            className={`flex items-center gap-1 shrink-0 cursor-default transition-opacity ${
              isNotMode || (isSelected && isWeightSuppressed) ? 'opacity-45' : ''
            }`}
          >
            <label htmlFor={multId} className="sr-only">
              Priority multiplier for {mod.text}
            </label>
            {isWaystone && onToggleSign && !mod.isPseudo ? (
              <button
                type="button"
                data-row-interactive="true"
                data-testid={`mod-sign-toggle-${mod.id}`}
                disabled={!hasAvailableTiers || isNotMode}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSign(mod.id);
                }}
                title={
                  isWaystonePenalty
                    ? 'Negative penalty weight — click ± to flip to positive bonus/harmless'
                    : isWaystoneBonus
                      ? 'Positive bonus/harmless weight — click ± to flip to negative penalty'
                      : 'Click ± to toggle positive (+) / negative (-) Waystone penalty weight'
                }
                aria-label={`Toggle sign for ${mod.text}`}
                className={`w-5 h-[26px] inline-flex items-center justify-center rounded border text-[11px] font-mono font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  isWaystonePenalty
                    ? 'bg-[#2c1716] border-[#9b4a3e] text-[#fca58a] hover:bg-[#3a1f1d]'
                    : isWaystoneBonus
                      ? 'bg-[#11261e] border-[#266b4e] text-[#6ee7b7] hover:bg-[#163328]'
                      : 'bg-[#101015] border-[#2d2d39] text-[#8f8c83] hover:text-[#ecebe6] hover:border-[#4b4b5e]'
                }`}
              >
                ±
              </button>
            ) : (
              <span className="text-[11px] text-[#7a7870] font-mono select-none" aria-hidden="true">
                ×
              </span>
            )}
            <input
              id={multId}
              data-testid={`mod-mult-input-${mod.id}`}
              type="text"
              inputMode="decimal"
              value={inputDisplayValue}
              disabled={!hasAvailableTiers}
              onChange={(e) => onMultiplierChange(mod.id, e.target.value)}
              title={
                isNotMode
                  ? 'Excluded (NOT): omitted from Weighted Sum and Top-N Theoretical Max'
                  : isSelected && isInPseudo
                    ? 'Covered by active PSEUDO mod — weighted score suppressed to prevent double-counting (REQ / NOT / COUNT constraints still apply)'
                    : isSelected && isInHolistic
                      ? 'Covered by active Holistic Target — weighted score suppressed to prevent double-counting (REQ / NOT / COUNT constraints still apply)'
                      : isWaystone
                        ? 'Signed Waystone multiplier: positive (+0.5..+2.5) for harmless/reward mods, negative (-2.5..-0.5) for soft penalties, 0 = ignored.'
                        : 'Priority Multiplier (default 1.0). Set to 0 with REQ or COUNT to filter without weighting.'
              }
              className={`w-12 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded bg-[#101015] border focus:outline-none transition-colors ${
                isWaystonePenalty
                  ? 'border-[#9b4a3e] text-[#fca58a] focus:border-[#e07a5f]'
                  : isWaystoneBonus
                    ? 'border-[#266b4e] text-[#6ee7b7] focus:border-[#34d399]'
                    : 'border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c]'
              }`}
            />
          </div>

          {/* Left-Side Optional Min Roll Input (shown ONLY for REQ or COUNT N; sits LEFT of fixed-width Mode button so button never shifts) */}
          {showMinInput && (
            <div
              data-row-interactive="true"
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-0.5 shrink-0 cursor-default"
            >
              <label htmlFor={reqMinId} className="sr-only">
                Minimum roll for {mod.text}
              </label>
              <span
                className={`text-[11px] font-mono select-none ${
                  countStyle ? countStyle.minSignClass : 'text-[#c89b3c]'
                }`}
                aria-hidden="true"
              >
                ≥
              </span>
              <input
                id={reqMinId}
                data-testid={`mod-min-input-${mod.id}`}
                type="text"
                inputMode="decimal"
                placeholder="Any"
                value={reqMin}
                onChange={(e) => onReqMinChange(mod.id, e.target.value)}
                title={
                  isCountMode
                    ? `Optional minimum roll value inside ${modeLabel} (leave blank for any roll)`
                    : 'Optional minimum roll value (leave blank to require this mod at any roll)'
                }
                className={`w-14 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded bg-[#101015] border focus:outline-none transition-colors ${
                  countStyle
                    ? `${countStyle.minInputBorderClass} ${countStyle.minInputTextClass}`
                    : 'border-[#c89b3c]/60 text-[#f5d07a] placeholder:text-[#7a6b48] focus:border-[#e0b455]'
                }`}
              />
            </div>
          )}

          {/* Fixed-Width Mode Toggle Button anchored immediately LEFT of W= column (zero horizontal shift across states) */}
          {isSelected && (
            <button
              type="button"
              data-row-interactive="true"
              data-testid={`mod-mode-btn-${mod.id}`}
              data-mode={isCountMode ? `count-${countGroup ?? 1}` : mode}
              onClick={(e) => {
                e.stopPropagation();
                onCycleMode(mod.id);
              }}
              aria-pressed={mode !== 'weighted'}
              aria-label={`Constraint mode for ${mod.text}: ${
                mode === 'weighted' ? 'Off (weighted only)' : modeLabel
              }. Click to cycle REQ, NOT, COUNT.`}
              title={
                isReqMode
                  ? 'REQ (Mandatory AND): must exist on item. Click to switch to NOT.'
                  : isNotMode
                    ? 'NOT (Excluded): item must NOT have this mod. Click to switch to COUNT.'
                    : isCountMode
                      ? `${modeLabel}: item must match group Min mods. Click to cycle next COUNT group or turn off.`
                      : 'Click to cycle constraint mode: REQ -> NOT -> COUNT -> Off'
              }
              className={`w-[82px] shrink-0 inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded text-[10.5px] font-mono border transition-colors cursor-pointer whitespace-nowrap ${
                isReqMode
                  ? 'bg-[#c89b3c]/20 border-[#c89b3c] text-[#f5d07a] hover:bg-[#c89b3c]/30 font-semibold'
                  : isNotMode
                    ? 'bg-[#f43f5e]/20 border-[#f43f5e] text-[#fda4af] hover:bg-[#f43f5e]/30 font-semibold'
                    : countStyle
                      ? countStyle.buttonActiveClass
                      : 'bg-[#101015] border-[#2d2d39] text-[#8f8c83] hover:text-[#ecebe6] hover:border-[#4b4b5e]'
              }`}
            >
              {isNotMode ? (
                <Ban className="w-2.5 h-2.5 shrink-0" />
              ) : !isCountMode ? (
                <Lock className="w-2.5 h-2.5 shrink-0" />
              ) : null}
              <span>{modeLabel}</span>
            </button>
          )}

          {/* Fixed-Width Calculated Trade Weight Column (`w-[62px]`) */}
          {isNotMode ? (
            <div
              className="w-[62px] text-right font-mono tabular-nums text-[10.5px] font-semibold text-[#f87171]/80 shrink-0 whitespace-nowrap select-none"
              title="Excluded (NOT): omitted from Weighted Sum and Top-N Theoretical Max"
            >
              EXCL
            </div>
          ) : isRequiredOnly ? (
            <div
              className="w-[62px] text-right font-mono tabular-nums text-[10px] font-semibold text-[#e0b455] shrink-0 whitespace-nowrap select-none"
              title={
                isInPseudo
                  ? 'Covered by active PSEUDO mod — REQ filter still enforced while weighted score is suppressed'
                  : 'Required only (Mult = 0): omitted from Weighted Sum and Top-N Theoretical Max'
              }
            >
              REQ ONLY
            </div>
          ) : isCountOnly ? (
            <div
              className={`w-[62px] text-right font-mono tabular-nums text-[10px] font-semibold shrink-0 whitespace-nowrap select-none ${
                countStyle ? countStyle.badgeTextClass : 'text-[#34d399]'
              }`}
              title={
                isInPseudo
                  ? `Covered by active PSEUDO mod — ${modeLabel} filter still enforced while weighted score is suppressed`
                  : `${modeLabel} only (Mult = 0): omitted from Weighted Sum and Top-N Theoretical Max`
              }
            >
              CNT ONLY
            </div>
          ) : isPseudoSuppressedWeighted ? (
            <div
              data-testid={`mod-weight-in-pseudo-${mod.id}`}
              className="w-[62px] text-right font-mono tabular-nums text-[10px] font-semibold text-[#7dd3fc]/85 shrink-0 whitespace-nowrap select-none"
              title="Covered by active PSEUDO mod — omitted from Weighted Sum and Top-N Theoretical Max to avoid double-counting"
            >
              IN PSEUDO
            </div>
          ) : isHolisticSuppressedWeighted ? (
            <div
              data-testid={`mod-weight-in-holistic-${mod.id}`}
              className="w-[62px] text-right font-mono tabular-nums text-[9.5px] font-semibold text-[#f5c451]/90 shrink-0 whitespace-nowrap select-none"
              title="Covered by active Holistic Target — omitted from Weighted Sum, Top-N Theoretical Max, and Trade query to avoid double-counting"
            >
              IN HOLISTIC
            </div>
          ) : (
            <div
              data-testid={`mod-weight-${mod.id}`}
              className={`${isWaystone ? 'w-[68px]' : 'w-[62px]'} text-right font-mono tabular-nums text-[11px] shrink-0 whitespace-nowrap select-none`}
              title={
                mod.isPseudo
                  ? mod.pseudoMeta?.isModifierCount
                    ? `100 pts per modifier count · w = 100 × ${multiplier} = ${pseudoPrimaryWeight.toFixed(3)}`
                    : `1 T1 equivalent (${formatNumberCompact(pseudoPrimaryVMax)}) = 100 pts · w = 100 / ${formatNumberCompact(pseudoPrimaryVMax)} × ${multiplier} = ${pseudoPrimaryWeight.toFixed(3)}`
                  : isWaystone
                    ? `Waystone signed weight: (100 × ${multiplier}) / ${formatNumberCompact(summary.signedRefRoll)} = ${weight >= 0 ? '+' : ''}${weight.toFixed(3)}`
                    : `Base: 100 / ${formatNumberCompact(summary.vMax)} = ${summary.baseWeight.toFixed(3)} × ${multiplier}${
                        summary.isVMaxOverridden ? ` (overridden from ${formatNumberCompact(summary.baseVMax)})` : ''
                      }`
              }
            >
              <span className="text-[#7a7870]">w=</span>
              <span
                className={
                  isWaystonePenalty
                    ? 'text-[#fca58a] font-semibold'
                    : isWaystoneBonus
                      ? 'text-[#6ee7b7] font-semibold'
                      : isSelected
                        ? 'text-[#e0b455] font-semibold'
                        : summary.isVMaxOverridden
                          ? 'text-[#fbbf24]'
                          : 'text-[#b7b4aa]'
                }
              >
                {hasAvailableTiers
                  ? (() => {
                      const val = mod.isPseudo ? pseudoPrimaryWeight : weight;
                      if (isWaystone && val > 0 && isSelected) return `+${val.toFixed(3)}`;
                      return val.toFixed(3);
                    })()
                  : '—'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Expandable Tier Breakdown Table */}
      {showTiers && (
        <div className="px-9 pb-2.5 pt-1 bg-[#0f0f13] border-t border-[#1e1e26]">
          <div className="flex items-center justify-between text-[11px] text-[#9c9990] mb-1.5">
            <span>
              Tier Breakdown (Max ilvl {maxIlvl} ·{' '}
              <span className="font-mono text-[#e0b455]">
                V<sub>max</sub> = {formatNumberCompact(summary.vMax)}
              </span>
              {summary.isVMaxOverridden
                ? ` override, RePoE: ${formatNumberCompact(summary.baseVMax)}`
                : mod.isRangeMod
                  ? ' mean'
                  : ''}
              )
            </span>
            {resolvedStatId && (
              <span className="font-mono text-[10px] text-[#7a7870] truncate max-w-[220px]">
                {resolvedStatId}
              </span>
            )}
          </div>
          {summary.availableTiers.length === 0 ? (
            <p className="text-xs text-[#8f8c83]">
              No tiers of this mod can spawn at item level {maxIlvl}. Increase Max ilvl to unlock higher tiers.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] font-mono tabular-nums border-collapse">
                <thead>
                  <tr className="text-[#7a7870] border-b border-[#22222c] text-left">
                    <th className="py-1 pr-2 font-medium">Tier</th>
                    <th className="py-1 pr-2 font-medium">Name</th>
                    <th className="py-1 pr-2 font-medium text-right">iLvl</th>
                    <th className="py-1 pr-2 font-medium text-right">Roll Range</th>
                    <th className="py-1 font-medium text-right">Max Eval</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.availableTiers.map((tier, idx) => (
                    <tr
                      key={tier.id}
                      className={`border-b border-[#191921] last:border-b-0 ${
                        idx === 0 ? 'text-[#f0e6cc]' : 'text-[#9c9990]'
                      }`}
                    >
                      <td className="py-1 pr-2">T{tier.tierNumber}</td>
                      <td className="py-1 pr-2 font-sans text-[11px]">{tier.name}</td>
                      <td className="py-1 pr-2 text-right">{tier.requiredLevel}</td>
                      <td className="py-1 pr-2 text-right">{formatTierRoll(tier, mod.isRangeMod)}</td>
                      <td className="py-1 text-right text-[#e0b455]">
                        {formatNumberCompact(getTierMaxEvaluatedValue(tier, mod.isRangeMod))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const ModRow = React.memo(ModRowInner);
