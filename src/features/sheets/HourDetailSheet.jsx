import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../../state/AppContext';
import {
  compassDirection,
  decodeWeatherCode,
  formatPace,
  formatPaceDelta,
  formatPrecip,
  formatTemp,
  formatTempWithUnit,
  formatWind,
} from '../../engine';
import {
  GearIconBadge,
  IOSSheet,
  ScoreRing,
  SegmentedControl,
} from '../../components/ios';

const WBGT_FLAG_DOT = {
  green: 'bg-emerald-500',
  yellow: 'bg-amber-400',
  red: 'bg-red-500',
  black: 'bg-slate-900 dark:bg-slate-950 ring-1 ring-slate-400 dark:ring-white/60',
};

const ALERT_TONE = {
  storm: 'bg-red-500/15 text-red-700 dark:text-red-300',
  ice: 'bg-red-500/15 text-red-700 dark:text-red-300',
  heat: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  aqi: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  wind: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  rain: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  uv: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
};

function formatFactorPoints(penalty) {
  if (penalty < 0) {
    const absVal = Math.abs(penalty);
    return `+${Number.isInteger(absVal) ? absVal : absVal.toFixed(1)} bonus`;
  }
  if (penalty === 0) return '0 pts';
  return `-${Number.isInteger(penalty) ? penalty : penalty.toFixed(1)} pts`;
}

function factorBadgeClass(factor) {
  if (factor.penalty < 0 || factor.impact === 'bonus') {
    return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
  }
  if (factor.penalty === 0) {
    return 'bg-[var(--rf-control-bg)] text-[var(--rf-text-tertiary)]';
  }
  if (factor.impact === 'critical') {
    return 'bg-red-500/15 text-red-700 dark:text-red-300';
  }
  if (factor.impact === 'high') {
    return 'bg-orange-500/15 text-orange-700 dark:text-orange-300';
  }
  if (factor.impact === 'medium') {
    return 'bg-amber-500/15 text-amber-800 dark:text-amber-300';
  }
  return 'bg-sky-500/12 text-sky-700 dark:text-sky-300';
}

