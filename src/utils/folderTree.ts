import { FolderColorId, FolderIconId, PresetFolder, SavedPreset } from '../types/poe2';

export const MAX_FOLDER_DEPTH = 4;

export const VALID_FOLDER_COLORS: ReadonlySet<FolderColorId> = new Set([
  'slate',
  'gold',
  'crimson',
  'emerald',
  'sapphire',
  'violet',
  'cyan',
  'amber',
]);

export const VALID_FOLDER_ICONS: ReadonlySet<FolderIconId> = new Set([
  'folder',
  'sword',
  'shield',
  'crown',
  'flame',
  'gem',
  'sparkles',
  'hammer',
  'coins',
  'skull',
  'star',
  'compass',
  'target',
  'zap',
  'scroll',
  'bookmark',
]);

export type FolderDropTarget =
  | { type: 'inside'; targetId: string }
  | { type: 'before'; targetId: string }
  | { type: 'after'; targetId: string }
  | { type: 'root-top' }
  | { type: 'root-bottom' };

export type PresetDropTarget =
  | { type: 'folder'; folderId: string | null }
  | { type: 'before'; targetPresetId: string }
  | { type: 'after'; targetPresetId: string };

export interface FlattenedFolderOption {
  folder: PresetFolder;
  depth: number; // 0 for root, 1 for child, ...
  displayLabel: string;
}

export interface FolderPresetCount {
  direct: number;
  nested: number;
  total: number;
}

function sanitizeColor(raw: unknown): FolderColorId {
  return typeof raw === 'string' && VALID_FOLDER_COLORS.has(raw as FolderColorId)
    ? (raw as FolderColorId)
    : 'slate';
}

function sanitizeIcon(raw: unknown): FolderIconId {
  return typeof raw === 'string' && VALID_FOLDER_ICONS.has(raw as FolderIconId)
    ? (raw as FolderIconId)
    : 'folder';
}

/**
 * Computes 1-based depth of a folder (1 = root, 2 = child, ..., MAX_FOLDER_DEPTH = 4).
 * Guards against cycles using a visited set.
 */
export function getFolderDepth(folderId: string, folders: PresetFolder[]): number {
  const byId = new Map(folders.map((f) => [f.id, f]));
  let depth = 0;
  let currentId: string | null = folderId;
  const visited = new Set<string>();

  while (currentId) {
    if (visited.has(currentId)) break;
    visited.add(currentId);
    const node = byId.get(currentId);
    if (!node) break;
    depth += 1;
    currentId = node.parentId;
  }
  return Math.max(1, depth);
}

/**
 * Computes the height of a folder's subtree (1 = leaf folder with no children,
 * 2 = has children, etc.). Guards against cycles.
 */
export function getSubtreeHeight(folderId: string, folders: PresetFolder[]): number {
  const childrenByParent = new Map<string, PresetFolder[]>();
  for (const f of folders) {
    if (f.parentId) {
      const list = childrenByParent.get(f.parentId) ?? [];
      list.push(f);
      childrenByParent.set(f.parentId, list);
    }
  }

  const visited = new Set<string>();
  const dfs = (id: string): number => {
    if (visited.has(id)) return 0;
    visited.add(id);
    const children = childrenByParent.get(id) ?? [];
    if (children.length === 0) return 1;
    let maxChild = 0;
    for (const child of children) {
      maxChild = Math.max(maxChild, dfs(child.id));
    }
    return 1 + maxChild;
  };

  return Math.max(1, dfs(folderId));
}

/**
 * Returns true if candidateDescendantId is strictly nested inside ancestorId.
 */
export function isFolderDescendant(
  candidateDescendantId: string,
  ancestorId: string,
  folders: PresetFolder[]
): boolean {
  const byId = new Map(folders.map((f) => [f.id, f]));
  let currentId: string | null = candidateDescendantId;
  const visited = new Set<string>();

  while (currentId) {
    if (visited.has(currentId)) return false;
    visited.add(currentId);
    const node = byId.get(currentId);
    if (!node) return false;
    if (node.parentId === ancestorId) return true;
    currentId = node.parentId;
  }
  return false;
}

