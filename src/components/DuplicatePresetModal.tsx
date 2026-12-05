import React, { useEffect, useMemo, useState } from 'react';
import { Copy, X } from 'lucide-react';
import { PresetFolder, SavedPreset } from '../types/poe2';
import {
  flattenFoldersForSelect,
  suggestDuplicatePresetName,
} from '../utils/folderTree';

interface DuplicatePresetModalProps {
  preset: SavedPreset | null;
  folders: PresetFolder[];
  presets: SavedPreset[];
  categoryLabel: string;
  onClose: () => void;
  onConfirm: (
    sourcePresetId: string,
    newName: string,
    targetFolderId: string | null
  ) => void;
}

export const DuplicatePresetModal: React.FC<DuplicatePresetModalProps> = ({
  preset,
  folders,
  presets,
  categoryLabel,
  onClose,
  onConfirm,
}) => {
  const flattenedFolders = useMemo(() => flattenFoldersForSelect(folders), [folders]);

  const [name, setName] = useState('');
  const [folderId, setFolderId] = useState<string>('');
  const [userEditedName, setUserEditedName] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!preset) return;
    const validFolderId =
      preset.folderId && folders.some((f) => f.id === preset.folderId)
        ? preset.folderId
        : '';
    const suggested = suggestDuplicatePresetName(
      preset.name,
      validFolderId || null,
      presets,
      folders
    );
    setFolderId(validFolderId);
    setName(suggested);
    setUserEditedName(false);
    setError(null);
  }, [preset?.id]);

  if (!preset) return null;

  const handleFolderChange = (nextFolderValue: string) => {
    setFolderId(nextFolderValue);
    if (!userEditedName) {
      setName(
        suggestDuplicatePresetName(
          preset.name,
          nextFolderValue || null,
          presets,
          folders
        )
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Please enter a name for the duplicated preset.');
      return;
    }
    onConfirm(preset.id, cleanName, folderId || null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="duplicate-preset-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-[#2d2d39] bg-[#131318] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#24242f]">
          <div className="flex items-center gap-2">
            <Copy className="w-4 h-4 text-[#c89b3c]" />
            <h2
              id="duplicate-preset-title"
              className="font-display text-sm font-semibold text-[#f0e6cc]"
            >
              Duplicate Preset
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Duplicate Preset modal"
            className="p-1 text-[#9c9990] hover:text-[#ecebe6] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="text-xs text-[#9c9990] px-3 py-2 rounded bg-[#0e0e13] border border-[#22222c]">
            Cloning <span className="text-[#ecebe6] font-medium">&ldquo;{preset.name}&rdquo;</span> ·{' '}
            {categoryLabel} · iLvl {preset.maxIlvl} · {preset.selectedMods.length}{' '}
            {preset.selectedMods.length === 1 ? 'mod' : 'mods'}
          </div>

          <div>
            <label
              htmlFor="duplicate-preset-name-input"
              className="block text-xs text-[#b7b4aa] mb-1"
            >
              New Preset Name
            </label>
            <input
              id="duplicate-preset-name-input"
              type="text"
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setUserEditedName(true);
                setError(null);
              }}
              onFocus={(e) => e.currentTarget.select()}
              placeholder="Enter duplicated preset name..."
              className="w-full px-3 py-2 text-sm rounded bg-[#0c0c10] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#66645e] focus:border-[#c89b3c] focus:outline-none"
            />
            {error && <p className="mt-1 text-xs text-[#f87171]">{error}</p>}
          </div>

          <div>
            <label
              htmlFor="duplicate-preset-folder-select"
              className="block text-xs text-[#b7b4aa] mb-1"
            >
              Target Folder
            </label>
            <select
              id="duplicate-preset-folder-select"
              value={folderId}
              onChange={(e) => handleFolderChange(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded bg-[#0c0c10] border border-[#2d2d39] text-[#ecebe6] focus:border-[#c89b3c] focus:outline-none"
            >
              <option value="">Unfiled</option>
              {flattenedFolders.map(({ folder, displayLabel }) => (
                <option key={folder.id} value={folder.id}>
                  {displayLabel}
                </option>
              ))}
            </select>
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
              Duplicate Preset
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
