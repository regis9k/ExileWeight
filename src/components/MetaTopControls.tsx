import React from 'react';
import { Search, Shield, SlidersHorizontal, Swords, X } from 'lucide-react';
import { DEFENSE_SUBTYPES } from '../data/categories';
import {
  ConcreteDefenseSubtype,
  ItemCategoryMeta,
  MetaAutoHolisticArmour,
  MetaAutoHolisticWeapon,
} from '../types/poe2';
import {
  ALL_CONCRETE_DEFENSE_BASES,
  isAllDefenseBasesSelected,
} from '../utils/metaPresetEngine';

const CONCRETE_DEFENSE_OPTIONS = DEFENSE_SUBTYPES.filter(
  (def): def is (typeof DEFENSE_SUBTYPES)[number] & { id: ConcreteDefenseSubtype } =>
    def.id !== 'all'
);

interface MetaTopRow1ControlsProps {
  defenseBases: ConcreteDefenseSubtype[];
  maxIlvl: number;
  searchQuery: string;
  onToggleDefenseBase: (base: ConcreteDefenseSubtype) => void;
  onSelectAllDefenseBases: () => void;
  onMaxIlvlChange: (ilvl: number) => void;
  onSearchQueryChange: (query: string) => void;
}

export const MetaTopRow1Controls: React.FC<MetaTopRow1ControlsProps> = ({
  defenseBases,
  maxIlvl,
  searchQuery,
  onToggleDefenseBase,
  onSelectAllDefenseBases,
  onMaxIlvlChange,
  onSearchQueryChange,
}) => {
  const allSelected = isAllDefenseBasesSelected(defenseBases);
  const selectedSet = new Set<ConcreteDefenseSubtype>(defenseBases);

  return (
    <div className="flex-1 min-w-0 flex flex-wrap xl:flex-nowrap items-end gap-2.5">
      {/* Multi-select Defense Base Pills */}
      <div className="min-w-0 shrink-0">
        <span className="block text-xs text-[#b7b4aa] mb-1">Defense Base</span>
        <div
          role="group"
          aria-label="Meta-Preset Defense Bases"
          data-testid="meta-defense-base-pills"
          className="flex flex-wrap items-center gap-1 min-h-[38px]"
        >
          <button
            type="button"
            data-testid="meta-def-all"
            aria-pressed={allSelected}
            onClick={onSelectAllDefenseBases}
            title="Include all defense base types"
            className={`h-[34px] px-2 text-[11px] font-mono rounded border transition-colors cursor-pointer whitespace-nowrap ${
              allSelected
                ? 'bg-[#2a1f47] border-[#8b5cf6] text-[#ede9fe] font-semibold'
                : 'bg-[#0e0e13] border-[#262632] text-[#9c9990] hover:text-[#ecebe6] hover:border-[#38384a]'
            }`}
          >
            ALL
          </button>
          {CONCRETE_DEFENSE_OPTIONS.map((def) => {
            const active = !allSelected && selectedSet.has(def.id);
            return (
              <button
                key={def.id}
                type="button"
                data-testid={`meta-def-${def.id}`}
                aria-pressed={active}
                onClick={() => onToggleDefenseBase(def.id)}
                title={
                  allSelected
                    ? `Narrow to ${def.label}`
                    : active
                      ? `Remove ${def.label}`
                      : `Add ${def.label}`
                }
                className={`h-[34px] px-2 text-[11px] font-mono rounded border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#2a1f47] border-[#8b5cf6] text-[#ede9fe] font-semibold'
                    : 'bg-[#0e0e13] border-[#262632] text-[#9c9990] hover:text-[#ecebe6] hover:border-[#38384a]'
                }`}
              >
                {def.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Max ilvl */}
      <div className="w-[140px] shrink-0">
        <div className="flex items-center justify-between mb-1">
          <label
            htmlFor="meta-max-ilvl-number"
            className="text-xs text-[#b7b4aa] inline-flex items-center gap-1"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#a78bfa]" />
            <span>Max ilvl</span>
          </label>
          <input
            id="meta-max-ilvl-number"
            data-testid="meta-max-ilvl-input"
            type="number"
            min="1"
            max="85"
            value={maxIlvl}
            onChange={(e) => {
              const v = Math.max(1, Math.min(85, Number(e.target.value) || 1));
              onMaxIlvlChange(v);
            }}
            className="w-12 px-1.5 py-0.5 text-right text-xs font-mono tabular-nums rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ddd6fe] focus:border-[#8b5cf6] focus:outline-none"
          />
        </div>
        <input
          aria-label="Meta-Preset max item level slider"
          type="range"
          min="1"
          max="85"
          value={maxIlvl}
          onChange={(e) => onMaxIlvlChange(Number(e.target.value))}
          className="w-full h-2 rounded-lg appearance-none bg-[#23232e] accent-[#8b5cf6] cursor-pointer"
        />
      </div>

      {/* Filter Mods Search */}
      <div className="flex-1 min-w-[170px]">
        <label htmlFor="meta-mod-search-input" className="block text-xs text-[#b7b4aa] mb-1">
          Filter Mods
        </label>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#7a7870] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            id="meta-mod-search-input"
            data-testid="meta-mod-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Search pool mods..."
            className="w-full h-[38px] pl-8 pr-7 text-xs rounded bg-[#0e0e13] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#66645e] focus:border-[#8b5cf6] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchQueryChange('')}
              aria-label="Clear pool mod search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#85827a] hover:text-[#ecebe6] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

interface MetaTopSubRowsProps {
  categories: ItemCategoryMeta[];
  gearScopeCategories: string[];
  autoHolisticArmour: MetaAutoHolisticArmour;
  autoHolisticWeapon: MetaAutoHolisticWeapon;
  onToggleCategory: (categoryId: string) => void;
  onSelectCoreCategories: () => void;
  onSelectAllCategories: () => void;
  onClearCategories: () => void;
  onAutoHolisticArmourChange: (mode: MetaAutoHolisticArmour) => void;
  onAutoHolisticWeaponChange: (mode: MetaAutoHolisticWeapon) => void;
}

const WEAPON_HOLISTIC_OPTIONS: Array<{ id: MetaAutoHolisticWeapon; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'pdps', label: 'pDPS' },
  { id: 'edps', label: 'eDPS' },
  { id: 'dps', label: 'Total DPS' },
];

export const MetaTopSubRows: React.FC<MetaTopSubRowsProps> = ({
  categories,
  gearScopeCategories,
  autoHolisticArmour,
  autoHolisticWeapon,
  onToggleCategory,
  onSelectCoreCategories,
  onSelectAllCategories,
  onClearCategories,
  onAutoHolisticArmourChange,
  onAutoHolisticWeaponChange,
}) => {
  const scopeSet = new Set<string>(gearScopeCategories);

  return (
    <>
      {/* Row 2: Build Gear Scope Category Pills */}
      <div
        data-testid="meta-gear-scope-row"
        className="pt-2 border-t border-[#22222c] space-y-1.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#b7b4aa]">Build Gear Scope</span>
            <span className="text-[11px] font-mono tabular-nums text-[#a78bfa]">
              {gearScopeCategories.length}/{categories.length}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px]">
            <button
              type="button"
              data-testid="meta-scope-core-btn"
              onClick={onSelectCoreCategories}
              className="text-[#c4b5fd] hover:text-[#ede9fe] hover:underline cursor-pointer"
            >
              Core
            </button>
            <span aria-hidden="true" className="text-[#3f3f4c]">
              ·
            </span>
            <button
              type="button"
              data-testid="meta-scope-all-btn"
              onClick={onSelectAllCategories}
              className="text-[#9c9990] hover:text-[#ecebe6] hover:underline cursor-pointer"
            >
              All
            </button>
            <span aria-hidden="true" className="text-[#3f3f4c]">
              ·
            </span>
            <button
              type="button"
              data-testid="meta-scope-clear-btn"
              onClick={onClearCategories}
              className="text-[#9c9990] hover:text-[#fca5a5] hover:underline cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {categories.map((cat) => {
            const active = scopeSet.has(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                data-testid={`meta-scope-cat-${cat.id}`}
                aria-pressed={active}
                onClick={() => onToggleCategory(cat.id)}
                className={`px-2 py-0.5 text-[11px] rounded border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#241a3d] border-[#7c5cc2]/75 text-[#ede9fe] font-medium'
                    : 'bg-[#0e0e13] border-[#24242f] text-[#85827a] hover:text-[#dcd9d0] hover:border-[#38384a]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Row 3: Auto-Holistic on Apply Toggles */}
      <div
        data-testid="meta-auto-holistic-row"
        className="pt-2 border-t border-[#22222c] flex flex-wrap items-center justify-between gap-2.5"
      >
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-[#9c9990] font-medium">Auto-Holistic on Apply:</span>

          {/* Auto-Holistic Armour */}
          <div className="inline-flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
            <span className="text-[11px] text-[#b7b4aa]">Armour</span>
            <div
              role="group"
              aria-label="Auto-Holistic Armour on Apply"
              className="inline-flex p-0.5 rounded bg-[#0e0e13] border border-[#282834]"
            >
              {(['off', 'on'] as const).map((val) => {
                const active = autoHolisticArmour === val;
                return (
                  <button
                    key={val}
                    type="button"
                    data-testid={`meta-auto-armour-${val}`}
                    aria-pressed={active}
                    onClick={() => onAutoHolisticArmourChange(val)}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                      active
                        ? val === 'on'
                          ? 'bg-[#122a3a] text-[#7dd3fc] border border-[#38bdf8]/60'
                          : 'bg-[#20202b] text-[#ecebe6] border border-[#38384a]'
                        : 'text-[#85827a] hover:text-[#ecebe6] border border-transparent'
                    }`}
                  >
                    {val === 'on' ? 'On' : 'Off'}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Auto-Holistic Weapon */}
          <div className="inline-flex items-center gap-1.5">
            <Swords className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
            <span className="text-[11px] text-[#b7b4aa]">Weapon</span>
            <div
              role="group"
              aria-label="Auto-Holistic Weapon on Apply"
              className="inline-flex p-0.5 rounded bg-[#0e0e13] border border-[#282834]"
            >
              {WEAPON_HOLISTIC_OPTIONS.map((opt) => {
                const active = autoHolisticWeapon === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`meta-auto-weapon-${opt.id}`}
                    aria-pressed={active}
                    onClick={() => onAutoHolisticWeaponChange(opt.id)}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? opt.id !== 'off'
                          ? 'bg-[#2e2210] text-[#fcd34d] border border-[#f59e0b]/60'
                          : 'bg-[#20202b] text-[#ecebe6] border border-[#38384a]'
                        : 'text-[#85827a] hover:text-[#ecebe6] border border-transparent'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <span className="text-[11px] text-[#7f7d75] hidden xl:inline">
          Skips local defence / weapon DPS weighted mods when Auto-Holistic is active
        </span>
      </div>
    </>
  );
};

export { ALL_CONCRETE_DEFENSE_BASES };
