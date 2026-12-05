import React, { useEffect } from 'react';
import { AlertTriangle, FolderUp, Trash2, X } from 'lucide-react';
import { PresetFolder } from '../types/poe2';

interface DeleteFolderModalProps {
  folder: PresetFolder | null;
  parentFolderName: string | null;
  subfolderCount: number;
  totalPresetCount: number;
  onClose: () => void;
  onConfirm: (folderId: string, strategy: 'move-to-parent' | 'delete-all') => void;
}

export const DeleteFolderModal: React.FC<DeleteFolderModalProps> = ({
  folder,
  parentFolderName,
  subfolderCount,
  totalPresetCount,
  onClose,
  onConfirm,
}) => {
  useEffect(() => {
    if (!folder) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [folder, onClose]);

  if (!folder) return null;

  const destinationLabel = parentFolderName ? `"${parentFolderName}"` : 'Root / Unfiled';
  const summaryParts: string[] = [];
  if (subfolderCount > 0) {
    summaryParts.push(`${subfolderCount} ${subfolderCount === 1 ? 'subfolder' : 'subfolders'}`);
  }
  if (totalPresetCount > 0) {
    summaryParts.push(`${totalPresetCount} ${totalPresetCount === 1 ? 'preset' : 'presets'}`);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-folder-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-[#2d2d39] bg-[#131318] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#24242f]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#f59e0b]" />
            <h2
              id="delete-folder-title"
              className="font-display text-sm font-semibold text-[#f0e6cc]"
            >
              Delete Folder
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Delete Folder dialog"
            className="p-1 text-[#9c9990] hover:text-[#ecebe6] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="space-y-1.5">
            <p className="text-xs text-[#ecebe6] leading-relaxed">
              Folder <span className="font-semibold text-[#f0e6cc]">&ldquo;{folder.name}&rdquo;</span>{' '}
              contains <span className="font-mono text-[#e0b455]">{summaryParts.join(' and ')}</span>.
            </p>
            <p className="text-xs text-[#9c9990] leading-relaxed">
              Choose whether to safely move its contents up to {destinationLabel} or permanently delete
              everything inside.
            </p>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                onConfirm(folder.id, 'move-to-parent');
                onClose();
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-left bg-[#1a1a23] border border-[#c89b3c]/50 hover:bg-[#23232f] hover:border-[#c89b3c] transition-colors cursor-pointer"
            >
              <FolderUp className="w-4 h-4 text-[#e0b455] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#f0e6cc]">
                  Move contents to {destinationLabel}
                </div>
                <div className="text-[11px] text-[#9c9990]">
                  Deletes only this folder; preserves all subfolders and presets.
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onConfirm(folder.id, 'delete-all');
                onClose();
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-left bg-[#231417] border border-[#7f2d34]/70 hover:bg-[#2f181c] hover:border-[#dc4c58] transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4 text-[#f87171] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#fecaca]">
                  Delete folder &amp; all contents
                </div>
                <div className="text-[11px] text-[#d69fa5]">
                  Permanently removes this folder and all {summaryParts.join(' & ')}.
                </div>
              </div>
            </button>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-md text-xs text-[#b7b4aa] hover:text-[#ecebe6] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