/**
 * Returns all descendant folder IDs under folderId (not including folderId itself).
 */
export function getDescendantFolderIds(folderId: string, folders: PresetFolder[]): Set<string> {
  const result = new Set<string>();
  const queue: string[] = [folderId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const f of folders) {
      if (f.parentId === current && !result.has(f.id) && f.id !== folderId) {
        result.add(f.id);
        queue.push(f.id);
      }
    }
  }

  return result;
}

/**
 * Normalizes and migrates folders from localStorage or legacy .json backups:
 * - Fills missing parentId (null), order, icon ('folder'), color ('slate'), isExpanded (true)
 * - Repairs orphaned parentId references (missing parent -> root)
 * - Breaks any accidental cycles and enforces MAX_FOLDER_DEPTH
 * - Assigns clean contiguous order indices (0, 1, 2, ...) within each sibling group
 */
export function normalizeFolders(rawFolders: unknown): PresetFolder[] {
  if (!Array.isArray(rawFolders)) return [];

  const seenIds = new Set<string>();
  const preliminary: PresetFolder[] = [];

  rawFolders.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const raw = entry as Partial<PresetFolder>;
    if (typeof raw.id !== 'string' || !raw.id.trim()) return;
    if (seenIds.has(raw.id)) return;
    seenIds.add(raw.id);

    preliminary.push({
      id: raw.id,
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Untitled Folder',
      parentId: typeof raw.parentId === 'string' && raw.parentId.trim() ? raw.parentId : null,
      order: typeof raw.order === 'number' && Number.isFinite(raw.order) ? raw.order : idx,
      icon: sanitizeIcon(raw.icon),
      color: sanitizeColor(raw.color),
      isExpanded: typeof raw.isExpanded === 'boolean' ? raw.isExpanded : true,
      createdAt:
        typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : new Date().toISOString(),
    });
  });

  const byId = new Map(preliminary.map((f) => [f.id, f]));

  // Repair invalid/orphaned parentId and self-references
  for (const f of preliminary) {
    if (f.parentId && (!byId.has(f.parentId) || f.parentId === f.id)) {
      f.parentId = null;
    }
  }

  // Break cycles and enforce MAX_FOLDER_DEPTH
  for (const f of preliminary) {
    const chain: PresetFolder[] = [];
    const visited = new Set<string>();
    let curr: PresetFolder | undefined = f;
    while (curr) {
      if (visited.has(curr.id)) {
        // Cycle detected: detach current node to root
        curr.parentId = null;
        break;
      }
      visited.add(curr.id);
      chain.push(curr);
      curr = curr.parentId ? byId.get(curr.parentId) : undefined;
    }
    if (chain.length > MAX_FOLDER_DEPTH) {
      // Promote node to the deepest valid ancestor (depth 3 parent -> node becomes depth 4)
      const ancestorAtDepth3 = chain[chain.length - (MAX_FOLDER_DEPTH - 1)];
      f.parentId = ancestorAtDepth3 ? ancestorAtDepth3.id : null;
    }
  }

  return reindexSiblingOrders(preliminary);
}

/**
 * Re-assigns clean contiguous `order` (0, 1, 2, ...) within each sibling group while preserving relative order.
 */
export function reindexSiblingOrders(folders: PresetFolder[]): PresetFolder[] {
  const byParent = new Map<string, PresetFolder[]>();
  for (const f of folders) {
    const key = f.parentId ?? '__ROOT__';
    const group = byParent.get(key) ?? [];
    group.push(f);
    byParent.set(key, group);
  }

  const orderById = new Map<string, number>();
  for (const group of byParent.values()) {
    group.sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      return a.createdAt.localeCompare(b.createdAt);
    });
    group.forEach((f, idx) => orderById.set(f.id, idx));
  }

  return folders.map((f) => ({
    ...f,
    order: orderById.get(f.id) ?? 0,
  }));
}

