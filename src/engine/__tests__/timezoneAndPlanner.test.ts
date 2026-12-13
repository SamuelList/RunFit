import { describe, expect, it } from 'vitest';
import { GEAR_CATALOG } from '../gearCatalog';
import {
  buildTomorrowPlan,
  computeMoonVisibility,
  computeTwilightInfo,
  evaluateHourlyForecast,
  findBestRunWindows,
} from '../planner';
import { computeSunEvents } from '../solar';
import {
  findCurrentHourIndex,
  formatLocationClock,
  getLocationNowParts,
  parseLocalIsoToEpochMs,
} from '../timezone';
import type {
  CanonicalWeather,
  HourlyWeatherPoint,
  RunnerProfile,
  SessionContext,
} from '../types';

function buildLocalIsoHours(
  startDateUtcMs: number,
  utcOffsetSeconds: number,
  count: number
): string[] {
  const result: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const shifted = new Date(startDateUtcMs + utcOffsetSeconds * 1000 + i * 3600 * 1000);
    const y = shifted.getUTCFullYear();
    const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
    const d = String(shifted.getUTCDate()).padStart(2, '0');
    const h = String(shifted.getUTCHours()).padStart(2, '0');
    result.push(`${y}-${m}-${d}T${h}:00`);
  }
  return result;
}

const DEFAULT_PROFILE: RunnerProfile = {
  unitSystem: 'imperial',
  gender: 'Male',
  referencePaceSecPerKm: 285,
  heatAcclimation: 'partial',
  tempSensitivity: 0,
  runnerBoldness: 0,
  coldHands: false,
  runHoursStart: 6,
  runHoursEnd: 19,
  tomorrowRunHour: 7,
  tomorrowSessionType: 'easy',
  theme: 'system',
  twilightTerms: 'dawn-dusk',
  kitPreference: 'performance',
  showNightVisibilityCard: false,
  geminiModel: 'auto',
};

function makeCanonicalForecast(params: {
  nowMs: number;
  utcOffsetSeconds: number;
  timezone: string;
  lat: number;
  lon: number;
  hoursCount?: number;
  customizeHour?: (
    localDateKey: string,
    localHour: number,
    index: number
  ) => Partial<HourlyWeatherPoint>;
}): CanonicalWeather {
  const { nowMs, utcOffsetSeconds, timezone, lat, lon, hoursCount = 60, customizeHour } = params;
  // Snap to top of current hour in UTC
  const startHourUtcMs = Math.floor(nowMs / 3600000) * 3600000;
  const hourly: HourlyWeatherPoint[] = [];

  for (let i = 0; i < hoursCount; i += 1) {
    const epochMs = startHourUtcMs + i * 3600 * 1000;
    const shifted = new Date(epochMs + utcOffsetSeconds * 1000);
    const y = shifted.getUTCFullYear();
    const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
    const d = String(shifted.getUTCDate()).padStart(2, '0');
    const localHour = shifted.getUTCHours();
    const localDateKey = `${y}-${m}-${d}`;
    const iso = `${localDateKey}T${String(localHour).padStart(2, '0')}:00`;
    const isDay = localHour >= 6 && localHour <= 18;

    const basePoint: HourlyWeatherPoint = {
      time: iso,
      epochMs,
      localHour,
      localDateKey,
      tempC: 16,
      apparentC: 16,
      dewPointC: 9,
      humidity: 55,
      windMs: 3.0,
      windGustsMs: 4.5,
      windDirDeg: 180,
      precipProb: 15,
      precipMm: 0,
      snowfallCm: 0,
      weatherCode: 2,
      cloudCover: 30,
      visibilityM: 16000,
      uvIndex: isDay ? 3 : 0,
      pressureHPa: 1013.25,
      shortwaveWm2: isDay ? 280 : 0,
      directWm2: null,
      diffuseWm2: null,
      isDay,
      airQuality: {
        usAqi: 35,
        pm25: 8,
        pm10: 14,
        ozone: 42,
        grassPollen: null,
        birchPollen: null,
        ragweedPollen: null,
        alderPollen: null,
      },
    };

    const custom = customizeHour ? customizeHour(localDateKey, localHour, i) : {};
    hourly.push({ ...basePoint, ...custom });
  }

  const first = hourly[0];
  const sunEvents = computeSunEvents({
    timestamp: nowMs,
    latitude: lat,
    longitude: lon,
    utcOffsetSeconds,
  });

  return {
    fetchedAtMs: nowMs,
    lat,
    lon,
    elevationM: 20,
    timezone,
    utcOffsetSeconds,
    current: { ...first },
    hourly,
    minutely15: [],
    daily: [],
    sunEvents,
    alerts: [],
    sources: {
      forecast: 'open-meteo',
      airQuality: 'open-meteo-aq',
      alerts: null,
    },
  };
}

