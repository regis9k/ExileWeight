import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, Sparkles, X } from 'lucide-react';
import { UniqueItemRecord } from '../types/poe2';

interface UniqueSelectorDropdownProps {
  id?: string;
  uniques: UniqueItemRecord[];
  selectedUnique: UniqueItemRecord | null;
  activeBaseType?: string;
  activeCategoryLabel?: string;
  onSelect: (unique: UniqueItemRecord) => void;
}

const MAX_VISIBLE_RESULTS = 80;

export const UniqueSelectorDropdown: React.FC<UniqueSelectorDropdownProps> = ({
  id = 'unique-item-select',
  uniques,
  selectedUnique,
  activeBaseType,
  activeCategoryLabel,
  onSelect,
}) => {
  const [open, setOpen] = useState(false);
  const [filterText, setFilterText] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [menuStyle, setMenuStyle] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 360,
  });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const filteredUniques = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return uniques.slice(0, MAX_VISIBLE_RESULTS);

    const startsWithName: UniqueItemRecord[] = [];
    const containsName: UniqueItemRecord[] = [];
    const containsBaseOrCat: UniqueItemRecord[] = [];

    for (const u of uniques) {
      const nameLower = u.name.toLowerCase();
      const baseLower = u.baseType.toLowerCase();
      const catLower = u.categoryLabel.toLowerCase();
      if (nameLower.startsWith(q)) {
        startsWithName.push(u);
      } else if (nameLower.includes(q)) {
        containsName.push(u);
      } else if (baseLower.includes(q) || catLower.includes(q)) {
        containsBaseOrCat.push(u);
      }
    }

    return [...startsWithName, ...containsName, ...containsBaseOrCat].slice(0, MAX_VISIBLE_RESULTS);
  }, [uniques, filterText]);

  const totalMatchingCount = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return uniques.length;
    let count = 0;
    for (const u of uniques) {
      if (
        u.name.toLowerCase().includes(q) ||
        u.baseType.toLowerCase().includes(q) ||
        u.categoryLabel.toLowerCase().includes(q)
      ) {
        count += 1;
      }
    }
    return count;
  }, [uniques, filterText]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [filterText, open]);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const updatePosition = () => {
      if (!triggerRef.current) return;
      const rect = triggerRef.current.getBoundingClientRect();
      const desiredWidth = Math.max(rect.width, 340);
      const maxLeft = Math.max(8, window.innerWidth - desiredWidth - 12);
      setMenuStyle({
        top: rect.bottom + 4,
        left: Math.min(rect.left, maxLeft),
        width: Math.min(desiredWidth, window.innerWidth - 16),
      });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleSelectItem = (u: UniqueItemRecord) => {
    onSelect(u);
    setOpen(false);
    setFilterText('');
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredUniques.length > 0 ? (prev + 1) % filteredUniques.length : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredUniques.length > 0
          ? (prev - 1 + filteredUniques.length) % filteredUniques.length
          : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredUniques[highlightedIndex];
      if (target) {
        handleSelectItem(target);
      }
    }
  };

  const placeholderLabel = `Search ${uniques.length.toLocaleString()} uniques...`;

  return (
    <div className="relative">
      <button
        id={id}
        ref={triggerRef}
        type="button"
        data-testid="unique-selector-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full h-[38px] px-2.5 py-1.5 text-sm rounded bg-[#0e0e13] border border-[#2d2d39] hover:border-[#c89b3c]/70 focus:border-[#c89b3c] focus:outline-none flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-[#ea580c] shrink-0" />
          {selectedUnique ? (
            <span className="truncate flex items-baseline gap-1.5 min-w-0">
              <span className="font-semibold text-[#f4b06b] truncate">
                {selectedUnique.name}
              </span>
              <span className="text-[11px] text-[#8f8c83] truncate">
                {activeBaseType || selectedUnique.baseType} · {activeCategoryLabel || selectedUnique.categoryLabel}
              </span>
            </span>
          ) : (
            <span className="text-[#8a877f] truncate">{placeholderLabel}</span>
          )}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[#8f8c83] shrink-0 transition-transform ${
            open ? 'rotate-180 text-[#c89b3c]' : ''
          }`}
        />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label="Unique Items"
            data-testid="unique-selector-menu"
            style={{
              position: 'fixed',
              top: menuStyle.top,
              left: menuStyle.left,
              width: menuStyle.width,
              zIndex: 70,
            }}
            className="rounded-lg border border-[#3a3a4a] bg-[#121218] shadow-2xl overflow-hidden"
          >
            {/* Search input */}
            <div className="p-2 border-b border-[#252531] bg-[#0e0e13]">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#7a7870] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  ref={searchInputRef}
                  data-testid="unique-selector-search"
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder={placeholderLabel}
                  aria-label="Search PoE 2 Unique items by name or base type"
                  className="w-full pl-8 pr-7 py-1.5 text-xs rounded bg-[#15151d] border border-[#2f2f3d] text-[#ecebe6] placeholder:text-[#66645e] focus:border-[#c89b3c] focus:outline-none"
                />
                {filterText && (
                  <button
                    type="button"
                    onClick={() => setFilterText('')}
                    aria-label="Clear unique search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#85827a] hover:text-[#ecebe6] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-[#7a7870]">
                <span>
                  {totalMatchingCount.toLocaleString()} {totalMatchingCount === 1 ? 'unique' : 'uniques'}
                  {totalMatchingCount > MAX_VISIBLE_RESULTS ? ` (showing top ${MAX_VISIBLE_RESULTS})` : ''}
                </span>
                <span>↑↓ Navigate · Enter Select</span>
              </div>
            </div>

            {/* Results list */}
            <div className="max-h-72 overflow-y-auto divide-y divide-[#1d1d26]">
              {filteredUniques.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-[#8f8c83]">
                  No PoE 2 uniques match &ldquo;{filterText}&rdquo;.
                </div>
              ) : (
                filteredUniques.map((u, idx) => {
                  const isSelected = selectedUnique?.id === u.id;
                  const isHighlighted = idx === highlightedIndex;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      data-testid={`unique-option-${u.name}`}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => handleSelectItem(u)}
                      className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isHighlighted
                          ? 'bg-[#211d18]'
                          : isSelected
                            ? 'bg-[#1a1815]'
                            : 'hover:bg-[#191923]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-semibold text-[#f4b06b] truncate">
                            {u.name}
                          </span>
                          {u.variants.length > 1 && (
                            <span className="px-1 py-0 rounded text-[9.5px] font-mono bg-[#252533] border border-[#3a3a4d] text-[#a8a49a] shrink-0">
                              {u.variants.length}v
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#8f8c83] truncate">
                          {u.baseType} · {u.categoryLabel}
                        </div>
                      </div>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-[#e0b455] shrink-0" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
