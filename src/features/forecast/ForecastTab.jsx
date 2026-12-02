import React, { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import {
  SESSION_META,
  decodeWeatherCode,
  formatDuration,
  formatHourShort,
  formatPace,
  formatPaceDelta,
  formatTemp,
  formatWind,
  getLocationNowParts,
} from '../../engine';
import {
  GearIconBadge,
  HourlyChart,
  ScoreRing,
  SegmentedControl,
} from '../../components/ios';

const SESSION_ORDER = ['recovery', 'easy', 'tempo', 'intervals', 'long', 'race'];
const QUICK_TOMORROW_HOURS = [5, 6, 7, 8, 9, 12, 16, 17, 18, 19];
const ALL_HOURS = Array.from({ length: 24 }, (_, i) => i);

const ALERT_PILL_STYLES = {
  storm: 'bg-red-500/15 text-red-700 dark:text-red-300',
  ice: 'bg-red-500/15 text-red-700 dark:text-red-300',
  heat: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  aqi: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  wind: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  rain: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  uv: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
};

function ForecastSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-label="Loading RunFit hourly forecast">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="glass-card h-32 p-5" />
        <div className="glass-card h-32 p-5" />
      </div>
      <div className="glass-card h-64 p-5" />
      <div className="ios-inset-group h-72" />
    </div>
  );
}

