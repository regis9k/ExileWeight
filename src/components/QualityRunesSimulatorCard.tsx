import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, RotateCcw, Sparkles } from 'lucide-react';
import { HolisticItemBenchmark } from '../utils/holisticEngine';
import { ParsedItemHolisticStats } from '../utils/itemClipboardParser';
import {
  ARMOUR_RUNE_PRESETS,
  CustomRuneSpec,
  RunePresetId,
  SimulatedRuneSlot,
  WEAPON_RUNE_PRESETS,
  canSimulateEquipment,
  createDefaultCustomRuneSpec,
  formatWeaponDpsBreakdown,
  getDefaultSimulatorSockets,
  simulateItemWithRunes,
} from '../utils/itemRuneSimulator';

interface QualityRunesSimulatorCardProps {
  itemKey: string;
  holisticStats: ParsedItemHolisticStats;
  parsedSockets: number;
  categoryId: string | null;
  holisticBenchmark?: HolisticItemBenchmark | null;
  showBaselineSummary?: boolean;
}

function formatSigned1(val: number): string {
  const rounded = Math.round(val * 10) / 10;
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded.toFixed(1)}`;
}

function formatSignedInt(val: number): string {
  const rounded = Math.round(val);
  return `${rounded > 0 ? '+' : ''}${rounded}`;
}

export const QualityRunesSimulatorCard: React.FC<QualityRunesSimulatorCardProps> = ({
  itemKey,
  holisticStats,
  parsedSockets,
  categoryId,
  holisticBenchmark,
  showBaselineSummary = false,
}) => {
  const defaultSockets = useMemo(
    () => getDefaultSimulatorSockets(parsedSockets, categoryId),
    [parsedSockets, categoryId]
  );

  const [qualityInput, setQualityInput] = useState<string>('20');
  const [socketCount, setSocketCount] = useState<number>(defaultSockets);
  const [uniformRune, setUniformRune] = useState<RunePresetId>('none');
  const [mixSockets, setMixSockets] = useState<boolean>(false);
  const [perSocketRunes, setPerSocketRunes] = useState<RunePresetId[]>(['none', 'none', 'none']);
  const [customSpec, setCustomSpec] = useState<CustomRuneSpec>(() => createDefaultCustomRuneSpec());

  // Reset simulator state cleanly whenever a different item is pasted
  useEffect(() => {
    setQualityInput('20');
    setSocketCount(defaultSockets);
    setUniformRune('none');
    setMixSockets(false);
    setPerSocketRunes(['none', 'none', 'none']);
    setCustomSpec(createDefaultCustomRuneSpec());
  }, [itemKey, defaultSockets]);

  const canSim = canSimulateEquipment(holisticStats);
  const simKind = holisticStats.simBase?.kind ?? null;
  const presets = simKind === 'defence' ? ARMOUR_RUNE_PRESETS : WEAPON_RUNE_PRESETS;

  const targetQuality = useMemo(() => {
    const parsed = Number(qualityInput);
    if (!Number.isFinite(parsed)) return 0;
    return Math.max(0, Math.min(40, parsed));
  }, [qualityInput]);

  const activeSlots = useMemo<SimulatedRuneSlot[]>(() => {
    const count = Math.max(0, Math.min(3, socketCount));
    const slots: SimulatedRuneSlot[] = [];
    for (let i = 0; i < count; i += 1) {
      const presetId = mixSockets ? perSocketRunes[i] ?? 'none' : uniformRune;
      slots.push(presetId === 'custom' ? { presetId, custom: customSpec } : { presetId });
    }
    return slots;
  }, [socketCount, mixSockets, perSocketRunes, uniformRune, customSpec]);

  const simResult = useMemo(
    () => simulateItemWithRunes(holisticStats, targetQuality, activeSlots),
    [holisticStats, targetQuality, activeSlots]
  );

  const anyCustomSelected = useMemo(
    () => activeSlots.some((s) => s.presetId === 'custom'),
    [activeSlots]
  );

  const isDefaultState =
    targetQuality === 20 &&
    socketCount === defaultSockets &&
    !mixSockets &&
    uniformRune === 'none';

  // Informational check: if an active Holistic target failed at 0 runes, does this simulated setup clear the floor?
  const clearsFailedHolisticFloor = useMemo(() => {
    if (!holisticBenchmark || holisticBenchmark.passed || !simResult.kind) return false;
    if (holisticBenchmark.stats.length === 0) return false;
    return holisticBenchmark.stats.every((st) => {
      let simVal = 0;
      if (st.key === 'pdps') simVal = simResult.simPdps;
      else if (st.key === 'edps') simVal = simResult.simEdps;
      else if (st.key === 'dps') simVal = simResult.simTotalDps;
      else if (st.key === 'ar') simVal = simResult.simArmour;
      else if (st.key === 'ev') simVal = simResult.simEvasion;
      else if (st.key === 'es') simVal = simResult.simEnergyShield;
      return simVal >= st.targetFloor;
    });
  }, [holisticBenchmark, simResult]);

  if (!canSim || !simKind) return null;

  const handleUniformRuneChange = (nextId: RunePresetId) => {
    setUniformRune(nextId);
    setPerSocketRunes([nextId, nextId, nextId]);
    if (nextId !== 'none' && socketCount === 0) {
      setSocketCount(Math.max(1, defaultSockets));
    }
  };

  const handleMixToggle = (checked: boolean) => {
    setMixSockets(checked);
    if (checked) {
      setPerSocketRunes([uniformRune, uniformRune, uniformRune]);
    }
  };

  const handlePerSocketChange = (idx: number, nextId: RunePresetId) => {
    setPerSocketRunes((prev) => {
      const next = [...prev];
      next[idx] = nextId;
      return next;
    });
  };

  const handleReset = () => {
    setQualityInput('20');
    setSocketCount(defaultSockets);
    setUniformRune('none');
    setMixSockets(false);
    setPerSocketRunes(['none', 'none', 'none']);
    setCustomSpec(createDefaultCustomRuneSpec());
  };

  const rawDiffersFromBaseline =
    holisticStats.quality !== 20 || holisticStats.hasRuneLocalMods;

  const baselineBreakdown =
    simKind === 'weapon'
      ? formatWeaponDpsBreakdown(
          holisticStats.normalizedPdps,
          holisticStats.normalizedEdps,
          holisticStats.normalizedTotalDps
        )
      : null;

  return (
    <div
      data-testid="quality-runes-simulator"
      className="rounded-md border border-[#2a2a38] bg-[#101017] px-3.5 py-2.5 space-y-2.5"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Sparkles className="w-3.5 h-3.5 text-[#c89b3c] shrink-0" />
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#e0b455]">
            Quality &amp; Runes Simulator
          </span>
          <span className="text-[10.5px] text-[#7e7b74]">
            What-If Preview · does not change Preset PASS/FAIL
          </span>
        </div>

        <div className="flex items-center gap-2">
          {showBaselineSummary && (
            <span
              data-testid="sim-baseline-pill"
              className="px-2 py-0.5 rounded bg-[#151520] border border-[#282838] text-[10.5px] font-mono tabular-nums text-[#b7b4aa]"
            >
              20% Q, 0 Runes:{' '}
              {simKind === 'weapon' ? (
                <span className="text-[#f0e6cc]">
                  {baselineBreakdown ??
                    (holisticStats.normalizedPdps > 0
                      ? `${holisticStats.normalizedPdps.toFixed(1)} pDPS`
                      : `${holisticStats.normalizedTotalDps.toFixed(1)} DPS`)}
                </span>
              ) : (
                <span className="text-[#f0e6cc]">
                  {[
                    holisticStats.normalizedArmour > 0 ? `${holisticStats.normalizedArmour} AR` : null,
                    holisticStats.normalizedEvasion > 0 ? `${holisticStats.normalizedEvasion} EV` : null,
                    holisticStats.normalizedEnergyShield > 0
                      ? `${holisticStats.normalizedEnergyShield} ES`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' / ')}
                </span>
              )}
            </span>
          )}

          {!isDefaultState && (
            <button
              type="button"
              onClick={handleReset}
              data-testid="sim-reset-btn"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#2d2d3a] bg-[#16161f] text-[10.5px] text-[#a9a59c] hover:text-[#e6e2d8] hover:border-[#444457] cursor-pointer"
              title="Reset simulator to 20% Q, 0 Runes"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Controls Row */}
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 text-[11px]">
        {/* Quality control */}
        <div className="flex items-center gap-1.5">
          <span className="text-[#8f8c84] font-medium">Quality</span>
          <div className="inline-flex rounded border border-[#2c2c38] overflow-hidden">
            {[0, 20].map((qVal) => (
              <button
                key={qVal}
                type="button"
                data-testid={`sim-quality-pill-${qVal}`}
                onClick={() => setQualityInput(String(qVal))}
                className={`px-2 py-0.5 font-mono text-[11px] cursor-pointer transition-colors ${
                  targetQuality === qVal
                    ? 'bg-[#c89b3c] text-[#0c0c0e] font-semibold'
                    : 'bg-[#15151e] text-[#b7b4aa] hover:bg-[#1e1e2a]'
                }`}
              >
                {qVal}%
              </button>
            ))}
          </div>
          <div className="relative flex items-center">
            <input
              type="number"
              min={0}
              max={40}
              step={1}
              value={qualityInput}
              onChange={(e) => setQualityInput(e.target.value)}
              data-testid="sim-quality-input"
              aria-label="Simulated Quality Percentage"
              className="w-12 px-1.5 py-0.5 rounded border border-[#2c2c38] bg-[#14141c] text-[11px] font-mono tabular-nums text-[#f0e6cc] text-right focus:outline-none focus:border-[#c89b3c]"
            />
            <span className="ml-1 text-[10.5px] font-mono text-[#8f8c84]">%</span>
          </div>
        </div>

        {/* Sockets control */}
        <div className="flex items-center gap-1.5">
          <span className="text-[#8f8c84] font-medium">Sockets</span>
          <div className="inline-flex rounded border border-[#2c2c38] overflow-hidden">
            {[0, 1, 2, 3].map((cnt) => (
              <button
                key={cnt}
                type="button"
                data-testid={`sim-sockets-${cnt}`}
                onClick={() => setSocketCount(cnt)}
                className={`px-2 py-0.5 font-mono text-[11px] cursor-pointer transition-colors ${
                  socketCount === cnt
                    ? 'bg-[#c89b3c] text-[#0c0c0e] font-semibold'
                    : 'bg-[#15151e] text-[#b7b4aa] hover:bg-[#1e1e2a]'
                }`}
              >
                {cnt}
              </button>
            ))}
          </div>
        </div>

        {/* Rune Selector (uniform mode) */}
        {!mixSockets && (
          <div className="flex items-center gap-1.5 min-w-[200px] flex-1">
            <span className="text-[#8f8c84] font-medium shrink-0">Rune</span>
            <select
              value={uniformRune}
              onChange={(e) => handleUniformRuneChange(e.target.value as RunePresetId)}
              data-testid="sim-rune-select"
              aria-label="Simulated Rune Preset"
              className="w-full max-w-[260px] px-2 py-0.5 rounded border border-[#2c2c38] bg-[#14141c] text-[11px] text-[#e6e2d8] focus:outline-none focus:border-[#c89b3c] cursor-pointer"
            >
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Mix Sockets toggle */}
        {socketCount > 1 && (
          <label className="inline-flex items-center gap-1.5 text-[11px] text-[#b7b4aa] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={mixSockets}
              onChange={(e) => handleMixToggle(e.target.checked)}
              data-testid="sim-mix-sockets-toggle"
              className="accent-[#c89b3c] cursor-pointer"
            />
            <span>Mix sockets</span>
          </label>
        )}
      </div>

      {/* Per-socket dropdowns when Mix sockets is active */}
      {mixSockets && socketCount > 1 && (
        <div
          data-testid="sim-mixed-sockets-row"
          className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-0.5"
        >
          {Array.from({ length: socketCount }, (_, idx) => (
            <div key={idx} className="flex items-center gap-1.5">
              <span className="text-[10.5px] font-mono text-[#8f8c84] shrink-0">S{idx + 1}</span>
              <select
                value={perSocketRunes[idx] ?? 'none'}
                onChange={(e) => handlePerSocketChange(idx, e.target.value as RunePresetId)}
                data-testid={`sim-socket-select-${idx}`}
                aria-label={`Socket ${idx + 1} Rune`}
                className="w-full px-1.5 py-0.5 rounded border border-[#2c2c38] bg-[#14141c] text-[11px] text-[#e6e2d8] focus:outline-none focus:border-[#c89b3c] cursor-pointer"
              >
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.shortLabel}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}

      {/* Custom Rune inline inputs */}
      {anyCustomSelected && (
        <div
          data-testid="sim-custom-rune-row"
          className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-2.5 py-1.5 rounded border border-[#2b2b3a] bg-[#14141e] text-[11px]"
        >
          <span className="text-[10.5px] font-semibold text-[#d9b25f]">Custom Rune (per socket):</span>
          {simKind === 'weapon' ? (
            <>
              <label className="inline-flex items-center gap-1 text-[#9c9990]">
                <span>% Phys</span>
                <input
                  type="number"
                  value={customSpec.incPhys}
                  onChange={(e) =>
                    setCustomSpec((prev) => ({ ...prev, incPhys: Number(e.target.value) || 0 }))
                  }
                  data-testid="sim-custom-inc-phys"
                  className="w-12 px-1 py-0.5 rounded border border-[#2e2e3d] bg-[#0e0e14] font-mono tabular-nums text-[#f0e6cc] text-right focus:outline-none focus:border-[#c89b3c]"
                />
              </label>
              <div className="inline-flex items-center gap-1 text-[#9c9990]">
                <span>Flat</span>
                <input
                  type="number"
                  min={0}
                  value={customSpec.flatMin}
                  onChange={(e) =>
                    setCustomSpec((prev) => ({ ...prev, flatMin: Number(e.target.value) || 0 }))
                  }
                  data-testid="sim-custom-flat-min"
                  className="w-11 px-1 py-0.5 rounded border border-[#2e2e3d] bg-[#0e0e14] font-mono tabular-nums text-[#f0e6cc] text-right focus:outline-none focus:border-[#c89b3c]"
                />
                <span>–</span>
                <input
                  type="number"
                  min={0}
                  value={customSpec.flatMax}
                  onChange={(e) =>
                    setCustomSpec((prev) => ({ ...prev, flatMax: Number(e.target.value) || 0 }))
                  }
                  data-testid="sim-custom-flat-max"
                  className="w-11 px-1 py-0.5 rounded border border-[#2e2e3d] bg-[#0e0e14] font-mono tabular-nums text-[#f0e6cc] text-right focus:outline-none focus:border-[#c89b3c]"
                />
                <button
                  type="button"
                  data-testid="sim-custom-flat-type"
                  onClick={() =>
                    setCustomSpec((prev) => ({
                      ...prev,
                      flatDamageType: prev.flatDamageType === 'phys' ? 'ele' : 'phys',
                    }))
                  }
                  className="px-1.5 py-0.5 rounded border border-[#323244] bg-[#1a1a26] font-mono text-[10px] text-[#e0b455] hover:border-[#c89b3c] cursor-pointer"
                >
                  {customSpec.flatDamageType === 'phys' ? 'Phys' : 'Ele'}
                </button>
              </div>
              <label className="inline-flex items-center gap-1 text-[#9c9990]">
                <span>% AS</span>
                <input
                  type="number"
                  value={customSpec.incAs}
                  onChange={(e) =>
                    setCustomSpec((prev) => ({ ...prev, incAs: Number(e.target.value) || 0 }))
                  }
                  data-testid="sim-custom-inc-as"
                  className="w-12 px-1 py-0.5 rounded border border-[#2e2e3d] bg-[#0e0e14] font-mono tabular-nums text-[#f0e6cc] text-right focus:outline-none focus:border-[#c89b3c]"
                />
              </label>
            </>
          ) : (
            <label className="inline-flex items-center gap-1.5 text-[#9c9990]">
              <span>% AR / EV / ES</span>
              <input
                type="number"
                value={customSpec.incDef}
                onChange={(e) =>
                  setCustomSpec((prev) => ({ ...prev, incDef: Number(e.target.value) || 0 }))
                }
                data-testid="sim-custom-inc-def"
                className="w-14 px-1.5 py-0.5 rounded border border-[#2e2e3d] bg-[#0e0e14] font-mono tabular-nums text-[#f0e6cc] text-right focus:outline-none focus:border-[#c89b3c]"
              />
            </label>
          )}
        </div>
      )}

      {/* Live Output Strip */}
      <div
        data-testid="sim-output-strip"
        className="rounded border border-[#242432] bg-[#0c0c12] px-3 py-2 flex flex-wrap items-center justify-between gap-2"
      >
        {simKind === 'weapon' ? (
          <>
            <div className="space-y-0.5 min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 font-mono tabular-nums">
                {simResult.simPdps > 0 && (
                  <span data-testid="sim-output-pdps" className="text-sm font-bold text-[#f0e6cc]">
                    {simResult.simPdps.toFixed(1)}{' '}
                    <span className="text-[11px] font-semibold text-[#c89b3c]">pDPS</span>
                  </span>
                )}
                {simResult.simEdps > 0 && (
                  <span data-testid="sim-output-edps" className="text-sm font-bold text-[#93c5fd]">
                    {simResult.simEdps.toFixed(1)}{' '}
                    <span className="text-[11px] font-semibold text-[#60a5fa]">eDPS</span>
                  </span>
                )}
                {simResult.simTotalDps > 0 &&
                  (simResult.simPdps > 0 ? simResult.simEdps > 0 || simResult.simChaosDps > 0 : true) && (
                    <span data-testid="sim-output-total-dps" className="text-sm font-bold text-[#d1d5db]">
                      {simResult.simTotalDps.toFixed(1)}{' '}
                      <span className="text-[11px] font-semibold text-[#9ca3af]">Total</span>
                    </span>
                  )}
              </div>
              <div
                data-testid="sim-output-weapon-subtext"
                className="text-[10.5px] font-mono tabular-nums text-[#8f8c84] flex flex-wrap items-center gap-x-2"
              >
                {simResult.simPhysMax > 0 && (
                  <span>
                    Phys {simResult.simPhysMin}–{simResult.simPhysMax}
                  </span>
                )}
                {simResult.simEleMax > 0 && (
                  <span>
                    · Ele {simResult.simEleMin}–{simResult.simEleMax}
                  </span>
                )}
                <span>· {simResult.simAps.toFixed(2)} APS</span>
                <span>
                  · {targetQuality}% Q,{' '}
                  {simResult.hasSimulatedRunes ? `${socketCount}R` : '0 Runes'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums text-[11px]">
              {/* Primary delta vs 20% Q, 0 Runes baseline */}
              {(() => {
                const usePdpsDelta =
                  holisticBenchmark?.mode === 'pdps' ||
                  (holisticBenchmark?.mode !== 'edps' &&
                    holisticBenchmark?.mode !== 'dps' &&
                    simResult.deltaPdpsVsBase !== 0 &&
                    simResult.deltaEdpsVsBase === 0);
                const useEdpsDelta =
                  holisticBenchmark?.mode === 'edps' ||
                  (!usePdpsDelta &&
                    simResult.deltaEdpsVsBase !== 0 &&
                    simResult.deltaPdpsVsBase === 0);

                const deltaVal = usePdpsDelta
                  ? simResult.deltaPdpsVsBase
                  : useEdpsDelta
                    ? simResult.deltaEdpsVsBase
                    : simResult.deltaTotalDpsVsBase;
                const deltaPct = usePdpsDelta
                  ? simResult.deltaPdpsPctVsBase
                  : useEdpsDelta
                    ? simResult.deltaEdpsPctVsBase
                    : simResult.deltaTotalDpsPctVsBase;
                const deltaUnit = usePdpsDelta ? 'pDPS' : useEdpsDelta ? 'eDPS' : 'DPS';
                const deltaRawVal = usePdpsDelta
                  ? simResult.deltaPdpsVsRaw
                  : useEdpsDelta
                    ? simResult.deltaEdpsVsRaw
                    : simResult.deltaTotalDpsVsRaw;

                return (
                  <>
                    {deltaVal !== 0 ? (
                      <span
                        data-testid="sim-delta-baseline"
                        className={`px-2 py-0.5 rounded border font-semibold ${
                          deltaVal > 0
                            ? 'bg-[#0f261c] border-[#246348] text-[#6ee7b7]'
                            : 'bg-[#2a1417] border-[#6b2a32] text-[#fca5a5]'
                        }`}
                      >
                        {formatSigned1(deltaVal)} {deltaUnit} ({formatSigned1(deltaPct)}%)
                      </span>
                    ) : (
                      <span
                        data-testid="sim-delta-baseline"
                        className="px-2 py-0.5 rounded border border-[#272736] bg-[#14141c] text-[#8f8c84]"
                      >
                        = 20% Q baseline
                      </span>
                    )}

                    {rawDiffersFromBaseline && deltaRawVal !== 0 && (
                      <span
                        data-testid="sim-delta-raw"
                        className="px-1.5 py-0.5 rounded border border-[#272736] bg-[#13131b] text-[10.5px] text-[#9c9990]"
                      >
                        {formatSigned1(deltaRawVal)} vs raw
                      </span>
                    )}
                  </>
                );
              })()}
            </div>
          </>
        ) : (
          <>
            <div className="space-y-0.5 min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 font-mono tabular-nums">
                {simResult.simArmour > 0 && (
                  <span data-testid="sim-output-ar" className="text-sm font-bold text-[#f0e6cc]">
                    {simResult.simArmour.toLocaleString()}{' '}
                    <span className="text-[11px] font-semibold text-[#c89b3c]">AR</span>
                  </span>
                )}
                {simResult.simEvasion > 0 && (
                  <span data-testid="sim-output-ev" className="text-sm font-bold text-[#86efac]">
                    {simResult.simEvasion.toLocaleString()}{' '}
                    <span className="text-[11px] font-semibold text-[#4ade80]">EV</span>
                  </span>
                )}
                {simResult.simEnergyShield > 0 && (
                  <span data-testid="sim-output-es" className="text-sm font-bold text-[#93c5fd]">
                    {simResult.simEnergyShield.toLocaleString()}{' '}
                    <span className="text-[11px] font-semibold text-[#60a5fa]">ES</span>
                  </span>
                )}
              </div>
              <div className="text-[10.5px] font-mono tabular-nums text-[#8f8c84]">
                {targetQuality}% Q ·{' '}
                {simResult.hasSimulatedRunes ? `${socketCount} Rune${socketCount === 1 ? '' : 's'}` : '0 Runes'}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums text-[11px]">
              {[
                {
                  key: 'AR',
                  sim: simResult.simArmour,
                  delta: simResult.deltaArmourVsBase,
                  pct: simResult.deltaArmourPctVsBase,
                  rawDelta: simResult.deltaArmourVsRaw,
                },
                {
                  key: 'EV',
                  sim: simResult.simEvasion,
                  delta: simResult.deltaEvasionVsBase,
                  pct: simResult.deltaEvasionPctVsBase,
                  rawDelta: simResult.deltaEvasionVsRaw,
                },
                {
                  key: 'ES',
                  sim: simResult.simEnergyShield,
                  delta: simResult.deltaEnergyShieldVsBase,
                  pct: simResult.deltaEnergyShieldPctVsBase,
                  rawDelta: simResult.deltaEnergyShieldVsRaw,
                },
              ]
                .filter((d) => d.sim > 0)
                .map((d) => (
                  <React.Fragment key={d.key}>
                    {d.delta !== 0 ? (
                      <span
                        data-testid={`sim-delta-baseline-${d.key.toLowerCase()}`}
                        className={`px-2 py-0.5 rounded border font-semibold ${
                          d.delta > 0
                            ? 'bg-[#0f261c] border-[#246348] text-[#6ee7b7]'
                            : 'bg-[#2a1417] border-[#6b2a32] text-[#fca5a5]'
                        }`}
                      >
                        {formatSignedInt(d.delta)} {d.key} ({formatSigned1(d.pct)}%)
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded border border-[#272736] bg-[#14141c] text-[#8f8c84]">
                        = 20% Q {d.key}
                      </span>
                    )}
                    {rawDiffersFromBaseline && d.rawDelta !== 0 && (
                      <span className="px-1.5 py-0.5 rounded border border-[#272736] bg-[#13131b] text-[10.5px] text-[#9c9990]">
                        {formatSignedInt(d.rawDelta)} {d.key} vs raw
                      </span>
                    )}
                  </React.Fragment>
                ))}
            </div>
          </>
        )}
      </div>

      {/* Informational Holistic floor pass callout when 0-rune baseline failed */}
      {clearsFailedHolisticFloor && holisticBenchmark && (
        <div
          data-testid="sim-holistic-floor-pass"
          className="flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#1f553f] bg-[#0e221a] text-[11px] text-[#6ee7b7]"
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>
            Clears active Holistic Min (
            {holisticBenchmark.stats.map((s) => `${s.targetFloor} ${s.shortLabel}`).join(' / ')})
            with this Quality &amp; Rune setup (informational — preset PASS/FAIL stays anchored to
            20% Q, 0 Runes).
          </span>
        </div>
      )}
    </div>
  );
};