describe('Target-City Timezone Utilities (Cross-Timezone Regression)', () => {
  it('parses local ISO timestamps and picks exact current hour index for Tokyo (UTC+9), New York (UTC-5), and Honolulu (UTC-10)', () => {
    // Fixed instant: 2026-12-02 14:25:00 UTC
    // - Tokyo    (UTC+9,  +32400s): 2026-12-02 23:25 -> index 23 from midnight local
    // - New York (UTC-5,  -18000s): 2026-12-02 09:25 -> index 9 from midnight local
    // - Honolulu (UTC-10, -36000s): 2026-12-02 04:25 -> index 4 from midnight local
    const nowMs = Date.UTC(2026, 11, 2, 14, 25, 0);
    const expectedHourTopUtcMs = Date.UTC(2026, 11, 2, 14, 0, 0);

    const cities = [
      {
        name: 'Tokyo',
        offset: 9 * 3600,
        tz: 'Asia/Tokyo',
        expectedIso: '2026-12-02T23:00',
        expectedHour: 23,
        expectedDateKey: '2026-12-02',
      },
      {
        name: 'New York',
        offset: -5 * 3600,
        tz: 'America/New_York',
        expectedIso: '2026-12-02T09:00',
        expectedHour: 9,
        expectedDateKey: '2026-12-02',
      },
      {
        name: 'Honolulu',
        offset: -10 * 3600,
        tz: 'Pacific/Honolulu',
        expectedIso: '2026-12-02T04:00',
        expectedHour: 4,
        expectedDateKey: '2026-12-02',
      },
    ];

    for (const city of cities) {
      const parsed = parseLocalIsoToEpochMs(city.expectedIso, city.offset);
      expect(parsed.epochMs, `${city.name} parsed epochMs`).toBe(expectedHourTopUtcMs);
      expect(parsed.hour, `${city.name} parsed hour`).toBe(city.expectedHour);
      expect(parsed.dateKey, `${city.name} dateKey`).toBe(city.expectedDateKey);

      // Build 48 local hourly ISO strings starting from 2026-12-02T00:00 in the target city
      const localMidnightUtcMs = Date.UTC(2026, 11, 2, 0, 0, 0) - city.offset * 1000;
      const times = buildLocalIsoHours(localMidnightUtcMs, city.offset, 48);

      const idx = findCurrentHourIndex(times, city.offset, nowMs);
      expect(idx, `${city.name} current hour index`).toBe(city.expectedHour);
      expect(times[idx]).toBe(city.expectedIso);

      const nowParts = getLocationNowParts(city.offset, nowMs);
      expect(nowParts.dateKey).toBe(city.expectedDateKey);
      expect(nowParts.hour).toBe(city.expectedHour);
      expect(nowParts.minute).toBe(25);
    }
  });

  it('handles date-line crossings cleanly when Tokyo is already tomorrow while Honolulu is still yesterday', () => {
    // 2026-12-02 20:15 UTC:
    // - Tokyo    (UTC+9):  2026-12-03 05:15 (tomorrow in UTC terms)
    // - Honolulu (UTC-10): 2026-12-02 10:15
    const lateUtcMs = Date.UTC(2026, 11, 2, 20, 15, 0);
    const tokyoParts = getLocationNowParts(9 * 3600, lateUtcMs);
    expect(tokyoParts.dateKey).toBe('2026-12-03');
    expect(tokyoParts.tomorrowDateKey).toBe('2026-12-04');
    expect(tokyoParts.hour).toBe(5);

    const tokyoStartUtc = Date.UTC(2026, 11, 2, 0, 0, 0) - 9 * 3600 * 1000;
    const tokyoTimes = buildLocalIsoHours(tokyoStartUtc, 9 * 3600, 48);
    const tokyoIdx = findCurrentHourIndex(tokyoTimes, 9 * 3600, lateUtcMs);
    expect(tokyoTimes[tokyoIdx]).toBe('2026-12-03T05:00');
    expect(formatLocationClock(lateUtcMs, 'Asia/Tokyo', 9 * 3600)).toBe('5:15 AM');

    // 2026-12-02 02:40 UTC:
    // - Honolulu (UTC-10): 2026-12-01 16:40 (previous day in UTC terms)
    const earlyUtcMs = Date.UTC(2026, 11, 2, 2, 40, 0);
    const honoluluParts = getLocationNowParts(-10 * 3600, earlyUtcMs);
    expect(honoluluParts.dateKey).toBe('2026-12-01');
    expect(honoluluParts.tomorrowDateKey).toBe('2026-12-02');
    expect(honoluluParts.hour).toBe(16);

    const honoluluStartUtc = Date.UTC(2026, 11, 1, 0, 0, 0) + 10 * 3600 * 1000;
    const honoluluTimes = buildLocalIsoHours(honoluluStartUtc, -10 * 3600, 48);
    const honoluluIdx = findCurrentHourIndex(honoluluTimes, -10 * 3600, earlyUtcMs);
    expect(honoluluTimes[honoluluIdx]).toBe('2026-12-01T16:00');
    expect(formatLocationClock(earlyUtcMs, 'Pacific/Honolulu', -10 * 3600)).toBe('4:40 PM');
  });
});

