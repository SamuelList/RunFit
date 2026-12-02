import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  CloudRain,
  Flame,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Sunrise,
  Sunset,
} from 'lucide-react';
import { useApp } from '../../state/AppContext';
import {
  SESSION_META,
  cToF,
  compassDirection,
  decodeWeatherCode,
  formatDuration,
  formatFluid,
  formatPace,
  formatPaceDelta,
  formatPrecip,
  formatTemp,
  formatWind,
} from '../../engine';
import {
  GearIconBadge,
  PrecipTimeline,
  ScoreRing,
  WindCompass,
} from '../../components/ios';

const SESSION_ORDER = ['recovery', 'easy', 'tempo', 'intervals', 'long', 'race'];
const DURATION_OPTIONS = [30, 45, 60, 90, 120, 150];

const HEAT_ACCL_LABELS = {
  unacclimated: 'Unacclimated',
  partial: 'Partial Heat Accl.',
  acclimated: 'Heat Acclimated',
};

const WBGT_FLAG_META = {
  green: { label: 'Green Flag', dotClass: 'bg-emerald-500' },
  yellow: { label: 'Yellow Flag', dotClass: 'bg-amber-400' },
  red: { label: 'Red Flag', dotClass: 'bg-red-500' },
  black: {
    label: 'Black Flag',
    dotClass: 'bg-slate-900 dark:bg-slate-950 ring-1 ring-slate-400/70 dark:ring-white/60',
  },
};

function dewPointComfort(dpC) {
  const dpF = cToF(dpC);
  if (dpF < 50) return 'Crisp & dry';
  if (dpF < 60) return 'Comfortable';
  if (dpF < 65) return 'Noticeable';
  if (dpF < 70) return 'Muggy';
  return 'Oppressive';
}

function aqiCategoryMeta(aqi) {
  if (aqi == null || !Number.isFinite(aqi)) {
    return { label: 'Unavailable', toneClass: 'text-[var(--rf-text-tertiary)]' };
  }
  if (aqi <= 50) return { label: 'Good', toneClass: 'text-emerald-600 dark:text-emerald-400' };
  if (aqi <= 100) return { label: 'Moderate', toneClass: 'text-amber-600 dark:text-amber-400' };
  if (aqi <= 150) return { label: 'USG', toneClass: 'text-orange-600 dark:text-orange-400' };
  if (aqi <= 200) return { label: 'Unhealthy', toneClass: 'text-red-600 dark:text-red-400' };
  return { label: 'Very Unhealthy', toneClass: 'text-red-700 dark:text-red-400' };
}

function uvCategoryLabel(uv) {
  if (!Number.isFinite(uv) || uv < 3) return 'Low';
  if (uv < 6) return 'Moderate';
  if (uv < 8) return 'High';
  if (uv < 11) return 'Very High';
  return 'Extreme';
}

function getHighestPollen(aq) {
  if (!aq) return null;
  const entries = [
    { name: 'Grass', val: aq.grassPollen },
    { name: 'Birch', val: aq.birchPollen },
    { name: 'Ragweed', val: aq.ragweedPollen },
    { name: 'Alder', val: aq.alderPollen },
  ].filter((e) => typeof e.val === 'number' && Number.isFinite(e.val) && e.val > 10);

  if (entries.length === 0) return null;
  entries.sort((a, b) => b.val - a.val);
  const top = entries[0];
  const level = top.val >= 100 ? 'High' : top.val >= 40 ? 'Mod' : 'Low';
  return { name: top.name, val: Math.round(top.val), level };
}

/**
 * Clean astronomical moon disc SVG driven by exact lunar phase (0..1).
 */
