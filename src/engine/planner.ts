import type {
  BestRunWindow,
  CanonicalWeather,
  EvaluatedHourSlot,
  GearInventory,
  HourlyWeatherPoint,
  MoonVisibilityInfo,
  RunnerProfile,
  SessionContext,
  TomorrowPlan,
  TwilightInfo,
} from './types';
import {
  formatCountdown,
  formatHourShort,
  formatLocationClock,
  getLocationNowParts,
} from './timezone';
import { cToF, clamp, formatTemp, msToMph } from './units';
import { computeRunScore } from './scoring';
import { computePaceAdjustment } from './paceAdjuster';
import { computeHydrationPlan } from './hydration';
import { computeKitRecommendation } from './outfit';
import { decodeWeatherCode } from './thermal';

/**
 * Compute Twilight countdown and clock times in the target location's timezone.
 */
export function computeTwilightInfo(
  weather: CanonicalWeather,
  twilightTerms: RunnerProfile['twilightTerms'],
  nowMs: number = Date.now()
): TwilightInfo {
  const { sunriseMs, sunsetMs, civilDawnMs, civilDuskMs } = weather.sunEvents;
  const tz = weather.timezone;
  const offset = weather.utcOffsetSeconds;

  const nextSunrise = sunriseMs.find((t) => t > nowMs) ?? null;
  const nextSunset = sunsetMs.find((t) => t > nowMs) ?? null;
  const nextDawn = civilDawnMs.find((t) => t > nowMs) ?? null;
  const nextDusk = civilDuskMs.find((t) => t > nowMs) ?? null;

  // Today's sunrise/sunset/dawn/dusk for display
  const { dateKey } = getLocationNowParts(offset, nowMs);
  const matchingDay = (arr: number[]) =>
    arr.find((ms) => getLocationNowParts(offset, ms).dateKey === dateKey) ?? arr[0] ?? null;

  const todaySunrise = matchingDay(sunriseMs);
  const todaySunset = matchingDay(sunsetMs);
  const todayDawn = matchingDay(civilDawnMs);
  const todayDusk = matchingDay(civilDuskMs);

  // Determine whether it is currently dark or civil twilight
  const isDay = weather.current.isDay;
  const withinTwilightWindow =
    (todayDawn != null && todaySunrise != null && nowMs >= todayDawn && nowMs <= todaySunrise) ||
    (todaySunset != null && todayDusk != null && nowMs >= todaySunset && nowMs <= todayDusk);
  const isDarkOrTwilight = !isDay || withinTwilightWindow;

  let nextEventType: TwilightInfo['nextEventType'] = 'sunset';
  let targetMs: number | null = nextSunset;

  if (twilightTerms === 'sunrise-sunset') {
    if (isDay && nextSunset != null) {
      nextEventType = 'sunset';
      targetMs = nextSunset;
    } else if (nextSunrise != null) {
      nextEventType = 'sunrise';
      targetMs = nextSunrise;
    } else if (nextSunset != null) {
      nextEventType = 'sunset';
      targetMs = nextSunset;
    }
  } else {
    if (isDay && nextDusk != null) {
      nextEventType = 'dusk';
      targetMs = nextDusk;
    } else if (!isDay && nextDawn != null) {
      nextEventType = 'dawn';
      targetMs = nextDawn;
    } else if (nextDusk != null) {
      nextEventType = 'dusk';
      targetMs = nextDusk;
    } else if (nextSunrise != null) {
      nextEventType = 'sunrise';
      targetMs = nextSunrise;
    }
  }

  const labels: Record<TwilightInfo['nextEventType'], string> = {
    sunrise: 'Sunrise',
    sunset: 'Sunset',
    dawn: 'Civil Dawn',
    dusk: 'Civil Dusk',
  };

  return {
    nextEventType,
    nextEventLabel: labels[nextEventType],
    countdown: targetMs != null ? formatCountdown(targetMs - nowMs) : '—',
    clockTime: targetMs != null ? formatLocationClock(targetMs, tz, offset) : '—',
    sunriseClock: todaySunrise != null ? formatLocationClock(todaySunrise, tz, offset) : null,
    sunsetClock: todaySunset != null ? formatLocationClock(todaySunset, tz, offset) : null,
    dawnClock: todayDawn != null ? formatLocationClock(todayDawn, tz, offset) : null,
    duskClock: todayDusk != null ? formatLocationClock(todayDusk, tz, offset) : null,
    isDarkOrTwilight,
  };
}

/**
 * Optional Moon Phase & Night Visibility calculation (shown only if toggled ON in Settings).
 */