export function HourDetailSheet({ open = false, onClose, slot }) {
  const { profile, closeSheet } = useApp();
  const handleClose = onClose || closeSheet;

  // Preserve the last non-null slot so exit spring animation stays populated
  const lastSlotRef = useRef(slot);
  if (slot) {
    lastSlotRef.current = slot;
  }
  const activeSlot = slot || lastSlotRef.current;

  const [kitView, setKitView] = useState(profile.kitPreference || 'performance');

  useEffect(() => {
    if (open) {
      setKitView(profile.kitPreference || 'performance');
    }
  }, [open, profile.kitPreference]);

  const unit = profile.unitSystem;
  const wxInfo = activeSlot
    ? decodeWeatherCode(activeSlot.hour.weatherCode, activeSlot.hour.isDay)
    : null;

  const activeKitItems = activeSlot
    ? kitView === 'comfort'
      ? activeSlot.kit.comfort
      : activeSlot.kit.performance
    : [];

  const wbgtDotClass =
    activeSlot && activeSlot.score.wbgt.wbgtF >= 60 && activeSlot.score.wbgt.flag !== 'none'
      ? WBGT_FLAG_DOT[activeSlot.score.wbgt.flag]
      : null;

  return (
    <IOSSheet
      open={Boolean(open && activeSlot)}
      onClose={handleClose}
      title={activeSlot ? activeSlot.timeLabel : 'Hour Details'}
      subtitle={wxInfo ? wxInfo.label : ''}
    >
      {activeSlot ? (
        <div className="space-y-5">
          {/* Top Summary: Score Ring + Temp / Feels / WBGT */}
          <section className="flex items-center gap-4 rounded-[22px] bg-[var(--rf-control-bg)] p-4">
            <div className="shrink-0">
              <ScoreRing
                score={activeSlot.score.displayScore}
                label={activeSlot.score.label}
                accentColor={activeSlot.score.accentColor}
                size={106}
                strokeWidth={9}
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="tabular-nums text-[38px] font-light tracking-[-0.04em] leading-none text-[var(--rf-text-primary)]">
                {formatTemp(activeSlot.hour.tempC, unit)}
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] tabular-nums text-[var(--rf-text-secondary)]">
                <span>Feels {formatTemp(activeSlot.score.feelsLikeC, unit)}</span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--rf-control-active-bg)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--rf-text-primary)]">
                  {wbgtDotClass ? (
                    <span className={`h-1.5 w-1.5 rounded-full ${wbgtDotClass}`} />
                  ) : null}
                  WBGT {formatTemp(activeSlot.score.wbgt.wbgtC, unit)}
                </span>
              </div>

              {activeSlot.alerts.length > 0 ? (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {activeSlot.alerts.map((al, i) => (
                    <span
                      key={`${al.type}-${i}`}
                      className={`tabular-nums rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                        ALERT_TONE[al.type] ||
                        'bg-[var(--rf-control-active-bg)] text-[var(--rf-text-secondary)]'
                      }`}
                    >
                      {al.label}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </section>

          {/* Compact Hourly Telemetry Grid */}
          <section aria-label="Hourly conditions" className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div className="rounded-2xl bg-[var(--rf-control-bg)] px-3.5 py-2.5">
              <div className="sf-label-caps">Dew Point</div>
              <div className="mt-1 tabular-nums text-[15px] font-semibold text-[var(--rf-text-primary)]">
                {formatTempWithUnit(activeSlot.score.dewPointC, unit)}
              </div>
              <div className="tabular-nums text-[11.5px] text-[var(--rf-text-tertiary)]">
                RH {Math.round(activeSlot.hour.humidity)}%
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--rf-control-bg)] px-3.5 py-2.5">
              <div className="sf-label-caps">Wind & Gusts</div>
              <div className="mt-1 tabular-nums text-[15px] font-semibold text-[var(--rf-text-primary)]">
                {formatWind(activeSlot.hour.windMs, unit)}{' '}
                <span className="text-[12px] font-medium text-[var(--rf-text-secondary)]">
                  {compassDirection(activeSlot.hour.windDirDeg)}
                </span>
              </div>
              <div className="tabular-nums text-[11.5px] text-[var(--rf-text-tertiary)]">
                Gusts {formatWind(activeSlot.hour.windGustsMs, unit)}
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--rf-control-bg)] px-3.5 py-2.5">
              <div className="sf-label-caps">Precip</div>
              <div className="mt-1 tabular-nums text-[15px] font-semibold text-[var(--rf-text-primary)]">
                {Math.round(activeSlot.hour.precipProb)}%
              </div>
              <div className="tabular-nums text-[11.5px] text-[var(--rf-text-tertiary)]">
                {activeSlot.hour.precipMm > 0.05
                  ? formatPrecip(activeSlot.hour.precipMm, unit)
                  : 'Dry'}
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--rf-control-bg)] px-3.5 py-2.5">
              <div className="sf-label-caps">UV Index</div>
              <div className="mt-1 tabular-nums text-[15px] font-semibold text-[var(--rf-text-primary)]">
                {activeSlot.hour.isDay ? Math.round(activeSlot.hour.uvIndex) : 0}
              </div>
              <div className="text-[11.5px] text-[var(--rf-text-tertiary)]">
                {activeSlot.hour.isDay ? 'Daylight' : 'Night'}
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--rf-control-bg)] px-3.5 py-2.5">
              <div className="sf-label-caps">US AQI</div>
              <div className="mt-1 tabular-nums text-[15px] font-semibold text-[var(--rf-text-primary)]">
                {activeSlot.hour.airQuality?.usAqi != null
                  ? Math.round(activeSlot.hour.airQuality.usAqi)
                  : '—'}
              </div>
              <div className="text-[11.5px] text-[var(--rf-text-tertiary)]">
                {activeSlot.hour.airQuality?.usAqi != null
                  ? activeSlot.hour.airQuality.usAqi <= 50
                    ? 'Good'
                    : activeSlot.hour.airQuality.usAqi <= 100
                      ? 'Moderate'
                      : 'Elevated'
                  : 'Unavailable'}
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--rf-control-bg)] px-3.5 py-2.5">
              <div className="sf-label-caps">Pace Impact</div>
              <div className="mt-1 tabular-nums text-[15px] font-semibold text-[var(--rf-text-primary)]">
                {formatPace(activeSlot.pace.adjustedPaceSecPerKm, unit)}
              </div>
              <div className="tabular-nums text-[11.5px] text-[var(--rf-text-tertiary)]">
                {activeSlot.pace.totalDeltaSecPerKm >= 1
                  ? `${formatPaceDelta(activeSlot.pace.totalDeltaSecPerKm, unit)} net`
                  : 'Optimal'}
              </div>
            </div>
          </section>

          {/* Recommended Kit for this Hour (Performance vs Comfort Toggle) */}
          <section aria-label="Recommended kit for this hour" className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="sf-label-caps px-1">Recommended Kit</h3>
              <div className="w-[186px] shrink-0">
                <SegmentedControl
                  size="sm"
                  layoutId="hour-detail-kit-toggle"
                  value={kitView}
                  onChange={setKitView}
                  options={[
                    { value: 'performance', label: 'Performance' },
                    { value: 'comfort', label: 'Comfort' },
                  ]}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {activeKitItems.map((item) => (
                <div
                  key={item.key}
                  className="inline-flex items-center gap-2 rounded-2xl border border-[var(--rf-glass-border-subtle)] bg-[var(--rf-control-bg)] py-1.5 pl-1.5 pr-3"
                >
                  <GearIconBadge gearKey={item.replacesKey || item.key} category={item.category} size="sm" />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold leading-tight text-[var(--rf-text-primary)]">
                      {item.label}
                    </div>
                    {item.reason ? (
                      <div className="text-[10.5px] leading-tight text-[var(--rf-text-tertiary)]">
                        {item.reason}
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            {activeSlot.kit.tempSwingWarning ? (
              <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-[12px] leading-snug text-amber-800 dark:text-amber-300">
                {activeSlot.kit.tempSwingWarning}
              </p>
            ) : null}
          </section>

          {/* Itemized Score Factors */}
          <section aria-label="Score factors">
            <h3 className="sf-label-caps mb-2 px-1">Score Factors</h3>
            <div className="ios-inset-group">
              {activeSlot.score.factors.map((factor) => (
                <div
                  key={factor.key}
                  className="ios-row-divider flex items-start justify-between gap-3 px-4 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13.5px] font-semibold text-[var(--rf-text-primary)]">
                        {factor.label}
                      </span>
                      <span className="tabular-nums text-[12px] text-[var(--rf-text-secondary)]">
                        {factor.valueDisplay}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11.5px] leading-snug text-[var(--rf-text-tertiary)]">
                      {factor.detail}
                    </p>
                  </div>

                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${factorBadgeClass(
                      factor
                    )}`}
                  >
                    {formatFactorPoints(factor.penalty)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : null}
    </IOSSheet>
  );
}

export default HourDetailSheet;
