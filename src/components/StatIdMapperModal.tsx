import React, { useEffect, useMemo, useState } from 'react';
import { Check, RotateCcw, Search, X } from 'lucide-react';
import { ModDefinition, TradeStatEntry } from '../types/poe2';

interface StatIdMapperModalProps {
  mod: ModDefinition | null;
  currentStatId?: string;
  isManual: boolean;
  tradeStats: TradeStatEntry[];
  matchingCandidates?: TradeStatEntry[];
  onClose: () => void;
  onSelectStat: (modId: string, stat: TradeStatEntry) => void;
  onClearManualMapping: (modId: string) => void;
}

const POOL_TYPE_FILTERS = ['all', 'explicit', 'desecrated', 'pseudo', 'implicit', 'enchant'];

export const StatIdMapperModal: React.FC<StatIdMapperModalProps> = ({
  mod,
  currentStatId,
  isManual,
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="map-stat-id-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-xl max-h-[85vh] flex flex-col rounded-xl border border-[#2d2d39] bg-[#131318] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#24242f]">
          <div className="min-w-0 pr-3">
            <h2 id="map-stat-id-title" className="font-display text-sm font-semibold text-[#f0e6cc]">
              Map PoE 2 Trade Stat ID
            </h2>
            <p className="text-xs text-[#b7b4aa] mt-0.5 truncate">{mod.text}</p>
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
            <div className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded bg-[#181820] border border-[#2a2a36]">
              <span className="truncate text-[#b7b4aa]">
                Current: <code className="font-mono text-[#e0b455]">{currentStatId}</code>
              </span>
              {isManual && (
                <button
                  type="button"
                  onClick={() => {
                    onClearManualMapping(mod.id);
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

          <div className="relative">
            <Search className="w-4 h-4 text-[#7a7870] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Trade stats by text or stat_id..."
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
                        onSelectStat(mod.id, stat);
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
                          {stat.ref && stat.ref.toLowerCase() !== stat.text.toLowerCase() && (
                            <span className="text-[#85827a] ml-2">· ref: {stat.ref}</span>
                          )}
                        </div>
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
                      onSelectStat(mod.id, stat);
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