export function computeMoonVisibility(
  cloudCover: number,
  visibilityM: number,
  nowMs: number = Date.now()
): MoonVisibilityInfo {
  const jd = nowMs / 86400000 + 2440587.5;
  const daysSinceNew = jd - 2451549.5;
  const synodicMonth = 29.53058867;
  const phase = (((daysSinceNew % synodicMonth) + synodicMonth) % synodicMonth) / synodicMonth;
  const illumination = (1 - Math.cos(phase * 2 * Math.PI)) / 2;
  const illuminationPct = Math.round(illumination * 100);
  const isWaxing = phase < 0.5;

  let phaseName = 'New Moon';
  if (phase < 0.0625 || phase >= 0.9375) phaseName = 'New Moon';
  else if (phase < 0.1875) phaseName = 'Waxing Crescent';
  else if (phase < 0.3125) phaseName = 'First Quarter';
  else if (phase < 0.4375) phaseName = 'Waxing Gibbous';
  else if (phase < 0.5625) phaseName = 'Full Moon';
  else if (phase < 0.6875) phaseName = 'Waning Gibbous';
  else if (phase < 0.8125) phaseName = 'Last Quarter';
  else phaseName = 'Waning Crescent';

  const daysToFull =
    phase <= 0.5
      ? Math.round((0.5 - phase) * synodicMonth)
      : Math.round((1.5 - phase) * synodicMonth);

  const cloudTransmission = 1 - clamp(cloudCover, 0, 100) * 0.008;
  const fogFactor = visibilityM < 3000 ? clamp(visibilityM / 3000, 0.2, 1) : 1;
  const effectiveVisibilityPct = Math.round(clamp(illumination * cloudTransmission * fogFactor * 100, 0, 100));

  let visibilityLabel = 'Very Dark';
  let guidance = 'High-lumen headlamp (200+ lm) and reflective vest essential; stick to lit streets.';
  if (effectiveVisibilityPct >= 65) {
    visibilityLabel = 'Bright Moonlight';
    guidance = 'Good ambient moonlight on open paths; still wear reflective gear and a chest light for uneven footing.';
  } else if (effectiveVisibilityPct >= 35) {
    visibilityLabel = 'Moderate Night Light';
    guidance = 'Partial moonlight; carry a headlamp for shaded sections and unlit trails.';
  }

  return {
    phaseName,
    illuminationPct,
    isWaxing,
    phase,
    effectiveVisibilityPct,
    visibilityLabel,
    daysToFull: Math.max(0, daysToFull),
    guidance,
  };
}

/**
 * Single-pass 48-hour forecast evaluator.
 * Replaces the legacy duplicate 2×48-hour recomputation loops.
 */
export function evaluateHourlyForecast(
  weather: CanonicalWeather,
  session: SessionContext,
  profile: RunnerProfile,
  inventory?: GearInventory
): EvaluatedHourSlot[] {
  const hours = weather.hourly.slice(0, 48);
  const results: EvaluatedHourSlot[] = [];

  for (let i = 0; i < hours.length; i += 1) {
    const h = hours[i];
    const isNow = i === 0;
    const basePoint = isNow ? { ...h, ...weather.current } : h;
    const futureSlice = hours.slice(i + 1, i + 4);

    // Quick kit pass (also provides handsLevel for cold-hands score adjustment)
    const preliminaryKit = computeKitRecommendation({
      weather: basePoint,
      futureHours: futureSlice,
      session,
      profile,
      isDarkOrTwilight: !basePoint.isDay,
      inventory,
    });

    const score = computeRunScore({
      current: basePoint,
      futureHours: futureSlice,
      lat: weather.lat,
      lon: weather.lon,
      session,
      profile,
      handsLevel: preliminaryKit.handsLevel,
    });

    // Re-run kit with exact WBGT only when warm enough to matter (WBGT >= 65°F)
    const kit =
      score.wbgt.wbgtF >= 65
        ? computeKitRecommendation({
            weather: basePoint,
            futureHours: futureSlice,
            session,
            profile,
            wbgtF: score.wbgt.wbgtF,
            isDarkOrTwilight: !basePoint.isDay,
            inventory,
          })
        : preliminaryKit;

    const pace = computePaceAdjustment({
      weather: basePoint,
      wbgt: score.wbgt,
      dewPointC: score.dewPointC,
      session,
      profile,
    });

    const wxInfo = decodeWeatherCode(basePoint.weatherCode, basePoint.isDay);
    const alerts: EvaluatedHourSlot['alerts'] = [];

    if (wxInfo.isThunderstorm) {
      alerts.push({ type: 'storm', label: 'Storm' });
    }
    if (wxInfo.isFreezingPrecip || (basePoint.tempC <= 1 && (basePoint.precipMm > 0.1 || basePoint.snowfallCm > 0))) {
      alerts.push({ type: 'ice', label: 'Ice/Snow' });
    } else if (basePoint.precipProb >= 40 || basePoint.precipMm >= 0.8) {
      alerts.push({ type: 'rain', label: `${Math.round(basePoint.precipProb)}%` });
    }
    if (score.wbgt.wbgtF >= 73) {
      alerts.push({ type: 'heat', label: `WBGT ${formatTemp(score.wbgt.wbgtC, profile.unitSystem)}` });
    }
    if (msToMph(basePoint.windMs) >= 15 || msToMph(basePoint.windGustsMs) >= 24) {
      alerts.push({ type: 'wind', label: 'Windy' });
    }
    if (basePoint.airQuality?.usAqi != null && basePoint.airQuality.usAqi >= 101) {
      alerts.push({ type: 'aqi', label: `AQI ${Math.round(basePoint.airQuality.usAqi)}` });
    }
    if (basePoint.uvIndex >= 6 && basePoint.isDay) {
      alerts.push({ type: 'uv', label: `UV ${Math.round(basePoint.uvIndex)}` });
    }

    const timeLabel = isNow ? 'Now' : formatHourShort(h.localHour);

    results.push({
      hour: basePoint,
      score,
      pace,
      kit,
      alerts: alerts.slice(0, 3),
      timeLabel,
      isNow,
    });
  }

  return results;
}

