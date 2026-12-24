import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpToLine,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FolderPlus,
  GripVertical,
  LayoutGrid,
  LayoutList,
  PanelLeftClose,
  Pencil,
  Pin,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import {
  FolderColorId,
  FolderIconId,
  ItemCategoryMeta,
  PresetFolder,
  SavedPreset,
} from '../types/poe2';
import {
  canCreateSubfolder,
  canDropFolder,
  FolderDropTarget,
  getChildFolders,
  getDescendantFolderIds,
  getFolderPresetCounts,
  getPresetsInFolder,
  PresetDropTarget,
} from '../utils/folderTree';
import { getFolderColorTheme, getFolderIconComponent } from '../utils/folderTheme';
import { PinnedItemEvaluation, isPresetPinnable } from '../utils/equippedEvaluator';
import { formatDefenseBasesSummary } from '../utils/metaPresetEngine';
import { replaceTradeUrlLeague } from '../utils/tradeUrlBuilder';
import {
  COMPACT_GRID_MIN_TILE_PX,
  DEFAULT_PRESETS_SIDEBAR_WIDTH,
  DETAILED_GRID_MIN_TILE_PX,
  PresetsSidebarViewMode,
  clampPresetsSidebarWidth,
  loadPresetsSidebarViewMode,
  loadPresetsSidebarWidth,
  savePresetsSidebarViewMode,
  savePresetsSidebarWidth,
} from '../utils/sidebarLayout';
import { FolderCustomizeModal } from './FolderCustomizeModal';
import { DeleteFolderModal } from './DeleteFolderModal';
import { DuplicatePresetModal } from './DuplicatePresetModal';

const DND_MIME = 'application/x-exileweight-dnd';

type DragItem =
  | { kind: 'preset'; id: string }
  | { kind: 'folder'; id: string };

type ActiveDropIndicator =
  | { kind: 'folder-before'; targetId: string }
  | { kind: 'folder-after'; targetId: string }
  | { kind: 'folder-inside'; targetId: string }
  | { kind: 'folder-root-top' }
  | { kind: 'folder-root-bottom' }
  | { kind: 'preset-before'; targetId: string }
  | { kind: 'preset-after'; targetId: string }
  | { kind: 'preset-folder'; folderId: string | null };

interface PresetsSidebarProps {
  isOpen: boolean;
  folders: PresetFolder[];
  presets: SavedPreset[];
  categories: ItemCategoryMeta[];
  activeLeague: string;
  activeRareCategoryLabel?: string;
  activePresetId?: string | null;
  pinnedEvaluationsByPresetId?: Map<string, PinnedItemEvaluation>;
  presetTradeUrlById?: Map<string, string>;
  backupStatus: { type: 'success' | 'error'; message: string } | null;
  onCloseMobile: () => void;
  onCollapseDesktop: () => void;
  onCreateFolder: (name: string, parentId?: string | null) => string;
  onUpdateFolder: (
    folderId: string,
    patch: { name?: string; icon?: FolderIconId; color?: FolderColorId }
  ) => void;
  onToggleFolder: (folderId: string) => void;
  onDeleteFolder: (folderId: string, strategy: 'move-to-parent' | 'delete-all') => void;
  onMoveFolder: (sourceId: string, target: FolderDropTarget) => void;
  onMovePreset: (presetId: string, target: PresetDropTarget) => void;
  onLoadPreset: (preset: SavedPreset) => void;
  onApplyMetaPreset?: (preset: SavedPreset) => void;
  onEditMetaPreset?: (preset: SavedPreset) => void;
  onEditPreset: (preset: SavedPreset) => void;
  onOverwritePreset: (presetId: string) => void;
  onDuplicatePreset: (
    sourcePresetId: string,
    newName: string,
    targetFolderId: string | null
  ) => void;
  onDeletePreset: (presetId: string) => void;
  onOpenSavePreset: () => void;
  onOpenEquippedOverview?: () => void;
  onInspectPinnedPreset?: (preset: SavedPreset) => void;
  onExportBackup: () => void;
  onExportFolder: (folderId: string) => void;
  onImportBackup: (rawJson: string) => void;
}

