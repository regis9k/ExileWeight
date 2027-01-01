import React, { useEffect, useState } from 'react';
import {
  ArrowUpDown,
  ClipboardPaste,
  Crown,
  FolderKanban,
  HardDriveDownload,
  Layers,
  Scale,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import { APP_VERSION } from '../version';

interface WelcomeGuideModalProps {
  isOpen: boolean;
  defaultDontShowAgain: boolean;
  onClose: (dontShowAgain: boolean) => void;
}

type GuideTabId = 'rare' | 'holistic' | 'ecosystem';

interface GuideCard {
  id: string;
  icon: React.ReactNode;
  title: string;
  body: React.ReactNode;
}

interface GuideTabConfig {
  id: GuideTabId;
  label: string;
  shortDesc: string;
  cards: GuideCard[];
}

const GUIDE_TABS: GuideTabConfig[] = [
  {
    id: 'rare',
    label: 'Rare & Weights',
    shortDesc: 'Normalized weighting, constraints, native pseudos & quick filters',
    cards: [
      {
        id: 'normalized-sliders',
        icon: <Scale className="w-4 h-4 text-[#e0b455]" />,
        title: 'Normalized Weights & 0–100% Sliders',
        body: (
          <>
            Every affix is scaled so{' '}
            <span className="font-mono text-[#ecebe6]">1 T1 max roll = 100 pts</span>{' '}
            (<span className="font-mono text-[#e0b455]">w = 100 / Vmax × Mult</span>). Dial in{' '}
            <span className="text-[#ecebe6]">0–100%</span> sliders with live tier readouts and
            dynamic Top-N caps across Gear,{' '}
            <span className="text-[#ecebe6]">Jewels</span>,{' '}
            <span className="text-[#ecebe6]">Charms &amp; Flasks</span>,{' '}
            <span className="text-[#ecebe6]">Waystones</span>,{' '}
            <span className="text-[#ecebe6]">Precursor Tablets</span> &amp;{' '}
            <span className="text-[#ecebe6]">Relics</span> (with base-tag filtering).
          </>
        ),
      },
      {
        id: 'constraints',
        icon: <Target className="w-4 h-4 text-[#f5c451]" />,
        title: 'REQ, NOT & Multi-Group COUNT',
        body: (
          <>
            Click any selected mod&apos;s mode pill to cycle{' '}
            <span className="font-mono text-[#f5d07a]">REQ</span> (mandatory AND + optional{' '}
            <span className="font-mono text-[#ecebe6]">≥ Min</span>),{' '}
            <span className="font-mono text-[#fda4af]">NOT</span> (strict exclusion — supports
            pure <span className="font-mono text-[#ecebe6]">NOT</span>-only Waystone anti-brick
            searches), and up to 6 color-coded{' '}
            <span className="font-mono text-[#6ee7b7]">COUNT</span> groups with independent roll
            &amp; match minimums.
          </>
        ),
      },
      {
        id: 'pseudo-pools',
        icon: <Sparkles className="w-4 h-4 text-[#93c5fd]" />,
        title: 'Native PSEUDO, Resist Tuner & Pools',
        body: (
          <>
            <span className="font-mono text-[#93c5fd]">PSEUDO</span> rows emit clean native{' '}
            <span className="font-mono text-[#ecebe6]">pseudo.*</span> filters for Attributes, Life,
            Mana, All-Ele / Fire / Cold / Lightning / Chaos Res &amp; Modifier counts, with{' '}
            <span className="font-mono text-[#7dd3fc]">IN PSEUDO</span> deduplication. Use{' '}
            <span className="font-mono text-[#e0b455]">Resist Tuner</span> to auto-scale resist
            weights from your character deficits, alongside{' '}
            <span className="text-[#ecebe6]">DESECRATED</span>,{' '}
            <span className="text-[#a5b4fc]">OTHERWORLDLY</span>,{' '}
            <span className="text-[#6ee7b7]">GENESIS TREE</span>,{' '}
            <span className="text-[#ecebe6]">ESSENCE</span> &amp;{' '}
            <span className="text-[#ecebe6]">VAAL</span>.
          </>
        ),
      },
      {
        id: 'quick-filters',
        icon: <SlidersHorizontal className="w-4 h-4 text-[#c89b3c]" />,
        title: 'Quick Trade Filters, Waystones & JSON',
        body: (
          <>
            Tune League, Status, Max Price, Rarity, Corrupted, Open Prefix/Suffix,{' '}
            <span className="font-mono text-[#ecebe6]">Modifiers Min/Max</span>,{' '}
            <span className="font-mono text-[#e0b455]">Waystone Filters</span> (Tier, Drop %,
            Pack %, Rarity %, Revives), attribute caps, and{' '}
            <span className="font-mono text-[#ecebe6]">Sockets Min/Max</span> in one compact
            sidebar. Expand <span className="text-[#ecebe6]">JSON Payload Preview</span> anytime
            to inspect the exact PoE 2 Trade query.
          </>
        ),
      },
    ],
  },
  {
    id: 'holistic',
    label: 'Holistic & Paste',
    shortDesc: '20% Quality defence/DPS ceilings, Pareto sorting & clipboard tools',
    cards: [
      {
        id: 'holistic-ceiling',
        icon: <Shield className="w-4 h-4 text-[#34d399]" />,
        title: 'Holistic Defence & Weapon DPS',
        body: (
          <>
            Computes exact <span className="font-mono text-[#ecebe6]">20% Quality, 0 Runes</span>{' '}
            ceilings across AR/EV/ES &amp; pDPS/eDPS/DPS with a conservative slot budget (respecting{' '}
            <span className="font-mono text-[#f5d07a]">REQ</span> &amp; open affixes). Optionally
            check <span className="font-mono text-[#6ee7b7]">No Def/DPS Runes</span> to exclude
            rune-inflated listings.
          </>
        ),
      },
      {
        id: 'pareto-sort',
        icon: <ArrowUpDown className="w-4 h-4 text-[#e0b455]" />,
        title: 'Pareto Sweep & Global Enter (↵) Shortcut',
        body: (
          <>
            Toggle <span className="font-mono text-[#e0b455]">Pareto Sweep</span> inside the
            Holistic bar to slice DPS or Defence into disjoint bands traded off against Weighted
            Sum (with an adjustable <span className="font-mono text-[#ecebe6]">Balance</span>{' '}
            slider). Press <span className="font-mono text-[#ecebe6]">Enter ↵</span> anywhere
            outside inputs or modals to launch Trade or step through bands, and grab the bundled{' '}
            <span className="font-mono text-[#e0b455]">Trade Overlay (TM)</span> userscript from
            the top bar to see live <span className="font-mono text-[#ecebe6]">Mods · Holistic · Hyb %</span>{' '}
            directly on Trade listings.
          </>
        ),
      },
      {
        id: 'paste-rare',
        icon: <ClipboardPaste className="w-4 h-4 text-[#f5c451]" />,
        title: 'Global Paste Item (Ctrl+C / Ctrl+V)',
        body: (
          <>
            Press <span className="font-mono text-[#ecebe6]">Ctrl+V</span> anywhere to benchmark
            equipped gear (auto-normalized to{' '}
            <span className="font-mono text-[#ecebe6]">20% Q, 0 Runes</span>), inspect per-mod roll
            scores, or trigger a 1-click{' '}
            <span className="font-mono text-[#34d399]">+5% / +10%</span> Upgrade Search.
          </>
        ),
      },
      {
        id: 'paste-unique',
        icon: <Crown className="w-4 h-4 text-[#fb923c]" />,
        title: 'In-Game & Trade Unique Paste',
        body: (
          <>
            Supports in-game <span className="font-mono text-[#ecebe6]">Ctrl+C</span>,{' '}
            <span className="font-mono text-[#ecebe6]">Ctrl+Alt+C</span> (advanced ranges), and raw
            copied <span className="text-[#ecebe6]">PoE 2 Trade</span> listing text — with automatic
            Day-1 fallback for brand-new uniques not yet indexed.
          </>
        ),
      },
    ],
  },
  {
    id: 'ecosystem',
    label: 'Unique, Meta & Presets',
    shortDesc: 'Unique delta rolls, build-wide meta pools, folders & local backups',
    cards: [
      {
        id: 'unique-mode',
        icon: <Crown className="w-4 h-4 text-[#fb923c]" />,
        title: 'Unique Mode & Variable-Pool Jewels',
        body: (
          <>
            Browse 400+ PoE 2 Uniques synced from PoB2 with variant switching, exact{' '}
            <span className="font-mono text-[#ecebe6]">0–100%</span> roll perfection,{' '}
            <span className="font-mono text-[#e0b455]">↑ / ↓</span> roll direction,{' '}
            <span className="font-mono text-[#f5d07a]">REQ</span>/<span className="font-mono text-[#fda4af]">NOT</span>,{' '}
            <span className="text-[#ecebe6]">VAAL IMPLICITS</span>, and full Variable-Mod-Pool
            support (e.g. <span className="text-[#ecebe6]">Heart of the Well</span> 71-mod pool
            with <span className="font-mono text-[#e0b455]">Top-N</span> cap).
          </>
        ),
      },
      {
        id: 'meta-preset',
        icon: <Layers className="w-4 h-4 text-[#a78bfa]" />,
        title: 'Meta-Preset & Custom Weight Mode',
        body: (
          <>
            Use <span className="font-mono text-[#ecebe6]">Export / Import</span> (Excel TSV &amp;
            Gemini AI Prompt) across all four modes —{' '}
            <span className="text-[#ecebe6]">Rare / Craft</span>,{' '}
            <span className="text-[#ecebe6]">Unique</span>,{' '}
            <span className="text-[#ecebe6]">Meta-Preset</span> &amp;{' '}
            <span className="font-mono text-[#93c5fd]">Custom</span>. Mix indexed PoE 2 Trade stats
            with custom <span className="font-mono text-[#ecebe6]">Min/Max</span> &amp;{' '}
            <span className="font-mono text-[#e0b455]">Standard / Span</span> formulas, or clone
            any setup via <span className="font-mono text-[#93c5fd]">→ Custom</span>.
          </>
        ),
      },
      {
        id: 'presets-folders',
        icon: <FolderKanban className="w-4 h-4 text-[#e0b455]" />,
        title: 'Smart Presets, Pin as Equipped & Overview',
        body: (
          <>
            Save Rare, Unique, and Meta setups into nested folders.{' '}
            <span className="font-mono text-[#e0b455]">Pin as Equipped</span> any pasted gear onto
            a Rare/Unique preset to see live{' '}
            <span className="font-mono text-[#34d399]">VS EQUIPPED</span> deltas on Trade
            candidates and inspect your weakest slot in{' '}
            <span className="text-[#ecebe6]">Equipped Overview</span>.
          </>
        ),
      },
      {
        id: 'storage-sharing',
        icon: <HardDriveDownload className="w-4 h-4 text-[#34d399]" />,
        title: 'Local Storage, Backups & Sharing',
        body: (
          <>
            Everything runs 100% locally in your browser via{' '}
            <span className="font-mono text-[#ecebe6]">IndexedDB</span> &amp;{' '}
            <span className="font-mono text-[#ecebe6]">localStorage</span> (no accounts). Back up
            anytime with <span className="font-mono text-[#ecebe6]">Export / Import .json</span> or
            copy a compact <span className="font-mono text-[#e0b455]">Share Setup</span> (
            <span className="font-mono text-[#ecebe6]">#s=...</span>) URL.
          </>
        ),
      },
    ],
  },
];

export const WelcomeGuideModal: React.FC<WelcomeGuideModalProps> = ({
  isOpen,
  defaultDontShowAgain,
  onClose,
}) => {
  const [dontShowAgain, setDontShowAgain] = useState(defaultDontShowAgain);
  const [activeTab, setActiveTab] = useState<GuideTabId>('rare');

  useEffect(() => {
    if (isOpen) {
      setDontShowAgain(defaultDontShowAgain);
      setActiveTab('rare');
    }
  }, [isOpen, defaultDontShowAgain]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose(dontShowAgain);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, dontShowAgain, onClose]);

  if (!isOpen) return null;

  const currentTab = GUIDE_TABS.find((t) => t.id === activeTab) ?? GUIDE_TABS[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-guide-title"
      data-testid="welcome-guide-modal"
      onClick={() => onClose(dontShowAgain)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl border border-[#2d2d39] bg-[#131318] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#24242f] bg-[#16161d]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#c89b3c]/15 border border-[#c89b3c]/40 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-[#e0b455]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="welcome-guide-title"
                  className="text-base font-semibold text-[#f5f3ec] leading-tight"
                >
                  Welcome to ExileWeight
                </h2>
                <span
                  data-testid="welcome-guide-version"
                  className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#1f1c14] border border-[#5c4820] text-[#e0b455]"
                >
                  v{APP_VERSION}
                </span>
              </div>
              <p className="text-[11px] text-[#9c9990] leading-tight mt-0.5">
                Quick Start &amp; Feature Guide
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onClose(dontShowAgain)}
            aria-label="Close welcome guide"
            className="p-1.5 rounded-lg text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#22222d] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3-Tab Navigation Bar */}
        <div className="px-5 pt-3 pb-2.5 border-b border-[#22222c] bg-[#111116]">
          <div
            role="tablist"
            aria-label="Feature guide sections"
            className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#0c0c10] border border-[#24242f]"
          >
            {GUIDE_TABS.map((tab) => {
              const isActive = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={`guide-panel-${tab.id}`}
                  id={`guide-tab-${tab.id}`}
                  data-testid={`welcome-tab-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#c89b3c]/20 border border-[#c89b3c]/60 text-[#f5d07a] shadow-xs'
                      : 'border border-transparent text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#191922]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-[#8f8c83] text-center">
            {currentTab.shortDesc}
          </p>
        </div>

        {/* Active Tab 2x2 Card Grid */}
        <div
          role="tabpanel"
          id={`guide-panel-${currentTab.id}`}
          aria-labelledby={`guide-tab-${currentTab.id}`}
          className="px-5 py-4 overflow-y-auto"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {currentTab.cards.map((card) => (
              <div
                key={card.id}
                className="flex flex-col gap-2 p-3.5 rounded-lg bg-[#0f0f13] border border-[#24242f] hover:border-[#343444] transition-colors"
              >
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-md bg-[#181820] border border-[#2a2a36] flex items-center justify-center shrink-0">
                    {card.icon}
                  </div>
                  <h3 className="text-[13px] font-semibold text-[#ecebe6] leading-snug">
                    {card.title}
                  </h3>
                </div>
                <p className="text-xs text-[#9c9990] leading-relaxed">{card.body}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-[#24242f] bg-[#101014]">
          <label className="inline-flex items-center gap-2 text-xs text-[#b5b2a8] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[#3e3e4d] bg-[#111116] accent-[#c89b3c] cursor-pointer"
            />
            <span>Don&apos;t show again</span>
          </label>

          <button
            type="button"
            onClick={() => onClose(dontShowAgain)}
            data-testid="welcome-guide-confirm"
            className="px-4 py-1.5 rounded-lg bg-[#c89b3c] hover:bg-[#d6aa4b] text-[#0c0c0e] text-xs font-semibold transition-colors cursor-pointer"
          >
            Got it, start building
          </button>
        </div>
      </div>
    </div>
  );
};
