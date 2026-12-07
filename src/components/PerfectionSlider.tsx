import React from 'react';

interface PerfectionSliderProps {
  value: number;
  onChange: (nextValue: number) => void;
  ariaLabel: string;
  testId?: string;
  disabled?: boolean;
  title?: string;
}

/**
 * Shared 0-100% gold perfection range slider used identically in both
 * Holistic Defence / DPS and Weighted Sum Min panels so both sliders
 * share the exact same physical length (276px), track height, and gold styling.
 */
export const PerfectionSlider: React.FC<PerfectionSliderProps> = React.memo(
  ({ value, onChange, ariaLabel, testId, disabled = false, title }) => {
    const clamped = Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : 0;

    return (
      <div
        className={`relative inline-flex items-center w-[276px] max-w-full h-5 shrink-0 select-none ${
          disabled ? 'opacity-50 pointer-events-none' : ''
        }`}
        title={title}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-1.5 rounded-full overflow-hidden bg-[#23232e] border border-[#2e2e3b]"
        >
          <svg
            className="block w-full h-full"
            viewBox="0 0 100 6"
            preserveAspectRatio="none"
          >
            <rect x="0" y="0" width={clamped} height="6" fill="#c89b3c" />
          </svg>
        </div>

        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={clamped}
          disabled={disabled}
          aria-label={ariaLabel}
          data-testid={testId}
          onChange={(e) => {
            const next = Number.parseInt(e.target.value, 10);
            if (Number.isFinite(next)) {
              onChange(Math.max(0, Math.min(100, next)));
            }
          }}
          className="perfection-range-input relative z-10 w-full h-5 m-0 bg-transparent appearance-none cursor-pointer focus:outline-none"
        />
      </div>
    );
  }
);

PerfectionSlider.displayName = 'PerfectionSlider';