/**
 * Returns direct child folders of parentId (or root folders when parentId === null), sorted by order.
 */
export function getChildFolders(
  parentId: string | null,
  folders: PresetFolder[]
): PresetFolder[] {
  return folders
    .filter((f) => f.parentId === parentId)
    .sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      return a.createdAt.localeCompare(b.createdAt);
    });
}

/**
 * Returns true if a new subfolder can be created directly inside parentId without exceeding MAX_FOLDER_DEPTH.
 */
export function canCreateSubfolder(parentId: string | null, folders: PresetFolder[]): boolean {
  if (parentId === null) return true;
  return getFolderDepth(parentId, folders) < MAX_FOLDER_DEPTH;
}

/**
 * Returns true if moving `sourceId` into `newParentId` is valid (no self-drop, no cycle, within MAX_FOLDER_DEPTH).
 */
export function canMoveFolderToParent(
  folders: PresetFolder[],
  sourceId: string,
  newParentId: string | null
): boolean {
  if (!folders.some((f) => f.id === sourceId)) return false;
  if (newParentId === sourceId) return false;
  if (newParentId !== null) {
    if (!folders.some((f) => f.id === newParentId)) return false;
    if (isFolderDescendant(newParentId, sourceId, folders)) return false;
  }

  const parentDepth = newParentId === null ? 0 : getFolderDepth(newParentId, folders);
  const subtreeHeight = getSubtreeHeight(sourceId, folders);
  return parentDepth + subtreeHeight <= MAX_FOLDER_DEPTH;
}

/**
 * Validates whether a specific folder drop operation is allowed.
 */
export function canDropFolder(
  folders: PresetFolder[],
  sourceId: string,
  target: FolderDropTarget
): boolean {
  const source = folders.find((f) => f.id === sourceId);
  if (!source) return false;

  if (target.type === 'root-top' || target.type === 'root-bottom') {
    return canMoveFolderToParent(folders, sourceId, null);
  }

  if (target.targetId === sourceId) return false;
  const targetFolder = folders.find((f) => f.id === target.targetId);
  if (!targetFolder) return false;

  if (target.type === 'inside') {
    return canMoveFolderToParent(folders, sourceId, targetFolder.id);
  }

  // 'before' or 'after' places sourceId as a sibling of targetFolder
  return canMoveFolderToParent(folders, sourceId, targetFolder.parentId);
}

/**
 * Moves or reorders a folder according to the drop target.
 * Auto-expands target folder when nesting inside.
 * Returns original array unchanged if drop is invalid.
 */
export function moveFolder(
  folders: PresetFolder[],
  sourceId: string,
  target: FolderDropTarget
): PresetFolder[] {
  if (!canDropFolder(folders, sourceId, target)) return folders;

  const source = folders.find((f) => f.id === sourceId);
  if (!source) return folders;

  let newParentId: string | null = null;
  let insertIndex = 0;

  if (target.type === 'root-top') {
    newParentId = null;
    insertIndex = 0;
  } else if (target.type === 'root-bottom') {
    newParentId = null;
    const rootSiblings = getChildFolders(null, folders).filter((f) => f.id !== sourceId);
    insertIndex = rootSiblings.length;
  } else if (target.type === 'inside') {
    newParentId = target.targetId;
    const destChildren = getChildFolders(newParentId, folders).filter((f) => f.id !== sourceId);
    insertIndex = destChildren.length;
  } else {
    const targetFolder = folders.find((f) => f.id === target.targetId)!;
    newParentId = targetFolder.parentId;
    const destSiblings = getChildFolders(newParentId, folders).filter((f) => f.id !== sourceId);
    const targetIdx = destSiblings.findIndex((f) => f.id === target.targetId);
    insertIndex = target.type === 'before' ? Math.max(0, targetIdx) : targetIdx + 1;
  }

  const destSiblings = getChildFolders(newParentId, folders).filter((f) => f.id !== sourceId);
  const reorderedDestIds = destSiblings.map((f) => f.id);
  reorderedDestIds.splice(insertIndex, 0, sourceId);

  const destOrderMap = new Map<string, number>();
  reorderedDestIds.forEach((id, idx) => destOrderMap.set(id, idx));

  const updated = folders.map((f) => {
    if (f.id === sourceId) {
      return {
        ...f,
        parentId: newParentId,
        order: destOrderMap.get(f.id) ?? 0,
      };
    }
    if (target.type === 'inside' && f.id === target.targetId) {
      return {
        ...f,
        isExpanded: true,
      };
    }
    if (destOrderMap.has(f.id)) {
      return {
        ...f,
        order: destOrderMap.get(f.id)!,
      };
    }
    return f;
  });

  return reindexSiblingOrders(updated);
}

