import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Download,
  Layers,
  X,
} from 'lucide-react';
import { APP_VERSION } from '../version';
import { buildTradeOverlayUserscript } from '../utils/tradeOverlayUserscript';

interface TradeOverlayModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TradeOverlayModal: React.FC<TradeOverlayModalProps> = ({ isOpen, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const scriptCode = useMemo(() => buildTradeOverlayUserscript(APP_VERSION), []);

  useEffect(() => {
    if (!isOpen) {
      setCopied(false);
      setShowPreview(false);
      return;
    }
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

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(scriptCode);
      } else {
        const el = document.createElement('textarea');
        el.value = scriptCode;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      const el = document.createElement('textarea');
      el.value = scriptCode;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2600);
      } finally {
        document.body.removeChild(el);
      }
    }
  };

  const handleDownload = () => {
    const blob = new Blob([scriptCode], { type: 'application/javascript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'exileweight-trade-overlay.user.js';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="trade-overlay-modal-title"
      data-testid="trade-overlay-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-lg bg-[#12121a] border border-[#2d2d3c] shadow-2xl overflow-hidden text-[#ecebe6]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#232330] bg-[#161620]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Layers className="w-4 h-4 text-[#e0b455] shrink-0" />
              <h2
                id="trade-overlay-modal-title"
                className="font-display text-[15px] font-bold tracking-wide text-[#f4ead0]"
              >
                PoE 2 Trade Overlay — Tampermonkey
              </h2>
              <span
                data-testid="trade-overlay-version-badge"
                className="px-1.5 py-0.5 rounded bg-[#c89b3c]/20 border border-[#c89b3c]/50 text-[10.5px] font-mono font-semibold text-[#f5d07a]"
              >
                v{APP_VERSION}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#9c9990]">
              Shows live item percentages directly on <span className="font-mono text-[#d4d1c8]">pathofexile.com/trade2</span>{' '}
              from ExileWeight&apos;s <span className="font-mono text-[#e0b455]">#ew=</span> link hash (never sent to GGG servers).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Trade Overlay modal"
            className="p-1 rounded text-[#8c8980] hover:text-[#ecebe6] hover:bg-[#232330] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Compact Visual Sample Preview */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-md bg-[#0e0e15] border border-[#252534]">
            <span className="text-[11px] text-[#9c9990]">Bottom bar preview on Trade cards:</span>
            <span
              data-testid="trade-overlay-sample-pill"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#14141d] border border-[#c89b3c]/55 font-mono text-[11.5px] tabular-nums"
            >
              <span className="text-[#f0c76b] font-semibold">Mods 68%</span>
              <span className="text-[#5c5952]">·</span>
              <span className="text-[#f0c76b] font-semibold">EV 65%</span>
              <span className="text-[#5c5952]">·</span>
              <span className="text-[#e0b455] font-bold">Hyb 67%</span>
            </span>
          </div>

          {/* 3-Step Setup / Update Instructions */}
          <ol className="space-y-2.5 text-xs text-[#d6d3ca] leading-relaxed">
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 w-5 h-5 rounded-full bg-[#1d1d29] border border-[#c89b3c]/50 text-[#f0c76b] font-mono text-[11px] font-semibold inline-flex items-center justify-center shrink-0">
                1
              </span>
              <span>
                Install the <strong className="text-[#f4ead0]">Tampermonkey</strong> extension in Chrome{' '}
                <span className="text-[#8e8b82]">(skip if already installed)</span>.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 w-5 h-5 rounded-full bg-[#1d1d29] border border-[#c89b3c]/50 text-[#f0c76b] font-mono text-[11px] font-semibold inline-flex items-center justify-center shrink-0">
                2
              </span>
              <span>
                Click <strong className="text-[#f4ead0]">Copy Userscript</strong> below → open Tampermonkey →{' '}
                <strong className="text-[#f4ead0]">Create a new script</strong>{' '}
                <span className="text-[#8e8b82]">
                  (or open your existing <span className="font-mono text-[#c4c1b8]">ExileWeight Trade Overlay</span> script to update it)
                </span>{' '}
                → select all (<span className="font-mono text-[#ecebe6]">Ctrl+A</span>), paste (
                <span className="font-mono text-[#ecebe6]">Ctrl+V</span>), and save (
                <span className="font-mono text-[#ecebe6]">Ctrl+S</span>).
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 w-5 h-5 rounded-full bg-[#1d1d29] border border-[#c89b3c]/50 text-[#f0c76b] font-mono text-[11px] font-semibold inline-flex items-center justify-center shrink-0">
                3
              </span>
              <span>
                Open any search from ExileWeight (<strong className="text-[#f4ead0]">Open in PoE 2 Trade</strong> or{' '}
                <span className="font-mono text-[#ecebe6]">Enter ↵</span>) — percentages appear automatically on the bottom bar of each item card per tab (with{' '}
                <span className="font-mono font-bold text-[#f59e0b]">*</span> when socketed runes inflate DPS/Defence).
              </span>
            </li>
          </ol>

          {/* Primary Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="copy-userscript-btn"
                onClick={() => void handleCopy()}
                className={`h-9 inline-flex items-center justify-center gap-1.5 px-4 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  copied
                    ? 'bg-[#34d399]/20 border border-[#34d399]/60 text-[#6ee7b7]'
                    : 'bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d9ac4c]'
                }`}
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? `Copied v${APP_VERSION}!` : 'Copy Userscript'}</span>
              </button>

              <button
                type="button"
                data-testid="download-userscript-btn"
                onClick={handleDownload}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-md text-xs font-medium bg-[#1a1a24] border border-[#2f2f3e] text-[#e5e2d9] hover:bg-[#232331] hover:border-[#46465c] transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#a8a49a]" />
                <span>Download .user.js</span>
              </button>
            </div>

            <button
              type="button"
              data-testid="toggle-userscript-preview-btn"
              aria-expanded={showPreview}
              onClick={() => setShowPreview((prev) => !prev)}
              className="h-8 inline-flex items-center gap-1 px-2.5 rounded text-[11px] font-medium text-[#9c9990] hover:text-[#ecebe6] hover:bg-[#1a1a24] transition-colors cursor-pointer"
            >
              {showPreview ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
              <Code2 className="w-3.5 h-3.5" />
              <span>Preview Script Code</span>
            </button>
          </div>

          {/* Collapsible Script Code Preview */}
          {showPreview && (
            <div
              data-testid="userscript-code-preview"
              className="rounded-md bg-[#0b0b10] border border-[#262634] max-h-64 overflow-y-auto p-3"
            >
              <pre className="text-[10.5px] leading-relaxed font-mono text-[#b8b5ac] whitespace-pre">
                {scriptCode}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
