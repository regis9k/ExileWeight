import React, { useEffect, useMemo, useState } from 'react';
import { Check, RotateCcw, Search, X } from 'lucide-react';
import { ModDefinition, TradeStatEntry } from '../types/poe2';
import { TradeStatResolutionTier, getPrimaryRepoeStatKey } from '../utils/statMatcher';

interface StatIdMapperModalProps {
  mod: ModDefinition | null;
  currentStatId?: string;
  isManual: boolean;
  resolutionTier?: TradeStatResolutionTier;
  tradeStats: TradeStatEntry[];
  matchingCandidates?: TradeStatEntry[];
  onClose: () => void;
  onSelectStat: (mod: ModDefinition, stat: TradeStatEntry) => void;
  onClearManualMapping: (mod: ModDefinition) => void;
}

const POOL_TYPE_FILTERS = ['all', 'explicit', 'desecrated', 'pseudo', 'implicit', 'enchant'];

function formatResolutionBadge(tier?: TradeStatResolutionTier): {
  label: string;
  className: string;
} | null {
  switch (tier) {
    case 'user_override':
      return {
        label: 'Override',
        className: 'bg-[#c89b3c]/20 border-[#c89b3c]/60 text-[#f5d07a]',
      };
    case 'verified_map':
      return {
        label: 'Verified',
        className: 'bg-[#0f2920] border-[#1f5c45] text-[#6ee7b7]',
      };
    case 'ee2_local_hint':
      return {
        label: 'EE2 Local',
        className: 'bg-[#12253a] border-[#254d78] text-[#93c5fd]',
      };
    case 'unverified_ambiguous':
      return {
        label: 'Unverified',
        className: 'bg-[#2a2112] border-[#78591a] text-[#fbbf24]',
      };
    default:
      return null;
  }
}

