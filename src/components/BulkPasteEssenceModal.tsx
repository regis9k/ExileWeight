import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { CustomEssenceMod, ItemCategoryMeta, TradeStatEntry } from '../types/poe2';
import {
  BulkAffixMode,
  ParsedBulkModCandidate,
  bulkCandidateToCustomMod,
  parseBulkEssenceTable,
} from '../utils/bulkModParser';
import { parseLocaleDecimal } from '../utils/numberInput';
import { calculateFinalWeight, formatNumberCompact } from '../utils/weightCalculator';

interface BulkPasteEssenceModalProps {
  isOpen: boolean;
  category: ItemCategoryMeta;
  tradeStats: TradeStatEntry[];
  onClose: () => void;
  onImportCustomMods: (mods: CustomEssenceMod[]) => void;
}

interface EditableRow extends ParsedBulkModCandidate {
  selected: boolean;
  vMaxInput: string;
}

const SAMPLE_PLACEHOLDER = `Paste copied Essence / Perfect Essence rows directly from PoE2DB or Craft of Exile, e.g.:

Prefix
Perfect Essence of Flames\t1\tGain (15-20)% of Damage as Extra Fire Damage\tAttack Elemental Fire
Perfect Essence of Abrasion\t1\tAdds (29-42) to (52-74) Physical Damage\tAttack Physical Damage
Suffix
Perfect Essence of Battle\t1\t+2 to Level of all Attack Skills\tAttack Gem
Greater Essence of Haste\t1\t(16-20)% increased Attack Speed\tAttack Speed`;

