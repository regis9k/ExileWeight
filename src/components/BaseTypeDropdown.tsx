import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { BaseItemEntry, BaseStatRange, DefenseSubtype } from '../types/poe2';
import { isNormalRareDroppableBase } from '../utils/repoeParser';

interface BaseTypeDropdownProps {
  id?: string;
  value: string;
  items: BaseItemEntry[];
  categoryLabel: string;
  showDefenseBadge: boolean;
  onChange: (value: string) => void;
}

interface DropdownOption {
  value: string;
  label: string;
  entry: BaseItemEntry | null;
  isCustomFallback?: boolean;
}

const DEFENSE_BADGE_LABELS: Record<Exclude<DefenseSubtype, 'all'>, string> = {
  str: 'STR',
  dex: 'DEX',
  int: 'INT',
  str_dex: 'STR/DEX',
  str_int: 'STR/INT',
  dex_int: 'DEX/INT',
};

function formatRangeValue(range?: BaseStatRange): string | null {
  if (!range) return null;
  if (range.min === range.max) return String(range.min);
  return `${range.min}–${range.max}`;
}

function formatCompactDecimal(value: number, maxDecimals = 2): string {
  const rounded = Number(value.toFixed(maxDecimals));
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function formatSignedPercent(value: number): string {
  const absStr = formatCompactDecimal(Math.abs(value), 1);
  return value > 0 ? `+${absStr}%` : `-${absStr}%`;
}

function buildRequirementsParts(entry: BaseItemEntry): string[] {
  const parts: string[] = [];
  const req = entry.requirements;
  const lvl = req?.level && req.level > 0 ? req.level : entry.dropLevel > 0 ? entry.dropLevel : 0;
  if (lvl > 0) parts.push(`Lvl ${lvl}`);
  if (req?.str && req.str > 0) parts.push(`${req.str} Str`);
  if (req?.dex && req.dex > 0) parts.push(`${req.dex} Dex`);
  if (req?.int && req.int > 0) parts.push(`${req.int} Int`);
  return parts;
}

interface BaseItemTooltipCardProps {
  entry: BaseItemEntry;
  categoryLabel: string;
  anchorRect: DOMRect;
  menuRect?: DOMRect | null;
}

const BaseItemTooltipCard: React.FC<BaseItemTooltipCardProps> = ({
  entry,
  categoryLabel,
  anchorRect,
  menuRect,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ left: number; top: number; ready: boolean }>({
    left: -9999,
    top: -9999,
    ready: false,
  });

  const updatePosition = useCallback(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const gap = 10;
    const cardEl = cardRef.current;
    const cardWidth = Math.min(316, vw - margin * 2);
    const cardHeight = cardEl ? cardEl.offsetHeight : 220;

    let left: number;
    let top: number;

    if (menuRect) {
      // Anchor beside the open dropdown menu; prefer right, flip left if clipped
      const spaceRight = vw - menuRect.right - margin;
      const spaceLeft = menuRect.left - margin;
      if (spaceRight >= cardWidth + gap) {
        left = menuRect.right + gap;
      } else if (spaceLeft >= cardWidth + gap) {
        left = menuRect.left - gap - cardWidth;
      } else if (spaceRight >= spaceLeft) {
        left = Math.max(margin, vw - margin - cardWidth);
      } else {
        left = margin;
      }
      top = anchorRect.top - 8;
    } else {
      // Trigger hover while closed: prefer right or below without clipping
      const spaceRight = vw - anchorRect.right - margin;
      const spaceLeft = anchorRect.left - margin;
      if (spaceRight >= cardWidth + gap) {
        left = anchorRect.right + gap;
        top = anchorRect.top - 4;
      } else if (spaceLeft >= cardWidth + gap) {
        left = anchorRect.left - gap - cardWidth;
        top = anchorRect.top - 4;
      } else {
        left = Math.max(margin, Math.min(anchorRect.left, vw - margin - cardWidth));
        top =
          anchorRect.bottom + 8 + cardHeight <= vh - margin
            ? anchorRect.bottom + 8
            : anchorRect.top - cardHeight - 8;
      }
    }

    // Clamp strictly inside viewport bounds
    left = Math.max(margin, Math.min(left, vw - margin - cardWidth));
    top = Math.max(margin, Math.min(top, vh - margin - cardHeight));

    setCoords({ left, top, ready: true });
  }, [anchorRect, menuRect]);

  useLayoutEffect(() => {
    updatePosition();
  }, [updatePosition, entry]);

  const statRows: Array<{ label: string; value: string; tone?: 'default' | 'gold' | 'penalty' | 'positive' }> = [];
  const def = entry.defences;
  if (def) {
    const ar = formatRangeValue(def.armour);
    const ev = formatRangeValue(def.evasion);
    const es = formatRangeValue(def.energyShield);
    if (ar) statRows.push({ label: 'Armour', value: ar });
    if (ev) statRows.push({ label: 'Evasion', value: ev });
    if (es) statRows.push({ label: 'Energy Shield', value: es });
    if (typeof def.blockChance === 'number' && def.blockChance > 0) {
      statRows.push({ label: 'Block Chance', value: `${formatCompactDecimal(def.blockChance, 1)}%` });
    }
    if (typeof def.movementPenalty === 'number' && def.movementPenalty !== 0) {
      statRows.push({
        label: 'Movement Speed',
        value: formatSignedPercent(def.movementPenalty),
        tone: def.movementPenalty < 0 ? 'penalty' : 'positive',
      });
    }
  }

  const wep = entry.weapon;
  if (wep) {
    if (typeof wep.physMin === 'number' && typeof wep.physMax === 'number' && wep.physMax > 0) {
      statRows.push({ label: 'Physical Damage', value: `${wep.physMin}–${wep.physMax}` });
    }
    if (typeof wep.critChance === 'number' && wep.critChance > 0) {
      statRows.push({ label: 'Critical Hit Chance', value: `${formatCompactDecimal(wep.critChance, 2)}%` });
    }
    if (typeof wep.attacksPerSecond === 'number' && wep.attacksPerSecond > 0) {
      statRows.push({ label: 'Attacks per Second', value: formatCompactDecimal(wep.attacksPerSecond, 2) });
    }
    if (typeof wep.range === 'number' && wep.range > 0) {
      statRows.push({ label: 'Weapon Range', value: `${formatCompactDecimal(wep.range, 1)}m` });
    }
    if (typeof wep.reloadTime === 'number' && wep.reloadTime > 0) {
      statRows.push({ label: 'Reload Time', value: `${formatCompactDecimal(wep.reloadTime, 2)}s` });
    }
  }

  if (typeof entry.spirit === 'number' && entry.spirit > 0) {
    statRows.push({ label: 'Spirit', value: String(entry.spirit), tone: 'gold' });
  }

  const reqParts = buildRequirementsParts(entry);
  const implicits = entry.implicitsFull ?? [];
  const defenseBadge = entry.defenseSubtype ? DEFENSE_BADGE_LABELS[entry.defenseSubtype] : null;

  return createPortal(
    <div
      ref={cardRef}
      role="tooltip"
      data-testid="base-type-tooltip"
      style={{
        position: 'fixed',
        left: `${coords.left}px`,
        top: `${coords.top}px`,
        width: 'min(316px, calc(100vw - 24px))',
        visibility: coords.ready ? 'visible' : 'hidden',
      }}
      className="z-[90] pointer-events-none rounded-lg border border-[#c89b3c]/55 bg-[#101016]/98 shadow-[0_14px_38px_rgba(0,0,0,0.88)] p-3 text-left"
    >
      {/* Header: Base Name + Category / Defense Subtype */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="font-display text-sm font-semibold text-[#f3e6c6] leading-snug break-words">
            {entry.name}
          </div>
          <div className="text-[11px] text-[#8f8c83] mt-0.5">{categoryLabel}</div>
        </div>
        {defenseBadge && (
          <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#221d14] border border-[#6e5628]/80 text-[#e0b455]">
            {defenseBadge}
          </span>
        )}
      </div>

      {/* Base Stats Section */}
      {statRows.length > 0 && (
        <div className="mt-2 pt-2 border-t border-[#242432] space-y-1">
          {statRows.map((row) => (
            <div key={row.label} className="flex items-baseline justify-between gap-3 text-xs">
              <span className="text-[#9c9990]">{row.label}</span>
              <span
                className={`font-mono tabular-nums font-medium ${
                  row.tone === 'gold'
                    ? 'text-[#e0b455]'
                    : row.tone === 'penalty'
                      ? 'text-[#fca5a5]'
                      : row.tone === 'positive'
                        ? 'text-[#6ee7b7]'
                        : 'text-[#ecebe6]'
                }`}
              >
                {row.value}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Requirements Line */}
      {reqParts.length > 0 && (
        <div className="mt-2 pt-2 border-t border-[#242432] text-xs">
          <span className="text-[#8f8c83] mr-1.5">Req:</span>
          <span className="font-mono tabular-nums text-[#dcd9d0]">{reqParts.join(' · ')}</span>
        </div>
      )}

      {/* Full Untruncated Implicits & Granted Skills */}
      {implicits.length > 0 && (
        <div className="mt-2 pt-2 border-t border-[#242432] space-y-1">
          {implicits.map((line, idx) => {
            const isGrantedSkill = /^Grants Skill:/i.test(line);
            return (
              <p
                key={`${idx}-${line}`}
                className={`text-xs leading-snug whitespace-normal break-words ${
                  isGrantedSkill ? 'text-[#e8c56e] font-medium' : 'text-[#93c5fd]'
                }`}
              >
                {line}
              </p>
            );
          })}
        </div>
      )}

      {/* Graceful fallback when an item has only a summary */}
      {statRows.length === 0 && reqParts.length === 0 && implicits.length === 0 && entry.summary && (
        <div className="mt-2 pt-2 border-t border-[#242432] text-xs text-[#b7b4aa] whitespace-normal break-words">
          {entry.summary}
        </div>
      )}
    </div>,
    document.body
  );
};

export const BaseTypeDropdown: React.FC<BaseTypeDropdownProps> = ({
  id = 'base-type-select',
  value,
  items,
  categoryLabel,
  showDefenseBadge,
  onChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [filterText, setFilterText] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [menuPosition, setMenuPosition] = useState<{
    left: number;
    top: number;
    width: number;
    maxHeight: number;
  } | null>(null);
  const [menuRect, setMenuRect] = useState<DOMRect | null>(null);
  const [hoveredAnchorRect, setHoveredAnchorRect] = useState<DOMRect | null>(null);
  const [triggerTooltipRect, setTriggerTooltipRect] = useState<DOMRect | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const droppableItems = useMemo(
    () => items.filter((b) => isNormalRareDroppableBase(b)),
    [items]
  );

  const showSearch = droppableItems.length > 12;

  const selectedEntry = useMemo(
    () => (value ? droppableItems.find((b) => b.name === value) ?? null : null),
    [droppableItems, value]
  );

  const options = useMemo<DropdownOption[]>(() => {
    const list: DropdownOption[] = [];
    const q = filterText.trim().toLowerCase();

    if (!q || 'any base'.includes(q)) {
      list.push({ value: '', label: 'Any Base', entry: null });
    }

    if (
      value &&
      isNormalRareDroppableBase({ name: value }) &&
      !droppableItems.some((b) => b.name === value)
    ) {
      if (!q || value.toLowerCase().includes(q)) {
        list.push({ value, label: value, entry: null, isCustomFallback: true });
      }
    }

    for (const entry of droppableItems) {
      if (q) {
        const haystack = [
          entry.name,
          entry.summary,
          entry.defenseSubtype ? DEFENSE_BADGE_LABELS[entry.defenseSubtype] : '',
          ...(entry.implicitsFull ?? []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) continue;
      }
      list.push({
        value: entry.name,
        label: entry.name,
        entry,
      });
    }

    return list;
  }, [droppableItems, value, filterText]);

  const computeMenuPosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl) return;
    const rect = triggerEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const desiredWidth = Math.min(Math.max(rect.width, 330), vw - margin * 2);
    const left = Math.max(margin, Math.min(rect.left, vw - margin - desiredWidth));
    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const openAbove = spaceBelow < 210 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(160, Math.min(360, (openAbove ? spaceAbove : spaceBelow) - 8));
    const top = openAbove
      ? Math.max(margin, rect.top - Math.min(maxHeight, 360) - 4)
      : rect.bottom + 4;

    setMenuPosition({ left, top, width: desiredWidth, maxHeight });
  }, []);

  const syncHighlightedAnchor = useCallback((idx: number) => {
    const optEl = optionRefs.current[idx];
    if (optEl) {
      setHoveredAnchorRect(optEl.getBoundingClientRect());
    }
    if (menuRef.current) {
      setMenuRect(menuRef.current.getBoundingClientRect());
    }
  }, []);

  const openMenu = useCallback(() => {
    setFilterText('');
    setTriggerTooltipRect(null);
    computeMenuPosition();
    setIsOpen(true);
  }, [computeMenuPosition]);

  const closeMenu = useCallback((returnFocus = false) => {
    setIsOpen(false);
    setFilterText('');
    setHoveredAnchorRect(null);
    setMenuRect(null);
    if (returnFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, []);

  // Initialize highlighted index when menu opens
  useEffect(() => {
    if (!isOpen) return;
    const selectedIdx = options.findIndex((o) => o.value === value);
    const initialIdx = selectedIdx >= 0 ? selectedIdx : 0;
    setHighlightedIndex(initialIdx);

    requestAnimationFrame(() => {
      if (showSearch) {
        searchInputRef.current?.focus();
      }
      const el = optionRefs.current[initialIdx];
      if (el) {
        el.scrollIntoView({ block: 'nearest' });
        setHoveredAnchorRect(el.getBoundingClientRect());
      }
      if (menuRef.current) {
        setMenuRect(menuRef.current.getBoundingClientRect());
      }
    });
    // Only run on open transition
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Clamp highlightedIndex when filtering changes option count
  useEffect(() => {
    if (!isOpen) return;
    setHighlightedIndex((prev) => {
      if (options.length === 0) return 0;
      if (prev >= options.length) return 0;
      return prev;
    });
  }, [isOpen, options.length]);

  // Reposition menu & tooltip on window resize or scroll
  useEffect(() => {
    if (!isOpen) return;
    const handleReposition = () => {
      computeMenuPosition();
      if (menuRef.current) {
        setMenuRect(menuRef.current.getBoundingClientRect());
      }
      const optEl = optionRefs.current[highlightedIndex];
      if (optEl) {
        setHoveredAnchorRect(optEl.getBoundingClientRect());
      }
    };
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, computeMenuPosition, highlightedIndex]);

  // Click-outside & global Escape handling
  useEffect(() => {
    if (!isOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      closeMenu(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu(true);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, closeMenu]);

  const moveHighlight = useCallback(
    (nextIndex: number) => {
      if (options.length === 0) return;
      const clamped = Math.max(0, Math.min(options.length - 1, nextIndex));
      setHighlightedIndex(clamped);
      requestAnimationFrame(() => {
        const el = optionRefs.current[clamped];
        if (el) {
          el.scrollIntoView({ block: 'nearest' });
          setHoveredAnchorRect(el.getBoundingClientRect());
        }
        if (menuRef.current) {
          setMenuRect(menuRef.current.getBoundingClientRect());
        }
      });
    },
    [options.length]
  );

  const selectOption = useCallback(
    (opt: DropdownOption) => {
      onChange(opt.value);
      closeMenu(true);
    },
    [onChange, closeMenu]
  );

  const handleKeyboardNav = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openMenu();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveHighlight(highlightedIndex + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveHighlight(highlightedIndex - 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      moveHighlight(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      moveHighlight(options.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const active = options[highlightedIndex];
      if (active) selectOption(active);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeMenu(true);
    } else if (e.key === 'Tab') {
      closeMenu(false);
    }
  };

  const activeHighlightedEntry =
    isOpen && options[highlightedIndex]?.entry ? options[highlightedIndex].entry : null;

  const triggerDisplayText = useMemo(() => {
    if (!value) return 'Any Base';
    if (!selectedEntry) return value;
    const parts: string[] = [];
    if (showDefenseBadge && selectedEntry.defenseSubtype) {
      parts.push(DEFENSE_BADGE_LABELS[selectedEntry.defenseSubtype]);
    }
    if (selectedEntry.summary) {
      parts.push(selectedEntry.summary);
    }
    return parts.length > 0 ? `${selectedEntry.name} (${parts.join(' · ')})` : selectedEntry.name;
  }, [value, selectedEntry, showDefenseBadge]);

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <button
          ref={triggerRef}
          id={id}
          type="button"
          data-testid="base-type-trigger"
          aria-label="Base Type"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          onClick={() => (isOpen ? closeMenu(false) : openMenu())}
          onKeyDown={handleKeyboardNav}
          onMouseEnter={() => {
            if (!isOpen && selectedEntry && triggerRef.current) {
              setTriggerTooltipRect(triggerRef.current.getBoundingClientRect());
            }
          }}
          onMouseLeave={() => setTriggerTooltipRect(null)}
          onFocus={() => {
            if (!isOpen && selectedEntry && triggerRef.current) {
              setTriggerTooltipRect(triggerRef.current.getBoundingClientRect());
            }
          }}
          onBlur={() => setTriggerTooltipRect(null)}
          className={`w-full flex items-center justify-between gap-1.5 pl-2.5 ${
            value ? 'pr-12' : 'pr-7'
          } py-2 text-sm text-left rounded bg-[#0e0e13] border transition-colors cursor-pointer focus:outline-none ${
            isOpen
              ? 'border-[#c89b3c] text-[#f5f3ec]'
              : 'border-[#2d2d39] text-[#ecebe6] hover:border-[#3e3e4f] focus:border-[#c89b3c]'
          }`}
        >
          <span className={`truncate ${value ? 'text-[#f2e6c8]' : 'text-[#b7b4aa]'}`}>
            {triggerDisplayText}
          </span>
        </button>

        {value && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
              setTriggerTooltipRect(null);
            }}
            aria-label="Clear Base Type"
            title="Reset to Any Base"
            className="absolute right-6 top-1/2 -translate-y-1/2 p-1 rounded text-[#85827a] hover:text-[#f87171] transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        <ChevronDown
          aria-hidden="true"
          className={`pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8f8c83] transition-transform ${
            isOpen ? 'rotate-180 text-[#c89b3c]' : ''
          }`}
        />
      </div>

      {/* Portaled Dropdown Menu */}
      {isOpen &&
        menuPosition &&
        createPortal(
          <div
            ref={menuRef}
            data-testid="base-type-menu"
            style={{
              position: 'fixed',
              left: `${menuPosition.left}px`,
              top: `${menuPosition.top}px`,
              width: `${menuPosition.width}px`,
            }}
            className="z-[75] rounded-lg border border-[#343446] bg-[#121218] shadow-[0_16px_42px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col"
            onKeyDown={handleKeyboardNav}
          >
            {showSearch && (
              <div className="p-2 border-b border-[#232330] bg-[#0e0e14]">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#7a7870] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    data-testid="base-type-search"
                    aria-label="Search base types"
                    placeholder={`Filter ${droppableItems.length} bases...`}
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    className="w-full pl-8 pr-7 py-1.5 text-xs rounded bg-[#14141c] border border-[#2d2d3c] text-[#ecebe6] placeholder:text-[#66645e] focus:border-[#c89b3c] focus:outline-none"
                  />
                  {filterText && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilterText('');
                        searchInputRef.current?.focus();
                      }}
                      aria-label="Clear base filter"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#85827a] hover:text-[#ecebe6] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div
              role="listbox"
              aria-label="Base Type options"
              style={{ maxHeight: `${menuPosition.maxHeight}px` }}
              className="overflow-y-auto py-1"
              onScroll={() => syncHighlightedAnchor(highlightedIndex)}
            >
              {options.length === 0 ? (
                <div className="px-3 py-4 text-xs text-center text-[#7a7870]">
                  No base items match &ldquo;{filterText}&rdquo;
                </div>
              ) : (
                options.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightedIndex;
                  const defenseBadge =
                    showDefenseBadge && opt.entry?.defenseSubtype
                      ? DEFENSE_BADGE_LABELS[opt.entry.defenseSubtype]
                      : null;

                  return (
                    <button
                      key={opt.value === '' ? '__any__' : opt.value}
                      ref={(el) => {
                        optionRefs.current[idx] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      data-testid={opt.value === '' ? 'base-option-any' : `base-option-${opt.value}`}
                      onMouseEnter={(e) => {
                        setHighlightedIndex(idx);
                        setHoveredAnchorRect(e.currentTarget.getBoundingClientRect());
                        if (menuRef.current) {
                          setMenuRect(menuRef.current.getBoundingClientRect());
                        }
                      }}
                      onClick={() => selectOption(opt)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                        isHighlighted
                          ? 'bg-[#c89b3c]/20 text-[#f5f3ec]'
                          : isSelected
                            ? 'bg-[#1c1b24] text-[#f2e6c8]'
                            : 'text-[#d4d1c8] hover:bg-[#1b1b25]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <span className="w-3.5 shrink-0 flex items-center justify-center">
                          {isSelected && <Check className="w-3.5 h-3.5 text-[#c89b3c]" />}
                        </span>
                        <span
                          className={`shrink-0 ${
                            opt.value === ''
                              ? 'text-[#b7b4aa] font-medium'
                              : isSelected
                                ? 'text-[#f2e6c8] font-semibold'
                                : 'text-[#ecebe6] font-medium'
                          }`}
                        >
                          {opt.label}
                        </span>
                        {opt.entry?.summary && (
                          <span className="truncate text-[11px] font-mono text-[#8f8c83]">
                            ({opt.entry.summary})
                          </span>
                        )}
                      </div>

                      {defenseBadge && (
                        <span className="shrink-0 px-1.5 py-0.5 rounded text-[9.5px] font-mono font-semibold bg-[#1c1a16] border border-[#524326] text-[#d6b15c]">
                          {defenseBadge}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}

      {/* Rich Floating Hover Tooltip when menu is open and a base option is highlighted */}
      {isOpen && activeHighlightedEntry && hoveredAnchorRect && (
        <BaseItemTooltipCard
          entry={activeHighlightedEntry}
          categoryLabel={categoryLabel}
          anchorRect={hoveredAnchorRect}
          menuRect={menuRect}
        />
      )}

      {/* Rich Floating Hover Tooltip when menu is closed and trigger is hovered with a selected base */}
      {!isOpen && selectedEntry && triggerTooltipRect && (
        <BaseItemTooltipCard
          entry={selectedEntry}
          categoryLabel={categoryLabel}
          anchorRect={triggerTooltipRect}
          menuRect={null}
        />
      )}
    </div>
  );
};
