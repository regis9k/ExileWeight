import React, { useEffect, useRef, useState } from 'react';
import { ChevronUp, ExternalLink, Wrench } from 'lucide-react';
import { APP_VERSION, formatVersionTooltip } from '../version';

const MAINTAINER_LINKS = [
  {
    label: 'Gemini Chat',
    href: 'https://gemini.google.com/app/36234a351769422f?hl=pl',
  },
  {
    label: 'Google AI Studio',
    href: 'https://aistudio.google.com/apps/2aa1d9e4-a733-4b21-bd95-f004c5f4da70?showAssistant=true&showPreview=true',
  },
  {
    label: 'Vercel',
    href: 'https://vercel.com/regis9k/exileweight',
  },
  {
    label: 'GitHub',
    href: 'https://github.com/regis9k/ExileWeight',
  },
] as const;

export const AppFooter: React.FC = () => {
  const [devOpen, setDevOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const versionTooltip = formatVersionTooltip();

  useEffect(() => {
    if (!devOpen) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDevOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDevOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [devOpen]);

  return (
    <footer className="border-t border-[#20202b] bg-[#101015] px-4 sm:px-6 py-2.5 text-[11px] text-[#7a7870]">
      <div className="max-w-[1680px] mx-auto flex flex-wrap items-center justify-between gap-2">
        <p className="leading-snug">
          Data via RePoE, Path of Building PoE 2 &amp; Exiled Exchange 2 · Not affiliated with
          Grinding Gear Games.
        </p>

        <div className="flex items-center gap-2 shrink-0">
          <span
            title={versionTooltip}
            aria-label={versionTooltip}
            className="font-mono text-[11px] text-[#6d6b64] hover:text-[#a8a59b] transition-colors cursor-default select-none"
          >
            v{APP_VERSION}
          </span>

          <div ref={dropdownRef} className="relative shrink-0">
            {devOpen && (
              <div
                role="menu"
                aria-label="Maintainer tools"
                className="absolute bottom-full right-0 mb-2 w-48 rounded-lg border border-[#2d2d39] bg-[#14141b] shadow-2xl py-1 z-40"
              >
                {MAINTAINER_LINKS.map((link) => (
                  <a
                    key={link.label}
                    role="menuitem"
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setDevOpen(false)}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs text-[#b7b4aa] hover:text-[#f0e6cc] hover:bg-[#1f1f2b] transition-colors"
                  >
                    <span>{link.label}</span>
                    <ExternalLink className="w-3 h-3 text-[#6f6d66] shrink-0" />
                  </a>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setDevOpen((prev) => !prev)}
              aria-expanded={devOpen}
              aria-haspopup="menu"
              aria-label="Maintainer tools"
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[#7a7870] hover:text-[#c9c6bc] hover:bg-[#191922] border border-transparent hover:border-[#2a2a36] transition-colors cursor-pointer"
            >
              <Wrench className="w-3 h-3" />
              <span>Dev</span>
              <ChevronUp
                className={`w-3 h-3 transition-transform ${devOpen ? 'rotate-180 text-[#c89b3c]' : ''}`}
              />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
