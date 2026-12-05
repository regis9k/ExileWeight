import React, { useEffect, useState } from 'react';
import { Check, Palette, X } from 'lucide-react';
import { FolderColorId, FolderIconId, PresetFolder } from '../types/poe2';
import {
  FOLDER_COLORS,
  FOLDER_ICONS,
  getFolderColorTheme,
  getFolderIconComponent,
} from '../utils/folderTheme';

interface FolderCustomizeModalProps {
  folder: PresetFolder | null;
  onClose: () => void;
  onSave: (
    folderId: string,
    patch: { name: string; icon: FolderIconId; color: FolderColorId }
  ) => void;
}

export const FolderCustomizeModal: React.FC<FolderCustomizeModalProps> = ({
  folder,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<FolderIconId>('folder');
  const [color, setColor] = useState<FolderColorId>('slate');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!folder) return;
    setName(folder.name);
    setIcon(folder.icon ?? 'folder');
    setColor(folder.color ?? 'slate');
    setError(null);
  }, [folder]);

  useEffect(() => {
    if (!folder) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [folder, onClose]);

  if (!folder) return null;

  const activeTheme = getFolderColorTheme(color);
  const PreviewIcon = getFolderIconComponent(icon, true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Folder name cannot be empty.');
      return;
    }
    onSave(folder.id, { name: trimmed, icon, color });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="customize-folder-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-sm rounded-xl border border-[#2d2d39] bg-[#131318] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#24242f]">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-[#c89b3c]" />
            <h2
              id="customize-folder-title"
              className="font-display text-sm font-semibold text-[#f0e6cc]"
            >
              Customize Folder
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Customize Folder dialog"
            className="p-1 text-[#9c9990] hover:text-[#ecebe6] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {/* Live Folder Preview */}
          <div className="relative flex items-center gap-2 px-3 py-2 rounded-md bg-[#0e0e13] border border-[#24242f] overflow-hidden">
            {color !== 'slate' && (
              <span
                aria-hidden="true"
                className={`absolute left-0 top-0 bottom-0 w-[3px] ${activeTheme.accentBarClass}`}
              />
            )}
            <PreviewIcon
              className={`w-4 h-4 shrink-0 ${
                color === 'slate' ? activeTheme.openIconClass : activeTheme.iconClass
              }`}
            />
            <span className="text-xs font-medium text-[#ecebe6] truncate">
              {name.trim() || 'Folder Name'}
            </span>
            <span className="ml-auto text-[10px] font-mono text-[#7a7870]">
              {activeTheme.label}
            </span>
          </div>

          {/* Folder Name */}
          <div>
            <label
              htmlFor="customize-folder-name"
              className="block text-[11px] font-medium text-[#b7b4aa] mb-1"
            >
              Folder Name
            </label>
            <input
              id="customize-folder-name"
              type="text"
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              placeholder="Folder name..."
              className="w-full px-3 py-1.5 text-xs rounded bg-[#0c0c10] border border-[#2d2d39] text-[#ecebe6] placeholder:text-[#66645e] focus:border-[#c89b3c] focus:outline-none"
            />
            {error && <p className="mt-1 text-[11px] text-[#f87171]">{error}</p>}
          </div>

          {/* Curated PoE Color Palette */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-medium text-[#b7b4aa]">Color Accent</span>
              <span className="text-[11px] text-[#8f8c83]">{activeTheme.label}</span>
            </div>
            <div className="grid grid-cols-8 gap-1.5" role="radiogroup" aria-label="Folder color">
              {FOLDER_COLORS.map((item) => {
                const selected = color === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={item.label}
                    title={item.label}
                    onClick={() => setColor(item.id)}
                    className={`relative h-7 rounded-md border flex items-center justify-center transition-all cursor-pointer ${
                      selected
                        ? 'border-[#f0e6cc] ring-1 ring-[#c89b3c]/70 scale-105 bg-[#1b1b24]'
                        : 'border-[#292935] bg-[#0e0e13] hover:border-[#444456]'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full flex items-center justify-center"
                      style={{ backgroundColor: item.swatchHex }}
                    >
                      {selected && <Check className="w-2.5 h-2.5 text-[#0c0c0e] stroke-[3]" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Curated RPG Icon Picker */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-medium text-[#b7b4aa]">Icon</span>
              <span className="text-[11px] text-[#8f8c83]">
                {FOLDER_ICONS.find((i) => i.id === icon)?.label ?? 'Folder'}
              </span>
            </div>
            <div className="grid grid-cols-8 gap-1.5" role="radiogroup" aria-label="Folder icon">
              {FOLDER_ICONS.map((entry) => {
                const IconComp = entry.Icon;
                const selected = icon === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={entry.label}
                    title={entry.label}
                    onClick={() => setIcon(entry.id)}
                    className={`h-8 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#c89b3c]/18 border-[#c89b3c] text-[#f0e6cc]'
                        : 'bg-[#0e0e13] border-[#262632] text-[#9c9990] hover:text-[#ecebe6] hover:border-[#3c3c4f]'
                    }`}
                  >
                    <IconComp
                      className={`w-3.5 h-3.5 ${selected ? activeTheme.iconClass : ''}`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#22222c]">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-md text-xs text-[#b7b4aa] hover:text-[#ecebe6] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-md text-xs font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] cursor-pointer"
            >
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
