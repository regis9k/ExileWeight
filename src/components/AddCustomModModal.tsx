import React, { useMemo, useState } from 'react';
import { Check, Plus, Search, Sparkles, X } from 'lucide-react';
import { CustomEssenceMod, ItemCategoryMeta, TradeStatEntry } from '../types/poe2';
import { parseLocaleDecimal } from '../utils/numberInput';
import { calculateFinalWeight, formatNumberCompact } from '../utils/weightCalculator';

interface AddCustomModModalProps {
  isOpen: boolean;
  category: ItemCategoryMeta;
  tradeStats: TradeStatEntry[];
  onClose: () => void;
  onAddCustomMod: (mod: CustomEssenceMod) => void;
}

const POOL_BADGE_STYLES: Record<string, string> = {
  explicit: 'bg-[#1a2233] text-[#93c5fd] border-[#2b3b57]',
  desecrated: 'bg-[#2a1a3d] text-[#d8b4fe] border-[#513178]',
  implicit: 'bg-[#33161d] text-[#fca5a5] border-[#6e2836]',
  enchant: 'bg-[#132924] text-[#6ee7b7] border-[#215247]',
  fractured: 'bg-[#2d2414] text-[#fcd34d] border-[#5c4821]',
  pseudo: 'bg-[#23232e] text-[#b7b4aa] border-[#383847]',
};

