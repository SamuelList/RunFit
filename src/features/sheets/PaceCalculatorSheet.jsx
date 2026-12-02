import React, { useMemo, useState } from 'react';
import { ArrowRight, Compass, Minus, Plus } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import {
  clamp,
  compassDirection,
  formatPace,
  formatPaceDelta,
  formatTempWithUnit,
  formatWind,
  secPerKmToUnit,
  unitPaceToSecPerKm,
} from '../../engine';
import { IOSSheet, IOSSlider } from '../../components/ios';

const ANGLE_PRESETS = [
  { angle: 0, label: '0° Headwind' },
  { angle: 90, label: '90° Crosswind' },
  { angle: 180, label: '180° Tailwind' },
];

function windAngleDescriptor(deg) {
  if (deg <= 20) return 'Direct Headwind';
  if (deg <= 70) return 'Quartering Headwind';
  if (deg <= 110) return 'Crosswind';
  if (deg <= 160) return 'Quartering Tailwind';
  return 'Direct Tailwind';
}

function deltaToneClass(deltaSec) {
  if (deltaSec <= -1) return 'text-emerald-600 dark:text-emerald-400';
  if (deltaSec >= 10) return 'text-orange-600 dark:text-orange-400';
  if (deltaSec >= 2) return 'text-amber-700 dark:text-amber-300';
  return 'text-[var(--rf-text-secondary)]';
}