function withinRunHours(hour: number, start: number, end: number): boolean {
  if (start <= end) {
    return hour >= start && hour <= end;
  }
  // Wrap-around window (e.g., 21 -> 6)
  return hour >= start || hour <= end;
}

function buildHighlights(slot: EvaluatedHourSlot, unitSystem: RunnerProfile['unitSystem']): string[] {
  const tags: string[] = [];
  if (slot.score.displayScore >= 85) tags.push('Peak conditions');
  else if (slot.score.displayScore >= 70) tags.push('Strong window');
  else tags.push('Best available');

  if (slot.hour.precipProb < 15 && slot.hour.precipMm < 0.2) tags.push('Dry');
  if (msToMph(slot.hour.windMs) < 9) tags.push('Light wind');
  if (slot.score.wbgt.flag === 'none' || slot.score.wbgt.flag === 'green') {
    if (cToF(slot.hour.tempC) >= 40 && cToF(slot.hour.tempC) <= 62) {
      tags.push('Cool & fast');
    }
  }
  if (slot.hour.airQuality?.usAqi != null && slot.hour.airQuality.usAqi <= 50) {
    tags.push('Clean air');
  }
  if (slot.hour.uvIndex >= 6 && slot.hour.isDay) {
    tags.push(`UV ${Math.round(slot.hour.uvIndex)}`);
  }
  return tags.slice(0, 3);
}

/**
 * Find optimal Today & Tomorrow run windows from already-evaluated 48h slots (O(N), zero recompute).
 */
export function findBestRunWindows(
  evaluatedSlots: EvaluatedHourSlot[],
  weather: CanonicalWeather,
  profile: RunnerProfile,
  nowMs: number = Date.now()
): { today: BestRunWindow | null; tomorrow: BestRunWindow | null } {
  const { dateKey, tomorrowDateKey } = getLocationNowParts(weather.utcOffsetSeconds, nowMs);

  const todayCandidates = evaluatedSlots.filter(
    (s) =>
      s.hour.localDateKey === dateKey &&
      withinRunHours(s.hour.localHour, profile.runHoursStart, profile.runHoursEnd)
  );

  const tomorrowCandidates = evaluatedSlots.filter(
    (s) =>
      s.hour.localDateKey === tomorrowDateKey &&
      withinRunHours(s.hour.localHour, profile.runHoursStart, profile.runHoursEnd)
  );

  const pickBest = (candidates: EvaluatedHourSlot[]): EvaluatedHourSlot | null => {
    if (!candidates.length) return null;
    return [...candidates].sort((a, b) => {
      if (b.score.rawScore !== a.score.rawScore) return b.score.rawScore - a.score.rawScore;
      // Tie-break: prefer lower precip prob, then earlier hour
      if (a.hour.precipProb !== b.hour.precipProb) return a.hour.precipProb - b.hour.precipProb;
      return a.hour.epochMs - b.hour.epochMs;
    })[0];
  };

  const bestToday = pickBest(todayCandidates);
  const bestTomorrow = pickBest(tomorrowCandidates);

  return {
    today: bestToday
      ? {
          dayLabel: 'Today',
          slot: bestToday,
          highlights: buildHighlights(bestToday, profile.unitSystem),
        }
      : null,
    tomorrow: bestTomorrow
      ? {
          dayLabel: 'Tomorrow',
          slot: bestTomorrow,
          highlights: buildHighlights(bestTomorrow, profile.unitSystem),
        }
      : null,
  };
}