export function ForecastTab() {
  const {
    profile,
    updateProfile,
    place,
    session,
    weather,
    loading,
    setActiveTab,
    openSheet,
    forecastAnalysis,
    tomorrowPlan,
  } = useApp();

  const [chartMetric, setChartMetric] = useState('score');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [dayFilter, setDayFilter] = useState('next12');

  const unit = profile.unitSystem;
  const slots = forecastAnalysis?.slots || [];
  const bestWindows = forecastAnalysis?.bestWindows || { today: null, tomorrow: null };

  const chartSlots = useMemo(() => slots.slice(0, 24), [slots]);
  const safeSelectedIdx =
    chartSlots.length > 0 ? Math.min(Math.max(0, selectedIdx), chartSlots.length - 1) : 0;
  const selectedSlot = chartSlots[safeSelectedIdx] || null;

  const { dateKey: todayDateKey, tomorrowDateKey } = useMemo(() => {
    if (!weather) return { dateKey: '', tomorrowDateKey: '' };
    return getLocationNowParts(weather.utcOffsetSeconds);
  }, [weather]);

  const filteredSlots = useMemo(() => {
    if (slots.length === 0) return [];
    if (dayFilter === 'today') {
      const todayOnly = slots.filter((s) => s.hour.localDateKey === todayDateKey);
      return todayOnly.length > 0 ? todayOnly : slots.slice(0, 12);
    }
    if (dayFilter === 'tomorrow') {
      return slots.filter((s) => s.hour.localDateKey === tomorrowDateKey);
    }
    return slots.slice(0, 12);
  }, [slots, dayFilter, todayDateKey, tomorrowDateKey]);

  const availableBestWindows = [bestWindows.today, bestWindows.tomorrow].filter(Boolean);

  const tomorrowKitItems = useMemo(() => {
    if (!tomorrowPlan?.kit) return [];
    return profile.kitPreference === 'comfort'
      ? tomorrowPlan.kit.comfort
      : tomorrowPlan.kit.performance;
  }, [tomorrowPlan?.kit, profile.kitPreference]);

  return (
    <div className="pb-28">
      {/* Page Header */}
      <header className="mb-4">
        <h1 className="text-[30px] font-bold tracking-[-0.03em] leading-tight text-[var(--rf-text-primary)]">
          Forecast
        </h1>
        <p className="mt-0.5 text-[13.5px] font-medium text-[var(--rf-text-secondary)]">
          {place?.name || 'Current Location'}
          <span className="mx-1.5 opacity-50">·</span>
          {SESSION_META[session.sessionType]?.label || 'Easy Run'}
          <span className="mx-1.5 opacity-50">·</span>
          <span className="tabular-nums">{formatDuration(session.durationMin)}</span>
        </p>
      </header>

      {!weather && loading ? <ForecastSkeleton /> : null}

      {weather && slots.length > 0 ? (
        <div className="space-y-4">
          {/* Best Run Windows (Today & Tomorrow side-by-side) */}
          {availableBestWindows.length > 0 ? (
            <section
              aria-label="Best run windows"
              className={`grid gap-3.5 ${
                availableBestWindows.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {availableBestWindows.map((win) => {
                const wx = decodeWeatherCode(win.slot.hour.weatherCode, win.slot.hour.isDay);
                return (
                  <button
                    key={win.dayLabel}
                    type="button"
                    onClick={() => openSheet('hour', win.slot)}
                    className="glass-card flex flex-col justify-between p-4 sm:p-5 text-left transition-transform duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="sf-label-caps">Best Window · {win.dayLabel}</span>
                      <span
                        className="tabular-nums rounded-full px-2.5 py-0.5 text-[13px] font-bold"
                        style={{
                          backgroundColor: `${win.slot.score.accentColor}20`,
                          color: win.slot.score.accentColor,
                        }}
                      >
                        {win.slot.score.displayScore}
                      </span>
                    </div>

                    <div className="mt-2 flex items-baseline justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--rf-text-primary)] tabular-nums">
                          {win.dayLabel} · {win.slot.timeLabel}
                        </div>
                        <p className="mt-0.5 truncate text-[12.5px] text-[var(--rf-text-secondary)]">
                          {wx.label} · Wind {formatWind(win.slot.hour.windMs, unit)}
                        </p>
                      </div>
                      <span className="shrink-0 tabular-nums text-[26px] font-light tracking-[-0.03em] text-[var(--rf-text-primary)]">
                        {formatTemp(win.slot.hour.tempC, unit)}
                      </span>
                    </div>

                    {win.highlights.length > 0 ? (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        {win.highlights.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full bg-[var(--rf-control-bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--rf-text-secondary)]"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </button>
                );
              })}
            </section>
          ) : null}

          {/* Interactive 24h Trend Chart Card */}
          <section className="glass-card p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="sf-label-caps">Next 24 Hours</h2>
                <p className="mt-0.5 text-[12px] text-[var(--rf-text-tertiary)]">
                  Drag chart to scrub hour by hour
                </p>
              </div>
              <div className="w-[148px] shrink-0">
                <SegmentedControl
                  size="sm"
                  layoutId="forecast-chart-metric"
                  value={chartMetric}
                  onChange={setChartMetric}
                  options={[
                    { value: 'score', label: 'Score' },
                    { value: 'temp', label: 'Temp' },
                  ]}
                />
              </div>
            </div>

            <HourlyChart
              slots={chartSlots}
              unitSystem={unit}
              metric={chartMetric}
              selectedIndex={safeSelectedIdx}
              onSelectIndex={setSelectedIdx}
            />

            {selectedSlot ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--rf-separator)] pt-3">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] tabular-nums text-[var(--rf-text-secondary)]">
                  <span className="font-semibold text-[var(--rf-text-primary)]">
                    {selectedSlot.timeLabel}
                  </span>
                  <span>{formatTemp(selectedSlot.hour.tempC, unit)}</span>
                  <span className="opacity-40">·</span>
                  <span>{formatWind(selectedSlot.hour.windMs, unit)}</span>
                  <span className="opacity-40">·</span>
                  <span>
                    {selectedSlot.hour.precipProb > 0
                      ? `${Math.round(selectedSlot.hour.precipProb)}% precip`
                      : 'Dry'}
                  </span>
                  <span
                    className="rounded-full px-2 py-0.5 text-[11.5px] font-bold"
                    style={{
                      backgroundColor: `${selectedSlot.score.accentColor}1E`,
                      color: selectedSlot.score.accentColor,
                    }}
                  >
                    {selectedSlot.score.displayScore} {selectedSlot.score.label}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => openSheet('hour', selectedSlot)}
                  className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[var(--rf-control-bg)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--rf-accent-blue)] transition-colors hover:bg-[var(--rf-control-active-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
                >
                  Inspect Hour
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </section>

          {/* Tomorrow's Run Planner Card */}
          <section className="glass-card p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="sf-label-caps">Tomorrow&apos;s Run Planner</h2>
                <p className="mt-0.5 text-[12px] text-[var(--rf-text-tertiary)]">
                  3-hour averaged forecast around your start time
                </p>
              </div>

              <label className="relative inline-flex items-center">
                <span className="sr-only">Choose any tomorrow start hour</span>
                <select
                  value={profile.tomorrowRunHour}
                  onChange={(e) => updateProfile({ tomorrowRunHour: Number(e.target.value) })}
                  className="tabular-nums rounded-full border border-[var(--rf-glass-border-subtle)] bg-[var(--rf-control-bg)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--rf-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
                >
                  {ALL_HOURS.map((hr) => (
                    <option key={hr} value={hr}>
                      {formatHourShort(hr)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Quick Hour Pills */}
            <div className="no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {QUICK_TOMORROW_HOURS.map((hr) => {
                const isSelected = profile.tomorrowRunHour === hr;
                return (
                  <button
                    key={hr}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => updateProfile({ tomorrowRunHour: hr })}
                    className={`tabular-nums shrink-0 rounded-full px-3 py-1 text-[12px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)] ${
                      isSelected
                        ? 'bg-[var(--rf-accent-blue)] font-semibold text-white'
                        : 'bg-[var(--rf-control-bg)] font-medium text-[var(--rf-text-secondary)] hover:text-[var(--rf-text-primary)]'
                    }`}
                  >
                    {formatHourShort(hr)}
                  </button>
                );
              })}
            </div>

            {/* Compact Session Type Selector for Tomorrow */}
            <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {SESSION_ORDER.map((key) => {
                const isSelected = profile.tomorrowSessionType === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => updateProfile({ tomorrowSessionType: key })}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)] ${
                      isSelected
                        ? 'bg-[var(--rf-control-active-bg)] font-semibold text-[var(--rf-text-primary)] ring-1 ring-inset ring-[var(--rf-glass-border-subtle)] shadow-sm'
                        : 'bg-transparent font-medium text-[var(--rf-text-tertiary)] hover:text-[var(--rf-text-primary)]'
                    }`}
                  >
                    {SESSION_META[key].shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Tomorrow Plan Readout */}
            {tomorrowPlan ? (
              <div className="mt-4 border-t border-[var(--rf-separator)] pt-4">
                <div className="flex items-center gap-4">
                  <ScoreRing
                    score={tomorrowPlan.score.displayScore}
                    label={tomorrowPlan.score.label}
                    accentColor={tomorrowPlan.score.accentColor}
                    size={88}
                    strokeWidth={8}
                  />

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="tabular-nums text-[22px] font-semibold tracking-[-0.02em] text-[var(--rf-text-primary)]">
                        {formatTemp(tomorrowPlan.averagedPoint.tempC, unit)}
                      </span>
                      <span className="tabular-nums text-[12.5px] text-[var(--rf-text-secondary)]">
                        WBGT {formatTemp(tomorrowPlan.score.wbgt.wbgtC, unit)}
                      </span>
                    </div>

                    <p className="tabular-nums text-[12.5px] text-[var(--rf-text-secondary)]">
                      Target pace{' '}
                      <strong className="font-semibold text-[var(--rf-text-primary)]">
                        {formatPace(tomorrowPlan.pace.adjustedPaceSecPerKm, unit)}
                      </strong>
                      {tomorrowPlan.pace.totalDeltaSecPerKm >= 1
                        ? ` (${formatPaceDelta(tomorrowPlan.pace.totalDeltaSecPerKm, unit)})`
                        : ' (Optimal)'}
                    </p>

                    <div className="flex items-center gap-1.5 pt-1">
                      {tomorrowKitItems.slice(0, 4).map((item) => (
                        <span key={item.key} title={item.label}>
                          <GearIconBadge
                            gearKey={item.key}
                            category={item.category}
                            size="sm"
                          />
                        </span>
                      ))}
                      {tomorrowKitItems.length > 4 ? (
                        <span className="tabular-nums pl-0.5 text-[11.5px] font-medium text-[var(--rf-text-tertiary)]">
                          +{tomorrowKitItems.length - 4}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('kit')}
                  className="mt-3.5 flex w-full items-center justify-between rounded-2xl bg-[var(--rf-control-bg)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--rf-accent-blue)] transition-colors hover:bg-[var(--rf-control-active-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
                >
                  <span>View Tomorrow&apos;s Full Kit</span>
                  <ChevronRight className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                </button>
              </div>
            ) : (
              <p className="mt-4 border-t border-[var(--rf-separator)] pt-3 text-[13px] text-[var(--rf-text-tertiary)]">
                Tomorrow&apos;s hourly data is not yet available.
              </p>
            )}
          </section>

          {/* 48-Hour Detailed List */}
          <section aria-label="Detailed hourly forecast">
            <div className="mb-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="sf-label-caps px-1">Hourly Breakdown</h2>
              <div className="w-full sm:w-[270px]">
                <SegmentedControl
                  size="sm"
                  layoutId="forecast-day-filter"
                  value={dayFilter}
                  onChange={setDayFilter}
                  options={[
                    { value: 'next12', label: 'Next 12h' },
                    { value: 'today', label: 'Today' },
                    { value: 'tomorrow', label: 'Tomorrow' },
                  ]}
                />
              </div>
            </div>

            <div className="ios-inset-group">
              {filteredSlots.length === 0 ? (
                <div className="px-4 py-8 text-center text-[13.5px] text-[var(--rf-text-tertiary)]">
                  No hourly entries available for this window.
                </div>
              ) : (
                filteredSlots.map((slot) => {
                  const wx = decodeWeatherCode(slot.hour.weatherCode, slot.hour.isDay);
                  const isTomorrowInNext12 =
                    dayFilter === 'next12' &&
                    tomorrowDateKey &&
                    slot.hour.localDateKey === tomorrowDateKey;

                  return (
                    <button
                      key={`${slot.hour.epochMs}-${slot.hour.localHour}`}
                      type="button"
                      onClick={() => openSheet('hour', slot)}
                      className="ios-row-divider flex w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-black/[0.025] active:bg-black/[0.05] dark:hover:bg-white/[0.04] dark:active:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--rf-accent-blue)]"
                    >
                      {/* Time column */}
                      <div className="w-[54px] shrink-0">
                        <div className="tabular-nums text-[14px] font-semibold text-[var(--rf-text-primary)]">
                          {slot.timeLabel}
                        </div>
                        {isTomorrowInNext12 ? (
                          <div className="text-[10px] font-medium uppercase tracking-[0.04em] text-[var(--rf-text-tertiary)]">
                            Tmrw
                          </div>
                        ) : null}
                      </div>

                      {/* Weather & Telemetry column */}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-[14px] font-medium text-[var(--rf-text-primary)]">
                            {wx.label}
                          </span>
                          {slot.alerts.map((al, i) => (
                            <span
                              key={`${al.type}-${i}`}
                              className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                                ALERT_PILL_STYLES[al.type] ||
                                'bg-[var(--rf-control-bg)] text-[var(--rf-text-secondary)]'
                              }`}
                            >
                              {al.label}
                            </span>
                          ))}
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums text-[12px] text-[var(--rf-text-secondary)]">
                          <span className="font-semibold text-[var(--rf-text-primary)]">
                            {formatTemp(slot.hour.tempC, unit)}
                          </span>
                          <span>
                            {slot.score.thermalMetric === 'wbgt'
                              ? `WBGT ${formatTemp(slot.score.wbgt.wbgtC, unit)}`
                              : `Feels ${formatTemp(slot.score.feelsLikeC, unit)}`}
                          </span>
                          <span>{formatWind(slot.hour.windMs, unit)}</span>
                          <span>
                            {slot.hour.precipProb > 0
                              ? `${Math.round(slot.hour.precipProb)}%`
                              : 'Dry'}
                          </span>
                        </div>
                      </div>

                      {/* Score pill + chevron */}
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          className="min-w-[40px] rounded-full px-2.5 py-1 text-center tabular-nums text-[13px] font-bold"
                          style={{
                            backgroundColor: `${slot.score.accentColor}20`,
                            color: slot.score.accentColor,
                          }}
                        >
                          {slot.score.displayScore}
                        </span>
                        <ChevronRight
                          className="h-4 w-4 text-[var(--rf-text-tertiary)]"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>
        </div>
      ) : !loading ? (
        <div className="glass-card p-6 text-center">
          <p className="text-[15px] font-semibold text-[var(--rf-text-primary)]">
            Forecast unavailable
          </p>
          <p className="mt-1 text-[13px] text-[var(--rf-text-secondary)]">
            Hourly conditions will appear here once weather data loads.
          </p>
        </div>
      ) : null}
    </div>
  );
}

export default ForecastTab;
