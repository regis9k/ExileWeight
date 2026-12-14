import React from 'react';
import { ArrowRight, BookmarkPlus, FileSpreadsheet, Layers, Sparkles } from 'lucide-react';
import {
  ConcreteDefenseSubtype,
  MetaAutoHolisticArmour,
  MetaAutoHolisticWeapon,
} from '../types/poe2';
import { formatDefenseBasesSummary, MetaSlotCoverageItem } from '../utils/metaPresetEngine';

interface MetaPresetSidebarProps {
  activeRareCategoryLabel: string;
  activeRareCategoryId: string;
  activeMetaPresetName?: string | null;
  weightedCount: number;
  notCount: number;
  scopedSlotCount: number;
  defenseBases: ConcreteDefenseSubtype[];
  autoHolisticArmour: MetaAutoHolisticArmour;
  autoHolisticWeapon: MetaAutoHolisticWeapon;
  slotCoverage: MetaSlotCoverageItem[];
  onApplyToSlot: (categoryId: string) => void;
  onOpenSaveMetaPreset: () => void;
  onOpenTextExportImport: () => void;
}

const WEAPON_LABEL: Record<MetaAutoHolisticWeapon, string> = {
  off: 'Off',
  pdps: 'pDPS',
  edps: 'eDPS',
  dps: 'Total DPS',
};