describe('Single-Pass Planner, Best Run Windows, Tomorrow Plan & Moon Visibility', () => {
  it('evaluates 48 hours in a single pass with isNow === true only on index 0', () => {
    const nowMs = Date.UTC(2026, 4, 15, 11, 15, 0); // 7:15 AM EDT in NYC (UTC-4)
    const weather = makeCanonicalForecast({
      nowMs,
      utcOffsetSeconds: -4 * 3600,
      timezone: 'America/New_York',
      lat: 40.7128,
      lon: -74.006,
      hoursCount: 64, // > 48 to verify 48-hour slice
    });
    const session: SessionContext = { sessionType: 'easy', durationMin: 50 };

    const slots = evaluateHourlyForecast(weather, session, DEFAULT_PROFILE);

    expect(slots).toHaveLength(48);
    expect(slots[0].isNow).toBe(true);
    expect(slots[0].timeLabel).toBe('Now');

    for (let i = 1; i < slots.length; i += 1) {
      expect(slots[i].isNow).toBe(false);
      expect(slots[i].timeLabel).not.toBe('Now');
      expect(slots[i].score.rawScore).toBeGreaterThanOrEqual(0);
      expect(slots[i].score.rawScore).toBeLessThanOrEqual(100);
      expect(slots[i].pace.adjustedPaceSecPerKm).toBeGreaterThan(0);
      expect(slots[i].kit.performance.length).toBeGreaterThan(0);
    }
  });

  it('strictly respects runHoursStart..runHoursEnd in target city clock and picks highest-scoring Today and Tomorrow windows', () => {
    // Tokyo (UTC+9): 2026-05-15 05:00 local = 2026-05-14 20:00 UTC
    const offset = 9 * 3600;
    const nowMs = Date.UTC(2026, 4, 14, 20, 10, 0);
    const { dateKey: todayKey, tomorrowDateKey: tomorrowKey } = getLocationNowParts(offset, nowMs);
    expect(todayKey).toBe('2026-05-15');
    expect(tomorrowKey).toBe('2026-05-16');

    const weather = makeCanonicalForecast({
      nowMs,
      utcOffsetSeconds: offset,
      timezone: 'Asia/Tokyo',
      lat: 35.6762,
      lon: 139.6503,
      hoursCount: 54,
      customizeHour: (dateKey, localHour) => {
        // Default: hot humid rainy conditions (low score)
        const poor: Partial<HourlyWeatherPoint> = {
          tempC: 31,
          apparentC: 35,
          humidity: 80,
          windMs: 9,
          windGustsMs: 14,
          precipProb: 75,
          precipMm: 3.5,
          weatherCode: 63,
          shortwaveWm2: 650,
          uvIndex: 8,
        };

        // Trap: PERFECT 100-score hour at 2 AM (outside 6..19 run window)
        if (localHour === 2 || localHour === 22) {
          return {
            tempC: 11,
            apparentC: 11,
            humidity: 45,
            windMs: 1.5,
            windGustsMs: 2,
            precipProb: 0,
            precipMm: 0,
            weatherCode: 0,
            shortwaveWm2: 0,
            uvIndex: 0,
            isDay: false,
          };
        }

        // Best allowed hour Today: 8 AM Tokyo local
        if (dateKey === todayKey && localHour === 8) {
          return {
            tempC: 11,
            apparentC: 11,
            humidity: 45,
            windMs: 1.5,
            windGustsMs: 2.0,
            precipProb: 0,
            precipMm: 0,
            weatherCode: 0,
            shortwaveWm2: 180,
            uvIndex: 2,
          };
        }

        // Best allowed hour Tomorrow: 17:00 (5 PM) Tokyo local
        if (dateKey === tomorrowKey && localHour === 17) {
          return {
            tempC: 11.5,
            apparentC: 11.5,
            humidity: 45,
            windMs: 1.8,
            windGustsMs: 2.2,
            precipProb: 0,
            precipMm: 0,
            weatherCode: 1,
            shortwaveWm2: 150,
            uvIndex: 1,
          };
        }

        return poor;
      },
    });

    const profile: RunnerProfile = {
      ...DEFAULT_PROFILE,
      runHoursStart: 6,
      runHoursEnd: 19,
    };
    const slots = evaluateHourlyForecast(
      weather,
      { sessionType: 'easy', durationMin: 45 },
      profile
    );
    const windows = findBestRunWindows(slots, weather, profile, nowMs);

    expect(windows.today).not.toBeNull();
    expect(windows.tomorrow).not.toBeNull();
    expect(windows.today!.dayLabel).toBe('Today');
    expect(windows.today!.slot.hour.localDateKey).toBe(todayKey);
    expect(windows.today!.slot.hour.localHour).toBe(8);
    expect(windows.today!.slot.hour.localHour).toBeGreaterThanOrEqual(6);
    expect(windows.today!.slot.hour.localHour).toBeLessThanOrEqual(19);

    expect(windows.tomorrow!.dayLabel).toBe('Tomorrow');
    expect(windows.tomorrow!.slot.hour.localDateKey).toBe(tomorrowKey);
    expect(windows.tomorrow!.slot.hour.localHour).toBe(17);
    expect(windows.tomorrow!.slot.hour.localHour).toBeGreaterThanOrEqual(6);
    expect(windows.tomorrow!.slot.hour.localHour).toBeLessThanOrEqual(19);

    // Overnight wrap-around window (21..5) picks 22:00 Today and 2:00 AM Tomorrow (never 8 AM / 5 PM)
    const nightOwlWindows = findBestRunWindows(
      slots,
      weather,
      { ...profile, runHoursStart: 21, runHoursEnd: 5 },
      nowMs
    );
    expect(nightOwlWindows.today).not.toBeNull();
    expect(nightOwlWindows.today!.slot.hour.localHour).toBe(22);
    expect(nightOwlWindows.tomorrow).not.toBeNull();
    expect(nightOwlWindows.tomorrow!.slot.hour.localHour).toBe(2);
  });

  it('builds Tomorrow Plan by averaging the 3-hour window [hour-1, hour, hour+1] and returning valid score, pace, hydration, and kit', () => {
    const offset = -5 * 3600; // New York EST
    const nowMs = Date.UTC(2026, 11, 2, 15, 0, 0); // 10:00 AM EST
    const { tomorrowDateKey } = getLocationNowParts(offset, nowMs);

    const weather = makeCanonicalForecast({
      nowMs,
      utcOffsetSeconds: offset,
      timezone: 'America/New_York',
      lat: 40.7128,
      lon: -74.006,
      hoursCount: 54,
      customizeHour: (dateKey, localHour) => {
        if (dateKey === tomorrowDateKey && localHour === 6) {
          return {
            tempC: 8,
            apparentC: 6,
            humidity: 60,
            windMs: 2,
            windGustsMs: 4,
            precipProb: 10,
            precipMm: 0,
            airQuality: {
              usAqi: 30,
              pm25: 6,
              pm10: null,
              ozone: null,
              grassPollen: null,
              birchPollen: null,
              ragweedPollen: null,
              alderPollen: null,
            },
          };
        }
        if (dateKey === tomorrowDateKey && localHour === 7) {
          return {
            tempC: 11,
            apparentC: 10,
            humidity: 55,
            windMs: 3,
            windGustsMs: 6,
            precipProb: 25,
            precipMm: 0.3,
            airQuality: {
              usAqi: 45,
              pm25: 9,
              pm10: null,
              ozone: null,
              grassPollen: null,
              birchPollen: null,
              ragweedPollen: null,
              alderPollen: null,
            },
          };
        }
        if (dateKey === tomorrowDateKey && localHour === 8) {
          return {
            tempC: 14,
            apparentC: 14,
            humidity: 50,
            windMs: 4,
            windGustsMs: 9,
            precipProb: 40,
            precipMm: 0.6,
            airQuality: {
              usAqi: 60,
              pm25: 12,
              pm10: null,
              ozone: null,
              grassPollen: null,
              birchPollen: null,
              ragweedPollen: null,
              alderPollen: null,
            },
          };
        }
        return {};
      },
    });

    const plan = buildTomorrowPlan(weather, DEFAULT_PROFILE, 7, 'long', 55, nowMs);
    expect(plan).not.toBeNull();
    expect(plan!.dateLabel).toBe('Tomorrow');
    expect(plan!.hour).toBe(7);
    expect(plan!.timeLabel).toBe('7 AM');
    expect(plan!.sessionType).toBe('long');

    // Exact 3-hour window [6, 7, 8] averaging & peak aggregation
    expect(plan!.averagedPoint.tempC).toBeCloseTo((8 + 11 + 14) / 3, 5);
    expect(plan!.averagedPoint.apparentC).toBeCloseTo((6 + 10 + 14) / 3, 5);
    expect(plan!.averagedPoint.humidity).toBeCloseTo((60 + 55 + 50) / 3, 5);
    expect(plan!.averagedPoint.windMs).toBeCloseTo((2 + 3 + 4) / 3, 5);
    expect(plan!.averagedPoint.windGustsMs).toBe(9);
    expect(plan!.averagedPoint.precipProb).toBe(40);
    expect(plan!.averagedPoint.precipMm).toBeCloseTo((0 + 0.3 + 0.6) / 3, 5);
    expect(plan!.averagedPoint.airQuality?.usAqi).toBe(60);

    // Valid downstream score, pace, hydration, and kit
    expect(plan!.score.rawScore).toBeGreaterThanOrEqual(0);
    expect(plan!.score.rawScore).toBeLessThanOrEqual(100);
    expect(plan!.pace.adjustedPaceSecPerKm).toBeGreaterThan(0);
    expect(plan!.hydration.fluidTargetMlPerHr).toBeGreaterThanOrEqual(300);
    expect(plan!.hydration.fluidTargetMlPerHr).toBeLessThanOrEqual(950);
    // Long run enforces >= 90m fueling
    expect(plan!.hydration.carbsGPerHr).toBeGreaterThanOrEqual(60);
    expect(plan!.kit.performance.length).toBeGreaterThan(0);
    for (const item of [...plan!.kit.performance, ...plan!.kit.comfort]) {
      expect(GEAR_CATALOG[item.key]).toBeDefined();
    }
  });

  it('computes moon illumination in 0..100% across a full lunar cycle and lowers effective visibility under heavy overcast/fog', () => {
    const startMs = Date.UTC(2026, 0, 1, 0, 0, 0);
    let maxIllum = -1;
    let minIllum = 101;
    let fullMoonMs = startMs;

    for (let day = 0; day < 30; day += 1) {
      const ts = startMs + day * 86400 * 1000;
      const moon = computeMoonVisibility(0, 16000, ts);
      expect(moon.illuminationPct).toBeGreaterThanOrEqual(0);
      expect(moon.illuminationPct).toBeLessThanOrEqual(100);
      expect(moon.effectiveVisibilityPct).toBeGreaterThanOrEqual(0);
      expect(moon.effectiveVisibilityPct).toBeLessThanOrEqual(100);
      expect(moon.phase).toBeGreaterThanOrEqual(0);
      expect(moon.phase).toBeLessThan(1);

      if (moon.illuminationPct > maxIllum) {
        maxIllum = moon.illuminationPct;
        fullMoonMs = ts;
      }
      if (moon.illuminationPct < minIllum) {
        minIllum = moon.illuminationPct;
      }
    }

    expect(maxIllum).toBeGreaterThanOrEqual(95);
    expect(minIllum).toBeLessThanOrEqual(5);

    // Near full moon: clear sky vs heavy overcast vs dense fog vs both
    const clear = computeMoonVisibility(0, 16000, fullMoonMs);
    const overcast = computeMoonVisibility(100, 16000, fullMoonMs);
    const denseFog = computeMoonVisibility(0, 400, fullMoonMs);
    const overcastFog = computeMoonVisibility(100, 400, fullMoonMs);

    expect(clear.phaseName).toBe('Full Moon');
    expect(clear.effectiveVisibilityPct).toBeGreaterThanOrEqual(90);
    expect(clear.visibilityLabel).toBe('Bright Moonlight');

    expect(overcast.effectiveVisibilityPct).toBeLessThan(clear.effectiveVisibilityPct * 0.3);
    expect(denseFog.effectiveVisibilityPct).toBeLessThan(clear.effectiveVisibilityPct * 0.3);
    expect(overcastFog.effectiveVisibilityPct).toBeLessThan(overcast.effectiveVisibilityPct);
    expect(overcastFog.visibilityLabel).toBe('Very Dark');
  });

  it('computes twilight countdowns cleanly in target city timezone', () => {
    const nowMs = Date.UTC(2026, 5, 21, 16, 0, 0); // Midday EDT in New York
    const weather = makeCanonicalForecast({
      nowMs,
      utcOffsetSeconds: -4 * 3600,
      timezone: 'America/New_York',
      lat: 40.7128,
      lon: -74.006,
    });

    const duskInfo = computeTwilightInfo(weather, 'dawn-dusk', nowMs);
    expect(duskInfo.nextEventType).toBe('dusk');
    expect(duskInfo.nextEventLabel).toBe('Civil Dusk');
    expect(duskInfo.isDarkOrTwilight).toBe(false);
    expect(duskInfo.clockTime).not.toBe('—');

    const sunsetInfo = computeTwilightInfo(weather, 'sunrise-sunset', nowMs);
    expect(sunsetInfo.nextEventType).toBe('sunset');
    expect(sunsetInfo.nextEventLabel).toBe('Sunset');
  });
});
