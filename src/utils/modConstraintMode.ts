import { CountGroupMins, ModConstraintMode, SelectedModConfig } from '../types/poe2';

export const MAX_COUNT_GROUPS = 6;

export interface NormalizedConstraintState {
  mode: ModConstraintMode;
  countGroup?: number;
}

export interface ActiveCountGroupInfo {
  group: number;
  memberCount: number;
  effectiveMin: number;
  rawMin: number;
}

export interface CountGroupStyleTokens {
  label: string;
  buttonActiveClass: string;
  minInputBorderClass: string;
  minInputTextClass: string;
  minSignClass: string;
  pillClass: string;
  badgeTextClass: string;
  rowAccentClass: string;
}

export const COUNT_GROUP_STYLES: Record<number, CountGroupStyleTokens> = {
  1: {
    label: 'COUNT 1',
    buttonActiveClass:
      'bg-[#10b981]/20 border-[#10b981] text-[#6ee7b7] hover:bg-[#10b981]/30 font-semibold',
    minInputBorderClass: 'border-[#10b981]/60 focus:border-[#34d399]',
    minInputTextClass: 'text-[#6ee7b7] placeholder:text-[#447c67]',
    minSignClass: 'text-[#34d399]',
    pillClass: 'bg-[#0d241c] border-[#10b981]/60 text-[#6ee7b7]',
    badgeTextClass: 'text-[#34d399]',
    rowAccentClass: 'border-[#10b981]/50 bg-[#10b981]/[0.06]',
  },
  2: {
    label: 'COUNT 2',
    buttonActiveClass:
      'bg-[#0ea5e9]/20 border-[#0ea5e9] text-[#7dd3fc] hover:bg-[#0ea5e9]/30 font-semibold',
    minInputBorderClass: 'border-[#0ea5e9]/60 focus:border-[#38bdf8]',
    minInputTextClass: 'text-[#7dd3fc] placeholder:text-[#45728c]',
    minSignClass: 'text-[#38bdf8]',
    pillClass: 'bg-[#0c1f2b] border-[#0ea5e9]/60 text-[#7dd3fc]',
    badgeTextClass: 'text-[#38bdf8]',
    rowAccentClass: 'border-[#0ea5e9]/50 bg-[#0ea5e9]/[0.06]',
  },
  3: {
    label: 'COUNT 3',
    buttonActiveClass:
      'bg-[#8b5cf6]/20 border-[#8b5cf6] text-[#c4b5fd] hover:bg-[#8b5cf6]/30 font-semibold',
    minInputBorderClass: 'border-[#8b5cf6]/60 focus:border-[#a78bfa]',
    minInputTextClass: 'text-[#c4b5fd] placeholder:text-[#66598f]',
    minSignClass: 'text-[#a78bfa]',
    pillClass: 'bg-[#1a132c] border-[#8b5cf6]/60 text-[#c4b5fd]',
    badgeTextClass: 'text-[#a78bfa]',
    rowAccentClass: 'border-[#8b5cf6]/50 bg-[#8b5cf6]/[0.06]',
  },
  4: {
    label: 'COUNT 4',
    buttonActiveClass:
      'bg-[#d946ef]/20 border-[#d946ef] text-[#f0abfc] hover:bg-[#d946ef]/30 font-semibold',
    minInputBorderClass: 'border-[#d946ef]/60 focus:border-[#e879f9]',
    minInputTextClass: 'text-[#f0abfc] placeholder:text-[#84538d]',
    minSignClass: 'text-[#e879f9]',
    pillClass: 'bg-[#26112b] border-[#d946ef]/60 text-[#f0abfc]',
    badgeTextClass: 'text-[#e879f9]',
    rowAccentClass: 'border-[#d946ef]/50 bg-[#d946ef]/[0.06]',
  },
  5: {
    label: 'COUNT 5',
    buttonActiveClass:
      'bg-[#06b6d4]/20 border-[#06b6d4] text-[#67e8f9] hover:bg-[#06b6d4]/30 font-semibold',
    minInputBorderClass: 'border-[#06b6d4]/60 focus:border-[#22d3ee]',
    minInputTextClass: 'text-[#67e8f9] placeholder:text-[#417884]',
    minSignClass: 'text-[#22d3ee]',
    pillClass: 'bg-[#0c2329] border-[#06b6d4]/60 text-[#67e8f9]',
    badgeTextClass: 'text-[#22d3ee]',
    rowAccentClass: 'border-[#06b6d4]/50 bg-[#06b6d4]/[0.06]',
  },
  6: {
    label: 'COUNT 6',
    buttonActiveClass:
      'bg-[#f97316]/20 border-[#f97316] text-[#fdba74] hover:bg-[#f97316]/30 font-semibold',
    minInputBorderClass: 'border-[#f97316]/60 focus:border-[#fb923c]',
    minInputTextClass: 'text-[#fdba74] placeholder:text-[#8a6042]',
    minSignClass: 'text-[#fb923c]',
    pillClass: 'bg-[#2a180d] border-[#f97316]/60 text-[#fdba74]',
    badgeTextClass: 'text-[#fb923c]',
    rowAccentClass: 'border-[#f97316]/50 bg-[#f97316]/[0.06]',
  },
};

export function getCountGroupStyle(group: number = 1): CountGroupStyleTokens {
  const clamped = Math.max(1, Math.min(MAX_COUNT_GROUPS, Math.round(group || 1)));
  return COUNT_GROUP_STYLES[clamped] ?? COUNT_GROUP_STYLES[1];
}

/**
 * Safely resolves the effective constraint mode & count group from a SelectedModConfig or saved preset entry,
 * cleanly migrating legacy `{ required: true }` items to `{ mode: 'req' }`.
 */
