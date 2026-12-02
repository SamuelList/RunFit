import React, { useEffect, useState } from 'react';
import {
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Flame,
  Moon,
  RotateCcw,
  Snowflake,
  Sun,
  Wind,
} from 'lucide-react';
import { useApp } from '../../state/AppContext';
import {
  InsetGroup,
  IOSSheet,
  IOSSlider,
  SegmentedControl,
} from '../../components/ios';
import {
  cToF,
  formatPrecip,
  formatTempWithUnit,
  formatWind,
  fToC,
  kmhToMs,
  mphToMs,
  msToKmh,
  msToMph,
  round1,
} from '../../engine/units';

const PRESETS = [
  {
    id: 'pr-morning',
    name: 'PR Crisp Morning',
    summaryImperial: '45°F · 45% RH · 4 mph · Clear · AQI 22',
    summaryMetric: '7°C · 45% RH · 6 km/h · Clear · AQI 22',
    scenario: {
      tempC: 7.2,
      humidity: 45,
      windMs: 1.8,
      windGustsMs: 2.7,
      windDirDeg: 315,
      precipProb: 0,
      precipMm: 0,
      snowfallCm: 0,
      weatherCode: 0,
      cloudCover: 10,
      uvIndex: 3,
      shortwaveWm2: 360,
      pressureHPa: 1020,
      usAqi: 22,
      isDay: true,
    },
  },
  {
    id: 'black-flag-heat',
    name: 'Black-Flag Heat',
    summaryImperial: '93°F · 72% RH · 3 mph · Full Sun · UV 9',
    summaryMetric: '34°C · 72% RH · 5 km/h · Full Sun · UV 9',
    scenario: {
      tempC: 34,
      humidity: 72,
      windMs: 1.3,
      windGustsMs: 2.2,
      windDirDeg: 180,
      precipProb: 10,
      precipMm: 0,
      snowfallCm: 0,
      weatherCode: 0,
      cloudCover: 15,
      uvIndex: 9,
      shortwaveWm2: 860,
      pressureHPa: 1009,
      usAqi: 65,
      isDay: true,
    },
  },
  {
    id: 'freezing-rain',
    name: 'Freezing Rain & Ice',
    summaryImperial: '31°F · 92% RH · 18 mph G28 · Freezing Rain',
    summaryMetric: '-0.5°C · 92% RH · 29 km/h G45 · Freezing Rain',
    scenario: {
      tempC: -0.5,
      humidity: 92,
      windMs: 8.0,
      windGustsMs: 12.5,
      windDirDeg: 45,
      precipProb: 95,
      precipMm: 3,
      snowfallCm: 0,
      weatherCode: 66,
      cloudCover: 100,
      uvIndex: 1,
      shortwaveWm2: 75,
      pressureHPa: 1002,
      usAqi: 28,
      isDay: true,
    },
  },
  {
    id: 'wildfire-smoke',
    name: 'Wildfire Smoke',
    summaryImperial: '68°F · 40% RH · 6 mph · US AQI 175',
    summaryMetric: '20°C · 40% RH · 10 km/h · US AQI 175',
    scenario: {
      tempC: 20,
      humidity: 40,
      windMs: 2.7,
      windGustsMs: 4.0,
      windDirDeg: 270,
      precipProb: 0,
      precipMm: 0,
      snowfallCm: 0,
      weatherCode: 2,
      cloudCover: 50,
      uvIndex: 5,
      shortwaveWm2: 440,
      pressureHPa: 1014,
      usAqi: 175,
      isDay: true,
    },
  },
  {
    id: 'gale-headwind',
    name: 'Gale Headwind',
    summaryImperial: '52°F · 55% RH · 26 mph G38 · Overcast',
    summaryMetric: '11°C · 55% RH · 42 km/h G61 · Overcast',
    scenario: {
      tempC: 11,
      humidity: 55,
      windMs: 11.6,
      windGustsMs: 17.0,
      windDirDeg: 290,
      precipProb: 25,
      precipMm: 0,
      snowfallCm: 0,
      weatherCode: 3,
      cloudCover: 95,
      uvIndex: 2,
      shortwaveWm2: 140,
      pressureHPa: 998,
      usAqi: 24,
      isDay: true,
    },
  },
  {
    id: 'night-trail-cold',
    name: 'Night Trail Cold',
    summaryImperial: '22°F · 65% RH · 12 mph · Night · Snow',
    summaryMetric: '-5.5°C · 65% RH · 19 km/h · Night · Snow',
    scenario: {
      tempC: -5.5,
      humidity: 65,
      windMs: 5.4,
      windGustsMs: 8.0,
      windDirDeg: 350,
      precipProb: 85,
      precipMm: 1.5,
      snowfallCm: 1.5,
      weatherCode: 73,
      cloudCover: 90,
      uvIndex: 0,
      shortwaveWm2: 0,
      pressureHPa: 1018,
      usAqi: 18,
      isDay: false,
    },
  },
];