export const PresetsSidebar: React.FC<PresetsSidebarProps> = ({
  isOpen,
  folders,
  presets,
  categories,
  activeLeague,
  activeRareCategoryLabel,
  activePresetId = null,
  pinnedEvaluationsByPresetId,
  presetTradeUrlById,
  backupStatus,
  onCloseMobile,
  onCollapseDesktop,
  onCreateFolder,
  onUpdateFolder,
  onToggleFolder,
  onDeleteFolder,
  onMoveFolder,
  onMovePreset,
  onLoadPreset,
  onApplyMetaPreset,
  onEditMetaPreset,
  onEditPreset,
  onOverwritePreset,
  onDuplicatePreset,
  onDeletePreset,
  onOpenSavePreset,
  onOpenEquippedOverview,
  onInspectPinnedPreset,
  onExportBackup,
  onExportFolder,
  onImportBackup,
}) => {
  const [isCreatingRootFolder, setIsCreatingRootFolder] = useState(false);
  const [newRootFolderName, setNewRootFolderName] = useState('');

  const totalPinnedCount = useMemo(
    () => presets.filter((p) => isPresetPinnable(p) && Boolean(p.pinnedItem?.rawText)).length,
    [presets]
  );

  const [creatingSubfolderParentId, setCreatingSubfolderParentId] = useState<string | null>(null);
  const [newSubfolderName, setNewSubfolderName] = useState('');

  const [customizingFolderId, setCustomizingFolderId] = useState<string | null>(null);
  const [deletingFolderId, setDeletingFolderId] = useState<string | null>(null);
  const [duplicatingPresetId, setDuplicatingPresetId] = useState<string | null>(null);

  const [hoveredTooltip, setHoveredTooltip] = useState<{
    presetId: string;
    top: number;
    left: number;
  } | null>(null);

  const [sidebarWidth, setSidebarWidth] = useState<number>(() =>
    loadPresetsSidebarWidth(typeof window !== 'undefined' ? window.innerWidth : undefined)
  );
  const [viewMode, setViewMode] = useState<PresetsSidebarViewMode>(() =>
    loadPresetsSidebarViewMode()
  );
  const [isResizing, setIsResizing] = useState(false);

  const [dragItem, setDragItem] = useState<DragItem | null>(null);
  const dragItemRef = useRef<DragItem | null>(null);
  const [dropIndicator, setDropIndicator] = useState<ActiveDropIndicator | null>(null);

  const asideRef = useRef<HTMLElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const hoveredPreset = useMemo(() => {
    if (!hoveredTooltip) return null;
    const found = presets.find((p) => p.id === hoveredTooltip.presetId);
    if (!found) return null;
    if (viewMode === 'detailed' && !found.note?.trim()) return null;
    return found;
  }, [hoveredTooltip, presets, viewMode]);

  useEffect(() => {
    if (!hoveredTooltip) return;
    const handleDismiss = () => setHoveredTooltip(null);
    window.addEventListener('resize', handleDismiss);
    return () => window.removeEventListener('resize', handleDismiss);
  }, [hoveredTooltip]);

  useEffect(() => {
    const handleWindowResize = () => {
      setSidebarWidth((curr) => clampPresetsSidebarWidth(curr, window.innerWidth));
    };
    window.addEventListener('resize', handleWindowResize);
    return () => window.removeEventListener('resize', handleWindowResize);
  }, []);

  const handleToggleViewMode = () => {
    setHoveredTooltip(null);
    setViewMode((prev) => {
      const next: PresetsSidebarViewMode = prev === 'compact' ? 'detailed' : 'compact';
      savePresetsSidebarViewMode(next);
      return next;
    });
  };

  const handleResizeMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    setHoveredTooltip(null);
    setIsResizing(true);

    const asideLeft = asideRef.current?.getBoundingClientRect().left ?? 0;
    let latestWidth = sidebarWidth;
    const prevUserSelect = document.body.style.userSelect;
    const prevCursor = document.body.style.cursor;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const candidate = moveEvent.clientX - asideLeft;
      const clamped = clampPresetsSidebarWidth(candidate, window.innerWidth);
      latestWidth = clamped;
      setSidebarWidth(clamped);
    };

    const handleMouseUp = () => {
      document.body.style.userSelect = prevUserSelect;
      document.body.style.cursor = prevCursor;
      setIsResizing(false);
      savePresetsSidebarWidth(latestWidth);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const handleResizeDoubleClick = () => {
    const resetWidth = clampPresetsSidebarWidth(
      DEFAULT_PRESETS_SIDEBAR_WIDTH,
      typeof window !== 'undefined' ? window.innerWidth : undefined
    );
    setSidebarWidth(resetWidth);
    savePresetsSidebarWidth(resetWidth);
  };

  const folderCounts = useMemo(
    () => getFolderPresetCounts(folders, presets),
    [folders, presets]
  );

  const rootFolders = useMemo(() => getChildFolders(null, folders), [folders]);

  const unfiledPresets = useMemo(
    () => getPresetsInFolder(null, presets, folders),
    [presets, folders]
  );

  const customizingFolder = useMemo(
    () => folders.find((f) => f.id === customizingFolderId) ?? null,
    [folders, customizingFolderId]
  );

  const deletingFolder = useMemo(
    () => folders.find((f) => f.id === deletingFolderId) ?? null,
    [folders, deletingFolderId]
  );

  const duplicatingPreset = useMemo(
    () => presets.find((p) => p.id === duplicatingPresetId) ?? null,
    [presets, duplicatingPresetId]
  );

  const deletingFolderStats = useMemo(() => {
    if (!deletingFolder) return { parentName: null, subfolderCount: 0, totalPresetCount: 0 };
    const parent = deletingFolder.parentId
      ? folders.find((f) => f.id === deletingFolder.parentId) ?? null
      : null;
    const descendants = getDescendantFolderIds(deletingFolder.id, folders);
    const totalPresets = folderCounts.get(deletingFolder.id)?.total ?? 0;
    return {
      parentName: parent?.name ?? null,
      subfolderCount: descendants.size,
      totalPresetCount: totalPresets,
    };
  }, [deletingFolder, folders, folderCounts]);

  const draggedFolder = useMemo(
    () => (dragItem?.kind === 'folder' ? folders.find((f) => f.id === dragItem.id) ?? null : null),
    [dragItem, folders]
  );

  const isDraggingNestedFolder = Boolean(draggedFolder && draggedFolder.parentId !== null);

  const getCategoryLabel = (catId: string) =>
    categories.find((c) => c.id === catId)?.label ?? catId;

  const parseDraggedItem = (e: React.DragEvent): DragItem | null => {
    if (dragItemRef.current) return dragItemRef.current;
    try {
      const raw = e.dataTransfer.getData(DND_MIME) || e.dataTransfer.getData('text/plain');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<DragItem>;
      if ((parsed.kind === 'folder' || parsed.kind === 'preset') && typeof parsed.id === 'string') {
        return { kind: parsed.kind, id: parsed.id };
      }
    } catch {
      // Ignore unparseable external drags
    }
    return null;
  };

  const clearDragState = () => {
    dragItemRef.current = null;
    setDragItem(null);
    setDropIndicator(null);
  };

  const handleStartDrag = (e: React.DragEvent, item: DragItem) => {
    e.stopPropagation();
    setHoveredTooltip(null);
    dragItemRef.current = item;
    setDragItem(item);
    setDropIndicator(null);
    e.dataTransfer.effectAllowed = 'move';
    const serialized = JSON.stringify(item);
    try {
      e.dataTransfer.setData(DND_MIME, serialized);
      e.dataTransfer.setData('text/plain', serialized);
    } catch {
      // Some environments disallow custom MIME types
    }
  };

  const handleCreateRootSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newRootFolderName.trim();
    if (!trimmed) return;
    onCreateFolder(trimmed, null);
    setNewRootFolderName('');
    setIsCreatingRootFolder(false);
  };

  const handleCreateSubfolderSubmit = (e: React.FormEvent, parentId: string) => {
    e.preventDefault();
    const trimmed = newSubfolderName.trim();
    if (!trimmed) return;
    onCreateFolder(trimmed, parentId);
    setNewSubfolderName('');
    setCreatingSubfolderParentId(null);
  };

  const handleDeleteFolderClick = (folder: PresetFolder) => {
    const descendants = getDescendantFolderIds(folder.id, folders);
    const totalPresets = folderCounts.get(folder.id)?.total ?? 0;
    if (descendants.size === 0 && totalPresets === 0) {
      onDeleteFolder(folder.id, 'delete-all');
      return;
    }
    setDeletingFolderId(folder.id);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportBackup(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Drag handlers for Folder Header
  const computeFolderHeaderDrop = (
    e: React.DragEvent,
    targetFolder: PresetFolder,
    activeDrag: DragItem
  ): ActiveDropIndicator | null => {
    if (activeDrag.kind === 'preset') {
      return { kind: 'preset-folder', folderId: targetFolder.id };
    }

    if (activeDrag.id === targetFolder.id) return null;

    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const relY = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;

    const tryInside = (): ActiveDropIndicator | null =>
      canDropFolder(folders, activeDrag.id, { type: 'inside', targetId: targetFolder.id })
        ? { kind: 'folder-inside', targetId: targetFolder.id }
        : null;

    const tryBefore = (): ActiveDropIndicator | null =>
      canDropFolder(folders, activeDrag.id, { type: 'before', targetId: targetFolder.id })
        ? { kind: 'folder-before', targetId: targetFolder.id }
        : null;

    const tryAfter = (): ActiveDropIndicator | null =>
      canDropFolder(folders, activeDrag.id, { type: 'after', targetId: targetFolder.id })
        ? { kind: 'folder-after', targetId: targetFolder.id }
        : null;

    if (relY < 0.25) {
      return tryBefore() ?? tryInside();
    }
    if (relY > 0.75) {
      return tryAfter() ?? tryInside();
    }
    return tryInside() ?? (relY < 0.5 ? tryBefore() : tryAfter());
  };

  const handleFolderHeaderDragOver = (e: React.DragEvent, targetFolder: PresetFolder) => {
    const activeDrag = parseDraggedItem(e);
    if (!activeDrag) return;
    e.stopPropagation();

    const nextIndicator = computeFolderHeaderDrop(e, targetFolder, activeDrag);
    if (!nextIndicator) {
      e.dataTransfer.dropEffect = 'none';
      if (
        dropIndicator &&
        'targetId' in dropIndicator &&
        dropIndicator.targetId === targetFolder.id
      ) {
        setDropIndicator(null);
      }
      return;
    }

    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDropIndicator(nextIndicator);
  };

  const handleFolderHeaderDrop = (e: React.DragEvent, targetFolder: PresetFolder) => {
    const activeDrag = parseDraggedItem(e);
    if (!activeDrag) return;
    e.preventDefault();
    e.stopPropagation();

    const computed = computeFolderHeaderDrop(e, targetFolder, activeDrag);
    if (!computed) {
      clearDragState();
      return;
    }

    if (activeDrag.kind === 'preset') {
      onMovePreset(activeDrag.id, { type: 'folder', folderId: targetFolder.id });
    } else if (computed.kind === 'folder-inside') {
      onMoveFolder(activeDrag.id, { type: 'inside', targetId: targetFolder.id });
    } else if (computed.kind === 'folder-before') {
      onMoveFolder(activeDrag.id, { type: 'before', targetId: targetFolder.id });
    } else if (computed.kind === 'folder-after') {
      onMoveFolder(activeDrag.id, { type: 'after', targetId: targetFolder.id });
    }

    clearDragState();
  };

  // Drag handlers for Preset Card
  const handlePresetDragOver = (e: React.DragEvent, targetPreset: SavedPreset) => {
    const activeDrag = parseDraggedItem(e);
    if (!activeDrag || activeDrag.kind !== 'preset') return;
    if (activeDrag.id === targetPreset.id) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';

    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const relY = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;
    setDropIndicator({
      kind: relY < 0.5 ? 'preset-before' : 'preset-after',
      targetId: targetPreset.id,
    });
  };

  const handlePresetDrop = (e: React.DragEvent, targetPreset: SavedPreset) => {
    const activeDrag = parseDraggedItem(e);
    if (!activeDrag || activeDrag.kind !== 'preset') return;
    e.preventDefault();
    e.stopPropagation();

    if (activeDrag.id !== targetPreset.id) {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const relY = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;
      onMovePreset(activeDrag.id, {
        type: relY < 0.5 ? 'before' : 'after',
        targetPresetId: targetPreset.id,
      });
    }
    clearDragState();
  };

  // Root Drop Zone handlers (for un-nesting folders back to top level)
  const handleRootZoneDragOver = (e: React.DragEvent, position: 'top' | 'bottom') => {
    const activeDrag = parseDraggedItem(e);
    if (!activeDrag || activeDrag.kind !== 'folder') return;
    const dropType = position === 'top' ? 'root-top' : 'root-bottom';
    if (!canDropFolder(folders, activeDrag.id, { type: dropType })) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    setDropIndicator({
      kind: position === 'top' ? 'folder-root-top' : 'folder-root-bottom',
    });
  };

  const handleRootZoneDrop = (e: React.DragEvent, position: 'top' | 'bottom') => {
    const activeDrag = parseDraggedItem(e);
    if (!activeDrag || activeDrag.kind !== 'folder') return;
    e.preventDefault();
    e.stopPropagation();
    onMoveFolder(activeDrag.id, {
      type: position === 'top' ? 'root-top' : 'root-bottom',
    });
    clearDragState();
  };

  // Unfiled Drop Zone handlers (for presets)
  const handleUnfiledDragOver = (e: React.DragEvent) => {
    const activeDrag = parseDraggedItem(e);
    if (!activeDrag || activeDrag.kind !== 'preset') return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    setDropIndicator({ kind: 'preset-folder', folderId: null });
  };

  const handleUnfiledDrop = (e: React.DragEvent) => {
    const activeDrag = parseDraggedItem(e);
    if (!activeDrag || activeDrag.kind !== 'preset') return;
    e.preventDefault();
    e.stopPropagation();
    onMovePreset(activeDrag.id, { type: 'folder', folderId: null });
    clearDragState();
  };

  const handlePresetMouseEnter = (
    e: React.MouseEvent<HTMLDivElement>,
    preset: SavedPreset
  ) => {
    if (dragItemRef.current || isResizing) return;
    const cleanNote = preset.note?.trim();
    if (viewMode === 'detailed' && !cleanNote) {
      setHoveredTooltip(null);
      return;
    }
    const cardRect = e.currentTarget.getBoundingClientRect();
    const asideRect = e.currentTarget.closest('aside')?.getBoundingClientRect();
    const tooltipWidth = 276;
    const estimatedHeight = viewMode === 'compact' ? 168 : 148;
    const rawLeft = Math.max(cardRect.right, asideRect?.right ?? cardRect.right) + 10;
    const left = Math.max(12, Math.min(rawLeft, window.innerWidth - tooltipWidth - 12));
    const top = Math.max(12, Math.min(cardRect.top, window.innerHeight - estimatedHeight - 12));
    setHoveredTooltip({
      presetId: preset.id,
      top,
      left,
    });
  };

  const handlePresetMouseLeave = (presetId: string) => {
    setHoveredTooltip((curr) => (curr?.presetId === presetId ? null : curr));
  };

  const renderPresetItem = (preset: SavedPreset) => {
    const hasNote = Boolean(preset.note?.trim());
    const isMetaPreset =
      (preset.presetType === 'meta' || preset.itemMode === 'meta') && Boolean(preset.metaConfig);
    const isCustomPreset =
      !isMetaPreset &&
      (preset.presetType === 'custom' || preset.itemMode === 'custom') &&
      Boolean(preset.customConfig);
    const metaDefSummary =
      isMetaPreset && preset.metaConfig
        ? formatDefenseBasesSummary(preset.metaConfig.defenseBases, '/')
        : '';
    const isDraggingThis = dragItem?.kind === 'preset' && dragItem.id === preset.id;
    const isDropBefore =
      dropIndicator?.kind === 'preset-before' && dropIndicator.targetId === preset.id;
    const isDropAfter =
      dropIndicator?.kind === 'preset-after' && dropIndicator.targetId === preset.id;
    const isActive = activePresetId === preset.id;
    const tradeUrl =
      presetTradeUrlById?.get(preset.id) ??
      (preset.tradeUrl ? replaceTradeUrlLeague(preset.tradeUrl, activeLeague) : '');

    if (viewMode === 'compact') {
      return (
        <div
          key={preset.id}
          data-preset-id={preset.id}
          data-preset-view="compact"
          draggable
          onDragStart={(e) => handleStartDrag(e, { kind: 'preset', id: preset.id })}
          onDragEnd={clearDragState}
          onDragOver={(e) => handlePresetDragOver(e, preset)}
          onDrop={(e) => handlePresetDrop(e, preset)}
          onMouseEnter={(e) => handlePresetMouseEnter(e, preset)}
          onMouseLeave={() => handlePresetMouseLeave(preset.id)}
          onClick={() =>
            isMetaPreset
              ? onEditMetaPreset
                ? onEditMetaPreset(preset)
                : onLoadPreset(preset)
              : onLoadPreset(preset)
          }
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              if (isMetaPreset) {
                if (onEditMetaPreset) onEditMetaPreset(preset);
                else onLoadPreset(preset);
              } else {
                onLoadPreset(preset);
              }
            }
          }}
          aria-label={isMetaPreset ? `Edit meta-preset ${preset.name}` : `Load preset ${preset.name}`}
          className={`relative group/preset flex items-center gap-1.5 min-w-0 rounded-md border px-2 py-1.5 transition-colors cursor-pointer select-none ${
            isMetaPreset
              ? 'border-l-2 border-l-[#8b5cf6]'
              : isCustomPreset
                ? 'border-l-2 border-l-[#3b82f6]'
                : ''
          } ${
            isActive
              ? 'border-[#c89b3c]/75 bg-[#1a1814]'
              : 'border-[#24242f] bg-[#16161d] hover:border-[#363648] hover:bg-[#1a1a23]'
          } ${
            isDraggingThis ? 'opacity-45 border-dashed border-[#c89b3c]/60' : ''
          }`}
        >
          {isDropBefore && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-[3px] left-1 right-1 h-[2px] rounded-full bg-[#e0b455] shadow-[0_0_6px_rgba(224,180,85,0.8)] z-10"
            />
          )}
          {isDropAfter && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-[3px] left-1 right-1 h-[2px] rounded-full bg-[#e0b455] shadow-[0_0_6px_rgba(224,180,85,0.8)] z-10"
            />
          )}

          {isMetaPreset && (
            <span
              data-testid={`preset-meta-dot-${preset.id}`}
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-[#a78bfa] shrink-0"
            />
          )}
          {isCustomPreset && (
            <span
              data-testid={`preset-custom-dot-${preset.id}`}
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-[#60a5fa] shrink-0"
            />
          )}

          <span className="text-[11.5px] font-medium text-[#ecebe6] truncate flex-1 min-w-0 leading-tight">
            {preset.name}
          </span>

          {/* Hover-only secondary management icons (kept hidden at rest so tile stays ultra-clean) */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute right-6 top-1/2 -translate-y-1/2 flex items-center gap-0.5 rounded bg-[#14141b]/95 pl-1.5 pr-0.5 py-0.5 shadow-[-8px_0_10px_#14141b] opacity-0 pointer-events-none group-hover/preset:opacity-100 group-hover/preset:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto transition-opacity"
          >
            <button
              type="button"
              onClick={() => {
                setHoveredTooltip(null);
                onEditPreset(preset);
              }}
              aria-label={`Edit preset ${preset.name}`}
              title="Edit name, folder & note"
              className="p-0.5 text-[#8f8c83] hover:text-[#e0b455] transition-colors cursor-pointer"
            >
              <Pencil className="w-2.5 h-2.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setHoveredTooltip(null);
                onOverwritePreset(preset.id);
              }}
              aria-label={`Update preset ${preset.name} with current setup`}
              title="Update preset with current editor setup"
              className="p-0.5 text-[#8f8c83] hover:text-[#34d399] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-2.5 h-2.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setHoveredTooltip(null);
                setDuplicatingPresetId(preset.id);
              }}
              aria-label={`Duplicate preset ${preset.name}`}
              title="Duplicate preset"
              className="p-0.5 text-[#8f8c83] hover:text-[#60a5fa] transition-colors cursor-pointer"
            >
              <Copy className="w-2.5 h-2.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setHoveredTooltip(null);
                onDeletePreset(preset.id);
              }}
              aria-label={`Delete preset ${preset.name}`}
              title="Delete preset"
              className="p-0.5 text-[#8f8c83] hover:text-[#f87171] transition-colors cursor-pointer"
            >
              <Trash2 className="w-2.5 h-2.5" />
            </button>
          </div>

          {/* Right-edge primary quick-action icon (Open Trade for Rare/Unique, Apply for Meta) */}
          {isMetaPreset ? (
            <button
              type="button"
              data-testid={`preset-apply-meta-${preset.id}`}
              onClick={(e) => {
                e.stopPropagation();
                if (onApplyMetaPreset) onApplyMetaPreset(preset);
                else onLoadPreset(preset);
              }}
              aria-label={`Apply meta-preset ${preset.name}`}
              title={
                activeRareCategoryLabel
                  ? `Apply Meta-Preset onto ${activeRareCategoryLabel}`
                  : 'Apply Meta-Preset onto active Rare / Craft category'
              }
              className="p-0.5 rounded text-[#7e7894] group-hover/preset:text-[#c4b5fd] hover:!text-[#f5d88e] hover:bg-[#242038] transition-colors cursor-pointer shrink-0"
            >
              <Zap className="w-3 h-3" />
            </button>
          ) : tradeUrl ? (
            <a
              href={tradeUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid={`preset-compact-trade-${preset.id}`}
              onClick={(e) => e.stopPropagation()}
              aria-label={`Open Trade for preset ${preset.name}`}
              title={`Open in PoE 2 Trade (${activeLeague})`}
              className="p-0.5 rounded text-[#6f6d66] group-hover/preset:text-[#c89b3c] hover:!text-[#f5d88e] hover:bg-[#232018] transition-colors shrink-0"
            >
              <ExternalLink className="w-3 h-3" />
            </a>
          ) : (
            <span
              title="Calculator-only Custom preset (no Database Trade stat linked)"
              className="p-0.5 text-[#4e4c47] shrink-0"
            >
              <ExternalLink className="w-3 h-3 opacity-35" />
            </span>
          )}
        </div>
      );
    }

    return (
      <div
        key={preset.id}
        data-preset-id={preset.id}
        data-preset-view="detailed"
        draggable
        onDragStart={(e) => handleStartDrag(e, { kind: 'preset', id: preset.id })}
        onDragEnd={clearDragState}
        onDragOver={(e) => handlePresetDragOver(e, preset)}
        onDrop={(e) => handlePresetDrop(e, preset)}
        onMouseEnter={(e) => handlePresetMouseEnter(e, preset)}
        onMouseLeave={() => handlePresetMouseLeave(preset.id)}
        className={`relative group/preset rounded-md border bg-[#16161d] p-2 space-y-1.5 transition-colors ${
          isActive
            ? 'border-[#c89b3c]/70 bg-[#1a1814]'
            : 'border-[#24242f] hover:border-[#343445]'
        } ${
          isDraggingThis ? 'opacity-45 border-dashed border-[#c89b3c]/60' : ''
        }`}
      >
        {isDropBefore && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-[3px] left-1 right-1 h-[2px] rounded-full bg-[#e0b455] shadow-[0_0_6px_rgba(224,180,85,0.8)] z-10"
          />
        )}
        {isDropAfter && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-[3px] left-1 right-1 h-[2px] rounded-full bg-[#e0b455] shadow-[0_0_6px_rgba(224,180,85,0.8)] z-10"
          />
        )}

        <div className="relative flex items-start gap-1">
          <div className="flex items-start gap-1 min-w-0 flex-1">
            <span
              title="Drag to reorder or move to another folder"
              aria-hidden="true"
              className="mt-0.5 text-[#5c5a54] opacity-40 group-hover/preset:opacity-100 group-hover/preset:text-[#9c9990] cursor-grab active:cursor-grabbing shrink-0 transition-opacity"
            >
              <GripVertical className="w-3 h-3" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1 min-w-0">
                {isMetaPreset ? (
                  <span
                    data-testid={`preset-meta-badge-${preset.id}`}
                    className="px-1 py-0 rounded text-[9px] font-mono font-bold uppercase tracking-wider bg-[#241a3d] border border-[#7c5cc2]/70 text-[#ddd6fe] shrink-0"
                  >
                    META
                  </span>
                ) : isCustomPreset ? (
                  <span
                    data-testid={`preset-custom-badge-${preset.id}`}
                    className="px-1 py-0 rounded text-[9px] font-mono font-bold uppercase tracking-wider bg-[#132238] border border-[#3b82f6]/60 text-[#93c5fd] shrink-0"
                  >
                    CUSTOM
                  </span>
                ) : preset.itemMode === 'unique' && preset.uniqueConfig ? (
                  <span
                    data-testid={`preset-unique-badge-${preset.id}`}
                    className="px-1 py-0 rounded text-[9px] font-mono font-bold uppercase tracking-wider bg-[#2b170c] border border-[#ea580c]/60 text-[#fb923c] shrink-0"
                  >
                    UNIQUE
                  </span>
                ) : null}
                <span
                  className="text-xs font-medium text-[#ecebe6] truncate leading-snug"
                  title={hasNote ? undefined : preset.name}
                >
                  {preset.name}
                </span>
                {hasNote && (
                  <StickyNote
                    data-testid={`preset-note-indicator-${preset.id}`}
                    aria-label="Preset has a note"
                    className="w-3 h-3 shrink-0 text-[#c89b3c]/75"
                  />
                )}
              </div>
              {isMetaPreset && preset.metaConfig ? (
                <div
                  className="text-[10.5px] text-[#a79bc4] truncate mt-0.5"
                  title={
                    !hasNote
                      ? `${preset.metaConfig.selectedMods.length} ${preset.metaConfig.selectedMods.length === 1 ? 'mod' : 'mods'} · ${preset.metaConfig.gearScopeCategories.length} ${preset.metaConfig.gearScopeCategories.length === 1 ? 'slot' : 'slots'} · ${metaDefSummary}`
                      : undefined
                  }
                >
                  {preset.metaConfig.selectedMods.length}{' '}
                  {preset.metaConfig.selectedMods.length === 1 ? 'mod' : 'mods'} ·{' '}
                  {preset.metaConfig.gearScopeCategories.length}{' '}
                  {preset.metaConfig.gearScopeCategories.length === 1 ? 'slot' : 'slots'} ·{' '}
                  {metaDefSummary}
                </div>
              ) : isCustomPreset && preset.customConfig ? (
                <div
                  className="text-[10.5px] text-[#8ca8cf] truncate mt-0.5"
                  title={
                    !hasNote
                      ? `${preset.customConfig.itemNameOrBase || (preset.customConfig.categoryId ? getCategoryLabel(preset.customConfig.categoryId) : 'Any Category')} · ${preset.customConfig.rows.length} ${preset.customConfig.rows.length === 1 ? 'row' : 'rows'} · ${preset.customConfig.formula === 'span' ? 'Span' : 'Standard'}`
                      : undefined
                  }
                >
                  {preset.customConfig.itemNameOrBase ||
                    (preset.customConfig.categoryId
                      ? getCategoryLabel(preset.customConfig.categoryId)
                      : 'Any Category')}{' '}
                  · {preset.customConfig.rows.length}{' '}
                  {preset.customConfig.rows.length === 1 ? 'row' : 'rows'} ·{' '}
                  {preset.customConfig.formula === 'span' ? 'Span' : 'Standard'}
                </div>
              ) : preset.itemMode === 'unique' && preset.uniqueConfig ? (
                <div
                  className="text-[10.5px] text-[#9b8c7c] truncate mt-0.5"
                  title={
                    !hasNote
                      ? `${preset.uniqueConfig.uniqueName} (${preset.uniqueConfig.baseType}) · ${preset.uniqueConfig.selectedStats.length} ${preset.uniqueConfig.selectedStats.length === 1 ? 'stat' : 'stats'} · ${preset.uniqueConfig.perfectionPct}%`
                      : undefined
                  }
                >
                  {preset.uniqueConfig.uniqueName} · {preset.uniqueConfig.selectedStats.length}{' '}
                  {preset.uniqueConfig.selectedStats.length === 1 ? 'stat' : 'stats'} ·{' '}
                  {preset.uniqueConfig.perfectionPct}%
                </div>
              ) : (
                <div
                  className="text-[10.5px] text-[#8f8c83] truncate mt-0.5"
                  title={
                    !hasNote && preset.baseType?.trim()
                      ? `${getCategoryLabel(preset.categoryId)} · ${preset.baseType.trim()} · iLvl ${preset.maxIlvl} · ${preset.selectedMods.length} ${preset.selectedMods.length === 1 ? 'mod' : 'mods'}`
                      : undefined
                  }
                >
                  {getCategoryLabel(preset.categoryId)}
                  {preset.baseType?.trim() ? ` · ${preset.baseType.trim()}` : ''} · iLvl {preset.maxIlvl} ·{' '}
                  {preset.selectedMods.length} {preset.selectedMods.length === 1 ? 'mod' : 'mods'}
                </div>
              )}
              {!isMetaPreset && preset.pinnedItem && (() => {
                const ev = pinnedEvaluationsByPresetId?.get(preset.id);
                const pinnedName = ev?.itemSummary.name ?? 'Pinned Item';
                const wPct = ev?.weightedPerfectionPct ?? null;
                const hPct = ev?.holisticPerfectionPct ?? null;
                const pctColor = (pct: number | null) =>
                  pct === null
                    ? 'text-[#8f8c84]'
                    : pct >= 80
                      ? 'text-[#34d399]'
                      : pct >= 60
                        ? 'text-[#f0c76b]'
                        : 'text-[#f87171]';
                return (
                  <button
                    type="button"
                    data-testid={`preset-pinned-micro-${preset.id}`}
                    onClick={() => onInspectPinnedPreset?.(preset)}
                    title={`Equipped: ${pinnedName} — Click to inspect`}
                    className="mt-1 w-full flex items-center justify-between gap-1.5 rounded bg-[#181713] border border-[#3a321d] px-1.5 py-0.5 text-[10px] hover:border-[#c89b3c]/70 transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1 min-w-0 text-[#e0c27d]">
                      <Pin className="w-2.5 h-2.5 text-[#c89b3c] shrink-0" />
                      <span className="truncate">{pinnedName}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums font-semibold shrink-0">
                      {wPct !== null && (
                        <span className={pctColor(wPct)}>{Math.round(wPct)}%</span>
                      )}
                      {wPct !== null && hPct !== null && (
                        <span className="text-[#5e5c56]">·</span>
                      )}
                      {hPct !== null && (
                        <span className={pctColor(hPct)}>{Math.round(hPct)}%</span>
                      )}
                    </span>
                  </button>
                );
              })()}
            </div>
          </div>

          <div className="absolute -right-0.5 -top-0.5 flex items-center gap-0.5 rounded bg-[#14141b]/95 pl-1.5 shadow-[-8px_0_10px_#14141b] opacity-0 group-hover/preset:opacity-100 focus-within:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={() => {
                setHoveredTooltip(null);
                onEditPreset(preset);
              }}
              aria-label={`Edit preset ${preset.name}`}
              title="Edit name, folder & note"
              className="p-1 text-[#8f8c83] hover:text-[#e0b455] transition-colors cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => {
                setHoveredTooltip(null);
                onOverwritePreset(preset.id);
              }}
              aria-label={`Update preset ${preset.name} with current setup`}
              title="Update preset with current editor setup"
              className="p-1 text-[#8f8c83] hover:text-[#34d399] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => {
                setHoveredTooltip(null);
                setDuplicatingPresetId(preset.id);
              }}
              aria-label={`Duplicate preset ${preset.name}`}
              title="Duplicate preset"
              className="p-1 text-[#8f8c83] hover:text-[#60a5fa] transition-colors cursor-pointer"
            >
              <Copy className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => {
                setHoveredTooltip(null);
                onDeletePreset(preset.id);
              }}
              aria-label={`Delete preset ${preset.name}`}
              title="Delete preset"
              className="p-1 text-[#8f8c83] hover:text-[#f87171] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        {isMetaPreset ? (
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              data-testid={`preset-apply-meta-${preset.id}`}
              onClick={() => (onApplyMetaPreset ? onApplyMetaPreset(preset) : onLoadPreset(preset))}
              aria-label={`Apply meta-preset ${preset.name}`}
              title={
                activeRareCategoryLabel
                  ? `Project this Meta-Preset onto ${activeRareCategoryLabel} in Rare / Craft mode`
                  : 'Project this Meta-Preset onto the active Rare / Craft category'
              }
              className="inline-flex items-center justify-center gap-1 py-1 px-1 rounded text-[10.5px] font-semibold bg-[#c89b3c]/20 border border-[#c89b3c]/50 text-[#f2e8cf] hover:bg-[#c89b3c] hover:text-[#0c0c0e] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-2.5 h-2.5 shrink-0" />
              <span>Apply</span>
            </button>

            <button
              type="button"
              data-testid={`preset-edit-meta-${preset.id}`}
              onClick={() => (onEditMetaPreset ? onEditMetaPreset(preset) : onLoadPreset(preset))}
              aria-label={`Edit meta-preset pool ${preset.name}`}
              title="Open this Meta-Preset in Meta-Preset mode to edit its mod pool"
              className="inline-flex items-center justify-center gap-1 py-1 px-1 rounded text-[10.5px] font-medium bg-[#211936] border border-[#6d4db5]/55 text-[#ddd6fe] hover:bg-[#2d214a] hover:border-[#8b5cf6] transition-colors cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="w-2.5 h-2.5 shrink-0" />
              <span>Edit</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => onLoadPreset(preset)}
              aria-label={`Load preset ${preset.name}`}
              className="inline-flex items-center justify-center gap-1 py-1 px-1 rounded text-[10.5px] font-medium bg-[#1f1f29] border border-[#2f2f3d] text-[#dcd9d0] hover:border-[#c89b3c]/60 hover:text-[#f5e6c4] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-2.5 h-2.5 shrink-0" />
              <span>Load</span>
            </button>

            {tradeUrl ? (
              <a
                href={tradeUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open Trade for preset ${preset.name}`}
                title={`Open in PoE 2 Trade (${activeLeague})`}
                className="inline-flex items-center justify-center gap-1 py-1 px-1 rounded text-[10.5px] font-medium bg-[#c89b3c]/15 border border-[#c89b3c]/40 text-[#e5d8b8] hover:bg-[#c89b3c] hover:text-[#0c0c0e] transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                <span>Open Trade</span>
              </a>
            ) : (
              <span
                title="Calculator-only Custom preset (no Database Trade stat linked)"
                className="inline-flex items-center justify-center gap-1 py-1 px-1 rounded text-[10.5px] font-medium bg-[#181820] border border-[#2a2a36] text-[#6d6a63] whitespace-nowrap cursor-not-allowed"
              >
                <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-50" />
                <span>Calc Only</span>
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderFolderNode = (folder: PresetFolder, depth: number) => {
    const childFolders = getChildFolders(folder.id, folders);
    const directPresets = getPresetsInFolder(folder.id, presets, folders);
    const counts = folderCounts.get(folder.id) ?? { direct: 0, nested: 0, total: 0 };
    const allowSubfolder = canCreateSubfolder(folder.id, folders);

    const theme = getFolderColorTheme(folder.color);
    const FolderIcon = getFolderIconComponent(folder.icon, folder.isExpanded);
    const hasAccentColor = Boolean(folder.color && folder.color !== 'slate');

    const isDraggingThis = dragItem?.kind === 'folder' && dragItem.id === folder.id;
    const isDropBefore =
      dropIndicator?.kind === 'folder-before' && dropIndicator.targetId === folder.id;
    const isDropAfter =
      dropIndicator?.kind === 'folder-after' && dropIndicator.targetId === folder.id;
    const isDropInsideFolder =
      dropIndicator?.kind === 'folder-inside' && dropIndicator.targetId === folder.id;
    const isDropPresetIntoFolder =
      dropIndicator?.kind === 'preset-folder' && dropIndicator.folderId === folder.id;
    const isHighlightedTarget = isDropInsideFolder || isDropPresetIntoFolder;

    const countTooltip =
      counts.nested > 0
        ? `${counts.direct} direct · ${counts.nested} in subfolders (${counts.total} total)`
        : `${counts.total} ${counts.total === 1 ? 'preset' : 'presets'}`;

    const isAddingSubfolderHere = creatingSubfolderParentId === folder.id;

    return (
      <div
        key={folder.id}
        data-folder-id={folder.id}
        data-folder-depth={depth}
        className="space-y-1"
      >
        {/* Folder Row */}
        <div
          draggable
          onDragStart={(e) => handleStartDrag(e, { kind: 'folder', id: folder.id })}
          onDragEnd={clearDragState}
          onDragOver={(e) => handleFolderHeaderDragOver(e, folder)}
          onDrop={(e) => handleFolderHeaderDrop(e, folder)}
          className={`relative group/folder flex items-center justify-between gap-1 rounded-md px-1.5 py-1 border transition-colors ${
            isHighlightedTarget
              ? 'border-[#c89b3c] bg-[#c89b3c]/15'
              : `border-transparent ${theme.hoverBgClass}`
          } ${isDraggingThis ? 'opacity-40 border-dashed border-[#c89b3c]/60' : ''}`}
        >
          {/* Left Color Accent Bar */}
          {hasAccentColor && (
            <span
              aria-hidden="true"
              className={`absolute left-0 top-1 bottom-1 w-[2.5px] rounded-full ${theme.accentBarClass}`}
            />
          )}

          {/* Horizontal Insertion Indicators for Sibling Reorder */}
          {isDropBefore && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-[2px] left-1 right-1 h-[2px] rounded-full bg-[#e0b455] shadow-[0_0_6px_rgba(224,180,85,0.8)] z-10"
            />
          )}
          {isDropAfter && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-[2px] left-1 right-1 h-[2px] rounded-full bg-[#e0b455] shadow-[0_0_6px_rgba(224,180,85,0.8)] z-10"
            />
          )}

          <div className="flex items-center gap-1 flex-1 min-w-0">
            {/* Subtle Drag Handle */}
            <span
              title="Drag to reorder or nest folder"
              aria-hidden="true"
              className="text-[#5c5a54] opacity-35 group-hover/folder:opacity-100 group-hover/folder:text-[#9c9990] cursor-grab active:cursor-grabbing shrink-0 transition-opacity"
            >
              <GripVertical className="w-3 h-3" />
            </span>

            {/* Collapse/Expand Chevron */}
            <button
              type="button"
              onClick={() => onToggleFolder(folder.id)}
              aria-expanded={folder.isExpanded}
              aria-label={`${folder.isExpanded ? 'Collapse' : 'Expand'} folder ${folder.name}`}
              className="p-0.5 text-[#7a7870] hover:text-[#ecebe6] cursor-pointer shrink-0"
            >
              {folder.isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>

            {/* Clickable Folder Icon -> Opens Customize (Icon & Color) */}
            <button
              type="button"
              onClick={() => setCustomizingFolderId(folder.id)}
              aria-label={`Customize icon and color for folder ${folder.name}`}
              title="Customize icon & color"
              className="p-0.5 rounded hover:bg-[#242432] cursor-pointer shrink-0 transition-colors"
            >
              <FolderIcon
                className={`w-3.5 h-3.5 ${
                  folder.isExpanded && (!folder.color || folder.color === 'slate')
                    ? theme.openIconClass
                    : theme.iconClass
                }`}
              />
            </button>

            {/* Folder Name + Recursive Count */}
            <button
              type="button"
              onClick={() => onToggleFolder(folder.id)}
              aria-expanded={folder.isExpanded}
              className="flex items-center gap-1 flex-1 min-w-0 text-left text-xs font-medium text-[#d4d1c8] hover:text-[#f0e6cc] cursor-pointer"
            >
              <span className="truncate" title={folder.name}>
                {folder.name}
              </span>
              <span
                className="text-[10.5px] font-mono text-[#7a7870] shrink-0"
                title={countTooltip}
              >
                ({counts.total})
              </span>
            </button>
          </div>

          {/* Drop Inside hint OR Floating Hover Actions */}
          {isDropInsideFolder ? (
            <span className="px-1.5 py-0.5 rounded text-[9.5px] font-mono font-semibold bg-[#c89b3c]/25 text-[#f5d07a] border border-[#c89b3c]/60 shrink-0 whitespace-nowrap">
              Drop inside
            </span>
          ) : (
            <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5 rounded bg-[#15151c]/95 pl-2 pr-0.5 py-0.5 shadow-[-8px_0_12px_#15151c] opacity-0 pointer-events-none group-hover/folder:opacity-100 group-hover/folder:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto transition-opacity">
              {allowSubfolder && (
                <button
                  type="button"
                  onClick={() => {
                    setCreatingSubfolderParentId(folder.id);
                    setNewSubfolderName('');
                    if (!folder.isExpanded) {
                      onToggleFolder(folder.id);
                    }
                  }}
                  aria-label={`Add subfolder inside ${folder.name}`}
                  title="Add Subfolder"
                  className="p-1 rounded text-[#8f8c83] hover:text-[#34d399] hover:bg-[#22222f] cursor-pointer"
                >
                  <FolderPlus className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onExportFolder(folder.id)}
                aria-label={`Export folder ${folder.name}`}
                title="Export folder (.json)"
                className="p-1 rounded text-[#8f8c83] hover:text-[#60a5fa] hover:bg-[#22222f] cursor-pointer"
              >
                <Download className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setCustomizingFolderId(folder.id)}
                aria-label={`Edit folder ${folder.name}`}
                title="Rename & Customize Icon/Color"
                className="p-1 rounded text-[#8f8c83] hover:text-[#e0b455] hover:bg-[#22222f] cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => handleDeleteFolderClick(folder)}
                aria-label={`Delete folder ${folder.name}`}
                title="Delete folder"
                className="p-1 rounded text-[#8f8c83] hover:text-[#f87171] hover:bg-[#22222f] cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        {/* Inline Subfolder Creation Input */}
        {isAddingSubfolderHere && (
          <div className="ml-3 pl-2.5 border-l border-[#262633]">
            <form
              onSubmit={(e) => handleCreateSubfolderSubmit(e, folder.id)}
              className="flex items-center gap-1 py-1"
            >
              <input
                type="text"
                autoFocus
                value={newSubfolderName}
                onChange={(e) => setNewSubfolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setCreatingSubfolderParentId(null);
                    setNewSubfolderName('');
                  }
                }}
                placeholder="Subfolder name..."
                aria-label={`New subfolder name inside ${folder.name}`}
                className="flex-1 min-w-0 px-2 py-1 text-xs rounded bg-[#0c0c10] border border-[#c89b3c] text-[#ecebe6] placeholder:text-[#66645e] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Confirm create subfolder"
                className="p-1 rounded bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] cursor-pointer shrink-0"
              >
                <Check className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreatingSubfolderParentId(null);
                  setNewSubfolderName('');
                }}
                aria-label="Cancel create subfolder"
                className="p-1 text-[#9c9990] hover:text-[#ecebe6] cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </form>
          </div>
        )}

        {/* Expanded Children (Nested Subfolders + Direct Presets) */}
        {folder.isExpanded && (
          <div
            className="ml-1.5 pl-2 border-l border-[#232330] space-y-1.5"
            style={{ marginLeft: '7px', paddingLeft: '8px' }}
          >
            {childFolders.map((child) => renderFolderNode(child, depth + 1))}

            {directPresets.length > 0 && (
              <div
                data-testid={`folder-presets-grid-${folder.id}`}
                className={viewMode === 'compact' ? 'grid gap-1.5 pt-0.5' : 'grid gap-2 pt-0.5'}
                style={{
                  gridTemplateColumns:
                    viewMode === 'compact'
                      ? `repeat(auto-fill, minmax(min(100%, ${COMPACT_GRID_MIN_TILE_PX}px), 1fr))`
                      : `repeat(auto-fill, minmax(min(100%, ${DETAILED_GRID_MIN_TILE_PX}px), 1fr))`,
                }}
              >
                {directPresets.map(renderPresetItem)}
              </div>
            )}

            {childFolders.length === 0 && directPresets.length === 0 && !isAddingSubfolderHere && (
              <p className="text-[11px] text-[#6d6a63] py-0.5 pl-1">Empty folder</p>
            )}
          </div>
        )}
      </div>
    );
  };

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[#111116] border-r border-[#24242f]">
      {/* Brand Top Slot (48px — aligns flush with Center Sticky Top Bar) */}
      <div className="h-[48px] shrink-0 flex items-center justify-between gap-2 px-3 border-b border-[#24242f] bg-[#111116]">
        <span
          data-testid="sidebar-brand-title"
          className="font-display text-[15px] font-bold tracking-wider text-[#f0e6cc] uppercase whitespace-nowrap truncate"
        >
          ExileWeight
        </span>
        <button
          type="button"
          data-testid="sidebar-collapse-btn"
          onClick={onCollapseDesktop}
          aria-label="Hide Saved Presets sidebar"
          title="Collapse Saved Presets sidebar"
          className="hidden lg:inline-flex p-1.5 rounded text-[#a8a49a] hover:text-[#f0e6cc] hover:bg-[#1c1c25] transition-colors cursor-pointer shrink-0"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close Saved Presets sidebar"
          className="lg:hidden p-1.5 rounded text-[#a8a49a] hover:text-[#ecebe6] hover:bg-[#1c1c25] cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Saved Presets Section Header */}
      <div className="flex items-center justify-between gap-1 px-2 py-2 border-b border-[#22222c]">
        <h2 className="font-display text-[10px] font-semibold tracking-normal text-[#e5d8b8] uppercase whitespace-nowrap truncate min-w-0">
          Saved Presets
        </h2>
        <div className="flex items-center gap-0.5 shrink-0">
          {onOpenEquippedOverview && (
            <button
              type="button"
              data-testid="sidebar-equipped-overview-btn"
              onClick={onOpenEquippedOverview}
              title="Open Equipped Overview (Upgrade Radar)"
              className={`inline-flex items-center gap-1 px-1 py-0.5 rounded border text-[9.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                totalPinnedCount > 0
                  ? 'bg-[#1f1b11] border-[#6b5320] text-[#f0d084] hover:border-[#c89b3c] hover:bg-[#2a2415]'
                  : 'bg-[#171720] border-[#2c2c3a] text-[#a8a49a] hover:text-[#f0e6cc] hover:border-[#c89b3c]/50'
              }`}
            >
              <Pin className="w-2.5 h-2.5 text-[#c89b3c]" />
              <span>Equipped ({totalPinnedCount})</span>
            </button>
          )}
          <button
            type="button"
            data-testid="sidebar-view-mode-toggle"
            onClick={handleToggleViewMode}
            aria-pressed={viewMode === 'detailed'}
            aria-label={
              viewMode === 'compact'
                ? 'Switch to Detailed preset cards'
                : 'Switch to Compact preset tiles'
            }
            title={
              viewMode === 'compact'
                ? 'Compact view (title-only tiles) — Click for Detailed cards'
                : 'Detailed view (full cards) — Click for Compact tiles'
            }
            className={`p-1 rounded transition-colors cursor-pointer ${
              viewMode === 'detailed'
                ? 'text-[#e0b455] bg-[#1e1b13] hover:bg-[#262217]'
                : 'text-[#a8a49a] hover:text-[#e0b455] hover:bg-[#1c1c25]'
            }`}
          >
            {viewMode === 'compact' ? (
              <LayoutGrid className="w-3.5 h-3.5" />
            ) : (
              <LayoutList className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setIsCreatingRootFolder((prev) => !prev)}
            aria-label="Create new folder"
            title="New Root Folder"
            className="p-1 rounded text-[#a8a49a] hover:text-[#e0b455] hover:bg-[#1c1c25] transition-colors cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Save Current Button + New Root Folder Input */}
      <div className="p-2.5 space-y-2 border-b border-[#22222c]">
        <button
          type="button"
          onClick={onOpenSavePreset}
          className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md text-xs font-semibold bg-[#1c1c25] border border-[#c89b3c]/45 text-[#e5d8b8] hover:bg-[#c89b3c] hover:text-[#0c0c0e] transition-colors cursor-pointer whitespace-nowrap"
        >
          <BookmarkPlus className="w-3.5 h-3.5 shrink-0" />
          <span>Save Current Setup</span>
        </button>

        {isCreatingRootFolder && (
          <form onSubmit={handleCreateRootSubmit} className="flex items-center gap-1.5">
            <input
              type="text"
              autoFocus
              value={newRootFolderName}
              onChange={(e) => setNewRootFolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setIsCreatingRootFolder(false);
                  setNewRootFolderName('');
                }
              }}
              placeholder="Folder name..."
              aria-label="New folder name"
              className="flex-1 min-w-0 px-2 py-1.5 text-xs rounded bg-[#0c0c10] border border-[#343444] text-[#ecebe6] placeholder:text-[#66645e] focus:border-[#c89b3c] focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Confirm create folder"
              className="p-1.5 rounded bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] cursor-pointer shrink-0"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
          </form>
        )}
      </div>

      {/* Folders & Presets Tree */}
      <div
        onScroll={() => setHoveredTooltip(null)}
        className="flex-1 overflow-y-auto px-2 py-2.5 space-y-1.5"
      >
        {/* Top Root Drop Zone (visible only when dragging a nested subfolder) */}
        {isDraggingNestedFolder && (
          <div
            data-testid="root-drop-zone-top"
            onDragOver={(e) => handleRootZoneDragOver(e, 'top')}
            onDragLeave={() => {
              if (dropIndicator?.kind === 'folder-root-top') setDropIndicator(null);
            }}
            onDrop={(e) => handleRootZoneDrop(e, 'top')}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md border border-dashed text-[11px] font-medium transition-colors ${
              dropIndicator?.kind === 'folder-root-top'
                ? 'border-[#e0b455] bg-[#c89b3c]/20 text-[#f5e6c4]'
                : 'border-[#3a3a4a] bg-[#16161e] text-[#9c9990]'
            }`}
          >
            <ArrowUpToLine className="w-3 h-3 shrink-0" />
            <span>Move folder to Root (top)</span>
          </div>
        )}

        {/* Recursive Folder Tree */}
        <div className="space-y-1.5">
          {rootFolders.map((folder) => renderFolderNode(folder, 0))}
        </div>

        {/* Bottom Root Drop Zone (visible only when dragging a nested subfolder) */}
        {isDraggingNestedFolder && (
          <div
            data-testid="root-drop-zone-bottom"
            onDragOver={(e) => handleRootZoneDragOver(e, 'bottom')}
            onDragLeave={() => {
              if (dropIndicator?.kind === 'folder-root-bottom') setDropIndicator(null);
            }}
            onDrop={(e) => handleRootZoneDrop(e, 'bottom')}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md border border-dashed text-[11px] font-medium transition-colors ${
              dropIndicator?.kind === 'folder-root-bottom'
                ? 'border-[#e0b455] bg-[#c89b3c]/20 text-[#f5e6c4]'
                : 'border-[#3a3a4a] bg-[#16161e] text-[#9c9990]'
            }`}
          >
            <ArrowUpToLine className="w-3 h-3 shrink-0" />
            <span>Move folder to Root</span>
          </div>
        )}

        {/* Unfiled Presets (also serves as drop target while dragging any preset) */}
        {(unfiledPresets.length > 0 || dragItem?.kind === 'preset') && (
          <div
            data-testid="unfiled-drop-zone"
            onDragOver={handleUnfiledDragOver}
            onDragLeave={() => {
              if (dropIndicator?.kind === 'preset-folder' && dropIndicator.folderId === null) {
                setDropIndicator(null);
              }
            }}
            onDrop={handleUnfiledDrop}
            className={`space-y-1.5 pt-2 border-t border-[#22222c] rounded-md transition-colors ${
              dropIndicator?.kind === 'preset-folder' && dropIndicator.folderId === null
                ? 'bg-[#c89b3c]/12 ring-1 ring-[#c89b3c] p-1.5'
                : ''
            }`}
          >
            <div className="text-[11px] font-medium text-[#8f8c83] px-1 flex items-center justify-between">
              <span>Unfiled ({unfiledPresets.length})</span>
              {dragItem?.kind === 'preset' && (
                <span className="text-[10px] font-mono text-[#c89b3c]">Drop to unfile</span>
              )}
            </div>
            {unfiledPresets.length > 0 && (
              <div
                data-testid="unfiled-presets-grid"
                className={viewMode === 'compact' ? 'grid gap-1.5' : 'grid gap-2'}
                style={{
                  gridTemplateColumns:
                    viewMode === 'compact'
                      ? `repeat(auto-fill, minmax(min(100%, ${COMPACT_GRID_MIN_TILE_PX}px), 1fr))`
                      : `repeat(auto-fill, minmax(min(100%, ${DETAILED_GRID_MIN_TILE_PX}px), 1fr))`,
                }}
              >
                {unfiledPresets.map(renderPresetItem)}
              </div>
            )}
          </div>
        )}

        {presets.length === 0 && folders.length === 0 && (
          <p className="text-xs text-[#7a7870] text-center py-6">
            Create a folder or click &ldquo;Save Current Setup&rdquo; to store weighted trade searches.
          </p>
        )}
      </div>

      {/* Backup Export / Import Footer */}
      <div className="p-2.5 border-t border-[#22222c] space-y-1.5 bg-[#0e0e13]">
        {backupStatus && (
          <div
            role="status"
            className={`text-[11px] px-2 py-1.5 rounded border ${
              backupStatus.type === 'success'
                ? 'bg-[#11261e] border-[#245943] text-[#bbf7d0]'
                : 'bg-[#2a1414] border-[#6e2b2b] text-[#fecaca]'
            }`}
          >
            {backupStatus.message}
          </div>
        )}

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center justify-center gap-1 py-1.5 px-1.5 rounded text-[10.5px] font-medium bg-[#181820] border border-[#2a2a36] text-[#c9c6bc] hover:text-[#ecebe6] hover:border-[#3b3b4c] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3 h-3 shrink-0" />
            <span>Export .json</span>
          </button>

          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1 py-1.5 px-1.5 rounded text-[10.5px] font-medium bg-[#181820] border border-[#2a2a36] text-[#c9c6bc] hover:text-[#ecebe6] hover:border-[#3b3b4c] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3 h-3 shrink-0" />
            <span>Import .json</span>
          </button>
        </div>
      </div>
    </div>
  );

  if (!isOpen) return null;

  return (
    <>
      {/* Mobile / Tablet Drawer Backdrop */}
      <div
        className="lg:hidden fixed inset-0 z-40 bg-black/70"
        onClick={onCloseMobile}
        aria-hidden="true"
      />

      {/* Single Mounted Responsive Sidebar / Drawer (full viewport height from top-0 on lg+) */}
      <aside
        ref={asideRef}
        aria-label="Saved Presets and Folders"
        data-testid="presets-sidebar"
        data-sidebar-view={viewMode}
        style={{ ['--presets-sidebar-w' as string]: `${sidebarWidth}px` }}
        className="fixed inset-y-0 left-0 z-50 w-[264px] max-w-[85vw] shadow-2xl lg:shadow-none lg:z-30 lg:sticky lg:top-0 lg:h-screen lg:w-[var(--presets-sidebar-w)] shrink-0"
      >
        <div className="relative h-full w-full">
          {sidebarContent}
          {/* Draggable Horizontal Resize Handle (desktop lg+ only) */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize Saved Presets sidebar"
            aria-valuenow={sidebarWidth}
            data-testid="sidebar-resize-handle"
            onMouseDown={handleResizeMouseDown}
            onDoubleClick={handleResizeDoubleClick}
            title="Drag to resize Saved Presets sidebar · Double-click to reset"
            className="hidden lg:flex items-center justify-center absolute top-0 -right-[3px] bottom-0 w-1.5 cursor-col-resize z-30 group/resizer select-none"
          >
            <div
              className={`h-full w-[2px] transition-colors ${
                isResizing
                  ? 'bg-[#e0b455] shadow-[0_0_8px_rgba(224,180,85,0.65)]'
                  : 'bg-transparent group-hover/resizer:bg-[#c89b3c]/75'
              }`}
            />
          </div>
        </div>
      </aside>

      {/* Customize Folder Modal (Rename + Icon + Color) */}
      <FolderCustomizeModal
        folder={customizingFolder}
        onClose={() => setCustomizingFolderId(null)}
        onSave={(folderId, patch) => onUpdateFolder(folderId, patch)}
      />

      {/* Safe Delete Folder Confirmation Modal */}
      <DeleteFolderModal
        folder={deletingFolder}
        parentFolderName={deletingFolderStats.parentName}
        subfolderCount={deletingFolderStats.subfolderCount}
        totalPresetCount={deletingFolderStats.totalPresetCount}
        onClose={() => setDeletingFolderId(null)}
        onConfirm={(folderId, strategy) => onDeleteFolder(folderId, strategy)}
      />

      {/* Duplicate Preset Modal */}
      <DuplicatePresetModal
        preset={duplicatingPreset}
        folders={folders}
        presets={presets}
        categoryLabel={duplicatingPreset ? getCategoryLabel(duplicatingPreset.categoryId) : ''}
        onClose={() => setDuplicatingPresetId(null)}
        onConfirm={(sourceId, newName, targetFolderId) =>
          onDuplicatePreset(sourceId, newName, targetFolderId)
        }
      />

      {/* Portaled Floating Hover Tooltip Card (Rich summary in Compact view; Note card in Detailed view) */}
      {hoveredTooltip &&
        hoveredPreset &&
        typeof document !== 'undefined' &&
        createPortal(
          (() => {
            const isMeta =
              (hoveredPreset.presetType === 'meta' || hoveredPreset.itemMode === 'meta') &&
              Boolean(hoveredPreset.metaConfig);
            const isCustom =
              !isMeta &&
              (hoveredPreset.presetType === 'custom' || hoveredPreset.itemMode === 'custom') &&
              Boolean(hoveredPreset.customConfig);
            const isUnique =
              !isMeta &&
              !isCustom &&
              hoveredPreset.itemMode === 'unique' &&
              Boolean(hoveredPreset.uniqueConfig);
            const cleanNote = hoveredPreset.note?.trim() ?? '';
            const ev = !isMeta && !isCustom ? pinnedEvaluationsByPresetId?.get(hoveredPreset.id) : undefined;
            const summaryLine = isMeta && hoveredPreset.metaConfig
              ? `${hoveredPreset.metaConfig.selectedMods.length} ${hoveredPreset.metaConfig.selectedMods.length === 1 ? 'mod' : 'mods'} · ${hoveredPreset.metaConfig.gearScopeCategories.length} ${hoveredPreset.metaConfig.gearScopeCategories.length === 1 ? 'slot' : 'slots'} · ${formatDefenseBasesSummary(hoveredPreset.metaConfig.defenseBases, '/')}`
              : isCustom && hoveredPreset.customConfig
                ? `${hoveredPreset.customConfig.itemNameOrBase || (hoveredPreset.customConfig.categoryId ? getCategoryLabel(hoveredPreset.customConfig.categoryId) : 'Any Category')} · ${hoveredPreset.customConfig.rows.length} ${hoveredPreset.customConfig.rows.length === 1 ? 'row' : 'rows'} · ${hoveredPreset.customConfig.formula === 'span' ? 'Span' : 'Standard'} · ${hoveredPreset.customConfig.perfectionPct}%`
                : isUnique && hoveredPreset.uniqueConfig
                  ? `${hoveredPreset.uniqueConfig.uniqueName} (${hoveredPreset.uniqueConfig.baseType}) · ${hoveredPreset.uniqueConfig.selectedStats.length} ${hoveredPreset.uniqueConfig.selectedStats.length === 1 ? 'stat' : 'stats'} · ${hoveredPreset.uniqueConfig.perfectionPct}%`
                  : `${getCategoryLabel(hoveredPreset.categoryId)}${hoveredPreset.baseType?.trim() ? ` · ${hoveredPreset.baseType.trim()}` : ''} · iLvl ${hoveredPreset.maxIlvl} · ${hoveredPreset.selectedMods.length} ${hoveredPreset.selectedMods.length === 1 ? 'mod' : 'mods'}`;

            return (
              <div
                role="tooltip"
                data-testid={viewMode === 'compact' ? 'preset-compact-tooltip' : 'preset-note-tooltip'}
                style={{
                  top: hoveredTooltip.top,
                  left: hoveredTooltip.left,
                }}
                className="fixed pointer-events-none z-[9999] w-[276px] max-w-[calc(100vw-24px)] rounded-lg border border-[#c89b3c]/45 bg-[#121218]/98 shadow-[0_14px_38px_rgba(0,0,0,0.78)] p-3 space-y-1.5"
              >
                <div className="flex items-center gap-1.5 pb-1.5 border-b border-[#24242f]">
                  {viewMode === 'compact' ? (
                    isMeta ? (
                      <span className="px-1 py-0 rounded text-[9px] font-mono font-bold uppercase tracking-wider bg-[#241a3d] border border-[#7c5cc2]/70 text-[#ddd6fe] shrink-0">
                        META
                      </span>
                    ) : isCustom ? (
                      <span className="px-1 py-0 rounded text-[9px] font-mono font-bold uppercase tracking-wider bg-[#132238] border border-[#3b82f6]/60 text-[#93c5fd] shrink-0">
                        CUSTOM
                      </span>
                    ) : isUnique ? (
                      <span className="px-1 py-0 rounded text-[9px] font-mono font-bold uppercase tracking-wider bg-[#2b170c] border border-[#ea580c]/60 text-[#fb923c] shrink-0">
                        UNIQUE
                      </span>
                    ) : (
                      <span className="px-1 py-0 rounded text-[9px] font-mono font-bold uppercase tracking-wider bg-[#1d1c16] border border-[#c89b3c]/50 text-[#e5d8b8] shrink-0">
                        RARE
                      </span>
                    )
                  ) : (
                    <StickyNote className="w-3.5 h-3.5 text-[#c89b3c] shrink-0" />
                  )}
                  <span className="text-xs font-semibold text-[#f0e6cc] truncate">
                    {hoveredPreset.name}
                  </span>
                </div>

                {viewMode === 'compact' && (
                  <div className="text-[11px] text-[#a8a49a] leading-snug">
                    {summaryLine}
                  </div>
                )}

                {viewMode === 'compact' && !isMeta && hoveredPreset.pinnedItem && (
                  <div className="flex items-center justify-between gap-2 rounded bg-[#181713] border border-[#3a321d] px-2 py-1 text-[10.5px]">
                    <span className="inline-flex items-center gap-1 min-w-0 text-[#e0c27d]">
                      <Pin className="w-2.5 h-2.5 text-[#c89b3c] shrink-0" />
                      <span className="truncate">{ev?.itemSummary.name ?? 'Pinned Item'}</span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-[#f0c76b] shrink-0">
                      {ev?.weightedPerfectionPct !== null && ev?.weightedPerfectionPct !== undefined
                        ? `${Math.round(ev.weightedPerfectionPct)}%`
                        : ''}
                      {ev?.weightedPerfectionPct !== null &&
                      ev?.weightedPerfectionPct !== undefined &&
                      ev?.holisticPerfectionPct !== null &&
                      ev?.holisticPerfectionPct !== undefined
                        ? ' · '
                        : ''}
                      {ev?.holisticPerfectionPct !== null && ev?.holisticPerfectionPct !== undefined
                        ? `${Math.round(ev.holisticPerfectionPct)}%`
                        : ''}
                    </span>
                  </div>
                )}

                {cleanNote && (
                  <p className="text-[11.5px] leading-relaxed text-[#d4d1c8] whitespace-pre-wrap break-words">
                    {cleanNote}
                  </p>
                )}
              </div>
            );
          })(),
          document.body
        )}
    </>
  );
};