/**
 * Computes direct, nested, and total preset counts for every folder.
 */
export function getFolderPresetCounts(
  folders: PresetFolder[],
  presets: SavedPreset[]
): Map<string, FolderPresetCount> {
  const directMap = new Map<string, number>();
  for (const f of folders) directMap.set(f.id, 0);
  for (const p of presets) {
    if (p.folderId && directMap.has(p.folderId)) {
      directMap.set(p.folderId, (directMap.get(p.folderId) ?? 0) + 1);
    }
  }

  const childrenMap = new Map<string, string[]>();
  for (const f of folders) {
    if (f.parentId) {
      const list = childrenMap.get(f.parentId) ?? [];
      list.push(f.id);
      childrenMap.set(f.parentId, list);
    }
  }

  const counts = new Map<string, FolderPresetCount>();
  const compute = (id: string, visited = new Set<string>()): number => {
    const existing = counts.get(id);
    if (existing) return existing.total;
    if (visited.has(id)) return 0;
    visited.add(id);

    const direct = directMap.get(id) ?? 0;
    let nested = 0;
    for (const childId of childrenMap.get(id) ?? []) {
      nested += compute(childId, visited);
    }
    const total = direct + nested;
    counts.set(id, { direct, nested, total });
    return total;
  };

  for (const f of folders) {
    compute(f.id);
  }

  return counts;
}

/**
 * Flattens the folder tree in pre-order DFS for indented <select> menus.
 */
export function flattenFoldersForSelect(folders: PresetFolder[]): FlattenedFolderOption[] {
  const result: FlattenedFolderOption[] = [];
  const visited = new Set<string>();

  const walk = (parentId: string | null, depth: number) => {
    const children = getChildFolders(parentId, folders);
    for (const folder of children) {
      if (visited.has(folder.id)) continue;
      visited.add(folder.id);
      const prefix = depth === 0 ? '' : `${'\u00A0\u00A0'.repeat(depth)}↳ `;
      result.push({
        folder,
        depth,
        displayLabel: `${prefix}${folder.name}`,
      });
      walk(folder.id, depth + 1);
    }
  };

  walk(null, 0);
  return result;
}

/**
 * Returns presets belonging to a specific folder (or unfiled when folderId === null),
 * sorted stably by `order` then original array index.
 */
export function getPresetsInFolder(
  folderId: string | null,
  presets: SavedPreset[],
  folders: PresetFolder[]
): SavedPreset[] {
  const validFolderIds = new Set(folders.map((f) => f.id));
  const indexed = presets
    .map((preset, idx) => ({ preset, idx }))
    .filter(({ preset }) => {
      if (folderId === null) {
        return !preset.folderId || !validFolderIds.has(preset.folderId);
      }
      return preset.folderId === folderId;
    });

  indexed.sort((a, b) => {
    const orderA =
      typeof a.preset.order === 'number' && Number.isFinite(a.preset.order)
        ? a.preset.order
        : a.idx;
    const orderB =
      typeof b.preset.order === 'number' && Number.isFinite(b.preset.order)
        ? b.preset.order
        : b.idx;
    if (orderA !== orderB) return orderA - orderB;
    return a.idx - b.idx;
  });

  return indexed.map((item) => item.preset);
}