const WEATHER_CODE_OPTIONS = [
  { code: 0, label: 'Clear', Icon: Sun },
  { code: 3, label: 'Overcast', Icon: Cloud },
  { code: 63, label: 'Rain', Icon: CloudRain },
  { code: 66, label: 'Freezing Rain', Icon: Snowflake },
  { code: 73, label: 'Snow', Icon: CloudSnow },
  { code: 95, label: 'Thunderstorm', Icon: CloudLightning },
];

function buildInitialDraft(weather) {
  const cur = weather?.current;
  if (!cur) {
    return { ...PRESETS[0].scenario };
  }
  return {
    tempC: Number.isFinite(cur.tempC) ? cur.tempC : 12,
    humidity: Number.isFinite(cur.humidity) ? Math.round(cur.humidity) : 50,
    windMs: Number.isFinite(cur.windMs) ? cur.windMs : 3,
    windGustsMs: Number.isFinite(cur.windGustsMs)
      ? Math.max(cur.windMs, cur.windGustsMs)
      : 5,
    windDirDeg: Number.isFinite(cur.windDirDeg) ? cur.windDirDeg : 270,
    precipProb: Number.isFinite(cur.precipProb) ? Math.round(cur.precipProb) : 0,
    precipMm: Number.isFinite(cur.precipMm) ? round1(cur.precipMm) : 0,
    snowfallCm: Number.isFinite(cur.snowfallCm) ? round1(cur.snowfallCm) : 0,
    weatherCode: Number.isFinite(cur.weatherCode) ? cur.weatherCode : 0,
    cloudCover: Number.isFinite(cur.cloudCover) ? Math.round(cur.cloudCover) : 20,
    uvIndex: Number.isFinite(cur.uvIndex) ? Math.round(cur.uvIndex) : 3,
    shortwaveWm2: Number.isFinite(cur.shortwaveWm2)
      ? Math.round(cur.shortwaveWm2)
      : 300,
    pressureHPa: Number.isFinite(cur.pressureHPa) ? Math.round(cur.pressureHPa) : 1013,
    usAqi: Number.isFinite(cur.airQuality?.usAqi)
      ? Math.round(cur.airQuality.usAqi)
      : 28,
    isDay: cur.isDay !== false,
  };
}

function aqiCategoryLabel(aqi) {
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Moderate';
  if (aqi <= 150) return 'USG';
  if (aqi <= 200) return 'Unhealthy';
  return 'Very Unhealthy';
}

