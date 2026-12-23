/**
 * Locale-safe numeric input helpers supporting both `.` and `,` decimal separators
 * (e.g., `0,5`, `1,25`, `-0,5`, `12.5`) without causing cursor jumps or `NaN` leaks.
 */

/**
 * Normalizes a raw user-typed numeric string for parsing:
 * - trims outer whitespace
 * - replaces decimal commas `,` with `.` (preserving clean decimal semantics)
 */
export function normalizeDecimalString(raw: string): string {
  return raw.trim().replace(/,/g, '.');
}

/**
 * Parses a locale-formatted decimal string (`"0,5"` -> `0.5`, `"1.25"` -> `1.25`, `""` -> `null`).
 * Returns `null` for empty, partial non-numeric, or non-finite values.
 */
export function parseLocaleDecimal(raw: string | number | null | undefined): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw !== 'string') return null;
  const normalized = normalizeDecimalString(raw);
  if (
    normalized === '' ||
    normalized === '-' ||
    normalized === '+' ||
    normalized === '.' ||
    normalized === '-.'
  ) {
    return null;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Parses a strictly positive finite decimal (`> 0`). Returns `null` if invalid or `<= 0`.
 */
export function parsePositiveLocaleDecimal(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = parseLocaleDecimal(raw);
  if (n === null || !Number.isFinite(n) || n <= 0) return null;
  return n;
}

/**
 * Parses a non-negative finite decimal (`>= 0`). Returns `null` if invalid or `< 0`.
 */
export function parseNonNegativeLocaleDecimal(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = parseLocaleDecimal(raw);
  if (n === null || !Number.isFinite(n) || n < 0) return null;
  return n;
}

/**
 * Strictly parses an exact integer string within `[minBound, maxBound]`.
 * Rejects decimals, negative signs when minBound >= 0, or out-of-range integers by returning `null`.
 */
export function parseBoundedInt(
  raw: string | undefined,
  minBound: number,
  maxBound: number
): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^-?\d+$/.test(trimmed)) return null;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed) || parsed < minBound || parsed > maxBound) return null;
  return parsed;
}

/**
 * Validates Sockets Min / Max inputs (`0..6`).
 * Detects `min > max` conflict and returns a safe Trade-API-valid `{ min?, max? }`
 * (omitting an impossible `max < min` rather than emitting an always-empty query).
 */
export function resolveSafeSocketRange(
  minRaw: string | undefined,
  maxRaw: string | undefined
): {
  min?: number;
  max?: number;
  hasConflict: boolean;
} {
  const minVal = parseBoundedInt(minRaw, 0, 6);
  const maxVal = parseBoundedInt(maxRaw, 0, 6);
  if (minVal !== null && maxVal !== null && minVal > maxVal) {
    return {
      min: minVal,
      max: undefined,
      hasConflict: true,
    };
  }
  return {
    min: minVal ?? undefined,
    max: maxVal ?? undefined,
    hasConflict: false,
  };
}

/**
 * Validates Modifiers Min / Max inputs (`0..12`).
 * Detects `min > max` conflict and returns a safe Trade-API-valid `{ min?, max? }`
 * (omitting an impossible `max < min` rather than emitting an always-empty query).
 */
export function resolveSafeModifiersRange(
  minRaw: string | undefined,
  maxRaw: string | undefined
): {
  min?: number;
  max?: number;
  hasConflict: boolean;
} {
  const minVal = parseBoundedInt(minRaw, 0, 12);
  const maxVal = parseBoundedInt(maxRaw, 0, 12);
  if (minVal !== null && maxVal !== null && minVal > maxVal) {
    return {
      min: minVal,
      max: undefined,
      hasConflict: true,
    };
  }
  return {
    min: minVal ?? undefined,
    max: maxVal ?? undefined,
    hasConflict: false,
  };
}

/**
 * Validates PoE 2 Waystone Tier Min / Max inputs (`1..16`).
 * Detects `min > max` conflict and omits impossible `max < min` from Trade payloads.
 */
export function resolveSafeWaystoneTierRange(
  minRaw: string | undefined,
  maxRaw: string | undefined
): {
  min?: number;
  max?: number;
  hasConflict: boolean;
} {
  const minVal = parseBoundedInt(minRaw, 1, 16);
  const maxVal = parseBoundedInt(maxRaw, 1, 16);
  if (minVal !== null && maxVal !== null && minVal > maxVal) {
    return {
      min: minVal,
      max: undefined,
      hasConflict: true,
    };
  }
  return {
    min: minVal ?? undefined,
    max: maxVal ?? undefined,
    hasConflict: false,
  };
}