/**
 * Moves/reorders a preset either into a target folder (appended at top/bottom) or before/after another preset.
 * Assigns clean contiguous `order` indices within the affected folder(s).
 */
export function movePreset(
  presets: SavedPreset[],
  folders: PresetFolder[],
  sourcePresetId: string,
  target: PresetDropTarget
): SavedPreset[] {
  const source = presets.find((p) => p.id === sourcePresetId);
  if (!source) return presets;

  let destFolderId: string | null = null;
  let insertIndex = 0;

  if (target.type === 'folder') {
    destFolderId = target.folderId;
    const destList = getPresetsInFolder(destFolderId, presets, folders).filter(
      (p) => p.id !== sourcePresetId
    );
    // Append to end of destination folder (or keep relative position at end)
    insertIndex = destList.length;
  } else {
    if (target.targetPresetId === sourcePresetId) return presets;
    const targetPreset = presets.find((p) => p.id === target.targetPresetId);
    if (!targetPreset) return presets;
    const validFolderIds = new Set(folders.map((f) => f.id));
    destFolderId =
      targetPreset.folderId && validFolderIds.has(targetPreset.folderId)
        ? targetPreset.folderId
        : null;
    const destList = getPresetsInFolder(destFolderId, presets, folders).filter(
      (p) => p.id !== sourcePresetId
    );
    const targetIdx = destList.findIndex((p) => p.id === target.targetPresetId);
    insertIndex = target.type === 'before' ? Math.max(0, targetIdx) : targetIdx + 1;
  }

  const destList = getPresetsInFolder(destFolderId, presets, folders).filter(
    (p) => p.id !== sourcePresetId
  );
  const reorderedIds = destList.map((p) => p.id);
  reorderedIds.splice(insertIndex, 0, sourcePresetId);

  const destOrderMap = new Map<string, number>();
  reorderedIds.forEach((id, idx) => destOrderMap.set(id, idx));

  const validFolderIds = new Set(folders.map((f) => f.id));
  const oldFolderId =
    source.folderId && validFolderIds.has(source.folderId) ? source.folderId : null;
  const oldOrderMap = new Map<string, number>();
  if (oldFolderId !== destFolderId) {
    const oldList = getPresetsInFolder(oldFolderId, presets, folders).filter(
      (p) => p.id !== sourcePresetId
    );
    oldList.forEach((p, idx) => oldOrderMap.set(p.id, idx));
  }

  return presets.map((p) => {
    if (p.id === sourcePresetId) {
      return {
        ...p,
        folderId: destFolderId,
        order: destOrderMap.get(p.id) ?? 0,
      };
    }
    if (destOrderMap.has(p.id)) {
      return {
        ...p,
        order: destOrderMap.get(p.id)!,
      };
    }
    if (oldOrderMap.has(p.id)) {
      return {
        ...p,
        order: oldOrderMap.get(p.id)!,
      };
    }
    return p;
  });
}

/**
 * Deletes a folder with either:
 * - 'move-to-parent': moves direct subfolders & direct presets up to deletedFolder.parentId (or root/unfiled)
 * - 'delete-all': removes folder, all descendant subfolders, and all presets inside them
 */
