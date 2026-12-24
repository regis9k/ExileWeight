import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookmarkPlus, Pencil, RefreshCw, X } from 'lucide-react';
import {
  AppItemMode,
  DefenseSubtype,
  ItemCategoryMeta,
  PresetFolder,
  SavedPreset,
} from '../types/poe2';
import { flattenFoldersForSelect } from '../utils/folderTree';
import { formatDefenseBasesSummary } from '../utils/metaPresetEngine';
import { MAX_PRESET_NOTE_LENGTH } from '../utils/presetsStorage';

export type PresetModalMode = 'create' | 'edit' | 'overwrite';

interface SavePresetModalProps {
  isOpen: boolean;
  mode?: PresetModalMode;
  targetPreset?: SavedPreset | null;
  defaultName?: string;
  defaultNote?: string;
  itemMode?: AppItemMode;
  uniqueSummary?: {
    uniqueName: string;
    baseType: string;
    statCount: number;
    perfectionPct: number;
  } | null;
  metaSummary?: {
    modCount: number;
    weightedCount: number;
    notCount: number;
    slotCount: number;
    defenseSummary: string;
  } | null;
  customSummary?: {
    subject: string;
    rowCount: number;
    mappedCount: number;
    manualCount: number;
    formulaLabel: string;
  } | null;
  folders: PresetFolder[];
  category: ItemCategoryMeta;
  defenseSubtype: DefenseSubtype;
  baseType?: string;
  maxIlvl: number;
  selectedCount: number;
  onClose: () => void;
  onSave: (name: string, folderId: string | null, note: string) => void;
  onCreateFolder: (name: string, parentId?: string | null) => string;
}

