import { ParetoSweepState } from '../types/poe2';
import { HolisticCalculationResult } from './holisticEngine';

export type OverlayHolisticMetric =
  | 'ar'
  | 'ev'
  | 'es'
  | 'ar_ev'
  | 'ar_es'
  | 'ev_es'
  | 'pdps'
  | 'edps'
  | 'dps';

export interface TradeOverlayContext {
  v: 1;
  m: 'r' | 'u'; // "r" = Rare/Craft, "u" = Unique
  n?: string; // Short preset or category label (trimmed to max 36 chars, for hover tooltip)
  wMax?: number; // Rare Top-N Theoretical Max (rounded to 1 decimal; omit when no weighted mods or Pareto w_H === 100)
  uMin?: number; // Unique theoretical roll min (Unique mode only)
  uMax?: number; // Unique theoretical roll max (Unique mode only)
  hm?: OverlayHolisticMetric; // Active Holistic metric (omit when Holistic is Off or Pareto w_H === 0)
  hMax?: number; // Primary Holistic 100% ceiling (rounded to 1 decimal)
  hMax2?: number; // Secondary Holistic 100% ceiling (only for dual "ar_ev", "ar_es", "ev_es" in that exact order)
  hw: number; // Holistic weight % for Hyb calculation (0..100): Pareto holisticWeightPct when Pareto is ON, otherwise 50
}

const VALID_HOLISTIC_METRICS = new Set<OverlayHolisticMetric>([
  'ar',
  'ev',
  'es',
  'ar_ev',
  'ar_es',
  'ev_es',
  'pdps',
  'edps',
  'dps',
]);

const DUAL_HOLISTIC_METRICS = new Set<OverlayHolisticMetric>(['ar_ev', 'ar_es', 'ev_es']);