export function deleteFolderWithStrategy(
  folders: PresetFolder[],
  presets: SavedPreset[],
  folderId: string,
  strategy: 'move-to-parent' | 'delete-all'
): { folders: PresetFolder[]; presets: SavedPreset[] } {
  const target = folders.find((f) => f.id === folderId);
  if (!target) return { folders, presets };

  if (strategy === 'delete-all') {
    const descendants = getDescendantFolderIds(folderId, folders);
    const removedIds = new Set<string>([folderId, ...descendants]);
    const nextFolders = reindexSiblingOrders(folders.filter((f) => !removedIds.has(f.id)));
    const nextPresets = presets.filter((p) => !p.folderId || !removedIds.has(p.folderId));
    return { folders: nextFolders, presets: nextPresets };
  }

  // 'move-to-parent'
  const fallbackParentId = target.parentId;
  const parentSiblingsCount = getChildFolders(fallbackParentId, folders).filter(
    (f) => f.id !== folderId
  ).length;
  const promotedChildren = getChildFolders(folderId, folders);
  const promotedOrderMap = new Map<string, number>();
  promotedChildren.forEach((child, idx) => {
    promotedOrderMap.set(child.id, parentSiblingsCount + idx);
  });

  const nextFolders = reindexSiblingOrders(
    folders
      .filter((f) => f.id !== folderId)
      .map((f) =>
        f.parentId === folderId
          ? {
              ...f,
              parentId: fallbackParentId,
              order: promotedOrderMap.get(f.id) ?? f.order,
            }
          : f
      )
  );

  const nextPresets = presets.map((p) =>
    p.folderId === folderId
      ? {
          ...p,
          folderId: fallbackParentId,
        }
      : p
  );

  return { folders: nextFolders, presets: nextPresets };
}

/**
 * Expands all ancestor folders of a target folder so newly saved/moved items are immediately visible.
 */
export function expandFolderAndAncestors(
  folders: PresetFolder[],
  targetFolderId: string
): PresetFolder[] {
  const toExpand = new Set<string>();
  const byId = new Map(folders.map((f) => [f.id, f]));
  let currId: string | null = targetFolderId;
  while (currId && !toExpand.has(currId)) {
    toExpand.add(currId);
    currId = byId.get(currId)?.parentId ?? null;
  }
  return folders.map((f) => (toExpand.has(f.id) ? { ...f, isExpanded: true } : f));
}

/**
 * Computes a smart incremented name for duplicating a preset into a target folder:
 * - Strips any trailing number (e.g. "Boots 1" -> "Boots")
 * - Picks the lowest unused positive integer ("Boots 1", "Boots 2", "Boots 3", ...)
 *   that doesn't collide with existing presets in `targetFolderId` (or the source name).
 */
export function suggestDuplicatePresetName(
  sourceName: string,
  targetFolderId: string | null,
  presets: SavedPreset[],
  folders: PresetFolder[]
): string {
  const trimmed = sourceName.trim() || 'Preset';
  const stripped = trimmed.replace(/\s+\d+$/, '').trim();
  const baseName = stripped || trimmed;

  const existingInFolder = getPresetsInFolder(targetFolderId, presets, folders);
  const takenNames = new Set<string>(
    existingInFolder.map((p) => p.name.trim().toLowerCase())
  );
  takenNames.add(trimmed.toLowerCase());

  let n = 1;
  while (takenNames.has(`${baseName} ${n}`.toLowerCase())) {
    n += 1;
  }
  return `${baseName} ${n}`;
}

/**
 * Deep-clones a saved preset with a new unique ID, new name, and target folder.
 * - If kept in the same folder as the original, places the clone right after the original.
 * - If moved to a different folder, appends cleanly to that folder.
 * Reindexes `order` contiguously in the destination folder.
 */
