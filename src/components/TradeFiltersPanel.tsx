import React, { useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  ExternalLink,
  RefreshCw,
  Share2,
  X,
} from 'lucide-react';
import {
  hasEquipmentSpiritFilter,
  isArmourDefenseCategory,
  isAttackWeaponCategory,
  isSocketableCategory,
} from '../data/categories';
import {
  CorruptedOption,
  CurrencyOption,
  ItemCategoryMeta,
  ItemRarityOption,
  ListingStatusOption,
  Poe2TradePayload,
  QuickTradeFilters,
  ThresholdSettings,
} from '../types/poe2';
import { deriveMaxIlvlFromCharLevel, parsePositiveIntFilter } from '../utils/tradeUrlBuilder';
import { ThresholdCalculationResult, formatNumberCompact } from '../utils/weightCalculator';

interface TradeFiltersPanelProps {
  category: ItemCategoryMeta;
  maxIlvl: number;
  mappedSelectedCount: number;
  weightedModCount: number;
  requiredModCount: number;
  totalSelectedCount: number;
  thresholdSettings: ThresholdSettings;
  thresholdCalc: ThresholdCalculationResult;
  filters: QuickTradeFilters;
  availableLeagues: string[];
  isRefreshingLeagues: boolean;
  leagueFeedback: { type: 'success' | 'warning'; message: string } | null;
  hasEmptyPrefixStat: boolean;
  hasEmptySuffixStat: boolean;
  payload: Poe2TradePayload;
  tradeUrl: string;
  onThresholdChange: (patch: Partial<ThresholdSettings>) => void;
  onFiltersChange: (patch: Partial<QuickTradeFilters>) => void;
  onRefreshLeagues: () => void;
  onAddCustomLeague: (leagueName: string) => void;
  onOpenSavePreset: () => void;
  onShareSetup: () => void;
}

const CURRENCY_OPTIONS: Array<{ value: CurrencyOption; label: string }> = [
  { value: 'exalted', label: 'Exalted Orb' },
  { value: 'divine', label: 'Divine Orb' },
  { value: 'chaos', label: 'Chaos Orb' },
  { value: 'alch', label: 'Orb of Alchemy' },
  { value: 'regal', label: 'Regal Orb' },
];

const STATUS_OPTIONS: Array<{ value: ListingStatusOption; label: string }> = [
  { value: 'securable', label: 'Instant Buyout' },
  { value: 'online', label: 'Online' },
  { value: 'any', label: 'Any' },
];

const CORRUPTED_OPTIONS: Array<{ value: CorruptedOption; label: string }> = [
  { value: 'any', label: 'Any' },
  { value: 'false', label: 'No' },
  { value: 'true', label: 'Yes' },
];

const RARITY_OPTIONS: Array<{ value: ItemRarityOption; label: string }> = [
  { value: 'any', label: 'Any' },
  { value: 'nonunique', label: 'Non-Unique' },
  { value: 'rare', label: 'Rare' },
  { value: 'magic', label: 'Magic' },
  { value: 'normal', label: 'Normal' },
  { value: 'unique', label: 'Unique' },
];

const QUICK_PERFECTION_PCTS = [75, 80, 85, 90, 95];