export const AddCustomModModal: React.FC<AddCustomModModalProps> = ({
  isOpen,
  category,
  tradeStats,
  onClose,
  onAddCustomMod,
}) => {
  const [query, setQuery] = useState('');
  const [poolFilter, setPoolFilter] = useState<'all' | 'explicit' | 'desecrated' | 'implicit'>('explicit');
  const [selectedStat, setSelectedStat] = useState<TradeStatEntry | null>(null);
  const [affixType, setAffixType] = useState<'prefix' | 'suffix'>('prefix');
  const [isRangeMode, setIsRangeMode] = useState(false);
  const [maxRollInput, setMaxRollInput] = useState('');
  const [rangeMinInput, setRangeMinInput] = useState('');
  const [rangeMaxInput, setRangeMaxInput] = useState('');
  const [customLabel, setCustomLabel] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const filteredStats = useMemo(() => {
    const tokens = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    const results: TradeStatEntry[] = [];
    for (const stat of tradeStats) {
      if (poolFilter !== 'all' && stat.type !== poolFilter) continue;
      if (poolFilter === 'all' && stat.type === 'pseudo' && tokens.length === 0) continue;

      if (tokens.length > 0) {
        const hay = `${stat.text} ${stat.id} ${(stat.aliases ?? []).join(' ')}`.toLowerCase();
        let allMatch = true;
        for (const tok of tokens) {
          if (!hay.includes(tok)) {
            allMatch = false;
            break;
          }
        }
        if (!allMatch) continue;
      }

      results.push(stat);
      if (results.length >= 80) break;
    }

    // Prioritize (Local) entries slightly on weapons/armour when searching
    if (category.isWeapon || category.group === 'armour' || category.group === 'offhand') {
      results.sort((a, b) => {
        const aLocal = /\(local\)/i.test(a.text) ? 0 : 1;
        const bLocal = /\(local\)/i.test(b.text) ? 0 : 1;
        if (aLocal !== bLocal) return aLocal - bLocal;
        return a.text.length - b.text.length;
      });
    }

    return results.slice(0, 60);
  }, [tradeStats, query, poolFilter, category.isWeapon, category.group]);

  if (!isOpen) return null;

  const handleSelectStat = (stat: TradeStatEntry) => {
    setSelectedStat(stat);
    setFormError(null);
    const looksLikeRange = /#\s+to\s+#/i.test(stat.text);
    setIsRangeMode(looksLikeRange);
    if (looksLikeRange) {
      setMaxRollInput('');
    } else {
      setRangeMinInput('');
      setRangeMaxInput('');
    }
  };

  const computedVMax = (() => {
    if (isRangeMode) {
      const a = parseLocaleDecimal(rangeMinInput);
      const b = parseLocaleDecimal(rangeMaxInput);
      if (a !== null && b !== null && a > 0 && b > 0) {
        return Math.round(((a + b) / 2) * 100) / 100;
      }
      return 0;
    }
    const v = parseLocaleDecimal(maxRollInput);
    return v !== null && v > 0 ? Math.round(v * 100) / 100 : 0;
  })();

  const previewWeight = computedVMax > 0 ? calculateFinalWeight(computedVMax, 1.0) : 0;

  const handleResetAndClose = () => {
    setQuery('');
    setSelectedStat(null);
    setMaxRollInput('');
    setRangeMinInput('');
    setRangeMaxInput('');
    setCustomLabel('');
    setFormError(null);
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStat) {
      setFormError('Select a PoE 2 Trade stat from the list first.');
      return;
    }
    if (computedVMax <= 0) {
      setFormError(
        isRangeMode
          ? 'Enter positive numbers for both Min-end and Max-end values (e.g. 29 and 49).'
          : 'Enter a positive Max Roll (Vmax) value (e.g. 20 or 2).'
      );
      return;
    }

    const newCustomMod: CustomEssenceMod = {
      id: `custom::${category.id}::${affixType}::${selectedStat.id}::${Date.now()}`,
      categoryId: category.id,
      tradeStatId: selectedStat.id,
      tradeStatText: selectedStat.text,
      affixType,
      isRangeMod: isRangeMode,
      maxRoll: computedVMax,
      rangeMin: isRangeMode ? (parseLocaleDecimal(rangeMinInput) ?? undefined) : undefined,
      rangeMax: isRangeMode ? (parseLocaleDecimal(rangeMaxInput) ?? undefined) : undefined,
      label: customLabel.trim() || 'Essence / Custom',
      createdAt: new Date().toISOString(),
    };

    onAddCustomMod(newCustomMod);
    handleResetAndClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-custom-mod-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-xl border border-[#2d2d39] bg-[#131318] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#24242f]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-4 h-4 text-[#22d3ee] shrink-0" />
            <div className="min-w-0">
              <h2
                id="add-custom-mod-title"
                className="font-display text-sm font-semibold text-[#f0e6cc] truncate"
              >
                Add Essence / Custom Mod — {category.label}
              </h2>
              <p className="text-[11px] text-[#9c9990]">
                Search {tradeStats.length.toLocaleString()} loaded PoE 2 Trade stats and save with exact PoE2DB roll caps
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Close Add Essence or Custom Mod modal"
            className="p-1.5 rounded text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#1f1f28] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Stat Picker */}
        <div className="p-4 border-b border-[#22222c] space-y-2.5 bg-[#101016]">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-[#7a7870] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search PoE 2 Trade stats"
                placeholder="Search e.g. extra fire, attack skills, onslaught, socketed augment..."
                className="w-full pl-8 pr-8 py-2 text-xs rounded bg-[#0c0c10] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#66645e] focus:border-[#22d3ee] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear Trade stat search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#7a7870] hover:text-[#ecebe6] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1">
              {(['explicit', 'desecrated', 'implicit', 'all'] as const).map((pool) => (
                <button
                  key={pool}
                  type="button"
                  onClick={() => setPoolFilter(pool)}
                  className={`px-2 py-1.5 rounded text-[11px] font-mono border transition-colors cursor-pointer capitalize ${
                    poolFilter === pool
                      ? 'bg-[#0f2d36] border-[#22d3ee]/70 text-[#67e8f9] font-semibold'
                      : 'bg-[#0c0c10] border-[#262632] text-[#9c9990] hover:text-[#ecebe6]'
                  }`}
                >
                  {pool}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-48 overflow-y-auto rounded border border-[#22222c] bg-[#0c0c10] divide-y divide-[#1a1a22]">
            {filteredStats.length === 0 ? (
              <p className="px-3 py-5 text-center text-xs text-[#7a7870]">
                No matching Trade stats found. Try fewer keywords or switch pool filter to &ldquo;All&rdquo;.
              </p>
            ) : (
              filteredStats.map((stat) => {
                const isSelected = selectedStat?.id === stat.id;
                const badgeCls =
                  POOL_BADGE_STYLES[stat.type] ?? 'bg-[#23232e] text-[#b7b4aa] border-[#383847]';
                return (
                  <button
                    key={stat.id}
                    type="button"
                    onClick={() => handleSelectStat(stat)}
                    className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#0f2d36]/75 text-[#f0f9fb]'
                        : 'text-[#d4d1c8] hover:bg-[#16161f]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono uppercase border shrink-0 ${badgeCls}`}
                      >
                        {stat.type}
                      </span>
                      <span className="truncate">{stat.text}</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono text-[10px] text-[#7a7870] hidden sm:inline">
                        {stat.id}
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#22d3ee]" />}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Configuration Form */}
        <form onSubmit={handleSubmit} className="p-4 space-y-4 overflow-y-auto">
          {selectedStat ? (
            <div className="rounded-md bg-[#0f1a20] border border-[#1d4554] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#e2f5f9]">{selectedStat.text}</div>
                <div className="text-[10px] font-mono text-[#7aa2b0]">{selectedStat.id}</div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStat(null)}
                className="text-[11px] text-[#89adb8] hover:text-[#e2f5f9] cursor-pointer"
              >
                Change
              </button>
            </div>
          ) : (
            <p className="text-xs text-[#9c9990]">
              Pick a Trade stat above to configure its Prefix/Suffix slot and exact Max Roll (<code className="font-mono">Vmax</code>).
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            {/* Slot: Prefix or Suffix */}
            <div className="sm:col-span-4">
              <span className="block text-xs text-[#b7b4aa] mb-1">Affix Slot</span>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => setAffixType('prefix')}
                  aria-pressed={affixType === 'prefix'}
                  className={`py-2 rounded text-xs font-medium border transition-colors cursor-pointer ${
                    affixType === 'prefix'
                      ? 'bg-[#17253d] border-[#60a5fa] text-[#bfdbfe]'
                      : 'bg-[#0e0e13] border-[#262632] text-[#9c9990] hover:text-[#ecebe6]'
                  }`}
                >
                  Prefix
                </button>
                <button
                  type="button"
                  onClick={() => setAffixType('suffix')}
                  aria-pressed={affixType === 'suffix'}
                  className={`py-2 rounded text-xs font-medium border transition-colors cursor-pointer ${
                    affixType === 'suffix'
                      ? 'bg-[#102a22] border-[#34d399] text-[#a7f3d0]'
                      : 'bg-[#0e0e13] border-[#262632] text-[#9c9990] hover:text-[#ecebe6]'
                  }`}
                >
                  Suffix
                </button>
              </div>
            </div>

            {/* Roll Mode + Max Roll Inputs */}
            <div className="sm:col-span-8">
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor={isRangeMode ? 'custom-range-min' : 'custom-max-roll'}
                  className="text-xs text-[#b7b4aa]"
                >
                  {isRangeMode ? 'Tier 1 Max Range (Min-end & Max-end)' : 'Exact Max Roll (Vmax)'}
                </label>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[#9c9990] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isRangeMode}
                    onChange={(e) => setIsRangeMode(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#22d3ee] rounded"
                  />
                  <span>Range mod (# to #)</span>
                </label>
              </div>

              {isRangeMode ? (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    id="custom-range-min"
                    type="number"
                    step="any"
                    min="0"
                    value={rangeMinInput}
                    onChange={(e) => {
                      setRangeMinInput(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="Low-end max (e.g. 29)"
                    className="w-full px-3 py-2 text-xs font-mono rounded bg-[#0c0c10] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5e5c56] focus:border-[#22d3ee] focus:outline-none"
                  />
                  <input
                    id="custom-range-max"
                    type="number"
                    step="any"
                    min="0"
                    value={rangeMaxInput}
                    onChange={(e) => {
                      setRangeMaxInput(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="High-end max (e.g. 49)"
                    className="w-full px-3 py-2 text-xs font-mono rounded bg-[#0c0c10] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5e5c56] focus:border-[#22d3ee] focus:outline-none"
                  />
                </div>
              ) : (
                <input
                  id="custom-max-roll"
                  type="number"
                  step="any"
                  min="0"
                  value={maxRollInput}
                  onChange={(e) => {
                    setMaxRollInput(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="e.g. 20 (for 15–20% Extra Fire) or 2 (for +2 Attack Skills)"
                  className="w-full px-3 py-2 text-xs font-mono rounded bg-[#0c0c10] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5e5c56] focus:border-[#22d3ee] focus:outline-none"
                />
              )}
            </div>
          </div>

          {/* Optional label + Live Weight Preview */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-7">
              <label htmlFor="custom-mod-label" className="block text-xs text-[#b7b4aa] mb-1">
                Source Note (optional)
              </label>
              <input
                id="custom-mod-label"
                type="text"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                placeholder="e.g. Perfect Essence of Battle"
                className="w-full px-3 py-2 text-xs rounded bg-[#0c0c10] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5e5c56] focus:border-[#22d3ee] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-5 rounded bg-[#0e0e13] border border-[#24242f] px-3 py-2 flex items-center justify-between text-xs font-mono">
              <span className="text-[#9c9990]">
                V<sub>max</sub> = {computedVMax > 0 ? formatNumberCompact(computedVMax) : '—'}
              </span>
              <span className="text-[#e0b455] font-semibold">
                w = {previewWeight > 0 ? previewWeight.toFixed(3) : '—'}
              </span>
            </div>
          </div>

          {formError && (
            <p className="text-xs text-[#fca5a5] bg-[#2a1414] border border-[#6e2b2b] rounded px-3 py-2">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={handleResetAndClose}
              className="px-3.5 py-2 rounded-md text-xs text-[#b7b4aa] bg-[#1a1a22] border border-[#2c2c38] hover:text-[#ecebe6] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold bg-[#22d3ee] text-[#081317] hover:bg-[#38dff8] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save to {category.label}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
