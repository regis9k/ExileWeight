import React, { useEffect, useState } from 'react';
import {
  HardDrive,
  HelpCircle,
  Link2,
  Scale,
  ShieldCheck,
  X,
} from 'lucide-react';

interface WelcomeGuideModalProps {
  isOpen: boolean;
  defaultDontShowAgain: boolean;
  onClose: (dontShowAgain: boolean) => void;
}

export const WelcomeGuideModal: React.FC<WelcomeGuideModalProps> = ({
  isOpen,
  defaultDontShowAgain,
  onClose,
}) => {
  const [dontShowAgain, setDontShowAgain] = useState(defaultDontShowAgain);

  useEffect(() => {
    if (isOpen) {
      setDontShowAgain(defaultDontShowAgain);
    }
  }, [isOpen, defaultDontShowAgain]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose(dontShowAgain);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, dontShowAgain, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-guide-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
      onClick={() => onClose(dontShowAgain)}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-[#2d2d39] bg-[#131318] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#24242f] bg-[#101015]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#c89b3c]/15 border border-[#c89b3c]/40 flex items-center justify-center shrink-0">
              <HelpCircle className="w-4 h-4 text-[#e0b455]" />
            </div>
            <div>
              <h2
                id="welcome-guide-title"
                className="font-display text-base font-semibold text-[#f0e6cc]"
              >
                Welcome to ExileWeight
              </h2>
              <p className="text-[11.5px] text-[#9c9990]">
                Quick Start · Path of Exile 2 Weighted Sum Trade Builder
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onClose(dontShowAgain)}
            aria-label="Close Welcome Guide"
            className="p-1.5 rounded text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#1f1f28] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4 Concise Guide Blocks */}
        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-lg border border-[#242432] bg-[#0e0e13] p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#e5d8b8]">
              <Scale className="w-3.5 h-3.5 text-[#c89b3c] shrink-0" />
              <span>Normalized Weights (100 pts = 1× T1)</span>
            </div>
            <p className="text-[11.5px] leading-relaxed text-[#a8a49a]">
              Every mod is auto-scaled so a perfect max-ilvl T1 roll scores{' '}
              <span className="font-mono text-[#ecebe6]">100 pts</span>. Default{' '}
              <span className="font-mono text-[#e0b455]">480 pts</span> (6 mods at 80%) finds
              items with roughly five strong T1-equivalent rolls.
            </p>
          </div>

          <div className="rounded-lg border border-[#242432] bg-[#0e0e13] p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#e5d8b8]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
              <span>Weighted vs. Required (REQ)</span>
            </div>
            <p className="text-[11.5px] leading-relaxed text-[#a8a49a]">
              Toggle <span className="font-mono text-[#34d399]">REQ</span> (with an optional{' '}
              <span className="font-mono text-[#ecebe6]">Min</span>) on any selected stat to make
              it mandatory. Set Multiplier to <span className="font-mono text-[#ecebe6]">0</span>{' '}
              to enforce a prerequisite without adding it to the Weighted Sum.
            </p>
          </div>

          <div className="rounded-lg border border-[#242432] bg-[#0e0e13] p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#e5d8b8]">
              <Link2 className="w-3.5 h-3.5 text-[#fbbf24] shrink-0" />
              <span>Duplicate Trade IDs (2 IDs badge)</span>
            </div>
            <p className="text-[11.5px] leading-relaxed text-[#a8a49a]">
              Some PoE 2 stats share identical Trade text (such as local vs. global{' '}
              <span className="font-mono text-[#ecebe6]">#% increased Spirit</span>). Click the
              link icon or <span className="font-mono text-[#fbbf24]">2 IDs</span> badge on a mod
              to swap its Trade Stat ID anytime.
            </p>
          </div>

          <div className="rounded-lg border border-[#242432] bg-[#0e0e13] p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#e5d8b8]">
              <HardDrive className="w-3.5 h-3.5 text-[#93c5fd] shrink-0" />
              <span>Local Storage &amp; Backups</span>
            </div>
            <p className="text-[11.5px] leading-relaxed text-[#a8a49a]">
              Folders, presets, and custom mappings are stored privately in your browser — no login
              required. Use <span className="font-mono text-[#ecebe6]">Export .json</span> in the
              sidebar to back up or transfer your setups.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#24242f] bg-[#101015] flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-[#b7b4aa] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="accent-[#c89b3c] h-3.5 w-3.5 cursor-pointer"
            />
            <span>Don&apos;t show again</span>
          </label>

          <button
            type="button"
            onClick={() => onClose(dontShowAgain)}
            className="px-4 py-2 rounded-md text-xs font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c] transition-colors cursor-pointer whitespace-nowrap"
          >
            Got it, start building
          </button>
        </div>
      </div>
    </div>
  );
};