export const StatIdMapperModal: React.FC<StatIdMapperModalProps> = ({
  mod,
  currentStatId,
  isManual,
  resolutionTier,
  tradeStats,
  matchingCandidates = [],
  onClose,
  onSelectStat,
  onClearManualMapping,
}) => {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  useEffect(() => {
    setQuery('');
    setTypeFilter('all');
  }, [mod?.id]);

  const matchingCandidateIds = useMemo(
    () => new Set(matchingCandidates.map((c) => c.id)),
    [matchingCandidates]
  );

  const visibleMatchingCandidates = useMemo(() => {
    if (!mod || matchingCandidates.length === 0) return [];
    const q = query.trim().toLowerCase();
    return matchingCandidates.filter((s) => {
      if (typeFilter !== 'all' && s.type !== typeFilter) return false;
      if (!q) return true;
      return (
        s.text.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        (s.ref && s.ref.toLowerCase().includes(q))
      );
    });
  }, [mod, matchingCandidates, query, typeFilter]);

  const filteredStats = useMemo(() => {
    if (!mod) return [];
    const q = query.trim().toLowerCase();
    return tradeStats
      .filter((s) => {
        if (visibleMatchingCandidates.length > 0 && matchingCandidateIds.has(s.id)) return false;
        if (typeFilter !== 'all' && s.type !== typeFilter) return false;
        if (!q) return true;
        return (
          s.text.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q) ||
          (s.ref && s.ref.toLowerCase().includes(q))
        );
      })
      .slice(0, 120);
  }, [mod, query, typeFilter, tradeStats, visibleMatchingCandidates.length, matchingCandidateIds]);

  if (!mod) return null;

  const repoeStatIds = mod.statIds?.filter((id) => Boolean(id && id.trim())) ?? [];
  const primaryRepoeKey = getPrimaryRepoeStatKey(mod);
  const tierBadge = formatResolutionBadge(resolutionTier);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="map-stat-id-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-xl max-h-[85vh] flex flex-col rounded-xl border border-[#2d2d39] bg-[#131318] shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between px-5 py-3.5 border-b border-[#24242f]">
          <div className="min-w-0 pr-3 space-y-1">
            <h2 id="map-stat-id-title" className="font-display text-sm font-semibold text-[#f0e6cc]">
              Map PoE 2 Trade Stat ID
            </h2>
            <p className="text-xs text-[#d4d1c8] truncate">{mod.text}</p>
            {repoeStatIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#7a7870]">
                  RePoE:
                </span>
                {repoeStatIds.map((statId) => {
                  const isLocalStat = /^local_/i.test(statId);
                  return (
                    <span
                      key={statId}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#181822] border border-[#2a2a38] text-[10.5px] font-mono text-[#c9c6bc]"
                    >
                      <span className="break-all">{statId}</span>
                      <span
                        className={`px-1 py-0 rounded text-[9px] font-semibold tracking-wider ${
                          isLocalStat
                            ? 'bg-[#2a2112] text-[#f5d07a] border border-[#6e5628]/80'
                            : 'bg-[#172133] text-[#93c5fd] border border-[#2b4269]'
                        }`}
                      >
                        {isLocalStat ? 'LOCAL' : 'GLOBAL'}
                      </span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Map Stat ID modal"
            className="p-1.5 rounded text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#1f1f28] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-[#22222c] space-y-2.5 bg-[#101015]">
          {currentStatId && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded bg-[#181820] border border-[#2a2a36]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="truncate text-[#b7b4aa]">
                  Current: <code className="font-mono text-[#e0b455]">{currentStatId}</code>
                </span>
                {tierBadge && (
                  <span
                    className={`px-1.5 py-0.5 rounded border text-[9.5px] font-mono font-semibold shrink-0 ${tierBadge.className}`}
                  >
                    {tierBadge.label}
                  </span>
                )}
              </div>
              {isManual && (
                <button
                  type="button"
                  onClick={() => {
                    onClearManualMapping(mod);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-[#fca5a5] hover:underline cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  Revert Override
                </button>
              )}
            </div>
          )}

          {primaryRepoeKey && (
            <p className="text-[11px] text-[#85827a] leading-snug">
              Overrides are keyed by <code className="font-mono text-[#b7b4aa]">{primaryRepoeKey}</code> — choosing an ID updates all equipment categories &amp; hybrids sharing this RePoE stat.
            </p>
          )}

          <div className="relative">
            <Search className="w-4 h-4 text-[#7a7870] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Trade stats by text, stat_id, or EE2 ref..."
              aria-label="Search imported Trade stats"
              className="w-full pl-9 pr-3 py-2 text-xs rounded bg-[#0c0c10] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#66645e] focus:border-[#c89b3c] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {POOL_TYPE_FILTERS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-2 py-1 text-[11px] rounded transition-colors cursor-pointer capitalize ${
                  typeFilter === t
                    ? 'bg-[#c89b3c] text-[#0c0c0e] font-semibold'
                    : 'bg-[#1a1a22] text-[#9c9990] hover:text-[#ecebe6]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Matching Candidates Section (same-text Trade stats, including duplicate identical-label IDs) */}
          {visibleMatchingCandidates.length > 0 && (
            <div
              aria-label="Matching Candidates"
              className="border-b border-[#2b271c] bg-[#161410]"
            >
              <div className="px-4 py-2 flex items-center justify-between border-b border-[#272219]">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#e0b455]">
                  Matching Candidates ({visibleMatchingCandidates.length})
                </span>
                <span className="text-[10px] text-[#9c9482]">
                  Click any ID to switch immediately
                </span>
              </div>
              <div className="divide-y divide-[#242018]">
                {visibleMatchingCandidates.map((stat, idx) => {
                  const isCurrent = stat.id === currentStatId;
                  return (
                    <button
                      key={stat.id}
                      type="button"
                      onClick={() => {
                        onSelectStat(mod, stat);
                        onClose();
                      }}
                      className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-[#c89b3c]/16 hover:bg-[#c89b3c]/20'
                          : 'hover:bg-[#211d15]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono text-[#8f8672] shrink-0">
                            #{idx + 1}
                          </span>
                          <span className="text-xs text-[#f2eee4] font-medium truncate">
                            {stat.text}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-[#c8b893] truncate mt-0.5 pl-6">
                          {stat.id}
                        </div>
                        {stat.ref && (
                          <div className="text-[10.5px] font-mono text-[#85827a] truncate mt-0.5 pl-6">
                            ref: {stat.ref}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono uppercase bg-[#1e1e28] text-[#b7b4aa] border border-[#2f2f3d]">
                          {stat.type}
                        </span>
                        {isCurrent && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#c89b3c]/25 text-[#f5d07a] border border-[#c89b3c]/60">
                            <Check className="w-3 h-3" />
                            Active
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Full Catalog Search Results */}
          <div className="divide-y divide-[#1f1f29]">
            {filteredStats.length === 0 && visibleMatchingCandidates.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#85827a]">
                No imported Trade stats match &ldquo;{query}&rdquo;. Import the latest official Trade stats JSON in Update Database for the full catalog.
              </div>
            ) : (
              filteredStats.map((stat) => {
                const isCurrent = stat.id === currentStatId;
                return (
                  <button
                    key={stat.id}
                    type="button"
                    onClick={() => {
                      onSelectStat(mod, stat);
                      onClose();
                    }}
                    className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[#1c1c25] transition-colors cursor-pointer ${
                      isCurrent ? 'bg-[#c89b3c]/10' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-[#ecebe6] truncate">{stat.text}</div>
                      <div className="text-[11px] font-mono text-[#7a7870] truncate mt-0.5">
                        {stat.id}
                      </div>
                      {stat.ref && (
                        <div className="text-[10.5px] font-mono text-[#6a6860] truncate mt-0.5">
                          ref: {stat.ref}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] font-mono uppercase text-[#9c9990]">
                        {stat.type}
                      </span>
                      {isCurrent && <Check className="w-4 h-4 text-[#c89b3c]" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
