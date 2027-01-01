import React, { useMemo, useState } from 'react';
import { Ban, ChevronDown, ChevronRight, Trash2, X } from 'lucide-react';
import { SelectedMetaModConfig } from '../types/poe2';
import { AggregatedMetaModEntry } from '../utils/metaPresetEngine';

interface MetaSelectedModsStripProps {
  selectedMods: SelectedMetaModConfig[];
  byPoolKey: Map<string, AggregatedMetaModEntry>;
  onMultiplierChange: (poolKey: string, rawValue: string) => void;
  onToggleNotMode: (poolKey: string) => void;
  onRemove: (poolKey: string) => void;
  onClearAll: () => void;
}

const SECTION_STYLE: Record<
  SelectedMetaModConfig['section'],
  { label: string; colorClass: string }
> = {
  pseudo: { label: 'PSEUDO', colorClass: 'text-[#93c5fd]' },
  base: { label: 'BASE', colorClass: 'text-[#60a5fa]' },
  desecrated: { label: 'DES', colorClass: 'text-[#c084fc]' },
  otherworldly: { label: 'OTH', colorClass: 'text-[#a5b4fc]' },
  genesis: { label: 'GEN', colorClass: 'text-[#6ee7b7]' },
  essence: { label: 'ESS', colorClass: 'text-[#22d3ee]' },
  corrupted: { label: 'VAAL', colorClass: 'text-[#f87171]' },
};

