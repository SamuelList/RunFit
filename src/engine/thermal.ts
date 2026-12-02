/**
 * Thermal & Meteorological Primitives
 *
 * Canonical SI/metric inputs (°C, % RH, m/s wind at 10m).
 * Implements Alduchov-Eskridge dew/frost point, NWS/MSC 2001 wind chill,
 * NOAA Rothfusz heat index with NWS adjustments, BoM Steadman apparent temp,
 * smooth continuous feels-like temperature, and full WMO weather code decoding.
 */

import { cToF, clamp, fToC } from './units';

export type WeatherCategory =
  | 'clear'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'freezing'
  | 'snow'
  | 'storm';

export interface WeatherCodeInfo {
  label: string;
  category: WeatherCategory;
  isThunderstorm: boolean;
  isFreezingPrecip: boolean;
  isSnow: boolean;
  isPrecip: boolean;
}

const MAGNUS_WATER_A = 17.625;
const MAGNUS_WATER_B = 243.04;
const MAGNUS_ICE_A = 22.587;
const MAGNUS_ICE_B = 273.86;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Dew point temperature (°C) using Alduchov-Eskridge (1996) Magnus coefficients
 * (a = 17.625, b = 243.04).
 */
export function dewPointC(tempC: number, humidityPct: number): number {
  if (!Number.isFinite(tempC) || !Number.isFinite(humidityPct)) return tempC;
  const rh = clamp(humidityPct, 1, 100);
  const gamma = Math.log(rh / 100) + (MAGNUS_WATER_A * tempC) / (MAGNUS_WATER_B + tempC);
  const dp = (MAGNUS_WATER_B * gamma) / (MAGNUS_WATER_A - gamma);
  return Math.min(tempC, dp);
}

/**
 * Frost point temperature (°C) using Magnus saturation vapor pressure over ice
 * (Alduchov-Eskridge 1996: a_i = 22.587, b_i = 273.86) when vapor pressure is
 * below freezing saturation (< 6.11 hPa); equals dewPointC above 0°C so the
 * transition across 0°C is continuous.
 */
export function frostPointC(tempC: number, humidityPct: number): number {
  if (!Number.isFinite(tempC) || !Number.isFinite(humidityPct)) return tempC;
  const rh = clamp(humidityPct, 1, 100);
  const gamma = Math.log(rh / 100) + (MAGNUS_WATER_A * tempC) / (MAGNUS_WATER_B + tempC);
  if (gamma >= 0) {
    return dewPointC(tempC, rh);
  }
  return (MAGNUS_ICE_B * gamma) / (MAGNUS_ICE_A - gamma);
}

/**
 * NWS / Environment Canada (MSC) 2001 Wind Chill temperature (°C).
 * Defined for tempC <= 10°C and 10m wind >= 1.33 m/s (~4.8 km/h / 3 mph).
 */
export function windChillC(tempC: number, wind10mMs: number): number {
  if (!Number.isFinite(tempC) || !Number.isFinite(wind10mMs)) return tempC;
  if (tempC > 10 || wind10mMs < 1.33) {
    return tempC;
  }
  const vKmh = wind10mMs * 3.6;
  const vPow = Math.pow(vKmh, 0.16);
  const wc = 13.12 + 0.6215 * tempC - 11.37 * vPow + 0.3965 * tempC * vPow;
  return Math.min(tempC, wc);
}

/**
 * NOAA Rothfusz regression Heat Index (°C) with official NWS low-RH and high-RH
 * adjustments and smooth Steadman entry below 80°F.
 */
