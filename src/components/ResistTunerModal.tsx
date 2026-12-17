import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Shield, SlidersHorizontal, X } from 'lucide-react';
import {
  CustomEssenceMod,
  ModDatabase,
  ModDefinition,
  ResistElementKey,
  ResistTunerInputMode,
  ResistTunerProfile,
  ResistValues,
} from '../types/poe2';
import { parseLocaleDecimal } from '../utils/numberInput';
import {
  DEFAULT_RESIST_TUNER_PROFILE,
  RESIST_ELEMENTS,
  RESIST_ELEMENT_LABELS,
  ResistTunerResult,
  computeResistTunerResult,
  extractPinnedItemResistContributions,
  getCategoryMaxSingleElementResistT1,
} from '../utils/resistTuner';
import { formatNumberCompact } from '../utils/weightCalculator';

interface ResistTunerModalProps {
  isOpen: boolean;
  profile: ResistTunerProfile;
  pinnedRawText?: string | null;
  categoryLabel: string;
  categoryMods: ModDefinition[];
  maxIlvl: number;
  database: ModDatabase;
  customMods: CustomEssenceMod[];
  onProfileChange: (nextProfile: ResistTunerProfile) => void;
  onApply: (result: ResistTunerResult, nextProfile: ResistTunerProfile) => void;
  onClose: () => void;
}

const ELEMENT_STYLES: Record<
  ResistElementKey,
  { dotClass: string; textClass: string }
> = {
  fire: {
    dotClass: 'bg-[#f97316]',
    textClass: 'text-[#fdba74]',
  },
  cold: {
    dotClass: 'bg-[#38bdf8]',
    textClass: 'text-[#7dd3fc]',
  },
  lightning: {
    dotClass: 'bg-[#facc15]',
    textClass: 'text-[#fde047]',
  },
  chaos: {
    dotClass: 'bg-[#c084fc]',
    textClass: 'text-[#d8b4fe]',
  },
};

function formatSignedNumber(n: number): string {
  const compact = formatNumberCompact(n);
  return `${compact}%`;
}

function formatMultDisplay(m: number): string {
  return m.toFixed(2);
}

