/**
 * RunFit 2.0 Physiological Scoring Engine
 *
 * Computes 0–100 physiological Run Scores across the runner's planned duration
 * window, blending smooth cold feels-like/wind-chill penalties with Liljegren
 * outdoor WBGT heat penalties across 48°F–56°F (9°C–13.3°C) with zero abrupt
 * discontinuity, and producing itemized ScoreFactor diagnostics.
 */

import { computeFeelsLikeC, decodeWeatherCode, dewPointC, frostPointC, windChillC } from './thermal';
import type {
  AirQualityPoint,
  CurrentWeather,
  HourlyWeatherPoint,
  RunnerProfile,
  RunScoreResult,
  ScoreFactor,
  SessionContext,
  SessionType,
} from './types';
import { clamp, formatPrecip, formatTempDelta, formatTempWithUnit, formatWind, round1 } from './units';
import { computeWBGT } from './wbgt';

export interface SessionMeta {
  type: SessionType;
  label: string;
  shortLabel: string;
  idealTempC: number;
  metabolicFactor: number;
  heatSensitivity: number;
  description: string;
}

export const SESSION_META: Record<SessionType, SessionMeta> = {
  recovery: {
    type: 'recovery',
    label: 'Recovery Run',
    shortLabel: 'Recovery',
    idealTempC: 11.7, // ~53°F
    metabolicFactor: 0.78,
    heatSensitivity: 0.78,
    description: 'Very light aerobic flush with minimal internal metabolic heat.',
  },
  easy: {
    type: 'easy',
    label: 'Easy Run',
    shortLabel: 'Easy',
    idealTempC: 10.6, // ~51°F
    metabolicFactor: 0.9,
    heatSensitivity: 0.9,
    description: 'Conversational aerobic base mileage with moderate thermal demand.',
  },
  long: {
    type: 'long',
    label: 'Long Run',
    shortLabel: 'Long',
    idealTempC: 8.9, // ~48°F
    metabolicFactor: 1.0,
    heatSensitivity: 1.12,
    description: 'Extended duration amplifies cumulative heat storage and fluid loss.',
  },
  tempo: {
    type: 'tempo',
    label: 'Tempo / Threshold',
    shortLabel: 'Tempo',
    idealTempC: 7.8, // ~46°F
    metabolicFactor: 1.15,
    heatSensitivity: 1.18,
    description: 'Sustained lactate-threshold output with high evaporative cooling needs.',
  },
  intervals: {
    type: 'intervals',
    label: 'Intervals / VO2',
    shortLabel: 'Intervals',
    idealTempC: 6.7, // ~44°F
    metabolicFactor: 1.24,
    heatSensitivity: 1.22,
    description: 'High-power repeats sensitive to heat load, wind gusts, and footing.',
  },
  race: {
    type: 'race',
    label: 'Race Effort',
    shortLabel: 'Race',
    idealTempC: 5.5, // ~42°F
    metabolicFactor: 1.32,
    heatSensitivity: 1.3,
    description: 'Peak competitive output where cool air maximizes marathon and road economy.',
  },
};