export const MetaPresetSidebar: React.FC<MetaPresetSidebarProps> = ({
  activeRareCategoryLabel,
  activeRareCategoryId,
  activeMetaPresetName,
  weightedCount,
  notCount,
  scopedSlotCount,
  defenseBases,
  autoHolisticArmour,
  autoHolisticWeapon,
  slotCoverage,
  onApplyToSlot,
  onOpenSaveMetaPreset,
  onOpenTextExportImport,
}) => {
  const defSummary = formatDefenseBasesSummary(defenseBases, ' · ');
  const coveredSlots = slotCoverage.filter((s) => s.matchedCount > 0).length;
  const totalSelected = weightedCount + notCount;

  return (
    <div className="space-y-3" data-testid="meta-preset-sidebar">
      {/* CARD 1: META-PRESET SUMMARY */}
      <section
        aria-label="Meta-Preset Summary"
        className="rounded-lg border border-[#3a2f56] bg-[#13121c] overflow-hidden"
      >
        <div className="px-3 py-2 bg-[#1a1728] border-b border-[#2e2646] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Layers className="w-3.5 h-3.5 text-[#c4b5fd] shrink-0" />
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#ede9fe] truncate">
              Meta-Preset Summary
            </h2>
          </div>
          <span className="px-1.5 py-0.5 rounded text-[9.5px] font-mono font-semibold bg-[#2e1f52] border border-[#6d48bd]/70 text-[#ddd6fe] shrink-0">
            META
          </span>
        </div>

        <div className="p-3 space-y-2.5">
          {activeMetaPresetName && (
            <div className="px-2 py-1 rounded bg-[#1b182a] border border-[#362b52] flex items-center justify-between gap-2 text-[11px]">
              <span className="text-[#9b8ec4] shrink-0">Editing</span>
              <span className="font-medium text-[#ede9fe] truncate" title={activeMetaPresetName}>
                {activeMetaPresetName}
              </span>
            </div>
          )}

          {/* Core Counts */}
          <div className="rounded-md bg-[#0f0f16] border border-[#242334] px-2.5 py-2 space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#9c9990]">Selected Pool</span>
              <span className="font-mono tabular-nums text-[#f5f3ec]">
                <span className="text-[#e0b455] font-semibold">{weightedCount}</span> weighted
                {notCount > 0 && (
                  <>
                    {' '}
                    · <span className="text-[#fda4af] font-semibold">{notCount}</span> not
                  </>
                )}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[#9c9990]">Gear Scope</span>
              <span className="font-mono tabular-nums text-[#dad7ce]">
                {scopedSlotCount} {scopedSlotCount === 1 ? 'slot' : 'slots'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[#9c9990] shrink-0">Defense Base</span>
              <span
                className="font-mono text-[11px] text-[#c4b5fd] truncate text-right"
                title={defSummary}
              >
                {defSummary}
              </span>
            </div>

            <div
              className="flex items-center justify-between gap-2 pt-1 border-t border-[#1e1e2b]"
              title={`Auto-Holistic — Armour: ${autoHolisticArmour === 'on' ? 'On' : 'Off'} · Weapon: ${WEAPON_LABEL[autoHolisticWeapon]}`}
            >
              <span className="text-[#9c9990] shrink-0">Auto-Holistic</span>
              <span className="font-mono text-[11px] text-[#dad7ce] whitespace-nowrap text-right">
                Def{' '}
                <span
                  className={
                    autoHolisticArmour === 'on'
                      ? 'text-[#34d399] font-semibold'
                      : 'text-[#7a7870]'
                  }
                >
                  {autoHolisticArmour === 'on' ? 'On' : 'Off'}
                </span>
                {' · '}Wpn{' '}
                <span
                  className={
                    autoHolisticWeapon !== 'off'
                      ? 'text-[#34d399] font-semibold'
                      : 'text-[#7a7870]'
                  }
                >
                  {WEAPON_LABEL[autoHolisticWeapon]}
                </span>
              </span>
            </div>
          </div>

          {/* Primary & Secondary Actions */}
          <div className="space-y-1.5">
            <button
              type="button"
              data-testid="meta-apply-active-slot-btn"
              onClick={() => onApplyToSlot(activeRareCategoryId)}
              disabled={totalSelected === 0 && autoHolisticArmour === 'off' && autoHolisticWeapon === 'off'}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold bg-[#c89b3c] text-[#0c0c10] hover:bg-[#ddb252] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-sm"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Apply to {activeRareCategoryLabel}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="meta-save-preset-btn"
                onClick={onOpenSaveMetaPreset}
                title="Save Meta-Preset"
                className="w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-medium bg-[#1d1930] border border-[#4c3a78] text-[#ddd6fe] hover:bg-[#282242] hover:border-[#7c5cc2] transition-colors cursor-pointer whitespace-nowrap min-w-0"
              >
                <BookmarkPlus className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Save Meta-Preset</span>
              </button>

              <button
                type="button"
                data-testid="meta-text-io-btn"
                onClick={onOpenTextExportImport}
                title="Export / Import Text (Excel TSV & AI Prompt)"
                className="w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-medium bg-[#171722] border border-[#323246] text-[#dad7ce] hover:bg-[#20202e] hover:border-[#c89b3c]/60 hover:text-[#f5f3ec] transition-colors cursor-pointer whitespace-nowrap min-w-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 shrink-0 text-[#c4b5fd]" />
                <span className="truncate">Export / Import</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* CARD 2: SLOT COVERAGE */}
      <section
        aria-label="Slot Coverage"
        data-testid="meta-slot-coverage-card"
        className="rounded-lg border border-[#272731] bg-[#131318] overflow-hidden"
      >
        <div className="px-3 py-2 bg-[#17171f] border-b border-[#24242f] flex items-center justify-between gap-2">
          <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#dad7ce]">
            Slot Coverage
          </h2>
          <span className="text-[10.5px] font-mono tabular-nums text-[#8f8c83]">
            {coveredSlots}/{slotCoverage.length} covered
          </span>
        </div>

        <div className="p-2.5">
          {slotCoverage.length === 0 ? (
            <p className="text-xs text-[#7a7870] text-center py-2">
              Enable gear slots in Build Gear Scope above.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-1.5 max-h-[360px] overflow-y-auto pr-0.5">
                {slotCoverage.map((slot) => {
                  const isZero = slot.matchedCount === 0;
                  const isActiveRare = slot.categoryId === activeRareCategoryId;
                  return (
                    <button
                      key={slot.categoryId}
                      type="button"
                      data-testid={`meta-coverage-slot-${slot.categoryId}`}
                      onClick={() => onApplyToSlot(slot.categoryId)}
                      title={`Click to switch to Rare / Craft (${slot.label}) and apply this Meta-Preset (${slot.weightedCount} weighted${
                        slot.notCount > 0 ? `, ${slot.notCount} NOT` : ''
                      })`}
                      className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded border text-left transition-colors cursor-pointer ${
                        isZero
                          ? 'bg-[#111116] border-[#29231a] text-[#8f7a55] hover:border-[#78591a] hover:text-[#fde68a]'
                          : isActiveRare
                            ? 'bg-[#1c1a27] border-[#6d48bd]/70 text-[#f5f3ec] hover:border-[#c89b3c]'
                            : 'bg-[#15151d] border-[#282936] text-[#dad7ce] hover:border-[#c89b3c] hover:bg-[#1c1b24]'
                      }`}
                    >
                      <span className="text-[11.5px] font-medium truncate">{slot.label}</span>
                      <span
                        className={`px-1.5 py-[1px] rounded text-[10px] font-mono tabular-nums font-semibold shrink-0 ${
                          isZero
                            ? 'bg-[#221b11] text-[#b58b46]'
                            : 'bg-[#262114] text-[#e0b455]'
                        }`}
                      >
                        {slot.matchedCount}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-[10.5px] text-[#7a7870] leading-snug">
                Click any slot to switch to Rare / Craft and apply your Meta-Preset in 1 click.
              </p>
            </>
          )}
        </div>
      </section>
    </div>
  );
};
