import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  getCategoryAffixCaps,
  hasCategoryRequirements,
  hasEquipmentSpiritFilter,
  isArmourDefenseCategory,
  isAttackWeaponCategory,
  isSocketableCategory,
  isWaystoneCategory,
} from '../data/categories';
import {
  AppItemMode,
  CorruptedOption,
  CurrencyOption,
  CustomFormulaMode,
  CustomTargetN,
  DefenseSubtype,
  ItemCategoryMeta,
  ItemRarityOption,
  ListingStatusOption,
  Poe2TradePayload,
  QuickTradeFilters,
  SavedCustomConfig,
  SortOption,
  ThresholdSettings,
} from '../types/poe2';
import { CustomSummaryResult } from '../utils/customModeEngine';
import {
  EquipmentFilterField,
  getAvailableSortOptions,
} from '../utils/holisticEngine';
import { ActiveCountGroupInfo, getCountGroupStyle } from '../utils/modConstraintMode';
import {
  resolveSafeModifiersRange,
  resolveSafeSocketRange,
  resolveSafeWaystoneTierRange,
} from '../utils/numberInput';
import { WeightedSumTierEstimate } from '../utils/tierEstimator';
import {
  POE2_TRADE_STAT_FILTER_BUDGET,
  countEmittedTradeStatFilters,
  deriveMaxIlvlFromCharLevel,
  parsePositiveIntFilter,
} from '../utils/tradeUrlBuilder';
import { UniqueDeltaCalculationResult } from '../utils/uniqueMath';
import {
  ThresholdCalculationResult,
  formatNumberCompact,
  parseWaystoneMinScore,
} from '../utils/weightCalculator';
import { PerfectionSlider } from './PerfectionSlider';

interface TradeFiltersPanelProps {
  itemMode?: AppItemMode;
  uniqueCalc?: UniqueDeltaCalculationResult;
  uniquePerfectionPct?: number;
  uniqueManualMinOverride?: string;
  uniqueIsMinCleared?: boolean;
  uniqueMaxRolledMods?: number;
  uniqueTargetMatchedMods?: number;
  onUniqueTargetMatchedModsChange?: (n: number) => void;
  onUniquePerfectionChange?: (patch: {
    perfectionPct?: number;
    manualMinOverride?: string;
    isMinCleared?: boolean;
  }) => void;
  customFormula?: CustomFormulaMode;
  customTargetN?: CustomTargetN;
  customPerfectionPct?: number;
  customManualMinOverride?: string;
  customIsMinCleared?: boolean;
  customSummary?: CustomSummaryResult;
  onCustomSettingsChange?: (
    patch: Partial<
      Pick<
        SavedCustomConfig,
        'formula' | 'targetN' | 'perfectionPct' | 'manualMinOverride' | 'isMinCleared'
      >
    >
  ) => void;
  category: ItemCategoryMeta | null;
  defenseSubtype: DefenseSubtype;
  holisticAutoFields?: Set<EquipmentFilterField>;
  weightedSumTierEstimate?: WeightedSumTierEstimate | null;
  maxIlvl: number;
  mappedSelectedCount: number;
  weightedModCount: number;
  waystoneBonusCount?: number;
  waystonePenaltyCount?: number;
  requiredModCount: number;
  notModCount: number;
  countModCount: number;
  activeCountGroups: ActiveCountGroupInfo[];
  totalSelectedCount: number;
  thresholdSettings: ThresholdSettings;
  thresholdCalc: ThresholdCalculationResult;
  filters: QuickTradeFilters;
  availableLeagues: string[];
  isRefreshingLeagues: boolean;
  leagueFeedback: { type: 'success' | 'warning'; message: string } | null;
  hasEmptyPrefixStat: boolean;
  hasEmptySuffixStat: boolean;
  hasModifiersStat?: boolean;
  payload: Poe2TradePayload;
  tradeUrl: string;
  onThresholdChange: (patch: Partial<ThresholdSettings>) => void;
  onCountGroupMinChange: (group: number, min: number) => void;
  onFiltersChange: (patch: Partial<QuickTradeFilters>) => void;
  onRefreshLeagues: () => void;
  onAddCustomLeague: (leagueName: string) => void;
}

const CURRENCY_OPTIONS: Array<{ value: CurrencyOption; label: string }> = [
  { value: '', label: 'Exalted Orb Equivalent' },
  { value: 'exalted', label: 'Exalted Orb' },
  { value: 'divine', label: 'Divine Orb' },
  { value: 'chaos', label: 'Chaos Orb' },
  { value: 'alch', label: 'Orb of Alchemy' },
  { value: 'regal', label: 'Regal Orb' },
];