export const ResistTunerModal: React.FC<ResistTunerModalProps> = ({
  isOpen,
  profile,
  pinnedRawText,
  categoryLabel,
  categoryMods,
  maxIlvl,
  database,
  customMods,
  onProfileChange,
  onApply,
  onClose,
}) => {
  const [rawBaseMult, setRawBaseMult] = useState<string>(String(profile.baseResMult));
  const [rawInputs, setRawInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) return;
    setRawBaseMult(
      Number.isInteger(profile.baseResMult)
        ? profile.baseResMult.toFixed(1)
        : String(profile.baseResMult)
    );
    setRawInputs({});
  }, [isOpen, profile.baseResMult]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const pinnedContribution = useMemo(
    () =>
      extractPinnedItemResistContributions(
        pinnedRawText,
        database,
        profile.subtractPinnedRunes,
        customMods
      ),
    [pinnedRawText, database, profile.subtractPinnedRunes, customMods]
  );

  const t1Max = useMemo(
    () => getCategoryMaxSingleElementResistT1(categoryMods, maxIlvl),
    [categoryMods, maxIlvl]
  );

  const effectiveProfile: ResistTunerProfile = useMemo(() => {
    if (profile.inputMode === 'sheet' && !pinnedContribution.hasItem) {
      return { ...profile, inputMode: 'manual' };
    }
    return profile;
  }, [profile, pinnedContribution.hasItem]);

  const tunerResult = useMemo(
    () =>
      computeResistTunerResult({
        profile: effectiveProfile,
        pinnedContribution,
        t1Max,
      }),
    [effectiveProfile, pinnedContribution, t1Max]
  );

  if (!isOpen) return null;

  const updateResistField = (
    bucket: 'caps' | 'sheetResists' | 'manualWithoutSlot',
    element: ResistElementKey,
    raw: string
  ) => {
    const key = `${bucket}.${element}`;
    setRawInputs((prev) => ({ ...prev, [key]: raw }));
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed === '-' || trimmed === '+') return;
    const parsed = parseLocaleDecimal(trimmed);
    if (parsed === null) return;
    const clamped =
      bucket === 'caps'
        ? Math.min(100, Math.max(0, parsed))
        : Math.min(300, Math.max(-200, parsed));
    onProfileChange({
      ...profile,
      [bucket]: {
        ...profile[bucket],
        [element]: clamped,
      },
    });
  };

  const getFieldValue = (
    bucket: 'caps' | 'sheetResists' | 'manualWithoutSlot',
    element: ResistElementKey
  ): string => {
    const key = `${bucket}.${element}`;
    if (key in rawInputs) return rawInputs[key];
    return String(profile[bucket][element]);
  };

  const commitFieldBlur = (
    bucket: 'caps' | 'sheetResists' | 'manualWithoutSlot',
    element: ResistElementKey
  ) => {
    const key = `${bucket}.${element}`;
    setRawInputs((prev) => {
      if (!(key in prev)) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  };

  const handleModeChange = (mode: ResistTunerInputMode) => {
    if (mode === 'sheet' && !pinnedContribution.hasItem) return;
    setRawInputs({});
    onProfileChange({
      ...profile,
      inputMode: mode,
    });
  };

  const handleBaseMultChange = (raw: string) => {
    setRawBaseMult(raw);
    const parsed = parseLocaleDecimal(raw);
    if (parsed === null) return;
    const clamped = Math.min(10, Math.max(0, Math.round(parsed * 100) / 100));
    onProfileChange({
      ...profile,
      baseResMult: clamped,
    });
  };

  const handleReset = () => {
    setRawInputs({});
    const next: ResistTunerProfile = {
      caps: { ...DEFAULT_RESIST_TUNER_PROFILE.caps },
      sheetResists: { ...DEFAULT_RESIST_TUNER_PROFILE.sheetResists },
      manualWithoutSlot: { ...DEFAULT_RESIST_TUNER_PROFILE.manualWithoutSlot },
      inputMode: pinnedContribution.hasItem ? 'sheet' : 'manual',
      subtractPinnedRunes: true,
      baseResMult: 1.0,
    };
    setRawBaseMult('1.0');
    onProfileChange(next);
  };

  const formatPinnedResistBreakdown = (res: ResistValues): string => {
    const parts: string[] = [];
    for (const el of RESIST_ELEMENTS) {
      if (res[el] > 0) {
        parts.push(`+${formatNumberCompact(res[el])}% ${RESIST_ELEMENT_LABELS[el]}`);
      }
    }
    return parts.length > 0 ? parts.join(' · ') : '+0% Resists';
  };

  const pinnedHasAnyRuneResists = RESIST_ELEMENTS.some(
    (el) => pinnedContribution.runeResists[el] > 0
  );

  const previewTokens: string[] = [];
  if (tunerResult.useAggregateElePseudo) {
    previewTokens.push(
      `Total Elemental Res (${formatMultDisplay(tunerResult.aggregateEleMult)}×)`
    );
  } else {
    for (const el of ['fire', 'cold', 'lightning'] as const) {
      const r = tunerResult.rows[el];
      if (r.mult > 0) {
        previewTokens.push(`Total ${r.label} Res (${formatMultDisplay(r.mult)}×)`);
      }
    }
  }
  if (tunerResult.rows.chaos.mult > 0) {
    previewTokens.push(
      `Total Chaos Res (${formatMultDisplay(tunerResult.rows.chaos.mult)}×)`
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="resist-tuner-title"
        data-testid="resist-tuner-modal"
        className="w-full max-w-2xl rounded-lg border border-[#323242] bg-[#13131a] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#252532] bg-[#111117]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded bg-[#c89b3c]/15 border border-[#c89b3c]/45 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4 h-4 text-[#e0b455]" />
            </div>
            <div className="min-w-0">
              <h2
                id="resist-tuner-title"
                className="font-display text-sm font-semibold text-[#f3ebd8] tracking-wide"
              >
                Character Resist Tuner
              </h2>
              <p className="text-[11px] text-[#8f8c84] truncate">
                {categoryLabel} (ilvl {maxIlvl}) · T1 Ele {formatNumberCompact(t1Max.fire)}% · T1 Chaos{' '}
                {formatNumberCompact(t1Max.chaos)}%
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Resist Tuner"
            className="p-1.5 rounded text-[#8f8c84] hover:text-[#ecebe6] hover:bg-[#1e1e29] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3.5 overflow-y-auto">
          {/* Input Mode Switcher */}
          <div className="space-y-2">
            <div
              role="tablist"
              aria-label="Resistance calculation mode"
              className="grid grid-cols-2 gap-1.5 p-1 rounded-md bg-[#0c0c11] border border-[#242430]"
            >
              <button
                type="button"
                role="tab"
                data-testid="resist-tuner-mode-sheet"
                aria-selected={tunerResult.effectiveMode === 'sheet'}
                disabled={!pinnedContribution.hasItem}
                title={
                  pinnedContribution.hasItem
                    ? 'Enter your PoE 2 Character Sheet (C) resistances; ExileWeight subtracts your pinned equipped item automatically.'
                    : 'Pin an equipped item onto this saved preset first, or use Manual mode.'
                }
                onClick={() => handleModeChange('sheet')}
                className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
                  !pinnedContribution.hasItem
                    ? 'text-[#5b5954] cursor-not-allowed border border-transparent'
                    : tunerResult.effectiveMode === 'sheet'
                      ? 'bg-[#c89b3c]/20 border border-[#c89b3c]/70 text-[#f5e7c1] cursor-pointer'
                      : 'border border-transparent text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#16161f] cursor-pointer'
                }`}
              >
                Character Sheet (C) − Pinned
              </button>
              <button
                type="button"
                role="tab"
                data-testid="resist-tuner-mode-manual"
                aria-selected={tunerResult.effectiveMode === 'manual'}
                onClick={() => handleModeChange('manual')}
                className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
                  tunerResult.effectiveMode === 'manual'
                    ? 'bg-[#c89b3c]/20 border border-[#c89b3c]/70 text-[#f5e7c1]'
                    : 'border border-transparent text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#16161f]'
                }`}
              >
                Without This Slot (Manual)
              </button>
            </div>

            {/* Active Pinned Item Info Strip */}
            {tunerResult.effectiveMode === 'sheet' && pinnedContribution.hasItem ? (
              <div
                data-testid="resist-tuner-pinned-strip"
                className="rounded-md border border-[#273042] bg-[#101520] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px]"
              >
                <div className="flex items-center gap-1.5 min-w-0 text-[#cbd5e1]">
                  <Shield className="w-3.5 h-3.5 text-[#60a5fa] shrink-0" />
                  <span className="text-[#8fa3bf]">Subtracting:</span>
                  <span className="font-semibold text-[#f0e6cc] truncate">
                    {pinnedContribution.itemName}
                  </span>
                  <span className="font-mono text-[#93c5fd] whitespace-nowrap">
                    ({formatPinnedResistBreakdown(pinnedContribution.resists)})
                  </span>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[#b8c4d8] cursor-pointer select-none whitespace-nowrap">
                  <input
                    type="checkbox"
                    data-testid="resist-tuner-include-runes"
                    checked={profile.subtractPinnedRunes}
                    onChange={(e) =>
                      onProfileChange({
                        ...profile,
                        subtractPinnedRunes: e.target.checked,
                      })
                    }
                    className="rounded border-[#3a455a] bg-[#0c0c10] accent-[#c89b3c] cursor-pointer"
                  />
                  <span>
                    Include pinned runes
                    {pinnedContribution.socketedRuneCount > 0
                      ? ` (${pinnedContribution.socketedRuneCount}R${
                          pinnedHasAnyRuneResists ? '' : ', 0% res'
                        })`
                      : ''}
                  </span>
                </label>
              </div>
            ) : (
              <div className="rounded-md border border-[#242430] bg-[#101016] px-3 py-1.5 text-[11px] text-[#8f8c84]">
                {pinnedContribution.hasItem
                  ? 'Manual mode: enter your character resistances with this gear slot unequipped.'
                  : 'No item pinned to this preset — enter your character resistances without this slot (or Pin an equipped item in Paste Item to auto-subtract).'}
              </div>
            )}
          </div>

          {/* 4-Row Element Resistance Table */}
          <div className="rounded-md border border-[#262634] bg-[#0e0e14] overflow-hidden">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#22222f] bg-[#14141d] text-[10.5px] uppercase tracking-wider text-[#8f8c84]">
                  <th className="py-2 pl-3 pr-2 text-left font-semibold">Element</th>
                  <th className="py-2 px-2 text-right font-semibold">Max Cap %</th>
                  <th className="py-2 px-2 text-right font-semibold">Current %</th>
                  <th className="py-2 px-2 text-right font-semibold">Pinned Item</th>
                  <th className="py-2 px-2 text-right font-semibold">Without Slot</th>
                  <th className="py-2 px-2 text-right font-semibold">Deficit</th>
                  <th className="py-2 pl-2 pr-3 text-right font-semibold">Result Mult</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1b1b26]">
                {tunerResult.orderedRows.map((row) => {
                  const style = ELEMENT_STYLES[row.element];
                  return (
                    <tr
                      key={row.element}
                      data-testid={`resist-tuner-row-${row.element}`}
                      className="hover:bg-[#15151f]/70 transition-colors"
                    >
                      <td className="py-2 pl-3 pr-2 whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${style.dotClass}`}
                            aria-hidden="true"
                          />
                          <span className={`font-semibold ${style.textClass}`}>
                            {row.label}
                          </span>
                        </div>
                      </td>

                      {/* Max Cap % */}
                      <td className="py-1.5 px-2 text-right">
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label={`${row.label} max cap percentage`}
                          data-testid={`resist-tuner-cap-${row.element}`}
                          value={getFieldValue('caps', row.element)}
                          onChange={(e) =>
                            updateResistField('caps', row.element, e.target.value)
                          }
                          onBlur={() => commitFieldBlur('caps', row.element)}
                          className="w-14 px-1.5 py-1 text-right font-mono tabular-nums text-xs rounded bg-[#0a0a0f] border border-[#2b2b38] text-[#dcd9d0] focus:outline-none focus:border-[#c89b3c]"
                        />
                      </td>

                      {/* Current Sheet % */}
                      <td className="py-1.5 px-2 text-right">
                        {tunerResult.effectiveMode === 'sheet' ? (
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`${row.label} current sheet percentage`}
                            data-testid={`resist-tuner-sheet-${row.element}`}
                            value={getFieldValue('sheetResists', row.element)}
                            onChange={(e) =>
                              updateResistField('sheetResists', row.element, e.target.value)
                            }
                            onBlur={() => commitFieldBlur('sheetResists', row.element)}
                            className="w-16 px-1.5 py-1 text-right font-mono tabular-nums text-xs rounded bg-[#0a0a0f] border border-[#323244] text-[#f5e7c1] focus:outline-none focus:border-[#c89b3c]"
                          />
                        ) : (
                          <span className="font-mono text-[#52504c]">—</span>
                        )}
                      </td>

                      {/* Pinned Item Contribution */}
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {tunerResult.effectiveMode === 'sheet' ? (
                          <span
                            data-testid={`resist-tuner-pinned-${row.element}`}
                            className={
                              row.pinnedContribution > 0
                                ? 'text-[#93c5fd]'
                                : 'text-[#5b5954]'
                            }
                          >
                            {row.pinnedContribution > 0
                              ? `−${formatNumberCompact(row.pinnedContribution)}%`
                              : '0%'}
                          </span>
                        ) : (
                          <span className="text-[#52504c]">—</span>
                        )}
                      </td>

                      {/* Without Slot */}
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                        {tunerResult.effectiveMode === 'manual' ? (
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`${row.label} without this slot percentage`}
                            data-testid={`resist-tuner-manual-${row.element}`}
                            value={getFieldValue('manualWithoutSlot', row.element)}
                            onChange={(e) =>
                              updateResistField(
                                'manualWithoutSlot',
                                row.element,
                                e.target.value
                              )
                            }
                            onBlur={() => commitFieldBlur('manualWithoutSlot', row.element)}
                            className="w-16 px-1.5 py-1 text-right font-mono tabular-nums text-xs rounded bg-[#0a0a0f] border border-[#323244] text-[#f5e7c1] focus:outline-none focus:border-[#c89b3c]"
                          />
                        ) : (
                          <span
                            data-testid={`resist-tuner-without-${row.element}`}
                            className="text-[#d4d1c8]"
                          >
                            {formatSignedNumber(row.withoutSlot)}
                          </span>
                        )}
                      </td>

                      {/* Deficit */}
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        <span
                          data-testid={`resist-tuner-deficit-${row.element}`}
                          className={
                            row.deficit > 0
                              ? 'text-[#f2c97d] font-semibold'
                              : 'text-[#34d399]'
                          }
                        >
                          {row.deficit > 0 ? `+${formatNumberCompact(row.deficit)}%` : '0%'}
                        </span>
                      </td>

                      {/* Result Mult */}
                      <td className="py-2 pl-2 pr-3 text-right whitespace-nowrap">
                        {row.status === 'capped' ? (
                          <span
                            data-testid={`resist-tuner-mult-${row.element}`}
                            className="inline-flex items-center px-2 py-0.5 rounded text-[10.5px] font-mono font-semibold bg-[#0f251d] border border-[#225943] text-[#6ee7b7]"
                          >
                            CAPPED (Off)
                          </span>
                        ) : row.status === 'high' ? (
                          <span
                            data-testid={`resist-tuner-mult-${row.element}`}
                            className="inline-flex items-center px-2 py-0.5 rounded text-[10.5px] font-mono font-semibold bg-[#2b1e0d] border border-[#8a5a19] text-[#fbbf24]"
                          >
                            {formatMultDisplay(row.mult)}× HIGH
                          </span>
                        ) : (
                          <span
                            data-testid={`resist-tuner-mult-${row.element}`}
                            className="inline-flex items-center px-2 py-0.5 rounded text-[10.5px] font-mono font-semibold bg-[#1c1b24] border border-[#3a384a] text-[#f5e7c1]"
                          >
                            {formatMultDisplay(row.mult)}×
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Live Apply Strategy Preview */}
          <div
            data-testid="resist-tuner-preview"
            className="rounded-md border border-[#242430] bg-[#101016] px-3 py-2 text-[11px] text-[#a8a49a] flex flex-wrap items-center justify-between gap-2"
          >
            <div>
              <span className="text-[#8f8c84] mr-1.5">Will apply:</span>
              {previewTokens.length > 0 ? (
                <span className="font-mono text-[#e8d9b5]">
                  {previewTokens.join(' · ')}
                </span>
              ) : (
                <span className="font-mono text-[#6ee7b7]">
                  All resistances capped — plain res weights disabled
                </span>
              )}
            </div>
            <span className="text-[10px] text-[#73706a]">
              Preserves REQ / NOT / COUNT
            </span>
          </div>
        </div>

        {/* Footer / Bottom Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-[#252532] bg-[#111117]">
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs text-[#a8a49a]">
              <span>Base Res Mult</span>
              <input
                type="text"
                inputMode="decimal"
                aria-label="Base Resistance Multiplier"
                data-testid="resist-tuner-base-mult"
                value={rawBaseMult}
                onChange={(e) => handleBaseMultChange(e.target.value)}
                onBlur={() =>
                  setRawBaseMult(
                    Number.isInteger(profile.baseResMult)
                      ? profile.baseResMult.toFixed(1)
                      : String(profile.baseResMult)
                  )
                }
                className="w-14 px-1.5 py-1 text-right font-mono tabular-nums text-xs rounded bg-[#0a0a0f] border border-[#2f2f3d] text-[#f5e7c1] focus:outline-none focus:border-[#c89b3c]"
              />
            </label>
            <button
              type="button"
              data-testid="resist-tuner-reset"
              onClick={handleReset}
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#1c1c26] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset to 75%</span>
            </button>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded text-xs font-medium bg-[#1c1c25] border border-[#2f2f3d] text-[#c5c1b8] hover:text-[#ecebe6] hover:border-[#424255] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="resist-tuner-apply-btn"
              onClick={() => onApply(tunerResult, effectiveProfile)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded text-xs font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] transition-colors cursor-pointer"
            >
              <span>Apply to Current Search</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
