import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Layers,
  Pin,
  PinOff,
  RotateCcw,
  Scale,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { getDefenseSubtypeShortLabel, isWaystoneCategory } from '../data/categories';
import {
  AppItemMode,
  CountGroupMins,
  CustomEssenceMod,
  DefenseSubtype,
  HolisticTargetState,
  ItemCategoryMeta,
  ManualStatMappings,
  ModDatabase,
  SavedPreset,
  SelectedUniqueStatConfig,
  ThresholdSettings,
  UniqueItemRecord,
  UniqueRollDirection,
  VmaxOverrides,
} from '../types/poe2';
import {
  CandidateVsEquippedComparison,
  compareCandidateAgainstEquipped,
  evaluatePinnedItemAgainstPreset,
  isPresetPinnable,
  isUniqueSavedPreset,
} from '../utils/equippedEvaluator';
import { HolisticCalculationResult } from '../utils/holisticEngine';
import { getCountGroupStyle } from '../utils/modConstraintMode';
import { parseLocaleDecimal } from '../utils/numberInput';
import {
  HolisticUpgradeOffset,
  IgnoredLineReason,
  ItemLoadPlan,
  ParsedPoe2Item,
  UpgradeThresholdMode,
  buildItemLoadPlan,
  evaluateItemInPreset,
  parsePoe2ItemText,
} from '../utils/itemClipboardParser';
import { StatLookupIndex } from '../utils/statMatcher';
import {
  UniqueLoadPlan,
  UniqueLoadStatOverride,
  buildUniqueLoadPlan,
  computeUniqueUpgradeTargetPct,
  evaluatePastedUnique,
  parsePastedUniqueItem,
} from '../utils/uniqueClipboardParser';
import { UniqueDeltaCalculationResult } from '../utils/uniqueMath';
import { buildUniqueNameIndex, normalizeUniqueNameKey } from '../utils/uniqueParser';
import {
  ThresholdCalculationResult,
  formatNumberCompact,
  formatSignedNumberCompact,
} from '../utils/weightCalculator';
import {
  canSimulateEquipment,
  formatHolisticRawDiffNote,
  formatWeaponDpsBreakdown,
} from '../utils/itemRuneSimulator';
import { QualityRunesSimulatorCard } from './QualityRunesSimulatorCard';
import { ResolvedSelectedMod } from './SelectedModsStrip';
import { UniquePasteView } from './UniquePasteView';

interface PasteItemModalProps {
  isOpen: boolean;
  initialText: string;
  database: ModDatabase;
  customMods: CustomEssenceMod[];
  manualMappings: ManualStatMappings;
  activeCategory: ItemCategoryMeta;
  activeDefenseSubtype: DefenseSubtype;
  maxIlvl: number;
  vmaxOverrides: VmaxOverrides;
  resolvedSelectedMods: ResolvedSelectedMod[];
  countGroupMins?: CountGroupMins;
  thresholdSettings: ThresholdSettings;
  thresholdCalc: ThresholdCalculationResult;
  activeHolisticTarget?: HolisticTargetState;
  activeHolisticResult?: HolisticCalculationResult | null;
  itemMode?: AppItemMode;
  uniqueNameIndex?: Map<string, UniqueItemRecord>;
  statLookupIndex?: StatLookupIndex;
  activeUnique?: UniqueItemRecord | null;
  activeUniqueSelectedStats?: SelectedUniqueStatConfig[];
  activeUniqueDeltaCalc?: UniqueDeltaCalculationResult | null;
  presets?: SavedPreset[];
  activePresetId?: string | null;
  preselectedPinPresetId?: string | null;
  onPinItemToPreset?: (presetId: string, rawText: string | null) => void;
  onClose: () => void;
  onApplyLoadPlan: (plan: ItemLoadPlan, parsed: ParsedPoe2Item) => void;
  onApplyUniqueLoadPlan?: (plan: UniqueLoadPlan) => void;
}

function extractQuickItemNameFromRaw(rawText: string): string {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && l !== '--------');
  const rarityIdx = lines.findIndex((l) => /^Rarity\s*:/i.test(l));
  if (rarityIdx >= 0 && lines[rarityIdx + 1]) {
    return lines[rarityIdx + 1];
  }
  const nonClass = lines.find((l) => !/^Item\s+Class\s*:/i.test(l));
  return nonClass || 'Pinned Item';
}

const REASON_BADGE_STYLES: Record<IgnoredLineReason, { label: string; className: string }> = {
  rune: {
    label: 'Rune',
    className: 'bg-[#1a2233] text-[#93c5fd] border-[#2d4266]',
  },
  bonded: {
    label: 'Bonded',
    className: 'bg-[#211b30] text-[#c4b5fd] border-[#423468]',
  },
  enchant: {
    label: 'Enchant',
    className: 'bg-[#221b33] text-[#c4b5fd] border-[#43336b]',
  },
  implicit: {
    label: 'Implicit',
    className: 'bg-[#1f2428] text-[#cbd5e1] border-[#374151]',
  },
  unmatched: {
    label: 'Unmatched',
    className: 'bg-[#2b2116] text-[#f5b971] border-[#594022]',
  },
};

