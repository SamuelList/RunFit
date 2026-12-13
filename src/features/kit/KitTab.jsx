import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Info,
  RotateCcw,
  Thermometer,
} from 'lucide-react';
import { useApp } from '../../state/AppContext';
import {
  GearIconBadge,
  InsetGroup,
  SegmentedControl,
} from '../../components/ios';
import { GEAR_CATEGORIES } from '../../engine/gearCatalog';
import { SESSION_META } from '../../engine/scoring';
import { formatDuration, formatTempWithUnit } from '../../engine/units';
import { AIGearAdvisorCard } from './AIGearAdvisorCard';
import { ClosetView } from './ClosetView';

const REASON_BADGE_STYLES = {
  neutral:
    'bg-slate-500/[0.10] dark:bg-slate-300/[0.11] text-slate-700 dark:text-slate-200',
  warm: 'bg-orange-500/[0.11] dark:bg-orange-400/[0.15] text-orange-700 dark:text-orange-300',
  cold: 'bg-sky-500/[0.11] dark:bg-sky-400/[0.15] text-sky-700 dark:text-sky-300',
  rain: 'bg-blue-500/[0.11] dark:bg-blue-400/[0.15] text-blue-700 dark:text-blue-300',
  sun: 'bg-amber-500/[0.12] dark:bg-amber-400/[0.15] text-amber-700 dark:text-amber-300',
  night:
    'bg-slate-700/[0.12] dark:bg-slate-200/[0.14] text-slate-800 dark:text-slate-100',
  safety:
    'bg-red-500/[0.11] dark:bg-red-400/[0.15] text-red-700 dark:text-red-300',
  fuel: 'bg-emerald-500/[0.11] dark:bg-emerald-400/[0.15] text-emerald-700 dark:text-emerald-300',
};

