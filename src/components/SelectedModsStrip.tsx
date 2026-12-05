import React from 'react';
import { AlertTriangle, Lock, Trash2, X } from 'lucide-react';
import { ModDefinition, VmaxOverrides } from '../types/poe2';
import { ResistanceDoubleCountConflict } from '../utils/pseudoResistances';
import { calculateFinalWeight, computeModRollSummary } from '../utils/weightCalculator';

export interface ResolvedSelectedMod {
  mod: ModDefinition;
  multiplier: number;
  rawMultiplier?: string;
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
  resistanceConflict?: ResistanceDoubleCountConflict;
  onUncheckOverlappingResists?: () => void;
  onMultiplierChange: (modId: string, rawValue: string) => void;
  onToggleRequired: (modId: string) => void;
  onReqMinChange: (modId: string, rawValue: string) => void;
  onRemove: (modId: string) => void;
  onClearAll: () => void;
  onOpenMapper: (mod: ModDefinition) => void;
}

export const SelectedModsStrip: React.FC<SelectedModsStripProps> = ({
  selectedItems,
  maxIlvl,
  vmaxOverrides,
  resistanceConflict,
  onUncheckOverlappingResists,
  onMultiplierChange,
  onToggleRequired,
  onReqMinChange,
  onRemove,
  onClearAll,
  onOpenMapper,
}) => {
  const unmappedCount = selectedItems.filter((item) => !item.resolvedStatId).length;
  const requiredCount = selectedItems.filter((item) => item.required).length;

  return (
    <section
      aria-label="Selected Mods Summary"
      className="rounded-lg border border-[#272731] bg-[#131318] p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-sm font-semibold text-[#ecebe6]">
            Selected Mods ({selectedItems.length})
          </h2>
          {requiredCount > 0 && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10.5px] font-mono font-semibold bg-[#c89b3c]/18 border border-[#c89b3c]/60 text-[#f5d07a]">
              <Lock className="w-2.5 h-2.5" />
              {requiredCount} REQ
            </span>
          )}
          {unmappedCount > 0 && (
            <span className="inline-flex items-center gap-1 text-xs text-[#fca5a5]">
              <AlertTriangle className="w-3.5 h-3.5" />
              {unmappedCount} unmapped (excluded from Trade query)
            </span>
          )}
        </div>

        {selectedItems.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1 text-xs text-[#9c9990] hover:text-[#f87171] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear All
          </button>
        )}
      </div>

      {/* Double-Counting Safeguard Banner for Pseudo Resistances */}
      {resistanceConflict?.hasConflict && (
        <div
          role="alert"
          className="mb-2.5 px-3 py-2 rounded-md bg-[#261e0e] border border-[#78591a] flex flex-wrap items-center justify-between gap-2 text-xs text-[#fde68a]"
        >
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <AlertTriangle className="w-3.5 h-3.5 text-[#f59e0b] shrink-0 mt-0.5" />
            <span>
              {resistanceConflict.overlappingModIds.length > 0
                ? `Potential double-counting: Pseudo Total Resistance is checked alongside ${resistanceConflict.overlappingModIds.length} individual resistance ${
                    resistanceConflict.overlappingModIds.length === 1 ? 'mod' : 'mods'
                  }.`
                : 'Both Pseudo Elemental Resistance and Pseudo All Resistances are checked — uncheck one to avoid double-counting elemental resistances.'}
            </span>
          </div>
          {resistanceConflict.overlappingModIds.length > 0 && onUncheckOverlappingResists && (
            <button
              type="button"
              onClick={onUncheckOverlappingResists}
              className="px-2.5 py-1 rounded text-[11px] font-semibold bg-[#3b2c12] border border-[#b48125] text-[#fef08a] hover:bg-[#4f3b18] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Uncheck individual resists
            </button>
          )}
        </div>
      )}

      {selectedItems.length === 0 ? (
        <p className="text-xs text-[#85827a] py-1">
          Check mods from the pools below to normalize their weights for a PoE 2 Weighted Sum trade search.
        </p>
      ) : (
        <div className="grid grid-cols-1 2xl:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
          {selectedItems.map(
            ({
              mod,
              multiplier,
              rawMultiplier,
              required,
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
              const weight = calculateFinalWeight(summary.vMax, multiplier);
              const eleWeight =
                mod.isPseudo && mod.pseudoMeta?.vMaxEle
                  ? calculateFinalWeight(mod.pseudoMeta.vMaxEle, multiplier)
                  : weight;
              const chaosWeight =
                mod.isPseudo && mod.pseudoKind === 'total_all_res' && mod.pseudoMeta?.vMaxChaos
                  ? calculateFinalWeight(mod.pseudoMeta.vMaxChaos, multiplier)
                  : 0;
              const displayVal =
                rawMultiplier !== undefined
                  ? rawMultiplier
                  : Number.isInteger(multiplier)
                    ? multiplier.toFixed(1)
                    : String(multiplier);
              const isRequiredOnly = required && multiplier === 0;

              const poolColor = mod.isPseudo
                ? 'text-[#93c5fd]'
                : mod.pool === 'corrupted'
                  ? 'text-[#f87171]'
                  : mod.pool === 'desecrated'
                    ? 'text-[#c084fc]'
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
                    : mod.pool === 'essence'
                      ? 'ESS'
                      : mod.affixType === 'prefix'
                        ? 'PRE'
                        : 'SUF';

              return (
                <div
                  key={mod.id}
                  className={`flex flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-1.5 rounded border text-xs ${
                    required
                      ? 'bg-[#1f1c15] border-[#78591a]/80'
                      : 'bg-[#1a1a22] border-[#282834]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-[140px] flex-1">
                    <span className={`font-mono text-[10px] font-semibold shrink-0 ${poolColor}`}>
                      {poolShort}
                    </span>

                    <span className="truncate flex-1 text-[#e6e4dc]" title={mod.text}>
                      {mod.text}
                    </span>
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

                    {/* Inline REQ toggle + Min roll edit */}
                    {required ? (
                      <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#c89b3c]/18 border border-[#c89b3c]/80 text-[#f5d07a]">
                        <button
                          type="button"
                          onClick={() => onToggleRequired(mod.id)}
                          aria-pressed={true}
                          aria-label={`Disable required in summary for ${mod.text}`}
                          title="Click to disable Required constraint"
                          className="inline-flex items-center gap-0.5 font-mono text-[10px] font-semibold hover:text-white cursor-pointer whitespace-nowrap"
                        >
                          <Lock className="w-2.5 h-2.5 shrink-0" />
                          <span>REQ</span>
                        </button>
                        <span className="text-[10px] font-mono text-[#e0b455]" aria-hidden="true">
                          ≥
                        </span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="any"
                          aria-label={`Summary minimum required roll for ${mod.text}`}
                          value={reqMin}
                          onChange={(e) => onReqMinChange(mod.id, e.target.value)}
                          title="Required minimum roll (blank = any roll)"
                          className="w-11 px-1 py-0 text-right text-[10.5px] font-mono tabular-nums rounded bg-[#101015] border border-[#8a6522]/70 text-[#f5d07a] placeholder:text-[#7a6b48] focus:border-[#e0b455] focus:outline-none"
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onToggleRequired(mod.id)}
                        aria-pressed={false}
                        aria-label={`Mark ${mod.text} as required in summary`}
                        title="Require this mod on item"
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-mono text-[10px] bg-[#101015] border border-[#2f2f3c] text-[#85827a] hover:text-[#f5d07a] hover:border-[#c89b3c]/60 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Lock className="w-2.5 h-2.5 shrink-0" />
                        <span>REQ</span>
                      </button>
                    )}

                    <div className="flex items-center gap-0.5 shrink-0">
                      <span className="text-[10px] text-[#7a7870] font-mono">×</span>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="10"
                        aria-label={`Selected multiplier for ${mod.text}`}
                        title="Priority Multiplier (default 1.0). Set to 0 with REQ to require a mod without weighting it."
                        value={displayVal}
                        onChange={(e) => onMultiplierChange(mod.id, e.target.value)}
                        className="w-12 px-1 py-0.5 text-right text-[11px] font-mono tabular-nums rounded bg-[#101015] border border-[#2f2f3c] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
                      />
                    </div>

                    {isRequiredOnly ? (
                      <span
                        className="font-mono text-[10px] font-semibold text-[#e0b455] w-14 text-right shrink-0 whitespace-nowrap"
                        title="Required only (excluded from Weighted Sum)"
                      >
                        REQ ONLY
                      </span>
                    ) : mod.isPseudo && mod.pseudoKind === 'total_all_res' && chaosWeight > 0 ? (
                      <span
                        className="font-mono tabular-nums text-[10px] text-[#e0b455] text-right shrink-0 whitespace-nowrap"
                        title={`Ele w=${eleWeight.toFixed(3)} · Chaos w=${chaosWeight.toFixed(3)}`}
                      >
                        {eleWeight.toFixed(2)}/{chaosWeight.toFixed(2)}
                      </span>
                    ) : (
                      <span className="font-mono tabular-nums text-[11px] text-[#e0b455] w-14 text-right shrink-0">
                        {eleWeight.toFixed(3)}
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
    </section>
  );
};
