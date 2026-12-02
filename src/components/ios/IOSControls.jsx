import React, { useId } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';

const IOS_SPRING = { type: 'spring', stiffness: 420, damping: 34 };

/* ============================================================================
   SegmentedControl
   ============================================================================ */

const SEGMENT_SIZES = {
  sm: 'h-8 text-[12px] px-2.5',
  md: 'h-9 text-[13px] px-3',
  lg: 'h-11 text-[14px] px-4',
};

export function SegmentedControl({
  options = [],
  value,
  onChange,
  size = 'md',
  layoutId,
}) {
  const autoId = useId();
  const resolvedLayoutId = layoutId || `rf-seg-${autoId}`;
  const sizeClass = SEGMENT_SIZES[size] || SEGMENT_SIZES.md;

  const normalized = options.map((opt) =>
    typeof opt === 'string' || typeof opt === 'number'
      ? { value: opt, label: String(opt) }
      : opt
  );

  if (normalized.length === 0) return null;

  return (
    <div
      role="radiogroup"
      className="relative grid w-full rounded-[14px] border border-[var(--rf-glass-border-subtle)] bg-[var(--rf-control-bg)] p-[3px]"
      style={{
        gridTemplateColumns: `repeat(${normalized.length}, minmax(0, 1fr))`,
      }}
    >
      {normalized.map((opt) => {
        const isSelected = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            role="radio"
            aria-checked={isSelected}
            onClick={() => onChange?.(opt.value)}
            className={`relative flex items-center justify-center gap-1.5 rounded-[11px] font-medium tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)] ${sizeClass} ${
              isSelected
                ? 'font-semibold text-[var(--rf-text-primary)]'
                : 'text-[var(--rf-text-secondary)] hover:text-[var(--rf-text-primary)]'
            }`}
          >
            {isSelected ? (
              <motion.span
                layoutId={resolvedLayoutId}
                transition={IOS_SPRING}
                aria-hidden="true"
                className="absolute inset-0 rounded-[11px] bg-[var(--rf-control-active-bg)] shadow-[0_2px_8px_-2px_rgba(15,23,42,0.16),0_1px_2px_rgba(15,23,42,0.06)] dark:shadow-[0_2px_10px_-2px_rgba(0,0,0,0.45),inset_0_1px_0_0_rgba(255,255,255,0.12)]"
              />
            ) : null}
            <span className="relative z-10 flex items-center justify-center gap-1.5 truncate">
              {opt.icon ? <span className="shrink-0">{opt.icon}</span> : null}
              <span className="truncate">{opt.label}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ============================================================================
   IOSToggle (Native 51x31px Spring Switch)
   ============================================================================ */

export function IOSToggle({ checked = false, onChange, label, ariaLabel }) {
  const isOn = Boolean(checked);

  const toggleButton = (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      aria-label={ariaLabel || label || 'Toggle'}
      onClick={() => onChange?.(!isOn)}
      className={`relative inline-flex h-[31px] w-[51px] shrink-0 cursor-pointer items-center rounded-full p-[2px] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-transparent ${
        isOn
          ? 'bg-[var(--rf-accent-green)]'
          : 'bg-slate-900/[0.15] dark:bg-white/[0.18]'
      }`}
    >
      <motion.span
        aria-hidden="true"
        animate={{ x: isOn ? 20 : 0 }}
        transition={IOS_SPRING}
        className="block h-[27px] w-[27px] rounded-full bg-white shadow-[0_3px_8px_rgba(0,0,0,0.18),0_1px_2px_rgba(0,0,0,0.12)]"
      />
    </button>
  );

  if (!label) {
    return toggleButton;
  }

  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[15px] font-medium text-[var(--rf-text-primary)]">
        {label}
      </span>
      {toggleButton}
    </div>
  );
}

/* ============================================================================
   IOSSlider
   ============================================================================ */

export function IOSSlider({
  min = 0,
  max = 100,
  step = 1,
  value = 0,
  onChange,
  leftLabel,
  rightLabel,
  valueLabel,
}) {
  const numericVal = Number.isFinite(Number(value)) ? Number(value) : min;
  const span = Math.max(0.0001, max - min);
  const pct = Math.min(100, Math.max(0, ((numericVal - min) / span) * 100));

  return (
    <div className="w-full">
      {valueLabel !== undefined && valueLabel !== null ? (
        <div className="mb-2 flex items-center justify-end">
          <span className="tabular-nums text-[13px] font-semibold text-[var(--rf-text-primary)]">
            {valueLabel}
          </span>
        </div>
      ) : null}

      <div className="flex items-center py-1.5">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={numericVal}
          onChange={(e) => onChange?.(Number(e.target.value))}
          className="ios-slider"
          style={{
            background: `linear-gradient(to right, var(--rf-accent-blue) 0%, var(--rf-accent-blue) ${pct}%, var(--rf-control-bg) ${pct}%, var(--rf-control-bg) 100%)`,
          }}
        />
      </div>

      {leftLabel || rightLabel ? (
        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] font-medium text-[var(--rf-text-tertiary)] tabular-nums">
          <span>{leftLabel || ''}</span>
          <span>{rightLabel || ''}</span>
        </div>
      ) : null}
    </div>
  );
}

/* ============================================================================
   InsetGroup & InsetRow (iOS Settings Grouped List)
   ============================================================================ */

export function InsetGroup({ title, footer, children, className = '' }) {
  return (
    <section className={className}>
      {title ? <h3 className="sf-label-caps mb-2 px-4">{title}</h3> : null}
      <div className="ios-inset-group">{children}</div>
      {footer ? (
        <p className="mt-2 px-4 text-[12px] leading-relaxed text-[var(--rf-text-tertiary)]">
          {footer}
        </p>
      ) : null}
    </section>
  );
}

export function InsetRow({
  icon,
  iconBg,
  title,
  subtitle,
  value,
  trailing,
  onClick,
  chevron = false,
}) {
  const isInteractive = typeof onClick === 'function';
  const isTailwindBg = typeof iconBg === 'string' && iconBg.trim().startsWith('bg-');

  const iconNode = icon ? (
    <span
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] ${
        iconBg
          ? isTailwindBg
            ? `${iconBg} text-white`
            : 'text-white'
          : 'bg-[var(--rf-control-bg)] text-[var(--rf-text-primary)]'
      }`}
      style={iconBg && !isTailwindBg ? { background: iconBg } : undefined}
      aria-hidden="true"
    >
      {icon}
    </span>
  ) : null;

  const rowContent = (
    <>
      {iconNode}
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-medium leading-snug text-[var(--rf-text-primary)]">
          {title}
        </div>
        {subtitle ? (
          <div className="mt-0.5 text-[12.5px] leading-snug text-[var(--rf-text-secondary)]">
            {subtitle}
          </div>
        ) : null}
      </div>

      {(value !== undefined && value !== null) || trailing || chevron ? (
        <div className="flex shrink-0 items-center gap-2">
          {value !== undefined && value !== null ? (
            <span className="tabular-nums text-[14px] text-[var(--rf-text-secondary)]">
              {value}
            </span>
          ) : null}
          {trailing}
          {chevron ? (
            <ChevronRight
              className="h-4 w-4 text-[var(--rf-text-tertiary)]"
              strokeWidth={2}
              aria-hidden="true"
            />
          ) : null}
        </div>
      ) : null}
    </>
  );

  const baseClass =
    'ios-row-divider flex min-h-[48px] w-full items-center gap-3 px-4 py-2.5 text-left';

  if (isInteractive) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${baseClass} cursor-pointer transition-colors duration-150 hover:bg-black/[0.025] active:bg-black/[0.05] dark:hover:bg-white/[0.04] dark:active:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--rf-accent-blue)]`}
      >
        {rowContent}
      </button>
    );
  }

  return <div className={baseClass}>{rowContent}</div>;
}

