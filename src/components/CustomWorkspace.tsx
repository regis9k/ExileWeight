import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  FileSpreadsheet,
  Link2,
  Plus,
  Search,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import { CATEGORY_GROUP_LABELS } from '../data/categories';
import {
  CustomFormulaMode,
  CustomModMode,
  CustomModRow,
  ItemCategoryMeta,
} from '../types/poe2';
import {
  CustomDatabaseSearchItem,
  formatCustomWeightsTsv,
  searchCustomDatabaseStats,
} from '../utils/customModeEngine';

interface CustomWorkspaceProps {
  categories: ItemCategoryMeta[];
  categoryId: string;
  itemNameOrBase: string;
  formula: CustomFormulaMode;
  rows: CustomModRow[];
  perRowWeightById: Map<string, number>;
  dbSearchIndex: CustomDatabaseSearchItem[];
  onCategoryChange: (categoryId: string) => void;
  onItemNameOrBaseChange: (val: string) => void;
  onAddDbRow: (item: CustomDatabaseSearchItem) => void;
  onAddManualRow: () => void;
  onLinkRowToDb: (rowId: string, item: CustomDatabaseSearchItem) => void;
  onUnlinkRowFromDb: (rowId: string) => void;
  onToggleRow: (rowId: string) => void;
  onLabelChange: (rowId: string, val: string) => void;
  onMinChange: (rowId: string, rawVal: string) => void;
  onMaxChange: (rowId: string, rawVal: string) => void;
  onMultiplierChange: (rowId: string, rawVal: string) => void;
  onFlipMultiplierSign: (rowId: string) => void;
  onCycleRowMode: (rowId: string) => void;
  onReqMinChange: (rowId: string, rawVal: string) => void;
  onDeleteRow: (rowId: string) => void;
  onClearAllRows: () => void;
  onOpenExportImport?: () => void;
}

const GROUP_BADGE_STYLES: Record<string, string> = {
  explicit: 'bg-[#11241c] border-[#1f5c43] text-[#6ee7b7]',
  pseudo: 'bg-[#171d33] border-[#334680] text-[#93c5fd]',
  implicit: 'bg-[#1e1a2e] border-[#4b3b80] text-[#c4b5fd]',
  enchant: 'bg-[#2a1720] border-[#6b2d45] text-[#fda4af]',
  desecrated: 'bg-[#1e2115] border-[#515c27] text-[#bef264]',
  fractured: 'bg-[#272013] border-[#6b5324] text-[#fcd34d]',
  sanctum: 'bg-[#16252b] border-[#2d5d6e] text-[#67e8f9]',
  skill: 'bg-[#23192e] border-[#56337a] text-[#d8b4fe]',
};

function formatWeightBadge(w: number): string {
  const abs = Math.abs(w);
  const num = abs >= 100 ? abs.toFixed(1) : abs >= 1 ? abs.toFixed(2) : abs.toFixed(3);
  return `${w < 0 ? '-' : ''}${num}`;
}