export function PaceCalculatorSheet({ open = false, onClose }) {
  const { profile, updateProfile, weather, currentAnalysis, closeSheet } = useApp();
  const handleClose = onClose || closeSheet;

  const [windAngleDeg, setWindAngleDeg] = useState(0);

  const unit = profile.unitSystem;
  const pace = currentAnalysis?.pace;
  const score = currentAnalysis?.score;
  const cur = weather?.current;

  // Slider bounds in the user's display unit (sec/mi for imperial, sec/km for metric)
  const minUnitSec = unit === 'imperial' ? 270 : 165; // 4:30/mi or 2:45/km
  const maxUnitSec = unit === 'imperial' ? 900 : 560; // 15:00/mi or 9:20/km

  const currentUnitSec = useMemo(() => {
    const raw = Math.round(secPerKmToUnit(profile.referencePaceSecPerKm, unit) / 5) * 5;
    return clamp(raw, minUnitSec, maxUnitSec);
  }, [profile.referencePaceSecPerKm, unit, minUnitSec, maxUnitSec]);

  const setReferenceUnitPace = (nextUnitSec) => {
    const clampedUnit = clamp(Math.round(nextUnitSec), minUnitSec, maxUnitSec);
    const nextSecPerKm = clamp(Math.round(unitPaceToSecPerKm(clampedUnit, unit)), 150, 720);
    updateProfile({ referencePaceSecPerKm: nextSecPerKm });
  };

  // Smooth aerodynamic interpolation for the interactive 0°..180° course wind simulator
  const simulatedWind = useMemo(() => {
    if (!pace) {
      return { windDeltaSecPerKm: 0, totalSplitPaceSecPerKm: profile.referencePaceSecPerKm };
    }
    const rad = (windAngleDeg * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);
    const axialWeight = cosA * cosA;
    const crossWeight = sinA * sinA;

    const windDeltaSecPerKm =
      windAngleDeg <= 90
        ? axialWeight * pace.headwindDeltaSecPerKm + crossWeight * pace.crosswindDeltaSecPerKm
        : axialWeight * pace.tailwindDeltaSecPerKm + crossWeight * pace.crosswindDeltaSecPerKm;

    const totalSplitPaceSecPerKm =
      pace.referencePaceSecPerKm +
      pace.heatDeltaSecPerKm +
      pace.coldDeltaSecPerKm +
      windDeltaSecPerKm;

    return { windDeltaSecPerKm, totalSplitPaceSecPerKm };
  }, [pace, windAngleDeg, profile.referencePaceSecPerKm]);

  const showColdRow =
    (pace && pace.coldDeltaSecPerKm > 0) || (score && score.feelsLikeC < 0);

  return (
    <IOSSheet
      open={open}
      onClose={handleClose}
      title="Pace & Wind Adjuster"
      subtitle="Physiological effort equivalents"
    >
      {!pace || !score || !cur ? (
        <div className="py-8 text-center text-[14px] text-[var(--rf-text-tertiary)]">
          Loading pace telemetry…
        </div>
      ) : (
        <div className="space-y-5">
          {/* Hero: Reference Pace -> Adjusted Target Pace */}
          <section className="rounded-[22px] bg-[var(--rf-control-bg)] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="sf-label-caps">Reference</div>
                <div className="mt-1 tabular-nums text-[22px] font-semibold tracking-[-0.02em] text-[var(--rf-text-secondary)]">
                  {formatPace(pace.referencePaceSecPerKm, unit)}
                </div>
              </div>

              <ArrowRight
                className="h-5 w-5 shrink-0 text-[var(--rf-text-tertiary)]"
                strokeWidth={2}
                aria-hidden="true"
              />

              <div className="min-w-0 text-right">
                <div className="sf-label-caps">Adjusted Target</div>
                <div className="mt-1 tabular-nums text-[28px] font-bold tracking-[-0.03em] leading-none text-[var(--rf-text-primary)]">
                  {formatPace(pace.adjustedPaceSecPerKm, unit)}
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rf-separator)] pt-2.5 text-[12.5px] tabular-nums">
              <span className="font-medium text-[var(--rf-text-secondary)]">
                Out-and-back net adjustment
              </span>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                    pace.totalDeltaSecPerKm >= 2
                      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {formatPaceDelta(pace.totalDeltaSecPerKm, unit)}
                </span>
                {pace.heatSlowdownPct > 0 ? (
                  <span className="text-[12px] font-semibold text-amber-700 dark:text-amber-300">
                    +{pace.heatSlowdownPct}% heat
                  </span>
                ) : null}
              </div>
            </div>
          </section>

          {/* Interactive Reference Pace Stepper + Slider */}
          <section aria-label="Reference pace control" className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="sf-label-caps">Your Goal / Easy Reference Pace</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setReferenceUnitPace(currentUnitSec - 5)}
                  aria-label="5 seconds faster"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--rf-control-bg)] text-[var(--rf-text-primary)] transition-colors hover:bg-[var(--rf-control-active-bg)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
                >
                  <Minus className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                </button>
                <span className="min-w-[78px] text-center tabular-nums text-[14px] font-semibold text-[var(--rf-text-primary)]">
                  {formatPace(pace.referencePaceSecPerKm, unit)}
                </span>
                <button
                  type="button"
                  onClick={() => setReferenceUnitPace(currentUnitSec + 5)}
                  aria-label="5 seconds slower"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--rf-control-bg)] text-[var(--rf-text-primary)] transition-colors hover:bg-[var(--rf-control-active-bg)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                </button>
              </div>
            </div>

            <IOSSlider
              min={minUnitSec}
              max={maxUnitSec}
              step={5}
              value={currentUnitSec}
              onChange={setReferenceUnitPace}
              leftLabel={unit === 'imperial' ? '4:30/mi' : '2:45/km'}
              rightLabel={unit === 'imperial' ? '15:00/mi' : '9:20/km'}
            />
          </section>

          {/* Breakdown Table */}
          <section aria-label="Pace impact breakdown">
            <h3 className="sf-label-caps mb-2 px-1">Environmental Breakdown</h3>
            <div className="ios-inset-group">
              <div className="ios-row-divider flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <div className="text-[14px] font-medium text-[var(--rf-text-primary)]">
                    Heat & Dew Point Load
                  </div>
                  <div className="text-[12px] text-[var(--rf-text-tertiary)] tabular-nums">
                    WBGT {formatTempWithUnit(score.wbgt.wbgtC, unit)} · Dew Point{' '}
                    {formatTempWithUnit(score.dewPointC, unit)}
                    {pace.heatSlowdownPct > 0 ? ` (${pace.heatSlowdownPct}%)` : ''}
                  </div>
                </div>
                <span
                  className={`tabular-nums text-[14px] font-semibold ${deltaToneClass(
                    pace.heatDeltaSecPerKm
                  )}`}
                >
                  {formatPaceDelta(pace.heatDeltaSecPerKm, unit)}
                </span>
              </div>

              <div className="ios-row-divider flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <div className="text-[14px] font-medium text-[var(--rf-text-primary)]">
                    Direct Headwind
                  </div>
                  <div className="text-[12px] text-[var(--rf-text-tertiary)] tabular-nums">
                    Sustained {formatWind(cur.windMs, unit)} from {compassDirection(cur.windDirDeg)}
                  </div>
                </div>
                <span
                  className={`tabular-nums text-[14px] font-semibold ${deltaToneClass(
                    pace.headwindDeltaSecPerKm
                  )}`}
                >
                  {formatPaceDelta(pace.headwindDeltaSecPerKm, unit)}
                </span>
              </div>

              <div className="ios-row-divider flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <div className="text-[14px] font-medium text-[var(--rf-text-primary)]">
                    Direct Tailwind
                  </div>
                  <div className="text-[12px] text-[var(--rf-text-tertiary)]">
                    Recovers ~50% of headwind drag
                  </div>
                </div>
                <span
                  className={`tabular-nums text-[14px] font-semibold ${deltaToneClass(
                    pace.tailwindDeltaSecPerKm
                  )}`}
                >
                  {formatPaceDelta(pace.tailwindDeltaSecPerKm, unit)}
                </span>
              </div>

              <div className="ios-row-divider flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <div className="text-[14px] font-medium text-[var(--rf-text-primary)]">
                    Crosswind
                  </div>
                  <div className="text-[12px] text-[var(--rf-text-tertiary)]">
                    Lateral yaw & stride stabilization
                  </div>
                </div>
                <span
                  className={`tabular-nums text-[14px] font-semibold ${deltaToneClass(
                    pace.crosswindDeltaSecPerKm
                  )}`}
                >
                  {formatPaceDelta(pace.crosswindDeltaSecPerKm, unit)}
                </span>
              </div>

              {showColdRow ? (
                <div className="ios-row-divider flex items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <div className="text-[14px] font-medium text-[var(--rf-text-primary)]">
                      Cold & Layering Drag
                    </div>
                    <div className="text-[12px] text-[var(--rf-text-tertiary)] tabular-nums">
                      Feels like {formatTempWithUnit(score.feelsLikeC, unit)}
                    </div>
                  </div>
                  <span
                    className={`tabular-nums text-[14px] font-semibold ${deltaToneClass(
                      pace.coldDeltaSecPerKm
                    )}`}
                  >
                    {formatPaceDelta(pace.coldDeltaSecPerKm, unit)}
                  </span>
                </div>
              ) : null}
            </div>
          </section>

          {/* Interactive Course Heading / Wind Angle Simulator */}
          <section
            aria-label="Course wind angle simulator"
            className="rounded-[22px] bg-[var(--rf-control-bg)] p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <Compass
                    className="h-3.5 w-3.5 text-[var(--rf-accent-blue)]"
                    strokeWidth={2.1}
                    aria-hidden="true"
                  />
                  <span className="sf-label-caps">Course Wind Angle Simulator</span>
                </div>
                <p className="mt-0.5 text-[12.5px] font-medium text-[var(--rf-text-primary)] tabular-nums">
                  {windAngleDeg}° · {windAngleDescriptor(windAngleDeg)}
                </p>
              </div>

              <div className="text-right tabular-nums">
                <div className="text-[18px] font-bold text-[var(--rf-text-primary)]">
                  {formatPace(simulatedWind.totalSplitPaceSecPerKm, unit)}
                </div>
                <div
                  className={`text-[11.5px] font-semibold ${deltaToneClass(
                    simulatedWind.windDeltaSecPerKm
                  )}`}
                >
                  Wind {formatPaceDelta(simulatedWind.windDeltaSecPerKm, unit)}
                </div>
              </div>
            </div>

            <IOSSlider
              min={0}
              max={180}
              step={5}
              value={windAngleDeg}
              onChange={setWindAngleDeg}
              leftLabel="0° Headwind"
              rightLabel="180° Tailwind"
            />

            <div className="flex items-center gap-1.5">
              {ANGLE_PRESETS.map((preset) => {
                const isSelected = windAngleDeg === preset.angle;
                return (
                  <button
                    key={preset.angle}
                    type="button"
                    onClick={() => setWindAngleDeg(preset.angle)}
                    className={`flex-1 rounded-full py-1.5 text-[11.5px] tabular-nums transition-colors ${
                      isSelected
                        ? 'bg-[var(--rf-control-active-bg)] font-semibold text-[var(--rf-text-primary)] shadow-sm'
                        : 'bg-black/[0.04] dark:bg-white/[0.05] font-medium text-[var(--rf-text-secondary)] hover:text-[var(--rf-text-primary)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Effort & Heart-Rate Drift Guidance */}
          <section aria-label="Effort and heart rate guidance" className="ios-inset-group">
            <div className="ios-row-divider px-4 py-3">
              <div className="sf-label-caps mb-1">Effort Guidance</div>
              <p className="text-[13.5px] leading-relaxed text-[var(--rf-text-primary)]">
                {pace.effortGuidance}
              </p>
            </div>
            <div className="ios-row-divider px-4 py-3">
              <div className="sf-label-caps mb-1">Heart-Rate Drift</div>
              <p className="text-[13px] leading-relaxed text-[var(--rf-text-secondary)]">
                {pace.hrDriftNote}
              </p>
            </div>
          </section>
        </div>
      )}
    </IOSSheet>
  );
}

export default PaceCalculatorSheet;