/* ============================================================================
   AtmosphericBackdrop
   ============================================================================ */

function resolveAtmosphereClass({ weatherCode, isDay, tempC, cloudCover }) {
  if (isDay === false) {
    return 'atmo-night';
  }

  const code = Number(weatherCode);
  const isRainOrStorm =
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82) ||
    (code >= 95 && code <= 99);
  if (isRainOrStorm) {
    return 'atmo-rain';
  }

  const isSnow =
    (code >= 71 && code <= 77) || code === 85 || code === 86;
  if (isSnow || (Number.isFinite(tempC) && tempC <= 2)) {
    return 'atmo-cold-frost';
  }

  const isOvercast =
    code === 3 ||
    code === 45 ||
    code === 48 ||
    (Number.isFinite(cloudCover) && cloudCover >= 75);
  if (isOvercast) {
    return 'atmo-overcast';
  }

  if (
    Number.isFinite(tempC) &&
    tempC >= 23 &&
    (!Number.isFinite(cloudCover) || cloudCover < 60)
  ) {
    return 'atmo-warm-sun';
  }

  return 'atmo-clear-day';
}

export function AtmosphericBackdrop({ weatherCode, isDay = true, tempC, cloudCover }) {
  const atmoClass = resolveAtmosphereClass({ weatherCode, isDay, tempC, cloudCover });

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 select-none overflow-hidden bg-[var(--rf-bg-canvas)]"
    >
      <AnimatePresence mode="sync">
        <motion.div
          key={atmoClass}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.7, ease: 'easeInOut' }}
          className={`absolute inset-0 ${atmoClass}`}
        />
      </AnimatePresence>
    </div>
  );
}

/* ============================================================================
   ToastBanner (Dynamic-Island-style Floating Pill)
   ============================================================================ */

export function ToastBanner({ message, visible = false }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-4"
      style={{
        paddingTop: 'max(12px, calc(env(safe-area-inset-top, 0px) + 8px))',
      }}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <AnimatePresence>
        {visible && message ? (
          <motion.div
            key="ios-toast-banner"
            initial={{ opacity: 0, y: -16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            transition={IOS_SPRING}
            className="glass-pill pointer-events-auto max-w-sm rounded-full px-4 py-2 text-center text-[13px] font-medium leading-snug tracking-[-0.01em] text-[var(--rf-text-primary)]"
          >
            {message}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