function MoonPhaseDisc({ phase = 0.5, size = 44 }) {
  const r = 18;
  const cx = 22;
  const cy = 22;
  const p = ((phase % 1) + 1) % 1;
  // Terminator horizontal radius cos(2*pi*p)
  const rx = Math.abs(Math.cos(p * 2 * Math.PI)) * r;
  const isWaxing = p < 0.5;
  const isGibbous = p > 0.25 && p < 0.75;

  // Outer lit semicircle (right half when waxing, left half when waning)
  const outerSweep = isWaxing ? 1 : 0;
  // Inner terminator arc sweep depends on crescent vs gibbous
  const innerSweep = isWaxing ? (isGibbous ? 1 : 0) : isGibbous ? 0 : 1;

  const litPath =
    p < 0.02 || p > 0.98
      ? ''
      : p > 0.48 && p < 0.52
        ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} Z`
        : `M ${cx} ${cy - r} A ${r} ${r} 0 0 ${outerSweep} ${cx} ${cy + r} A ${rx.toFixed(2)} ${r} 0 0 ${innerSweep} ${cx} ${cy - r} Z`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="var(--rf-control-bg)"
        stroke="var(--rf-glass-border-subtle)"
        strokeWidth="1.25"
      />
      {litPath ? (
        <path d={litPath} fill="currentColor" className="text-slate-700 dark:text-slate-100" />
      ) : null}
    </svg>
  );
}

function TodaySkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-label="Loading RunFit forecast">
      <div className="glass-card-elevated p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-3 flex-1">
            <div className="h-4 w-28 rounded-full bg-[var(--rf-control-bg)]" />
            <div className="h-16 w-32 rounded-2xl bg-[var(--rf-control-bg)]" />
            <div className="h-4 w-44 rounded-full bg-[var(--rf-control-bg)]" />
          </div>
          <div className="h-[132px] w-[132px] rounded-full bg-[var(--rf-control-bg)] shrink-0" />
        </div>
        <div className="mt-5 pt-3.5 border-t border-[var(--rf-separator)]">
          <div className="h-4 w-3/4 rounded-full bg-[var(--rf-control-bg)]" />
        </div>
      </div>

      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-9 w-20 rounded-full bg-[var(--rf-control-bg)] shrink-0" />
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="glass-card h-32 p-5" />
        <div className="glass-card h-32 p-5" />
      </div>

      <div className="grid grid-cols-2 gap-3.5">
        <div className="glass-card h-32 p-4" />
        <div className="glass-card h-32 p-4" />
        <div className="glass-card h-32 p-4" />
        <div className="glass-card h-32 p-4" />
      </div>
    </div>
  );
}

export function TodayTab() {
  const {
    profile,
    place,
    session,
    setSessionType,
    setDurationMin,
    weather,
    loading,
    refreshing,
    error,
    debugActive,
    clearDebugScenario,
    refreshWithGPS,
    setActiveTab,
    openSheet,
    twilight,
    currentAnalysis,
    tomorrowPlan,
  } = useApp();

  const unit = profile.unitSystem;

  const precipSummary = useMemo(() => {
    const slots = weather?.minutely15;
    if (!Array.isArray(slots) || slots.length === 0) {
      return { hasImminent: false, totalMm: 0, totalSnowCm: 0 };
    }
    let hasImminent = false;
    let totalMm = 0;
    let totalSnowCm = 0;
    for (const pt of slots.slice(0, 12)) {
      const p = Number(pt?.precipMm) || 0;
      const s = Number(pt?.snowfallCm) || 0;
      if (p > 0.05 || s > 0.02) hasImminent = true;
      totalMm += p;
      totalSnowCm += s;
    }
    return { hasImminent, totalMm, totalSnowCm };
  }, [weather?.minutely15]);

  const showSkeleton = !weather && loading;

  const score = currentAnalysis?.score;
  const kit = currentAnalysis?.kit;
  const pace = currentAnalysis?.pace;
  const hydration = currentAnalysis?.hydration;
  const coach = currentAnalysis?.coach;
  const moon = currentAnalysis?.moon;
  const isEvening = currentAnalysis?.isEvening;

  const cur = weather?.current;
  const todayDaily = weather?.daily?.[0] ?? null;
  const wxInfo = cur ? decodeWeatherCode(cur.weatherCode, cur.isDay) : null;

  const elevatedWarnings = useMemo(() => {
    if (!coach?.warnings) return [];
    return coach.warnings.filter(
      (w) => w.severity === 'danger' || w.severity === 'warning' || w.type === 'nws'
    );
  }, [coach?.warnings]);

  const primaryWarning =
    elevatedWarnings[0] ||
    (weather?.alerts?.length > 0 && coach?.warnings?.[0] ? coach.warnings[0] : null);

  const activeKitItems = useMemo(() => {
    if (!kit) return [];
    return profile.kitPreference === 'comfort' ? kit.comfort : kit.performance;
  }, [kit, profile.kitPreference]);

  const wbgtFlag =
    score && score.wbgt.wbgtF >= 60 && score.wbgt.flag !== 'none'
      ? WBGT_FLAG_META[score.wbgt.flag]
      : null;

  const aq = cur?.airQuality ?? null;
  const aqiMeta = aqiCategoryMeta(aq?.usAqi ?? null);
  const topPollen = getHighestPollen(aq);

  return (
    <div className="pb-28">
      {/* Top Compact Navigation Bar */}
      <header className="mb-4 flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => openSheet('location')}
          aria-label={`Change location, currently ${place?.name || 'unknown'}`}
          className="glass-pill inline-flex min-w-0 max-w-[68%] items-center gap-1.5 rounded-full px-3.5 py-2 text-left transition-transform duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
        >
          <MapPin
            className="h-3.5 w-3.5 shrink-0 text-[var(--rf-accent-blue)]"
            strokeWidth={2.2}
            aria-hidden="true"
          />
          <span className="truncate text-[14px] font-semibold tracking-[-0.01em] text-[var(--rf-text-primary)]">
            {place?.name || 'Select Location'}
          </span>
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
              onClick={clearDebugScenario}
              title="Tap to exit simulated weather"
              className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-semibold tracking-[0.04em] uppercase text-amber-800 dark:text-amber-300 transition-colors hover:bg-amber-500/25 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              Simulated
            </button>
          ) : null}

          <button
            type="button"
            onClick={refreshWithGPS}
            disabled={refreshing}
            aria-label="Refresh weather using GPS"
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

      {/* Non-blocking stale/error notice */}
      {error && weather ? (
        <div
          role="status"
          className="mb-3.5 rounded-2xl border border-[var(--rf-separator)] bg-[var(--rf-control-bg)] px-3.5 py-2 text-[12.5px] text-[var(--rf-text-secondary)]"
        >
          {error}
        </div>
      ) : null}

      {/* Sleek Skeleton Loading State (only when no cached weather exists yet) */}
      {showSkeleton ? <TodaySkeleton /> : null}

      {!showSkeleton && weather && currentAnalysis && cur && score && pace && hydration && coach && kit ? (
        <div className="space-y-4">
          {/* Active Safety / Official NWS Alert Banner */}
          {primaryWarning ? (
            <button
              type="button"
              onClick={() => openSheet('score')}
              className={`w-full rounded-[22px] border px-4 py-3 text-left backdrop-blur-xl transition-transform duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)] ${
                primaryWarning.severity === 'danger'
                  ? 'border-red-500/30 bg-red-500/[0.12] dark:bg-red-500/[0.16]'
                  : 'border-amber-500/30 bg-amber-500/[0.12] dark:bg-amber-500/[0.16]'
              }`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                    primaryWarning.severity === 'danger'
                      ? 'bg-red-500/20 text-red-700 dark:text-red-300'
                      : 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {primaryWarning.severity === 'danger' ? (
                    <ShieldAlert className="h-4 w-4" strokeWidth={2.1} aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-4 w-4" strokeWidth={2.1} aria-hidden="true" />
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`truncate text-[13.5px] font-semibold leading-snug ${
                        primaryWarning.severity === 'danger'
                          ? 'text-red-800 dark:text-red-200'
                          : 'text-amber-900 dark:text-amber-200'
                      }`}
                    >
                      {primaryWarning.title}
                    </span>
                    {elevatedWarnings.length > 1 ? (
                      <span className="shrink-0 rounded-full bg-black/[0.08] dark:bg-white/[0.12] px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-[var(--rf-text-primary)]">
                        +{elevatedWarnings.length - 1} more
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-[var(--rf-text-secondary)]">
                    {primaryWarning.detail}
                  </p>
                </div>

                <ChevronRight
                  className="mt-1 h-4 w-4 shrink-0 text-[var(--rf-text-tertiary)]"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </div>
            </button>
          ) : null}

          {/* Hero Telemetry Stage */}
          <section className="glass-card-elevated p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4">
              {/* Left: Condition, Hero Temp, Feels Like / WBGT, High/Low */}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-medium text-[var(--rf-text-secondary)]">
                  {wxInfo?.label || 'Current Conditions'}
                </p>

                <div className="display-hero mt-1 text-[64px] sm:text-[76px] font-light text-[var(--rf-text-primary)]">
                  {formatTemp(cur.tempC, unit)}
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[13px] tabular-nums text-[var(--rf-text-secondary)]">
                  <span>Feels {formatTemp(score.feelsLikeC, unit)}</span>

                  {score.wbgt.wbgtF >= 58 ? (
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--rf-control-bg)] px-2.5 py-0.5 text-[12px] font-medium text-[var(--rf-text-primary)]"
                      title={score.wbgt.riskMessage}
                    >
                      {wbgtFlag ? (
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${wbgtFlag.dotClass}`}
                          aria-label={wbgtFlag.label}
                        />
                      ) : null}
                      <span>WBGT {formatTemp(score.wbgt.wbgtC, unit)}</span>
                    </span>
                  ) : cur.tempC <= 10 && score.windChillC < cur.tempC - 1.2 ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--rf-control-bg)] px-2.5 py-0.5 text-[12px] font-medium text-[var(--rf-text-primary)]">
                      <span>Wind Chill {formatTemp(score.windChillC, unit)}</span>
                    </span>
                  ) : null}
                </div>

                {todayDaily ? (
                  <p className="mt-2 text-[12.5px] font-medium tabular-nums text-[var(--rf-text-tertiary)]">
                    H:{formatTemp(todayDaily.tempMaxC, unit)}
                    <span className="mx-1.5 opacity-60">·</span>
                    L:{formatTemp(todayDaily.tempMinC, unit)}
                  </p>
                ) : null}
              </div>

              {/* Right: Score Ring */}
              <div className="shrink-0">
                <ScoreRing
                  score={score.displayScore}
                  label={score.label}
                  subtitle={profile.runnerBoldness !== 0 ? `Raw ${score.rawScore}` : undefined}
                  accentColor={score.accentColor}
                  size={134}
                  strokeWidth={10}
                  onClick={() => openSheet('score')}
                />
              </div>
            </div>

            {/* Bottom Coach Headline Hairline Row */}
            <button
              type="button"
              onClick={() => openSheet('score')}
              className="mt-4 flex w-full items-center justify-between gap-3 border-t border-[var(--rf-separator)] pt-3.5 text-left transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)] rounded-xl"
            >
              <p className="min-w-0 flex-1 text-[13.5px] font-medium leading-snug text-[var(--rf-text-primary)]">
                {coach.headline}
              </p>
              <span className="inline-flex shrink-0 items-center gap-0.5 text-[12.5px] font-semibold text-[var(--rf-accent-blue)]">
                Details
                <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
              </span>
            </button>
          </section>

          {/* Quick Session Context Bar */}
          <section aria-label="Session context" className="space-y-2">
            {/* 6 Session Type Pills */}
            <div className="no-scrollbar -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 py-0.5 sm:mx-0 sm:px-0">
              {SESSION_ORDER.map((key) => {
                const meta = SESSION_META[key];
                const isActive = session.sessionType === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setSessionType(key)}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] tracking-[-0.01em] transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)] ${
                      isActive
                        ? 'bg-[var(--rf-accent-blue)] font-semibold text-white shadow-sm'
                        : 'glass-pill font-medium text-[var(--rf-text-secondary)] hover:text-[var(--rf-text-primary)]'
                    }`}
                  >
                    {meta.shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Duration Quick-Pills + Heat Acclimation Indicator */}
            <div className="no-scrollbar -mx-4 flex items-center justify-between gap-2 overflow-x-auto px-4 py-0.5 sm:mx-0 sm:px-0">
              <div className="flex shrink-0 items-center gap-1">
                {DURATION_OPTIONS.map((dur) => {
                  const isSelected = session.durationMin === dur;
                  const label = dur === 150 ? '2.5h' : formatDuration(dur);
                  return (
                    <button
                      key={dur}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setDurationMin(dur)}
                      className={`tabular-nums rounded-full px-2.5 py-1 text-[12px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)] ${
                        isSelected
                          ? 'bg-[var(--rf-control-active-bg)] font-semibold text-[var(--rf-text-primary)] ring-1 ring-inset ring-[var(--rf-glass-border-subtle)] shadow-sm'
                          : 'bg-[var(--rf-control-bg)] font-medium text-[var(--rf-text-secondary)] hover:text-[var(--rf-text-primary)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--rf-control-bg)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--rf-text-secondary)] transition-colors hover:text-[var(--rf-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
              >
                <Flame
                  className="h-3 w-3 text-amber-500"
                  strokeWidth={2.1}
                  aria-hidden="true"
                />
                <span>{HEAT_ACCL_LABELS[profile.heatAcclimation] || 'Heat Accl.'}</span>
                <ChevronRight className="h-3 w-3 opacity-60" aria-hidden="true" />
              </button>
            </div>
          </section>

          {/* Imminent Precipitation Card (conditional) */}
          {precipSummary.hasImminent ? (
            <section className="glass-card p-4 sm:p-5">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <CloudRain
                    className="h-3.5 w-3.5 text-[var(--rf-accent-cyan)]"
                    strokeWidth={2.1}
                    aria-hidden="true"
                  />
                  <h2 className="sf-label-caps">Next 3 Hours · Precipitation</h2>
                </div>
                <span className="tabular-nums text-[12px] font-semibold text-[var(--rf-text-primary)]">
                  {precipSummary.totalSnowCm >= 0.2
                    ? `${precipSummary.totalSnowCm.toFixed(1)} cm snow`
                    : `${formatPrecip(precipSummary.totalMm, unit)} expected`}
                </span>
              </div>
              <PrecipTimeline
                minutely15={weather.minutely15}
                unitSystem={unit}
                timeZone={weather.timezone}
                utcOffsetSeconds={weather.utcOffsetSeconds}
              />
            </section>
          ) : null}

          {/* Pro-Runner Telemetry Strip (Pace & Wind + Hydration & Fueling) */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Pace & Wind Card */}
            <button
              type="button"
              onClick={() => openSheet('pace')}
              className="glass-card flex flex-col justify-between p-4 sm:p-5 text-left transition-transform duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="sf-label-caps">Pace & Wind</span>
                <ChevronRight
                  className="h-4 w-4 text-[var(--rf-text-tertiary)]"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </div>

              <div className="mt-2.5 flex flex-wrap items-baseline gap-2">
                <span className="tabular-nums text-[26px] font-semibold tracking-[-0.03em] leading-none text-[var(--rf-text-primary)]">
                  {formatPace(pace.adjustedPaceSecPerKm, unit)}
                </span>
                <span
                  className={`tabular-nums rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${
                    pace.heatDeltaSecPerKm >= 1
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {pace.heatDeltaSecPerKm >= 1
                    ? `${formatPaceDelta(pace.heatDeltaSecPerKm, unit)} heat`
                    : 'Optimal'}
                </span>
              </div>

              <div className="mt-2.5 space-y-1">
                <p className="tabular-nums text-[12.5px] text-[var(--rf-text-secondary)]">
                  {pace.headwindDeltaSecPerKm >= 1
                    ? `Headwind ${formatPaceDelta(pace.headwindDeltaSecPerKm, unit)} · Tailwind ${formatPaceDelta(pace.tailwindDeltaSecPerKm, unit)}`
                    : 'Light wind · negligible aerodynamic drag'}
                </p>
                <p className="tabular-nums text-[11.5px] text-[var(--rf-text-tertiary)]">
                  Ref pace {formatPace(pace.referencePaceSecPerKm, unit)}
                  {pace.heatSlowdownPct > 0 ? ` · ${pace.heatSlowdownPct}% heat load` : ''}
                </p>
              </div>
            </button>

            {/* Hydration & Fueling Card */}
            <button
              type="button"
              onClick={() => openSheet('hydration')}
              className="glass-card flex flex-col justify-between p-4 sm:p-5 text-left transition-transform duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="sf-label-caps">Hydration & Fueling</span>
                <ChevronRight
                  className="h-4 w-4 text-[var(--rf-text-tertiary)]"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </div>

              <div className="mt-2.5 flex flex-wrap items-baseline gap-2">
                <span className="tabular-nums text-[26px] font-semibold tracking-[-0.03em] leading-none text-[var(--rf-text-primary)]">
                  {formatFluid(hydration.fluidTargetMlPerHr, unit)}/hr
                </span>
                <span className="tabular-nums rounded-full bg-sky-500/12 px-2 py-0.5 text-[11.5px] font-semibold text-sky-700 dark:text-sky-300">
                  {formatFluid(hydration.totalFluidMl, unit)} total
                </span>
              </div>

              <div className="mt-2.5 space-y-1">
                <div className="flex items-center gap-3 tabular-nums text-[12.5px] text-[var(--rf-text-secondary)]">
                  <span>
                    Sodium{' '}
                    <strong className="font-semibold text-[var(--rf-text-primary)]">
                      {hydration.sodiumMgPerHr} mg/hr
                    </strong>
                  </span>
                  <span className="opacity-40">·</span>
                  <span>
                    Carbs{' '}
                    <strong className="font-semibold text-[var(--rf-text-primary)]">
                      {hydration.carbsGPerHr > 0 ? `${hydration.carbsGPerHr} g/hr` : 'Optional'}
                    </strong>
                  </span>
                </div>
                <p className="tabular-nums text-[11.5px] text-[var(--rf-text-tertiary)]">
                  Planned {formatDuration(session.durationMin)} ·{' '}
                  {SESSION_META[session.sessionType].shortLabel}
                </p>
              </div>
            </button>
          </section>

          {/* Kit Quick-Preview Card */}
          <button
            type="button"
            onClick={() => setActiveTab('kit')}
            className="glass-card block w-full p-4 sm:p-5 text-left transition-transform duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--rf-text-primary)]">
                  Recommended Kit
                </h2>
                <span className="rounded-full bg-[var(--rf-control-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--rf-text-secondary)]">
                  {profile.kitPreference === 'comfort' ? 'Comfort' : 'Performance'}
                </span>
              </div>

              <span className="inline-flex shrink-0 items-center gap-0.5 text-[12.5px] font-semibold text-[var(--rf-accent-blue)]">
                View all
                <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
              </span>
            </div>

            <div className="no-scrollbar mt-3.5 flex items-start gap-3 overflow-x-auto pb-0.5">
              {activeKitItems.slice(0, 6).map((item) => (
                <div
                  key={item.key}
                  className="flex w-[64px] shrink-0 flex-col items-center gap-1.5"
                >
                  <GearIconBadge gearKey={item.key} category={item.category} size="md" />
                  <span className="line-clamp-2 text-center text-[11px] font-medium leading-tight text-[var(--rf-text-secondary)]">
                    {item.label}
                  </span>
                </div>
              ))}
              {activeKitItems.length > 6 ? (
                <div className="flex w-[52px] shrink-0 flex-col items-center gap-1.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-[var(--rf-control-bg)] text-[12px] font-semibold tabular-nums text-[var(--rf-text-secondary)]">
                    +{activeKitItems.length - 6}
                  </span>
                  <span className="text-center text-[11px] font-medium text-[var(--rf-text-tertiary)]">
                    More
                  </span>
                </div>
              ) : null}
            </div>

            {kit.tempSwingWarning ? (
              <p className="mt-3 border-t border-[var(--rf-separator)] pt-2.5 text-[12px] leading-snug text-amber-700 dark:text-amber-300">
                {kit.tempSwingWarning}
              </p>
            ) : null}
          </button>

          {/* Weather Telemetry Grid (4 Apple Weather-style glass tiles) */}
          <section aria-label="Weather telemetry" className="grid grid-cols-2 gap-3.5">
            {/* Tile 1: Dew Point & Humidity */}
            <div className="glass-card flex flex-col justify-between p-4">
              <span className="sf-label-caps">Dew Point</span>
              <div className="mt-2">
                <div className="tabular-nums text-[28px] font-semibold tracking-[-0.03em] leading-none text-[var(--rf-text-primary)]">
                  {formatTemp(score.dewPointC, unit)}
                </div>
                <p className="mt-1.5 text-[13px] font-medium text-[var(--rf-text-secondary)]">
                  {dewPointComfort(score.dewPointC)}
                </p>
              </div>
              <p className="mt-3 border-t border-[var(--rf-separator)] pt-2 text-[12px] tabular-nums text-[var(--rf-text-tertiary)]">
                Humidity <span className="font-medium text-[var(--rf-text-secondary)]">{Math.round(cur.humidity)}%</span>
              </p>
            </div>

            {/* Tile 2: Wind & Gusts */}
            <div className="glass-card flex flex-col justify-between p-4">
              <span className="sf-label-caps">Wind & Gusts</span>
              <div className="mt-2 flex items-center justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="tabular-nums text-[15px] font-semibold text-[var(--rf-text-primary)]">
                    {formatWind(cur.windMs, unit)}
                  </div>
                  <div className="tabular-nums text-[12px] text-[var(--rf-text-secondary)]">
                    Gusts {formatWind(cur.windGustsMs, unit)}
                  </div>
                  <div className="text-[11.5px] font-medium text-[var(--rf-text-tertiary)]">
                    From {compassDirection(cur.windDirDeg)}
                  </div>
                </div>
                <WindCompass
                  windDirDeg={cur.windDirDeg}
                  windMs={cur.windMs}
                  windGustsMs={cur.windGustsMs}
                  unitSystem={unit}
                  size={66}
                />
              </div>
            </div>

            {/* Tile 3: Air Quality & Pollen */}
            <div className="glass-card flex flex-col justify-between p-4">
              <span className="sf-label-caps">Air Quality</span>
              <div className="mt-2">
                <div className="flex items-baseline gap-2">
                  <span className="tabular-nums text-[28px] font-semibold tracking-[-0.03em] leading-none text-[var(--rf-text-primary)]">
                    {aq?.usAqi != null && Number.isFinite(aq.usAqi)
                      ? Math.round(aq.usAqi)
                      : '—'}
                  </span>
                  <span className={`text-[13px] font-semibold ${aqiMeta.toneClass}`}>
                    {aqiMeta.label}
                  </span>
                </div>

                <p className="mt-1.5 tabular-nums text-[12px] text-[var(--rf-text-secondary)]">
                  {aq?.pm25 != null || aq?.ozone != null ? (
                    <>
                      {aq?.pm25 != null ? `PM2.5 ${Math.round(aq.pm25)}` : ''}
                      {aq?.pm25 != null && aq?.ozone != null ? ' · ' : ''}
                      {aq?.ozone != null ? `O₃ ${Math.round(aq.ozone)}` : ''}
                    </>
                  ) : (
                    'US AQI telemetry'
                  )}
                </p>
              </div>

              <p className="mt-3 border-t border-[var(--rf-separator)] pt-2 text-[12px] tabular-nums text-[var(--rf-text-tertiary)] truncate">
                {topPollen
                  ? `${topPollen.name} pollen · ${topPollen.val}/m³`
                  : 'Pollen low'}
              </p>
            </div>

            {/* Tile 4: UV & Twilight */}
            <div className="glass-card flex flex-col justify-between p-4">
              <span className="sf-label-caps">UV & Twilight</span>
              <div className="mt-2">
                <div className="flex items-baseline gap-1.5">
                  <span className="tabular-nums text-[28px] font-semibold tracking-[-0.03em] leading-none text-[var(--rf-text-primary)]">
                    {cur.isDay ? Math.round(cur.uvIndex) : 0}
                  </span>
                  <span className="text-[12.5px] font-medium text-[var(--rf-text-secondary)]">
                    {cur.isDay ? uvCategoryLabel(cur.uvIndex) : 'Night'}
                  </span>
                  {todayDaily && Number.isFinite(todayDaily.uvMax) ? (
                    <span className="ml-auto tabular-nums text-[11px] text-[var(--rf-text-tertiary)]">
                      Peak {Math.round(todayDaily.uvMax)}
                    </span>
                  ) : null}
                </div>

                {twilight ? (
                  <div className="mt-1.5 flex items-baseline justify-between gap-1.5 tabular-nums text-[12px] text-[var(--rf-text-secondary)]">
                    <span className="truncate">
                      {twilight.nextEventLabel.replace(/^Civil /, '')} {twilight.clockTime}
                    </span>
                    {twilight.countdown && twilight.countdown !== '—' ? (
                      <span className="shrink-0 text-[11px] text-[var(--rf-text-tertiary)]">
                        {twilight.countdown}
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {twilight?.sunriseClock || twilight?.sunsetClock ? (
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--rf-separator)] pt-2 text-[11px] tabular-nums text-[var(--rf-text-tertiary)]">
                  <span className="inline-flex items-center gap-1 truncate">
                    <Sunrise className="h-3 w-3 shrink-0" aria-hidden="true" />
                    {twilight.sunriseClock || '—'}
                  </span>
                  <span className="inline-flex items-center gap-1 truncate">
                    <Sunset className="h-3 w-3 shrink-0" aria-hidden="true" />
                    {twilight.sunsetClock || '—'}
                  </span>
                </div>
              ) : null}
            </div>
          </section>

          {/* Smart Evening Card (conditional) */}
          {isEvening && tomorrowPlan ? (
            <section className="glass-card p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="sf-label-caps">Tomorrow&apos;s Planned Run</span>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="text-[16px] font-semibold tracking-[-0.01em] text-[var(--rf-text-primary)] tabular-nums">
                      Tomorrow · {tomorrowPlan.timeLabel}
                    </span>
                    <span className="text-[14px] font-medium tabular-nums text-[var(--rf-text-secondary)]">
                      {formatTemp(tomorrowPlan.averagedPoint.tempC, unit)}
                    </span>
                    <span className="text-[12.5px] text-[var(--rf-text-tertiary)]">
                      {SESSION_META[tomorrowPlan.sessionType].shortLabel}
                    </span>
                  </div>
                </div>

                <span
                  className="shrink-0 rounded-full px-3 py-1 text-[14px] font-bold tabular-nums"
                  style={{
                    backgroundColor: `${tomorrowPlan.score.accentColor}20`,
                    color: tomorrowPlan.score.accentColor,
                  }}
                >
                  {tomorrowPlan.score.displayScore}
                </span>
              </div>

              <div className="mt-3.5 flex items-center gap-2 border-t border-[var(--rf-separator)] pt-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('forecast')}
                  className="flex-1 rounded-full bg-[var(--rf-control-bg)] px-3.5 py-2 text-[13px] font-semibold text-[var(--rf-text-primary)] transition-colors hover:bg-[var(--rf-control-active-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
                >
                  Adjust in Forecast
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('kit')}
                  className="flex-1 rounded-full bg-[var(--rf-control-bg)] px-3.5 py-2 text-[13px] font-semibold text-[var(--rf-accent-blue)] transition-colors hover:bg-[var(--rf-control-active-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
                >
                  Lay Out Kit
                </button>
              </div>
            </section>
          ) : null}

          {/* Optional Night Visibility Card (ONLY when toggled ON in Settings) */}
          {profile.showNightVisibilityCard && moon ? (
            <section className="glass-card p-4 sm:p-5">
              <div className="flex items-start gap-3.5">
                <MoonPhaseDisc phase={moon.phase} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="sf-label-caps">Night Visibility</span>
                    <span className="tabular-nums text-[12px] font-semibold text-[var(--rf-text-primary)]">
                      {moon.visibilityLabel} · {moon.effectiveVisibilityPct}%
                    </span>
                  </div>
                  <p className="mt-1 text-[14px] font-semibold text-[var(--rf-text-primary)] tabular-nums">
                    {moon.phaseName} · {moon.illuminationPct}% lit
                  </p>
                  <p className="mt-1 text-[12.5px] leading-snug text-[var(--rf-text-secondary)]">
                    {moon.guidance}
                  </p>
                </div>
              </div>
            </section>
          ) : null}
        </div>
      ) : !showSkeleton ? (
        <div className="glass-card p-6 text-center">
          <p className="text-[15px] font-semibold text-[var(--rf-text-primary)]">
            Weather data unavailable
          </p>
          <p className="mt-1 text-[13px] text-[var(--rf-text-secondary)]">
            {error || 'Check your connection and try refreshing.'}
          </p>
          <button
            type="button"
            onClick={refreshWithGPS}
            className="mt-4 rounded-full bg-[var(--rf-accent-blue)] px-4 py-2 text-[13px] font-semibold text-white active:scale-95"
          >
            Retry
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default TodayTab;
