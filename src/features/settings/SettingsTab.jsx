import React, { useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  Check,
  CheckSquare,
  ChevronRight,
  Clock,
  Cloud,
  Flame,
  Gauge,
  Hand,
  MapPin,
  Minus,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Ruler,
  Sliders,
  SunMedium,
  Sunrise,
  Thermometer,
  Trash2,
  User,
} from 'lucide-react';
import { useApp } from '../../state/AppContext';
import {
  InsetGroup,
  InsetRow,
  IOSSlider,
  IOSToggle,
  SegmentedControl,
} from '../../components/ios';
import {
  ESTIMATED_RUN_INPUT_TOKENS,
  ESTIMATED_RUN_OUTPUT_TOKENS,
  GEMINI_MODEL_OPTIONS,
} from '../../engine/geminiModels';
import { SESSION_META } from '../../engine/scoring';
import { formatHourShort, formatLocationClock } from '../../engine/timezone';
import {
  clamp,
  formatPace,
  secPerKmToUnit,
  unitPaceToSecPerKm,
} from '../../engine/units';

const HOURS_24 = Array.from({ length: 24 }, (_, idx) => idx);
const SESSION_OPTIONS = Object.values(SESSION_META);

const ACCLIMATION_NOTES = {
  unacclimated:
    'Early-season or winter-trained — applies protective heat and hydration thresholds.',
  partial:
    '5–9 days of warm training — balanced physiological heat response.',
  acclimated:
    '10–14+ days in warm weather — expanded plasma volume and higher WBGT tolerance.',
};

const SENSITIVITY_LABELS = {
  '-2': 'Runs Very Cold',
  '-1': 'Runs Cold',
  '0': 'Neutral',
  '1': 'Runs Warm',
  '2': 'Runs Hot',
};

const BOLDNESS_LABELS = {
  '-2': 'Cautious (−20%)',
  '-1': 'Conservative (−10%)',
  '0': 'Balanced (0%)',
  '1': 'Grit (+10%)',
  '2': 'Bold (+20%)',
};

function NativeSelect({ value, onChange, ariaLabel, children }) {
  return (
    <div className="relative inline-flex items-center">
      <select
        value={value}
        onChange={onChange}
        aria-label={ariaLabel}
        className="tabular-nums cursor-pointer appearance-none rounded-[10px] border border-[var(--rf-glass-border-subtle)] bg-[var(--rf-control-bg)] py-1.5 pl-3 pr-7 text-[13.5px] font-semibold text-[var(--rf-text-primary)] transition-colors hover:bg-black/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)] dark:hover:bg-white/[0.12]"
      >
        {children}
      </select>
      <svg
        className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[var(--rf-text-tertiary)]"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4.5 6.5L8 10l3.5-3.5" />
      </svg>
    </div>
  );
}