export const TradeFiltersPanel: React.FC<TradeFiltersPanelProps> = ({
  category,
  maxIlvl,
  mappedSelectedCount,
  weightedModCount,
  requiredModCount,
  totalSelectedCount,
  thresholdSettings,
  thresholdCalc,
  filters,
  availableLeagues,
  isRefreshingLeagues,
  leagueFeedback,
  hasEmptyPrefixStat,
  hasEmptySuffixStat,
  payload,
  tradeUrl,
  onThresholdChange,
  onFiltersChange,
  onRefreshLeagues,
  onAddCustomLeague,
  onOpenSavePreset,
  onShareSetup,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [sharedSetup, setSharedSetup] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [showJsonPreview, setShowJsonPreview] = useState(false);
  const [isAddingCustomLeague, setIsAddingCustomLeague] = useState(false);
  const [customLeagueInput, setCustomLeagueInput] = useState('');

  const CUSTOM_LEAGUE_OPTION = '__exileweight_custom_league__';
  const dropdownLeagues = availableLeagues.includes(filters.league)
    ? availableLeagues
    : filters.league.trim()
      ? [filters.league.trim(), ...availableLeagues]
      : availableLeagues;

  const handleSaveCustomLeague = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customLeagueInput.trim();
    if (!clean) return;
    onAddCustomLeague(clean);
    setCustomLeagueInput('');
    setIsAddingCustomLeague(false);
  };

  const formattedJson = JSON.stringify(payload, null, 2);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(tradeUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Fallback copy via temporary textarea
      const el = document.createElement('textarea');
      el.value = tradeUrl;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    }
  };

  const handleShareClick = () => {
    onShareSetup();
    setSharedSetup(true);
    setTimeout(() => setSharedSetup(false), 1800);
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(formattedJson);
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      setCopiedJson(false);
    }
  };

  const isRequiredOnlyQuery = weightedModCount === 0 && requiredModCount > 0;
  const parsedReqLvl = parsePositiveIntFilter(filters.maxReqLvl, 100);
  const derivedIlvlFromReqLvl = deriveMaxIlvlFromCharLevel(filters.maxReqLvl ?? '');
  const showAutoSyncedIlvlHint =
    parsedReqLvl !== null && derivedIlvlFromReqLvl !== null && maxIlvl === derivedIlvlFromReqLvl;

  const minInputDisplayValue =
    isRequiredOnlyQuery || thresholdSettings.isMinCleared
      ? ''
      : thresholdSettings.manualMinOverride !== ''
        ? thresholdSettings.manualMinOverride
        : weightedModCount > 0
          ? String(thresholdCalc.calculatedMin)
          : '';

  return (
    <aside
      aria-label="Weighted Sum Threshold and Quick Trade Filters"
      className="space-y-2.5"
    >
      {/* Weighted Sum Threshold Card */}
      <div className="rounded-lg border border-[#272731] bg-[#131318] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-[#e5d8b8] tracking-wide">
            Weighted Sum Min
          </h2>
          <span className="text-xs font-mono tabular-nums text-[#9c9990] whitespace-nowrap">
            {requiredModCount > 0
              ? `${weightedModCount} weighted · ${requiredModCount} req`
              : `${mappedSelectedCount} mapped ${mappedSelectedCount === 1 ? 'mod' : 'mods'}`}
          </span>
        </div>

        {/* Target Matched Mods (1-6) */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-[#b7b4aa]">Target Matched Mods (N)</span>
            {totalSelectedCount > 0 && thresholdCalc.isUncappedByPseudo ? (
              <span
                className="text-[11px] font-mono text-[#93c5fd]"
                title="Pseudo Total Resistance covers multiple resistance affixes + implicits, so N is uncapped up to 6"
              >
                pseudo res · uncapped
              </span>
            ) : totalSelectedCount > 0 && thresholdCalc.effectiveN < thresholdSettings.targetMatchedMods ? (
              <span className="text-[11px] font-mono text-[#c89b3c]">
                capped at {thresholdCalc.effectiveN}
              </span>
            ) : null}
          </div>
          <div className="grid grid-cols-6 gap-1 p-1 rounded-md bg-[#0e0e13] border border-[#22222c]">
            {[1, 2, 3, 4, 5, 6].map((n) => {
              const active = thresholdSettings.targetMatchedMods === n;
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() =>
                    onThresholdChange({
                      targetMatchedMods: n,
                      manualMinOverride: '',
                      isMinCleared: false,
                    })
                  }
                  aria-pressed={active}
                  className={`py-1 text-xs font-mono tabular-nums rounded transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#c89b3c] text-[#0c0c0e] font-semibold'
                      : 'text-[#a8a49a] hover:text-[#ecebe6] hover:bg-[#1c1c25]'
                  }`}
                >
                  {n}
                </button>
              );
            })}
          </div>
        </div>

        {/* Target Perfection % */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="perfection-pct-input" className="text-[#b7b4aa]">
              Target Perfection %
            </label>
            <div className="flex items-center gap-1">
              <input
                id="perfection-pct-input"
                type="number"
                min="10"
                max="100"
                step="1"
                value={thresholdSettings.targetPerfectionPct}
                onChange={(e) => {
                  const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                  onThresholdChange({
                    targetPerfectionPct: val,
                    manualMinOverride: '',
                    isMinCleared: false,
                  });
                }}
                className="w-16 px-2 py-0.5 text-right text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
              />
              <span className="text-xs font-mono text-[#9c9990]">%</span>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {QUICK_PERFECTION_PCTS.map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() =>
                  onThresholdChange({
                    targetPerfectionPct: pct,
                    manualMinOverride: '',
                    isMinCleared: false,
                  })
                }
                className={`flex-1 py-1 text-[11px] font-mono tabular-nums rounded border transition-colors cursor-pointer ${
                  thresholdSettings.targetPerfectionPct === pct &&
                  !thresholdSettings.isMinCleared &&
                  thresholdSettings.manualMinOverride === ''
                    ? 'border-[#c89b3c] bg-[#c89b3c]/15 text-[#e5d8b8]'
                    : 'border-[#252530] bg-[#0e0e13] text-[#9c9990] hover:text-[#ecebe6]'
                }`}
              >
                {pct}%
              </button>
            ))}
          </div>
        </div>

        {/* Score Readout + Manual Min Override */}
        <div className="pt-2 border-t border-[#22222c] space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#9c9990]">
            <span>Top-{thresholdCalc.effectiveN || thresholdSettings.targetMatchedMods} Theoretical Max</span>
            <span className="font-mono tabular-nums text-[#dcd9d0]">
              {formatNumberCompact(thresholdCalc.maxScoreN)} pts
            </span>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="manual-min-override" className="text-xs text-[#b7b4aa] whitespace-nowrap">
              Min Threshold
            </label>
            <div className="relative flex-1">
              <input
                id="manual-min-override"
                type="number"
                step="1"
                min="0"
                placeholder="No min (omitted)"
                value={minInputDisplayValue}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.trim() === '') {
                    onThresholdChange({ manualMinOverride: '', isMinCleared: true });
                  } else {
                    onThresholdChange({ manualMinOverride: val, isMinCleared: false });
                  }
                }}
                className="w-full pl-2.5 pr-7 py-1.5 text-right text-sm font-mono font-semibold tabular-nums rounded bg-[#0e0e13] border border-[#343444] text-[#e0b455] placeholder:text-[#66645e] placeholder:font-normal focus:border-[#c89b3c] focus:outline-none"
              />
              {minInputDisplayValue !== '' && (
                <button
                  type="button"
                  onClick={() => onThresholdChange({ manualMinOverride: '', isMinCleared: true })}
                  aria-label="Clear weighted sum minimum threshold"
                  title="Clear Min (omits value.min from Trade payload)"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-[#85827a] hover:text-[#f87171] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#7a7870]">
            <span>
              {isRequiredOnlyQuery
                ? 'Required-only query (Weighted Sum omitted · price sort)'
                : thresholdSettings.isMinCleared
                  ? 'Min omitted from Trade query'
                  : thresholdCalc.isManualOverride
                    ? 'Manual override active'
                    : 'Auto-calculated from top N multipliers'}
            </span>
            {!isRequiredOnlyQuery &&
              (thresholdSettings.isMinCleared || thresholdCalc.isManualOverride) &&
              weightedModCount > 0 && (
                <button
                  type="button"
                  onClick={() => onThresholdChange({ manualMinOverride: '', isMinCleared: false })}
                  className="text-[#c89b3c] hover:underline cursor-pointer"
                >
                  Use auto ({thresholdCalc.calculatedMin})
                </button>
              )}
          </div>
        </div>
      </div>

      {/* Quick Trade Filters Card */}
      <div className="rounded-lg border border-[#272731] bg-[#131318] p-3 space-y-2.5">
        <h2 className="font-display text-sm font-semibold text-[#e5d8b8] tracking-wide">
          Quick Trade Filters
        </h2>

        {/* League Dropdown + Refresh + Custom League */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="league-select" className="block text-xs text-[#b7b4aa]">
              League
            </label>
            <button
              type="button"
              onClick={onRefreshLeagues}
              disabled={isRefreshingLeagues}
              aria-label="Refresh active PoE 2 trade leagues"
              title="Refresh active PoE 2 trade leagues"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] text-[#9c9990] hover:text-[#e0b455] hover:bg-[#1e1e28] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`w-3 h-3 ${isRefreshingLeagues ? 'animate-spin text-[#c89b3c]' : ''}`}
              />
              <span>Refresh</span>
            </button>
          </div>
          <select
            id="league-select"
            aria-label="League"
            value={isAddingCustomLeague ? CUSTOM_LEAGUE_OPTION : filters.league}
            onChange={(e) => {
              const val = e.target.value;
              if (val === CUSTOM_LEAGUE_OPTION) {
                setIsAddingCustomLeague(true);
                setCustomLeagueInput('');
              } else {
                setIsAddingCustomLeague(false);
                onFiltersChange({ league: val });
              }
            }}
            className="w-full px-2.5 py-1.5 text-sm rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
          >
            {dropdownLeagues.map((league) => (
              <option key={league} value={league}>
                {league}
              </option>
            ))}
            <option value={CUSTOM_LEAGUE_OPTION}>+ Custom league...</option>
          </select>

          {isAddingCustomLeague && (
            <form onSubmit={handleSaveCustomLeague} className="mt-1.5 flex items-center gap-1.5">
              <input
                type="text"
                autoFocus
                value={customLeagueInput}
                onChange={(e) => setCustomLeagueInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setIsAddingCustomLeague(false);
                    setCustomLeagueInput('');
                  }
                }}
                placeholder="Enter exact league name..."
                aria-label="Custom league name"
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded bg-[#0e0e13] border border-[#c89b3c]/70 text-[#ecebe6] placeholder:text-[#66645e] focus:border-[#c89b3c] focus:outline-none"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 rounded text-xs font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] cursor-pointer whitespace-nowrap"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsAddingCustomLeague(false);
                  setCustomLeagueInput('');
                }}
                aria-label="Cancel custom league"
                className="p-1.5 rounded text-[#8f8c83] hover:text-[#ecebe6] hover:bg-[#1e1e28] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </form>
          )}

          {leagueFeedback && (
            <p
              role="status"
              className={`mt-1 text-[11px] leading-snug ${
                leagueFeedback.type === 'success' ? 'text-[#34d399]' : 'text-[#fbbf24]'
              }`}
            >
              {leagueFeedback.message}
            </p>
          )}
        </div>

        {/* Listing Status */}
        <div>
          <span className="block text-xs text-[#b7b4aa] mb-1">Listing Status</span>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-md bg-[#0e0e13] border border-[#22222c]">
            {STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onFiltersChange({ status: opt.value })}
                aria-pressed={filters.status === opt.value}
                className={`py-1.5 px-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap truncate ${
                  filters.status === opt.value
                    ? 'bg-[#262633] text-[#f2e8cf] border border-[#c89b3c]/50'
                    : 'text-[#9c9990] hover:text-[#ecebe6]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Max Price + Currency */}
        <div>
          <label htmlFor="max-price-input" className="block text-xs text-[#b7b4aa] mb-1">
            Max Price
          </label>
          <div className="flex gap-1.5">
            <input
              id="max-price-input"
              type="number"
              min="0"
              step="1"
              placeholder="Any"
              value={filters.maxPrice}
              onChange={(e) => onFiltersChange({ maxPrice: e.target.value })}
              className="w-24 px-2 py-1.5 text-sm font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#66645e] focus:border-[#c89b3c] focus:outline-none"
            />
            <select
              aria-label="Currency type"
              value={filters.currency}
              onChange={(e) => onFiltersChange({ currency: e.target.value as CurrencyOption })}
              className="flex-1 min-w-0 px-2 py-1.5 text-xs rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
            >
              {CURRENCY_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Item Rarity & Corrupted (compact 2-column row) */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="item-rarity-select" className="block text-xs text-[#b7b4aa] mb-1">
              Item Rarity
            </label>
            <select
              id="item-rarity-select"
              aria-label="Item Rarity"
              value={filters.rarity ?? 'any'}
              onChange={(e) => onFiltersChange({ rarity: e.target.value as ItemRarityOption })}
              className="w-full px-2 py-1.5 text-xs rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
            >
              {RARITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="block text-xs text-[#b7b4aa] mb-1">Corrupted</span>
            <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded-md bg-[#0e0e13] border border-[#22222c] h-[30px]">
              {CORRUPTED_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onFiltersChange({ corrupted: opt.value })}
                  aria-pressed={filters.corrupted === opt.value}
                  className={`text-[11px] rounded transition-colors cursor-pointer whitespace-nowrap ${
                    filters.corrupted === opt.value
                      ? 'bg-[#262633] text-[#f2e8cf] border border-[#c89b3c]/50'
                      : 'text-[#9c9990] hover:text-[#ecebe6]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Open Affix for Crafting */}
        <div>
          <span className="block text-xs text-[#b7b4aa] mb-1">Open Affix for Crafting</span>
          <div className="grid grid-cols-2 gap-2">
            <label
              className={`flex items-center gap-2 px-2.5 py-1.5 rounded border text-xs cursor-pointer transition-colors ${
                filters.openPrefix
                  ? 'border-[#60a5fa]/60 bg-[#60a5fa]/10 text-[#dbeafe]'
                  : 'border-[#252530] bg-[#0e0e13] text-[#b7b4aa] hover:border-[#353545]'
              } ${!hasEmptyPrefixStat ? 'opacity-50' : ''}`}
              title={
                hasEmptyPrefixStat
                  ? 'Require at least 1 open Prefix slot'
                  : 'Import Trade stats with Empty Prefix stat ID to enable'
              }
            >
              <input
                type="checkbox"
                checked={filters.openPrefix}
                disabled={!hasEmptyPrefixStat}
                onChange={(e) => onFiltersChange({ openPrefix: e.target.checked })}
                className="accent-[#60a5fa] h-3.5 w-3.5"
              />
              <span>Open Prefix</span>
            </label>

            <label
              className={`flex items-center gap-2 px-2.5 py-1.5 rounded border text-xs cursor-pointer transition-colors ${
                filters.openSuffix
                  ? 'border-[#34d399]/60 bg-[#34d399]/10 text-[#d1fae5]'
                  : 'border-[#252530] bg-[#0e0e13] text-[#b7b4aa] hover:border-[#353545]'
              } ${!hasEmptySuffixStat ? 'opacity-50' : ''}`}
              title={
                hasEmptySuffixStat
                  ? 'Require at least 1 open Suffix slot'
                  : 'Import Trade stats with Empty Suffix stat ID to enable'
              }
            >
              <input
                type="checkbox"
                checked={filters.openSuffix}
                disabled={!hasEmptySuffixStat}
                onChange={(e) => onFiltersChange({ openSuffix: e.target.checked })}
                className="accent-[#34d399] h-3.5 w-3.5"
              />
              <span>Open Suffix</span>
            </label>
          </div>
        </div>

        {/* Requirements (Max) Filters */}
        <div className="pt-2 border-t border-[#22222c] space-y-1.5">
          <span className="block text-xs font-medium text-[#e5d8b8]">
            Requirements (Max)
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <label htmlFor="max-req-lvl-input" className="block text-[11px] text-[#9c9990] mb-1">
                Max Lvl
              </label>
              <input
                id="max-req-lvl-input"
                type="number"
                min="1"
                max="100"
                step="1"
                placeholder="Any"
                value={filters.maxReqLvl ?? ''}
                onChange={(e) => onFiltersChange({ maxReqLvl: e.target.value })}
                className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5c5a54] focus:border-[#c89b3c] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="max-req-str-input" className="block text-[11px] text-[#9c9990] mb-1">
                Max Str
              </label>
              <input
                id="max-req-str-input"
                type="number"
                min="1"
                step="1"
                placeholder="Any"
                value={filters.maxReqStr ?? ''}
                onChange={(e) => onFiltersChange({ maxReqStr: e.target.value })}
                className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5c5a54] focus:border-[#c89b3c] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="max-req-dex-input" className="block text-[11px] text-[#9c9990] mb-1">
                Max Dex
              </label>
              <input
                id="max-req-dex-input"
                type="number"
                min="1"
                step="1"
                placeholder="Any"
                value={filters.maxReqDex ?? ''}
                onChange={(e) => onFiltersChange({ maxReqDex: e.target.value })}
                className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5c5a54] focus:border-[#c89b3c] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="max-req-int-input" className="block text-[11px] text-[#9c9990] mb-1">
                Max Int
              </label>
              <input
                id="max-req-int-input"
                type="number"
                min="1"
                step="1"
                placeholder="Any"
                value={filters.maxReqInt ?? ''}
                onChange={(e) => onFiltersChange({ maxReqInt: e.target.value })}
                className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5c5a54] focus:border-[#c89b3c] focus:outline-none"
              />
            </div>
          </div>
          {showAutoSyncedIlvlHint && (
            <p
              className="text-[11px] text-[#8f8c83] leading-snug"
              title={`PoE 2 affix level requirement is floor(0.8 × affix_ilvl), so ilvl ${derivedIlvlFromReqLvl} is the highest affix tier equippable at level ${parsedReqLvl}.`}
            >
              Auto-synced Max ilvl to{' '}
              <span className="font-mono text-[#c89b3c]">{derivedIlvlFromReqLvl}</span> (80% affix rule)
            </p>
          )}
        </div>

        {/* Weapon DPS Filters (automatically rendered ONLY for Attack Weapons; hidden for Wands, Staves, Sceptres) */}
        {isAttackWeaponCategory(category) && (
          <div className="pt-2 border-t border-[#22222c] space-y-1.5">
            <span className="block text-xs font-medium text-[#e5d8b8]">
              Weapon DPS Filters ({category.label})
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label htmlFor="min-dps-input" className="block text-[11px] text-[#9c9990] mb-1">
                  Min Total DPS
                </label>
                <input
                  id="min-dps-input"
                  type="number"
                  min="0"
                  placeholder="Any"
                  value={filters.minDps}
                  onChange={(e) => onFiltersChange({ minDps: e.target.value })}
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5c5a54] focus:border-[#c89b3c] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="min-pdps-input" className="block text-[11px] text-[#9c9990] mb-1">
                  Min pDPS
                </label>
                <input
                  id="min-pdps-input"
                  type="number"
                  min="0"
                  placeholder="Any"
                  value={filters.minPdps}
                  onChange={(e) => onFiltersChange({ minPdps: e.target.value })}
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5c5a54] focus:border-[#c89b3c] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="min-edps-input" className="block text-[11px] text-[#9c9990] mb-1">
                  Min eDPS
                </label>
                <input
                  id="min-edps-input"
                  type="number"
                  min="0"
                  placeholder="Any"
                  value={filters.minEdps}
                  onChange={(e) => onFiltersChange({ minEdps: e.target.value })}
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5c5a54] focus:border-[#c89b3c] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="min-sockets-input"
                  title="Minimum Augmentable Sockets (Runes / Soul Cores)"
                  className="block text-[11px] text-[#9c9990] mb-1"
                >
                  Min Sockets
                </label>
                <input
                  id="min-sockets-input"
                  type="number"
                  min="1"
                  max="6"
                  step="1"
                  placeholder="Any"
                  title="Minimum Augmentable Sockets (Runes / Soul Cores)"
                  value={filters.minSockets ?? ''}
                  onChange={(e) => onFiltersChange({ minSockets: e.target.value })}
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5c5a54] focus:border-[#c89b3c] focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* Sceptre Equipment Filters (Min Spirit + Min Sockets) */}
        {!isArmourDefenseCategory(category) && hasEquipmentSpiritFilter(category) && (
          <div className="pt-2 border-t border-[#22222c] space-y-1.5">
            <span className="block text-xs font-medium text-[#e5d8b8]">
              Equipment Filters ({category.label})
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label htmlFor="min-spirit-input" className="block text-[11px] text-[#9c9990] mb-1">
                  Min Spirit
                </label>
                <input
                  id="min-spirit-input"
                  type="number"
                  min="0"
                  placeholder="Any"
                  value={filters.minSpirit ?? ''}
                  onChange={(e) => onFiltersChange({ minSpirit: e.target.value })}
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5c5a54] focus:border-[#c89b3c] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="min-sockets-input"
                  title="Minimum Augmentable Sockets (Runes / Soul Cores)"
                  className="block text-[11px] text-[#9c9990] mb-1"
                >
                  Min Sockets
                </label>
                <input
                  id="min-sockets-input"
                  type="number"
                  min="1"
                  max="6"
                  step="1"
                  placeholder="Any"
                  title="Minimum Augmentable Sockets (Runes / Soul Cores)"
                  value={filters.minSockets ?? ''}
                  onChange={(e) => onFiltersChange({ minSockets: e.target.value })}
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5c5a54] focus:border-[#c89b3c] focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* Caster Weapons (Wands & Staves) Equipment Filters (Min Sockets) */}
        {isSocketableCategory(category) &&
          !isAttackWeaponCategory(category) &&
          !isArmourDefenseCategory(category) &&
          !hasEquipmentSpiritFilter(category) && (
            <div className="pt-2 border-t border-[#22222c] space-y-1.5">
              <span className="block text-xs font-medium text-[#e5d8b8]">
                Equipment Filters ({category.label})
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label
                    htmlFor="min-sockets-input"
                    title="Minimum Augmentable Sockets (Runes / Soul Cores)"
                    className="block text-[11px] text-[#9c9990] mb-1"
                  >
                    Min Sockets
                  </label>
                  <input
                    id="min-sockets-input"
                    type="number"
                    min="1"
                    max="6"
                    step="1"
                    placeholder="Any"
                    title="Minimum Augmentable Sockets (Runes / Soul Cores)"
                    value={filters.minSockets ?? ''}
                    onChange={(e) => onFiltersChange({ minSockets: e.target.value })}
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5c5a54] focus:border-[#c89b3c] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

        {/* Armour & Equipment Filters (rendered for Armour & Defensive Offhand categories) */}
        {isArmourDefenseCategory(category) && (
          <div className="pt-2 border-t border-[#22222c] space-y-1.5">
            <span className="block text-xs font-medium text-[#e5d8b8]">
              Armour &amp; Equipment Filters ({category.label})
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label htmlFor="min-armour-input" className="block text-[11px] text-[#9c9990] mb-1">
                  Min Armour
                </label>
                <input
                  id="min-armour-input"
                  type="number"
                  min="0"
                  placeholder="Any"
                  value={filters.minArmour ?? ''}
                  onChange={(e) => onFiltersChange({ minArmour: e.target.value })}
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5c5a54] focus:border-[#c89b3c] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="min-evasion-input" className="block text-[11px] text-[#9c9990] mb-1">
                  Min Evasion
                </label>
                <input
                  id="min-evasion-input"
                  type="number"
                  min="0"
                  placeholder="Any"
                  value={filters.minEvasion ?? ''}
                  onChange={(e) => onFiltersChange({ minEvasion: e.target.value })}
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5c5a54] focus:border-[#c89b3c] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="min-es-input" className="block text-[11px] text-[#9c9990] mb-1">
                  Min Energy Shield
                </label>
                <input
                  id="min-es-input"
                  type="number"
                  min="0"
                  placeholder="Any"
                  value={filters.minEnergyShield ?? ''}
                  onChange={(e) => onFiltersChange({ minEnergyShield: e.target.value })}
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5c5a54] focus:border-[#c89b3c] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="min-spirit-input" className="block text-[11px] text-[#9c9990] mb-1">
                  Min Spirit
                </label>
                <input
                  id="min-spirit-input"
                  type="number"
                  min="0"
                  placeholder="Any"
                  value={filters.minSpirit ?? ''}
                  onChange={(e) => onFiltersChange({ minSpirit: e.target.value })}
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5c5a54] focus:border-[#c89b3c] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="min-sockets-input"
                  title="Minimum Augmentable Sockets (Runes / Soul Cores)"
                  className="block text-[11px] text-[#9c9990] mb-1"
                >
                  Min Sockets
                </label>
                <input
                  id="min-sockets-input"
                  type="number"
                  min="1"
                  max="6"
                  step="1"
                  placeholder="Any"
                  title="Minimum Augmentable Sockets (Runes / Soul Cores)"
                  value={filters.minSockets ?? ''}
                  onChange={(e) => onFiltersChange({ minSockets: e.target.value })}
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5c5a54] focus:border-[#c89b3c] focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* Sort Order */}
        <div className="pt-2 border-t border-[#22222c]">
          <span className="block text-xs text-[#b7b4aa] mb-1">Sort Order</span>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-[#0e0e13] border border-[#22222c]">
            <button
              type="button"
              onClick={() => onFiltersChange({ sort: 'weight_desc' })}
              aria-pressed={filters.sort === 'weight_desc'}
              className={`py-1 px-1 text-[11px] rounded transition-colors cursor-pointer whitespace-nowrap ${
                filters.sort === 'weight_desc'
                  ? 'bg-[#262633] text-[#f2e8cf] border border-[#c89b3c]/50'
                  : 'text-[#9c9990] hover:text-[#ecebe6]'
              }`}
            >
              Weighted Sum (Desc)
            </button>
            <button
              type="button"
              onClick={() => onFiltersChange({ sort: 'price_asc' })}
              aria-pressed={filters.sort === 'price_asc'}
              className={`py-1 px-1 text-[11px] rounded transition-colors cursor-pointer whitespace-nowrap ${
                filters.sort === 'price_asc'
                  ? 'bg-[#262633] text-[#f2e8cf] border border-[#c89b3c]/50'
                  : 'text-[#9c9990] hover:text-[#ecebe6]'
              }`}
            >
              Price (Asc)
            </button>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="pt-1.5 space-y-1.5">
          <a
            href={tradeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md text-sm font-semibold transition-colors whitespace-nowrap ${
              mappedSelectedCount > 0
                ? 'bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c]'
                : 'bg-[#2a2720] text-[#8a7c5d] hover:bg-[#332e24]'
            }`}
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span>Open in PoE 2 Trade</span>
          </a>

          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={handleCopyLink}
              title="Copy PoE 2 Trade search URL"
              className="flex items-center justify-center gap-1 py-1.5 px-1 rounded-md text-[11px] font-medium bg-[#1c1c25] border border-[#2f2f3c] text-[#ecebe6] hover:bg-[#252531] transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedLink ? <Check className="w-3 h-3 text-[#34d399] shrink-0" /> : <Copy className="w-3 h-3 shrink-0" />}
              <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
            </button>

            <button
              type="button"
              onClick={handleShareClick}
              title="Copy shareable ExileWeight setup link (#s=...)"
              className="flex items-center justify-center gap-1 py-1.5 px-1 rounded-md text-[11px] font-medium bg-[#1c1c25] border border-[#2f2f3c] text-[#dbeafe] hover:border-[#60a5fa]/60 hover:bg-[#252531] transition-colors cursor-pointer whitespace-nowrap"
            >
              {sharedSetup ? (
                <Check className="w-3 h-3 text-[#34d399] shrink-0" />
              ) : (
                <Share2 className="w-3 h-3 text-[#60a5fa] shrink-0" />
              )}
              <span>{sharedSetup ? 'Copied!' : 'Share Setup'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenSavePreset}
              title="Save current setup to a folder"
              className="flex items-center justify-center gap-1 py-1.5 px-1 rounded-md text-[11px] font-medium bg-[#1c1c25] border border-[#2f2f3c] text-[#e5d8b8] hover:border-[#c89b3c]/60 hover:bg-[#252531] transition-colors cursor-pointer whitespace-nowrap"
            >
              <BookmarkPlus className="w-3 h-3 shrink-0" />
              <span>Save Preset</span>
            </button>
          </div>
        </div>

        {/* Expandable JSON Payload Preview */}
        <div className="pt-2 border-t border-[#22222c]">
          <button
            type="button"
            onClick={() => setShowJsonPreview((prev) => !prev)}
            aria-expanded={showJsonPreview}
            className="w-full flex items-center justify-between py-1 text-xs text-[#a8a49a] hover:text-[#ecebe6] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Code2 className="w-3.5 h-3.5 text-[#c89b3c]" />
              <span>JSON Payload Preview</span>
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#7a7870]">
              <span>{tradeUrl.length} chars</span>
              {showJsonPreview ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </span>
          </button>

          {showJsonPreview && (
            <div className="mt-2 space-y-1.5">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="inline-flex items-center gap-1 text-[11px] text-[#9c9990] hover:text-[#e0b455] cursor-pointer"
                >
                  {copiedJson ? <Check className="w-3 h-3 text-[#34d399]" /> : <Copy className="w-3 h-3" />}
                  {copiedJson ? 'Copied JSON' : 'Copy JSON'}
                </button>
              </div>
              <pre
                data-testid="json-payload-preview"
                className="p-2.5 rounded bg-[#0a0a0d] border border-[#22222c] text-[11px] font-mono text-[#c9c6bc] overflow-x-auto max-h-64 overflow-y-auto leading-relaxed"
              >
                {formattedJson}
              </pre>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