export function resolveModConstraintMode(
  sel?: Pick<SelectedModConfig, 'mode' | 'countGroup' | 'required'> | null
): NormalizedConstraintState {
  if (!sel) return { mode: 'weighted' };
  if (sel.mode === 'req') return { mode: 'req' };
  if (sel.mode === 'not') return { mode: 'not' };
  if (sel.mode === 'weighted') return { mode: 'weighted' };
  if (sel.mode === 'count') {
    const rawGroup =
      typeof sel.countGroup === 'number' && Number.isFinite(sel.countGroup)
        ? Math.round(sel.countGroup)
        : 1;
    const clampedGroup = Math.max(1, Math.min(MAX_COUNT_GROUPS, rawGroup));
    return { mode: 'count', countGroup: clampedGroup };
  }
  if (sel.required) return { mode: 'req' };
  return { mode: 'weighted' };
}

/**
 * Computes the dynamic list of available COUNT group numbers (1..6) for a given target mod `M`,
 * preventing orphan empty COUNT groups:
 *   occupiedByOthers = unique COUNT groups held by all OTHER selected mods
 *   nextNewGroup     = lowest integer 1..6 not in occupiedByOthers
 *   availableGroups  = sorted(unique([...occupiedByOthers, nextNewGroup]))
 */
export function getAvailableCountGroupsForMod(
  selectedMods: Array<Pick<SelectedModConfig, 'modId' | 'mode' | 'countGroup' | 'required'>>,
  targetModId: string
): number[] {
  const occupiedByOthers = new Set<number>();
  for (const sel of selectedMods) {
    if (sel.modId === targetModId) continue;
    const resolved = resolveModConstraintMode(sel);
    if (resolved.mode === 'count' && resolved.countGroup !== undefined) {
      occupiedByOthers.add(resolved.countGroup);
    }
  }

  let nextNewGroup: number | null = null;
  for (let g = 1; g <= MAX_COUNT_GROUPS; g += 1) {
    if (!occupiedByOthers.has(g)) {
      nextNewGroup = g;
      break;
    }
  }

  const combined = new Set<number>(occupiedByOthers);
  if (nextNewGroup !== null) {
    combined.add(nextNewGroup);
  }
  return Array.from(combined).sort((a, b) => a - b);
}

/**
 * Cycles a selected mod's constraint mode cleanly without creating orphan empty COUNT groups:
 *   weighted -> req -> not -> count <availableGroups...> -> weighted
 */
export function getNextModConstraintState(
  selectedMods: Array<Pick<SelectedModConfig, 'modId' | 'mode' | 'countGroup' | 'required'>>,
  targetModId: string
): NormalizedConstraintState {
  const target = selectedMods.find((m) => m.modId === targetModId);
  const current = resolveModConstraintMode(target);
  const availableGroups = getAvailableCountGroupsForMod(selectedMods, targetModId);

  if (current.mode === 'weighted') {
    return { mode: 'req' };
  }
  if (current.mode === 'req') {
    return { mode: 'not' };
  }
  if (current.mode === 'not') {
    if (availableGroups.length > 0) {
      return { mode: 'count', countGroup: availableGroups[0] };
    }
    return { mode: 'weighted' };
  }

  // Currently in `count` mode
  const currGroup = current.countGroup ?? 1;
  const idx = availableGroups.indexOf(currGroup);
  if (idx >= 0) {
    if (idx + 1 < availableGroups.length) {
      return { mode: 'count', countGroup: availableGroups[idx + 1] };
    }
    return { mode: 'weighted' };
  }

  // Fallback if current group is somehow not in availableGroups: advance to next strictly higher group or wrap
  const nextHigher = availableGroups.find((g) => g > currGroup);
  if (nextHigher !== undefined) {
    return { mode: 'count', countGroup: nextHigher };
  }
  return { mode: 'weighted' };
}

/**
 * Sanitizes a raw `countGroupMins` record into clean `{ [1..6]: positiveInt }`.
 */
export function normalizeCountGroupMins(raw?: unknown): CountGroupMins {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: CountGroupMins = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const groupNum = Number(k);
    const minVal = typeof v === 'number' ? v : Number(v);
    if (
      Number.isInteger(groupNum) &&
      groupNum >= 1 &&
      groupNum <= MAX_COUNT_GROUPS &&
      Number.isFinite(minVal) &&
      minVal >= 1
    ) {
      out[groupNum] = Math.floor(minVal);
    }
  }
  return out;
}

/**
 * Computes sorted active COUNT groups (only groups with >= 1 member) and auto-clamps each group's Min
 * into `[1, memberCount]`.
 */
export function getActiveCountGroups(
  items: Array<{ mode?: ModConstraintMode; countGroup?: number; required?: boolean }>,
  countGroupMins: CountGroupMins
): ActiveCountGroupInfo[] {
  const counts = new Map<number, number>();
  for (const item of items) {
    const resolved = resolveModConstraintMode(item);
    if (resolved.mode === 'count' && resolved.countGroup !== undefined) {
      counts.set(resolved.countGroup, (counts.get(resolved.countGroup) ?? 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([group, memberCount]) => {
      const rawMin =
        typeof countGroupMins[group] === 'number' && Number.isFinite(countGroupMins[group])
          ? Math.floor(countGroupMins[group])
          : 1;
      const effectiveMin = Math.max(1, Math.min(memberCount, rawMin));
      return {
        group,
        memberCount,
        effectiveMin,
        rawMin,
      };
    });
}

export function getModeButtonLabel(mode: ModConstraintMode, countGroup?: number): string {
  if (mode === 'not') return 'NOT';
  if (mode === 'count') return `COUNT ${countGroup ?? 1}`;
  return 'REQ';
}