const MAX_LABEL_LEN = 36;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function clampHw(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 50;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function normalizeOverlayLabel(label?: string | null): string | undefined {
  if (typeof label !== 'string') return undefined;
  const trimmed = label.trim().slice(0, MAX_LABEL_LEN).trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function utf8ToBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    let chunkStr = '';
    for (let j = 0; j < slice.length; j += 1) {
      chunkStr += String.fromCharCode(slice[j]);
    }
    binary += chunkStr;
  }
  const base64 = btoa(binary);
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(encoded: string): string {
  const trimmed = encoded.trim();
  if (!trimmed || !/^[A-Za-z0-9_-]+$/.test(trimmed)) {
    throw new Error('Invalid Base64URL string');
  }
  const normalized = trimmed.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

function sanitizeOverlayContext(ctx: TradeOverlayContext): TradeOverlayContext {
  const mode: 'r' | 'u' = ctx.m === 'u' ? 'u' : 'r';
  const out: TradeOverlayContext = {
    v: 1,
    m: mode,
    hw: clampHw(ctx.hw),
  };

  const label = normalizeOverlayLabel(ctx.n);
  if (label) {
    out.n = label;
  }

  if (mode === 'r') {
    if (typeof ctx.wMax === 'number' && Number.isFinite(ctx.wMax) && ctx.wMax > 0) {
      out.wMax = round1(ctx.wMax);
    }
    if (
      typeof ctx.hm === 'string' &&
      VALID_HOLISTIC_METRICS.has(ctx.hm as OverlayHolisticMetric) &&
      typeof ctx.hMax === 'number' &&
      Number.isFinite(ctx.hMax) &&
      ctx.hMax > 0
    ) {
      out.hm = ctx.hm as OverlayHolisticMetric;
      out.hMax = round1(ctx.hMax);
      if (
        DUAL_HOLISTIC_METRICS.has(out.hm) &&
        typeof ctx.hMax2 === 'number' &&
        Number.isFinite(ctx.hMax2) &&
        ctx.hMax2 > 0
      ) {
        out.hMax2 = round1(ctx.hMax2);
      }
    }
  } else {
    if (typeof ctx.uMin === 'number' && Number.isFinite(ctx.uMin)) {
      out.uMin = round1(ctx.uMin);
    }
    if (typeof ctx.uMax === 'number' && Number.isFinite(ctx.uMax)) {
      out.uMax = round1(ctx.uMax);
    }
  }

  return out;
}

/**
 * Checks whether a TradeOverlayContext contains at least one meaningful denominator
 * (Rare `wMax > 0`, Unique valid `uMax > 0` or `uMax > uMin`, or active Holistic `hm` + `hMax > 0`).
 */
export function hasValidOverlayContextData(ctx: TradeOverlayContext | null | undefined): boolean {
  if (!ctx || ctx.v !== 1) return false;
  if (ctx.m === 'r') {
    const hasWeighted =
      typeof ctx.wMax === 'number' && Number.isFinite(ctx.wMax) && ctx.wMax > 0;
    const hasHolistic =
      typeof ctx.hm === 'string' &&
      VALID_HOLISTIC_METRICS.has(ctx.hm as OverlayHolisticMetric) &&
      typeof ctx.hMax === 'number' &&
      Number.isFinite(ctx.hMax) &&
      ctx.hMax > 0;
    return hasWeighted || hasHolistic;
  }
  if (ctx.m === 'u') {
    const validMax = typeof ctx.uMax === 'number' && Number.isFinite(ctx.uMax);
    if (!validMax) return false;
    if ((ctx.uMax as number) > 0) return true;
    const validMin = typeof ctx.uMin === 'number' && Number.isFinite(ctx.uMin);
    return validMin && (ctx.uMax as number) > (ctx.uMin as number);
  }
  return false;
}

/**
 * Encodes a TradeOverlayContext into compact UTF-8-safe Base64URL (no `=`, `+` -> `-`, `/` -> `_`).
 */
export function encodeTradeOverlayContext(ctx: TradeOverlayContext): string {
  const clean = sanitizeOverlayContext(ctx);
  return utf8ToBase64Url(JSON.stringify(clean));
}

/**
 * Symmetric decoder for `#ew=...` Base64URL payloads (accepts raw Base64URL or `#ew=...` / `ew=...`).
 */
export function decodeTradeOverlayContext(encoded: string): TradeOverlayContext | null {
  if (typeof encoded !== 'string') return null;
  let token = encoded.trim();
  if (!token) return null;
  if (token.startsWith('#')) {
    token = token.slice(1);
  }
  if (token.startsWith('ew=')) {
    token = token.slice(3);
  }
  if (!token) return null;

  try {
    const jsonText = base64UrlToUtf8(token);
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    if (parsed.v !== 1) return null;
    if (parsed.m !== 'r' && parsed.m !== 'u') return null;
    if (typeof parsed.hw !== 'number' || !Number.isFinite(parsed.hw)) return null;

    const out: TradeOverlayContext = {
      v: 1,
      m: parsed.m,
      hw: clampHw(parsed.hw),
    };

    if (typeof parsed.n === 'string') {
      const label = normalizeOverlayLabel(parsed.n);
      if (label) out.n = label;
    }

    if (parsed.m === 'r') {
      if (typeof parsed.wMax === 'number' && Number.isFinite(parsed.wMax) && parsed.wMax > 0) {
        out.wMax = round1(parsed.wMax);
      }
      if (
        typeof parsed.hm === 'string' &&
        VALID_HOLISTIC_METRICS.has(parsed.hm as OverlayHolisticMetric) &&
        typeof parsed.hMax === 'number' &&
        Number.isFinite(parsed.hMax) &&
        parsed.hMax > 0
      ) {
        out.hm = parsed.hm as OverlayHolisticMetric;
        out.hMax = round1(parsed.hMax);
        if (
          DUAL_HOLISTIC_METRICS.has(out.hm) &&
          typeof parsed.hMax2 === 'number' &&
          Number.isFinite(parsed.hMax2) &&
          parsed.hMax2 > 0
        ) {
          out.hMax2 = round1(parsed.hMax2);
        }
      }
    } else {
      if (typeof parsed.uMin === 'number' && Number.isFinite(parsed.uMin)) {
        out.uMin = round1(parsed.uMin);
      }
      if (typeof parsed.uMax === 'number' && Number.isFinite(parsed.uMax)) {
        out.uMax = round1(parsed.uMax);
      }
    }

    return out;
  } catch {
    return null;
  }
}

/**
 * Strips any existing `#...` fragment from `tradeUrl` and appends `#ew=<base64url>`
 * cleanly after `?q=...` when `ctx` carries valid overlay scoring data.
 */
export function appendTradeOverlayHash(
  tradeUrl: string,
  ctx: TradeOverlayContext | null | undefined
): string {
  if (!tradeUrl) return tradeUrl;
  if (!ctx || !hasValidOverlayContextData(ctx)) return tradeUrl;
  const clean = sanitizeOverlayContext(ctx);
  if (!hasValidOverlayContextData(clean)) return tradeUrl;
  const baseUrl = tradeUrl.replace(/#.*$/, '');
  return `${baseUrl}#ew=${encodeTradeOverlayContext(clean)}`;
}

type SingleHolisticStatKey = 'ar' | 'ev' | 'es' | 'pdps' | 'edps' | 'dps';

function normalizeOverlayStatKey(raw: string | undefined | null): SingleHolisticStatKey | null {
  if (typeof raw !== 'string') return null;
  const key = raw.trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (key === 'ar' || key === 'armour' || key === 'armor') return 'ar';
  if (key === 'ev' || key === 'evasion' || key === 'evasionrating') return 'ev';
  if (key === 'es' || key === 'energyshield') return 'es';
  if (key === 'pdps' || key === 'physicaldps' || key === 'physdps') return 'pdps';
  if (key === 'edps' || key === 'elementaldps' || key === 'eledps') return 'edps';
  if (key === 'dps' || key === 'totaldps') return 'dps';
  return null;
}

/**
 * Maps an active HolisticCalculationResult into `{ hm, hMax, hMax2 }` in canonical order
 * (`ar_ev`, `ar_es`, `ev_es` for dual-defence `both`; single key otherwise).
 * Handles all internal mode / stat-key naming variations cleanly so Holistic ceilings are never dropped.
 */
export function resolveOverlayHolisticFromResult(
  holisticResult: HolisticCalculationResult | null | undefined,
  options?: { omitHolistic?: boolean }
): { hm?: OverlayHolisticMetric; hMax?: number; hMax2?: number } {
  if (options?.omitHolistic) return {};
  if (!holisticResult || !holisticResult.isActive || holisticResult.mode === 'off') {
    return {};
  }
  if (!holisticResult.stats || holisticResult.stats.length === 0) {
    return {};
  }

  const normalizedStats: Array<{ key: SingleHolisticStatKey; maxCeiling: number }> = [];
  for (const s of holisticResult.stats) {
    const k = normalizeOverlayStatKey(s.key) ?? normalizeOverlayStatKey(s.shortLabel);
    if (!k || !Number.isFinite(s.maxCeiling) || s.maxCeiling <= 0) continue;
    normalizedStats.push({ key: k, maxCeiling: s.maxCeiling });
  }
  if (normalizedStats.length === 0) {
    return {};
  }

  // Dual-axis Holistic Defence (`both` or 2 distinct defence stats present)
  if (holisticResult.mode === 'both' || normalizedStats.length >= 2) {
    const byKey = new Map<SingleHolisticStatKey, number>();
    for (const s of normalizedStats) {
      byKey.set(s.key, s.maxCeiling);
    }
    const ar = byKey.get('ar');
    const ev = byKey.get('ev');
    const es = byKey.get('es');

    if (ar !== undefined && ev !== undefined && ar > 0 && ev > 0) {
      return { hm: 'ar_ev', hMax: round1(ar), hMax2: round1(ev) };
    }
    if (ar !== undefined && es !== undefined && ar > 0 && es > 0) {
      return { hm: 'ar_es', hMax: round1(ar), hMax2: round1(es) };
    }
    if (ev !== undefined && es !== undefined && ev > 0 && es > 0) {
      return { hm: 'ev_es', hMax: round1(ev), hMax2: round1(es) };
    }
  }

  const modeKey = normalizeOverlayStatKey(holisticResult.mode);
  const matched =
    (modeKey ? normalizedStats.find((s) => s.key === modeKey) : undefined) ?? normalizedStats[0];
  return {
    hm: matched.key,
    hMax: round1(matched.maxCeiling),
  };
}

/**
 * Builds the canonical Rare/Craft `TradeOverlayContext` from Top-N Theoretical Max,
 * Holistic calculation result, and Pareto Sweep balance state.
 */
export function buildRareTradeOverlayContext(params: {
  label?: string | null;
  weightedMax: number;
  holisticResult: HolisticCalculationResult | null | undefined;
  paretoSweep?: ParetoSweepState | null;
  omitWeighted?: boolean;
}): TradeOverlayContext | null {
  const isHolisticActive = Boolean(
    params.holisticResult?.isActive && params.holisticResult.mode !== 'off'
  );
  const isParetoOn = Boolean(params.paretoSweep?.enabled && isHolisticActive);
  const hw = isParetoOn ? clampHw(params.paretoSweep?.holisticWeightPct) : 50;

  const omitWeighted = Boolean(params.omitWeighted) || (isParetoOn && hw === 100);
  const omitHolistic = isParetoOn && hw === 0;

  const wMax =
    !omitWeighted && Number.isFinite(params.weightedMax) && params.weightedMax > 0
      ? round1(params.weightedMax)
      : undefined;

  const holistic = resolveOverlayHolisticFromResult(params.holisticResult, {
    omitHolistic,
  });

  if (wMax === undefined && !holistic.hm) {
    return null;
  }

  const label = normalizeOverlayLabel(params.label);
  const ctx: TradeOverlayContext = {
    v: 1,
    m: 'r',
    ...(label ? { n: label } : {}),
    ...(wMax !== undefined ? { wMax } : {}),
    ...(holistic.hm
      ? {
          hm: holistic.hm,
          hMax: holistic.hMax,
          ...(holistic.hMax2 !== undefined ? { hMax2: holistic.hMax2 } : {}),
        }
      : {}),
    hw,
  };

  return ctx;
}

export type BuildTradeOverlayContextInput =
  | {
      mode: 'rare';
      label?: string | null;
      weightedMax: number;
      holisticResult: HolisticCalculationResult | null | undefined;
      paretoSweep?: ParetoSweepState | null;
      omitWeighted?: boolean;
    }
  | {
      mode: 'unique';
      label?: string | null;
      uMin: number;
      uMax: number;
      weightedStatCount?: number;
      variableModPool?: boolean;
    }
  | {
      mode: 'custom';
      label?: string | null;
      useSpanBounds: boolean;
      sMin: number;
      sMax: number;
      weightedStatCount?: number;
    };

/**
 * Unified builder for Rare/Craft, Unique (standard & Variable-Mod-Pool), and Custom `#ew=...` Trade overlay contexts.
 */
export function buildTradeOverlayContext(
  input: BuildTradeOverlayContextInput
): TradeOverlayContext | null {
  if (input.mode === 'unique') {
    return buildUniqueTradeOverlayContext(input);
  }
  if (input.mode === 'custom') {
    return buildCustomTradeOverlayContext(input);
  }
  return buildRareTradeOverlayContext(input);
}

/**
 * Builds the canonical Unique `TradeOverlayContext` from theoretical roll min/max.
 * For Variable-Mod-Pool Uniques (e.g. Heart of the Well), emits `m: 'r'` with `wMax = Top-N`
 * so PoE 2 Trade overlay scores matched pool rolls against the Top-N ceiling.
 */
export function buildUniqueTradeOverlayContext(params: {
  label?: string | null;
  uMin: number;
  uMax: number;
  weightedStatCount?: number;
  variableModPool?: boolean;
}): TradeOverlayContext | null {
  if (params.weightedStatCount !== undefined && params.weightedStatCount <= 0) {
    return null;
  }
  if (!Number.isFinite(params.uMin) || !Number.isFinite(params.uMax)) {
    return null;
  }
  const uMin = round1(params.uMin);
  const uMax = round1(params.uMax);
  const label = normalizeOverlayLabel(params.label);

  if (params.variableModPool) {
    if (uMax <= 0) return null;
    return {
      v: 1,
      m: 'r',
      ...(label ? { n: label } : {}),
      wMax: uMax,
      hw: 50,
    };
  }

  if (uMax <= 0 && uMax <= uMin) {
    return null;
  }
  return {
    v: 1,
    m: 'u',
    ...(label ? { n: label } : {}),
    uMin,
    uMax,
    hw: 50,
  };
}

/**
 * Builds the canonical Custom mode `TradeOverlayContext`:
 * - `useSpanBounds === true` (`Span + All`): emits `m: 'u'` with `uMin`/`uMax`.
 * - Otherwise (`Standard` or `Top-N`): emits `m: 'r'` with `wMax`.
 */
export function buildCustomTradeOverlayContext(params: {
  label?: string | null;
  useSpanBounds: boolean;
  sMin: number;
  sMax: number;
  weightedStatCount?: number;
}): TradeOverlayContext | null {
  if (params.weightedStatCount !== undefined && params.weightedStatCount <= 0) {
    return null;
  }
  if (!Number.isFinite(params.sMin) || !Number.isFinite(params.sMax)) {
    return null;
  }
  const label = normalizeOverlayLabel(params.label);
  const sMin = round1(params.sMin);
  const sMax = round1(params.sMax);

  if (params.useSpanBounds) {
    if (sMax <= 0 && sMax <= sMin) return null;
    return {
      v: 1,
      m: 'u',
      ...(label ? { n: label } : {}),
      uMin: sMin,
      uMax: sMax,
      hw: 50,
    };
  }

  if (sMax <= 0) return null;
  return {
    v: 1,
    m: 'r',
    ...(label ? { n: label } : {}),
    wMax: sMax,
    hw: 50,
  };
}