export function heatIndexC(tempC: number, humidityPct: number): number {
  if (!Number.isFinite(tempC) || !Number.isFinite(humidityPct)) return tempC;
  const T = cToF(tempC);
  const RH = clamp(humidityPct, 0, 100);

  if (T <= 68) {
    return tempC;
  }

  const hiSimple = 0.5 * (T + 61.0 + (T - 68.0) * 1.2 + RH * 0.094);

  if ((hiSimple + T) / 2 < 80) {
    // Smoothly enter Steadman simple heat index between 68°F and 76°F to prevent discontinuity
    const blend = smoothstep(68, 76, T);
    return fToC(T + blend * (hiSimple - T));
  }

  let hi =
    -42.379 +
    2.04901523 * T +
    10.14333127 * RH -
    0.22475541 * T * RH -
    0.00683783 * T * T -
    0.05481717 * RH * RH +
    0.00122874 * T * T * RH +
    0.00085282 * T * RH * RH -
    0.00000199 * T * T * RH * RH;

  // NWS low-humidity adjustment
  if (RH < 13 && T >= 80 && T <= 112) {
    hi -= ((13 - RH) / 4) * Math.sqrt((17 - Math.abs(T - 95)) / 17);
  }

  // NWS high-humidity adjustment
  if (RH > 85 && T >= 80 && T <= 87) {
    hi += ((RH - 85) / 10) * ((87 - T) / 5);
  }

  return fToC(hi);
}

/**
 * Australian BoM / Steadman shade Apparent Temperature (°C).
 */
export function steadmanApparentC(
  tempC: number,
  humidityPct: number,
  wind10mMs: number
): number {
  if (!Number.isFinite(tempC)) return tempC;
  const rh = clamp(Number.isFinite(humidityPct) ? humidityPct : 50, 0, 100);
  const v = Math.max(0, Number.isFinite(wind10mMs) ? wind10mMs : 0);
  const e = (rh / 100) * 6.105 * Math.exp((17.27 * tempC) / (237.7 + tempC));
  return tempC + 0.33 * e - 0.7 * v - 4.0;
}

/**
 * Smooth, strictly monotonic Feels-Like temperature (°C):
 * - <= 10°C: exact NWS/MSC wind chill
 * - >= 26.7°C (80°F): exact NOAA Rothfusz heat index
 * - 10°C..26.7°C: smooth C1 bridge through wind-capped Steadman apparent temp
 *   so there are zero jumps or inversions across weather regimes.
 */
export function computeFeelsLikeC(
  tempC: number,
  humidityPct: number,
  wind10mMs: number
): number {
  if (!Number.isFinite(tempC)) return tempC;
  const rh = clamp(Number.isFinite(humidityPct) ? humidityPct : 50, 0, 100);
  const v = Math.max(0, Number.isFinite(wind10mMs) ? wind10mMs : 0);

  if (tempC <= 10) {
    return windChillC(tempC, v);
  }

  if (tempC >= 26.7) {
    return heatIndexC(tempC, rh);
  }

  // Cap wind inside Steadman linear term to 5 m/s in the temperate bridge so high winds
  // do not create a non-monotonic drop just above the 10°C wind-chill boundary.
  const midSteadman = steadmanApparentC(tempC, rh, Math.min(v, 5));

  if (tempC < 15) {
    const wcOffsetAt10 = windChillC(10, v) - 10;
    const coldContinuation = tempC + wcOffsetAt10;
    const w = smoothstep(10, 15, tempC);
    return coldContinuation + w * (midSteadman - coldContinuation);
  }

  if (tempC > 22) {
    const hi = heatIndexC(tempC, rh);
    const w = smoothstep(22, 26.7, tempC);
    return midSteadman + w * (hi - midSteadman);
  }

  return midSteadman;
}

/**
 * Decode standard WMO weather interpretation codes (0–99) used by Open-Meteo.
 */