export interface ComputeRunScoreParams {
  current: CurrentWeather | HourlyWeatherPoint;
  futureHours?: HourlyWeatherPoint[];
  lat?: number;
  lon?: number;
  session: SessionContext;
  profile: Pick<RunnerProfile, 'unitSystem' | 'heatAcclimation' | 'runnerBoldness' | 'coldHands'>;
  handsLevel?: number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function penaltyImpact(penalty: number): ScoreFactor['impact'] {
  if (penalty < 0) return 'bonus';
  if (penalty <= 4) return 'low';
  if (penalty <= 12) return 'medium';
  if (penalty <= 26) return 'high';
  return 'critical';
}

/**
 * Exact boldness display scaling formula preserved for RunFit 2.0.
 */
export function applyBoldnessScaling(rawScore: number, runnerBoldness: number): number {
  if (runnerBoldness === 0 || !rawScore) return rawScore;
  const multiplier = 1 + runnerBoldness * 0.1;
  return Math.round(clamp(rawScore * multiplier, 1, 100));
}

/**
 * Clean Apple-inspired condition tier labels and accent colors (emerald/cyan/amber/orange/red).
 */
export function scoreLabelMeta(score: number): {
  label: string;
  subtitle: string;
  accentColor: string;
} {
  if (score >= 85) {
    return {
      label: 'Prime',
      subtitle: 'Ideal running conditions',
      accentColor: '#10B981', // Emerald green
    };
  }
  if (score >= 65) {
    return {
      label: 'Good',
      subtitle: 'Solid conditions with minor trade-offs',
      accentColor: '#0EA5E9', // Clean cyan/blue
    };
  }
  if (score >= 45) {
    return {
      label: 'Fair',
      subtitle: 'Manageable — adjust pace or layers',
      accentColor: '#F59E0B', // Amber
    };
  }
  if (score >= 25) {
    return {
      label: 'Tough',
      subtitle: 'High environmental stress — dial back effort',
      accentColor: '#F97316', // Orange
    };
  }
  return {
    label: 'Severe',
    subtitle: 'Extreme stress — shorten or move indoors',
    accentColor: '#EF4444', // Red
  };
}

function weatherCodeSeverityRank(code: number): number {
  const info = decodeWeatherCode(code);
  if (info.isThunderstorm) return 100;
  if (info.isFreezingPrecip) return 90;
  if (code === 75 || code === 86 || code === 82 || code === 65) return 80;
  if (info.isSnow) return 70;
  if (code === 63 || code === 81 || code === 55) return 60;
  if (info.isPrecip) return 50;
  if (code === 48) return 45;
  if (info.category === 'fog') return 35;
  if (info.category === 'cloudy') return 15;
  return 0;
}

interface BlendedWindow {
  tempC: number;
  humidity: number;
  windMs: number;
  maxWindGustsMs: number;
  pressureHPa: number;
  shortwaveWm2: number;
  directWm2: number | null;
  diffuseWm2: number | null;
  cloudCover: number;
  uvIndex: number;
  tempSwingC: number;
  peakPrecipProb: number;
  totalPrecipMm: number;
  maxPrecipRateMmHr: number;
  totalSnowfallCm: number;
  worstWeatherCode: number;
  isDayAny: boolean;
  airQuality: AirQualityPoint | null;
}

function blendDurationWindow(
  current: CurrentWeather | HourlyWeatherPoint,
  futureHours: HourlyWeatherPoint[] | undefined,
  durationMin: number
): BlendedWindow {
  const safeDuration = clamp(Number.isFinite(durationMin) ? durationMin : 45, 15, 360);
  const hoursCount = Math.max(1, Math.ceil(safeDuration / 60));

  const windowPoints: Array<{ point: CurrentWeather | HourlyWeatherPoint; weight: number }> = [];
  const firstWeight = Math.min(1, safeDuration / 60);
  windowPoints.push({ point: current, weight: firstWeight });

  if (hoursCount > 1 && futureHours && futureHours.length > 0) {
    let candidates = futureHours.filter((h) => h.epochMs > current.epochMs + 10 * 60 * 1000);
    if (candidates.length === 0) {
      candidates = futureHours.filter((h) => h.epochMs !== current.epochMs);
    }

    let remainingMin = safeDuration - 60;
    for (let i = 0; i < candidates.length && remainingMin > 0 && windowPoints.length < hoursCount; i++) {
      const w = Math.min(1, remainingMin / 60);
      windowPoints.push({ point: candidates[i], weight: w });
      remainingMin -= 60;
    }
  }

  const totalWeight = windowPoints.reduce((acc, item) => acc + item.weight, 0) || 1;

  let tempSum = 0;
  let humSum = 0;
  let windSum = 0;
  let pressSum = 0;
  let swSum = 0;
  let cloudSum = 0;
  let uvSum = 0;

  let directSum = 0;
  let directWeight = 0;
  let diffuseSum = 0;
  let diffuseWeight = 0;

  let minTemp = Infinity;
  let maxTemp = -Infinity;
  let maxWindGustsMs = 0;
  let peakPrecipProb = 0;
  let totalPrecipMm = 0;
  let maxPrecipRateMmHr = 0;
  let totalSnowfallCm = 0;
  let worstWeatherCode = current.weatherCode;
  let worstRank = weatherCodeSeverityRank(current.weatherCode);
  let isDayAny = current.isDay;

  let aqiSum = 0;
  let aqiWeight = 0;
  let peakAqi: number | null = null;
  let peakPm25: number | null = null;
  let peakPm10: number | null = null;
  let peakOzone: number | null = null;
  let peakGrass: number | null = null;
  let peakBirch: number | null = null;
  let peakRagweed: number | null = null;
  let peakAlder: number | null = null;

  for (const { point, weight } of windowPoints) {
    tempSum += point.tempC * weight;
    humSum += point.humidity * weight;
    windSum += point.windMs * weight;
    pressSum += point.pressureHPa * weight;
    swSum += point.shortwaveWm2 * weight;
    cloudSum += point.cloudCover * weight;
    uvSum += point.uvIndex * weight;

    if (point.directWm2 != null && Number.isFinite(point.directWm2)) {
      directSum += point.directWm2 * weight;
      directWeight += weight;
    }
    if (point.diffuseWm2 != null && Number.isFinite(point.diffuseWm2)) {
      diffuseSum += point.diffuseWm2 * weight;
      diffuseWeight += weight;
    }

    if (point.tempC < minTemp) minTemp = point.tempC;
    if (point.tempC > maxTemp) maxTemp = point.tempC;
    if (point.windGustsMs > maxWindGustsMs) maxWindGustsMs = point.windGustsMs;
    if (point.precipProb > peakPrecipProb) peakPrecipProb = point.precipProb;
    if (point.precipMm > maxPrecipRateMmHr) maxPrecipRateMmHr = point.precipMm;

    totalPrecipMm += Math.max(0, point.precipMm) * weight;
    totalSnowfallCm += Math.max(0, point.snowfallCm) * weight;

    const rank = weatherCodeSeverityRank(point.weatherCode);
    if (rank > worstRank) {
      worstRank = rank;
      worstWeatherCode = point.weatherCode;
    }
    if (point.isDay) isDayAny = true;

    const aq = point.airQuality;
    if (aq) {
      if (aq.usAqi != null && Number.isFinite(aq.usAqi)) {
        aqiSum += aq.usAqi * weight;
        aqiWeight += weight;
        peakAqi = peakAqi == null ? aq.usAqi : Math.max(peakAqi, aq.usAqi);
      }
      if (aq.pm25 != null && Number.isFinite(aq.pm25)) {
        peakPm25 = peakPm25 == null ? aq.pm25 : Math.max(peakPm25, aq.pm25);
      }
      if (aq.pm10 != null && Number.isFinite(aq.pm10)) {
        peakPm10 = peakPm10 == null ? aq.pm10 : Math.max(peakPm10, aq.pm10);
      }
      if (aq.ozone != null && Number.isFinite(aq.ozone)) {
        peakOzone = peakOzone == null ? aq.ozone : Math.max(peakOzone, aq.ozone);
      }
      if (aq.grassPollen != null) {
        peakGrass = peakGrass == null ? aq.grassPollen : Math.max(peakGrass, aq.grassPollen);
      }
      if (aq.birchPollen != null) {
        peakBirch = peakBirch == null ? aq.birchPollen : Math.max(peakBirch, aq.birchPollen);
      }
      if (aq.ragweedPollen != null) {
        peakRagweed =
          peakRagweed == null ? aq.ragweedPollen : Math.max(peakRagweed, aq.ragweedPollen);
      }
      if (aq.alderPollen != null) {
        peakAlder = peakAlder == null ? aq.alderPollen : Math.max(peakAlder, aq.alderPollen);
      }
    }
  }

  const blendedAq: AirQualityPoint | null =
    aqiWeight > 0 || peakPm25 != null || peakOzone != null
      ? {
          usAqi:
            aqiWeight > 0 && peakAqi != null
              ? Math.round(0.65 * (aqiSum / aqiWeight) + 0.35 * peakAqi)
              : peakAqi,
          pm25: peakPm25,
          pm10: peakPm10,
          ozone: peakOzone,
          grassPollen: peakGrass,
          birchPollen: peakBirch,
          ragweedPollen: peakRagweed,
          alderPollen: peakAlder,
        }
      : null;

  return {
    tempC: tempSum / totalWeight,
    humidity: humSum / totalWeight,
    windMs: windSum / totalWeight,
    maxWindGustsMs,
    pressureHPa: pressSum / totalWeight,
    shortwaveWm2: swSum / totalWeight,
    directWm2: directWeight > 0 ? directSum / directWeight : null,
    diffuseWm2: diffuseWeight > 0 ? diffuseSum / diffuseWeight : null,
    cloudCover: cloudSum / totalWeight,
    uvIndex: uvSum / totalWeight,
    tempSwingC: round1(Math.max(0, maxTemp - minTemp)),
    peakPrecipProb: Math.round(clamp(peakPrecipProb, 0, 100)),
    totalPrecipMm: round1(totalPrecipMm),
    maxPrecipRateMmHr: round1(maxPrecipRateMmHr),
    totalSnowfallCm: round1(totalSnowfallCm),
    worstWeatherCode,
    isDayAny,
    airQuality: blendedAq,
  };
}

function computeAqiPenalty(usAqi: number): number {
  if (usAqi <= 50) return 0;
  if (usAqi <= 100) {
    return 2 + ((usAqi - 51) / 49) * 8;
  }
  if (usAqi <= 150) {
    return 12 + ((usAqi - 101) / 49) * 16;
  }
  if (usAqi <= 200) {
    return 30 + ((usAqi - 151) / 49) * 25;
  }
  return clamp(60 + ((usAqi - 200) / 150) * 25, 60, 85);
}

/**
 * Compute comprehensive physiological RunFit Score (0–100 raw + boldness-adjusted
 * display score) and itemized ScoreFactor array.
 */
export function computeRunScore(params: ComputeRunScoreParams): RunScoreResult {
  const { current, futureHours, lat, lon, session, profile, handsLevel = 0 } = params;
  const meta = SESSION_META[session.sessionType];
  const unit = profile.unitSystem;

  const win = blendDurationWindow(current, futureHours, session.durationMin);

  const dpC = dewPointC(win.tempC, win.humidity);
  const fpC = frostPointC(win.tempC, win.humidity);
  const wcC = windChillC(win.tempC, win.windMs);
  const flC = computeFeelsLikeC(win.tempC, win.humidity, win.windMs);

  const wbgt = computeWBGT({
    tempC: win.tempC,
    humidity: win.humidity,
    wind10mMs: win.windMs,
    pressureHPa: win.pressureHPa,
    shortwaveWm2: win.shortwaveWm2,
    directWm2: win.directWm2,
    diffuseWm2: win.diffuseWm2,
    cloudCover: win.cloudCover,
    lat,
    lon,
    epochMs: current.epochMs,
    isDay: win.isDayAny,
    sessionType: session.sessionType,
    heatAcclimation: profile.heatAcclimation,
  });

  // -------------------------------------------------------------------------
  // 1. Smooth Continuous Thermal Penalty across 48°F–56°F (9.0°C–13.3°C)
  // -------------------------------------------------------------------------
  const acclShiftC =
    profile.heatAcclimation === 'acclimated'
      ? 2.5
      : profile.heatAcclimation === 'partial'
        ? 1.1
        : 0;

  // Duration gently scales cumulative heat strain
  const heatDurScale = 1 + clamp((session.durationMin - 45) / 180, -0.08, 0.2);

  // Warm branch: driven by Liljegren outdoor WBGT
  const warmOnsetC = Math.max(8.5, meta.idealTempC + 1.5) + acclShiftC;
  const excessWarmC = Math.max(0, wbgt.wbgtC - warmOnsetC);
  const rawWarmPenalty =
    (0.75 * excessWarmC + 0.145 * excessWarmC * excessWarmC) *
    meta.heatSensitivity *
    heatDurScale;

  // Cold branch: driven by continuous feels-like / wind chill
  const coldOnsetC = Math.min(meta.idealTempC - 2.0, 9.0);
  const excessColdC = Math.max(0, coldOnsetC - flC);
  const coldMetabolicScale = 2.0 - meta.metabolicFactor * 0.75;
  const rawColdPenalty =
    (0.45 * excessColdC + 0.055 * excessColdC * excessColdC) * coldMetabolicScale;

  // C1-smooth transition across 48°F (9.0°C) -> 56°F (13.33°C) with ZERO step jump
  const warmBlend = smoothstep(9.0, 13.33, win.tempC);
  const blendedWarmPenalty = warmBlend * rawWarmPenalty;
  const blendedColdPenalty = (1 - warmBlend) * rawColdPenalty;
  const thermalPenalty = round1(clamp(blendedWarmPenalty + blendedColdPenalty, 0, 75));

  const thermalMetric: 'wbgt' | 'feelsLike' =
    warmBlend >= 0.5 || blendedWarmPenalty > blendedColdPenalty ? 'wbgt' : 'feelsLike';

  let thermalDetail: string;
  if (thermalPenalty <= 2) {
    thermalDetail = `Near-ideal thermal range for ${meta.shortLabel.toLowerCase()} effort.`;
  } else if (thermalMetric === 'wbgt') {
    const sunDeltaC = Math.max(0, wbgt.wbgtC - wbgt.wbgtShadeC);
    thermalDetail =
      sunDeltaC >= 2.0
        ? `Direct sun adds ${formatTempDelta(sunDeltaC, unit)} heat load (WBGT ${formatTempWithUnit(wbgt.wbgtC, unit)} vs ${formatTempWithUnit(wbgt.wbgtShadeC, unit)} shade).`
        : `${wbgt.riskMessage}`;
  } else {
    thermalDetail =
      wcC < win.tempC - 1.5
        ? `Wind chill drops perceived temp to ${formatTempWithUnit(wcC, unit)}.`
        : `Cold air increases respiratory and muscular warm-up demand.`;
  }

  const factors: ScoreFactor[] = [
    {
      key: 'thermal',
      label: thermalMetric === 'wbgt' ? 'Heat Stress (WBGT)' : 'Cold / Feels Like',
      valueDisplay:
        thermalMetric === 'wbgt'
          ? `${formatTempWithUnit(wbgt.wbgtC, unit)} WBGT`
          : formatTempWithUnit(flC, unit),
      penalty: thermalPenalty,
      impact: penaltyImpact(thermalPenalty),
      detail: thermalDetail,
    },
  ];

  // -------------------------------------------------------------------------
  // 2. Dew Point (independent evaporative comfort & sweat efficiency penalty)
  // -------------------------------------------------------------------------
  const acclDpScale =
    profile.heatAcclimation === 'acclimated'
      ? 0.75
      : profile.heatAcclimation === 'partial'
        ? 0.88
        : 1.0;

  let dpPenaltyRaw = 0;
  let dpDetail = 'Dry, crisp air supports efficient sweat evaporation.';
  if (dpC >= 23.9) {
    dpPenaltyRaw = 13 + clamp((dpC - 23.9) * 1.4, 0, 5);
    dpDetail = 'Oppressive tropical humidity severely limits evaporative cooling.';
  } else if (dpC >= 21.1) {
    dpPenaltyRaw = 7 + ((dpC - 21.1) / 2.8) * 6;
    dpDetail = 'Very humid — sweat pools on skin rather than cooling.';
  } else if (dpC >= 18.3) {
    dpPenaltyRaw = 3 + ((dpC - 18.3) / 2.8) * 4;
    dpDetail = 'Muggy air noticeably slows evaporative heat dissipation.';
  } else if (dpC >= 15.5) {
    dpPenaltyRaw = ((dpC - 15.5) / 2.8) * 3;
    dpDetail = 'Mildly humid — minor impact on longer or faster sessions.';
  }

  const dpPenalty = round1(clamp(dpPenaltyRaw * acclDpScale, 0, 18));
  factors.push({
    key: 'dewPoint',
    label: 'Dew Point',
    valueDisplay: formatTempWithUnit(dpC, unit),
    penalty: dpPenalty,
    impact: penaltyImpact(dpPenalty),
    detail: dpDetail,
  });

  // -------------------------------------------------------------------------
  // 3. Wind (smooth warm/humid light-breeze bonus + sustained drag + gusts)
  // -------------------------------------------------------------------------
  const warmthFactor = clamp(
    Math.max((win.tempC - 15) / 5, (wbgt.wbgtC - 14.5) / 4.5, (dpC - 13) / 4),
    0,
    1
  );
  const gustCalmFactor = clamp((10.5 - win.maxWindGustsMs) / 2.5, 0, 1);
  // Smooth bell-shaped breeze cooling factor peaking around 2.5-4.5 m/s
  let breezeShape = 0;
  if (win.windMs > 1.2 && win.windMs < 6.0) {
    if (win.windMs <= 2.5) breezeShape = (win.windMs - 1.2) / 1.3;
    else if (win.windMs <= 4.5) breezeShape = 1;
    else breezeShape = (6.0 - win.windMs) / 1.5;
  }
  const coolingBonus = -3 * warmthFactor * gustCalmFactor * breezeShape;

  let sustainedPenalty = 0;
  if (win.windMs > 13.0) {
    sustainedPenalty = 18 + clamp((win.windMs - 13.0) * 1.5, 0, 12);
  } else if (win.windMs > 8.0) {
    sustainedPenalty = 7 + ((win.windMs - 8.0) / 5.0) * 11;
  } else if (win.windMs > 4.5) {
    sustainedPenalty = ((win.windMs - 4.5) / 3.5) * 7;
  }

  const gustPenalty =
    win.maxWindGustsMs > 10 ? clamp((win.maxWindGustsMs - 10) * 1.1, 0, 14) : 0;

  const windPenaltyRaw = clamp(sustainedPenalty + gustPenalty + coolingBonus, -3, 32);
  let windDetail = 'Light winds — minimal aerodynamic resistance.';

  if (windPenaltyRaw <= -0.5) {
    windDetail = 'Refreshing light breeze boosts convective and evaporative cooling.';
  } else if (gustPenalty >= 4) {
    windDetail = `Strong gusts up to ${formatWind(win.maxWindGustsMs, unit)} disrupt rhythm and posture.`;
  } else if (sustainedPenalty >= 7) {
    windDetail = `Sustained headwinds add measurable aerodynamic drag.`;
  } else if (windPenaltyRaw > 0.5) {
    windDetail = `Breezy conditions add slight resistance on exposed stretches.`;
  }

  const windPenalty = round1(windPenaltyRaw);
  const windValueDisplay =
    win.maxWindGustsMs > Math.max(win.windMs + 3.5, 10)
      ? `${formatWind(win.windMs, unit)} (G ${formatWind(win.maxWindGustsMs, unit)})`
      : formatWind(win.windMs, unit);

  factors.push({
    key: 'wind',
    label: 'Wind',
    valueDisplay: windValueDisplay,
    penalty: windPenalty,
    impact: penaltyImpact(windPenalty),
    detail: windDetail,
  });

  // -------------------------------------------------------------------------
  // 4. Precipitation (prob + mm + snow + freezing rain/ice + thunderstorm)
  // -------------------------------------------------------------------------
  const codeInfo = decodeWeatherCode(win.worstWeatherCode, win.isDayAny);
  let precipPenaltyRaw = 0;

  // Probability risk
  if (win.peakPrecipProb >= 20) {
    precipPenaltyRaw += ((win.peakPrecipProb - 20) / 80) * 6;
  }

  // Intensity / volume penalty
  const rate = Math.max(win.maxPrecipRateMmHr, win.totalPrecipMm);
  if (rate > 5.0) {
    precipPenaltyRaw += 15 + clamp((rate - 5.0) * 1.5, 0, 9);
  } else if (rate > 1.5) {
    precipPenaltyRaw += 7 + ((rate - 1.5) / 3.5) * 8;
  } else if (rate >= 0.1) {
    precipPenaltyRaw += 3 + ((rate - 0.1) / 1.4) * 4;
  } else if (codeInfo.isPrecip) {
    precipPenaltyRaw += 4;
  }

  // Snow / slush penalty
  if (codeInfo.isSnow || win.totalSnowfallCm > 0) {
    const snowAdd =
      win.totalSnowfallCm >= 1.5 || win.worstWeatherCode === 75 || win.worstWeatherCode === 86
        ? 15
        : win.totalSnowfallCm >= 0.3
          ? 10
          : 6;
    precipPenaltyRaw += snowAdd;
  }

  // Freezing rain / ice hazard
  const isFreezingHazard =
    codeInfo.isFreezingPrecip || (win.tempC <= 0.5 && (win.totalPrecipMm > 0.1 || codeInfo.isPrecip && !codeInfo.isSnow));
  if (isFreezingHazard) {
    precipPenaltyRaw += codeInfo.isFreezingPrecip ? 36 : 26;
  }

  // Thunderstorm / lightning hazard
  if (codeInfo.isThunderstorm) {
    precipPenaltyRaw += 45;
  }

  const precipPenalty = round1(clamp(precipPenaltyRaw, 0, 65));

  let precipDetail = 'Dry window expected across your planned run.';
  if (codeInfo.isThunderstorm) {
    precipDetail = `${codeInfo.label} — lightning danger, delay or move indoors.`;
  } else if (isFreezingHazard) {
    precipDetail = `${codeInfo.isFreezingPrecip ? codeInfo.label : 'Sub-freezing wet surface'} — severe black-ice slip risk.`;
  } else if (codeInfo.isSnow || win.totalSnowfallCm > 0) {
    precipDetail = `${codeInfo.isSnow ? codeInfo.label : 'Snowfall'} — reduced traction and slushy footing.`;
  } else if (rate >= 1.5) {
    precipDetail = `Steady rain (${formatPrecip(win.totalPrecipMm, unit)}) — wet shoes and slick painted lines.`;
  } else if (rate >= 0.1 || win.peakPrecipProb >= 35) {
    precipDetail = `${win.peakPrecipProb}% chance of light rain during your window.`;
  }

  const precipValueDisplay =
    codeInfo.isThunderstorm || codeInfo.isFreezingPrecip || codeInfo.isSnow
      ? codeInfo.label
      : win.totalPrecipMm >= 0.1
        ? `${formatPrecip(win.totalPrecipMm, unit)} · ${win.peakPrecipProb}%`
        : `${win.peakPrecipProb}%`;

  factors.push({
    key: 'precipitation',
    label: 'Precipitation',
    valueDisplay: precipValueDisplay,
    penalty: precipPenalty,
    impact: penaltyImpact(precipPenalty),
    detail: precipDetail,
  });

  // -------------------------------------------------------------------------
  // 5. Air Quality (US AQI 0-50=0, 51-100=2-10, 101-150=12-28, 151-200=30-55, 200+=60-85)
  // -------------------------------------------------------------------------
  const aq = win.airQuality;
  const usAqi = aq?.usAqi ?? null;
  let aqiPenalty = 0;
  let aqiValueDisplay = '—';
  let aqiDetail = 'Air quality telemetry unavailable.';

  if (usAqi != null && Number.isFinite(usAqi)) {
    aqiPenalty = round1(computeAqiPenalty(usAqi));
    aqiValueDisplay = `AQI ${Math.round(usAqi)}`;

    if (usAqi <= 50) {
      aqiDetail = 'Clean air for deep aerobic ventilation.';
    } else if (usAqi <= 100) {
      aqiDetail = 'Moderate AQI — fine for most runners; sensitive airways take note.';
    } else if (usAqi <= 150) {
      aqiDetail = 'Unhealthy for sensitive groups — avoid intense outdoor intervals.';
    } else if (usAqi <= 200) {
      aqiDetail = 'Unhealthy air — high running ventilation increases lung exposure.';
    } else {
      aqiDetail = 'Very unhealthy / hazardous air — move workout indoors.';
    }

    const pollutantNotes: string[] = [];
    if (aq?.pm25 != null && aq.pm25 >= 25) {
      pollutantNotes.push(`elevated PM2.5 (${Math.round(aq.pm25)} µg/m³)`);
    }
    if (aq?.ozone != null && aq.ozone >= 100) {
      pollutantNotes.push(`elevated O₃ (${Math.round(aq.ozone)} µg/m³)`);
    }
    if (pollutantNotes.length > 0) {
      aqiDetail = `${aqiDetail} Note: ${pollutantNotes.join(' & ')}.`;
    }
  }

  factors.push({
    key: 'airQuality',
    label: 'Air Quality',
    valueDisplay: aqiValueDisplay,
    penalty: aqiPenalty,
    impact: penaltyImpact(aqiPenalty),
    detail: aqiDetail,
  });

  // -------------------------------------------------------------------------
  // 6. UV Exposure (scaled by session duration)
  // -------------------------------------------------------------------------
  const uvDurScale = clamp(session.durationMin / 60, 0.5, 2.0);
  let uvPenaltyRaw = 0;
  if (win.isDayAny && win.uvIndex >= 3) {
    if (win.uvIndex >= 11) {
      uvPenaltyRaw = (8 + Math.min(3, (win.uvIndex - 11) * 0.8)) * uvDurScale;
    } else if (win.uvIndex >= 8) {
      uvPenaltyRaw = (5 + ((win.uvIndex - 8) / 3) * 3) * uvDurScale;
    } else if (win.uvIndex >= 6) {
      uvPenaltyRaw = (3 + ((win.uvIndex - 6) / 2) * 2) * uvDurScale;
    } else {
      uvPenaltyRaw = (1 + ((win.uvIndex - 3) / 3) * 1.5) * uvDurScale;
    }
  }
  const uvPenalty = round1(clamp(uvPenaltyRaw, 0, 14));
  const uvDisplay = win.isDayAny ? `UV ${round1(win.uvIndex)}` : 'UV 0';
  const uvDetail =
    !win.isDayAny || win.uvIndex < 3
      ? 'Low solar UV exposure.'
      : win.uvIndex >= 8
        ? 'Very high UV — sunscreen, visor/cap, and sunglasses strongly advised.'
        : win.uvIndex >= 6
          ? 'High UV — apply sweat-resistant SPF and seek shaded routes.'
          : 'Moderate UV — sunscreen advised for runs over 45 minutes.';

  factors.push({
    key: 'uv',
    label: 'UV Index',
    valueDisplay: uvDisplay,
    penalty: uvPenalty,
    impact: penaltyImpact(uvPenalty),
    detail: uvDetail,
  });

  // -------------------------------------------------------------------------
  // 7. Cold Hands (optional user sensitivity factor when handsLevel > 0)
  // -------------------------------------------------------------------------
  let coldHandsPenalty = 0;
  if (profile.coldHands && handsLevel > 0) {
    const level = clamp(Math.round(handsLevel), 1, 4);
    const penalties = [0, 2, 4, 7, 10];
    const labels = ['', 'Light Gloves', 'Thermal Gloves', 'Mittens', 'Heavy Mittens'];
    coldHandsPenalty = penalties[level];
    factors.push({
      key: 'coldHands',
      label: 'Cold Hands',
      valueDisplay: labels[level],
      penalty: coldHandsPenalty,
      impact: penaltyImpact(coldHandsPenalty),
      detail: 'Extra extremity wind/cold penalty enabled for cold-sensitive hands.',
    });
  }

  // -------------------------------------------------------------------------
  // Aggregate Raw & Boldness-Adjusted Display Score
  // -------------------------------------------------------------------------
  const totalPenalty = factors.reduce((sum, f) => sum + f.penalty, 0);
  const rawScore = Math.round(clamp(100 - totalPenalty, 0, 100));
  const displayScore = applyBoldnessScaling(rawScore, profile.runnerBoldness);
  const tier = scoreLabelMeta(displayScore);

  // Determine dominant stress category
  const stressScores: Array<{ key: RunScoreResult['dominantStress']; val: number }> = [
    {
      key: 'heat',
      val: (thermalMetric === 'wbgt' ? thermalPenalty : 0) + dpPenalty,
    },
    {
      key: 'cold',
      val: (thermalMetric === 'feelsLike' ? thermalPenalty : 0) + coldHandsPenalty,
    },
    { key: 'wind', val: Math.max(0, windPenalty) },
    { key: 'precip', val: precipPenalty },
    { key: 'aqi', val: aqiPenalty },
  ];
  stressScores.sort((a, b) => b.val - a.val);
  const dominantStress: RunScoreResult['dominantStress'] =
    stressScores[0].val >= 5 ? stressScores[0].key : 'balanced';

  return {
    rawScore,
    displayScore,
    label: tier.label,
    subtitle: tier.subtitle,
    accentColor: tier.accentColor,
    dominantStress,
    thermalMetric,
    wbgt,
    feelsLikeC: round1(flC),
    windChillC: round1(wcC),
    dewPointC: round1(dpC),
    frostPointC: round1(fpC),
    idealTempC: meta.idealTempC,
    tempSwingC: win.tempSwingC,
    peakPrecipProb: win.peakPrecipProb,
    totalPrecipMm: win.totalPrecipMm,
    factors,
  };
}