const STATUS_OPTIONS: Array<{ value: ListingStatusOption; label: string }> = [
  { value: 'available', label: 'Instant Buyout and In Person' },
  { value: 'securable', label: 'Instant Buyout' },
  { value: 'onlineleague', label: 'In Person (Online in League)' },
  { value: 'online', label: 'In Person (Online)' },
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

const COMPACT_NUM_INPUT =
  'w-full px-1.5 py-1 h-7 text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5c5a54] focus:border-[#c89b3c] focus:outline-none';

const COMPACT_SOCKET_INPUT =
  'w-full px-1 py-1 h-7 text-center text-[11px] font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#5c5a54] focus:border-[#c89b3c] focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none';

const COMPACT_SOCKET_CONFLICT_INPUT =
  'w-full px-1 py-1 h-7 text-center text-[11px] font-mono tabular-nums rounded bg-[#1b150e] border border-[#f59e0b]/80 text-[#fde68a] placeholder:text-[#5c5a54] focus:border-[#fbbf24] focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none';

const COMPACT_AUTO_NUM_INPUT =
  'w-full px-1.5 py-1 h-7 text-xs font-mono tabular-nums rounded bg-[#181510] border border-[#c89b3c]/65 text-[#f7dca0] placeholder:text-[#5c5a54] focus:border-[#e0b455] focus:outline-none';

const SORT_META: Record<SortOption, { compact: string; wide: string; title: string }> = {
  weight_desc: { compact: 'W.Sum', wide: 'Weighted Sum (Desc)', title: 'Sort by Weighted Sum (Descending)' },
  price_asc: { compact: 'Price', wide: 'Price (Asc)', title: 'Sort by Price (Ascending)' },
  ar_desc: { compact: 'AR', wide: 'Armour', title: 'Sort by Armour (Descending)' },
  ev_desc: { compact: 'EV', wide: 'Evasion', title: 'Sort by Evasion Rating (Descending)' },
  es_desc: { compact: 'ES', wide: 'ES', title: 'Sort by Energy Shield (Descending)' },
  pdps_desc: { compact: 'pDPS', wide: 'pDPS', title: 'Sort by Physical DPS (Descending)' },
  edps_desc: { compact: 'eDPS', wide: 'eDPS', title: 'Sort by Elemental DPS (Descending)' },
  dps_desc: { compact: 'DPS', wide: 'DPS', title: 'Sort by Total DPS (Descending)' },
};

export const TradeFiltersPanel: React.FC<TradeFiltersPanelProps> = ({
  itemMode = 'rare',
  uniqueCalc,
  uniquePerfectionPct = 80,
  uniqueManualMinOverride = '',
  uniqueIsMinCleared = false,
  uniqueMaxRolledMods = 4,
  uniqueTargetMatchedMods = 4,
  onUniqueTargetMatchedModsChange,
  onUniquePerfectionChange,
  customFormula = 'standard',
  customTargetN = 4,
  customPerfectionPct = 70,
  customManualMinOverride = '',
  customIsMinCleared = false,
  customSummary,
  onCustomSettingsChange,
  category,
  defenseSubtype,
  holisticAutoFields,
  weightedSumTierEstimate,
  maxIlvl,
  mappedSelectedCount,
  weightedModCount,
  waystoneBonusCount = 0,
  waystonePenaltyCount = 0,
  requiredModCount,
  notModCount,
  countModCount,
  activeCountGroups,
  totalSelectedCount,
  thresholdSettings,
  thresholdCalc,
  filters,
  availableLeagues,
  isRefreshingLeagues,
  leagueFeedback,
  hasEmptyPrefixStat,
  hasEmptySuffixStat,
  hasModifiersStat = true,
  payload,
  tradeUrl,
  onThresholdChange,
  onCountGroupMinChange,
  onFiltersChange,
  onRefreshLeagues,
  onAddCustomLeague,
}) => {
  const isUniqueMode = itemMode === 'unique';
  const isCustomMode = itemMode === 'custom';
  const isVariablePoolUnique = isUniqueMode && Boolean(uniqueCalc?.isVariableModPool);
  const affixCaps = category
    ? getCategoryAffixCaps(category)
    : { maxPrefixes: 3, maxSuffixes: 3, maxExplicitMods: 6 };
  const maxExplicitMods = affixCaps.maxExplicitMods;
  const targetNOptions = Array.from({ length: maxExplicitMods }, (_, idx) => idx + 1);
  const uniqueTargetNOptions = Array.from(
    { length: Math.max(1, Math.min(6, uniqueMaxRolledMods)) },
    (_, idx) => idx + 1
  );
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

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(formattedJson);
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      setCopiedJson(false);
    }
  };

  const hasAnyConstraint = requiredModCount > 0 || notModCount > 0 || countModCount > 0;
  const isFilterOnlyQuery = weightedModCount === 0 && hasAnyConstraint;
  const parsedReqLvl = parsePositiveIntFilter(filters.maxReqLvl, 100);
  const derivedIlvlFromReqLvl = deriveMaxIlvlFromCharLevel(filters.maxReqLvl ?? '');
  const showAutoSyncedIlvlHint =
    parsedReqLvl !== null && derivedIlvlFromReqLvl !== null && maxIlvl === derivedIlvlFromReqLvl;
  const socketRange = resolveSafeSocketRange(filters.minSockets, filters.maxSockets);
  const modifiersRange = resolveSafeModifiersRange(filters.modifiersMin, filters.modifiersMax);
  const waystoneTierRange = resolveSafeWaystoneTierRange(
    filters.waystoneTierMin,
    filters.waystoneTierMax
  );
  const isWaystone = !isCustomMode && category ? isWaystoneCategory(category) : false;
  const isNotOnlyQuery =
    weightedModCount === 0 && notModCount > 0 && requiredModCount === 0 && countModCount === 0;

  const minInputDisplayValue =
    isFilterOnlyQuery || thresholdSettings.isMinCleared
      ? ''
      : thresholdSettings.manualMinOverride !== ''
        ? thresholdSettings.manualMinOverride
        : weightedModCount > 0
          ? String(thresholdCalc.calculatedMin)
          : '';

  const headerCounterParts: string[] = [];
  if (hasAnyConstraint) {
    headerCounterParts.push(`${weightedModCount} weighted`);
    if (requiredModCount > 0) headerCounterParts.push(`${requiredModCount} req`);
    if (notModCount > 0) headerCounterParts.push(`${notModCount} not`);
    if (countModCount > 0) headerCounterParts.push(`${countModCount} count`);
  }
  const headerCounterText = hasAnyConstraint
    ? headerCounterParts.join(' · ')
    : `${mappedSelectedCount} mapped ${mappedSelectedCount === 1 ? 'mod' : 'mods'}`;

  const emittedTradeStatCount = countEmittedTradeStatFilters(payload);
  const statBudgetBadgeClass =
    emittedTradeStatCount > POE2_TRADE_STAT_FILTER_BUDGET
      ? 'bg-[#2d1216] border-[#9b2c38] text-[#fda4af]'
      : emittedTradeStatCount >= 31
        ? 'bg-[#291e0e] border-[#7a5219] text-[#fbbf24]'
        : emittedTradeStatCount > 0
          ? 'bg-[#102019] border-[#244e3c] text-[#6ee7b7]'
          : 'bg-[#16161f] border-[#2a2a36] text-[#85827a]';
  const statBudgetTooltip =
    emittedTradeStatCount > POE2_TRADE_STAT_FILTER_BUDGET
      ? 'PoE 2 Trade rejects queries exceeding ~35 stat filters — trim low-impact mods to stay under budget'
      : `${headerCounterText} · ${emittedTradeStatCount} of ~${POE2_TRADE_STAT_FILTER_BUDGET} PoE 2 Trade stat filter budget`;

  const renderStatBudgetBadge = () => (
    <span
      data-testid="trade-stat-budget-badge"
      data-budget-state={
        emittedTradeStatCount > POE2_TRADE_STAT_FILTER_BUDGET
          ? 'over'
          : emittedTradeStatCount >= 31
            ? 'warn'
            : 'ok'
      }
      title={statBudgetTooltip}
      className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold tabular-nums leading-none whitespace-nowrap shrink-0 ${statBudgetBadgeClass}`}
    >
      {emittedTradeStatCount} / {POE2_TRADE_STAT_FILTER_BUDGET} stats
    </span>
  );

  const waystoneMinScoreRaw = thresholdSettings.waystoneMinScore ?? '';
  const parsedWaystoneMin = parseWaystoneMinScore(waystoneMinScoreRaw);

  return (
    <aside
      aria-label="Weighted Sum Threshold and Quick Trade Filters"
      data-testid="trade-filters-aside"
      className="space-y-1.5"
    >
      {/* Weighted Sum Threshold Card (Custom / Unique / Waystone / Rare) */}
      {isCustomMode ? (
        <div
          data-testid="custom-weighted-sum-card"
          className="rounded-lg border border-[#2a3448] bg-[#131318] p-2 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-1.5">
            <h2 className="font-display text-[13px] font-semibold text-[#93c5fd] tracking-wide whitespace-nowrap shrink-0">
              Custom Weighted Sum
            </h2>
            {renderStatBudgetBadge()}
          </div>

          {/* Formula Selector: Standard (100/Max) | Span (100/(Max-Min)) */}
          <div>
            <span className="block text-[10.5px] text-[#9c9990] mb-0.5">Weight Formula</span>
            <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-[#0e0e13] border border-[#22222c]">
              <button
                type="button"
                data-testid="custom-formula-standard"
                aria-pressed={customFormula === 'standard'}
                onClick={() =>
                  onCustomSettingsChange?.({
                    formula: 'standard',
                    manualMinOverride: '',
                    isMinCleared: false,
                  })
                }
                title="Standard Rare/Pool formula: w = (100 × Mult) / Max"
                className={`py-0.5 px-1 text-[10.5px] font-mono rounded transition-colors cursor-pointer whitespace-nowrap truncate ${
                  customFormula === 'standard'
                    ? 'bg-[#c89b3c] text-[#0c0c0e] font-semibold'
                    : 'text-[#a8a49a] hover:text-[#ecebe6] hover:bg-[#1c1c25]'
                }`}
              >
                Standard (100/Max)
              </button>
              <button
                type="button"
                data-testid="custom-formula-span"
                aria-pressed={customFormula === 'span'}
                onClick={() =>
                  onCustomSettingsChange?.({
                    formula: 'span',
                    manualMinOverride: '',
                    isMinCleared: false,
                  })
                }
                title="Span / Unique Delta formula: w = (100 × Mult) / (Max − Min)"
                className={`py-0.5 px-1 text-[10.5px] font-mono rounded transition-colors cursor-pointer whitespace-nowrap truncate ${
                  customFormula === 'span'
                    ? 'bg-[#c89b3c] text-[#0c0c0e] font-semibold'
                    : 'text-[#a8a49a] hover:text-[#ecebe6] hover:bg-[#1c1c25]'
                }`}
              >
                Span (100/Range)
              </button>
            </div>
          </div>

          {/* Target Matched Mods (N): 1 | 2 | 3 | 4 | 5 | 6 | All */}
          <div>
            <div className="flex items-center justify-between text-[10.5px] mb-0.5">
              <span className="text-[#b7b4aa]">Target Matched Mods (N)</span>
              {customSummary &&
                customSummary.weightedActiveCount > 0 &&
                customTargetN !== 'all' &&
                customSummary.effectiveN < customTargetN && (
                  <span className="text-[10px] font-mono text-[#c89b3c]">
                    capped at {customSummary.effectiveN}
                  </span>
                )}
            </div>
            <div
              data-testid="custom-target-n-grid"
              className="grid grid-cols-7 gap-0.5 p-0.5 rounded-md bg-[#0e0e13] border border-[#22222c]"
            >
              {([1, 2, 3, 4, 5, 6, 'all'] as CustomTargetN[]).map((opt) => {
                const active = customTargetN === opt;
                return (
                  <button
                    key={String(opt)}
                    type="button"
                    data-testid={`custom-target-n-${String(opt)}`}
                    aria-pressed={active}
                    onClick={() =>
                      onCustomSettingsChange?.({
                        targetN: opt,
                        manualMinOverride: '',
                        isMinCleared: false,
                      })
                    }
                    className={`py-0.5 text-[11px] font-mono tabular-nums rounded transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#c89b3c] text-[#0c0c0e] font-semibold'
                        : 'text-[#a8a49a] hover:text-[#ecebe6] hover:bg-[#1c1c25]'
                    }`}
                  >
                    {opt === 'all' ? 'All' : opt}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Target Perfection % */}
          <div>
            <div className="flex items-center justify-between text-[11px] mb-0.5">
              <label htmlFor="custom-perfection-pct-input" className="text-[#b7b4aa]">
                Target Perfection %
              </label>
              <div className="flex items-center gap-1">
                <input
                  id="custom-perfection-pct-input"
                  data-testid="custom-perfection-pct-input"
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  value={customPerfectionPct}
                  onChange={(e) => {
                    const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                    onCustomSettingsChange?.({
                      perfectionPct: val,
                      manualMinOverride: '',
                      isMinCleared: false,
                    });
                  }}
                  className="w-14 px-1.5 py-0.5 text-right text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
                />
                <span className="text-[11px] font-mono text-[#9c9990]">%</span>
              </div>
            </div>
            <PerfectionSlider
              value={customPerfectionPct}
              onChange={(pct) =>
                onCustomSettingsChange?.({
                  perfectionPct: pct,
                  manualMinOverride: '',
                  isMinCleared: false,
                })
              }
              ariaLabel="Custom perfection target slider"
              testId="custom-perfection-slider"
              title="Drag 0–100% to dial in your Custom Weighted Sum Min threshold"
            />
          </div>

          {/* Score Readout + Min Threshold */}
          <div className="pt-1.5 border-t border-[#22222c] space-y-1">
            <div className="flex items-center justify-between text-[11px] text-[#9c9990]">
              <span>
                {customSummary?.useSpanBounds
                  ? 'Roll Range'
                  : `Top-${customSummary?.effectiveN || (customTargetN === 'all' ? 'All' : customTargetN)} Theoretical Max`}
              </span>
              <span
                data-testid="custom-score-max-readout"
                className="font-mono tabular-nums text-[#dcd9d0]"
              >
                {customSummary?.useSpanBounds
                  ? `${customSummary.sMin.toFixed(0)} → ${customSummary.sMax.toFixed(0)} pts`
                  : `${formatNumberCompact(customSummary?.topNMax ?? 0)} pts`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="custom-manual-min-override"
                className="text-[11px] text-[#b7b4aa] whitespace-nowrap"
              >
                Min Threshold
              </label>
              <div className="relative flex-1">
                {(() => {
                  const hasWeighted = (customSummary?.weightedActiveCount ?? 0) > 0;
                  const displayVal =
                    !hasWeighted || customIsMinCleared
                      ? ''
                      : customManualMinOverride !== ''
                        ? customManualMinOverride
                        : customPerfectionPct > 0 && customSummary
                          ? String(customSummary.calculatedMin)
                          : '';
                  return (
                    <>
                      <input
                        id="custom-manual-min-override"
                        data-testid="custom-min-threshold-input"
                        type="text"
                        inputMode="decimal"
                        placeholder="No min (omitted)"
                        value={displayVal}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val.trim() === '') {
                            onCustomSettingsChange?.({
                              manualMinOverride: '',
                              isMinCleared: true,
                            });
                          } else {
                            onCustomSettingsChange?.({
                              manualMinOverride: val,
                              isMinCleared: false,
                            });
                          }
                        }}
                        className="w-full pl-2 pr-6 py-1 h-7 text-right text-xs font-mono font-semibold tabular-nums rounded bg-[#0e0e13] border border-[#343444] text-[#e0b455] placeholder:text-[#66645e] placeholder:font-normal focus:border-[#c89b3c] focus:outline-none"
                      />
                      {displayVal !== '' && (
                        <button
                          type="button"
                          onClick={() =>
                            onCustomSettingsChange?.({
                              manualMinOverride: '',
                              isMinCleared: true,
                            })
                          }
                          aria-label="Clear custom minimum threshold"
                          title="Clear Min (omits value.min from Trade payload)"
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-[#85827a] hover:text-[#f87171] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>

            <div className="flex items-center justify-between gap-1.5 text-[10.5px] text-[#7a7870]">
              <span className="truncate">
                {(customSummary?.weightedActiveCount ?? 0) === 0
                  ? 'Add or enable weighted rows to score'
                  : customIsMinCleared
                    ? 'Min omitted from Trade query'
                    : customSummary?.isManualOverride
                      ? 'Manual override'
                      : customPerfectionPct <= 0
                        ? 'Min omitted at 0%'
                        : customSummary?.useSpanBounds
                          ? `Exact ${customPerfectionPct}% span roll`
                          : 'Auto from top N'}
              </span>
              {(customSummary?.weightedActiveCount ?? 0) > 0 &&
                (customIsMinCleared || customSummary?.isManualOverride) &&
                customPerfectionPct > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onCustomSettingsChange?.({
                        manualMinOverride: '',
                        isMinCleared: false,
                      })
                    }
                    className="text-[#c89b3c] hover:underline cursor-pointer shrink-0 ml-1"
                  >
                    Auto ({customSummary?.calculatedMin})
                  </button>
                )}
            </div>

            {(customSummary?.manualActiveCount ?? 0) > 0 && (
              <div
                data-testid="custom-manual-excluded-hint"
                className="flex items-center gap-1.5 px-1.5 py-1 rounded bg-[#231b0e] border border-[#6e5220]/70 text-[10px] text-[#fbbf24]"
              >
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span className="truncate">
                  {customSummary!.manualActiveCount} manual{' '}
                  {customSummary!.manualActiveCount === 1 ? 'row' : 'rows'} excluded from Trade query
                </span>
              </div>
            )}
          </div>
        </div>
      ) : isUniqueMode ? (
        <div
          data-testid="unique-perfection-card"
          className="rounded-lg border border-[#3a2a1d] bg-[#131318] p-2 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-1.5">
            <h2 className="font-display text-[13px] font-semibold text-[#f4b06b] tracking-wide whitespace-nowrap shrink-0">
              Unique Perfection
            </h2>
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                data-testid="unique-perfection-header-counter"
                className="text-[10px] font-mono tabular-nums text-[#9c9990] leading-tight whitespace-nowrap"
                title={headerCounterText}
              >
                {hasAnyConstraint
                  ? [
                      `${weightedModCount}w`,
                      ...(requiredModCount > 0 ? [`${requiredModCount}r`] : []),
                      ...(notModCount > 0 ? [`${notModCount}n`] : []),
                    ].join('·')
                  : `${mappedSelectedCount}m`}
              </span>
              {renderStatBudgetBadge()}
            </div>
          </div>

          {/* Target Matched Mods (N) — Variable-Mod-Pool Uniques ONLY (e.g. Heart of the Well: 1..4) */}
          {isVariablePoolUnique && (
            <div>
              <div className="flex items-center justify-between text-[10.5px] mb-0.5">
                <span className="text-[#b7b4aa]">Target Matched Mods (N)</span>
                {uniqueCalc &&
                  uniqueCalc.weightedStatCount > 0 &&
                  uniqueCalc.effectiveN < uniqueTargetMatchedMods && (
                    <span className="text-[10px] font-mono text-[#c89b3c]">
                      capped at {uniqueCalc.effectiveN}
                    </span>
                  )}
              </div>
              <div
                data-testid="unique-target-n-grid"
                className={`grid ${uniqueTargetNOptions.length <= 4 ? 'grid-cols-4' : 'grid-cols-6'} gap-1 p-0.5 rounded-md bg-[#0e0e13] border border-[#22222c]`}
              >
                {uniqueTargetNOptions.map((n) => {
                  const active = uniqueTargetMatchedMods === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      data-testid={`unique-target-n-${n}`}
                      aria-pressed={active}
                      onClick={() => {
                        onUniqueTargetMatchedModsChange?.(n);
                        onUniquePerfectionChange?.({
                          manualMinOverride: '',
                          isMinCleared: false,
                        });
                      }}
                      className={`py-0.5 text-xs font-mono tabular-nums rounded transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#ea580c] text-[#0c0c0e] font-semibold'
                          : 'text-[#a8a49a] hover:text-[#ecebe6] hover:bg-[#1c1c25]'
                      }`}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Target Perfection % Slider + Numeric Input */}
          <div>
            <div className="flex items-center justify-between text-[11px] mb-1">
              <label htmlFor="unique-perfection-pct-input" className="text-[#b7b4aa]">
                Target Perfection %
              </label>
              <div className="flex items-center gap-1">
                <input
                  id="unique-perfection-pct-input"
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  value={uniquePerfectionPct}
                  onChange={(e) => {
                    const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                    onUniquePerfectionChange?.({
                      perfectionPct: val,
                      manualMinOverride: '',
                      isMinCleared: false,
                    });
                  }}
                  className="w-14 px-1.5 py-0.5 text-right text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
                />
                <span className="text-[11px] font-mono text-[#9c9990]">%</span>
              </div>
            </div>

            <div className="flex items-center">
              <PerfectionSlider
                value={uniquePerfectionPct}
                onChange={(pct) =>
                  onUniquePerfectionChange?.({
                    perfectionPct: pct,
                    manualMinOverride: '',
                    isMinCleared: false,
                  })
                }
                ariaLabel="Unique perfection target slider"
                testId="unique-perfection-slider"
                title="Drag 0–100% to dial in your Unique Roll Perfection threshold (0% omits Min and sorts by best roll)"
              />
            </div>
          </div>

          {/* Roll Range / Top-N Max + Min Threshold */}
          <div className="pt-1.5 border-t border-[#22222c] space-y-1">
            <div className="flex items-center justify-between text-[11px] text-[#9c9990]">
              <span>
                {isVariablePoolUnique
                  ? `Top-${uniqueCalc?.effectiveN || uniqueTargetMatchedMods} Theoretical Max`
                  : 'Roll Range'}
              </span>
              <span
                data-testid="unique-roll-range-readout"
                className="font-mono tabular-nums text-[#dcd9d0]"
              >
                {isVariablePoolUnique
                  ? `${formatNumberCompact(uniqueCalc?.topNMax ?? 0)} pts`
                  : uniqueCalc && uniqueCalc.weightedStatCount > 0
                    ? `${uniqueCalc.sMin.toFixed(0)} → ${uniqueCalc.sMax.toFixed(0)} pts`
                    : '0 → 0 pts'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="unique-manual-min-override"
                className="text-[11px] text-[#b7b4aa] whitespace-nowrap"
              >
                Min Threshold
              </label>
              <div className="relative flex-1">
                {(() => {
                  const hasWeighted = (uniqueCalc?.weightedStatCount ?? 0) > 0;
                  const displayVal =
                    !hasWeighted || uniqueIsMinCleared
                      ? ''
                      : uniqueManualMinOverride !== ''
                        ? uniqueManualMinOverride
                        : uniquePerfectionPct > 0 && uniqueCalc
                          ? String(uniqueCalc.calculatedMin)
                          : '';
                  return (
                    <>
                      <input
                        id="unique-manual-min-override"
                        data-testid="unique-min-threshold-input"
                        type="text"
                        inputMode="decimal"
                        placeholder="No min (sorted)"
                        value={displayVal}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val.trim() === '') {
                            onUniquePerfectionChange?.({
                              manualMinOverride: '',
                              isMinCleared: true,
                            });
                          } else {
                            onUniquePerfectionChange?.({
                              manualMinOverride: val,
                              isMinCleared: false,
                            });
                          }
                        }}
                        className="w-full pl-2 pr-6 py-1 h-7 text-right text-xs font-mono font-semibold tabular-nums rounded bg-[#0e0e13] border border-[#343444] text-[#e0b455] placeholder:text-[#66645e] placeholder:font-normal focus:border-[#c89b3c] focus:outline-none"
                      />
                      {displayVal !== '' && (
                        <button
                          type="button"
                          onClick={() =>
                            onUniquePerfectionChange?.({
                              manualMinOverride: '',
                              isMinCleared: true,
                            })
                          }
                          aria-label="Clear unique minimum threshold"
                          title="Clear Min (omits value.min from Trade payload)"
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-[#85827a] hover:text-[#f87171] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>

            <div className="flex items-center justify-between gap-1.5 text-[10.5px] text-[#7a7870]">
              <span className="truncate">
                {(uniqueCalc?.weightedStatCount ?? 0) === 0
                  ? 'Select rollable stats to score'
                  : uniqueIsMinCleared
                    ? 'No min (sorted by best roll)'
                    : uniqueCalc?.isManualOverride
                      ? 'Manual override'
                      : uniquePerfectionPct <= 0
                        ? 'No min (sorted at 0%)'
                        : isVariablePoolUnique
                          ? 'Auto from top N'
                          : `Exact ${uniquePerfectionPct}% delta roll`}
              </span>
              {(uniqueCalc?.weightedStatCount ?? 0) > 0 &&
                (uniqueIsMinCleared || uniqueCalc?.isManualOverride) &&
                uniquePerfectionPct > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onUniquePerfectionChange?.({
                        manualMinOverride: '',
                        isMinCleared: false,
                      })
                    }
                    className="text-[#c89b3c] hover:underline cursor-pointer shrink-0 ml-1"
                  >
                    Auto ({uniqueCalc?.calculatedMin})
                  </button>
                )}
            </div>
          </div>

          {/* Compact COUNT GROUPS Sub-Row (when Vaal Implicits use COUNT) */}
          {activeCountGroups.length > 0 && (
            <div
              data-testid="count-groups-panel"
              className="pt-1.5 border-t border-[#22222c] space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#9c9990]">
                  Count Groups
                </span>
                <span className="text-[10px] text-[#6f6d66]">Min matches</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {activeCountGroups.map((cg) => {
                  const style = getCountGroupStyle(cg.group);
                  return (
                    <div
                      key={cg.group}
                      data-testid={`count-group-pill-${cg.group}`}
                      className={`inline-flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded border text-[10px] font-mono ${style.pillClass}`}
                    >
                      <span className="font-semibold whitespace-nowrap">{style.label}</span>
                      <span className="opacity-80 text-[9.5px] whitespace-nowrap">
                        ({cg.memberCount})
                      </span>
                      <label
                        htmlFor={`count-group-min-${cg.group}`}
                        className="text-[9.5px] text-[#d6d3cb] ml-0.5"
                      >
                        Min
                      </label>
                      <input
                        id={`count-group-min-${cg.group}`}
                        data-testid={`count-group-min-input-${cg.group}`}
                        type="number"
                        min={1}
                        max={cg.memberCount}
                        step={1}
                        value={cg.effectiveMin}
                        onChange={(e) => {
                          const parsed = Math.floor(Number(e.target.value));
                          const clamped = Number.isFinite(parsed)
                            ? Math.max(1, Math.min(cg.memberCount, parsed))
                            : 1;
                          onCountGroupMinChange(cg.group, clamped);
                        }}
                        aria-label={`${style.label} minimum matches`}
                        className="w-10 px-1 py-0 h-5 text-right text-[11px] font-mono tabular-nums rounded bg-[#0c0c10] border border-current/40 text-[#f5f3ec] focus:outline-none focus:border-current"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : isWaystone ? (
        <div
          data-testid="waystone-score-card"
          className="rounded-lg border border-[#272731] bg-[#131318] p-2 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-1.5">
            <h2 className="font-display text-[13px] font-semibold text-[#e5d8b8] tracking-wide whitespace-nowrap shrink-0">
              Waystone Score
            </h2>
            {renderStatBudgetBadge()}
          </div>

          {/* Min Score (Optional) signed input — blank by default so Trade sorts best-first */}
          <div className="flex items-center gap-2">
            <label
              htmlFor="waystone-min-score-input"
              className="text-[11px] text-[#b7b4aa] whitespace-nowrap"
            >
              Min Score (Optional)
            </label>
            <div className="relative flex-1">
              <input
                id="waystone-min-score-input"
                data-testid="waystone-min-score-input"
                type="text"
                inputMode="decimal"
                placeholder="Any (sort only)"
                value={waystoneMinScoreRaw}
                onChange={(e) =>
                  onThresholdChange({
                    waystoneMinScore: e.target.value,
                  })
                }
                className="w-full pl-2 pr-6 py-1 h-7 text-right text-xs font-mono font-semibold tabular-nums rounded bg-[#0e0e13] border border-[#343444] text-[#e0b455] placeholder:text-[#66645e] placeholder:font-normal focus:border-[#c89b3c] focus:outline-none"
              />
              {waystoneMinScoreRaw.trim() !== '' && (
                <button
                  type="button"
                  data-testid="waystone-min-score-clear"
                  onClick={() => onThresholdChange({ waystoneMinScore: '' })}
                  aria-label="Clear Waystone Min Score"
                  title="Clear Min Score (sort by score only)"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-[#85827a] hover:text-[#f87171] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* 1-click quick-cutoff pills: Any | >= -100 | >= 0 | >= +100 */}
          <div
            data-testid="waystone-cutoff-pills"
            className="grid grid-cols-4 gap-1 p-0.5 rounded-md bg-[#0e0e13] border border-[#22222c]"
          >
            {(
              [
                { id: 'any', label: 'Any', val: '', match: parsedWaystoneMin === undefined },
                { id: 'neg100', label: '≥ -100', val: '-100', match: parsedWaystoneMin === -100 },
                { id: '0', label: '≥ 0', val: '0', match: parsedWaystoneMin === 0 },
                { id: 'pos100', label: '≥ +100', val: '100', match: parsedWaystoneMin === 100 },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                data-testid={`waystone-cutoff-${pill.id}`}
                aria-pressed={pill.match}
                onClick={() => onThresholdChange({ waystoneMinScore: pill.val })}
                className={`py-0.5 text-[11px] font-mono tabular-nums rounded transition-colors cursor-pointer whitespace-nowrap ${
                  pill.match
                    ? 'bg-[#c89b3c] text-[#0c0c0e] font-semibold'
                    : 'text-[#a8a49a] hover:text-[#ecebe6] hover:bg-[#1c1c25]'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {/* Compact breakdown line */}
          <div
            data-testid="waystone-score-breakdown"
            className="flex items-center justify-between gap-1.5 pt-1 border-t border-[#22222c] text-[10.5px] font-mono tabular-nums"
          >
            <span className="truncate flex items-center gap-1 min-w-0">
              <span className="text-[#6ee7b7]">+{waystoneBonusCount} bonus</span>
              <span className="text-[#5e5c56]">·</span>
              <span className="text-[#fca58a]">-{waystonePenaltyCount} penalty</span>
              <span className="text-[#5e5c56]">·</span>
              <span className="text-[#fda4af]">{notModCount} NOT</span>
            </span>
            {isNotOnlyQuery ? (
              <span data-testid="not-only-query-hint" className="text-[#fca5a5] shrink-0">
                Price (Asc)
              </span>
            ) : weightedModCount > 0 && parsedWaystoneMin === undefined ? (
              <span className="text-[#7a7870] shrink-0">Sort only</span>
            ) : null}
          </div>

          {/* Compact COUNT GROUPS Sub-Row (ONLY rendered when >= 1 active COUNT group exists) */}
          {activeCountGroups.length > 0 && (
            <div
              data-testid="count-groups-panel"
              className="pt-1.5 border-t border-[#22222c] space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#9c9990]">
                  Count Groups
                </span>
                <span className="text-[10px] text-[#6f6d66]">Min matches</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {activeCountGroups.map((cg) => {
                  const style = getCountGroupStyle(cg.group);
                  return (
                    <div
                      key={cg.group}
                      data-testid={`count-group-pill-${cg.group}`}
                      className={`inline-flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded border text-[10px] font-mono ${style.pillClass}`}
                    >
                      <span className="font-semibold whitespace-nowrap">{style.label}</span>
                      <span className="opacity-80 text-[9.5px] whitespace-nowrap">
                        ({cg.memberCount})
                      </span>
                      <label
                        htmlFor={`ws-count-group-min-${cg.group}`}
                        className="text-[9.5px] text-[#d6d3cb] ml-0.5"
                      >
                        Min
                      </label>
                      <input
                        id={`ws-count-group-min-${cg.group}`}
                        data-testid={`count-group-min-input-${cg.group}`}
                        type="number"
                        min={1}
                        max={cg.memberCount}
                        step={1}
                        value={cg.effectiveMin}
                        onChange={(e) => {
                          const parsed = Math.floor(Number(e.target.value));
                          const clamped = Number.isFinite(parsed)
                            ? Math.max(1, Math.min(cg.memberCount, parsed))
                            : 1;
                          onCountGroupMinChange(cg.group, clamped);
                        }}
                        aria-label={`${style.label} minimum matches`}
                        className="w-10 px-1 py-0 h-5 text-right text-[11px] font-mono tabular-nums rounded bg-[#0c0c10] border border-current/40 text-[#f5f3ec] focus:outline-none focus:border-current"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
      <div className="rounded-lg border border-[#272731] bg-[#131318] p-2 space-y-1.5">
        <div className="flex items-center justify-between gap-1.5">
          <h2 className="font-display text-[13px] font-semibold text-[#e5d8b8] tracking-wide whitespace-nowrap shrink-0">
            Weighted Sum Min
          </h2>
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              data-testid="weighted-sum-header-counter"
              className="text-[10px] font-mono tabular-nums text-[#9c9990] leading-tight truncate"
              title={headerCounterText}
            >
              {headerCounterText}
            </span>
            {renderStatBudgetBadge()}
          </div>
        </div>

        {/* Target Matched Mods (1..maxExplicitMods — 1-4 for Jewels, 1-6 for Gear) */}
        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="text-[#b7b4aa]">Target Matched Mods (N)</span>
            {totalSelectedCount > 0 && thresholdCalc.isUncappedByPseudo ? (
              <span
                className="text-[10.5px] font-mono text-[#93c5fd]"
                title={`Normalized Pseudo Mods cover multiple affixes + implicits, so N is uncapped up to ${maxExplicitMods}`}
              >
                pseudo · uncapped
              </span>
            ) : totalSelectedCount > 0 && thresholdCalc.effectiveN < thresholdSettings.targetMatchedMods ? (
              <span
                className="text-[10.5px] font-mono text-[#c89b3c]"
                title={
                  maxExplicitMods < 6 && category
                    ? `Capped at ${thresholdCalc.effectiveN} (${affixCaps.maxPrefixes} Pre + ${affixCaps.maxSuffixes} Suf max for ${category.label})`
                    : `Capped at ${thresholdCalc.effectiveN} based on selected weighted mods & prefix/suffix limits`
                }
              >
                capped at {thresholdCalc.effectiveN}
              </span>
            ) : null}
          </div>
          <div
            data-testid="target-matched-mods-grid"
            className={`grid ${maxExplicitMods <= 4 ? 'grid-cols-4' : 'grid-cols-6'} gap-1 p-0.5 rounded-md bg-[#0e0e13] border border-[#22222c]`}
          >
            {targetNOptions.map((n) => {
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
                  className={`py-0.5 text-xs font-mono tabular-nums rounded transition-colors cursor-pointer ${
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
          <div className="flex items-center justify-between text-[11px] mb-1">
            <label htmlFor="perfection-pct-input" className="text-[#b7b4aa]">
              Target Perfection %
            </label>
            <div className="flex items-center gap-1">
              <input
                id="perfection-pct-input"
                type="number"
                min="0"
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
                className="w-14 px-1.5 py-0.5 text-right text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
              />
              <span className="text-[11px] font-mono text-[#9c9990]">%</span>
            </div>
          </div>

          <div className="flex items-center">
            <PerfectionSlider
              value={thresholdSettings.targetPerfectionPct}
              onChange={(pct) =>
                onThresholdChange({
                  targetPerfectionPct: pct,
                  manualMinOverride: '',
                  isMinCleared: false,
                })
              }
              ariaLabel="Weighted sum target perfection slider"
              testId="weighted-sum-perfection-slider"
              title="Drag 0–100% to dial in your Weighted Sum Min target"
            />
          </div>
        </div>

        {/* Score Readout + Manual Min Override */}
        <div className="pt-1.5 border-t border-[#22222c] space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#9c9990]">
            <span>Top-{thresholdCalc.effectiveN || thresholdSettings.targetMatchedMods} Theoretical Max</span>
            <span className="font-mono tabular-nums text-[#dcd9d0]">
              {formatNumberCompact(thresholdCalc.maxScoreN)} pts
            </span>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="manual-min-override" className="text-[11px] text-[#b7b4aa] whitespace-nowrap">
              Min Threshold
            </label>
            <div className="relative flex-1">
              <input
                id="manual-min-override"
                type="text"
                inputMode="decimal"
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
                className="w-full pl-2 pr-6 py-1 h-7 text-right text-xs font-mono font-semibold tabular-nums rounded bg-[#0e0e13] border border-[#343444] text-[#e0b455] placeholder:text-[#66645e] placeholder:font-normal focus:border-[#c89b3c] focus:outline-none"
              />
              {minInputDisplayValue !== '' && (
                <button
                  type="button"
                  onClick={() => onThresholdChange({ manualMinOverride: '', isMinCleared: true })}
                  aria-label="Clear weighted sum minimum threshold"
                  title="Clear Min (omits value.min from Trade payload)"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-[#85827a] hover:text-[#f87171] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-1.5 text-[10.5px] text-[#7a7870]">
            <span className="truncate flex items-center gap-1 min-w-0">
              {isNotOnlyQuery ? (
                <span data-testid="not-only-query-hint" className="text-[#fca5a5]">
                  NOT-only filter · Price (Asc)
                </span>
              ) : isFilterOnlyQuery ? (
                <span>Filter-only (Weighted Sum omitted)</span>
              ) : thresholdSettings.isMinCleared ? (
                <span>Min omitted from Trade query</span>
              ) : thresholdCalc.isManualOverride ? (
                <>
                  <span>Manual</span>
                  {weightedSumTierEstimate && (
                    <>
                      <span>·</span>
                      <span
                        data-testid="weighted-sum-tier-readout"
                        title={weightedSumTierEstimate.tooltip}
                        className="font-mono text-[#a39f95] cursor-help underline decoration-dotted decoration-[#5b5952] underline-offset-2 truncate"
                      >
                        {weightedSumTierEstimate.label}
                      </span>
                    </>
                  )}
                </>
              ) : thresholdCalc.calculatedMin === 0 && weightedModCount > 0 ? (
                <span>Min omitted at 0%</span>
              ) : (
                <span>Auto from top N</span>
              )}
            </span>
            {!isFilterOnlyQuery &&
            (thresholdSettings.isMinCleared || thresholdCalc.isManualOverride) &&
            weightedModCount > 0 ? (
              <button
                type="button"
                onClick={() => onThresholdChange({ manualMinOverride: '', isMinCleared: false })}
                className="text-[#c89b3c] hover:underline cursor-pointer shrink-0 ml-1"
              >
                Auto ({thresholdCalc.calculatedMin})
              </button>
            ) : !isFilterOnlyQuery && !thresholdSettings.isMinCleared && weightedSumTierEstimate ? (
              <span
                data-testid="weighted-sum-tier-readout"
                title={weightedSumTierEstimate.tooltip}
                className="font-mono text-[#a39f95] cursor-help underline decoration-dotted decoration-[#5b5952] underline-offset-2 shrink-0 whitespace-nowrap"
              >
                {weightedSumTierEstimate.label}
              </span>
            ) : null}
          </div>
        </div>

        {/* Compact COUNT GROUPS Sub-Row (ONLY rendered when >= 1 active COUNT group exists) */}
        {activeCountGroups.length > 0 && (
          <div
            data-testid="count-groups-panel"
            className="pt-1.5 border-t border-[#22222c] space-y-1"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#9c9990]">
                Count Groups
              </span>
              <span className="text-[10px] text-[#6f6d66]">Min matches</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {activeCountGroups.map((cg) => {
                const style = getCountGroupStyle(cg.group);
                return (
                  <div
                    key={cg.group}
                    data-testid={`count-group-pill-${cg.group}`}
                    className={`inline-flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded border text-[10px] font-mono ${style.pillClass}`}
                  >
                    <span className="font-semibold whitespace-nowrap">
                      {style.label}
                    </span>
                    <span className="opacity-80 text-[9.5px] whitespace-nowrap">
                      ({cg.memberCount})
                    </span>
                    <label
                      htmlFor={`count-group-min-${cg.group}`}
                      className="text-[9.5px] text-[#d6d3cb] ml-0.5"
                    >
                      Min
                    </label>
                    <input
                      id={`count-group-min-${cg.group}`}
                      data-testid={`count-group-min-input-${cg.group}`}
                      type="number"
                      min={1}
                      max={cg.memberCount}
                      step={1}
                      value={cg.effectiveMin}
                      onChange={(e) => {
                        const parsed = Math.floor(Number(e.target.value));
                        const clamped = Number.isFinite(parsed)
                          ? Math.max(1, Math.min(cg.memberCount, parsed))
                          : 1;
                        onCountGroupMinChange(cg.group, clamped);
                      }}
                      aria-label={`${style.label} minimum matches`}
                      className="w-10 px-1 py-0 h-5 text-right text-[11px] font-mono tabular-nums rounded bg-[#0c0c10] border border-current/40 text-[#f5f3ec] focus:outline-none focus:border-current"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      )}

      {/* Quick Trade Filters Card */}
      <div className="rounded-lg border border-[#272731] bg-[#131318] p-2 space-y-1.5">
        <h2 className="font-display text-[13px] font-semibold text-[#e5d8b8] tracking-wide">
          Quick Trade Filters
        </h2>

        {/* League Dropdown + Refresh + Custom League */}
        <div>
          <div className="flex items-center justify-between mb-0.5">
            <label htmlFor="league-select" className="block text-[11px] text-[#b7b4aa]">
              League
            </label>
            <button
              type="button"
              onClick={onRefreshLeagues}
              disabled={isRefreshingLeagues}
              aria-label="Refresh active PoE 2 trade leagues"
              title="Refresh active PoE 2 trade leagues"
              className="inline-flex items-center gap-1 px-1 py-0 rounded text-[10.5px] text-[#9c9990] hover:text-[#e0b455] hover:bg-[#1e1e28] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`w-2.5 h-2.5 ${isRefreshingLeagues ? 'animate-spin text-[#c89b3c]' : ''}`}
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
            className="w-full px-2 py-1 h-7 text-xs rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
          >
            {dropdownLeagues.map((league) => (
              <option key={league} value={league}>
                {league}
              </option>
            ))}
            <option value={CUSTOM_LEAGUE_OPTION}>+ Custom league...</option>
          </select>

          {isAddingCustomLeague && (
            <form onSubmit={handleSaveCustomLeague} className="mt-1 flex items-center gap-1">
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
                className="flex-1 min-w-0 px-2 py-1 h-7 text-xs rounded bg-[#0e0e13] border border-[#c89b3c]/70 text-[#ecebe6] placeholder:text-[#66645e] focus:border-[#c89b3c] focus:outline-none"
              />
              <button
                type="submit"
                className="px-2 py-1 h-7 rounded text-xs font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] cursor-pointer whitespace-nowrap"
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
                className="p-1 rounded text-[#8f8c83] hover:text-[#ecebe6] hover:bg-[#1e1e28] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </form>
          )}

          {leagueFeedback && (
            <p
              role="status"
              className={`mt-0.5 text-[10.5px] leading-snug ${
                leagueFeedback.type === 'success' ? 'text-[#34d399]' : 'text-[#fbbf24]'
              }`}
            >
              {leagueFeedback.message}
            </p>
          )}
        </div>

        {/* Listing Status */}
        <div>
          <label htmlFor="listing-status-select" className="block text-[11px] text-[#b7b4aa] mb-0.5">
            Listing Status
          </label>
          <select
            id="listing-status-select"
            aria-label="Listing Status"
            value={filters.status}
            onChange={(e) => onFiltersChange({ status: e.target.value as ListingStatusOption })}
            className="w-full px-2 py-1 h-7 text-xs rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Max Price + Currency */}
        <div>
          <label htmlFor="max-price-input" className="block text-[11px] text-[#b7b4aa] mb-0.5">
            Max Price
          </label>
          <div className="flex gap-1.5">
            <input
              id="max-price-input"
              type="text"
              inputMode="decimal"
              placeholder="Any"
              value={filters.maxPrice}
              onChange={(e) => onFiltersChange({ maxPrice: e.target.value })}
              className="w-20 px-2 py-1 h-7 text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#66645e] focus:border-[#c89b3c] focus:outline-none"
            />
            <select
              aria-label="Currency type"
              value={filters.currency}
              onChange={(e) => onFiltersChange({ currency: e.target.value as CurrencyOption })}
              className="flex-1 min-w-0 px-2 py-1 h-7 text-xs rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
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
        <div className="grid grid-cols-2 gap-1.5">
          <div>
            <label htmlFor="item-rarity-select" className="block text-[11px] text-[#b7b4aa] mb-0.5">
              Item Rarity
            </label>
            {isUniqueMode ? (
              <div
                data-testid="unique-rarity-locked"
                title="Locked to Unique rarity in Unique Items mode"
                className="w-full px-2 h-7 text-xs font-semibold rounded bg-[#21150e] border border-[#ea580c]/55 text-[#f4b06b] flex items-center justify-between select-none"
              >
                <span>Unique</span>
                <span className="text-[9.5px] font-mono uppercase text-[#ea580c]/90">Locked</span>
              </div>
            ) : (
              <select
                id="item-rarity-select"
                aria-label="Item Rarity"
                value={filters.rarity ?? 'any'}
                onChange={(e) => onFiltersChange({ rarity: e.target.value as ItemRarityOption })}
                className="w-full px-1.5 py-1 h-7 text-xs rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
              >
                {RARITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <span className="block text-[11px] text-[#b7b4aa] mb-0.5">Corrupted</span>
            <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded-md bg-[#0e0e13] border border-[#22222c] h-7">
              {CORRUPTED_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onFiltersChange({ corrupted: opt.value })}
                  aria-pressed={filters.corrupted === opt.value}
                  className={`text-[10.5px] rounded transition-colors cursor-pointer whitespace-nowrap ${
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

        {/* Variable-Mod-Pool Unique Modifiers (Min / Max) — compact 1-line row */}
        {isVariablePoolUnique && (
          <div className="flex items-center justify-between gap-2" data-testid="unique-modifiers-row">
            <label
              htmlFor="modifiers-min-input"
              title={
                !hasModifiersStat
                  ? 'Import Trade stats with # Modifiers pseudo stat ID to enable'
                  : modifiersRange.hasConflict
                    ? 'Min Modifiers exceeds Max Modifiers — impossible Max is omitted from Trade payload'
                    : 'Total explicit modifiers (# Modifiers, e.g. 4 for 4-mod Heart of the Well)'
              }
              className="text-[11px] text-[#b7b4aa] whitespace-nowrap"
            >
              Modifiers
              {modifiersRange.hasConflict && (
                <span
                  data-testid="modifiers-conflict-hint"
                  className="ml-1 text-[9px] font-mono text-[#fbbf24]"
                >
                  Min&gt;Max
                </span>
              )}
            </label>
            <div className="grid grid-cols-2 gap-1 w-32">
              <input
                id="modifiers-min-input"
                data-testid="modifiers-min-input"
                aria-label="Min Modifiers"
                type="number"
                min="0"
                max="12"
                step="1"
                placeholder="Min"
                disabled={!hasModifiersStat}
                value={filters.modifiersMin ?? ''}
                onChange={(e) => onFiltersChange({ modifiersMin: e.target.value })}
                className={`${COMPACT_SOCKET_INPUT} ${!hasModifiersStat ? 'opacity-50' : ''}`}
              />
              <input
                id="modifiers-max-input"
                data-testid="modifiers-max-input"
                aria-label="Max Modifiers"
                type="number"
                min="0"
                max="12"
                step="1"
                placeholder="Max"
                disabled={!hasModifiersStat}
                value={filters.modifiersMax ?? ''}
                onChange={(e) => onFiltersChange({ modifiersMax: e.target.value })}
                className={`${modifiersRange.hasConflict ? COMPACT_SOCKET_CONFLICT_INPUT : COMPACT_SOCKET_INPUT} ${!hasModifiersStat ? 'opacity-50' : ''}`}
              />
            </div>
          </div>
        )}

        {/* Open Affix | Modifiers (Min / Max) — Compact 2-column row with zero extra vertical height (Rare / Craft & Custom modes) */}
        {!isUniqueMode && (
          <div className="grid grid-cols-2 gap-1.5" data-testid="open-affix-modifiers-row">
            <div>
              <span className="block text-[11px] text-[#b7b4aa] mb-0.5">Open Affix</span>
              <div className="grid grid-cols-2 gap-1">
                <label
                  className={`flex items-center justify-center gap-1 px-1 py-1 h-7 rounded border text-[11px] whitespace-nowrap cursor-pointer transition-colors ${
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
                    aria-label="Open Prefix"
                    checked={filters.openPrefix}
                    disabled={!hasEmptyPrefixStat}
                    onChange={(e) => onFiltersChange({ openPrefix: e.target.checked })}
                    className="accent-[#60a5fa] h-3 w-3 shrink-0"
                  />
                  <span>Prefix</span>
                </label>

                <label
                  className={`flex items-center justify-center gap-1 px-1 py-1 h-7 rounded border text-[11px] whitespace-nowrap cursor-pointer transition-colors ${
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
                    aria-label="Open Suffix"
                    checked={filters.openSuffix}
                    disabled={!hasEmptySuffixStat}
                    onChange={(e) => onFiltersChange({ openSuffix: e.target.checked })}
                    className="accent-[#34d399] h-3 w-3 shrink-0"
                  />
                  <span>Suffix</span>
                </label>
              </div>
            </div>

            <div>
              <label
                htmlFor="modifiers-min-input"
                title={
                  !hasModifiersStat
                    ? 'Import Trade stats with # Modifiers pseudo stat ID to enable'
                    : modifiersRange.hasConflict
                      ? 'Min Modifiers exceeds Max Modifiers — impossible Max is omitted from Trade payload'
                      : 'Total explicit modifiers (# Modifiers, 0–12) — e.g. Max 5 finds items with any open affix'
                }
                className="flex items-center justify-between gap-1 text-[11px] text-[#b7b4aa] mb-0.5"
              >
                <span>Modifiers</span>
                {modifiersRange.hasConflict && (
                  <span
                    data-testid="modifiers-conflict-hint"
                    className="text-[9px] font-mono text-[#fbbf24]"
                  >
                    Min&gt;Max
                  </span>
                )}
              </label>
              <div className="grid grid-cols-2 gap-1">
                <input
                  id="modifiers-min-input"
                  data-testid="modifiers-min-input"
                  aria-label="Min Modifiers"
                  type="number"
                  min="0"
                  max="12"
                  step="1"
                  placeholder="Min"
                  disabled={!hasModifiersStat}
                  title={
                    hasModifiersStat
                      ? 'Minimum total modifiers (0–12)'
                      : 'Import Trade stats with # Modifiers pseudo stat ID to enable'
                  }
                  value={filters.modifiersMin ?? ''}
                  onChange={(e) => onFiltersChange({ modifiersMin: e.target.value })}
                  className={`${COMPACT_SOCKET_INPUT} ${!hasModifiersStat ? 'opacity-50' : ''}`}
                />
                <input
                  id="modifiers-max-input"
                  data-testid="modifiers-max-input"
                  aria-label="Max Modifiers"
                  type="number"
                  min="0"
                  max="12"
                  step="1"
                  placeholder="Max"
                  disabled={!hasModifiersStat}
                  title={
                    !hasModifiersStat
                      ? 'Import Trade stats with # Modifiers pseudo stat ID to enable'
                      : modifiersRange.hasConflict
                        ? 'Max is below Min and will be omitted from Trade payload'
                        : 'Maximum total modifiers (0–12, e.g. 5 for any open affix)'
                  }
                  value={filters.modifiersMax ?? ''}
                  onChange={(e) => onFiltersChange({ modifiersMax: e.target.value })}
                  className={`${modifiersRange.hasConflict ? COMPACT_SOCKET_CONFLICT_INPUT : COMPACT_SOCKET_INPUT} ${!hasModifiersStat ? 'opacity-50' : ''}`}
                />
              </div>
            </div>
          </div>
        )}

        {/* Waystone Filters (official PoE 2 Trade `map_filters` — compact 2-row block, zero 1080p scrollbar) */}
        {isWaystone && (
          <div
            data-testid="waystone-filters-section"
            className="pt-1.5 border-t border-[#22222c] space-y-1"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11.5px] font-medium text-[#e5d8b8]">Waystone Filters</span>
              {waystoneTierRange.hasConflict && (
                <span
                  data-testid="waystone-tier-conflict-hint"
                  className="text-[9.5px] font-mono text-[#fbbf24]"
                >
                  Tier Min&gt;Max
                </span>
              )}
            </div>
            <div className="grid grid-cols-[1.45fr_1fr_0.9fr] gap-1">
              <div>
                <label
                  htmlFor="waystone-tier-min-input"
                  className="block text-[10px] text-[#9c9990] mb-0.5"
                >
                  Tier (1–16)
                </label>
                <div className="grid grid-cols-2 gap-0.5">
                  <input
                    id="waystone-tier-min-input"
                    data-testid="waystone-tier-min-input"
                    aria-label="Min Waystone Tier"
                    type="number"
                    min="1"
                    max="16"
                    step="1"
                    placeholder="Min"
                    title="Minimum Waystone Tier (1–16)"
                    value={filters.waystoneTierMin ?? ''}
                    onChange={(e) => onFiltersChange({ waystoneTierMin: e.target.value })}
                    className={COMPACT_SOCKET_INPUT}
                  />
                  <input
                    id="waystone-tier-max-input"
                    data-testid="waystone-tier-max-input"
                    aria-label="Max Waystone Tier"
                    type="number"
                    min="1"
                    max="16"
                    step="1"
                    placeholder="Max"
                    title={
                      waystoneTierRange.hasConflict
                        ? 'Max Tier is below Min Tier and will be omitted from Trade payload'
                        : 'Maximum Waystone Tier (1–16)'
                    }
                    value={filters.waystoneTierMax ?? ''}
                    onChange={(e) => onFiltersChange({ waystoneTierMax: e.target.value })}
                    className={
                      waystoneTierRange.hasConflict
                        ? COMPACT_SOCKET_CONFLICT_INPUT
                        : COMPACT_SOCKET_INPUT
                    }
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="waystone-drop-min-input"
                  className="block text-[10px] text-[#9c9990] mb-0.5"
                >
                  Drop %
                </label>
                <input
                  id="waystone-drop-min-input"
                  data-testid="waystone-drop-min-input"
                  aria-label="Min Waystone Drop Chance %"
                  type="number"
                  min="1"
                  step="1"
                  placeholder="Min"
                  title="Minimum Waystone Drop Chance % (map_bonus)"
                  value={filters.waystoneDropChanceMin ?? ''}
                  onChange={(e) => onFiltersChange({ waystoneDropChanceMin: e.target.value })}
                  className={COMPACT_NUM_INPUT}
                />
              </div>
              <div>
                <label
                  htmlFor="waystone-revives-min-input"
                  className="block text-[10px] text-[#9c9990] mb-0.5"
                >
                  Revives
                </label>
                <input
                  id="waystone-revives-min-input"
                  data-testid="waystone-revives-min-input"
                  aria-label="Min Revives Available"
                  type="number"
                  min="1"
                  max="6"
                  step="1"
                  placeholder="Min"
                  title="Minimum Revives Available (1–6)"
                  value={filters.waystoneRevivesMin ?? ''}
                  onChange={(e) => onFiltersChange({ waystoneRevivesMin: e.target.value })}
                  className={COMPACT_NUM_INPUT}
                />
              </div>
            </div>
            <div className="grid grid-cols-4 gap-1">
              <div>
                <label
                  htmlFor="waystone-pack-min-input"
                  className="block text-[10px] text-[#9c9990] mb-0.5"
                >
                  Pack %
                </label>
                <input
                  id="waystone-pack-min-input"
                  data-testid="waystone-pack-min-input"
                  aria-label="Min Pack Size %"
                  type="number"
                  min="1"
                  step="1"
                  placeholder="Min"
                  title="Minimum Monster Pack Size % (map_packsize)"
                  value={filters.waystonePackSizeMin ?? ''}
                  onChange={(e) => onFiltersChange({ waystonePackSizeMin: e.target.value })}
                  className={COMPACT_NUM_INPUT}
                />
              </div>
              <div>
                <label
                  htmlFor="waystone-rarity-min-input"
                  className="block text-[10px] text-[#9c9990] mb-0.5"
                >
                  Rarity %
                </label>
                <input
                  id="waystone-rarity-min-input"
                  data-testid="waystone-rarity-min-input"
                  aria-label="Min Item Rarity %"
                  type="number"
                  min="1"
                  step="1"
                  placeholder="Min"
                  title="Minimum Item Rarity % (map_iir)"
                  value={filters.waystoneItemRarityMin ?? ''}
                  onChange={(e) => onFiltersChange({ waystoneItemRarityMin: e.target.value })}
                  className={COMPACT_NUM_INPUT}
                />
              </div>
              <div>
                <label
                  htmlFor="waystone-rare-min-input"
                  className="block text-[10px] text-[#9c9990] mb-0.5"
                >
                  Rare %
                </label>
                <input
                  id="waystone-rare-min-input"
                  data-testid="waystone-rare-min-input"
                  aria-label="Min Rare Monsters %"
                  type="number"
                  min="1"
                  step="1"
                  placeholder="Min"
                  title="Minimum Rare Monsters % (map_rare_monsters)"
                  value={filters.waystoneRareMonstersMin ?? ''}
                  onChange={(e) => onFiltersChange({ waystoneRareMonstersMin: e.target.value })}
                  className={COMPACT_NUM_INPUT}
                />
              </div>
              <div>
                <label
                  htmlFor="waystone-magic-min-input"
                  className="block text-[10px] text-[#9c9990] mb-0.5"
                >
                  Magic %
                </label>
                <input
                  id="waystone-magic-min-input"
                  data-testid="waystone-magic-min-input"
                  aria-label="Min Magic Monsters %"
                  type="number"
                  min="1"
                  step="1"
                  placeholder="Min"
                  title="Minimum Magic Monsters % (map_magic_monsters)"
                  value={filters.waystoneMagicMonstersMin ?? ''}
                  onChange={(e) => onFiltersChange({ waystoneMagicMonstersMin: e.target.value })}
                  className={COMPACT_NUM_INPUT}
                />
              </div>
            </div>
          </div>
        )}

        {/* Requirements (Max) — Compact single 4-column row (hidden for requirement-free categories such as Jewels, or in Custom mode to keep 1080p zero-scrollbar) */}
        {!isCustomMode && category && hasCategoryRequirements(category) && (
        <div className="pt-1.5 border-t border-[#22222c] space-y-1">
          <span className="block text-[11.5px] font-medium text-[#e5d8b8]">
            Requirements (Max)
          </span>
          <div className="grid grid-cols-4 gap-1" data-testid="requirements-max-grid">
            <div>
              <label htmlFor="max-req-lvl-input" className="block text-[10px] text-[#9c9990] mb-0.5">
                Lvl
              </label>
              <input
                id="max-req-lvl-input"
                aria-label="Max Lvl"
                type="number"
                min="1"
                max="100"
                step="1"
                placeholder="Any"
                value={filters.maxReqLvl ?? ''}
                onChange={(e) => onFiltersChange({ maxReqLvl: e.target.value })}
                className={COMPACT_NUM_INPUT}
              />
            </div>
            <div>
              <label htmlFor="max-req-str-input" className="block text-[10px] text-[#9c9990] mb-0.5">
                Str
              </label>
              <input
                id="max-req-str-input"
                aria-label="Max Str"
                type="number"
                min="1"
                step="1"
                placeholder="Any"
                value={filters.maxReqStr ?? ''}
                onChange={(e) => onFiltersChange({ maxReqStr: e.target.value })}
                className={COMPACT_NUM_INPUT}
              />
            </div>
            <div>
              <label htmlFor="max-req-dex-input" className="block text-[10px] text-[#9c9990] mb-0.5">
                Dex
              </label>
              <input
                id="max-req-dex-input"
                aria-label="Max Dex"
                type="number"
                min="1"
                step="1"
                placeholder="Any"
                value={filters.maxReqDex ?? ''}
                onChange={(e) => onFiltersChange({ maxReqDex: e.target.value })}
                className={COMPACT_NUM_INPUT}
              />
            </div>
            <div>
              <label htmlFor="max-req-int-input" className="block text-[10px] text-[#9c9990] mb-0.5">
                Int
              </label>
              <input
                id="max-req-int-input"
                aria-label="Max Int"
                type="number"
                min="1"
                step="1"
                placeholder="Any"
                value={filters.maxReqInt ?? ''}
                onChange={(e) => onFiltersChange({ maxReqInt: e.target.value })}
                className={COMPACT_NUM_INPUT}
              />
            </div>
          </div>
          {showAutoSyncedIlvlHint && (
            <p
              className="text-[10.5px] text-[#8f8c83] leading-snug"
              title={`PoE 2 affix level requirement is floor(0.8 × affix_ilvl), so ilvl ${derivedIlvlFromReqLvl} is the highest affix tier equippable at level ${parsedReqLvl}.`}
            >
              Auto-synced Max ilvl to{' '}
              <span className="font-mono text-[#c89b3c]">{derivedIlvlFromReqLvl}</span> (80% rule)
            </p>
          )}
        </div>
        )}

        {/* Weapon DPS Filters (automatically rendered ONLY for Attack Weapons; hidden for Wands, Staves, Sceptres, and Custom mode) */}
        {!isCustomMode && category && isAttackWeaponCategory(category) && (
          <div className="pt-1.5 border-t border-[#22222c] space-y-1">
            <span className="block text-[11.5px] font-medium text-[#e5d8b8]">
              Weapon DPS ({category.label})
            </span>
            <div className="grid grid-cols-[1fr_1fr_1fr_1.45fr] gap-1">
              <div>
                <label htmlFor="min-dps-input" className="flex items-center justify-between text-[10px] text-[#9c9990] mb-0.5">
                  <span>DPS</span>
                  {holisticAutoFields?.has('minDps') && (
                    <span className="text-[9px] font-mono text-[#e0b455]">Auto</span>
                  )}
                </label>
                <input
                  id="min-dps-input"
                  aria-label="Min Total DPS"
                  type="text"
                  inputMode="decimal"
                  placeholder="Any"
                  value={filters.minDps}
                  onChange={(e) => onFiltersChange({ minDps: e.target.value })}
                  className={holisticAutoFields?.has('minDps') ? COMPACT_AUTO_NUM_INPUT : COMPACT_NUM_INPUT}
                />
              </div>
              <div>
                <label htmlFor="min-pdps-input" className="flex items-center justify-between text-[10px] text-[#9c9990] mb-0.5">
                  <span>pDPS</span>
                  {holisticAutoFields?.has('minPdps') && (
                    <span className="text-[9px] font-mono text-[#e0b455]">Auto</span>
                  )}
                </label>
                <input
                  id="min-pdps-input"
                  aria-label="Min pDPS"
                  type="text"
                  inputMode="decimal"
                  placeholder="Any"
                  value={filters.minPdps}
                  onChange={(e) => onFiltersChange({ minPdps: e.target.value })}
                  className={holisticAutoFields?.has('minPdps') ? COMPACT_AUTO_NUM_INPUT : COMPACT_NUM_INPUT}
                />
              </div>
              <div>
                <label htmlFor="min-edps-input" className="flex items-center justify-between text-[10px] text-[#9c9990] mb-0.5">
                  <span>eDPS</span>
                  {holisticAutoFields?.has('minEdps') && (
                    <span className="text-[9px] font-mono text-[#e0b455]">Auto</span>
                  )}
                </label>
                <input
                  id="min-edps-input"
                  aria-label="Min eDPS"
                  type="text"
                  inputMode="decimal"
                  placeholder="Any"
                  value={filters.minEdps}
                  onChange={(e) => onFiltersChange({ minEdps: e.target.value })}
                  className={holisticAutoFields?.has('minEdps') ? COMPACT_AUTO_NUM_INPUT : COMPACT_NUM_INPUT}
                />
              </div>
              <div>
                <label
                  htmlFor="min-sockets-input"
                  title={
                    socketRange.hasConflict
                      ? 'Min Sockets exceeds Max Sockets — impossible Max is omitted from Trade payload'
                      : 'Augmentable Sockets (Runes / Soul Cores) — Min / Max (0–6)'
                  }
                  className="flex items-center justify-between gap-1 text-[10px] text-[#9c9990] mb-0.5"
                >
                  <span>Sockets</span>
                  {socketRange.hasConflict && (
                    <span
                      data-testid="sockets-conflict-hint"
                      className="text-[9px] font-mono text-[#fbbf24]"
                    >
                      Min&gt;Max
                    </span>
                  )}
                </label>
                <div className="grid grid-cols-2 gap-0.5">
                  <input
                    id="min-sockets-input"
                    data-testid="min-sockets-input"
                    aria-label="Min Sockets"
                    type="number"
                    min="0"
                    max="6"
                    step="1"
                    placeholder="Min"
                    title="Minimum Augmentable Sockets (0–6)"
                    value={filters.minSockets ?? ''}
                    onChange={(e) => onFiltersChange({ minSockets: e.target.value })}
                    className={COMPACT_SOCKET_INPUT}
                  />
                  <input
                    id="max-sockets-input"
                    data-testid="max-sockets-input"
                    aria-label="Max Sockets"
                    type="number"
                    min="0"
                    max="6"
                    step="1"
                    placeholder="Max"
                    title={
                      socketRange.hasConflict
                        ? 'Max is below Min and will be omitted from Trade payload'
                        : 'Maximum Augmentable Sockets (0–6)'
                    }
                    value={filters.maxSockets ?? ''}
                    onChange={(e) => onFiltersChange({ maxSockets: e.target.value })}
                    className={socketRange.hasConflict ? COMPACT_SOCKET_CONFLICT_INPUT : COMPACT_SOCKET_INPUT}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Sceptre Equipment Filters (Min Spirit + Sockets Min/Max) */}
        {!isCustomMode && category && !isArmourDefenseCategory(category) && hasEquipmentSpiritFilter(category) && (
          <div className="pt-1.5 border-t border-[#22222c] space-y-1">
            <span className="block text-[11.5px] font-medium text-[#e5d8b8]">
              Equipment Filters ({category.label})
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label htmlFor="min-spirit-input" className="block text-[10px] text-[#9c9990] mb-0.5">
                  Min Spirit
                </label>
                <input
                  id="min-spirit-input"
                  type="text"
                  inputMode="decimal"
                  placeholder="Any"
                  value={filters.minSpirit ?? ''}
                  onChange={(e) => onFiltersChange({ minSpirit: e.target.value })}
                  className={COMPACT_NUM_INPUT}
                />
              </div>
              <div>
                <label
                  htmlFor="min-sockets-input"
                  title={
                    socketRange.hasConflict
                      ? 'Min Sockets exceeds Max Sockets — impossible Max is omitted from Trade payload'
                      : 'Augmentable Sockets (Runes / Soul Cores) — Min / Max (0–6)'
                  }
                  className="flex items-center justify-between gap-1 text-[10px] text-[#9c9990] mb-0.5"
                >
                  <span>Sockets</span>
                  {socketRange.hasConflict && (
                    <span
                      data-testid="sockets-conflict-hint"
                      className="text-[9px] font-mono text-[#fbbf24]"
                    >
                      Min&gt;Max
                    </span>
                  )}
                </label>
                <div className="grid grid-cols-2 gap-1">
                  <input
                    id="min-sockets-input"
                    data-testid="min-sockets-input"
                    aria-label="Min Sockets"
                    type="number"
                    min="0"
                    max="6"
                    step="1"
                    placeholder="Min"
                    title="Minimum Augmentable Sockets (0–6)"
                    value={filters.minSockets ?? ''}
                    onChange={(e) => onFiltersChange({ minSockets: e.target.value })}
                    className={COMPACT_SOCKET_INPUT}
                  />
                  <input
                    id="max-sockets-input"
                    data-testid="max-sockets-input"
                    aria-label="Max Sockets"
                    type="number"
                    min="0"
                    max="6"
                    step="1"
                    placeholder="Max"
                    title={
                      socketRange.hasConflict
                        ? 'Max is below Min and will be omitted from Trade payload'
                        : 'Maximum Augmentable Sockets (0–6)'
                    }
                    value={filters.maxSockets ?? ''}
                    onChange={(e) => onFiltersChange({ maxSockets: e.target.value })}
                    className={socketRange.hasConflict ? COMPACT_SOCKET_CONFLICT_INPUT : COMPACT_SOCKET_INPUT}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Caster Weapons (Wands & Staves) Equipment Filters (Sockets Min/Max) */}
        {!isCustomMode &&
          category &&
          isSocketableCategory(category) &&
          !isAttackWeaponCategory(category) &&
          !isArmourDefenseCategory(category) &&
          !hasEquipmentSpiritFilter(category) && (
            <div className="pt-1.5 border-t border-[#22222c] space-y-1">
              <span className="block text-[11.5px] font-medium text-[#e5d8b8]">
                Equipment Filters ({category.label})
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label
                    htmlFor="min-sockets-input"
                    title={
                      socketRange.hasConflict
                        ? 'Min Sockets exceeds Max Sockets — impossible Max is omitted from Trade payload'
                        : 'Augmentable Sockets (Runes / Soul Cores) — Min / Max (0–6)'
                    }
                    className="flex items-center justify-between gap-1 text-[10px] text-[#9c9990] mb-0.5"
                  >
                    <span>Sockets</span>
                    {socketRange.hasConflict && (
                      <span
                        data-testid="sockets-conflict-hint"
                        className="text-[9px] font-mono text-[#fbbf24]"
                      >
                        Min&gt;Max
                      </span>
                    )}
                  </label>
                  <div className="grid grid-cols-2 gap-1">
                    <input
                      id="min-sockets-input"
                      data-testid="min-sockets-input"
                      aria-label="Min Sockets"
                      type="number"
                      min="0"
                      max="6"
                      step="1"
                      placeholder="Min"
                      title="Minimum Augmentable Sockets (0–6)"
                      value={filters.minSockets ?? ''}
                      onChange={(e) => onFiltersChange({ minSockets: e.target.value })}
                      className={COMPACT_SOCKET_INPUT}
                    />
                    <input
                      id="max-sockets-input"
                      data-testid="max-sockets-input"
                      aria-label="Max Sockets"
                      type="number"
                      min="0"
                      max="6"
                      step="1"
                      placeholder="Max"
                      title={
                        socketRange.hasConflict
                          ? 'Max is below Min and will be omitted from Trade payload'
                          : 'Maximum Augmentable Sockets (0–6)'
                      }
                      value={filters.maxSockets ?? ''}
                      onChange={(e) => onFiltersChange({ maxSockets: e.target.value })}
                      className={socketRange.hasConflict ? COMPACT_SOCKET_CONFLICT_INPUT : COMPACT_SOCKET_INPUT}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

        {/* Armour & Equipment Filters (compact 3-column grid: 2 rows, Sockets Min/Max spans cols 2-3) */}
        {!isCustomMode && category && isArmourDefenseCategory(category) && (
          <div className="pt-1.5 border-t border-[#22222c] space-y-1">
            <span className="block text-[11.5px] font-medium text-[#e5d8b8]">
              Armour &amp; Equipment ({category.label})
            </span>
            <div className="grid grid-cols-3 gap-1">
              <div>
                <label htmlFor="min-armour-input" className="flex items-center justify-between text-[10px] text-[#9c9990] mb-0.5">
                  <span>Min Armour</span>
                  {holisticAutoFields?.has('minArmour') && (
                    <span className="text-[9px] font-mono text-[#e0b455]">Auto</span>
                  )}
                </label>
                <input
                  id="min-armour-input"
                  type="text"
                  inputMode="decimal"
                  placeholder="Any"
                  value={filters.minArmour ?? ''}
                  onChange={(e) => onFiltersChange({ minArmour: e.target.value })}
                  className={holisticAutoFields?.has('minArmour') ? COMPACT_AUTO_NUM_INPUT : COMPACT_NUM_INPUT}
                />
              </div>
              <div>
                <label htmlFor="min-evasion-input" className="flex items-center justify-between text-[10px] text-[#9c9990] mb-0.5">
                  <span>Min Evasion</span>
                  {holisticAutoFields?.has('minEvasion') && (
                    <span className="text-[9px] font-mono text-[#e0b455]">Auto</span>
                  )}
                </label>
                <input
                  id="min-evasion-input"
                  type="text"
                  inputMode="decimal"
                  placeholder="Any"
                  value={filters.minEvasion ?? ''}
                  onChange={(e) => onFiltersChange({ minEvasion: e.target.value })}
                  className={holisticAutoFields?.has('minEvasion') ? COMPACT_AUTO_NUM_INPUT : COMPACT_NUM_INPUT}
                />
              </div>
              <div>
                <label htmlFor="min-es-input" className="flex items-center justify-between text-[10px] text-[#9c9990] mb-0.5">
                  <span>Min ES</span>
                  {holisticAutoFields?.has('minEnergyShield') && (
                    <span className="text-[9px] font-mono text-[#e0b455]">Auto</span>
                  )}
                </label>
                <input
                  id="min-es-input"
                  aria-label="Min Energy Shield"
                  type="text"
                  inputMode="decimal"
                  placeholder="Any"
                  value={filters.minEnergyShield ?? ''}
                  onChange={(e) => onFiltersChange({ minEnergyShield: e.target.value })}
                  className={holisticAutoFields?.has('minEnergyShield') ? COMPACT_AUTO_NUM_INPUT : COMPACT_NUM_INPUT}
                />
              </div>
              <div>
                <label htmlFor="min-spirit-input" className="block text-[10px] text-[#9c9990] mb-0.5">
                  Min Spirit
                </label>
                <input
                  id="min-spirit-input"
                  type="text"
                  inputMode="decimal"
                  placeholder="Any"
                  value={filters.minSpirit ?? ''}
                  onChange={(e) => onFiltersChange({ minSpirit: e.target.value })}
                  className={COMPACT_NUM_INPUT}
                />
              </div>
              <div className="col-span-2">
                <label
                  htmlFor="min-sockets-input"
                  title={
                    socketRange.hasConflict
                      ? 'Min Sockets exceeds Max Sockets — impossible Max is omitted from Trade payload'
                      : 'Augmentable Sockets (Runes / Soul Cores) — Min / Max (0–6)'
                  }
                  className="flex items-center justify-between gap-1 text-[10px] text-[#9c9990] mb-0.5"
                >
                  <span>Sockets</span>
                  {socketRange.hasConflict && (
                    <span
                      data-testid="sockets-conflict-hint"
                      className="text-[9px] font-mono text-[#fbbf24]"
                    >
                      Min&gt;Max
                    </span>
                  )}
                </label>
                <div className="grid grid-cols-2 gap-1">
                  <input
                    id="min-sockets-input"
                    data-testid="min-sockets-input"
                    aria-label="Min Sockets"
                    type="number"
                    min="0"
                    max="6"
                    step="1"
                    placeholder="Min"
                    title="Minimum Augmentable Sockets (0–6)"
                    value={filters.minSockets ?? ''}
                    onChange={(e) => onFiltersChange({ minSockets: e.target.value })}
                    className={COMPACT_SOCKET_INPUT}
                  />
                  <input
                    id="max-sockets-input"
                    data-testid="max-sockets-input"
                    aria-label="Max Sockets"
                    type="number"
                    min="0"
                    max="6"
                    step="1"
                    placeholder="Max"
                    title={
                      socketRange.hasConflict
                        ? 'Max is below Min and will be omitted from Trade payload'
                        : 'Maximum Augmentable Sockets (0–6)'
                    }
                    value={filters.maxSockets ?? ''}
                    onChange={(e) => onFiltersChange({ maxSockets: e.target.value })}
                    className={socketRange.hasConflict ? COMPACT_SOCKET_CONFLICT_INPUT : COMPACT_SOCKET_INPUT}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Dynamic Single-Row Sort Order (zero extra vertical height on 1080p) */}
        <div className="pt-1.5 border-t border-[#22222c]">
          <span className="block text-[11px] text-[#b7b4aa] mb-0.5">Sort Order</span>
          {(() => {
            const sortOptions: SortOption[] =
              isCustomMode || !category
                ? ['weight_desc', 'price_asc']
                : getAvailableSortOptions(category.id, defenseSubtype);
            const useCompactLabels = sortOptions.length > 2;
            return (
              <div
                data-testid="sort-order-bar"
                className="flex flex-nowrap items-center gap-0.5 p-0.5 rounded-md bg-[#0e0e13] border border-[#22222c]"
              >
                {sortOptions.map((opt) => {
                  const meta = SORT_META[opt];
                  const active = filters.sort === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      data-testid={`sort-option-${opt}`}
                      title={meta.title}
                      onClick={() => onFiltersChange({ sort: opt })}
                      aria-pressed={active}
                      className={`flex-1 min-w-0 py-1 px-1 text-[10px] rounded transition-colors cursor-pointer whitespace-nowrap truncate text-center ${
                        active
                          ? 'bg-[#262633] text-[#f2e8cf] border border-[#c89b3c]/50 font-medium'
                          : 'text-[#9c9990] hover:text-[#ecebe6] border border-transparent'
                      }`}
                    >
                      {useCompactLabels ? meta.compact : meta.wide}
                    </button>
                  );
                })}
              </div>
            );
          })()}
        </div>

        {/* Expandable JSON Payload Preview */}
        <div className="pt-1.5 border-t border-[#22222c]">
          <button
            type="button"
            onClick={() => setShowJsonPreview((prev) => !prev)}
            aria-expanded={showJsonPreview}
            className="w-full flex items-center justify-between py-0.5 text-[11.5px] text-[#a8a49a] hover:text-[#ecebe6] transition-colors cursor-pointer"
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
            <div className="mt-1.5 space-y-1.5">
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
                className="p-2 rounded bg-[#0a0a0d] border border-[#22222c] text-[10.5px] font-mono text-[#c9c6bc] overflow-x-auto max-h-56 overflow-y-auto leading-relaxed"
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