export const BulkPasteEssenceModal: React.FC<BulkPasteEssenceModalProps> = ({
  isOpen,
  category,
  tradeStats,
  onClose,
  onImportCustomMods,
}) => {
  const [rawText, setRawText] = useState('');
  const [affixMode, setAffixMode] = useState<BulkAffixMode>('auto_prefix');
  const [defaultNote, setDefaultNote] = useState('Essence');
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [pickingStatKey, setPickingStatKey] = useState<string | null>(null);
  const [statPickerQuery, setStatPickerQuery] = useState('');

  // Re-parse whenever pasted text or affix mode changes
  useEffect(() => {
    if (!isOpen) return;
    const parsed = parseBulkEssenceTable({
      rawText,
      affixMode,
      category,
      tradeStats,
      defaultNote: defaultNote.trim() || 'Essence / Custom',
    });
    setRows(
      parsed.map((item) => ({
        ...item,
        selected: Boolean(item.matchedStatId),
        vMaxInput: String(item.vMax),
      }))
    );
    setPickingStatKey(null);
  }, [rawText, affixMode, category, tradeStats, defaultNote, isOpen]);

  const pickerResults = useMemo(() => {
    if (!pickingStatKey) return [];
    const tokens = statPickerQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const out: TradeStatEntry[] = [];
    for (const s of tradeStats) {
      if (s.type !== 'explicit' && s.type !== 'desecrated' && s.type !== 'implicit') continue;
      if (tokens.length > 0) {
        const hay = `${s.text} ${s.id}`.toLowerCase();
        if (!tokens.every((t) => hay.includes(t))) continue;
      }
      out.push(s);
      if (out.length >= 40) break;
    }
    return out;
  }, [pickingStatKey, statPickerQuery, tradeStats]);

  if (!isOpen) return null;

  const readyToImportRows = rows.filter((r) => {
    const num = parseLocaleDecimal(r.vMaxInput);
    return r.selected && Boolean(r.matchedStatId) && num !== null && num > 0;
  });

  const matchedCount = rows.filter((r) => Boolean(r.matchedStatId)).length;
  const unmatchedCount = rows.length - matchedCount;

  const handleToggleRow = (key: string) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, selected: !r.selected } : r)));
  };

  const handleToggleAffix = (key: string) => {
    setRows((prev) =>
      prev.map((r) =>
        r.key === key ? { ...r, affixType: r.affixType === 'prefix' ? 'suffix' : 'prefix' } : r
      )
    );
  };

  const handleVmaxInputChange = (key: string, val: string) => {
    const parsed = parseLocaleDecimal(val);
    setRows((prev) =>
      prev.map((r) =>
        r.key === key
          ? {
              ...r,
              vMaxInput: val,
              vMax: parsed !== null && parsed > 0 ? parsed : r.vMax,
              // If user manually edits Vmax on a range mod, switch to direct Vmax override
              isRangeMod: false,
              rangeMin: undefined,
              rangeMax: undefined,
            }
          : r
      )
    );
  };

  const handleAssignStat = (key: string, stat: TradeStatEntry) => {
    setRows((prev) =>
      prev.map((r) =>
        r.key === key
          ? {
              ...r,
              matchedStatId: stat.id,
              matchedStatText: stat.text,
              templateText: stat.text.replace(/\s*\(local\)\s*$/i, '').trim(),
              selected: true,
            }
          : r
      )
    );
    setPickingStatKey(null);
    setStatPickerQuery('');
  };

  const handleImport = () => {
    const modsToImport: CustomEssenceMod[] = [];
    readyToImportRows.forEach((row, idx) => {
      const numericVmax = parseLocaleDecimal(row.vMaxInput) ?? row.vMax;
      const custom = bulkCandidateToCustomMod(
        {
          ...row,
          vMax: numericVmax,
        },
        category.id,
        idx
      );
      if (custom) {
        modsToImport.push(custom);
      }
    });
    if (modsToImport.length === 0) return;
    onImportCustomMods(modsToImport);
    setRawText('');
    setRows([]);
    setPickingStatKey(null);
    onClose();
  };

  const handleClose = () => {
    setPickingStatKey(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-paste-essence-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl border border-[#2d2d39] bg-[#131318] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#24242f]">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClipboardPaste className="w-4 h-4 text-[#22d3ee] shrink-0" />
            <div className="min-w-0">
              <h2
                id="bulk-paste-essence-title"
                className="font-display text-sm font-semibold text-[#f0e6cc] truncate"
              >
                Bulk Paste Essence Table (PoE2DB / Craft of Exile) — {category.label}
              </h2>
              <p className="text-[11px] text-[#9c9990]">
                Copy-paste an Essence table directly from PoE2DB or Craft of Exile to extract rolls &amp; auto-match Trade stat IDs
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close Bulk Paste Essence modal"
            className="p-1.5 rounded text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#1f1f28] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          {/* Controls row */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-7">
              <span className="block text-xs text-[#b7b4aa] mb-1">
                Affix Slot Detection
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                {(
                  [
                    { id: 'auto_prefix', label: 'Auto (Pre)' },
                    { id: 'auto_suffix', label: 'Auto (Suf)' },
                    { id: 'force_prefix', label: 'All Prefix' },
                    { id: 'force_suffix', label: 'All Suffix' },
                  ] as Array<{ id: BulkAffixMode; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAffixMode(opt.id)}
                    aria-pressed={affixMode === opt.id}
                    className={`px-2 py-1.5 rounded text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                      affixMode === opt.id
                        ? 'bg-[#0f2d36] border-[#22d3ee]/70 text-[#67e8f9] font-semibold'
                        : 'bg-[#0e0e13] border-[#262632] text-[#9c9990] hover:text-[#ecebe6]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-5">
              <label htmlFor="bulk-default-note" className="block text-xs text-[#b7b4aa] mb-1">
                Default Source Label
              </label>
              <input
                id="bulk-default-note"
                type="text"
                value={defaultNote}
                onChange={(e) => setDefaultNote(e.target.value)}
                placeholder="e.g. Perfect Essence"
                className="w-full px-2.5 py-1.5 text-xs rounded bg-[#0c0c10] border border-[#2d2d39] text-[#ecebe6] focus:border-[#22d3ee] focus:outline-none"
              />
            </div>
          </div>

          {/* Paste Textarea */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="bulk-paste-textarea" className="text-xs text-[#b7b4aa]">
                Paste Essence / Mod Table Text
              </label>
              {rawText.trim() && (
                <button
                  type="button"
                  onClick={() => setRawText('')}
                  className="text-[11px] text-[#9c9990] hover:text-[#f87171] cursor-pointer"
                >
                  Clear text
                </button>
              )}
            </div>
            <textarea
              id="bulk-paste-textarea"
              rows={5}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={SAMPLE_PLACEHOLDER}
              className="w-full p-2.5 text-xs font-mono rounded bg-[#0c0c10] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#555450] focus:border-[#22d3ee] focus:outline-none"
            />
          </div>

          {/* Live Preview Table */}
          {rows.length > 0 ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-[#ecebe6]">
                    Parsed Preview ({rows.length} {rows.length === 1 ? 'mod' : 'mods'})
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#34d399]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {matchedCount} matched
                  </span>
                  {unmatchedCount > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#fbbf24]">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {unmatchedCount} needs stat ID
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setRows((prev) =>
                        prev.map((r) => ({ ...r, selected: Boolean(r.matchedStatId) }))
                      )
                    }
                    className="text-[#67e8f9] hover:underline cursor-pointer"
                  >
                    Select all matched
                  </button>
                  <span className="text-[#4a4954]">·</span>
                  <button
                    type="button"
                    onClick={() => setRows((prev) => prev.map((r) => ({ ...r, selected: false })))}
                    className="text-[#9c9990] hover:text-[#ecebe6] cursor-pointer"
                  >
                    Unselect all
                  </button>
                </div>
              </div>

              <div className="rounded-lg border border-[#24242f] bg-[#0e0e13] divide-y divide-[#1d1d26] max-h-72 overflow-y-auto">
                {rows.map((row) => {
                  const numVmax = parseLocaleDecimal(row.vMaxInput);
                  const weight =
                    numVmax !== null && numVmax > 0
                      ? calculateFinalWeight(numVmax, 1.0)
                      : 0;
                  const isPicking = pickingStatKey === row.key;

                  return (
                    <div key={row.key} className="px-3 py-2 space-y-1.5">
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={row.selected}
                          disabled={!row.matchedStatId}
                          onChange={() => handleToggleRow(row.key)}
                          aria-label={`Include ${row.templateText}`}
                          className="h-4 w-4 accent-[#22d3ee] rounded shrink-0 cursor-pointer disabled:opacity-40"
                        />

                        {/* Prefix / Suffix quick toggle */}
                        <button
                          type="button"
                          onClick={() => handleToggleAffix(row.key)}
                          title="Click to toggle Prefix / Suffix"
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold border shrink-0 cursor-pointer transition-colors ${
                            row.affixType === 'prefix'
                              ? 'bg-[#17253d] border-[#2d4a7a] text-[#93c5fd]'
                              : 'bg-[#102a22] border-[#1f5946] text-[#6ee7b7]'
                          }`}
                        >
                          {row.affixType === 'prefix' ? 'PRE' : 'SUF'}
                        </button>

                        {/* Mod text & Trade stat status */}
                        <div className="flex-1 min-w-0">
                          <div className="text-xs text-[#ecebe6] truncate" title={row.rawLine}>
                            {row.templateText}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            {row.matchedStatId ? (
                              <span
                                title={`Matched Trade stat: ${row.matchedStatText}`}
                                className="text-[10px] font-mono text-[#34d399] truncate max-w-[260px]"
                              >
                                {row.matchedStatId}
                              </span>
                            ) : (
                              <span className="text-[10px] font-mono text-[#fbbf24]">
                                Unmatched stat
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                if (isPicking) {
                                  setPickingStatKey(null);
                                } else {
                                  setPickingStatKey(row.key);
                                  setStatPickerQuery(
                                    row.templateText.replace(/[#%+]/g, '').trim().slice(0, 32)
                                  );
                                }
                              }}
                              className="text-[10px] text-[#67e8f9] hover:underline cursor-pointer"
                            >
                              {row.matchedStatId ? 'Change' : 'Pick Stat ID'}
                            </button>
                            {row.isRangeMod && row.rangeMin && row.rangeMax && (
                              <span className="text-[10px] font-mono text-[#8f8c83]">
                                ({formatNumberCompact(row.rangeMin)} to {formatNumberCompact(row.rangeMax)} avg)
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Editable Vmax + live Weight */}
                        <div className="flex items-center gap-2 shrink-0">
                          <label className="inline-flex items-center gap-1 text-[11px] font-mono text-[#9c9990]">
                            <span>Vmax</span>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              aria-label={`Vmax for ${row.templateText}`}
                              value={row.vMaxInput}
                              onChange={(e) => handleVmaxInputChange(row.key, e.target.value)}
                              className="w-16 px-1.5 py-0.5 text-right text-xs font-mono tabular-nums rounded bg-[#14141b] border border-[#2e2e3c] text-[#ecebe6] focus:border-[#22d3ee] focus:outline-none"
                            />
                          </label>
                          <span className="w-[62px] text-right text-[11px] font-mono tabular-nums text-[#e0b455]">
                            {weight > 0 ? `w=${weight.toFixed(3)}` : '—'}
                          </span>
                        </div>
                      </div>

                      {/* Inline Trade stat picker when user clicks Pick / Change */}
                      {isPicking && (
                        <div className="ml-6 p-2 rounded bg-[#13131b] border border-[#2a3b45] space-y-1.5">
                          <div className="relative">
                            <Search className="w-3 h-3 text-[#7a7870] absolute left-2 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              autoFocus
                              value={statPickerQuery}
                              onChange={(e) => setStatPickerQuery(e.target.value)}
                              placeholder="Search Trade stats..."
                              className="w-full pl-7 pr-2 py-1 text-xs rounded bg-[#0c0c10] border border-[#2d2d39] text-[#ecebe6] focus:border-[#22d3ee] focus:outline-none"
                            />
                          </div>
                          <div className="max-h-32 overflow-y-auto divide-y divide-[#1e1e29]">
                            {pickerResults.length === 0 ? (
                              <p className="py-2 text-center text-[11px] text-[#7a7870]">
                                No matching stats.
                              </p>
                            ) : (
                              pickerResults.map((st) => (
                                <button
                                  key={st.id}
                                  type="button"
                                  onClick={() => handleAssignStat(row.key, st)}
                                  className="w-full text-left px-2 py-1 text-[11px] hover:bg-[#1a2832] flex items-center justify-between gap-2 cursor-pointer"
                                >
                                  <span className="text-[#ecebe6] truncate">{st.text}</span>
                                  <span className="font-mono text-[10px] text-[#7f7c73] shrink-0">
                                    {st.id}
                                  </span>
                                </button>
                              ))
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : rawText.trim().length > 0 ? (
            <div className="rounded-md bg-[#261f0e] border border-[#78591a] p-3 text-xs text-[#fde68a] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#f59e0b]" />
              <span>
                No mod lines with recognizable rolls or Trade stats were detected yet. Paste lines containing mod text like{' '}
                <code className="font-mono">Gain (15-20)% of Damage as Extra Fire Damage</code> or{' '}
                <code className="font-mono">+2 to Level of all Attack Skills</code>.
              </span>
            </div>
          ) : (
            <div className="rounded-md bg-[#0e1519] border border-[#1d3944] px-3.5 py-2.5 text-xs text-[#89adb8] flex items-start gap-2">
              <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-[#22d3ee]" />
              <span>
                Tip: Include <code className="font-mono text-[#67e8f9]">Prefix</code> /{' '}
                <code className="font-mono text-[#67e8f9]">Suffix</code> headers in your copy selection to auto-assign slots, or toggle any row&apos;s{' '}
                <code className="font-mono text-[#93c5fd]">PRE</code> /{' '}
                <code className="font-mono text-[#6ee7b7]">SUF</code> badge in the preview below. Duplicate tiers automatically keep the highest roll.
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#24242f] bg-[#101016] flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-[#9c9990]">
            Saved persistently to browser storage &amp; included in Backup <code className="font-mono">.json</code>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="px-3.5 py-2 rounded-md text-xs text-[#b7b4aa] bg-[#1a1a22] border border-[#2c2c38] hover:text-[#ecebe6] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={readyToImportRows.length === 0}
              onClick={handleImport}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold bg-[#22d3ee] text-[#081317] hover:bg-[#38dff8] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                Import {readyToImportRows.length}{' '}
                {readyToImportRows.length === 1 ? 'Mod' : 'Mods'} to {category.label}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
