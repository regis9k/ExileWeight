import React, { useEffect } from 'react';
import { GitMerge, Replace, Upload, X } from 'lucide-react';
import { BackupPayload } from '../types/poe2';

interface ImportBackupModalProps {
  pendingBackup: BackupPayload | null;
  existingFolderCount: number;
  existingPresetCount: number;
  onClose: () => void;
  onMerge: () => void;
  onReplace: () => void;
}

export const ImportBackupModal: React.FC<ImportBackupModalProps> = ({
  pendingBackup,
  existingFolderCount,
  existingPresetCount,
  onClose,
  onMerge,
  onReplace,
}) => {
  useEffect(() => {
    if (!pendingBackup) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingBackup, onClose]);

  if (!pendingBackup) return null;

  const importedFolders = pendingBackup.folders.length;
  const importedPresets = pendingBackup.presets.length;
  const importedCustomMods = pendingBackup.customMods?.length ?? 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-backup-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-[#2d2d39] bg-[#131318] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#24242f]">
          <div className="flex items-center gap-2">
            <Upload className="w-4 h-4 text-[#c89b3c]" />
            <h2
              id="import-backup-title"
              className="font-display text-sm font-semibold text-[#f0e6cc]"
            >
              Import Presets Backup (.json)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cancel import"
            className="p-1 rounded text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#1f1f28] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <div className="rounded-lg border border-[#242432] bg-[#0e0e13] px-3.5 py-2.5 text-xs text-[#b7b4aa] space-y-1">
            <div>
              <span className="text-[#8f8c83]">File contains: </span>
              <span className="font-mono text-[#ecebe6]">
                {importedFolders} {importedFolders === 1 ? 'folder' : 'folders'} ·{' '}
                {importedPresets} {importedPresets === 1 ? 'preset' : 'presets'}
                {importedCustomMods > 0
                  ? ` · ${importedCustomMods} custom ${importedCustomMods === 1 ? 'mod' : 'mods'}`
                  : ''}
              </span>
            </div>
            <div>
              <span className="text-[#8f8c83]">Currently saved: </span>
              <span className="font-mono text-[#dcd9d0]">
                {existingFolderCount} {existingFolderCount === 1 ? 'folder' : 'folders'} ·{' '}
                {existingPresetCount} {existingPresetCount === 1 ? 'preset' : 'presets'}
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onMerge}
              className="w-full text-left rounded-lg border border-[#c89b3c]/55 bg-[#c89b3c]/10 hover:bg-[#c89b3c]/18 p-3.5 transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[#f5e6c4]">
                <GitMerge className="w-4 h-4 text-[#e0b455] shrink-0" />
                <span>Merge into existing</span>
                <span className="ml-auto text-[10px] font-mono uppercase tracking-wider text-[#e0b455]">
                  Recommended
                </span>
              </div>
              <p className="mt-1 text-[11.5px] text-[#b7b4aa] leading-relaxed">
                Keep all current folders and presets, and add the imported items alongside them with
                nested subfolders intact.
              </p>
            </button>

            <button
              type="button"
              onClick={onReplace}
              className="w-full text-left rounded-lg border border-[#3a2428] bg-[#1a1215] hover:border-[#7a333c] hover:bg-[#231519] p-3.5 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[#fecaca]">
                <Replace className="w-4 h-4 text-[#f87171] shrink-0" />
                <span>Replace all</span>
              </div>
              <p className="mt-1 text-[11.5px] text-[#a89496] leading-relaxed">
                Overwrite your current folders, presets, and custom settings with the exact contents
                of this backup file.
              </p>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#24242f] bg-[#101015] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-md text-xs text-[#b7b4aa] hover:text-[#ecebe6] hover:bg-[#1c1c25] transition-colors cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
