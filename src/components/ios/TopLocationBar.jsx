import React from 'react';
import { ChevronDown, MapPin, Navigation, RefreshCw } from 'lucide-react';

function getSourceIndicator(source) {
  if (source === 'gps') {
    return {
      icon: 'gps',
      badge: null,
      ariaLabel: 'Live GPS location',
    };
  }
  if (source === 'ip') {
    return {
      icon: 'approx',
      badge: 'Approx',
      ariaLabel: 'Approximate IP location',
    };
  }
  if (source === 'default') {
    return {
      icon: 'approx',
      badge: 'Default',
      ariaLabel: 'Default location',
    };
  }
  return {
    icon: 'manual',
    badge: null,
    ariaLabel: 'Selected location',
  };
}

/**
 * Persistent sticky Liquid Glass top location bar shared across Today, Forecast, and Kit.
 * Stays pinned beneath the iPhone Dynamic Island while scrolling so runners always know
 * which city (and GPS vs Approx/Manual source) is driving their weather, pace, and kit.
 */
export function TopLocationBar({
  place,
  debugActive = false,
  refreshing = false,
  onOpenLocation,
  onRefreshGPS,
  onClearDebug,
}) {
  const sourceMeta = getSourceIndicator(place?.source);
  const placeName = place?.name || 'Select Location';

  return (
    <div
      className="sticky top-0 z-30 w-full"
      style={{
        paddingTop: 'max(10px, env(safe-area-inset-top, 0px))',
      }}
    >
      {/* Subtle atmospheric fade scrim so scrolled cards glide cleanly beneath the pill */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -bottom-2"
        style={{
          background:
            'linear-gradient(to bottom, var(--rf-bg-canvas) 0%, var(--rf-bg-canvas) 52%, transparent 100%)',
          opacity: 0.92,
        }}
      />

      <header
        aria-label="Current weather location"
        className="relative mx-auto flex max-w-3xl items-center justify-between gap-2.5 px-4 pb-2.5 sm:px-6 lg:max-w-5xl"
      >
        <button
          type="button"
          onClick={onOpenLocation}
          aria-label={`Change location, currently ${placeName} (${sourceMeta.ariaLabel})`}
          className="glass-tabbar inline-flex min-w-0 max-w-[74%] items-center gap-1.5 rounded-full px-3.5 py-2 text-left transition-transform duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
        >
          {sourceMeta.icon === 'gps' ? (
            <Navigation
              className="h-3.5 w-3.5 shrink-0 fill-[var(--rf-accent-blue)] text-[var(--rf-accent-blue)]"
              strokeWidth={2}
              aria-hidden="true"
            />
          ) : (
            <MapPin
              className={`h-3.5 w-3.5 shrink-0 ${
                sourceMeta.icon === 'approx'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-[var(--rf-text-secondary)]'
              }`}
              strokeWidth={2.2}
              aria-hidden="true"
            />
          )}

          <span className="truncate text-[14px] font-semibold tracking-[-0.01em] text-[var(--rf-text-primary)]">
            {placeName}
          </span>

          {sourceMeta.badge ? (
            <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-[0.02em] text-amber-800 dark:bg-amber-400/20 dark:text-amber-300">
              {sourceMeta.badge}
            </span>
          ) : null}

          <ChevronDown
            className="h-3.5 w-3.5 shrink-0 text-[var(--rf-text-tertiary)]"
            strokeWidth={2.2}
            aria-hidden="true"
          />
        </button>

        <div className="flex shrink-0 items-center gap-2">
          {debugActive ? (
            <button
              type="button"
              onClick={onClearDebug}
              title="Tap to exit simulated weather"
              className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-semibold tracking-[0.04em] uppercase text-amber-800 dark:text-amber-300 transition-colors hover:bg-amber-500/25 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              Simulated
            </button>
          ) : null}

          <button
            type="button"
            onClick={onRefreshGPS}
            disabled={refreshing}
            aria-label="Locate and refresh weather using GPS"
            className="glass-pill flex h-9 w-9 items-center justify-center rounded-full text-[var(--rf-text-primary)] transition-transform duration-150 active:scale-95 disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? 'animate-spin text-[var(--rf-accent-blue)]' : ''}`}
              strokeWidth={2}
              aria-hidden="true"
            />
          </button>
        </div>
      </header>
    </div>
  );
}

export default TopLocationBar;
