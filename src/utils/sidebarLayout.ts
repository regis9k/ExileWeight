export type PresetsSidebarViewMode = 'compact' | 'detailed';

export const SIDEBAR_WIDTH_STORAGE_KEY = 'exileweight_sidebar_width_v1';
export const SIDEBAR_VIEW_MODE_STORAGE_KEY = 'exileweight_sidebar_view_v1';

export const DEFAULT_PRESETS_SIDEBAR_WIDTH = 240;
export const MIN_PRESETS_SIDEBAR_WIDTH = 200;
export const MAX_PRESETS_SIDEBAR_WIDTH_CAP = 720;
export const MAX_PRESETS_SIDEBAR_VIEWPORT_RATIO = 0.55;

export const COMPACT_GRID_MIN_TILE_PX = 150;
export const DETAILED_GRID_MIN_TILE_PX = 210;

/**
 * Computes the maximum allowed width for the Saved Presets sidebar given the current viewport width.
 */
export function getMaxPresetsSidebarWidth(viewportWidth?: number): number {
  if (typeof viewportWidth === 'number' && Number.isFinite(viewportWidth) && viewportWidth > 0) {
    return Math.max(
      MIN_PRESETS_SIDEBAR_WIDTH,
      Math.floor(Math.min(MAX_PRESETS_SIDEBAR_WIDTH_CAP, viewportWidth * MAX_PRESETS_SIDEBAR_VIEWPORT_RATIO))
    );
  }
  return MAX_PRESETS_SIDEBAR_WIDTH_CAP;
}

/**
 * Clamps a candidate sidebar width cleanly into `[200, min(720, viewportWidth * 0.55)]`.
 */
export function clampPresetsSidebarWidth(rawWidth: number, viewportWidth?: number): number {
  const maxWidth = getMaxPresetsSidebarWidth(viewportWidth);
  if (!Number.isFinite(rawWidth)) {
    return Math.min(maxWidth, DEFAULT_PRESETS_SIDEBAR_WIDTH);
  }
  return Math.round(Math.max(MIN_PRESETS_SIDEBAR_WIDTH, Math.min(maxWidth, rawWidth)));
}

/**
 * Normalizes persisted view mode strings, defaulting to `'compact'`.
 */
export function normalizePresetsSidebarViewMode(raw: unknown): PresetsSidebarViewMode {
  return raw === 'detailed' ? 'detailed' : 'compact';
}

function getDefaultStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return null;
}

export function loadPresetsSidebarWidth(
  viewportWidth?: number,
  storage?: Pick<Storage, 'getItem'> | null
): number {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) {
    return clampPresetsSidebarWidth(DEFAULT_PRESETS_SIDEBAR_WIDTH, viewportWidth);
  }
  try {
    const raw = store.getItem(SIDEBAR_WIDTH_STORAGE_KEY);
    if (raw === null || raw.trim() === '') {
      return clampPresetsSidebarWidth(DEFAULT_PRESETS_SIDEBAR_WIDTH, viewportWidth);
    }
    const parsed = Number(raw);
    return clampPresetsSidebarWidth(parsed, viewportWidth);
  } catch {
    return clampPresetsSidebarWidth(DEFAULT_PRESETS_SIDEBAR_WIDTH, viewportWidth);
  }
}

export function savePresetsSidebarWidth(
  width: number,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return;
  try {
    const clamped = clampPresetsSidebarWidth(width);
    store.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(clamped));
  } catch {
    // Ignore quota/privacy storage errors
  }
}

export function loadPresetsSidebarViewMode(
  storage?: Pick<Storage, 'getItem'> | null
): PresetsSidebarViewMode {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return 'compact';
  try {
    return normalizePresetsSidebarViewMode(store.getItem(SIDEBAR_VIEW_MODE_STORAGE_KEY));
  } catch {
    return 'compact';
  }
}

export function savePresetsSidebarViewMode(
  mode: PresetsSidebarViewMode,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return;
  try {
    store.setItem(SIDEBAR_VIEW_MODE_STORAGE_KEY, normalizePresetsSidebarViewMode(mode));
  } catch {
    // Ignore quota/privacy storage errors
  }
}
