import React from 'react';
import { AlertTriangle, Check, Copy, Download, RotateCcw } from 'lucide-react';
import { buildEmergencyBackupJsonFromLocalStorage } from '../utils/presetsStorage';
import { APP_VERSION } from '../version';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  variant?: 'root' | 'modal';
  title?: string;
  onResetView?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  errorStack: string;
  copied: boolean;
  backupExported: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      errorStack: '',
      copied: false,
      backupExported: false,
    };
  }

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    const err = error instanceof Error ? error : new Error(String(error ?? 'Unexpected error'));
    return {
      hasError: true,
      errorMessage: err.message || 'An unexpected rendering error occurred.',
      errorStack: err.stack || '',
    };
  }

  componentDidCatch(error: unknown, errorInfo: React.ErrorInfo): void {
    const componentStack = errorInfo?.componentStack ?? '';
    if (componentStack) {
      this.setState((prev) => ({
        errorStack: prev.errorStack
          ? `${prev.errorStack}\n\nComponent Stack:${componentStack}`
          : `Component Stack:${componentStack}`,
      }));
    }
    if (typeof console !== 'undefined' && typeof console.error === 'function') {
      console.error('[ExileWeight ErrorBoundary]', error, errorInfo);
    }
  }

  handleRetry = (): void => {
    this.setState({
      hasError: false,
      errorMessage: '',
      errorStack: '',
      copied: false,
      backupExported: false,
    });
    this.props.onResetView?.();
  };

  handleExportBackup = (): void => {
    try {
      const rawJson = buildEmergencyBackupJsonFromLocalStorage();
      const blob = new Blob([rawJson], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const dateStr = new Date().toISOString().slice(0, 10);
      a.download = `exileweight-emergency-backup-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      this.setState({ backupExported: true });
      setTimeout(() => this.setState({ backupExported: false }), 2500);
    } catch {
      // Never throw from recovery UI
    }
  };

  handleCopyDetails = async (): Promise<void> => {
    const details = [
      `ExileWeight v${APP_VERSION} (${this.props.variant ?? 'root'})`,
      `Error: ${this.state.errorMessage}`,
      this.state.errorStack ? `\n${this.state.errorStack}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(details);
      this.setState({ copied: true });
      setTimeout(() => this.setState({ copied: false }), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isModal = this.props.variant === 'modal';
    const heading =
      this.props.title ??
      (isModal ? 'Modal Recovery' : 'ExileWeight encountered an unexpected error');

    const card = (
      <div
        role="alert"
        data-testid={`error-boundary-${this.props.variant ?? 'root'}`}
        className="w-full max-w-lg rounded-xl border border-[#5e2a2a] bg-[#14141b] shadow-2xl shadow-black/80 overflow-hidden text-[#ecebe6]"
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[#2a2126] bg-[#1b151a]">
          <AlertTriangle className="w-5 h-5 text-[#f87171] shrink-0" />
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold text-[#f5e7d0] truncate">
              {heading}
            </h2>
            <p className="text-[11px] text-[#a39f95]">
              Your saved presets, folders, and overrides remain safe in local storage.
            </p>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <div className="rounded-lg border border-[#322229] bg-[#0e0e13] px-3 py-2 text-xs font-mono text-[#fca5a5] break-words max-h-28 overflow-y-auto">
            {this.state.errorMessage}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-[#c89b3c] text-[#0c0c0e] hover:bg-[#d8ab4c] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry / Reset View</span>
            </button>

            <button
              type="button"
              onClick={this.handleExportBackup}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-[#18232e] border border-[#2f4b66] text-[#93c5fd] hover:bg-[#203040] transition-colors cursor-pointer"
            >
              {this.state.backupExported ? (
                <Check className="w-3.5 h-3.5 text-[#34d399]" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>
                {this.state.backupExported ? 'Backup Exported' : 'Export Presets Backup (.json)'}
              </span>
            </button>

            <button
              type="button"
              onClick={this.handleCopyDetails}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-[#191922] border border-[#2f2f3c] text-[#d6d3cb] hover:text-[#ecebe6] hover:border-[#4c4c60] transition-colors cursor-pointer"
            >
              {this.state.copied ? (
                <Check className="w-3.5 h-3.5 text-[#34d399]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{this.state.copied ? 'Copied Details' : 'Copy Error Details'}</span>
            </button>
          </div>
        </div>
      </div>
    );

    if (isModal) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4">
          {card}
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-[#0c0c0f] flex items-center justify-center p-4">
        {card}
      </div>
    );
  }
}