export const PasteItemModal: React.FC<PasteItemModalProps> = ({
  isOpen,
  initialText,
  database,
  customMods,
  manualMappings,
  activeCategory,
  activeDefenseSubtype,
  maxIlvl,
  vmaxOverrides,
  resolvedSelectedMods,
  countGroupMins = {},
  thresholdSettings,
  thresholdCalc,
  activeHolisticTarget,
  activeHolisticResult = null,
  itemMode = 'rare',
  uniqueNameIndex: providedUniqueNameIndex,
  statLookupIndex,
  activeUnique = null,
  activeUniqueSelectedStats = [],
  activeUniqueDeltaCalc = null,
  presets = [],
  activePresetId = null,
  preselectedPinPresetId = null,
  onPinItemToPreset,
  onClose,
  onApplyLoadPlan,
  onApplyUniqueLoadPlan,
}) => {
  const [rawText, setRawText] = useState('');
  const [activeTab, setActiveTab] = useState<'evaluate' | 'load'>('evaluate');
  const [clipboardError, setClipboardError] = useState<string | null>(null);
  const [ignoredDrawerOpen, setIgnoredDrawerOpen] = useState(false);

  // Pin as Equipped & VS Equipped comparison state
  const [selectedPinPresetId, setSelectedPinPresetId] = useState<string>('');
  const [compareIncludeRunes, setCompareIncludeRunes] = useState(false);

  // Tab 2 options (Rare)
  const [setBaseType, setSetBaseType] = useState(true);
  const [groupResistancesIntoPseudo, setGroupResistancesIntoPseudo] = useState(true);
  const [includeMinSockets, setIncludeMinSockets] = useState(false);
  const [upgradeMode, setUpgradeMode] = useState<UpgradeThresholdMode>('auto');
  const [useHolisticTarget, setUseHolisticTarget] = useState(false);
  const [holisticUpgradeOffset, setHolisticUpgradeOffset] = useState<HolisticUpgradeOffset>(0);

  // Interactive per-mod checkbox & Mult overrides (local to modal — Rare)
  const [evalRowOverrides, setEvalRowOverrides] = useState<
    Record<string, { checked?: boolean; multiplier?: number; rawMultiplier?: string }>
  >({});
  const [loadRowOverrides, setLoadRowOverrides] = useState<
    Record<string, { checked?: boolean; multiplier?: number; rawMultiplier?: string }>
  >({});

  // Tab 2 options (Unique)
  const [uniqueLoadOverrides, setUniqueLoadOverrides] = useState<
    Record<string, UniqueLoadStatOverride>
  >({});
  const [uniqueUpgradeOffset, setUniqueUpgradeOffset] = useState<0 | 5 | 10 | 15 | null>(5);
  const [uniqueCustomTargetInput, setUniqueCustomTargetInput] = useState<string>('');

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const pinnablePresets = useMemo(
    () => presets.filter(isPresetPinnable),
    [presets]
  );

  // Sync modal open state & initial clipboard text
  useEffect(() => {
    if (!isOpen) return;
    setRawText(initialText);
    setClipboardError(null);
    setIgnoredDrawerOpen(false);
    setActiveTab('evaluate');
    setCompareIncludeRunes(false);
    setSetBaseType(true);
    setGroupResistancesIntoPseudo(true);
    setIncludeMinSockets(false);
    setUpgradeMode('auto');
    setUseHolisticTarget(Boolean(activeHolisticTarget && activeHolisticTarget.mode !== 'off'));
    setHolisticUpgradeOffset(0);
    setEvalRowOverrides({});
    setLoadRowOverrides({});
    setUniqueLoadOverrides({});
    setUniqueUpgradeOffset(5);
    setUniqueCustomTargetInput('');

    // Initialize default pin target preset
    const preferredId =
      (preselectedPinPresetId && pinnablePresets.some((p) => p.id === preselectedPinPresetId)
        ? preselectedPinPresetId
        : null) ??
      (activePresetId && pinnablePresets.some((p) => p.id === activePresetId)
        ? activePresetId
        : null) ??
      pinnablePresets[0]?.id ??
      '';
    setSelectedPinPresetId(preferredId);

    if (!initialText) {
      window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 30);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialText, preselectedPinPresetId, activePresetId]);

  // Escape key closes modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const fallbackUniqueNameIndex = useMemo(
    () => (providedUniqueNameIndex ? null : buildUniqueNameIndex(database.uniques)),
    [providedUniqueNameIndex, database.uniques]
  );
  const effectiveUniqueNameIndex =
    providedUniqueNameIndex ?? fallbackUniqueNameIndex ?? new Map<string, UniqueItemRecord>();

  const parsedUnique = useMemo(
    () =>
      parsePastedUniqueItem({
        rawText,
        database,
        uniqueNameIndex: effectiveUniqueNameIndex,
        manualMappings,
        statLookupIndex,
      }),
    [rawText, database, effectiveUniqueNameIndex, manualMappings, statLookupIndex]
  );

  const uniqueEvaluation = useMemo(() => {
    if (!parsedUnique.isUnique) return null;
    return evaluatePastedUnique({
      parsed: parsedUnique,
      activeItemMode: itemMode,
      activeUnique,
      activeSelectedStats: activeUniqueSelectedStats,
      activeDeltaCalc: activeUniqueDeltaCalc,
    });
  }, [
    parsedUnique,
    itemMode,
    activeUnique,
    activeUniqueSelectedStats,
    activeUniqueDeltaCalc,
  ]);

  const uniqueLoadPlanBase = useMemo(() => {
    if (!parsedUnique.isUnique || !parsedUnique.unique) return null;
    return buildUniqueLoadPlan({
      parsed: parsedUnique,
      overrides: uniqueLoadOverrides,
      targetPerfectionPct: 75,
    });
  }, [parsedUnique, uniqueLoadOverrides]);

  const effectiveUniqueTargetPct = useMemo(() => {
    if (uniqueUpgradeOffset !== null) {
      return computeUniqueUpgradeTargetPct(
        uniqueLoadPlanBase?.currentWeightedPerfectionPct ?? null,
        uniqueUpgradeOffset
      );
    }
    const parsedNum = parseLocaleDecimal(uniqueCustomTargetInput);
    if (parsedNum !== null && Number.isFinite(parsedNum)) {
      return Math.max(0, Math.min(100, Math.round(parsedNum)));
    }
    return computeUniqueUpgradeTargetPct(
      uniqueLoadPlanBase?.currentWeightedPerfectionPct ?? null,
      0
    );
  }, [uniqueUpgradeOffset, uniqueCustomTargetInput, uniqueLoadPlanBase]);

  const uniqueLoadPlan: UniqueLoadPlan | null = useMemo(() => {
    if (!uniqueLoadPlanBase) return null;
    return {
      ...uniqueLoadPlanBase,
      targetPerfectionPct: effectiveUniqueTargetPct,
    };
  }, [uniqueLoadPlanBase, effectiveUniqueTargetPct]);

  const parsed = useMemo(() => {
    if (parsedUnique.isUnique) {
      return parsePoe2ItemText('', database, customMods);
    }
    return parsePoe2ItemText(rawText, database, customMods);
  }, [parsedUnique.isUnique, rawText, database, customMods]);

  const evaluation = useMemo(() => {
    if (!parsed.isValid) return null;
    return evaluateItemInPreset({
      parsed,
      activeCategoryId: activeCategory.id,
      activeCategoryLabel: activeCategory.label,
      resolvedSelectedMods,
      countGroupMins,
      maxIlvl,
      vmaxOverrides,
      thresholdCalc,
      thresholdSettings,
      activeHolisticResult,
      database,
      manualMappings,
      rowOverrides: evalRowOverrides,
    });
  }, [
    parsed,
    activeCategory.id,
    activeCategory.label,
    resolvedSelectedMods,
    countGroupMins,
    maxIlvl,
    vmaxOverrides,
    thresholdCalc,
    thresholdSettings,
    activeHolisticResult,
    database,
    manualMappings,
    evalRowOverrides,
  ]);

  const loadPlan = useMemo(() => {
    if (!parsed.isValid) return null;
    return buildItemLoadPlan({
      parsed,
      fallbackCategoryId: activeCategory.id,
      fallbackDefenseSubtype: activeDefenseSubtype,
      database,
      customMods,
      maxIlvl,
      vmaxOverrides,
      currentThresholdSettings: thresholdSettings,
      options: {
        groupResistancesIntoPseudo,
        setBaseType,
        includeMinSockets,
        upgradeMode,
        useHolisticTarget,
        holisticUpgradeOffset,
        rowOverrides: loadRowOverrides,
      },
    });
  }, [
    parsed,
    activeCategory.id,
    activeDefenseSubtype,
    database,
    customMods,
    maxIlvl,
    vmaxOverrides,
    thresholdSettings,
    groupResistancesIntoPseudo,
    setBaseType,
    includeMinSockets,
    upgradeMode,
    useHolisticTarget,
    holisticUpgradeOffset,
    loadRowOverrides,
  ]);

  // Keep selectedPinPresetId smart-matched when no active/preselected preset is set and user pastes an item
  const orderedPinPresets = useMemo(() => {
    const isUniquePaste = parsedUnique.isUnique;
    const pasteCat = isUniquePaste ? parsedUnique.categoryId : parsed.categoryId;
    const pasteUniqueKey = isUniquePaste ? normalizeUniqueNameKey(parsedUnique.itemName) : '';

    const rank = (p: SavedPreset): number => {
      if (preselectedPinPresetId && p.id === preselectedPinPresetId) return 0;
      if (activePresetId && p.id === activePresetId) return 1;
      const pIsUnique = isUniqueSavedPreset(p);
      if (isUniquePaste && pIsUnique) {
        if (
          pasteUniqueKey &&
          normalizeUniqueNameKey(p.uniqueConfig?.uniqueName ?? '') === pasteUniqueKey
        ) {
          return 2;
        }
        if (pasteCat && p.categoryId === pasteCat) return 3;
        return 4;
      }
      if (!isUniquePaste && !pIsUnique) {
        if (pasteCat && p.categoryId === pasteCat) return 2;
        return 3;
      }
      return 5;
    };

    return [...pinnablePresets].sort((a, b) => rank(a) - rank(b));
  }, [
    pinnablePresets,
    parsedUnique.isUnique,
    parsedUnique.categoryId,
    parsedUnique.itemName,
    parsed.categoryId,
    preselectedPinPresetId,
    activePresetId,
  ]);

  const effectivePinPreset = useMemo(() => {
    if (selectedPinPresetId) {
      const found = pinnablePresets.find((p) => p.id === selectedPinPresetId);
      if (found) return found;
    }
    return orderedPinPresets[0] ?? null;
  }, [selectedPinPresetId, pinnablePresets, orderedPinPresets]);

  const activeSavedPreset = useMemo(
    () => (activePresetId ? pinnablePresets.find((p) => p.id === activePresetId) ?? null : null),
    [activePresetId, pinnablePresets]
  );

  // Preset whose pinned item we can inspect quickly when textarea is empty
  const inspectablePinnedPreset = useMemo(() => {
    if (activeSavedPreset?.pinnedItem) return activeSavedPreset;
    if (effectivePinPreset?.pinnedItem) return effectivePinPreset;
    return null;
  }, [activeSavedPreset, effectivePinPreset]);

  const isCurrentPasteSameAsPinned = useMemo(() => {
    const trimmed = rawText.trim();
    if (!trimmed || !effectivePinPreset?.pinnedItem) return false;
    return effectivePinPreset.pinnedItem.rawText.trim() === trimmed;
  }, [rawText, effectivePinPreset]);

  // Preset to compare candidate against (active saved preset if pinned & compatible, else selected pin target preset)
  const comparisonTargetPreset = useMemo(() => {
    const isUniquePaste = parsedUnique.isUnique;
    const isCompatible = (p: SavedPreset | null): p is SavedPreset => {
      if (!p || !p.pinnedItem) return false;
      const pIsUnique = isUniqueSavedPreset(p);
      return isUniquePaste ? pIsUnique : !pIsUnique;
    };
    if (isCompatible(effectivePinPreset)) return effectivePinPreset;
    if (isCompatible(activeSavedPreset)) return activeSavedPreset;
    return null;
  }, [parsedUnique.isUnique, effectivePinPreset, activeSavedPreset]);

  const isSameAsComparisonPinned = useMemo(() => {
    const trimmed = rawText.trim();
    if (!trimmed || !comparisonTargetPreset?.pinnedItem) return false;
    return comparisonTargetPreset.pinnedItem.rawText.trim() === trimmed;
  }, [rawText, comparisonTargetPreset]);

  const vsEquippedComparison: CandidateVsEquippedComparison | null = useMemo(() => {
    const trimmed = rawText.trim();
    if (!trimmed || !comparisonTargetPreset?.pinnedItem || isSameAsComparisonPinned) {
      return null;
    }
    if (!parsedUnique.isUnique && !parsed.isValid) return null;

    const evalOpts = {
      includeSocketedRunes: compareIncludeRunes,
      customMods,
      manualMappings,
      vmaxOverrides,
      uniqueNameIndex: effectiveUniqueNameIndex,
    };

    const equippedEval = evaluatePinnedItemAgainstPreset(
      comparisonTargetPreset.pinnedItem.rawText,
      comparisonTargetPreset,
      database,
      evalOpts
    );
    const candidateEval = evaluatePinnedItemAgainstPreset(
      rawText,
      comparisonTargetPreset,
      database,
      evalOpts
    );

    return compareCandidateAgainstEquipped(candidateEval, equippedEval);
  }, [
    rawText,
    comparisonTargetPreset,
    isSameAsComparisonPinned,
    parsedUnique.isUnique,
    parsed.isValid,
    compareIncludeRunes,
    customMods,
    manualMappings,
    vmaxOverrides,
    effectiveUniqueNameIndex,
    database,
  ]);

  if (!isOpen) return null;

  const formatMultInput = (val: number): string => {
    if (!Number.isFinite(val)) return '1.0';
    return Number.isInteger(val) ? val.toFixed(1) : String(val);
  };

  const handleToggleEvalRow = (modId: string, nextChecked: boolean) => {
    setEvalRowOverrides((prev) => ({
      ...prev,
      [modId]: { ...prev[modId], checked: nextChecked },
    }));
  };

  const handleEvalMultChange = (modId: string, rawValue: string) => {
    const parsedNum = parseLocaleDecimal(rawValue);
    const allowNegative = isWaystoneCategory(activeCategory.id);
    const numeric =
      parsedNum === null
        ? 0
        : allowNegative
          ? Math.max(-100, Math.min(100, parsedNum))
          : Math.max(0, parsedNum);
    setEvalRowOverrides((prev) => ({
      ...prev,
      [modId]: { ...prev[modId], multiplier: numeric, rawMultiplier: rawValue },
    }));
  };

  const handleToggleLoadRow = (modId: string, nextChecked: boolean) => {
    setLoadRowOverrides((prev) => ({
      ...prev,
      [modId]: { ...prev[modId], checked: nextChecked },
    }));
  };

  const handleLoadMultChange = (modId: string, rawValue: string) => {
    const parsedNum = parseLocaleDecimal(rawValue);
    const numeric = parsedNum === null ? 0 : Math.max(0, parsedNum);
    setLoadRowOverrides((prev) => ({
      ...prev,
      [modId]: { ...prev[modId], multiplier: numeric, rawMultiplier: rawValue },
    }));
  };

  const handleUpdateRawText = (nextText: string) => {
    setRawText(nextText);
    setClipboardError(null);
    setEvalRowOverrides({});
    setLoadRowOverrides({});
    setUniqueLoadOverrides({});
    setUniqueUpgradeOffset(5);
    setUniqueCustomTargetInput('');
  };

  const handleToggleUniqueLoadStat = (statLineId: string, nextChecked: boolean) => {
    setUniqueLoadOverrides((prev) => ({
      ...prev,
      [statLineId]: { ...prev[statLineId], checked: nextChecked },
    }));
  };

  const handleChangeUniqueLoadMult = (statLineId: string, rawValue: string) => {
    const parsedNum = parseLocaleDecimal(rawValue);
    const numeric = parsedNum === null ? 0 : Math.max(0, parsedNum);
    setUniqueLoadOverrides((prev) => ({
      ...prev,
      [statLineId]: { ...prev[statLineId], multiplier: numeric, rawMultiplier: rawValue },
    }));
  };

  const handleToggleUniqueLoadDirection = (
    statLineId: string,
    currentDir: UniqueRollDirection
  ) => {
    setUniqueLoadOverrides((prev) => ({
      ...prev,
      [statLineId]: { ...prev[statLineId], direction: currentDir === 'up' ? 'down' : 'up' },
    }));
  };

  const handleSelectUniqueUpgradeOffset = (offset: 0 | 5 | 10 | 15) => {
    setUniqueUpgradeOffset(offset);
    setUniqueCustomTargetInput('');
  };

  const handleChangeUniqueTargetInput = (raw: string) => {
    setUniqueUpgradeOffset(null);
    setUniqueCustomTargetInput(raw);
  };

  const handleReadClipboard = async () => {
    setClipboardError(null);
    if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) {
      setClipboardError('Clipboard access is not available in this browser — press Ctrl+V in the box below.');
      textareaRef.current?.focus();
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        setClipboardError('Clipboard is empty. Copy a PoE 2 item with Ctrl+C first.');
        return;
      }
      handleUpdateRawText(text);
    } catch {
      setClipboardError('Browser blocked automatic clipboard read — press Ctrl+V directly inside the box below.');
      textareaRef.current?.focus();
    }
  };

  const rarityColor =
    parsed.rarity?.toLowerCase() === 'unique'
      ? 'text-[#e08b46]'
      : parsed.rarity?.toLowerCase() === 'rare'
        ? 'text-[#f2d06b]'
        : parsed.rarity?.toLowerCase() === 'magic'
          ? 'text-[#88a8ff]'
          : 'text-[#ecebe6]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="paste-item-modal-title"
      data-testid="paste-item-modal"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-lg border border-[#323241] bg-[#14141a] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#24242f] shrink-0">
          <div className="flex items-center gap-2.5">
            <ClipboardPaste className="w-4 h-4 text-[#c89b3c]" />
            <div>
              <h2 id="paste-item-modal-title" className="text-sm font-semibold text-[#f0e6cc]">
                Paste PoE 2 Item (Ctrl+C)
              </h2>
              <p className="text-[11px] text-[#8f8c84]">
                Benchmark an item against your current preset or load its base &amp; stats into an upgrade search.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Paste Item modal"
            className="p-1.5 rounded text-[#8f8c84] hover:text-[#ecebe6] hover:bg-[#1e1e28] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Paste Input Area */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="paste-item-textarea" className="text-xs font-medium text-[#c5c1b8]">
                PoE 2 Item Text (<span className="font-mono text-[#e0b455]">Ctrl+C</span>,{' '}
                <span className="font-mono text-[#e0b455]">Ctrl+Alt+C</span>, or raw PoE 2 Trade Unique text)
              </label>
              <div className="flex items-center gap-2 flex-wrap">
                {!rawText.trim() && inspectablePinnedPreset?.pinnedItem && (
                  <button
                    type="button"
                    data-testid="paste-inspect-pinned-btn"
                    onClick={() => handleUpdateRawText(inspectablePinnedPreset.pinnedItem!.rawText)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-[#1f1b11] border border-[#785e24] text-[#f2d08b] hover:border-[#c89b3c] hover:bg-[#2a2415] transition-colors cursor-pointer"
                  >
                    <Pin className="w-3 h-3 text-[#d4a53d]" />
                    <span className="truncate max-w-[200px]">
                      Inspect Pinned ({extractQuickItemNameFromRaw(inspectablePinnedPreset.pinnedItem.rawText)})
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleReadClipboard()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-[#1d1d27] border border-[#38384a] text-[#ecebe6] hover:border-[#c89b3c]/70 hover:text-[#f0e6cc] transition-colors cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5 text-[#c89b3c]" />
                  <span>Paste from Clipboard</span>
                </button>
                {rawText && (
                  <button
                    type="button"
                    onClick={() => {
                      handleUpdateRawText('');
                      textareaRef.current?.focus();
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-[#9c9990] hover:text-[#f87171] hover:bg-[#23191c] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>

            <textarea
              ref={textareaRef}
              id="paste-item-textarea"
              data-testid="paste-item-textarea"
              rows={4}
              value={rawText}
              onChange={(e) => handleUpdateRawText(e.target.value)}
              placeholder={`Paste a Rare/Magic item (Ctrl+C) OR any Unique item (Ctrl+C, Ctrl+Alt+C, or highlighted PoE 2 Trade website text)...`}
              className="w-full px-3 py-2 rounded bg-[#0c0c10] border border-[#2a2a36] text-xs font-mono text-[#ecebe6] placeholder:text-[#55534e] focus:border-[#c89b3c] focus:outline-none resize-y"
            />

            {clipboardError && (
              <p className="text-[11px] text-[#f59e0b]" role="alert">
                {clipboardError}
              </p>
            )}
          </div>

          {/* Shared Pin Controls Bar & VS Equipped Strip builders */}
          {(() => {
            const renderPinControlsBar = () => {
              if (!onPinItemToPreset) return null;
              if (pinnablePresets.length === 0) {
                return (
                  <div
                    data-testid="pin-controls-empty"
                    className="rounded-md border border-[#252532] bg-[#101016] px-3 py-1.5 flex items-center gap-2 text-[11px] text-[#85827a]"
                  >
                    <Pin className="w-3.5 h-3.5 text-[#6b6860] shrink-0" />
                    <span>Save a Rare or Unique preset in the sidebar to pin this item as equipped.</span>
                  </div>
                );
              }
              const target = effectivePinPreset;
              const pinnedName = target?.pinnedItem
                ? extractQuickItemNameFromRaw(target.pinnedItem.rawText)
                : null;
              return (
                <div
                  data-testid="pin-controls-bar"
                  className="rounded-md border border-[#2c2c39] bg-[#121219] px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <Pin className="w-3.5 h-3.5 text-[#c89b3c] shrink-0" />
                    <label
                      htmlFor="pin-target-preset-select"
                      className="text-[11px] font-medium text-[#a8a49a] shrink-0"
                    >
                      Equipped Slot:
                    </label>
                    <select
                      id="pin-target-preset-select"
                      data-testid="pin-target-preset-select"
                      value={target?.id ?? ''}
                      onChange={(e) => setSelectedPinPresetId(e.target.value)}
                      className="max-w-[230px] px-2 py-1 rounded bg-[#0c0c10] border border-[#323242] text-xs text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none cursor-pointer"
                    >
                      {orderedPinPresets.map((p) => {
                        const existingName = p.pinnedItem
                          ? extractQuickItemNameFromRaw(p.pinnedItem.rawText)
                          : null;
                        return (
                          <option key={p.id} value={p.id}>
                            {p.name}
                            {existingName ? ` (Pinned: ${existingName})` : ''}
                          </option>
                        );
                      })}
                    </select>
                    {pinnedName && !isCurrentPasteSameAsPinned && (
                      <span
                        data-testid="pin-currently-pinned-hint"
                        className="text-[11px] text-[#8f8c84] truncate max-w-[200px]"
                        title={`Currently pinned: ${pinnedName}`}
                      >
                        Currently pinned: <span className="text-[#d6d3ca] font-medium">{pinnedName}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {target && isCurrentPasteSameAsPinned ? (
                      <>
                        <span
                          data-testid="pin-status-pinned-badge"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold bg-[#0f2920] border border-[#1d6b4f] text-[#6ee7b7]"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Pinned</span>
                        </span>
                        <button
                          type="button"
                          data-testid="pin-unpin-btn"
                          onClick={() => onPinItemToPreset(target.id, null)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-[#1b1518] border border-[#4a262c] text-[#fca5a5] hover:bg-[#2a181c] transition-colors cursor-pointer"
                        >
                          <PinOff className="w-3 h-3" />
                          <span>Unpin</span>
                        </button>
                      </>
                    ) : target ? (
                      <>
                        <button
                          type="button"
                          data-testid="pin-item-btn"
                          onClick={() => onPinItemToPreset(target.id, rawText)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] transition-colors cursor-pointer"
                        >
                          <Pin className="w-3 h-3" />
                          <span>{target.pinnedItem ? 'Replace Pinned' : 'Pin as Equipped'}</span>
                        </button>
                        {target.pinnedItem && (
                          <button
                            type="button"
                            data-testid="pin-unpin-btn"
                            onClick={() => onPinItemToPreset(target.id, null)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-[#181822] border border-[#323242] text-[#a8a49a] hover:text-[#fca5a5] hover:border-[#5e2a31] transition-colors cursor-pointer"
                            title="Unpin currently equipped item"
                          >
                            <PinOff className="w-3 h-3" />
                            <span>Unpin</span>
                          </button>
                        )}
                      </>
                    ) : null}
                  </div>
                </div>
              );
            };

            const renderVsEquippedStrip = () => {
              if (!vsEquippedComparison) return null;
              const wPts = vsEquippedComparison.weightedScoreDelta;
              const wPct = vsEquippedComparison.weightedPctDelta;
              const hVal = vsEquippedComparison.holisticValueDelta;
              const hPct = vsEquippedComparison.holisticPctDelta;
              const deltaTone = (v: number | null) => {
                if (v === null || Math.abs(v) < 0.05) return 'text-[#a8a49a]';
                return v > 0 ? 'text-[#34d399]' : 'text-[#f87171]';
              };
              const fmtSigned = (v: number) => `${v > 0 ? '+' : ''}${formatNumberCompact(v)}`;

              return (
                <div
                  data-testid="vs-equipped-strip"
                  className="rounded-md border border-[#3d3420] bg-[#16140f] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#e0b455]">
                      <Pin className="w-3 h-3" />
                      <span>VS EQUIPPED</span>
                      <span className="normal-case tracking-normal text-[#d8d5cc] font-medium">
                        ({vsEquippedComparison.equippedName})
                      </span>
                    </span>

                    {wPts !== null && (
                      <span
                        data-testid="vs-equipped-wsum-delta"
                        className="inline-flex items-center gap-1 font-mono tabular-nums text-[11.5px]"
                      >
                        <span className="text-[#8f8c84]">W.Sum:</span>
                        <span className={`font-semibold ${deltaTone(wPct ?? wPts)}`}>
                          {fmtSigned(wPts)} pts
                          {wPct !== null ? ` (${fmtSigned(wPct)}%)` : ''}
                        </span>
                      </span>
                    )}

                    {hVal !== null && vsEquippedComparison.holisticLabel && (
                      <span
                        data-testid="vs-equipped-holistic-delta"
                        className="inline-flex items-center gap-1 font-mono tabular-nums text-[11.5px]"
                      >
                        <span className="text-[#8f8c84]">Holistic:</span>
                        <span className={`font-semibold ${deltaTone(hVal)}`}>
                          {fmtSigned(hVal)} {vsEquippedComparison.holisticLabel}
                          {hPct !== null ? ` (${fmtSigned(hPct)}%)` : ''}
                        </span>
                      </span>
                    )}
                  </div>

                  {vsEquippedComparison.hasAnyRunes && (
                    <button
                      type="button"
                      data-testid="vs-equipped-include-runes-toggle"
                      onClick={() => setCompareIncludeRunes((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10.5px] font-medium transition-colors cursor-pointer ${
                        compareIncludeRunes
                          ? 'bg-[#1a2638] border-[#3b6ca8] text-[#93c5fd]'
                          : 'bg-[#14141c] border-[#2e2e3d] text-[#9c9990] hover:text-[#ecebe6]'
                      }`}
                      title="Toggle whether socketed runes on equipped/candidate items are included in the comparison"
                    >
                      <span>{compareIncludeRunes ? 'Include Runes: ON' : 'Include Runes: OFF'}</span>
                    </button>
                  )}
                </div>
              );
            };

            return parsedUnique.isUnique && uniqueEvaluation ? (
              <UniquePasteView
                parsed={parsedUnique}
                evaluation={uniqueEvaluation}
                loadPlan={uniqueLoadPlan}
                activeTab={activeTab}
                onTabChange={setActiveTab}
                loadOverrides={uniqueLoadOverrides}
                onToggleLoadStat={handleToggleUniqueLoadStat}
                onChangeLoadMult={handleChangeUniqueLoadMult}
                onToggleLoadDirection={handleToggleUniqueLoadDirection}
                onResetLoadOverrides={() => setUniqueLoadOverrides({})}
                upgradeOffset={uniqueUpgradeOffset}
                targetPctInput={
                  uniqueUpgradeOffset !== null
                    ? String(effectiveUniqueTargetPct)
                    : uniqueCustomTargetInput
                }
                onSelectUpgradeOffset={handleSelectUniqueUpgradeOffset}
                onChangeTargetPctInput={handleChangeUniqueTargetInput}
                pinBarSlot={renderPinControlsBar()}
                vsEquippedSlot={renderVsEquippedStrip()}
                vsEquipped={vsEquippedComparison}
              />
            ) : parsed.isValid ? (
              <div className="space-y-4">
                {/* Compact Parsed Item Identity Strip */}
                <div
                  data-testid="parsed-item-header"
                  className="rounded-md border border-[#2c2c38] bg-[#101016] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs min-w-0">
                  <span className={`font-semibold ${rarityColor}`}>{parsed.itemName}</span>
                  {parsed.baseType && parsed.baseType !== parsed.itemName && (
                    <>
                      <span className="text-[#5e5c56]">·</span>
                      <span className="text-[#dcd9d0] font-medium">{parsed.baseType}</span>
                    </>
                  )}
                  {parsed.categoryLabel && (
                    <>
                      <span className="text-[#5e5c56]">·</span>
                      <span className="text-[#a8a49a]">{parsed.categoryLabel}</span>
                    </>
                  )}
                  {parsed.waystoneTier != null && (
                    <>
                      <span className="text-[#5e5c56]">·</span>
                      <span
                        data-testid="parsed-waystone-tier"
                        className="font-mono font-semibold text-[#e0b455]"
                      >
                        Tier {parsed.waystoneTier}
                      </span>
                    </>
                  )}
                  {parsed.itemLevel !== null && (
                    <>
                      <span className="text-[#5e5c56]">·</span>
                      <span className="font-mono text-[#c5c1b8]">ilvl {parsed.itemLevel}</span>
                    </>
                  )}
                  {parsed.sockets > 0 && (
                    <>
                      <span className="text-[#5e5c56]">·</span>
                      <span className="font-mono text-[#93c5fd]">
                        {parsed.sockets} {parsed.sockets === 1 ? 'Socket' : 'Sockets'}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {parsed.defenseSubtype && (
                    <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-[#1b1b24] border border-[#323242] text-[#d6d3ca]">
                      {getDefenseSubtypeShortLabel(parsed.defenseSubtype)}
                    </span>
                  )}
                  {parsed.isCorrupted && (
                    <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-[#2b1417] border border-[#6b262d] text-[#fca5a5]">
                      Corrupted
                    </span>
                  )}
                </div>
              </div>

              {/* Pin as Equipped Controls Bar */}
              {renderPinControlsBar()}

              {/* Two-Tab Mode Switcher */}
              <div
                role="tablist"
                aria-label="Paste item mode"
                className="grid grid-cols-2 gap-1.5 p-1 rounded-md bg-[#0d0d12] border border-[#242430]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'evaluate'}
                  data-testid="paste-tab-evaluate"
                  onClick={() => setActiveTab('evaluate')}
                  className={`flex items-center justify-center gap-2 px-3 py-2 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    activeTab === 'evaluate'
                      ? 'bg-[#c89b3c]/20 border border-[#c89b3c]/70 text-[#f5e7c1]'
                      : 'border border-transparent text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#16161f]'
                  }`}
                >
                  <Scale className="w-3.5 h-3.5" />
                  <span>Evaluate in Current Preset</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'load'}
                  data-testid="paste-tab-load"
                  onClick={() => setActiveTab('load')}
                  className={`flex items-center justify-center gap-2 px-3 py-2 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    activeTab === 'load'
                      ? 'bg-[#c89b3c]/20 border border-[#c89b3c]/70 text-[#f5e7c1]'
                      : 'border border-transparent text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#16161f]'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Load Item, Base &amp; Stats</span>
                  {loadPlan && (
                    <span
                      data-testid="paste-tab-load-count"
                      className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-[#1e1e29] text-[#d4d1c8]"
                    >
                      {loadPlan.checkedCount}
                    </span>
                  )}
                </button>
              </div>

              {/* TAB 1: Evaluate in Current Preset (Benchmark — read-only) */}
              {activeTab === 'evaluate' && evaluation && (
                <div className="space-y-3" data-testid="paste-evaluate-panel">
                  {evaluation.categoryMismatch && (
                    <div
                      data-testid="paste-category-mismatch"
                      className="rounded-md border border-[#5c4318] bg-[#21190d] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#f2d08b]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <AlertTriangle className="w-4 h-4 text-[#f59e0b] shrink-0" />
                        <span>
                          Pasted item is <strong>{parsed.categoryLabel}</strong>, while your active preset is{' '}
                          <strong>{evaluation.activeCategoryLabel}</strong>.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('load')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] cursor-pointer whitespace-nowrap"
                      >
                        <span>Load Item Instead</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  {resolvedSelectedMods.length === 0 && !evaluation.holisticBenchmark ? (
                    <div className="space-y-3">
                      <div className="rounded-md border border-[#272733] bg-[#101016] p-5 text-center space-y-2.5">
                        <p className="text-xs text-[#b7b4aa]">
                          No mods or Holistic target are currently active in the editor to benchmark against.
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveTab('load')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] cursor-pointer"
                        >
                          <span>Switch to Load Item, Base &amp; Stats</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {!isWaystoneCategory(parsed.categoryId) &&
                        canSimulateEquipment(parsed.holisticStats) && (
                          <QualityRunesSimulatorCard
                            itemKey={rawText}
                            holisticStats={parsed.holisticStats}
                            parsedSockets={parsed.sockets}
                            categoryId={parsed.categoryId}
                            holisticBenchmark={null}
                            showBaselineSummary
                          />
                        )}
                    </div>
                  ) : (
                    <>
                      {/* Prominent Score, Perfection & Holistic Summary */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className="rounded-md border border-[#2a2a36] bg-[#101016] px-3.5 py-2.5">
                          <div className="text-[11px] text-[#8f8c84]">
                            {evaluation.isWaystoneSignedScoring ? 'Waystone Net Score' : 'Item Score'}
                          </div>
                          <div
                            data-testid="eval-item-score"
                            className={`text-xl font-mono font-bold tabular-nums ${
                              evaluation.isWaystoneSignedScoring
                                ? evaluation.itemScore > 0
                                  ? 'text-[#34d399]'
                                  : evaluation.itemScore < 0
                                    ? 'text-[#fb923c]'
                                    : 'text-[#f0e6cc]'
                                : 'text-[#f0e6cc]'
                            }`}
                          >
                            {evaluation.isWaystoneSignedScoring
                              ? `${formatSignedNumberCompact(evaluation.itemScore)} pts`
                              : `${formatNumberCompact(evaluation.itemScore)} pts`}
                          </div>
                          <div className="text-[11px] font-mono text-[#8f8c84]">
                            {evaluation.isWaystoneSignedScoring ? 'Min Score: ' : 'Min Threshold: '}
                            <span className="text-[#c5c1b8]">
                              {evaluation.minThreshold !== undefined
                                ? evaluation.isWaystoneSignedScoring
                                  ? `≥ ${formatSignedNumberCompact(evaluation.minThreshold)} pts`
                                  : `${formatNumberCompact(evaluation.minThreshold)} pts`
                                : evaluation.isWaystoneSignedScoring
                                  ? 'Any'
                                  : 'None'}
                            </span>
                          </div>
                        </div>

                        {evaluation.isWaystoneSignedScoring ? (
                          <div className="rounded-md border border-[#2a2a36] bg-[#101016] px-3.5 py-2.5">
                            <div className="text-[11px] text-[#8f8c84]">Waystone Rules</div>
                            <div
                              data-testid="eval-waystone-breakdown"
                              className="text-sm font-mono font-bold tabular-nums mt-1 flex items-center gap-1.5 flex-wrap"
                            >
                              <span className="text-[#34d399]">
                                +{evaluation.waystoneBonusCount ?? 0} bonus
                              </span>
                              <span className="text-[#5d5a54]">·</span>
                              <span className="text-[#fb923c]">
                                -{evaluation.waystonePenaltyCount ?? 0} penalty
                              </span>
                              <span className="text-[#5d5a54]">·</span>
                              <span className="text-[#fda4af]">
                                {evaluation.rows.filter((r) => r.checked && r.mode === 'not').length} NOT
                              </span>
                            </div>
                            <div className="text-[11px] font-mono text-[#8f8c84] mt-0.5">
                              Least-Bad 6 Mods + Bonus Rewards
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-md border border-[#2a2a36] bg-[#101016] px-3.5 py-2.5">
                            <div className="text-[11px] text-[#8f8c84]">Perfection %</div>
                            <div
                              data-testid="eval-perfection-pct"
                              className="text-xl font-mono font-bold tabular-nums text-[#e0b455]"
                            >
                              {evaluation.perfectionPct.toFixed(1)}%
                            </div>
                            <div className="text-[11px] font-mono text-[#8f8c84]">
                              of Top-{evaluation.effectiveN} Max ({formatNumberCompact(evaluation.topNMax)} pts)
                            </div>
                          </div>
                        )}

                        <div
                          className={`rounded-md border px-3.5 py-2.5 flex flex-col justify-center ${
                            evaluation.overallPassed
                              ? 'border-[#255c44] bg-[#0f221a]'
                              : 'border-[#5e272d] bg-[#221215]'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            {evaluation.overallPassed ? (
                              <CheckCircle2 className="w-4 h-4 text-[#34d399] shrink-0" />
                            ) : (
                              <XCircle className="w-4 h-4 text-[#f87171] shrink-0" />
                            )}
                            <span
                              data-testid="eval-pass-badge"
                              className={`text-sm font-semibold ${
                                evaluation.overallPassed ? 'text-[#6ee7b7]' : 'text-[#fca5a5]'
                              }`}
                            >
                              {evaluation.overallPassed
                                ? 'Passes Preset'
                                : !evaluation.allNotsPassed
                                  ? evaluation.isWaystoneSignedScoring
                                    ? 'FAIL (Hard Brick)'
                                    : 'FAIL · Bricking mod'
                                  : 'Failing Preset'}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#b7b4aa] mt-0.5">
                            {evaluation.overallPassed
                              ? evaluation.isWaystoneSignedScoring
                                ? 'No hard bricks & meets optional Min Score'
                                : 'Meets Min Threshold & all active rules'
                              : (() => {
                                  const reasons: string[] = [];
                                  if (!evaluation.holisticPassed) reasons.push('Failed Holistic floor');
                                  if (!evaluation.allNotsPassed) reasons.push('Bricking mod (NOT) present');
                                  if (!evaluation.allCountsPassed) reasons.push('Failed COUNT group');
                                  if (!evaluation.allReqsPassed) reasons.push('Failed REQ check');
                                  if (!evaluation.passesThreshold) {
                                    reasons.push(
                                      `Needs +${formatNumberCompact(
                                        (evaluation.minThreshold ?? 0) - evaluation.itemScore
                                      )} pts`
                                    );
                                  }
                                  return reasons.join(' · ');
                                })()}
                          </div>
                        </div>
                      </div>

                      {/* Prominent Bricking / Excluded NOT Mod Alert Banner */}
                      {!evaluation.allNotsPassed && (() => {
                        const violatedNotRows = evaluation.rows.filter(
                          (r) => r.checked && r.mode === 'not' && r.notViolated
                        );
                        if (violatedNotRows.length === 0) return null;
                        return (
                          <div
                            data-testid="eval-not-bricking-banner"
                            className="rounded-md border border-[#8f2d38] bg-[#2a1216] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#fecdd3]"
                          >
                            <XCircle className="w-4 h-4 text-[#fb7185] shrink-0 mt-0.5" />
                            <div className="min-w-0 space-y-0.5">
                              <div className="font-semibold text-[#fda4af]">
                                FAIL — Bricking mod detected ({violatedNotRows.length} excluded{' '}
                                {violatedNotRows.length === 1 ? 'mod' : 'mods'})
                              </div>
                              <div className="text-[11px] text-[#f5c2c7] leading-snug">
                                {violatedNotRows
                                  .map((r) => `${r.mod.text} (${r.rolledDisplay})`)
                                  .join(' · ')}
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Holistic Benchmark Card (20% Quality, 0 Runes) */}
                      {evaluation.holisticBenchmark && (
                        <div
                          data-testid="eval-holistic-card"
                          className={`rounded-md border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 ${
                            evaluation.holisticBenchmark.passed
                              ? 'border-[#1f4d3b] bg-[#0e1c17]'
                              : 'border-[#5e272d] bg-[#1d1114]'
                          }`}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#9ee6cf]">
                                Holistic {evaluation.holisticBenchmark.modeLabel} (20% Q, 0 Runes)
                              </span>
                              <span
                                data-testid="eval-holistic-badge"
                                className={`px-1.5 py-0.2 rounded border text-[10px] font-mono font-semibold ${
                                  evaluation.holisticBenchmark.passed
                                    ? 'bg-[#113125] border-[#26634b] text-[#6ee7b7]'
                                    : 'bg-[#361419] border-[#7a2932] text-[#fda4af]'
                                }`}
                              >
                                {evaluation.holisticBenchmark.passed ? 'PASS' : 'FAIL'}
                              </span>
                            </div>
                            <div
                              data-testid="eval-holistic-value"
                              className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 font-mono tabular-nums"
                            >
                              {evaluation.holisticBenchmark.stats.map((st) => (
                                <span key={st.key} className="text-sm font-bold text-[#f0e6cc]">
                                  {st.itemNormalizedValue.toLocaleString()} {st.shortLabel}
                                  <span className="text-[11px] font-normal text-[#9c9990] ml-1.5">
                                    ({st.ceilingPct.toFixed(1)}% of {st.maxCeiling.toLocaleString()} max · Min{' '}
                                    <span className={st.passed ? 'text-[#6ee7b7]' : 'text-[#fca5a5]'}>
                                      {st.targetFloor.toLocaleString()}
                                    </span>
                                    )
                                  </span>
                                </span>
                              ))}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px]">
                              {evaluation.holisticBenchmark.rollQualityLabel && (
                                <span
                                  data-testid="eval-holistic-roll-quality"
                                  title={evaluation.holisticBenchmark.rollQualityTooltip || undefined}
                                  className={`font-mono text-[#e0b455] ${
                                    evaluation.holisticBenchmark.rollQualityTooltip
                                      ? 'cursor-help underline decoration-dotted decoration-[#8a6d2b] underline-offset-2'
                                      : ''
                                  }`}
                                >
                                  {evaluation.holisticBenchmark.rollQualityLabel}
                                </span>
                              )}
                              {(() => {
                                const modeDiffNote = formatHolisticRawDiffNote(
                                  parsed.holisticStats,
                                  evaluation.holisticBenchmark.mode
                                );
                                return modeDiffNote ? (
                                  <span
                                    data-testid="eval-holistic-diff-note"
                                    className="text-[10.5px] font-mono text-[#8f8c84]"
                                  >
                                    ({modeDiffNote})
                                  </span>
                                ) : null;
                              })()}
                              {(() => {
                                const breakdown = formatWeaponDpsBreakdown(
                                  parsed.holisticStats.normalizedPdps,
                                  parsed.holisticStats.normalizedEdps,
                                  parsed.holisticStats.normalizedTotalDps
                                );
                                return breakdown ? (
                                  <span
                                    data-testid="eval-holistic-dps-breakdown"
                                    className="px-1.5 py-0.2 rounded bg-[#14141d] border border-[#292938] text-[10px] font-mono tabular-nums text-[#b7b4aa]"
                                  >
                                    {breakdown}
                                  </span>
                                ) : null;
                              })()}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Interactive Quality & Runes What-If Simulator (Weapons & Armours, even when Holistic is Off) */}
                      {!isWaystoneCategory(parsed.categoryId) &&
                        canSimulateEquipment(parsed.holisticStats) && (
                          <QualityRunesSimulatorCard
                            itemKey={rawText}
                            holisticStats={parsed.holisticStats}
                            parsedSockets={parsed.sockets}
                            categoryId={parsed.categoryId}
                            holisticBenchmark={evaluation.holisticBenchmark}
                            showBaselineSummary={!evaluation.holisticBenchmark}
                          />
                        )}

                      {/* COUNT Group Evaluation Badges (shown only when preset has active COUNT groups) */}
                      {evaluation.countGroupResults.length > 0 && (
                        <div
                          data-testid="eval-count-group-badges"
                          className="flex flex-wrap items-center gap-1.5"
                        >
                          {evaluation.countGroupResults.map((cg) => {
                            const style = getCountGroupStyle(cg.group);
                            return (
                              <span
                                key={cg.group}
                                data-testid={`eval-count-group-badge-${cg.group}`}
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-mono tabular-nums ${
                                  cg.passed
                                    ? style.pillClass
                                    : 'bg-[#2b1418] border-[#7a2932] text-[#fda4af]'
                                }`}
                              >
                                <span className="font-semibold">
                                  COUNT {cg.group}: {cg.matchedCount}/{cg.requiredMin}
                                </span>
                                <span className="text-[10px] opacity-85">
                                  {cg.passed ? 'PASS' : 'FAIL'}
                                </span>
                              </span>
                            );
                          })}
                        </div>
                      )}

                      {/* Live VS EQUIPPED Comparison Strip */}
                      {renderVsEquippedStrip()}

                      {/* Per-Mod Breakdown Table (Interactive What-If) */}
                      {evaluation.rows.length > 0 && (
                      <div className="rounded-md border border-[#272733] bg-[#0f0f15] overflow-hidden">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-[#22222d] bg-[#14141c] text-[11px] text-[#8f8c84]">
                              <th className="py-2 pl-3 pr-1 w-8 font-medium">
                                <span className="sr-only">Include</span>
                              </th>
                              <th className="py-2 px-2 font-medium">
                                <div className="flex items-center justify-between gap-2">
                                  <span>Active Preset Mod</span>
                                  {evaluation.hasLocalTweaks && (
                                    <button
                                      type="button"
                                      data-testid="eval-reset-preset-btn"
                                      onClick={() => setEvalRowOverrides({})}
                                      className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#e0b455] hover:text-[#f5e7c1] cursor-pointer whitespace-nowrap"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>Reset to Preset</span>
                                    </button>
                                  )}
                                </div>
                              </th>
                              <th className="py-2 px-2 font-medium text-right w-20">Mult</th>
                              <th className="py-2 px-2.5 font-medium text-right">Item Roll</th>
                              {vsEquippedComparison && (
                                <th
                                  data-testid="eval-vs-equipped-col-header"
                                  className="py-2 px-2 font-medium text-right whitespace-nowrap"
                                >
                                  vs Equipped
                                </th>
                              )}
                              <th className="py-2 px-2.5 font-medium text-right">Points</th>
                              <th className="py-2 px-2.5 font-medium text-center">Rule</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#1d1d27]">
                            {evaluation.rows.map((row) => {
                              const rawMult =
                                evalRowOverrides[row.mod.id]?.rawMultiplier ??
                                formatMultInput(row.multiplier);
                              const isNotRow = row.mode === 'not';
                              const isCountRow = row.mode === 'count';
                              const countStyle =
                                isCountRow && row.countGroup !== undefined
                                  ? getCountGroupStyle(row.countGroup)
                                  : null;
                              return (
                                <tr
                                  key={row.mod.id}
                                  className={`transition-opacity ${
                                    !row.checked
                                      ? 'opacity-45 hover:bg-[#161620]'
                                      : isNotRow && row.notViolated
                                        ? 'bg-[#271216]/85 hover:bg-[#2e151a]'
                                        : 'hover:bg-[#161620]'
                                  }`}
                                >
                                  <td className="py-2 pl-3 pr-1 align-middle">
                                    <input
                                      type="checkbox"
                                      checked={row.checked}
                                      aria-label={`Evaluate ${row.mod.text}`}
                                      data-testid={`eval-mod-check-${row.mod.id}`}
                                      onChange={(e) => handleToggleEvalRow(row.mod.id, e.target.checked)}
                                      className={`rounded border-[#3a3a4a] bg-[#0c0c10] cursor-pointer ${
                                        isNotRow ? 'accent-[#f43f5e]' : 'accent-[#c89b3c]'
                                      }`}
                                    />
                                  </td>
                                  <td className="py-2 px-2">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      {row.isPseudo && (
                                        <span className="px-1 py-0.2 rounded text-[10px] font-mono bg-[#182838] text-[#7dd3fc] border border-[#2a4a68]">
                                          PSEUDO
                                        </span>
                                      )}
                                      <span
                                        className={
                                          !row.checked
                                            ? 'text-[#7a7870] line-through'
                                            : isNotRow && row.notViolated
                                              ? 'text-[#fda4af] font-medium'
                                              : row.matched
                                                ? 'text-[#ecebe6]'
                                                : 'text-[#7a7870]'
                                        }
                                      >
                                        {row.mod.text}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-1.5 px-2 text-right">
                                    <input
                                      type="number"
                                      step="0.1"
                                      min={evaluation.isWaystoneSignedScoring ? -100 : 0}
                                      value={rawMult}
                                      disabled={!row.checked || isNotRow}
                                      aria-label={`What-if multiplier for ${row.mod.text}`}
                                      data-testid={`eval-mod-mult-${row.mod.id}`}
                                      onChange={(e) => handleEvalMultChange(row.mod.id, e.target.value)}
                                      className={`w-16 px-1.5 py-0.5 text-right font-mono text-xs tabular-nums rounded bg-[#0c0c10] border focus:outline-none ${
                                        !row.checked || isNotRow
                                          ? 'border-[#23232e] text-[#615f59] opacity-50 cursor-not-allowed'
                                          : Math.abs(row.multiplier - row.presetMultiplier) > 1e-6
                                            ? 'border-[#c89b3c] text-[#f5e7c1]'
                                            : row.multiplier < 0
                                              ? 'border-[#7c342b] text-[#fdba74] focus:border-[#fb923c]'
                                              : 'border-[#2d2d39] text-[#f0e6cc] focus:border-[#c89b3c]'
                                      }`}
                                    />
                                  </td>
                                  <td
                                    className={`py-2 px-2.5 text-right font-mono tabular-nums ${
                                      row.checked && isNotRow && row.notViolated
                                        ? 'text-[#fda4af]'
                                        : row.checked && row.matched
                                          ? 'text-[#d8d5cc]'
                                          : 'text-[#615f59]'
                                    }`}
                                  >
                                    {row.rolledDisplay}
                                  </td>
                                  {vsEquippedComparison && (() => {
                                    const diff = vsEquippedComparison.perModDiffByModId.get(row.mod.id);
                                    return (
                                      <td
                                        data-testid={`eval-vs-diff-${row.mod.id}`}
                                        className="py-2 px-2 text-right font-mono tabular-nums whitespace-nowrap text-[11px]"
                                      >
                                        {!diff || diff.status === 'none' ? (
                                          <span className="text-[#55534e]">—</span>
                                        ) : diff.status === 'new' ? (
                                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#0f2b22] border border-[#1f6b50] text-[#34d399]">
                                            NEW
                                          </span>
                                        ) : diff.status === 'lost' ? (
                                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#2b1418] border border-[#7a2932] text-[#fda4af]">
                                            LOST
                                          </span>
                                        ) : diff.status === 'same' ? (
                                          <span className="text-[#78756e]">0</span>
                                        ) : diff.status === 'up' ? (
                                          <span className="text-[#34d399] font-semibold">{diff.label}</span>
                                        ) : (
                                          <span className="text-[#f87171] font-semibold">{diff.label}</span>
                                        )}
                                      </td>
                                    );
                                  })()}
                                  <td
                                    className={`py-2 px-2.5 text-right font-mono tabular-nums font-semibold ${
                                      row.checked && isNotRow
                                        ? 'text-[#f87171]/70 text-[11px]'
                                        : row.checked && row.points > 0
                                          ? 'text-[#34d399]'
                                          : row.checked && row.points < 0
                                            ? 'text-[#fb923c]'
                                            : 'text-[#615f59]'
                                    }`}
                                  >
                                    {row.checked && isNotRow
                                      ? 'EXCL'
                                      : row.checked && row.points > 0
                                        ? `+${formatNumberCompact(row.points)}`
                                        : row.checked && row.points < 0
                                          ? formatNumberCompact(row.points)
                                          : '0'}
                                  </td>
                                  <td className="py-2 px-2.5 text-center font-mono text-[11px] whitespace-nowrap">
                                    {!row.checked ? (
                                      <span className="text-[#55534e]">—</span>
                                    ) : isNotRow ? (
                                      row.notViolated ? (
                                        <span
                                          data-testid={`eval-not-violated-${row.mod.id}`}
                                          className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#3b151b] border border-[#8f2d38] text-[#fda4af] text-[10px] font-semibold"
                                        >
                                          FAIL · Bricking mod
                                        </span>
                                      ) : (
                                        <span className="text-[#7a7870] text-[10px]">NOT · OK</span>
                                      )
                                    ) : isCountRow && countStyle ? (
                                      <span
                                        className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-semibold ${
                                          row.countMatched
                                            ? countStyle.pillClass
                                            : 'bg-[#171721] border-[#2d2d3b] text-[#7a7870]'
                                        }`}
                                      >
                                        C{row.countGroup} · {row.countMatched ? 'HIT' : `MISS${row.reqMin ? ` (≥${row.reqMin})` : ''}`}
                                      </span>
                                    ) : row.reqPassed === null ? (
                                      <span className="text-[#55534e]">—</span>
                                    ) : row.reqPassed ? (
                                      <span className="text-[#34d399]">REQ · PASS</span>
                                    ) : (
                                      <span className="text-[#f87171]">
                                        REQ · FAIL{row.reqMin ? ` (≥${row.reqMin})` : ''}
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      )}

                      <p className="text-[11px] text-[#7f7d75]">
                        {evaluation.rows.length === 0
                          ? `Holistic-only preset benchmark at Max ilvl ${maxIlvl}.`
                          : evaluation.hasLocalTweaks
                            ? `What-if preview at Max ilvl ${maxIlvl}. Local tweaks stay inside this modal and never overwrite your active preset.`
                            : `Read-only benchmark at Max ilvl ${maxIlvl}. Uncheck mods or tweak Mult for a non-destructive what-if preview.`}
                      </p>
                    </>
                  )}
                </div>
              )}

              {/* TAB 2: Load Item, Base & Stats (Full Load / Upgrade Search) */}
              {activeTab === 'load' && loadPlan && (
                <div className="space-y-3.5" data-testid="paste-load-panel">
                  {/* Load Toggles */}
                  <div className="rounded-md border border-[#272733] bg-[#101016] p-3 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:flex-wrap gap-x-5 gap-y-2 text-xs">
                      <label
                        className={`inline-flex items-center gap-2 ${
                          parsed.baseType ? 'text-[#ecebe6] cursor-pointer' : 'text-[#66645e] cursor-not-allowed'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(setBaseType && parsed.baseType)}
                          disabled={!parsed.baseType}
                          onChange={(e) => setSetBaseType(e.target.checked)}
                          className="rounded border-[#3a3a4a] bg-[#0c0c10] accent-[#c89b3c]"
                        />
                        <span>
                          Set Base Type:{' '}
                          <strong className="text-[#e0b455]">{parsed.baseType ?? 'Not detected'}</strong>
                        </span>
                      </label>

                      <label
                        className={`inline-flex items-center gap-2 ${
                          loadPlan.canGroupResistances
                            ? 'text-[#ecebe6] cursor-pointer'
                            : 'text-[#66645e] cursor-not-allowed'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(groupResistancesIntoPseudo && loadPlan.canGroupResistances)}
                          disabled={!loadPlan.canGroupResistances}
                          onChange={(e) => setGroupResistancesIntoPseudo(e.target.checked)}
                          className="rounded border-[#3a3a4a] bg-[#0c0c10] accent-[#c89b3c]"
                        />
                        <span>Group resistances into PSEUDO Total Resistance</span>
                      </label>

                      {loadPlan.holisticPlan.supported && (
                        <label className="inline-flex items-center gap-2 text-[#ecebe6] cursor-pointer">
                          <input
                            type="checkbox"
                            data-testid="load-use-holistic-checkbox"
                            checked={useHolisticTarget}
                            onChange={(e) => {
                              setUseHolisticTarget(e.target.checked);
                              setLoadRowOverrides({});
                            }}
                            className="rounded border-[#3a3a4a] bg-[#0c0c10] accent-[#10b981]"
                          />
                          <span>
                            Use Holistic Target{' '}
                            <strong className="text-[#6ee7b7]">
                              ({loadPlan.holisticPlan.modeLabel})
                            </strong>
                          </span>
                        </label>
                      )}

                      <label
                        className={`inline-flex items-center gap-2 ${
                          loadPlan.canApplyMinSockets
                            ? 'text-[#ecebe6] cursor-pointer'
                            : 'text-[#66645e] cursor-not-allowed'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(includeMinSockets && loadPlan.canApplyMinSockets)}
                          disabled={!loadPlan.canApplyMinSockets}
                          onChange={(e) => setIncludeMinSockets(e.target.checked)}
                          className="rounded border-[#3a3a4a] bg-[#0c0c10] accent-[#c89b3c]"
                        />
                        <span>Include Min Sockets ({parsed.sockets})</span>
                      </label>
                    </div>
                  </div>

                  {/* Compact Holistic Item Summary & Quick Threshold Pills (Tab 2 when enabled) */}
                  {loadPlan.holisticPlan.enabled && loadPlan.holisticPlan.benchmark && (
                    <div
                      data-testid="load-holistic-summary"
                      className="rounded-md border border-[#1f4d3b] bg-[#0e1c17] px-3.5 py-2.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#9ee6cf]">
                            Holistic {loadPlan.holisticPlan.modeLabel} @ 20% Q (0 Runes)
                          </div>
                          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 font-mono tabular-nums">
                            {loadPlan.holisticPlan.benchmark.stats.map((st) => (
                              <span key={st.key} className="text-sm font-bold text-[#f0e6cc]">
                                {st.itemNormalizedValue.toLocaleString()} {st.shortLabel}
                                <span className="text-[11px] font-normal text-[#9c9990] ml-1.5">
                                  ({st.ceilingPct.toFixed(1)}% of {st.maxCeiling.toLocaleString()} max)
                                </span>
                              </span>
                            ))}
                          </div>
                        </div>
                        <div className="text-right text-[11px] font-mono">
                          {loadPlan.holisticPlan.benchmark.rollQualityLabel && (
                            <div
                              data-testid="load-holistic-roll-quality"
                              title={loadPlan.holisticPlan.benchmark.rollQualityTooltip || undefined}
                              className={`text-[#e0b455] ${
                                loadPlan.holisticPlan.benchmark.rollQualityTooltip
                                  ? 'cursor-help underline decoration-dotted decoration-[#8a6d2b] underline-offset-2'
                                  : ''
                              }`}
                            >
                              {loadPlan.holisticPlan.benchmark.rollQualityLabel}
                            </div>
                          )}
                          {loadPlan.holisticPlan.diffNote && (
                            <div className="text-[10px] text-[#8f8c84]">
                              ({loadPlan.holisticPlan.diffNote})
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        {([
                          { offset: 0 as const, label: 'Match (+0%)' },
                          { offset: 5 as const, label: 'Upgrade (+5%)' },
                          { offset: 10 as const, label: 'Upgrade (+10%)' },
                        ]).map(({ offset, label }) => {
                          const preview = loadPlan.holisticPlan.previewFloorsByOffset[offset];
                          const active = holisticUpgradeOffset === offset;
                          return (
                            <button
                              key={offset}
                              type="button"
                              data-testid={`holistic-offset-${offset}`}
                              aria-pressed={active}
                              onClick={() => setHolisticUpgradeOffset(offset)}
                              className={`px-2 py-1.5 rounded border text-left transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#113326] border-[#34d399] text-[#d1fae5]'
                                  : 'bg-[#0c1412] border-[#1f3b30] text-[#9c9990] hover:border-[#2e5a49] hover:text-[#ecebe6]'
                              }`}
                            >
                              <div className="text-[11px] font-semibold leading-tight">{label}</div>
                              <div className="text-[10px] font-mono text-[#9ee6cf] mt-0.5 truncate">
                                {preview.pct}%{preview.summary ? ` · Min ${preview.summary}` : ''}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Loaded Item Score & Perfection */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="rounded-md border border-[#2a2a36] bg-[#101016] px-3.5 py-2.5 flex items-baseline justify-between">
                      <div>
                        <div className="text-[11px] text-[#8f8c84]">Item Score (Loaded Mods)</div>
                        <div
                          data-testid="load-item-score"
                          className="text-lg font-mono font-bold tabular-nums text-[#f0e6cc]"
                        >
                          {formatNumberCompact(loadPlan.itemScore)} pts
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] text-[#8f8c84]">Perfection</div>
                        <div
                          data-testid="load-perfection-pct"
                          className="text-lg font-mono font-bold tabular-nums text-[#e0b455]"
                        >
                          {loadPlan.perfectionPct.toFixed(1)}%
                        </div>
                      </div>
                    </div>

                    <div className="rounded-md border border-[#2a2a36] bg-[#101016] px-3.5 py-2.5 flex flex-col justify-center">
                      <div className="text-[11px] text-[#8f8c84]">Target Category &amp; Normalization</div>
                      <div className="text-xs text-[#ecebe6] font-medium mt-0.5">
                        {loadPlan.targetCategoryMeta.label}
                        {loadPlan.targetCategoryMeta.hasDefenseSubtypes && (
                          <span className="text-[#a8a49a]">
                            {' '}
                            · Defense:{' '}
                            {loadPlan.targetDefenseSubtype === 'all'
                              ? 'All'
                              : getDefenseSubtypeShortLabel(loadPlan.targetDefenseSubtype)}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-[#8f8c84] mt-0.5">
                        Top-{loadPlan.targetN} Max: {formatNumberCompact(loadPlan.topNMax)} pts (ilvl {maxIlvl})
                      </div>
                    </div>
                  </div>

                  {/* Loaded Mods Breakdown Table (Interactive Checkboxes & Mult) */}
                  {loadPlan.rows.length > 0 ? (
                    <div className="rounded-md border border-[#272733] bg-[#0f0f15] overflow-hidden">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#22222d] bg-[#14141c] text-[11px] text-[#8f8c84]">
                            <th className="py-2 pl-3 pr-1 w-8 font-medium">
                              <span className="sr-only">Include</span>
                            </th>
                            <th className="py-2 px-2 font-medium">
                              <div className="flex items-center justify-between gap-2">
                                <span>Mod to Load</span>
                                {loadPlan.hasWeightTweaks && (
                                  <button
                                    type="button"
                                    data-testid="load-reset-weights-btn"
                                    onClick={() => setLoadRowOverrides({})}
                                    className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#e0b455] hover:text-[#f5e7c1] cursor-pointer whitespace-nowrap"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Reset weights</span>
                                  </button>
                                )}
                              </div>
                            </th>
                            <th className="py-2 px-2 font-medium text-right w-20">Mult</th>
                            <th className="py-2 px-2.5 font-medium text-right">Rolled Value</th>
                            <th className="py-2 px-3 font-medium text-right">Points</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1d1d27]">
                          {loadPlan.rows.map((row) => {
                            const rawMult =
                              loadRowOverrides[row.mod.id]?.rawMultiplier ??
                              formatMultInput(row.multiplier);
                            return (
                              <tr
                                key={row.mod.id}
                                className={`hover:bg-[#161620] transition-opacity ${
                                  row.checked ? '' : 'opacity-45'
                                }`}
                              >
                                <td className="py-2 pl-3 pr-1 align-middle">
                                  <input
                                    type="checkbox"
                                    checked={row.checked}
                                    aria-label={`Include ${row.mod.text}`}
                                    data-testid={`load-mod-check-${row.mod.id}`}
                                    onChange={(e) => handleToggleLoadRow(row.mod.id, e.target.checked)}
                                    className="rounded border-[#3a3a4a] bg-[#0c0c10] accent-[#c89b3c] cursor-pointer"
                                  />
                                </td>
                                <td className="py-2 px-2">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {row.isPseudo && (
                                      <span className="px-1 py-0.2 rounded text-[10px] font-mono bg-[#182838] text-[#7dd3fc] border border-[#2a4a68]">
                                        PSEUDO
                                      </span>
                                    )}
                                    {row.sourceTag === 'desecrated' && (
                                      <span className="px-1 py-0.2 rounded text-[10px] font-mono bg-[#251833] text-[#d8b4fe] border border-[#4c2e6b]">
                                        Desecrated
                                      </span>
                                    )}
                                    {row.mod.pool === 'corrupted' && (
                                      <span className="px-1 py-0.2 rounded text-[10px] font-mono bg-[#2b1417] text-[#fca5a5] border border-[#6b262d]">
                                        Vaal
                                      </span>
                                    )}
                                    {row.inHolistic && (
                                      <span
                                        data-testid={`load-in-holistic-${row.mod.id}`}
                                        className="px-1 py-0.2 rounded text-[10px] font-mono bg-[#0f2920] text-[#6ee7b7] border border-[#1f5c45]"
                                      >
                                        In Holistic
                                      </span>
                                    )}
                                    <span
                                      className={
                                        row.checked ? 'text-[#ecebe6]' : 'text-[#7a7870] line-through'
                                      }
                                    >
                                      {row.mod.text}
                                    </span>
                                  </div>
                                </td>
                                <td className="py-1.5 px-2 text-right">
                                  <input
                                    type="number"
                                    step="0.1"
                                    min="0"
                                    value={rawMult}
                                    disabled={!row.checked}
                                    aria-label={`Multiplier for ${row.mod.text}`}
                                    data-testid={`load-mod-mult-${row.mod.id}`}
                                    onChange={(e) => handleLoadMultChange(row.mod.id, e.target.value)}
                                    className={`w-16 px-1.5 py-0.5 text-right font-mono text-xs tabular-nums rounded bg-[#0c0c10] border focus:outline-none ${
                                      !row.checked
                                        ? 'border-[#23232e] text-[#615f59] cursor-not-allowed'
                                        : Math.abs(row.multiplier - 1.0) > 1e-6
                                          ? 'border-[#c89b3c] text-[#f5e7c1]'
                                          : 'border-[#2d2d39] text-[#f0e6cc] focus:border-[#c89b3c]'
                                    }`}
                                  />
                                </td>
                                <td
                                  className={`py-2 px-2.5 text-right font-mono tabular-nums ${
                                    row.checked ? 'text-[#d8d5cc]' : 'text-[#615f59]'
                                  }`}
                                >
                                  {row.rolledDisplay}
                                </td>
                                <td
                                  className={`py-2 px-3 text-right font-mono tabular-nums font-semibold ${
                                    row.checked && row.points > 0 ? 'text-[#34d399]' : 'text-[#615f59]'
                                  }`}
                                >
                                  {row.checked && row.points > 0
                                    ? `+${formatNumberCompact(row.points)}`
                                    : '0'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="rounded-md border border-[#3a2a1a] bg-[#1c160f] p-3.5 text-xs text-[#f0cfa0]">
                      No matching explicit mods were found in this category&apos;s database. Try updating the RePoE database or inspect Ignored / Unmatched Lines below.
                    </div>
                  )}

                  {/* Upgrade Threshold Quick-Selector */}
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-[#c5c1b8]">Upgrade Threshold</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {(
                        [
                          {
                            id: 'auto' as const,
                            label: `Auto (${thresholdSettings.targetPerfectionPct}%)`,
                            sub: `Min ${formatNumberCompact(loadPlan.autoMin)}`,
                          },
                          {
                            id: 'match' as const,
                            label: 'Match item (+0%)',
                            sub: `Min ${Math.round(loadPlan.itemScore)}`,
                          },
                          {
                            id: 'plus10' as const,
                            label: 'Upgrade (+10%)',
                            sub: `Min ${Math.round(loadPlan.itemScore * 1.1)}`,
                          },
                          {
                            id: 'plus20' as const,
                            label: 'Upgrade (+20%)',
                            sub: `Min ${Math.round(loadPlan.itemScore * 1.2)}`,
                          },
                        ] as const
                      ).map((opt) => {
                        const selected = upgradeMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            data-testid={`upgrade-mode-${opt.id}`}
                            aria-pressed={selected}
                            onClick={() => setUpgradeMode(opt.id)}
                            className={`px-2.5 py-2 rounded border text-left transition-colors cursor-pointer ${
                              selected
                                ? 'bg-[#c89b3c]/20 border-[#c89b3c] text-[#f5e7c1]'
                                : 'bg-[#0e0e14] border-[#282834] text-[#a8a49a] hover:border-[#3e3e52] hover:text-[#ecebe6]'
                            }`}
                          >
                            <div className="text-[11px] font-semibold leading-tight">{opt.label}</div>
                            <div className="text-[10px] font-mono text-[#9c9990] mt-0.5">{opt.sub}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Shared Collapsible Ignored / Unmatched Lines Drawer */}
              {parsed.ignoredLines.length > 0 && (
                <div className="rounded-md border border-[#242430] bg-[#0f0f14] overflow-hidden">
                  <button
                    type="button"
                    data-testid="ignored-lines-toggle"
                    aria-expanded={ignoredDrawerOpen}
                    onClick={() => setIgnoredDrawerOpen((prev) => !prev)}
                    className="w-full px-3.5 py-2 flex items-center justify-between text-xs text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#15151d] transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      {ignoredDrawerOpen ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                      <span>Ignored / Unmatched Lines ({parsed.ignoredLines.length})</span>
                    </span>
                    <span className="text-[10px] text-[#73706a]">
                      Runes, enchants, base implicits &amp; unrecognized lines
                    </span>
                  </button>

                  {ignoredDrawerOpen && (
                    <div
                      data-testid="ignored-lines-list"
                      className="border-t border-[#20202b] divide-y divide-[#1a1a24] max-h-44 overflow-y-auto"
                    >
                      {parsed.ignoredLines.map((line, idx) => {
                        const badge = REASON_BADGE_STYLES[line.reason];
                        return (
                          <div
                            key={`${idx}-${line.rawText}`}
                            className="px-3.5 py-1.5 flex items-start justify-between gap-2 text-[11px]"
                          >
                            <div className="min-w-0">
                              <div className="font-mono text-[#c5c1b8] break-words">{line.rawText}</div>
                              <div className="text-[10px] text-[#7a7870]">{line.note}</div>
                            </div>
                            <span
                              className={`shrink-0 px-1.5 py-0.5 rounded border text-[10px] font-mono ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : rawText.trim().length > 0 ? (
            <div className="rounded-md border border-[#5e272d] bg-[#221215] p-3.5 text-xs text-[#fca5a5]">
              Could not recognize a Path of Exile 2 item or Unique name. Copy an item in-game with{' '}
              <span className="font-mono">Ctrl+C</span> / <span className="font-mono">Ctrl+Alt+C</span>, or paste highlighted text from the PoE 2 Trade website for any known Unique.
            </div>
          ) : null;
          })()}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-[#24242f] bg-[#111116] shrink-0">
          <span className="text-[11px] text-[#7f7d75] hidden sm:inline">
            Tip: Press <span className="font-mono text-[#c5c1b8]">Ctrl+V</span> anywhere outside an input to open this automatically.
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded text-xs font-medium bg-[#1c1c25] border border-[#2f2f3d] text-[#c5c1b8] hover:text-[#ecebe6] hover:border-[#424255] cursor-pointer"
            >
              Close
            </button>
            {parsedUnique.isUnique &&
              activeTab === 'load' &&
              uniqueLoadPlan &&
              uniqueLoadPlan.rows.length > 0 &&
              onApplyUniqueLoadPlan && (
                <button
                  type="button"
                  data-testid="paste-apply-unique-btn"
                  onClick={() => onApplyUniqueLoadPlan(uniqueLoadPlan)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded text-xs font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] transition-colors cursor-pointer"
                >
                  <span>Apply to Unique Mode</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            {!parsedUnique.isUnique && activeTab === 'load' && loadPlan && parsed.isValid && (
              <button
                type="button"
                data-testid="paste-apply-editor-btn"
                onClick={() => onApplyLoadPlan(loadPlan, parsed)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded text-xs font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] transition-colors cursor-pointer"
              >
                <span>Apply to Editor</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