export function KitTab() {
  const {
    profile,
    updateProfile,
    session,
    currentAnalysis,
    tomorrowPlan,
    checklist,
    toggleChecklistItem,
    resetChecklist,
    kitSubView,
    setKitSubView,
    openSheet,
    loading,
  } = useApp();

  const [selectedDay, setSelectedDay] = useState('today');
  const effectiveDay =
    selectedDay === 'tomorrow' && tomorrowPlan ? 'tomorrow' : 'today';

  const activeKit =
    effectiveDay === 'tomorrow' ? tomorrowPlan?.kit : currentAnalysis?.kit;

  const activeSessionType =
    effectiveDay === 'tomorrow' && tomorrowPlan
      ? tomorrowPlan.sessionType
      : session.sessionType;

  const sessionMeta = SESSION_META[activeSessionType] || SESSION_META.easy;

  const items = useMemo(() => {
    if (!activeKit) return [];
    return profile.kitPreference === 'comfort'
      ? activeKit.comfort
      : activeKit.performance;
  }, [activeKit, profile.kitPreference]);

  const groupedCategories = useMemo(() => {
    if (!items.length) return [];
    return GEAR_CATEGORIES.map((category) => ({
      ...category,
      items: items.filter((item) => item.category === category.key),
    })).filter((group) => group.items.length > 0);
  }, [items]);

  const packedCount = useMemo(
    () => items.reduce((sum, item) => sum + (checklist[item.key] ? 1 : 0), 0),
    [items, checklist]
  );

  const totalCount = items.length;
  const packedPct = totalCount > 0 ? Math.round((packedCount / totalCount) * 100) : 0;
  const allPacked = totalCount > 0 && packedCount === totalCount;

  const alignmentNote = useMemo(() => {
    if (!activeKit) return '';
    if (!activeKit.optionsDiffer) {
      return effectiveDay === 'tomorrow'
        ? 'Performance & Comfort align tomorrow'
        : 'Performance & Comfort align today';
    }
    return profile.kitPreference === 'performance'
      ? 'Lighter layering — dress for mile 2 warmth'
      : 'Warmer buffer — comfortable from step one';
  }, [activeKit, effectiveDay, profile.kitPreference]);

  return (
    <div className="space-y-5 pb-28">
      {/* Header */}
      <header className="flex items-start justify-between gap-3 pt-1">
        <div className="min-w-0">
          <h1 className="text-[32px] font-bold leading-tight tracking-[-0.03em] text-[var(--rf-text-primary)]">
            Kit
          </h1>
          <p className="mt-0.5 text-[13.5px] font-medium text-[var(--rf-text-secondary)]">
            {kitSubView === 'closet'
              ? 'Manage what you own for kit & AI advice'
              : effectiveDay === 'tomorrow' && tomorrowPlan
                ? `Tomorrow ${tomorrowPlan.timeLabel} · ${sessionMeta.label}`
                : `${sessionMeta.label} · ${formatDuration(session.durationMin)}`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => openSheet('gearGuide')}
          className="glass-pill mt-1 inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-semibold text-[var(--rf-text-primary)] transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
        >
          <BookOpen className="h-4 w-4 text-[var(--rf-accent-blue)]" strokeWidth={2} />
          <span>Gear Guide</span>
        </button>
      </header>

      {/* Recommended / My Closet Top Segmented Switcher */}
      <SegmentedControl
        layoutId="kit-section-switcher"
        value={kitSubView}
        onChange={setKitSubView}
        options={[
          { value: 'recommended', label: 'Recommended' },
          { value: 'closet', label: 'My Closet' },
        ]}
      />

      {kitSubView === 'closet' ? (
        <ClosetView />
      ) : !activeKit ? (
        <div className="glass-card p-6 text-center">
          <p className="text-[15px] font-medium text-[var(--rf-text-secondary)]">
            {loading
              ? 'Building your tailored running kit…'
              : 'Weather data is needed to calculate kit layers.'}
          </p>
        </div>
      ) : (
        <>
          {/* Top Controls & Telemetry Card */}
          <section className="glass-card space-y-3.5 p-4 sm:p-5">
            {tomorrowPlan ? (
              <SegmentedControl
                layoutId="kit-day-switcher"
                value={effectiveDay}
                onChange={setSelectedDay}
                options={[
                  { value: 'today', label: 'Today' },
                  {
                    value: 'tomorrow',
                    label: `Tomorrow ${tomorrowPlan.timeLabel}`,
                  },
                ]}
              />
            ) : null}

            <SegmentedControl
              layoutId="kit-mode-switcher"
              value={profile.kitPreference}
              onChange={(v) => updateProfile({ kitPreference: v })}
              options={[
                { value: 'performance', label: 'Performance' },
                { value: 'comfort', label: 'Comfort' },
              ]}
            />

            {/* Compact Telemetry Summary Line */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-[16px] bg-[var(--rf-control-bg)] px-3.5 py-2.5 text-[12.5px]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[var(--rf-text-primary)]">
                <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums">
                  <Thermometer
                    className="h-3.5 w-3.5 text-[var(--rf-accent-blue)]"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  Feels like{' '}
                  {formatTempWithUnit(activeKit.effectiveTempC, profile.unitSystem)}{' '}
                  running
                </span>
                <span className="text-[var(--rf-text-tertiary)]" aria-hidden="true">
                  •
                </span>
                <span className="font-medium text-[var(--rf-text-secondary)]">
                  Hands: <strong className="font-semibold text-[var(--rf-text-primary)]">{activeKit.handsLabel}</strong>
                </span>
              </div>
              <span className="text-[12px] font-medium text-[var(--rf-text-secondary)]">
                {alignmentNote}
              </span>
            </div>

            {/* Mid-Run Temperature Swing Callout */}
            {activeKit.tempSwingWarning ? (
              <div
                role="note"
                className="flex items-start gap-2.5 rounded-[18px] border border-amber-500/25 bg-amber-500/[0.10] px-3.5 py-3 dark:border-amber-400/20 dark:bg-amber-400/[0.11]"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300"
                  strokeWidth={2.1}
                  aria-hidden="true"
                />
                <div className="min-w-0 text-[13px] leading-snug">
                  <p className="font-semibold text-amber-900 dark:text-amber-200">
                    Mid-Run Temperature Swing
                  </p>
                  <p className="mt-0.5 text-amber-800/90 dark:text-amber-100/80">
                    {activeKit.tempSwingWarning}
                  </p>
                </div>
              </div>
            ) : null}
          </section>

          {/* AI Gear Advisor (same reusable card as Today tab) */}
          <AIGearAdvisorCard targetDay={effectiveDay} />

          {/* Pre-Run Packing Checklist Progress Bar */}
          <section className="glass-card px-4 py-3.5 sm:px-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="sf-label-caps">Pre-Run Checklist</span>
                {allPacked ? (
                  <span className="rounded-full bg-emerald-500/[0.13] px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-400/[0.16] dark:text-emerald-300">
                    Ready to go
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-3">
                <span className="tabular-nums text-[13px] font-semibold text-[var(--rf-text-primary)]">
                  {packedCount} of {totalCount} packed
                </span>

                {packedCount > 0 ? (
                  <button
                    type="button"
                    onClick={resetChecklist}
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--rf-control-bg)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--rf-text-secondary)] transition-colors hover:text-[var(--rf-text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
                  >
                    <RotateCcw className="h-3 w-3" strokeWidth={2.2} aria-hidden="true" />
                    Reset
                  </button>
                ) : null}
              </div>
            </div>

            <div
              className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--rf-control-bg)]"
              role="progressbar"
              aria-valuenow={packedCount}
              aria-valuemin={0}
              aria-valuemax={totalCount}
              aria-label="Pre-run gear checklist progress"
            >
              <motion.div
                className={`h-full rounded-full transition-colors duration-300 ${
                  allPacked
                    ? 'bg-[var(--rf-accent-green)]'
                    : 'bg-[var(--rf-accent-blue)]'
                }`}
                initial={false}
                animate={{ width: `${packedPct}%` }}
                transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              />
            </div>
          </section>

          {/* Categorized Gear List */}
          <div className="space-y-4">
            {groupedCategories.map((category) => (
              <InsetGroup key={category.key} title={category.label}>
                {category.items.map((item) => {
                  const isPacked = Boolean(checklist[item.key]);
                  const badgeToneClass =
                    REASON_BADGE_STYLES[item.badgeTone || 'neutral'] ||
                    REASON_BADGE_STYLES.neutral;

                  return (
                    <div
                      key={item.key}
                      className="ios-row-divider flex items-center gap-2 px-3.5 py-2.5 sm:px-4"
                    >
                      {/* Main Packing Toggle Area (Checkbox + Icon + Name + Reason Pill) */}
                      <button
                        type="button"
                        onClick={() => toggleChecklistItem(item.key)}
                        role="checkbox"
                        aria-checked={isPacked}
                        className="flex min-w-0 flex-1 items-center gap-3 rounded-[14px] py-0.5 text-left transition-opacity duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
                      >
                        {/* Circular iOS Check Toggle */}
                        <span
                          aria-hidden="true"
                          className={`flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full border transition-all duration-200 ${
                            isPacked
                              ? 'border-transparent bg-[var(--rf-accent-blue)] text-white shadow-[0_2px_6px_-1px_rgba(0,122,255,0.45)]'
                              : 'border-[var(--rf-text-tertiary)]/55 bg-transparent'
                          }`}
                        >
                          {isPacked ? (
                            <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
                          ) : null}
                        </span>

                        <div
                          className={`transition-opacity duration-200 ${
                            isPacked ? 'opacity-45' : 'opacity-100'
                          }`}
                        >
                          <GearIconBadge
                            gearKey={item.replacesKey || item.key}
                            category={item.category}
                            size="md"
                          />
                        </div>

                        <div
                          className={`min-w-0 flex-1 transition-opacity duration-200 ${
                            isPacked ? 'opacity-50' : 'opacity-100'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`truncate text-[15px] font-medium leading-snug text-[var(--rf-text-primary)] ${
                                isPacked
                                  ? 'line-through decoration-[var(--rf-text-tertiary)]'
                                  : ''
                              }`}
                            >
                              {item.label}
                            </span>
                            {item.isCustom ? (
                              <span className="rounded-full bg-sky-500/[0.11] px-2 py-0.5 text-[10.5px] font-semibold text-sky-700 dark:bg-sky-400/[0.15] dark:text-sky-300">
                                Custom
                              </span>
                            ) : null}
                            {item.optional ? (
                              <span className="rounded-full bg-[var(--rf-control-bg)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--rf-text-tertiary)]">
                                Optional
                              </span>
                            ) : null}
                          </div>

                          {item.reason ? (
                            <div className="mt-1 flex items-center">
                              <span
                                className={`tabular-nums inline-flex items-center rounded-full px-2 py-0.5 text-[11.5px] font-medium leading-tight ${badgeToneClass}`}
                              >
                                {item.reason}
                              </span>
                            </div>
                          ) : null}
                        </div>
                      </button>

                      {/* Info Detail Button (Does NOT toggle checkbox) */}
                      <button
                        type="button"
                        onClick={() => openSheet('gear', item.key)}
                        aria-label={`Inspect ${item.label} details`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--rf-text-tertiary)] transition-colors hover:bg-[var(--rf-control-bg)] hover:text-[var(--rf-accent-blue)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
                      >
                        <Info className="h-[18px] w-[18px]" strokeWidth={1.9} />
                      </button>
                    </div>
                  );
                })}
              </InsetGroup>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default KitTab;