export function duplicatePresetInList(
  presets: SavedPreset[],
  folders: PresetFolder[],
  sourcePresetId: string,
  newName: string,
  targetFolderId: string | null,
  newId?: string
): { presets: SavedPreset[]; duplicated: SavedPreset | null } {
  const source = presets.find((p) => p.id === sourcePresetId);
  if (!source) {
    return { presets, duplicated: null };
  }

  const validFolderIds = new Set(folders.map((f) => f.id));
  const normalizedSourceFolderId =
    source.folderId && validFolderIds.has(source.folderId) ? source.folderId : null;
  const normalizedTargetFolderId =
    targetFolderId && validFolderIds.has(targetFolderId) ? targetFolderId : null;

  const cleanName = newName.trim() || suggestDuplicatePresetName(
    source.name,
    normalizedTargetFolderId,
    presets,
    folders
  );
  const now = new Date().toISOString();
  const cloneId =
    newId ?? `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const { pinnedItem: _omitPinned, ...sourceWithoutPinned } = source;
  const duplicated: SavedPreset = {
    ...sourceWithoutPinned,
    id: cloneId,
    name: cleanName,
    note: typeof source.note === 'string' ? source.note : '',
    folderId: normalizedTargetFolderId,
    order: 0,
    createdAt: now,
    updatedAt: now,
    selectedMods: source.selectedMods.map((m) => ({ ...m })),
    ...(source.countGroupMins ? { countGroupMins: { ...source.countGroupMins } } : {}),
    ...(source.holisticTarget ? { holisticTarget: { ...source.holisticTarget } } : {}),
    threshold: { ...source.threshold },
    filters: { ...source.filters },
  };

  const destPresets = getPresetsInFolder(normalizedTargetFolderId, presets, folders);
  const destIds = destPresets.map((p) => p.id);

  if (normalizedTargetFolderId === normalizedSourceFolderId) {
    const sourceIdx = destIds.indexOf(source.id);
    if (sourceIdx >= 0) {
      destIds.splice(sourceIdx + 1, 0, duplicated.id);
    } else {
      destIds.push(duplicated.id);
    }
  } else {
    destIds.push(duplicated.id);
  }

  const orderMap = new Map<string, number>();
  destIds.forEach((id, idx) => orderMap.set(id, idx));

  const updatedExisting = presets.map((p) =>
    orderMap.has(p.id) ? { ...p, order: orderMap.get(p.id)! } : p
  );
  duplicated.order = orderMap.get(duplicated.id) ?? destIds.length - 1;

  // Insert in array near source or at end while order governs display order
  const sourceArrayIdx = updatedExisting.findIndex((p) => p.id === source.id);
  const nextPresets = [...updatedExisting];
  if (normalizedTargetFolderId === normalizedSourceFolderId && sourceArrayIdx >= 0) {
    nextPresets.splice(sourceArrayIdx + 1, 0, duplicated);
  } else {
    nextPresets.push(duplicated);
  }

  return { presets: nextPresets, duplicated };
}

export interface ExportedFolderSubtree {
  rootFolder: PresetFolder;
  folders: PresetFolder[];
  presets: SavedPreset[];
}

/**
 * Extracts a single folder along with all of its descendant subfolders and presets
 * as a clean standalone subtree suitable for exporting to a `.json` file.
 * The exported root folder has `parentId: null` and `order: 0`, while all nested
 * subfolder hierarchies and preset orderings inside it are preserved.
 */
export function extractFolderSubtreeForExport(
  folderId: string,
  folders: PresetFolder[],
  presets: SavedPreset[]
): ExportedFolderSubtree | null {
  const rootFolder = folders.find((f) => f.id === folderId);
  if (!rootFolder) return null;

  const descendants = getDescendantFolderIds(folderId, folders);
  const includedIds = new Set<string>([folderId, ...descendants]);

  const exportedFolders = reindexSiblingOrders(
    folders
      .filter((f) => includedIds.has(f.id))
      .map((f) =>
        f.id === folderId
          ? {
              ...f,
              parentId: null,
              order: 0,
            }
          : { ...f }
      )
  );

  const exportedPresets = presets
    .filter((p) => Boolean(p.folderId && includedIds.has(p.folderId)))
    .map((p) => ({
      ...p,
      note: typeof p.note === 'string' ? p.note : '',
      selectedMods: p.selectedMods.map((m) => ({ ...m })),
      ...(p.countGroupMins ? { countGroupMins: { ...p.countGroupMins } } : {}),
      ...(p.holisticTarget ? { holisticTarget: { ...p.holisticTarget } } : {}),
      ...(p.pinnedItem ? { pinnedItem: { ...p.pinnedItem } } : {}),
      threshold: { ...p.threshold },
      filters: { ...p.filters },
    }));

  const normalizedRoot = exportedFolders.find((f) => f.id === folderId) ?? {
    ...rootFolder,
    parentId: null,
    order: 0,
  };

  return {
    rootFolder: normalizedRoot,
    folders: exportedFolders,
    presets: exportedPresets,
  };
}

