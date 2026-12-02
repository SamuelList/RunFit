import React from 'react';
import { Droplets, Flame, Zap } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import {
  SESSION_META,
  formatDuration,
  formatFluid,
  formatTempWithUnit,
} from '../../engine';
import { IOSSheet } from '../../components/ios';

const DURATION_OPTIONS = [30, 45, 60, 90, 120, 150];

const PRIORITY_BADGE = {
  essential: {
    label: 'Essential',
    className: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  },
  recommended: {
    label: 'Recommended',
    className: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  },
  optional: {
    label: 'Optional',
    className: 'bg-[var(--rf-control-bg)] text-[var(--rf-text-secondary)]',
  },
};

const ACCL_LABEL = {
  unacclimated: 'Unacclimated',
  partial: 'Partial Acclimation',
  acclimated: 'Heat Acclimated',
};

export function HydrationSheet({ open = false, onClose }) {
  const { profile, session, setDurationMin, currentAnalysis, closeSheet } = useApp();
  const handleClose = onClose || closeSheet;

  const unit = profile.unitSystem;
  const hydration = currentAnalysis?.hydration;
  const score = currentAnalysis?.score;

  const gelCount =
    hydration && hydration.totalCarbsG > 0
      ? Math.max(1, Math.round(hydration.totalCarbsG / 25))
      : 0;

  const priorityMeta = hydration
    ? PRIORITY_BADGE[hydration.electrolytePriority] || PRIORITY_BADGE.optional
    : PRIORITY_BADGE.optional;

  return (
    <IOSSheet
      open={open}
      onClose={handleClose}
      title="Hydration & Fueling"
      subtitle="Sweat-rate & carbohydrate targets"
    >
      {!hydration || !score ? (
        <div className="py-8 text-center text-[14px] text-[var(--rf-text-tertiary)]">
          Loading hydration targets…
        </div>
      ) : (
        <div className="space-y-5">
          {/* Quick Duration Adjustment Pills */}
          <section aria-label="Planned duration">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="sf-label-caps">Planned Duration</span>
              <span className="tabular-nums text-[12px] font-semibold text-[var(--rf-text-secondary)]">
                {SESSION_META[session.sessionType]?.shortLabel || 'Run'} ·{' '}
                {formatDuration(session.durationMin)}
              </span>
            </div>
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {DURATION_OPTIONS.map((dur) => {
                const isSelected = session.durationMin === dur;
                const label = dur === 150 ? '2.5h' : formatDuration(dur);
                return (
                  <button
                    key={dur}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setDurationMin(dur)}
                    className={`tabular-nums flex-1 min-w-[50px] rounded-full py-1.5 text-[12.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)] ${
                      isSelected
                        ? 'bg-[var(--rf-accent-blue)] font-semibold text-white shadow-sm'
                        : 'bg-[var(--rf-control-bg)] font-medium text-[var(--rf-text-secondary)] hover:text-[var(--rf-text-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4-Metric Physiological Targets Grid */}
          <section aria-label="Hourly and total targets" className="grid grid-cols-2 gap-3">
            {/* Estimated Sweat Rate */}
            <div className="rounded-[20px] bg-[var(--rf-control-bg)] p-3.5">
              <div className="flex items-center gap-1.5">
                <Flame
                  className="h-3.5 w-3.5 text-amber-500"
                  strokeWidth={2.1}
                  aria-hidden="true"
                />
                <span className="sf-label-caps">Sweat Rate</span>
              </div>
              <div className="mt-2 tabular-nums text-[22px] font-bold tracking-[-0.02em] text-[var(--rf-text-primary)]">
                {formatFluid(hydration.sweatRateMlPerHr, unit)}/hr
              </div>
              <p className="mt-1 tabular-nums text-[11.5px] text-[var(--rf-text-tertiary)]">
                WBGT {formatTempWithUnit(score.wbgt.wbgtC, unit)}
              </p>
            </div>

            {/* Target Fluid Intake */}
            <div className="rounded-[20px] bg-[var(--rf-control-bg)] p-3.5">
              <div className="flex items-center gap-1.5">
                <Droplets
                  className="h-3.5 w-3.5 text-[var(--rf-accent-cyan)]"
                  strokeWidth={2.1}
                  aria-hidden="true"
                />
                <span className="sf-label-caps">Fluid Target</span>
              </div>
              <div className="mt-2 tabular-nums text-[22px] font-bold tracking-[-0.02em] text-[var(--rf-text-primary)]">
                {formatFluid(hydration.fluidTargetMlPerHr, unit)}/hr
              </div>
              <p className="mt-1 tabular-nums text-[12px] font-medium text-[var(--rf-text-secondary)]">
                {formatFluid(hydration.totalFluidMl, unit)} total
              </p>
            </div>

            {/* Sodium */}
            <div className="rounded-[20px] bg-[var(--rf-control-bg)] p-3.5">
              <div className="flex items-center justify-between gap-1">
                <span className="sf-label-caps">Sodium</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${priorityMeta.className}`}
                >
                  {priorityMeta.label}
                </span>
              </div>
              <div className="mt-2 tabular-nums text-[22px] font-bold tracking-[-0.02em] text-[var(--rf-text-primary)]">
                {hydration.sodiumMgPerHr} mg/hr
              </div>
              <p className="mt-1 tabular-nums text-[12px] font-medium text-[var(--rf-text-secondary)]">
                {hydration.totalSodiumMg.toLocaleString()} mg total
              </p>
            </div>

            {/* Carbs + Gels/Chews Estimate */}
            <div className="rounded-[20px] bg-[var(--rf-control-bg)] p-3.5">
              <div className="flex items-center gap-1.5">
                <Zap
                  className="h-3.5 w-3.5 text-emerald-500"
                  strokeWidth={2.1}
                  aria-hidden="true"
                />
                <span className="sf-label-caps">Carbs</span>
              </div>
              <div className="mt-2 tabular-nums text-[22px] font-bold tracking-[-0.02em] text-[var(--rf-text-primary)]">
                {hydration.carbsGPerHr > 0 ? `${hydration.carbsGPerHr} g/hr` : 'Optional'}
              </div>
              <p className="mt-1 tabular-nums text-[12px] font-medium text-[var(--rf-text-secondary)]">
                {hydration.totalCarbsG > 0
                  ? `${hydration.totalCarbsG} g total · ~${gelCount} ${
                      gelCount === 1 ? 'gel' : 'gels'
                    }`
                  : 'Covered by pre-run meal'}
              </p>
            </div>
          </section>

          {/* Hydration & Fueling Strategy Notes */}
          <section aria-label="Hydration and fueling notes" className="ios-inset-group">
            <div className="ios-row-divider px-4 py-3">
              <div className="sf-label-caps mb-1">Fluid & Electrolyte Strategy</div>
              <p className="text-[13.5px] leading-relaxed text-[var(--rf-text-primary)]">
                {hydration.hydrationNote}
              </p>
            </div>
            <div className="ios-row-divider px-4 py-3">
              <div className="sf-label-caps mb-1">Carbohydrate Fueling (~25g / gel)</div>
              <p className="text-[13.5px] leading-relaxed text-[var(--rf-text-secondary)]">
                {hydration.fuelingNote}
              </p>
            </div>
          </section>

          <p className="px-1 text-[11.5px] leading-relaxed text-[var(--rf-text-tertiary)]">
            Targets reflect {ACCL_LABEL[profile.heatAcclimation] || 'your profile'} and stay within
            gut-safe fluid absorption limits (≤ {unit === 'imperial' ? '32 oz/hr' : '950 ml/hr'}).
          </p>
        </div>
      )}
    </IOSSheet>
  );
}

export default HydrationSheet;