export const CustomWorkspace: React.FC<CustomWorkspaceProps> = ({
  categories,
  categoryId,
  itemNameOrBase,
  formula,
  rows,
  perRowWeightById,
  dbSearchIndex,
  onCategoryChange,
  onItemNameOrBaseChange,
  onAddDbRow,
  onAddManualRow,
  onLinkRowToDb,
  onUnlinkRowFromDb,
  onToggleRow,
  onLabelChange,
  onMinChange,
  onMaxChange,
  onMultiplierChange,
  onFlipMultiplierSign,
  onCycleRowMode,
  onReqMinChange,
  onDeleteRow,
  onClearAllRows,
  onOpenExportImport,
}) => {
  const [dbQuery, setDbQuery] = useState('');
  const [dbDropdownOpen, setDbDropdownOpen] = useState(false);
  const [linkingRowId, setLinkingRowId] = useState<string | null>(null);
  const [linkQuery, setLinkQuery] = useState('');
  const [copiedRowId, setCopiedRowId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);

  const dbContainerRef = useRef<HTMLDivElement | null>(null);
  const linkContainerRef = useRef<HTMLDivElement | null>(null);

  const groupedCategories = useMemo(() => {
    const order: ItemCategoryMeta['group'][] = [
      'armour',
      'offhand',
      'jewellery',
      'jewel',
      'flask',
      'endgame',
      'weapon',
      'other',
    ];
    const groups = order.map((g) => ({
      id: g,
      label: CATEGORY_GROUP_LABELS[g],
      items: [] as ItemCategoryMeta[],
    }));
    for (const cat of categories) {
      const target = groups.find((g) => g.id === cat.group) ?? groups[groups.length - 1];
      if (target) target.items.push(cat);
    }
    return groups.filter((g) => g.items.length > 0);
  }, [categories]);

  const dbMatches = useMemo(
    () => (dbDropdownOpen ? searchCustomDatabaseStats(dbSearchIndex, dbQuery, 30) : []),
    [dbDropdownOpen, dbSearchIndex, dbQuery]
  );

  const linkMatches = useMemo(
    () => (linkingRowId ? searchCustomDatabaseStats(dbSearchIndex, linkQuery, 20) : []),
    [linkingRowId, dbSearchIndex, linkQuery]
  );

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dbContainerRef.current && !dbContainerRef.current.contains(e.target as Node)) {
        setDbDropdownOpen(false);
      }
      if (linkContainerRef.current && !linkContainerRef.current.contains(e.target as Node)) {
        setLinkingRowId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleCopySingleWeight = (rowId: string, weight: number) => {
    const text = String(weight);
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedRowId(rowId);
    window.setTimeout(() => setCopiedRowId((prev) => (prev === rowId ? null : prev)), 1100);
  };

  const handleCopyAllWeights = () => {
    const tsv = formatCustomWeightsTsv(rows, perRowWeightById);
    navigator.clipboard?.writeText(tsv).catch(() => undefined);
    setCopiedAll(true);
    window.setTimeout(() => setCopiedAll(false), 1400);
  };

  const mappedCount = rows.filter((r) => r.enabled && Boolean(r.tradeStatId)).length;
  const manualCount = rows.filter((r) => r.enabled && !r.tradeStatId).length;

  return (
    <div className="space-y-2.5" data-testid="custom-workspace">
      {/* Compact Top Context + Add Mod Bar */}
      <section
        aria-label="Custom Mode Context"
        className="rounded-lg border border-[#272731] bg-[#131318] p-2.5 space-y-2"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
          {/* Item Category (optional) */}
          <div className="md:col-span-3">
            <label
              htmlFor="custom-category-select"
              className="block text-[10px] font-mono uppercase tracking-wider text-[#8f8c83] mb-1"
            >
              Item Category (Optional)
            </label>
            <select
              id="custom-category-select"
              data-testid="custom-category-select"
              value={categoryId}
              onChange={(e) => onCategoryChange(e.target.value)}
              className="w-full h-8 px-2 rounded bg-[#0e0e13] border border-[#2f2f3c] text-xs text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
            >
              <option value="">Any Category</option>
              {groupedCategories.map((grp) => (
                <optgroup key={grp.id} label={grp.label}>
                  {grp.items.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          {/* Optional Item Name / Base Type */}
          <div className="md:col-span-4">
            <label
              htmlFor="custom-item-name-input"
              className="block text-[10px] font-mono uppercase tracking-wider text-[#8f8c83] mb-1"
            >
              Item Name / Base Type (Optional)
            </label>
            <input
              id="custom-item-name-input"
              data-testid="custom-item-name-input"
              type="text"
              value={itemNameOrBase}
              onChange={(e) => onItemNameOrBaseChange(e.target.value)}
              placeholder="e.g. Heart of the Well, Gemini Bow, Ruby..."
              className="w-full h-8 px-2.5 rounded bg-[#0e0e13] border border-[#2f2f3c] text-xs text-[#ecebe6] placeholder:text-[#63615b] focus:border-[#c89b3c] focus:outline-none"
            />
          </div>

          {/* Quick Actions */}
          <div className="md:col-span-5 flex items-center justify-end gap-1.5">
            <button
              type="button"
              data-testid="custom-add-manual-btn"
              onClick={onAddManualRow}
              className="h-8 px-2.5 inline-flex items-center gap-1 rounded bg-[#221c12] border border-[#6e5225] text-xs font-medium text-[#f5d88e] hover:bg-[#2c2416] hover:border-[#c89b3c] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Manual</span>
            </button>
            {onOpenExportImport && (
              <button
                type="button"
                data-testid="custom-text-io-btn"
                onClick={onOpenExportImport}
                title="Export / Import Text (Excel TSV & Gemini AI Prompt)"
                className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded bg-[#171722] border border-[#323246] text-xs font-medium text-[#dad7ce] hover:bg-[#20202e] hover:border-[#c89b3c]/60 hover:text-[#f5f3ec] transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#c4b5fd]" />
                <span>Export / Import</span>
              </button>
            )}
            <button
              type="button"
              data-testid="custom-copy-weights-btn"
              onClick={handleCopyAllWeights}
              disabled={rows.length === 0}
              title="Copy table as Excel / Sheets TSV (Mod, Min, Max, Mult, Weight, Mode)"
              className="h-8 px-2.5 inline-flex items-center gap-1 rounded bg-[#181822] border border-[#2f2f3d] text-xs font-medium text-[#dcd9d0] hover:border-[#c89b3c]/70 hover:text-[#f5e3b3] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedAll ? (
                <Check className="w-3.5 h-3.5 text-[#34d399]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedAll ? 'Copied' : 'Copy Weights'}</span>
            </button>
          </div>
        </div>

        {/* Fast + Add from Database Autocomplete */}
        <div ref={dbContainerRef} className="relative">
          <div className="relative">
            <Database className="w-3.5 h-3.5 text-[#34d399] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              data-testid="custom-db-search-input"
              value={dbQuery}
              onFocus={() => setDbDropdownOpen(true)}
              onChange={(e) => {
                setDbQuery(e.target.value);
                setDbDropdownOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setDbDropdownOpen(false);
                } else if (e.key === 'Enter' && dbMatches.length > 0) {
                  e.preventDefault();
                  onAddDbRow(dbMatches[0]);
                  setDbQuery('');
                  setDbDropdownOpen(false);
                }
              }}
              placeholder={`+ Add from Database (${dbSearchIndex.length.toLocaleString()} official PoE 2 Trade stats: explicit, pseudo, implicit, enchant, desecrated, sanctum...)`}
              aria-label="Add mod from PoE 2 database"
              className="w-full h-8 pl-8 pr-8 rounded bg-[#0c1110] border border-[#234336] text-xs text-[#ecebe6] placeholder:text-[#6f8078] focus:border-[#34d399] focus:outline-none"
            />
            {dbQuery && (
              <button
                type="button"
                onClick={() => setDbQuery('')}
                aria-label="Clear database search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#7a7870] hover:text-[#ecebe6] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {dbDropdownOpen && (
            <div
              data-testid="custom-db-search-dropdown"
              className="absolute z-40 left-0 right-0 mt-1 max-h-72 overflow-y-auto rounded-lg border border-[#303042] bg-[#121218] shadow-2xl divide-y divide-[#1f1f29]"
            >
              {dbMatches.length === 0 ? (
                <div className="px-3 py-3 text-xs text-[#8f8c83] text-center">
                  No indexed PoE 2 Trade stats match "{dbQuery}". Click{' '}
                  <span className="text-[#f5d88e]">+ Add Manual Mod</span> for a calculator-only row.
                </div>
              ) : (
                dbMatches.map((item) => {
                  const badgeStyle =
                    GROUP_BADGE_STYLES[item.type] ??
                    'bg-[#1c1c26] border-[#323244] text-[#b8b5ac]';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`custom-db-option-${item.id}`}
                      onClick={() => {
                        onAddDbRow(item);
                        setDbQuery('');
                        setDbDropdownOpen(false);
                      }}
                      className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[#1a1f24] transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs text-[#ecebe6] truncate">{item.text}</div>
                        <div className="text-[10px] font-mono text-[#76746c] truncate">
                          {item.id}
                          {item.min !== undefined && item.max !== undefined
                            ? ` · RePoE range ${item.min}–${item.max}`
                            : ''}
                        </div>
                      </div>
                      <span
                        className={`px-1.5 py-0 rounded border text-[9.5px] font-mono uppercase shrink-0 ${badgeStyle}`}
                      >
                        {item.type}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      </section>

      {/* Editable Custom Mod Rows Table */}
      <section
        aria-label="Custom Weighted Mods"
        className="rounded-lg border border-[#272731] bg-[#131318] overflow-visible"
      >
        {/* Header Bar */}
        <div className="px-3 py-2 border-b border-[#24242f] bg-[#16151a] rounded-t-lg flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-[12px] font-semibold uppercase tracking-wider text-[#e5d8b8]">
              Custom Weight Sheet
            </h2>
            <span className="text-[11px] font-mono text-[#9c9990]">
              {rows.length} {rows.length === 1 ? 'mod' : 'mods'}
              {mappedCount > 0 && (
                <span className="text-[#34d399]"> · {mappedCount} Trade</span>
              )}
              {manualCount > 0 && (
                <span className="text-[#fbbf24]"> · {manualCount} Calc Only</span>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[10.5px] font-mono text-[#8f8c83] hidden sm:inline">
              Formula:{' '}
              <span className="text-[#e0b455]">
                {formula === 'span' ? '100 × Mult / (Max − Min)' : '100 × Mult / Max'}
              </span>
            </span>
            {rows.length > 0 && (
              <button
                type="button"
                data-testid="custom-clear-all-btn"
                onClick={onClearAllRows}
                className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#1c1c25] border border-[#2f2f3d] text-[#a8a49a] hover:border-[#f87171]/60 hover:text-[#fca5a5] transition-colors cursor-pointer"
              >
                Clear All
              </button>
            )}
          </div>
        </div>

        {rows.length === 0 ? (
          <div
            data-testid="custom-empty-state"
            className="px-4 py-8 text-center space-y-2"
          >
            <p className="text-xs text-[#b5b2a8]">
              Build any custom PoE 2 weight sheet — pick official Trade stats from{' '}
              <span className="text-[#34d399] font-medium">+ Add from Database</span> (with editable
              Min / Max overrides) or click{' '}
              <span className="text-[#f5d88e] font-medium">+ Add Manual Mod</span> for free-text
              calculations.
            </p>
            <p className="text-[11px] text-[#7c7970]">
              Tip: You can also click <span className="font-mono text-[#93c5fd]">→ Custom</span>{' '}
              from Rare / Craft or Unique mode to clone your active mods here.
            </p>
          </div>
        ) : (
          <div>
            {/* Column Labels */}
            <div className="hidden lg:grid grid-cols-12 gap-2 px-3 py-1 bg-[#101016] border-b border-[#22222c] text-[10px] font-mono uppercase tracking-wider text-[#7a7870]">
              <div className="col-span-5">Modifier / Trade Mapping</div>
              <div className="col-span-2 text-center">Min / Max Roll</div>
              <div className="col-span-2 text-center">Priority Mult</div>
              <div className="col-span-2 text-center">Mode &amp; Weight</div>
              <div className="col-span-1 text-right"><span className="sr-only">Actions</span></div>
            </div>

            <div className="divide-y divide-[#1f1f29]">
              {rows.map((row) => {
                const isMapped = Boolean(row.tradeStatId);
                const isNot = row.mode === 'not';
                const isReq = row.mode === 'req';
                const weight = perRowWeightById.get(row.id) ?? 0;
                const badgeStyle =
                  GROUP_BADGE_STYLES[row.tradeStatType ?? 'explicit'] ??
                  'bg-[#11241c] border-[#1f5c43] text-[#6ee7b7]';
                const minDisplay = row.rawMin !== undefined ? row.rawMin : String(row.min);
                const maxDisplay = row.rawMax !== undefined ? row.rawMax : String(row.max);
                const multDisplay =
                  row.rawMultiplier !== undefined ? row.rawMultiplier : String(row.multiplier);
                const isLinkingThis = linkingRowId === row.id;

                return (
                  <div
                    key={row.id}
                    data-testid={`custom-row-${row.id}`}
                    className={`px-2.5 py-2 transition-colors ${
                      !row.enabled
                        ? 'opacity-55 bg-[#101015]'
                        : isNot
                          ? 'bg-[#221318]'
                          : 'bg-[#15141a] hover:bg-[#191820]'
                    }`}
                  >
                    <div className="flex flex-wrap lg:grid lg:grid-cols-12 items-center gap-2">
                      {/* Checkbox + Label + DB/Manual Badge */}
                      <div className="flex items-start gap-2 flex-1 min-w-[220px] lg:col-span-5">
                        <input
                          type="checkbox"
                          checked={row.enabled}
                          onChange={() => onToggleRow(row.id)}
                          aria-label={`Enable ${row.label || 'custom mod'}`}
                          className="mt-1.5 h-3.5 w-3.5 rounded accent-[#c89b3c] cursor-pointer shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          {isMapped ? (
                            <div
                              className={`text-xs leading-snug break-words ${
                                isNot ? 'text-[#fda4af] line-through' : 'text-[#ecebe6]'
                              }`}
                            >
                              {row.label}
                            </div>
                          ) : (
                            <input
                              type="text"
                              value={row.label}
                              onChange={(e) => onLabelChange(row.id, e.target.value)}
                              placeholder="Enter custom modifier name..."
                              aria-label="Custom modifier name"
                              className="w-full h-6 px-2 rounded bg-[#0e0e13] border border-[#323242] text-xs text-[#ecebe6] placeholder:text-[#63615b] focus:border-[#c89b3c] focus:outline-none"
                            />
                          )}

                          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                            {isMapped ? (
                              <>
                                <span
                                  className={`px-1.5 py-0 rounded border font-mono uppercase ${badgeStyle}`}
                                >
                                  {row.tradeStatType ?? 'explicit'}
                                </span>
                                <span
                                  className="font-mono text-[#76746c] truncate max-w-[220px]"
                                  title={row.tradeStatId}
                                >
                                  {row.tradeStatId}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onUnlinkRowFromDb(row.id)}
                                  title="Unlink from DB (convert to Calc Only manual row)"
                                  className="inline-flex items-center gap-0.5 text-[#7a7870] hover:text-[#fbbf24] cursor-pointer"
                                >
                                  <Unlink className="w-2.5 h-2.5" />
                                </button>
                              </>
                            ) : (
                              <>
                                <span
                                  data-testid={`custom-calc-only-badge-${row.id}`}
                                  className="px-1.5 py-0 rounded border bg-[#261d0f] border-[#6b4f1d] text-[#fbbf24] font-mono uppercase"
                                  title="Manual row — excluded from PoE 2 Trade query until linked to a DB stat"
                                >
                                  Calc Only
                                </span>
                                <button
                                  type="button"
                                  data-testid={`custom-link-db-btn-${row.id}`}
                                  onClick={() => {
                                    setLinkingRowId(isLinkingThis ? null : row.id);
                                    setLinkQuery(row.label.trim());
                                  }}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0 rounded bg-[#142320] border border-[#275444] text-[#6ee7b7] hover:bg-[#19302b] cursor-pointer font-mono"
                                >
                                  <Link2 className="w-2.5 h-2.5" />
                                  <span>Link DB</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Min & Max Roll Inputs */}
                      <div className="flex items-center justify-center gap-1 lg:col-span-2">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={minDisplay}
                          onChange={(e) => onMinChange(row.id, e.target.value)}
                          aria-label={`Min roll for ${row.label || 'custom mod'}`}
                          title="Minimum roll value"
                          placeholder="Min"
                          className="w-14 h-6 px-1 text-right text-[11px] font-mono tabular-nums rounded bg-[#0e0e13] border border-[#303040] text-[#dcd9d0] focus:border-[#c89b3c] focus:outline-none"
                        />
                        <span className="text-[10px] text-[#6e6c65]">–</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={maxDisplay}
                          onChange={(e) => onMaxChange(row.id, e.target.value)}
                          aria-label={`Max roll for ${row.label || 'custom mod'}`}
                          title="Maximum roll value (target roll for Standard 100/Max)"
                          placeholder="Max"
                          className="w-14 h-6 px-1 text-right text-[11px] font-mono tabular-nums rounded bg-[#0e0e13] border border-[#303040] text-[#f5e3b3] focus:border-[#c89b3c] focus:outline-none"
                        />
                      </div>

                      {/* Signed Mult + ± Toggle */}
                      <div className="flex items-center justify-center gap-1 lg:col-span-2">
                        <button
                          type="button"
                          disabled={isNot || isReq}
                          onClick={() => onFlipMultiplierSign(row.id)}
                          aria-label={`Flip sign for ${row.label || 'custom mod'}`}
                          title="Toggle positive / negative multiplier (±)"
                          className={`h-6 w-6 inline-flex items-center justify-center rounded border text-[11px] font-mono font-bold transition-colors ${
                            isNot || isReq
                              ? 'bg-[#111116] border-[#22222c] text-[#55534d] opacity-40 cursor-not-allowed'
                              : row.multiplier < 0
                                ? 'bg-[#2a151b] border-[#f43f5e]/60 text-[#fda4af] hover:bg-[#381b23] cursor-pointer'
                                : 'bg-[#14141c] border-[#2f2f3d] text-[#a8a49a] hover:text-[#ecebe6] hover:border-[#4b4b60] cursor-pointer'
                          }`}
                        >
                          ±
                        </button>
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={isNot || isReq}
                          value={isNot || isReq ? '—' : multDisplay}
                          onChange={(e) => onMultiplierChange(row.id, e.target.value)}
                          aria-label={`Multiplier for ${row.label || 'custom mod'}`}
                          title="Priority Multiplier (supports negative values for penalties)"
                          className={`w-14 h-6 px-1 text-right text-[11px] font-mono tabular-nums rounded border focus:outline-none ${
                            isNot || isReq
                              ? 'bg-[#111116] border-[#22222c] text-[#5e5c56] opacity-60 cursor-not-allowed'
                              : row.multiplier < 0
                                ? 'bg-[#1c1015] border-[#f43f5e]/60 text-[#fda4af] focus:border-[#fb7185]'
                                : 'bg-[#0e0e13] border-[#323242] text-[#ecebe6] focus:border-[#c89b3c]'
                          }`}
                        />
                      </div>

                      {/* Mode (Weighted / REQ / NOT) + Optional REQ Min + Live Weight Badge */}
                      <div className="flex items-center justify-center gap-1 lg:col-span-2">
                        {isReq && (
                          <input
                            type="text"
                            inputMode="decimal"
                            value={row.reqMin ?? ''}
                            onChange={(e) => onReqMinChange(row.id, e.target.value)}
                            placeholder="≥Min"
                            aria-label={`Required minimum for ${row.label || 'custom mod'}`}
                            className="w-12 h-6 px-1 text-right text-[10.5px] font-mono tabular-nums rounded bg-[#0e0e13] border border-[#c89b3c]/60 text-[#f5e3b3] placeholder:text-[#66645e] focus:border-[#e0b455] focus:outline-none"
                          />
                        )}
                        <button
                          type="button"
                          data-testid={`custom-mode-btn-${row.id}`}
                          onClick={() => onCycleRowMode(row.id)}
                          title="Click to cycle constraint mode: Weighted -> REQ -> NOT"
                          className={`h-6 px-1.5 min-w-[44px] inline-flex items-center justify-center rounded border text-[10px] font-mono font-semibold transition-colors cursor-pointer ${
                            isNot
                              ? 'bg-[#f43f5e]/20 border-[#f43f5e] text-[#fda4af]'
                              : isReq
                                ? 'bg-[#c89b3c]/20 border-[#c89b3c] text-[#f5d88e]'
                                : 'bg-[#14141c] border-[#2c2c38] text-[#8f8c83] hover:text-[#ecebe6] hover:border-[#424255]'
                          }`}
                        >
                          {isNot ? 'NOT' : isReq ? 'REQ' : 'W'}
                        </button>

                        <button
                          type="button"
                          data-testid={`custom-weight-badge-${row.id}`}
                          disabled={isNot || isReq || weight === 0}
                          onClick={() => handleCopySingleWeight(row.id, weight)}
                          title={
                            isNot
                              ? 'Excluded via NOT'
                              : isReq
                                ? 'Required via AND filter'
                                : `Click to copy weight (${weight})`
                          }
                          className={`h-6 min-w-[66px] px-1.5 inline-flex items-center justify-end gap-1 rounded border text-[11px] font-mono tabular-nums transition-colors ${
                            isNot
                              ? 'border-transparent text-[#fb7185] cursor-default'
                              : isReq
                                ? 'border-transparent text-[#f5d88e] cursor-default'
                                : weight === 0
                                  ? 'border-transparent text-[#5c5a54] cursor-default'
                                  : weight < 0
                                    ? 'bg-[#221218] border-[#592433] text-[#fda4af] hover:border-[#fb7185] cursor-pointer'
                                    : 'bg-[#1a1711] border-[#3d3320] text-[#e0b455] hover:border-[#c89b3c] cursor-pointer'
                          }`}
                        >
                          {copiedRowId === row.id ? (
                            <span className="text-[#34d399]">Copied</span>
                          ) : isNot ? (
                            'NOT'
                          ) : isReq ? (
                            'REQ'
                          ) : weight === 0 ? (
                            '—'
                          ) : (
                            `w=${formatWeightBadge(weight)}`
                          )}
                        </button>
                      </div>

                      {/* Delete */}
                      <div className="flex items-center justify-end lg:col-span-1">
                        <button
                          type="button"
                          data-testid={`custom-delete-row-${row.id}`}
                          onClick={() => onDeleteRow(row.id)}
                          aria-label={`Delete ${row.label || 'custom mod'}`}
                          title="Delete row"
                          className="h-6 w-6 inline-flex items-center justify-center rounded text-[#7a7870] hover:text-[#fca5a5] hover:bg-[#2a161c] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Inline Link DB Picker Popover */}
                    {isLinkingThis && (
                      <div
                        ref={linkContainerRef}
                        className="mt-2 ml-5 rounded-md border border-[#2a4a3d] bg-[#0e1412] p-2 space-y-1.5"
                      >
                        <div className="flex items-center gap-1.5">
                          <Search className="w-3 h-3 text-[#34d399] shrink-0" />
                          <input
                            type="text"
                            autoFocus
                            value={linkQuery}
                            onChange={(e) => setLinkQuery(e.target.value)}
                            placeholder="Search official PoE 2 Trade stat to link..."
                            className="flex-1 h-6 px-2 rounded bg-[#0a0f0d] border border-[#26473b] text-xs text-[#ecebe6] focus:border-[#34d399] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setLinkingRowId(null)}
                            className="text-[#7a7870] hover:text-[#ecebe6] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="max-h-44 overflow-y-auto divide-y divide-[#1a2621]">
                          {linkMatches.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                onLinkRowToDb(row.id, item);
                                setLinkingRowId(null);
                              }}
                              className="w-full px-2 py-1 flex items-center justify-between gap-2 text-left hover:bg-[#162721] cursor-pointer"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="text-[11.5px] text-[#ecebe6] truncate">
                                  {item.text}
                                </div>
                                <div className="text-[9.5px] font-mono text-[#768780] truncate">
                                  {item.id}
                                </div>
                              </div>
                              <span className="text-[9.5px] font-mono uppercase text-[#6ee7b7] shrink-0">
                                {item.type}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