export const MetaSelectedModsStrip: React.FC<MetaSelectedModsStripProps> = ({
  selectedMods,
  byPoolKey,
  onMultiplierChange,
  onToggleNotMode,
  onRemove,
  onClearAll,
}) => {
  // Starts collapsed by default and NEVER auto-expands when selecting mods
  const [isExpanded, setIsExpanded] = useState(false);

  const { weightedCount, notCount, inlineSummary } = useMemo(() => {
    let weighted = 0;
    let not = 0;
    const counts: Record<SelectedMetaModConfig['section'], number> = {
      pseudo: 0,
      base: 0,
      desecrated: 0,
      otherworldly: 0,
      genesis: 0,
      essence: 0,
      corrupted: 0,
    };
    for (const sel of selectedMods) {
      if (sel.mode === 'not') not += 1;
      else weighted += 1;
      counts[sel.section] += 1;
    }
    const parts: string[] = [];
    if (counts.pseudo > 0) parts.push(`${counts.pseudo} PSEUDO`);
    if (counts.base > 0) parts.push(`${counts.base} BASE`);
    if (counts.desecrated > 0) parts.push(`${counts.desecrated} DES`);
    if (counts.otherworldly > 0) parts.push(`${counts.otherworldly} OTH`);
    if (counts.genesis > 0) parts.push(`${counts.genesis} GEN`);
    if (counts.essence > 0) parts.push(`${counts.essence} ESS`);
    if (counts.corrupted > 0) parts.push(`${counts.corrupted} VAAL`);
    return { weightedCount: weighted, notCount: not, inlineSummary: parts.join(' · ') };
  }, [selectedMods]);

  return (
    <section
      aria-label="Selected Pool Mods Summary"
      data-testid="meta-selected-mods-section"
      className="rounded-lg border border-[#272731] bg-[#131318] overflow-hidden"
    >
      {/* Constant-height h-10 header bar (zero vertical layout shift) */}
      <div className="h-10 px-3 flex items-center justify-between gap-2 bg-[#15151c]">
        <button
          type="button"
          data-testid="meta-selected-mods-toggle"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          className="flex items-center gap-2 min-w-0 flex-1 h-full text-left cursor-pointer group focus:outline-none"
        >
          {isExpanded ? (
            <ChevronDown className="w-4 h-4 text-[#a78bfa] shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-[#a78bfa] shrink-0" />
          )}

          <h2 className="text-sm font-semibold text-[#ecebe6] group-hover:text-[#ede9fe] transition-colors whitespace-nowrap shrink-0">
            Selected Pool Mods ({selectedMods.length})
          </h2>

          {selectedMods.length === 0 ? (
            <span className="text-xs text-[#7c7971] truncate">
              Click any mod below to add to your build pool
            </span>
          ) : (
            <div className="flex items-center gap-2 min-w-0 overflow-hidden">
              <span className="font-mono text-[11px] text-[#a8a49a] whitespace-nowrap truncate">
                {weightedCount} weighted
                {inlineSummary ? ` · ${inlineSummary}` : ''}
              </span>
              {notCount > 0 && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#f43f5e]/18 border border-[#f43f5e]/60 text-[#fda4af] whitespace-nowrap shrink-0">
                  <Ban className="w-2.5 h-2.5 shrink-0" />
                  {notCount} NOT
                </span>
              )}
              <span className="text-[11px] text-[#6d6a63] hidden sm:inline whitespace-nowrap shrink-0">
                · {isExpanded ? 'Click to collapse' : 'Click to expand'}
              </span>
            </div>
          )}
        </button>

        {selectedMods.length > 0 && (
          <button
            type="button"
            data-testid="meta-selected-mods-clear-all"
            onClick={(e) => {
              e.stopPropagation();
              onClearAll();
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-[#9c9990] hover:text-[#f87171] hover:bg-[#24161a] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>Clear All</span>
          </button>
        )}
      </div>

      {isExpanded && (
        <div data-testid="meta-selected-mods-body" className="p-3 border-t border-[#24242f]">
          {selectedMods.length === 0 ? (
            <p className="text-xs text-[#85827a] py-0.5">
              Select mods below to define your reusable build mod pool, then Apply to any Rare / Craft slot in 1 click.
            </p>
          ) : (
            <div className="grid grid-cols-1 2xl:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
              {selectedMods.map((sel) => {
                const entry = byPoolKey.get(sel.poolKey);
                const isNot = sel.mode === 'not';
                const style = SECTION_STYLE[sel.section];
                const displayVal =
                  sel.rawMultiplier !== undefined
                    ? sel.rawMultiplier
                    : Number.isInteger(sel.multiplier)
                      ? sel.multiplier.toFixed(1)
                      : String(sel.multiplier);

                return (
                  <div
                    key={sel.poolKey}
                    className={`flex flex-wrap items-center gap-x-1.5 gap-y-1 px-2.5 py-1.5 rounded border text-xs ${
                      isNot
                        ? 'bg-[#211318] border-[#7f1d2d]/80'
                        : 'bg-[#1a1a22] border-[#282834]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-[130px] flex-1">
                      <span className={`font-mono text-[10px] font-semibold shrink-0 ${style.colorClass}`}>
                        {style.label}
                      </span>
                      <span
                        className={`truncate flex-1 ${isNot ? 'text-[#fecdd3]' : 'text-[#e6e4dc]'}`}
                        title={sel.text}
                      >
                        {sel.text}
                      </span>
                      {entry && (
                        <span className="text-[10px] font-mono text-[#7a7870] shrink-0">
                          {entry.slotCount}s
                        </span>
                      )}
                      {!entry && (
                        <span
                          className="text-[10px] font-mono text-[#f59e0b]/80 shrink-0"
                          title="Not present in current Build Gear Scope / Defense Base selection"
                        >
                          out of scope
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                      <div
                        className={`flex items-center gap-0.5 shrink-0 transition-opacity ${
                          isNot ? 'opacity-45' : ''
                        }`}
                      >
                        <span className="text-[10px] text-[#7a7870] font-mono">×</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label={`Selected pool multiplier for ${sel.text}`}
                          value={displayVal}
                          onChange={(e) => onMultiplierChange(sel.poolKey, e.target.value)}
                          className="w-12 px-1 py-0.5 text-right text-[11px] font-mono tabular-nums rounded bg-[#101015] border border-[#2f2f3c] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleNotMode(sel.poolKey)}
                        aria-pressed={isNot}
                        aria-label={`Toggle NOT exclusion for ${sel.text}`}
                        className={`w-[54px] shrink-0 inline-flex items-center justify-center gap-1 px-1.5 py-0.5 rounded font-mono text-[10px] border transition-colors cursor-pointer whitespace-nowrap ${
                          isNot
                            ? 'bg-[#f43f5e]/20 border-[#f43f5e] text-[#fda4af] font-semibold'
                            : 'bg-[#101015] border-[#2f2f3c] text-[#85827a] hover:text-[#fda4af] hover:border-[#7f1d2d]'
                        }`}
                      >
                        <Ban className="w-2.5 h-2.5 shrink-0" />
                        <span>NOT</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onRemove(sel.poolKey)}
                        aria-label={`Remove ${sel.text} from Meta-Preset`}
                        className="text-[#7a7870] hover:text-[#f87171] transition-colors cursor-pointer p-0.5 shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