/**
 * Build Tomorrow's Run Plan averaging the 3-hour window [hour-1, hour, hour+1]
 * in the target location's timezone.
 */
export function buildTomorrowPlan(
  weather: CanonicalWeather,
  profile: RunnerProfile,
  tomorrowHour: number,
  tomorrowSessionType: SessionContext['sessionType'],
  durationMin: number = 55,
  nowMs: number = Date.now(),
  inventory?: GearInventory
): TomorrowPlan | null {
  const { tomorrowDateKey } = getLocationNowParts(weather.utcOffsetSeconds, nowMs);
  const fullIndex = weather.hourly.findIndex(
    (h) => h.localDateKey === tomorrowDateKey && h.localHour === tomorrowHour
  );
  const fallbackIndex = weather.hourly.findIndex((h) => h.localDateKey === tomorrowDateKey);
  const centerFull = fullIndex >= 0 ? fullIndex : fallbackIndex;
  if (centerFull < 0) return null;

  const anchor = weather.hourly[centerFull];
  const windowSlots = weather.hourly.slice(
    Math.max(0, centerFull - 1),
    Math.min(weather.hourly.length, centerFull + 2)
  );
  if (!anchor || windowSlots.length === 0) return null;

  const avg = (fn: (h: HourlyWeatherPoint) => number) =>
    windowSlots.reduce((sum, h) => sum + fn(h), 0) / windowSlots.length;

  const aqiVals = windowSlots
    .map((h) => h.airQuality?.usAqi)
    .filter((v): v is number => typeof v === 'number');

  const averagedPoint: HourlyWeatherPoint = {
    ...anchor,
    tempC: avg((h) => h.tempC),
    apparentC: avg((h) => h.apparentC),
    dewPointC: avg((h) => h.dewPointC),
    humidity: avg((h) => h.humidity),
    windMs: avg((h) => h.windMs),
    windGustsMs: Math.max(...windowSlots.map((h) => h.windGustsMs)),
    precipProb: Math.max(...windowSlots.map((h) => h.precipProb)),
    precipMm: windowSlots.reduce((sum, h) => sum + h.precipMm, 0) / windowSlots.length,
    snowfallCm: Math.max(...windowSlots.map((h) => h.snowfallCm)),
    cloudCover: avg((h) => h.cloudCover),
    uvIndex: avg((h) => h.uvIndex),
    pressureHPa: avg((h) => h.pressureHPa),
    shortwaveWm2: avg((h) => h.shortwaveWm2),
    airQuality:
      aqiVals.length > 0
        ? {
            ...(anchor.airQuality || {
              usAqi: null,
              pm25: null,
              pm10: null,
              ozone: null,
              grassPollen: null,
              birchPollen: null,
              ragweedPollen: null,
              alderPollen: null,
            }),
            usAqi: Math.max(...aqiVals),
          }
        : anchor.airQuality,
  };

  const session: SessionContext = {
    sessionType: tomorrowSessionType,
    durationMin: tomorrowSessionType === 'long' ? Math.max(durationMin, 90) : durationMin,
  };

  const futureSlice = weather.hourly.slice(centerFull + 1, centerFull + 4);
  const preKit = computeKitRecommendation({
    weather: averagedPoint,
    futureHours: futureSlice,
    session,
    profile,
    isDarkOrTwilight: !anchor.isDay,
    inventory,
  });

  const score = computeRunScore({
    current: averagedPoint,
    futureHours: futureSlice,
    lat: weather.lat,
    lon: weather.lon,
    session,
    profile,
    handsLevel: preKit.handsLevel,
  });

  const kit = computeKitRecommendation({
    weather: averagedPoint,
    futureHours: futureSlice,
    session,
    profile,
    wbgtF: score.wbgt.wbgtF,
    isDarkOrTwilight: !anchor.isDay,
    inventory,
  });

  const pace = computePaceAdjustment({
    weather: averagedPoint,
    wbgt: score.wbgt,
    dewPointC: score.dewPointC,
    session,
    profile,
  });

  const hydration = computeHydrationPlan({
    weather: averagedPoint,
    wbgt: score.wbgt,
    session,
    profile,
  });

  return {
    hour: tomorrowHour,
    sessionType: tomorrowSessionType,
    dateLabel: 'Tomorrow',
    timeLabel: formatHourShort(tomorrowHour),
    averagedPoint,
    score,
    pace,
    hydration,
    kit,
  };
}