export const SavePresetModal: React.FC<SavePresetModalProps> = ({
  isOpen,
  mode = 'create',
  targetPreset = null,
  defaultName = '',
  defaultNote = '',
  itemMode = 'rare',
  uniqueSummary = null,
  metaSummary = null,
  customSummary = null,
  folders,
  category,
  defenseSubtype,
  baseType,
  maxIlvl,
  selectedCount,
  onClose,
  onSave,
  onCreateFolder,
}) => {
  const flattenedFolders = useMemo(() => flattenFoldersForSelect(folders), [folders]);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [folderId, setFolderId] = useState<string>(flattenedFolders[0]?.folder.id ?? '');
  const [inlineFolderName, setInlineFolderName] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const noteInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if ((mode === 'edit' || mode === 'overwrite') && targetPreset) {
      setName(targetPreset.name);
      setNote(targetPreset.note ?? '');
      const hasFolder = Boolean(
        targetPreset.folderId && folders.some((f) => f.id === targetPreset.folderId)
      );
      setFolderId(hasFolder ? targetPreset.folderId! : '');
    } else {
      setName(defaultName);
      setNote(defaultNote.slice(0, MAX_PRESET_NOTE_LENGTH));
      setFolderId((prev) => {
        if (prev && folders.some((f) => f.id === prev)) return prev;
        return flattenedFolders[0]?.folder.id ?? '';
      });
    }
    setInlineFolderName('');
    setShowNewFolder(false);
    setError(null);

    const frameId = window.requestAnimationFrame(() => {
      const input = nameInputRef.current;
      if (input) {
        input.focus();
        input.select();
      }
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [isOpen, mode, targetPreset, defaultName, defaultNote, folders, flattenedFolders]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Please enter a name for this preset.');
      return;
    }

    let finalFolderId: string | null = folderId || null;
    if (showNewFolder && inlineFolderName.trim()) {
      finalFolderId = onCreateFolder(inlineFolderName.trim(), null);
    }

    const cleanNote = note.trim().slice(0, MAX_PRESET_NOTE_LENGTH);
    onSave(cleanName, finalFolderId, cleanNote);
    setName('');
    setNote('');
    setInlineFolderName('');
    setShowNewFolder(false);
    setError(null);
    onClose();
  };

  const modalTitle =
    mode === 'edit'
      ? 'Edit Saved Preset'
      : mode === 'overwrite'
        ? 'Update Preset with Current Setup'
        : itemMode === 'meta'
          ? 'Save Meta-Preset'
          : itemMode === 'custom'
            ? 'Save Custom Weight Preset'
            : 'Save Weighted Trade Preset';

  const submitLabel =
    mode === 'edit'
      ? 'Save Changes'
      : mode === 'overwrite'
        ? 'Update Preset'
        : itemMode === 'meta'
          ? 'Save Meta-Preset'
          : 'Save Preset';

  const summaryBase = mode === 'edit' && targetPreset ? targetPreset.baseType : baseType;
  const summaryIlvl = mode === 'edit' && targetPreset ? targetPreset.maxIlvl : maxIlvl;
  const summaryModCount =
    mode === 'edit' && targetPreset ? targetPreset.selectedMods.length : selectedCount;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-preset-title"
      data-testid="save-preset-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-[#2d2d39] bg-[#131318] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#24242f]">
          <div className="flex items-center gap-2">
            {mode === 'edit' ? (
              <Pencil className="w-4 h-4 text-[#c89b3c]" />
            ) : mode === 'overwrite' ? (
              <RefreshCw className="w-4 h-4 text-[#34d399]" />
            ) : (
              <BookmarkPlus className="w-4 h-4 text-[#c89b3c]" />
            )}
            <h2 id="save-preset-title" className="font-display text-sm font-semibold text-[#f0e6cc]">
              {modalTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Save Preset modal"
            className="p-1 text-[#9c9990] hover:text-[#ecebe6] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          <div className="text-xs text-[#9c9990] px-3 py-2 rounded bg-[#0e0e13] border border-[#22222c]">
            {mode === 'overwrite' && (
              <span className="text-[#34d399] font-medium mr-1.5">New setup:</span>
            )}
            {mode === 'edit' &&
            (targetPreset?.presetType === 'meta' || targetPreset?.itemMode === 'meta') &&
            targetPreset.metaConfig ? (
              <>
                <span className="px-1 py-0 mr-1.5 rounded text-[9.5px] font-mono font-bold uppercase bg-[#241a3d] border border-[#7c5cc2]/70 text-[#ddd6fe]">
                  META
                </span>
                <span className="text-[#ddd6fe] font-medium">Build Mod Pool</span> ·{' '}
                {targetPreset.metaConfig.selectedMods.length}{' '}
                {targetPreset.metaConfig.selectedMods.length === 1 ? 'mod' : 'mods'} ·{' '}
                {targetPreset.metaConfig.gearScopeCategories.length}{' '}
                {targetPreset.metaConfig.gearScopeCategories.length === 1 ? 'slot' : 'slots'} ·{' '}
                {formatDefenseBasesSummary(targetPreset.metaConfig.defenseBases, '/')}
              </>
            ) : mode !== 'edit' && itemMode === 'meta' && metaSummary ? (
              <>
                <span className="px-1 py-0 mr-1.5 rounded text-[9.5px] font-mono font-bold uppercase bg-[#241a3d] border border-[#7c5cc2]/70 text-[#ddd6fe]">
                  META
                </span>
                <span className="text-[#ddd6fe] font-medium">Build Mod Pool</span> ·{' '}
                {metaSummary.modCount} {metaSummary.modCount === 1 ? 'mod' : 'mods'} (
                {metaSummary.weightedCount}W
                {metaSummary.notCount > 0 ? ` / ${metaSummary.notCount} NOT` : ''}) ·{' '}
                {metaSummary.slotCount} {metaSummary.slotCount === 1 ? 'slot' : 'slots'} ·{' '}
                {metaSummary.defenseSummary}
              </>
            ) : mode === 'edit' && targetPreset?.itemMode === 'unique' && targetPreset.uniqueConfig ? (
              <>
                <span className="px-1 py-0 mr-1.5 rounded text-[9.5px] font-mono font-bold uppercase bg-[#2b170c] border border-[#ea580c]/60 text-[#fb923c]">
                  UNIQUE
                </span>
                <span className="text-[#f4b06b] font-medium">
                  {targetPreset.uniqueConfig.uniqueName}
                </span>{' '}
                · {targetPreset.uniqueConfig.baseType} ·{' '}
                {targetPreset.uniqueConfig.selectedStats.length} stats ·{' '}
                {targetPreset.uniqueConfig.perfectionPct}%
              </>
            ) : mode !== 'edit' && itemMode === 'unique' && uniqueSummary ? (
              <>
                <span className="px-1 py-0 mr-1.5 rounded text-[9.5px] font-mono font-bold uppercase bg-[#2b170c] border border-[#ea580c]/60 text-[#fb923c]">
                  UNIQUE
                </span>
                <span className="text-[#f4b06b] font-medium">{uniqueSummary.uniqueName}</span> ·{' '}
                {uniqueSummary.baseType} · {uniqueSummary.statCount}{' '}
                {uniqueSummary.statCount === 1 ? 'stat' : 'stats'} · {uniqueSummary.perfectionPct}%
              </>
            ) : mode === 'edit' &&
              (targetPreset?.presetType === 'custom' || targetPreset?.itemMode === 'custom') &&
              targetPreset.customConfig ? (
              <>
                <span className="px-1 py-0 mr-1.5 rounded text-[9.5px] font-mono font-bold uppercase bg-[#132238] border border-[#3b82f6]/60 text-[#93c5fd]">
                  CUSTOM
                </span>
                <span className="text-[#93c5fd] font-medium">
                  {targetPreset.customConfig.itemNameOrBase || 'Custom Sheet'}
                </span>{' '}
                · {targetPreset.customConfig.rows.length}{' '}
                {targetPreset.customConfig.rows.length === 1 ? 'row' : 'rows'} ·{' '}
                {targetPreset.customConfig.formula === 'span' ? 'Span' : 'Standard'}
              </>
            ) : mode !== 'edit' && itemMode === 'custom' && customSummary ? (
              <>
                <span className="px-1 py-0 mr-1.5 rounded text-[9.5px] font-mono font-bold uppercase bg-[#132238] border border-[#3b82f6]/60 text-[#93c5fd]">
                  CUSTOM
                </span>
                <span className="text-[#93c5fd] font-medium">{customSummary.subject}</span> ·{' '}
                {customSummary.rowCount} {customSummary.rowCount === 1 ? 'row' : 'rows'} (
                {customSummary.mappedCount} DB
                {customSummary.manualCount > 0 ? ` / ${customSummary.manualCount} manual` : ''}) ·{' '}
                {customSummary.formulaLabel}
              </>
            ) : (
              <>
                {category.label}
                {mode !== 'edit' && category.hasDefenseSubtypes
                  ? ` (${defenseSubtype.toUpperCase()})`
                  : ''}
                {summaryBase?.trim() ? ` · ${summaryBase.trim()}` : ''} · Max iLvl {summaryIlvl} ·{' '}
                {summaryModCount} selected {summaryModCount === 1 ? 'mod' : 'mods'}
              </>
            )}
          </div>

          <div>
            <label htmlFor="preset-name-input" className="block text-xs text-[#b7b4aa] mb-1">
              Preset Name
            </label>
            <input
              ref={nameInputRef}
              id="preset-name-input"
              data-testid="preset-name-input"
              type="text"
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              placeholder={
                itemMode === 'meta'
                  ? 'e.g. Build Pool · DEX/INT (24m)'
                  : itemMode === 'custom'
                    ? 'e.g. Custom · Heart of the Well (4m)'
                    : itemMode === 'unique' && uniqueSummary
                      ? `e.g. ${uniqueSummary.uniqueName} (${uniqueSummary.perfectionPct}%+)`
                      : `e.g. Endgame ${category.label} Search`
              }
              className="w-full px-3 py-2 text-sm rounded bg-[#0c0c10] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#66645e] focus:border-[#c89b3c] focus:outline-none"
            />
            {error && <p className="mt-1 text-xs text-[#f87171]">{error}</p>}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="preset-folder-select" className="text-xs text-[#b7b4aa]">
                Folder
              </label>
              <button
                type="button"
                onClick={() => setShowNewFolder((prev) => !prev)}
                className="text-[11px] text-[#c89b3c] hover:underline cursor-pointer"
              >
                {showNewFolder ? 'Select existing folder' : '+ New folder'}
              </button>
            </div>

            {showNewFolder ? (
              <input
                type="text"
                value={inlineFolderName}
                onChange={(e) => setInlineFolderName(e.target.value)}
                placeholder="New folder name..."
                aria-label="New folder name for preset"
                className="w-full px-3 py-2 text-xs rounded bg-[#0c0c10] border border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
              />
            ) : (
              <select
                id="preset-folder-select"
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded bg-[#0c0c10] border border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
              >
                <option value="">Unfiled</option>
                {flattenedFolders.map(({ folder, displayLabel }) => (
                  <option key={folder.id} value={folder.id}>
                    {displayLabel}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="preset-note-input" className="text-xs text-[#b7b4aa]">
                Note (optional)
              </label>
              <div className="flex items-center gap-2">
                {note.length > 0 && (
                  <button
                    type="button"
                    data-testid="preset-note-clear-btn"
                    onClick={() => {
                      setNote('');
                      noteInputRef.current?.focus();
                    }}
                    className="text-[11px] text-[#9c9990] hover:text-[#f87171] transition-colors cursor-pointer"
                  >
                    Clear
                  </button>
                )}
                <span className="text-[10.5px] font-mono tabular-nums text-[#7a7870]">
                  {note.length}/{MAX_PRESET_NOTE_LENGTH}
                </span>
              </div>
            </div>
            <textarea
              ref={noteInputRef}
              id="preset-note-input"
              data-testid="preset-note-input"
              rows={3}
              maxLength={MAX_PRESET_NOTE_LENGTH}
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, MAX_PRESET_NOTE_LENGTH))}
              placeholder="e.g. Swap after amulet upgrade, watch Int cap..."
              className="w-full px-3 py-2 text-xs rounded bg-[#0c0c10] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#66645e] focus:border-[#c89b3c] focus:outline-none resize-none leading-relaxed"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-md text-xs text-[#b7b4aa] hover:text-[#ecebe6] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="save-preset-submit-btn"
              disabled={!name.trim()}
              className="px-4 py-2 rounded-md text-xs font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
