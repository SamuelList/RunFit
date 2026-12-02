import React from 'react';
import { AlertTriangle, Info, ShieldAlert } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import {
  SESSION_META,
  formatDuration,
  formatTempWithUnit,
} from '../../engine';
import { IOSSheet, ScoreRing } from '../../components/ios';

const WBGT_FLAG_STYLE = {
  green: {
    label: 'Green Flag',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    dotClass: 'bg-emerald-500',
  },
  yellow: {
    label: 'Yellow Flag',
    badgeClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
    dotClass: 'bg-amber-400',
  },
  red: {
    label: 'Red Flag',
    badgeClass: 'bg-red-500/15 text-red-700 dark:text-red-300',
    dotClass: 'bg-red-500',
  },
  black: {
    label: 'Black Flag',
    badgeClass:
      'bg-slate-900/15 text-slate-900 dark:bg-white/15 dark:text-white',
    dotClass: 'bg-slate-950 dark:bg-slate-900 ring-1 ring-slate-400 dark:ring-white/70',
  },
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

export function ScoreBreakdownSheet({ open = false, onClose }) {
  const { profile, session, currentAnalysis, closeSheet } = useApp();
  const handleClose = onClose || closeSheet;

  const unit = profile.unitSystem;
  const score = currentAnalysis?.score;
  const coach = currentAnalysis?.coach;

  const subtitle = `${SESSION_META[session.sessionType]?.label || 'Run'} · ${formatDuration(
    session.durationMin
  )}`;

  const wbgtFlag =
    score && score.wbgt.flag !== 'none' ? WBGT_FLAG_STYLE[score.wbgt.flag] : null;

  return (
    <IOSSheet
      open={open}
      onClose={handleClose}
      title="Run Score & Physiology"
      subtitle={subtitle}
    >
      {!score || !coach ? (
        <div className="py-8 text-center text-[14px] text-[var(--rf-text-tertiary)]">
          Weather telemetry is loading…
        </div>
      ) : (
        <div className="space-y-5">
          {/* Top Score Ring + Key Thermal Telemetry */}
          <section className="flex flex-col sm:flex-row items-center gap-5 rounded-[22px] bg-[var(--rf-control-bg)] p-4">
            <div className="shrink-0">
              <ScoreRing
                score={score.displayScore}
                label={score.label}
                accentColor={score.accentColor}
                size={116}
                strokeWidth={9}
              />
            </div>

            <div className="w-full min-w-0 flex-1 space-y-2.5">
              {/* Liljegren WBGT + Shade + Flag */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="sf-label-caps">Liljegren WBGT</div>
                  <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums">
                    <span className="text-[20px] font-bold tracking-[-0.02em] text-[var(--rf-text-primary)]">
                      {formatTempWithUnit(score.wbgt.wbgtC, unit)}
                    </span>
                    <span className="text-[12.5px] text-[var(--rf-text-secondary)]">
                      Shade {formatTempWithUnit(score.wbgt.wbgtShadeC, unit)}
                    </span>
                  </div>
                </div>

                {wbgtFlag ? (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${wbgtFlag.badgeClass}`}
                  >
                    <span className={`h-2 w-2 rounded-full ${wbgtFlag.dotClass}`} />
                    {wbgtFlag.label}
                  </span>
                ) : null}
              </div>

              {/* Dew Point / Feels Like / Wind Chill trio */}
              <div className="grid grid-cols-3 gap-2 border-t border-[var(--rf-separator)] pt-2.5 text-left tabular-nums">
                <div>
                  <div className="text-[11px] font-medium text-[var(--rf-text-tertiary)]">
                    Dew Point
                  </div>
                  <div className="mt-0.5 text-[14px] font-semibold text-[var(--rf-text-primary)]">
                    {formatTempWithUnit(score.dewPointC, unit)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-[var(--rf-text-tertiary)]">
                    Feels Like
                  </div>
                  <div className="mt-0.5 text-[14px] font-semibold text-[var(--rf-text-primary)]">
                    {formatTempWithUnit(score.feelsLikeC, unit)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-[var(--rf-text-tertiary)]">
                    Wind Chill
                  </div>
                  <div className="mt-0.5 text-[14px] font-semibold text-[var(--rf-text-primary)]">
                    {formatTempWithUnit(score.windChillC, unit)}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Boldness Adjustment Note (only if Runner Boldness != 0) */}
          {profile.runnerBoldness !== 0 ? (
            <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--rf-separator)] bg-[var(--rf-control-bg)] px-3.5 py-2.5 text-[12.5px] leading-snug text-[var(--rf-text-secondary)] tabular-nums">
              <Info
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rf-accent-blue)]"
                strokeWidth={2}
                aria-hidden="true"
              />
              <span>
                Raw physiological score is{' '}
                <strong className="font-semibold text-[var(--rf-text-primary)]">
                  {score.rawScore}
                </strong>
                ; your Runner Boldness ({profile.runnerBoldness > 0 ? '+' : ''}
                {profile.runnerBoldness * 10}%) scales the displayed score to{' '}
                <strong className="font-semibold text-[var(--rf-text-primary)]">
                  {score.displayScore}
                </strong>
                .
              </span>
            </div>
          ) : null}

          {/* Official Alerts & Surface Hazards */}
          {coach.warnings.length > 0 ? (
            <section aria-label="Official alerts and surface hazards">
              <h3 className="sf-label-caps mb-2 px-1">Alerts & Surface Hazards</h3>
              <div className="space-y-2">
                {coach.warnings.map((w) => {
                  const isDanger = w.severity === 'danger';
                  const isWarning = w.severity === 'warning';
                  return (
                    <div
                      key={w.id}
                      className={`flex items-start gap-3 rounded-2xl border px-3.5 py-3 ${
                        isDanger
                          ? 'border-red-500/30 bg-red-500/[0.1]'
                          : isWarning
                            ? 'border-amber-500/30 bg-amber-500/[0.1]'
                            : 'border-[var(--rf-separator)] bg-[var(--rf-control-bg)]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 shrink-0 ${
                          isDanger
                            ? 'text-red-600 dark:text-red-400'
                            : isWarning
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-[var(--rf-accent-blue)]'
                        }`}
                      >
                        {isDanger ? (
                          <ShieldAlert className="h-4 w-4" strokeWidth={2.1} aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="h-4 w-4" strokeWidth={2.1} aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold text-[var(--rf-text-primary)]">
                          {w.title}
                        </div>
                        <p className="mt-0.5 text-[12.5px] leading-snug text-[var(--rf-text-secondary)]">
                          {w.detail}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Coach Strategy */}
          <section aria-label="Coach strategy">
            <h3 className="sf-label-caps mb-2 px-1">Coach Strategy</h3>
            <div className="ios-inset-group">
              <div className="ios-row-divider px-4 py-3">
                <p className="text-[14px] font-semibold leading-snug text-[var(--rf-text-primary)]">
                  {coach.headline}
                </p>
              </div>
              {coach.strategyTips.map((tip, idx) => (
                <div
                  key={idx}
                  className="ios-row-divider flex items-start gap-3 px-4 py-2.5"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--rf-accent-blue)]/14 text-[11px] font-bold tabular-nums text-[var(--rf-accent-blue)]">
                    {idx + 1}
                  </span>
                  <p className="text-[13px] leading-relaxed text-[var(--rf-text-secondary)]">
                    {tip}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Itemized Penalty / Bonus Factors */}
          <section aria-label="Score factors">
            <h3 className="sf-label-caps mb-2 px-1">Itemized Factors</h3>
            <div className="ios-inset-group">
              {score.factors.map((factor) => (
                <div
                  key={factor.key}
                  className="ios-row-divider flex items-start justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-semibold text-[var(--rf-text-primary)]">
                        {factor.label}
                      </span>
                      <span className="tabular-nums text-[12px] font-medium text-[var(--rf-text-secondary)]">
                        {factor.valueDisplay}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12px] leading-snug text-[var(--rf-text-tertiary)]">
                      {factor.detail}
                    </p>
                  </div>

                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-semibold tabular-nums ${factorBadgeClass(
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
      )}
    </IOSSheet>
  );
}

export default ScoreBreakdownSheet;