export function DebugSimulatorSheet({ open, onClose }) {
  const {
    profile,
    weather,
    debugActive,
    applyDebugScenario,
    clearDebugScenario,
  } = useApp();

  const isImperial = profile.unitSystem === 'imperial';
  const [draft, setDraft] = useState(() => buildInitialDraft(weather));

  useEffect(() => {
    if (open) {
      setDraft(buildInitialDraft(weather));
    }
  }, [open, weather]);

  const updateDraft = (patch) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleSelectWeatherCode = (code) => {
    setDraft((prev) => {
      const next = { ...prev, weatherCode: code };
      if (code === 0) {
        next.cloudCover = Math.min(prev.cloudCover, 20);
        next.precipProb = 0;
        next.precipMm = 0;
        next.snowfallCm = 0;
      } else if (code === 3) {
        next.cloudCover = Math.max(prev.cloudCover, 85);
        next.snowfallCm = 0;
      } else if (code === 63) {
        next.cloudCover = Math.max(prev.cloudCover, 85);
        next.precipProb = Math.max(prev.precipProb, 80);
        next.precipMm = prev.precipMm > 0 ? prev.precipMm : 2.5;
        next.snowfallCm = 0;
      } else if (code === 66) {
        next.cloudCover = Math.max(prev.cloudCover, 95);
        next.precipProb = Math.max(prev.precipProb, 90);
        next.precipMm = prev.precipMm > 0 ? prev.precipMm : 3.0;
        next.snowfallCm = 0;
      } else if (code === 73) {
        next.cloudCover = Math.max(prev.cloudCover, 85);
        next.precipProb = Math.max(prev.precipProb, 80);
        next.snowfallCm = prev.snowfallCm > 0 ? prev.snowfallCm : 1.5;
      } else if (code === 95) {
        next.cloudCover = 100;
        next.precipProb = Math.max(prev.precipProb, 90);
        next.precipMm = prev.precipMm > 0 ? prev.precipMm : 6.0;
        next.snowfallCm = 0;
      }
      return next;
    });
  };

  const handleDayToggle = (isDay) => {
    setDraft((prev) => ({
      ...prev,
      isDay,
      shortwaveWm2: isDay ? (prev.shortwaveWm2 || 420) : 0,
      uvIndex: isDay ? (prev.uvIndex || 4) : 0,
    }));
  };

  const displayTempVal = isImperial
    ? Math.round(cToF(draft.tempC))
    : round1(draft.tempC);
  const displayWindVal = isImperial
    ? Math.round(msToMph(draft.windMs))
    : Math.round(msToKmh(draft.windMs));
  const displayGustVal = isImperial
    ? Math.round(msToMph(draft.windGustsMs))
    : Math.round(msToKmh(draft.windGustsMs));

  return (
    <IOSSheet
      open={open}
      onClose={onClose}
      title="Weather Scenario Simulator"
      subtitle={
        debugActive
          ? 'Simulation active — live forecast paused'
          : 'Override conditions locally to test kits, scores & pacing'
      }
      maxWidth="max-w-xl"
    >
      <div className="space-y-5">
        {/* One-Tap Pro-Runner Test Presets */}
        <section>
          <div className="mb-2 flex items-center justify-between px-1">
            <h3 className="sf-label-caps">One-Tap Runner Presets</h3>
            <span className="text-[11px] font-medium text-[var(--rf-text-tertiary)]">
              Applies instantly
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyDebugScenario(preset.scenario)}
                className="glass-card flex flex-col items-start rounded-[18px] px-3.5 py-3 text-left transition-transform hover:brightness-[1.03] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
              >
                <span className="text-[14px] font-semibold text-[var(--rf-text-primary)]">
                  {preset.name}
                </span>
                <span className="tabular-nums mt-0.5 text-[11.5px] leading-snug text-[var(--rf-text-secondary)]">
                  {isImperial ? preset.summaryImperial : preset.summaryMetric}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Sky & Conditions */}
        <InsetGroup title="Time of Day & Weather Condition">
          <div className="ios-row-divider px-4 py-3.5">
            <SegmentedControl
              size="sm"
              layoutId="debug-day-night"
              value={draft.isDay ? 'day' : 'night'}
              onChange={(v) => handleDayToggle(v === 'day')}
              options={[
                {
                  value: 'day',
                  label: 'Daytime',
                  icon: <Sun className="h-3.5 w-3.5" strokeWidth={2} />,
                },
                {
                  value: 'night',
                  label: 'Nighttime',
                  icon: <Moon className="h-3.5 w-3.5" strokeWidth={2} />,
                },
              ]}
            />
          </div>

          <div className="ios-row-divider px-4 py-3.5">
            <div className="sf-label-caps mb-2.5">Weather Code</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {WEATHER_CODE_OPTIONS.map(({ code, label, Icon }) => {
                const selected = draft.weatherCode === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleSelectWeatherCode(code)}
                    className={`flex items-center justify-center gap-1.5 rounded-[12px] px-2.5 py-2 text-[12.5px] font-semibold transition-colors ${
                      selected
                        ? 'bg-[var(--rf-accent-blue)] text-white shadow-[0_2px_8px_-2px_rgba(0,122,255,0.45)]'
                        : 'bg-[var(--rf-control-bg)] text-[var(--rf-text-secondary)] hover:text-[var(--rf-text-primary)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </InsetGroup>

        {/* Thermal & Wind Sliders */}
        <InsetGroup title="Thermal & Wind">
          <div className="ios-row-divider space-y-1 px-4 py-3">
            <div className="flex items-center justify-between text-[14px]">
              <span className="font-medium text-[var(--rf-text-primary)]">
                Temperature
              </span>
              <span className="tabular-nums font-semibold text-[var(--rf-accent-blue)]">
                {formatTempWithUnit(draft.tempC, profile.unitSystem, isImperial ? 0 : 1)}
              </span>
            </div>
            <IOSSlider
              min={isImperial ? -15 : -26}
              max={isImperial ? 110 : 43}
              step={isImperial ? 1 : 0.5}
              value={displayTempVal}
              onChange={(v) =>
                updateDraft({ tempC: isImperial ? round1(fToC(v)) : v })
              }
              leftLabel={isImperial ? '-15°F' : '-26°C'}
              rightLabel={isImperial ? '110°F' : '43°C'}
            />
          </div>

          <div className="ios-row-divider space-y-1 px-4 py-3">
            <div className="flex items-center justify-between text-[14px]">
              <span className="font-medium text-[var(--rf-text-primary)]">
                Relative Humidity
              </span>
              <span className="tabular-nums font-semibold text-[var(--rf-accent-blue)]">
                {draft.humidity}%
              </span>
            </div>
            <IOSSlider
              min={5}
              max={100}
              step={1}
              value={draft.humidity}
              onChange={(v) => updateDraft({ humidity: v })}
              leftLabel="5%"
              rightLabel="100%"
            />
          </div>

          <div className="ios-row-divider space-y-1 px-4 py-3">
            <div className="flex items-center justify-between text-[14px]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--rf-text-primary)]">
                <Wind className="h-3.5 w-3.5 text-[var(--rf-text-tertiary)]" />
                Wind Speed
              </span>
              <span className="tabular-nums font-semibold text-[var(--rf-accent-blue)]">
                {formatWind(draft.windMs, profile.unitSystem)}
              </span>
            </div>
            <IOSSlider
              min={0}
              max={isImperial ? 45 : 72}
              step={1}
              value={displayWindVal}
              onChange={(v) => {
                const ms = round1(isImperial ? mphToMs(v) : kmhToMs(v));
                updateDraft({
                  windMs: ms,
                  windGustsMs: Math.max(ms, draft.windGustsMs),
                });
              }}
              leftLabel={isImperial ? '0 mph' : '0 km/h'}
              rightLabel={isImperial ? '45 mph' : '72 km/h'}
            />
          </div>

          <div className="ios-row-divider space-y-1 px-4 py-3">
            <div className="flex items-center justify-between text-[14px]">
              <span className="font-medium text-[var(--rf-text-primary)]">
                Wind Gusts
              </span>
              <span className="tabular-nums font-semibold text-[var(--rf-accent-blue)]">
                {formatWind(draft.windGustsMs, profile.unitSystem)}
              </span>
            </div>
            <IOSSlider
              min={0}
              max={isImperial ? 60 : 96}
              step={1}
              value={displayGustVal}
              onChange={(v) => {
                const gustMs = round1(isImperial ? mphToMs(v) : kmhToMs(v));
                updateDraft({ windGustsMs: Math.max(draft.windMs, gustMs) });
              }}
              leftLabel={isImperial ? '0 mph' : '0 km/h'}
              rightLabel={isImperial ? '60 mph' : '96 km/h'}
            />
          </div>
        </InsetGroup>

        {/* Precipitation, Solar & Air Quality */}
        <InsetGroup title="Precipitation, Solar & Air Quality">
          <div className="ios-row-divider space-y-1 px-4 py-3">
            <div className="flex items-center justify-between text-[14px]">
              <span className="font-medium text-[var(--rf-text-primary)]">
                Precip Probability
              </span>
              <span className="tabular-nums font-semibold text-[var(--rf-accent-blue)]">
                {draft.precipProb}%
              </span>
            </div>
            <IOSSlider
              min={0}
              max={100}
              step={5}
              value={draft.precipProb}
              onChange={(v) => updateDraft({ precipProb: v })}
              leftLabel="0%"
              rightLabel="100%"
            />
          </div>

          <div className="ios-row-divider space-y-1 px-4 py-3">
            <div className="flex items-center justify-between text-[14px]">
              <span className="font-medium text-[var(--rf-text-primary)]">
                Precip Amount
              </span>
              <span className="tabular-nums font-semibold text-[var(--rf-accent-blue)]">
                {formatPrecip(draft.precipMm, profile.unitSystem)}
              </span>
            </div>
            <IOSSlider
              min={0}
              max={20}
              step={0.5}
              value={draft.precipMm}
              onChange={(v) => updateDraft({ precipMm: v })}
              leftLabel={formatPrecip(0, profile.unitSystem)}
              rightLabel={formatPrecip(20, profile.unitSystem)}
            />
          </div>

          <div className="ios-row-divider space-y-1 px-4 py-3">
            <div className="flex items-center justify-between text-[14px]">
              <span className="font-medium text-[var(--rf-text-primary)]">
                Solar Radiation
              </span>
              <span className="tabular-nums font-semibold text-[var(--rf-accent-blue)]">
                {draft.isDay ? `${draft.shortwaveWm2} W/m²` : '0 W/m² (Night)'}
              </span>
            </div>
            <IOSSlider
              min={0}
              max={1000}
              step={20}
              value={draft.isDay ? draft.shortwaveWm2 : 0}
              onChange={(v) =>
                updateDraft({ shortwaveWm2: v, isDay: v > 0 ? true : draft.isDay })
              }
              leftLabel="0 W/m²"
              rightLabel="1000 W/m²"
            />
          </div>

          <div className="ios-row-divider space-y-1 px-4 py-3">
            <div className="flex items-center justify-between text-[14px]">
              <span className="font-medium text-[var(--rf-text-primary)]">
                Cloud Cover
              </span>
              <span className="tabular-nums font-semibold text-[var(--rf-accent-blue)]">
                {draft.cloudCover}%
              </span>
            </div>
            <IOSSlider
              min={0}
              max={100}
              step={5}
              value={draft.cloudCover}
              onChange={(v) => updateDraft({ cloudCover: v })}
              leftLabel="0% Clear"
              rightLabel="100% Overcast"
            />
          </div>

          <div className="ios-row-divider space-y-1 px-4 py-3">
            <div className="flex items-center justify-between text-[14px]">
              <span className="font-medium text-[var(--rf-text-primary)]">
                UV Index
              </span>
              <span className="tabular-nums font-semibold text-[var(--rf-accent-blue)]">
                {draft.isDay ? `UV ${draft.uvIndex}` : 'UV 0 (Night)'}
              </span>
            </div>
            <IOSSlider
              min={0}
              max={12}
              step={1}
              value={draft.isDay ? draft.uvIndex : 0}
              onChange={(v) =>
                updateDraft({ uvIndex: v, isDay: v > 0 ? true : draft.isDay })
              }
              leftLabel="0"
              rightLabel="12"
            />
          </div>

          <div className="ios-row-divider space-y-1 px-4 py-3">
            <div className="flex items-center justify-between text-[14px]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--rf-text-primary)]">
                <Flame className="h-3.5 w-3.5 text-[var(--rf-text-tertiary)]" />
                US Air Quality Index
              </span>
              <span className="tabular-nums font-semibold text-[var(--rf-accent-blue)]">
                AQI {draft.usAqi} · {aqiCategoryLabel(draft.usAqi)}
              </span>
            </div>
            <IOSSlider
              min={0}
              max={300}
              step={5}
              value={draft.usAqi}
              onChange={(v) => updateDraft({ usAqi: v })}
              leftLabel="0 Good"
              rightLabel="300 Hazardous"
            />
          </div>
        </InsetGroup>

        {/* Bottom Actions */}
        <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
          <button
            type="button"
            onClick={() => applyDebugScenario(draft)}
            className="flex-1 rounded-[16px] bg-[var(--rf-accent-blue)] px-5 py-3.5 text-[15px] font-semibold text-white shadow-[0_6px_18px_-6px_rgba(0,122,255,0.55)] transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)] focus-visible:ring-offset-2"
          >
            Apply Scenario
          </button>

          {debugActive ? (
            <button
              type="button"
              onClick={async () => {
                await clearDebugScenario();
                onClose?.();
              }}
              className="inline-flex items-center justify-center gap-2 rounded-[16px] border border-[var(--rf-glass-border-subtle)] bg-[var(--rf-control-bg)] px-5 py-3.5 text-[15px] font-semibold text-[var(--rf-text-primary)] transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
            >
              <RotateCcw className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>Return to Live</span>
            </button>
          ) : null}
        </div>
      </div>
    </IOSSheet>
  );
}

export default DebugSimulatorSheet;