export function decodeWeatherCode(code: number, isDay = true): WeatherCodeInfo {
  const c = Math.round(code);

  switch (c) {
    case 0:
      return {
        label: isDay ? 'Clear Sky' : 'Clear Night',
        category: 'clear',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: false,
        isPrecip: false,
      };
    case 1:
      return {
        label: 'Mainly Clear',
        category: 'clear',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: false,
        isPrecip: false,
      };
    case 2:
      return {
        label: 'Partly Cloudy',
        category: 'cloudy',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: false,
        isPrecip: false,
      };
    case 3:
      return {
        label: 'Overcast',
        category: 'cloudy',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: false,
        isPrecip: false,
      };
    case 45:
      return {
        label: 'Fog',
        category: 'fog',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: false,
        isPrecip: false,
      };
    case 48:
      return {
        label: 'Freezing Fog',
        category: 'fog',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: false,
        isPrecip: false,
      };
    case 51:
      return {
        label: 'Light Drizzle',
        category: 'drizzle',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: false,
        isPrecip: true,
      };
    case 53:
      return {
        label: 'Moderate Drizzle',
        category: 'drizzle',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: false,
        isPrecip: true,
      };
    case 55:
      return {
        label: 'Dense Drizzle',
        category: 'drizzle',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: false,
        isPrecip: true,
      };
    case 56:
      return {
        label: 'Light Freezing Drizzle',
        category: 'freezing',
        isThunderstorm: false,
        isFreezingPrecip: true,
        isSnow: false,
        isPrecip: true,
      };
    case 57:
      return {
        label: 'Dense Freezing Drizzle',
        category: 'freezing',
        isThunderstorm: false,
        isFreezingPrecip: true,
        isSnow: false,
        isPrecip: true,
      };
    case 61:
      return {
        label: 'Light Rain',
        category: 'rain',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: false,
        isPrecip: true,
      };
    case 63:
      return {
        label: 'Moderate Rain',
        category: 'rain',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: false,
        isPrecip: true,
      };
    case 65:
      return {
        label: 'Heavy Rain',
        category: 'rain',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: false,
        isPrecip: true,
      };
    case 66:
      return {
        label: 'Light Freezing Rain',
        category: 'freezing',
        isThunderstorm: false,
        isFreezingPrecip: true,
        isSnow: false,
        isPrecip: true,
      };
    case 67:
      return {
        label: 'Heavy Freezing Rain',
        category: 'freezing',
        isThunderstorm: false,
        isFreezingPrecip: true,
        isSnow: false,
        isPrecip: true,
      };
    case 71:
      return {
        label: 'Light Snow',
        category: 'snow',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: true,
        isPrecip: true,
      };
    case 73:
      return {
        label: 'Moderate Snow',
        category: 'snow',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: true,
        isPrecip: true,
      };
    case 75:
      return {
        label: 'Heavy Snow',
        category: 'snow',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: true,
        isPrecip: true,
      };
    case 77:
      return {
        label: 'Snow Grains',
        category: 'snow',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: true,
        isPrecip: true,
      };
    case 80:
      return {
        label: 'Light Rain Showers',
        category: 'rain',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: false,
        isPrecip: true,
      };
    case 81:
      return {
        label: 'Moderate Rain Showers',
        category: 'rain',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: false,
        isPrecip: true,
      };
    case 82:
      return {
        label: 'Violent Rain Showers',
        category: 'rain',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: false,
        isPrecip: true,
      };
    case 85:
      return {
        label: 'Light Snow Showers',
        category: 'snow',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: true,
        isPrecip: true,
      };
    case 86:
      return {
        label: 'Heavy Snow Showers',
        category: 'snow',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: true,
        isPrecip: true,
      };
    case 95:
      return {
        label: 'Thunderstorm',
        category: 'storm',
        isThunderstorm: true,
        isFreezingPrecip: false,
        isSnow: false,
        isPrecip: true,
      };
    case 96:
      return {
        label: 'Thunderstorm & Hail',
        category: 'storm',
        isThunderstorm: true,
        isFreezingPrecip: false,
        isSnow: false,
        isPrecip: true,
      };
    case 99:
      return {
        label: 'Severe Thunderstorm & Hail',
        category: 'storm',
        isThunderstorm: true,
        isFreezingPrecip: false,
        isSnow: false,
        isPrecip: true,
      };
    default:
      return {
        label: 'Variable',
        category: 'cloudy',
        isThunderstorm: false,
        isFreezingPrecip: false,
        isSnow: false,
        isPrecip: false,
      };
  }
}