export function SettingsTab() {
  const {
    profile,
    updateProfile,
    place,
    weather,
    refreshing,
    debugActive,
    clearDebugScenario,
    loadWeatherForPlace,
    openSheet,
    resetAllSettings,
    hardReset,
  } = useApp();

  const [confirmAction, setConfirmAction] = useState(null); // null | 'settings' | 'hard'

  const stepReferencePace = (deltaUnitSec) => {
    const currentUnitSec = Math.round(
      secPerKmToUnit(profile.referencePaceSecPerKm, profile.unitSystem)
    );
    const nextSecPerKm = Math.round(
      clamp(
        unitPaceToSecPerKm(currentUnitSec + deltaUnitSec, profile.unitSystem),
        150,
        900
      )
    );
    updateProfile({ referencePaceSecPerKm: nextSecPerKm });
  };

  const lastUpdatedLabel = weather?.fetchedAtMs
    ? formatLocationClock(
        weather.fetchedAtMs,
        weather.timezone,
        weather.utcOffsetSeconds
      )
    : 'Not synced yet';

  const sourceParts = [
    weather?.sources?.forecast || 'Open-Meteo',
    weather?.sources?.airQuality ? 'Air Quality' : null,
    weather?.sources?.alerts ? 'NOAA NWS Alerts' : null,
  ].filter(Boolean);

  return (
    <div className="space-y-6 pb-28">
      {/* Header */}
      <header className="flex items-baseline justify-between gap-3 pt-1">
        <h1 className="text-[32px] font-bold leading-tight tracking-[-0.03em] text-[var(--rf-text-primary)]">
          Settings
        </h1>
        <span className="tabular-nums text-[12.5px] font-semibold text-[var(--rf-text-tertiary)]">
          RunFit 2.2
        </span>
      </header>

      {/* Group 1: Athlete Profile */}
      <InsetGroup
        title="Athlete Profile"
        footer="Physiology and boldness settings recalculate scores, pacing, and kit layers locally in real time."
      >
        {/* Reference Pace */}
        <div className="ios-row-divider flex min-h-[54px] items-center gap-3 px-4 py-2.5">
          <button
            type="button"
            onClick={() => openSheet('pace')}
            className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)] rounded-[10px]"
          >
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-blue-500 text-white"
              aria-hidden="true"
            >
              <Gauge className="h-4 w-4" strokeWidth={2} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-medium leading-snug text-[var(--rf-text-primary)]">
                Reference Pace
              </div>
              <div className="mt-0.5 text-[12px] text-[var(--rf-text-secondary)]">
                Tap for full calculator
              </div>
            </div>
            <span className="tabular-nums text-[15px] font-semibold text-[var(--rf-accent-blue)]">
              {formatPace(profile.referencePaceSecPerKm, profile.unitSystem)}
            </span>
          </button>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => stepReferencePace(-5)}
              aria-label="Faster pace by 5 seconds"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--rf-control-bg)] text-[var(--rf-text-primary)] transition-transform active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
            >
              <Minus className="h-3.5 w-3.5" strokeWidth={2.4} />
            </button>
            <button
              type="button"
              onClick={() => stepReferencePace(5)}
              aria-label="Slower pace by 5 seconds"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--rf-control-bg)] text-[var(--rf-text-primary)] transition-transform active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.4} />
            </button>
            <button
              type="button"
              onClick={() => openSheet('pace')}
              aria-label="Open Pace Calculator"
              className="flex h-8 w-6 items-center justify-center text-[var(--rf-text-tertiary)] hover:text-[var(--rf-text-primary)]"
            >
              <ChevronRight className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>
        </div>

        {/* Heat Acclimation */}
        <div className="ios-row-divider space-y-2.5 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-orange-500 text-white"
              aria-hidden="true"
            >
              <Flame className="h-4 w-4" strokeWidth={2} />
            </span>
            <span className="text-[15px] font-medium text-[var(--rf-text-primary)]">
              Heat Acclimation
            </span>
          </div>

          <SegmentedControl
            size="sm"
            layoutId="settings-heat-acclimation"
            value={profile.heatAcclimation}
            onChange={(v) => updateProfile({ heatAcclimation: v })}
            options={[
              { value: 'unacclimated', label: 'Unacclimated' },
              { value: 'partial', label: 'Partial' },
              { value: 'acclimated', label: 'Acclimated' },
            ]}
          />

          <p className="text-[12px] leading-snug text-[var(--rf-text-secondary)]">
            {ACCLIMATION_NOTES[profile.heatAcclimation]}
          </p>
        </div>

        {/* Outfit Physiology (Gender) — Neutral Accent */}
        <div className="ios-row-divider space-y-2.5 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-slate-600 text-white dark:bg-slate-500"
              aria-hidden="true"
            >
              <User className="h-4 w-4" strokeWidth={2} />
            </span>
            <span className="text-[15px] font-medium text-[var(--rf-text-primary)]">
              Outfit Physiology
            </span>
          </div>

          <SegmentedControl
            size="sm"
            layoutId="settings-gender"
            value={profile.gender}
            onChange={(v) => updateProfile({ gender: v })}
            options={[
              { value: 'Female', label: 'Female' },
              { value: 'Male', label: 'Male' },
            ]}
          />

          <p className="text-[12px] leading-snug text-[var(--rf-text-secondary)]">
            Adjusts kit layering essentials such as sports bra and top cut only.
          </p>
        </div>

        {/* Cold Hands */}
        <InsetRow
          icon={<Hand className="h-4 w-4" strokeWidth={2} />}
          iconBg="bg-sky-500"
          title="Cold Hands"
          subtitle="Use warmer thresholds for gloves and mittens"
          trailing={
            <IOSToggle
              checked={profile.coldHands}
              onChange={(v) => updateProfile({ coldHands: v })}
              ariaLabel="Cold Hands"
            />
          }
        />

        {/* Temp Sensitivity */}
        <div className="ios-row-divider space-y-2 px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-cyan-600 text-white"
                aria-hidden="true"
              >
                <Thermometer className="h-4 w-4" strokeWidth={2} />
              </span>
              <span className="text-[15px] font-medium text-[var(--rf-text-primary)]">
                Temp Sensitivity
              </span>
            </div>
            <span className="tabular-nums text-[13px] font-semibold text-[var(--rf-text-secondary)]">
              {SENSITIVITY_LABELS[String(profile.tempSensitivity)] || 'Neutral'}
            </span>
          </div>

          <IOSSlider
            min={-2}
            max={2}
            step={1}
            value={profile.tempSensitivity}
            onChange={(v) => updateProfile({ tempSensitivity: v })}
            leftLabel="Runs Cold"
            rightLabel="Runs Hot"
          />
        </div>

        {/* Runner Boldness */}
        <div className="ios-row-divider space-y-2 px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-emerald-600 text-white"
                aria-hidden="true"
              >
                <Gauge className="h-4 w-4" strokeWidth={2} />
              </span>
              <span className="text-[15px] font-medium text-[var(--rf-text-primary)]">
                Runner Boldness
              </span>
            </div>
            <span className="tabular-nums text-[13px] font-semibold text-[var(--rf-text-secondary)]">
              {BOLDNESS_LABELS[String(profile.runnerBoldness)] || 'Balanced (0%)'}
            </span>
          </div>

          <IOSSlider
            min={-2}
            max={2}
            step={1}
            value={profile.runnerBoldness}
            onChange={(v) => updateProfile({ runnerBoldness: v })}
            leftLabel="Cautious"
            rightLabel="Bold / Grit"
          />

          <p className="text-[12px] leading-snug text-[var(--rf-text-secondary)]">
            Scales displayed Run Scores ±10% per step and calibrates weather grit thresholds.
          </p>
        </div>
      </InsetGroup>

      {/* Group 2: Run Schedule */}
      <InsetGroup
        title="Run Schedule"
        footer="Used to rank Best Run Windows and pre-build your Tomorrow run plan."
      >
        <InsetRow
          icon={<Clock className="h-4 w-4" strokeWidth={2} />}
          iconBg="bg-sky-600"
          title="Preferred Run Window"
          subtitle="Hours eligible for Best Run Windows"
          trailing={
            <div className="flex items-center gap-1.5">
              <NativeSelect
                ariaLabel="Preferred run window start hour"
                value={profile.runHoursStart}
                onChange={(e) =>
                  updateProfile({ runHoursStart: Number(e.target.value) })
                }
              >
                {HOURS_24.map((h) => (
                  <option key={h} value={h}>
                    {formatHourShort(h)}
                  </option>
                ))}
              </NativeSelect>
              <span className="text-[12px] text-[var(--rf-text-tertiary)]">–</span>
              <NativeSelect
                ariaLabel="Preferred run window end hour"
                value={profile.runHoursEnd}
                onChange={(e) =>
                  updateProfile({ runHoursEnd: Number(e.target.value) })
                }
              >
                {HOURS_24.map((h) => (
                  <option key={h} value={h}>
                    {formatHourShort(h)}
                  </option>
                ))}
              </NativeSelect>
            </div>
          }
        />

        <InsetRow
          icon={<CalendarClock className="h-4 w-4" strokeWidth={2} />}
          iconBg="bg-blue-600"
          title="Tomorrow’s Run Hour"
          subtitle="Default start time for tomorrow’s forecast"
          trailing={
            <NativeSelect
              ariaLabel="Tomorrow default run hour"
              value={profile.tomorrowRunHour}
              onChange={(e) =>
                updateProfile({ tomorrowRunHour: Number(e.target.value) })
              }
            >
              {HOURS_24.map((h) => (
                <option key={h} value={h}>
                  {formatHourShort(h)}
                </option>
              ))}
            </NativeSelect>
          }
        />

        <InsetRow
          icon={<CalendarClock className="h-4 w-4" strokeWidth={2} />}
          iconBg="bg-slate-600"
          title="Tomorrow’s Session"
          subtitle="Workout intensity for tomorrow’s kit & pace"
          trailing={
            <NativeSelect
              ariaLabel="Tomorrow default session type"
              value={profile.tomorrowSessionType}
              onChange={(e) =>
                updateProfile({ tomorrowSessionType: e.target.value })
              }
            >
              {SESSION_OPTIONS.map((meta) => (
                <option key={meta.type} value={meta.type}>
                  {meta.shortLabel}
                </option>
              ))}
            </NativeSelect>
          }
        />
      </InsetGroup>

      {/* Group 3: Units & Display */}
      <InsetGroup title="Units & Display">
        <div className="ios-row-divider space-y-2.5 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-blue-500 text-white"
              aria-hidden="true"
            >
              <Ruler className="h-4 w-4" strokeWidth={2} />
            </span>
            <span className="text-[15px] font-medium text-[var(--rf-text-primary)]">
              Measurement System
            </span>
          </div>

          <SegmentedControl
            size="sm"
            layoutId="settings-units"
            value={profile.unitSystem}
            onChange={(v) => updateProfile({ unitSystem: v })}
            options={[
              { value: 'imperial', label: 'Imperial (°F, mi)' },
              { value: 'metric', label: 'Metric (°C, km)' },
            ]}
          />
        </div>

        <div className="ios-row-divider space-y-2.5 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-slate-700 text-white"
              aria-hidden="true"
            >
              <SunMedium className="h-4 w-4" strokeWidth={2} />
            </span>
            <span className="text-[15px] font-medium text-[var(--rf-text-primary)]">
              Appearance
            </span>
          </div>

          <SegmentedControl
            size="sm"
            layoutId="settings-theme"
            value={profile.theme}
            onChange={(v) => updateProfile({ theme: v })}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        </div>

        <div className="ios-row-divider space-y-2.5 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-amber-500 text-white"
              aria-hidden="true"
            >
              <Sunrise className="h-4 w-4" strokeWidth={2} />
            </span>
            <span className="text-[15px] font-medium text-[var(--rf-text-primary)]">
              Twilight Labels
            </span>
          </div>

          <SegmentedControl
            size="sm"
            layoutId="settings-twilight"
            value={profile.twilightTerms}
            onChange={(v) => updateProfile({ twilightTerms: v })}
            options={[
              { value: 'dawn-dusk', label: 'Dawn / Dusk' },
              { value: 'sunrise-sunset', label: 'Sunrise / Sunset' },
            ]}
          />
        </div>

        <InsetRow
          icon={<Moon className="h-4 w-4" strokeWidth={2} />}
          iconBg="bg-slate-600"
          title="Night Visibility Card"
          subtitle="Show moon phase & night illumination card on Today"
          trailing={
            <IOSToggle
              checked={profile.showNightVisibilityCard}
              onChange={(v) => updateProfile({ showNightVisibilityCard: v })}
              ariaLabel="Night Visibility Card"
            />
          }
        />
      </InsetGroup>

      {/* Group 4: AI Gear Advisor — Gemini Model Picker */}
      <InsetGroup
        title="Gemini Model"
        footer={`Estimated per-run cost assumes ~${ESTIMATED_RUN_INPUT_TOKENS} input and ~${ESTIMATED_RUN_OUTPUT_TOKENS} output tokens at Google's paid-tier Gemini API rates. Free-tier keys support Auto, Fast & cheap, and Balanced.`}
      >
        <div
          role="radiogroup"
          aria-label="Gemini model"
        >
          {GEMINI_MODEL_OPTIONS.map((option) => {
            const isSelected = (profile.geminiModel || 'auto') === option.id;
            const barWidthPct = Math.round(option.relativeCostRatio * 1000) / 10;

            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => updateProfile({ geminiModel: option.id })}
                className="ios-row-divider flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-black/[0.025] active:bg-black/[0.045] dark:hover:bg-white/[0.03] dark:active:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--rf-accent-blue)]"
              >
                {/* Native iOS Circular Check Indicator */}
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border transition-all duration-150 ${
                    isSelected
                      ? 'border-transparent bg-[var(--rf-accent-blue)] text-white shadow-[0_2px_6px_-1px_rgba(0,122,255,0.45)]'
                      : 'border-[var(--rf-text-tertiary)]/55 bg-transparent'
                  }`}
                >
                  {isSelected ? <Check className="h-3.5 w-3.5" strokeWidth={2.8} /> : null}
                </span>

                <div className="min-w-0 flex-1 space-y-1.5">
                  {/* Top Row: Plain Label + Tier Badge + Computed Per-Run Cost */}
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[15px] font-medium leading-snug text-[var(--rf-text-primary)]">
                        {option.label}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold leading-none ${
                          option.apiTier === 'paid_only'
                            ? 'bg-amber-500/[0.13] text-amber-800 dark:bg-amber-400/[0.16] dark:text-amber-200'
                            : option.apiTier === 'default'
                              ? 'bg-sky-500/[0.12] text-sky-700 dark:bg-sky-400/[0.15] dark:text-sky-300'
                              : 'bg-[var(--rf-control-bg)] text-[var(--rf-text-secondary)]'
                        }`}
                      >
                        {option.tierBadge}
                      </span>
                    </div>

                    <span className="tabular-nums shrink-0 text-[12.5px] font-semibold text-[var(--rf-text-primary)]">
                      {option.estimatedCostLabel}
                    </span>
                  </div>

                  {/* Description & Mapped Model ID */}
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[12px]">
                    <span className="text-[var(--rf-text-secondary)]">
                      {option.tagline}
                    </span>
                    <code className="font-mono text-[11px] text-[var(--rf-text-tertiary)]">
                      {option.mappedModel}
                    </code>
                  </div>

                  {/* Proportional Horizontal Cost Bar */}
                  <div
                    className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--rf-control-bg)]"
                    aria-hidden="true"
                  >
                    <div
                      data-testid={`gemini-cost-bar-${option.id}`}
                      className={`h-full rounded-full transition-all duration-200 ${
                        isSelected
                          ? 'bg-[var(--rf-accent-blue)]'
                          : option.apiTier === 'paid_only'
                            ? 'bg-amber-500/75 dark:bg-amber-400/75'
                            : 'bg-sky-500/65 dark:bg-sky-400/65'
                      }`}
                      style={{ width: `${barWidthPct}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </InsetGroup>

      {/* Group 5: Tools & Data */}
      <InsetGroup title="Tools & Data">
        <InsetRow
          icon={<MapPin className="h-4 w-4" strokeWidth={2} />}
          iconBg="bg-blue-500"
          title="Location"
          subtitle={`${place.lat.toFixed(2)}°, ${place.lon.toFixed(2)}°`}
          value={place.name}
          chevron
          onClick={() => openSheet('location')}
        />

        <InsetRow
          icon={<CheckSquare className="h-4 w-4" strokeWidth={2} />}
          iconBg="bg-sky-500"
          title="Closet Setup Checklist"
          subtitle="Quickly check off specialty & seasonal gear you own"
          chevron
          onClick={() => openSheet('closetSetup')}
        />

        <InsetRow
          icon={<BookOpen className="h-4 w-4" strokeWidth={2} />}
          iconBg="bg-emerald-500"
          title="Running Gear Guide"
          subtitle="Browse all 41 items & temperature ranges"
          chevron
          onClick={() => openSheet('gearGuide')}
        />

        <InsetRow
          icon={<Sliders className="h-4 w-4" strokeWidth={2} />}
          iconBg="bg-amber-500"
          title="Weather Scenario Simulator"
          subtitle="Test extreme heat, ice, wind, smoke & night runs"
          trailing={
            <span
              className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold tracking-[0.04em] ${
                debugActive
                  ? 'bg-amber-500/[0.18] text-amber-700 dark:text-amber-300'
                  : 'bg-emerald-500/[0.14] text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {debugActive ? 'SIMULATED' : 'LIVE'}
            </span>
          }
          chevron
          onClick={() => openSheet('debug')}
        />

        {debugActive ? (
          <InsetRow
            icon={<RotateCcw className="h-4 w-4" strokeWidth={2} />}
            iconBg="bg-orange-500"
            title="Exit Simulation"
            subtitle="Restore live meteorological forecast"
            onClick={() => clearDebugScenario()}
          />
        ) : null}

        {/* Data Sources & Sync */}
        <InsetRow
          icon={<Cloud className="h-4 w-4" strokeWidth={2} />}
          iconBg="bg-sky-500"
          title="Data Sources & Sync"
          subtitle={`${sourceParts.join(' · ')} · Updated ${lastUpdatedLabel}`}
          trailing={
            <button
              type="button"
              onClick={() => loadWeatherForPlace(place)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--rf-control-bg)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--rf-accent-blue)] transition-transform active:scale-95 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                strokeWidth={2.2}
                aria-hidden="true"
              />
              <span>Refresh Now</span>
            </button>
          }
        />

        {/* Reset Settings (Inline Confirmation) */}
        {confirmAction === 'settings' ? (
          <div className="ios-row-divider flex flex-wrap items-center justify-between gap-2 bg-amber-500/[0.06] px-4 py-3">
            <span className="text-[13.5px] font-medium text-[var(--rf-text-primary)]">
              Reset profile & preferences to defaults?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="rounded-full bg-[var(--rf-control-bg)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--rf-text-secondary)] active:scale-95"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  resetAllSettings();
                  setConfirmAction(null);
                }}
                className="rounded-full bg-amber-500 px-3.5 py-1.5 text-[12.5px] font-semibold text-white active:scale-95"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        ) : (
          <InsetRow
            icon={<RotateCcw className="h-4 w-4" strokeWidth={2} />}
            iconBg="bg-slate-500"
            title="Reset Settings"
            subtitle="Restore athlete profile and display defaults"
            onClick={() => setConfirmAction('settings')}
          />
        )}

        {/* Clear Cache & Reset App (Inline Confirmation) */}
        {confirmAction === 'hard' ? (
          <div className="ios-row-divider flex flex-wrap items-center justify-between gap-2 bg-red-500/[0.07] px-4 py-3">
            <span className="text-[13.5px] font-medium text-red-700 dark:text-red-300">
              Clear saved place, cache & reset RunFit?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="rounded-full bg-[var(--rf-control-bg)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--rf-text-secondary)] active:scale-95"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  hardReset();
                  setConfirmAction(null);
                }}
                className="rounded-full bg-red-500 px-3.5 py-1.5 text-[12.5px] font-semibold text-white active:scale-95"
              >
                Clear & Reset
              </button>
            </div>
          </div>
        ) : (
          <InsetRow
            icon={<Trash2 className="h-4 w-4" strokeWidth={2} />}
            iconBg="bg-red-500"
            title="Clear Cache & Reset App"
            subtitle="Wipe cached weather, offline files & all preferences"
            onClick={() => setConfirmAction('hard')}
          />
        )}
      </InsetGroup>

      <footer className="pb-2 text-center text-[12px] text-[var(--rf-text-tertiary)]">
        RunFit 2.2 · Physiological Weather & Running Kit Engine
      </footer>
    </div>
  );
}

export default SettingsTab;
