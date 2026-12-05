import React, { useEffect, useMemo, useState } from 'react';
import { BookmarkPlus, X } from 'lucide-react';
import { DefenseSubtype, ItemCategoryMeta, PresetFolder } from '../types/poe2';
import { flattenFoldersForSelect } from '../utils/folderTree';

interface SavePresetModalProps {
  isOpen: boolean;
  folders: PresetFolder[];
  category: ItemCategoryMeta;
  defenseSubtype: DefenseSubtype;
  baseType?: string;
  maxIlvl: number;
  selectedCount: number;
  onClose: () => void;
  onSave: (name: string, folderId: string | null) => void;
  onCreateFolder: (name: string, parentId?: string | null) => string;
}

export const SavePresetModal: React.FC<SavePresetModalProps> = ({
  isOpen,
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
  const [folderId, setFolderId] = useState<string>(flattenedFolders[0]?.folder.id ?? '');
  const [inlineFolderName, setInlineFolderName] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (folderId && !folders.some((f) => f.id === folderId)) {
      setFolderId(flattenedFolders[0]?.folder.id ?? '');
    } else if (!folderId && flattenedFolders.length > 0) {
      setFolderId(flattenedFolders[0].folder.id);
    }
  }, [isOpen, folders, flattenedFolders, folderId]);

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

    onSave(cleanName, finalFolderId);
    setName('');
    setInlineFolderName('');
    setShowNewFolder(false);
    setError(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-preset-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-[#2d2d39] bg-[#131318] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#24242f]">
          <div className="flex items-center gap-2">
            <BookmarkPlus className="w-4 h-4 text-[#c89b3c]" />
            <h2 id="save-preset-title" className="font-display text-sm font-semibold text-[#f0e6cc]">
              Save Weighted Trade Preset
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

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="text-xs text-[#9c9990] px-3 py-2 rounded bg-[#0e0e13] border border-[#22222c]">
            {category.label}
            {category.hasDefenseSubtypes ? ` (${defenseSubtype.toUpperCase()})` : ''}
            {baseType?.trim() ? ` · ${baseType.trim()}` : ''} · Max iLvl {maxIlvl} ·{' '}
            {selectedCount} selected {selectedCount === 1 ? 'mod' : 'mods'}
          </div>

          <div>
            <label htmlFor="preset-name-input" className="block text-xs text-[#b7b4aa] mb-1">
              Preset Name
            </label>
            <input
              id="preset-name-input"
              type="text"
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              placeholder={`e.g. Endgame ${category.label} Search`}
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

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-md text-xs text-[#b7b4aa] hover:text-[#ecebe6] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-md text-xs font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] cursor-pointer"
            >
              Save Preset
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
