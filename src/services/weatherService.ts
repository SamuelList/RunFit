import { computeSunEvents } from '../engine/solar';
import { findCurrentHourIndex, parseLocalIsoToEpochMs } from '../engine/timezone';
import type {
  AirQualityPoint,
  CanonicalWeather,
  CurrentWeather,
  DailySummary,
  DebugScenarioInput,
  HourlyWeatherPoint,
  Minutely15Point,
  OfficialAlert,
  Place,
} from '../engine/types';
import { clamp, round1 } from '../engine/units';

const FORECAST_TIMEOUT_MS = 10_000;
const AQ_TIMEOUT_MS = 6_000;
const NWS_TIMEOUT_MS = 3_500;

interface OpenMeteoForecastResponse {
  latitude: number;
  longitude: number;
  elevation?: number;
  utc_offset_seconds?: number;
  timezone?: string;
  current?: {
    time?: string;
    temperature_2m?: number;
    apparent_temperature?: number;
    relative_humidity_2m?: number;
    dew_point_2m?: number;
    precipitation?: number;
    rain?: number;
    showers?: number;
    snowfall?: number;
    weather_code?: number;
    cloud_cover?: number;
    surface_pressure?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
    wind_gusts_10m?: number;
    is_day?: number;
    shortwave_radiation?: number;
  };
  hourly?: {
    time?: string[];
    temperature_2m?: Array<number | null>;
    apparent_temperature?: Array<number | null>;
    relative_humidity_2m?: Array<number | null>;
    dew_point_2m?: Array<number | null>;
    precipitation_probability?: Array<number | null>;
    precipitation?: Array<number | null>;
    snowfall?: Array<number | null>;
    weather_code?: Array<number | null>;
    cloud_cover?: Array<number | null>;
    visibility?: Array<number | null>;
    uv_index?: Array<number | null>;
    wind_speed_10m?: Array<number | null>;
    wind_direction_10m?: Array<number | null>;
    wind_gusts_10m?: Array<number | null>;
    surface_pressure?: Array<number | null>;
    shortwave_radiation?: Array<number | null>;
    direct_radiation?: Array<number | null>;
    diffuse_radiation?: Array<number | null>;
    is_day?: Array<number | null>;
  };
  minutely_15?: {
    time?: string[];
    precipitation?: Array<number | null>;
    snowfall?: Array<number | null>;
    wind_speed_10m?: Array<number | null>;
    weather_code?: Array<number | null>;
  };
  daily?: {
    time?: string[];
    sunrise?: Array<string | null>;
    sunset?: Array<string | null>;
    temperature_2m_max?: Array<number | null>;
    temperature_2m_min?: Array<number | null>;
    uv_index_max?: Array<number | null>;
    precipitation_probability_max?: Array<number | null>;
  };
}

interface OpenMeteoAirQualityResponse {
  current?: {
    time?: string;
    us_aqi?: number | null;
    pm2_5?: number | null;
    pm10?: number | null;
    ozone?: number | null;
    grass_pollen?: number | null;
    birch_pollen?: number | null;
    ragweed_pollen?: number | null;
    alder_pollen?: number | null;
  };
  hourly?: {
    time?: string[];
    us_aqi?: Array<number | null>;
    pm2_5?: Array<number | null>;
    pm10?: Array<number | null>;
    ozone?: Array<number | null>;
    grass_pollen?: Array<number | null>;
    birch_pollen?: Array<number | null>;
    ragweed_pollen?: Array<number | null>;
    alder_pollen?: Array<number | null>;
  };
}

interface NwsAlertsResponse {
  features?: Array<{
    id?: string;
    properties?: {
      id?: string;
      event?: string;
      headline?: string;
      description?: string;
      instruction?: string | null;
      severity?: string;
      urgency?: string;
      effective?: string;
      expires?: string;
      senderName?: string;
    };
  }>;
}

const SEVERITY_RANK: Record<OfficialAlert['severity'], number> = {
  Extreme: 0,
  Severe: 1,
  Moderate: 2,
  Minor: 3,
  Unknown: 4,
};

function toNum(val: number | null | undefined, fallback = 0): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

function toNullableNum(val: number | null | undefined): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function computeDewPointC(tempC: number, humidityPct: number): number {
  const rh = clamp(humidityPct, 1, 100);
  const a = 17.625;
  const b = 243.04;
  const alpha = Math.log(rh / 100) + (a * tempC) / (b + tempC);
  return round1((b * alpha) / (a - alpha));
}

function computeSteadmanApparentC(
  tempC: number,
  humidityPct: number,
  windMs: number,
  shortwaveWm2 = 0,
  isDay = true
): number {
  const rh = clamp(humidityPct, 1, 100);
  const ws = Math.max(0, windMs);
  const vaporPressure = (rh / 100) * 6.105 * Math.exp((17.27 * tempC) / (237.7 + tempC));
  const netSolar = isDay ? Math.max(0, shortwaveWm2) * 0.25 : 0;
  return round1(tempC + 0.348 * vaporPressure - 0.7 * ws + (0.7 * netSolar) / (ws + 10) - 4.25);
}

function isWithinUSBounds(lat: number, lon: number): boolean {
  const inConus = lat >= 24 && lat <= 50 && lon >= -125 && lon <= -66;
  const inAlaska = lat >= 51 && lat <= 72 && lon >= -179 && lon <= -129;
  const inHawaii = lat >= 18 && lat <= 23 && lon >= -161 && lon <= -154;
  const inPuertoRico = lat >= 17.5 && lat <= 18.6 && lon >= -67.5 && lon <= -65;
  return inConus || inAlaska || inHawaii || inPuertoRico;
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs: number,
  headers?: Record<string, string>
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      ...(headers ? { headers } : {}),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${url}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeAlertSeverity(raw?: string): OfficialAlert['severity'] {
  if (raw === 'Extreme' || raw === 'Severe' || raw === 'Moderate' || raw === 'Minor') {
    return raw;
  }
  return 'Unknown';
}

function parseNwsAlerts(data: NwsAlertsResponse): OfficialAlert[] {
  if (!Array.isArray(data.features)) return [];
  const alerts: OfficialAlert[] = [];

  for (const feature of data.features) {
    const p = feature.properties;
    if (!p || !p.event) continue;
    alerts.push({
      id: p.id || feature.id || `${p.event}-${p.effective || alerts.length}`,
      event: p.event,
      headline: p.headline || p.event,
      description: p.description || '',
      ...(p.instruction ? { instruction: p.instruction } : {}),
      severity: normalizeAlertSeverity(p.severity),
      ...(p.urgency ? { urgency: p.urgency } : {}),
      ...(p.effective ? { effective: p.effective } : {}),
      ...(p.expires ? { expires: p.expires } : {}),
      ...(p.senderName ? { senderName: p.senderName } : {}),
    });
  }

  alerts.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
  return alerts;
}

function buildAirQualityMaps(aq: OpenMeteoAirQualityResponse | null): {
  currentAq: AirQualityPoint | null;
  hourlyAqByTime: Map<string, AirQualityPoint>;
} {
  const hourlyAqByTime = new Map<string, AirQualityPoint>();
  if (!aq) return { currentAq: null, hourlyAqByTime };

  let currentAq: AirQualityPoint | null = null;
  if (aq.current) {
    currentAq = {
      usAqi: toNullableNum(aq.current.us_aqi),
      pm25: toNullableNum(aq.current.pm2_5),
      pm10: toNullableNum(aq.current.pm10),
      ozone: toNullableNum(aq.current.ozone),
      grassPollen: toNullableNum(aq.current.grass_pollen),
      birchPollen: toNullableNum(aq.current.birch_pollen),
      ragweedPollen: toNullableNum(aq.current.ragweed_pollen),
      alderPollen: toNullableNum(aq.current.alder_pollen),
    };
  }

  const h = aq.hourly;
  if (h && Array.isArray(h.time)) {
    for (let i = 0; i < h.time.length; i += 1) {
      hourlyAqByTime.set(h.time[i], {
        usAqi: toNullableNum(h.us_aqi?.[i]),
        pm25: toNullableNum(h.pm2_5?.[i]),
        pm10: toNullableNum(h.pm10?.[i]),
        ozone: toNullableNum(h.ozone?.[i]),
        grassPollen: toNullableNum(h.grass_pollen?.[i]),
        birchPollen: toNullableNum(h.birch_pollen?.[i]),
        ragweedPollen: toNullableNum(h.ragweed_pollen?.[i]),
        alderPollen: toNullableNum(h.alder_pollen?.[i]),
      });
    }
  }

  return { currentAq, hourlyAqByTime };
}

export async function fetchCanonicalWeather(place: Place): Promise<CanonicalWeather> {
  const latStr = place.lat.toFixed(4);
  const lonStr = place.lon.toFixed(4);

  const forecastParams = new URLSearchParams({
    latitude: latStr,
    longitude: lonStr,
    temperature_unit: 'celsius',
    wind_speed_unit: 'ms',
    precipitation_unit: 'mm',
    timezone: 'auto',
    forecast_days: '3',
    forecast_minutely_15: '12',
    current: [
      'temperature_2m',
      'apparent_temperature',
      'relative_humidity_2m',
      'dew_point_2m',
      'precipitation',
      'rain',
      'showers',
      'snowfall',
      'weather_code',
      'cloud_cover',
      'surface_pressure',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_gusts_10m',
      'is_day',
      'shortwave_radiation',
    ].join(','),
    hourly: [
      'temperature_2m',
      'apparent_temperature',
      'relative_humidity_2m',
      'dew_point_2m',
      'precipitation_probability',
      'precipitation',
      'snowfall',
      'weather_code',
      'cloud_cover',
      'visibility',
      'uv_index',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_gusts_10m',
      'surface_pressure',
      'shortwave_radiation',
      'direct_radiation',
      'diffuse_radiation',
      'is_day',
    ].join(','),
    minutely_15: ['precipitation', 'snowfall', 'wind_speed_10m', 'weather_code'].join(','),
    daily: [
      'sunrise',
      'sunset',
      'temperature_2m_max',
      'temperature_2m_min',
      'uv_index_max',
      'precipitation_probability_max',
    ].join(','),
  });

  const aqParams = new URLSearchParams({
    latitude: latStr,
    longitude: lonStr,
    timezone: 'auto',
    forecast_days: '3',
    current: [
      'us_aqi',
      'pm2_5',
      'pm10',
      'ozone',
      'grass_pollen',
      'birch_pollen',
      'ragweed_pollen',
      'alder_pollen',
    ].join(','),
    hourly: [
      'us_aqi',
      'pm2_5',
      'pm10',
      'ozone',
      'grass_pollen',
      'birch_pollen',
      'ragweed_pollen',
      'alder_pollen',
    ].join(','),
  });

  const forecastUrl = `https://api.open-meteo.com/v1/forecast?${forecastParams.toString()}`;
  const aqUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?${aqParams.toString()}`;
  const shouldFetchNws = isWithinUSBounds(place.lat, place.lon);
  const nwsUrl = `https://api.weather.gov/alerts/active?point=${latStr},${lonStr}`;

  const [forecastSettled, aqSettled, nwsSettled] = await Promise.allSettled([
    fetchJsonWithTimeout<OpenMeteoForecastResponse>(forecastUrl, FORECAST_TIMEOUT_MS),
    fetchJsonWithTimeout<OpenMeteoAirQualityResponse>(aqUrl, AQ_TIMEOUT_MS),
    shouldFetchNws
      ? fetchJsonWithTimeout<NwsAlertsResponse>(nwsUrl, NWS_TIMEOUT_MS, {
          Accept: 'application/geo+json',
        })
      : Promise.resolve<NwsAlertsResponse | null>(null),
  ]);

  if (forecastSettled.status !== 'fulfilled' || !forecastSettled.value) {
    const err =
      forecastSettled.status === 'rejected'
        ? forecastSettled.reason
        : new Error('Forecast payload empty');
    throw new Error(
      `Failed to fetch weather forecast: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const nowMs = Date.now();
  const forecast = forecastSettled.value;
  const aqData = aqSettled.status === 'fulfilled' ? aqSettled.value : null;
  const nwsData = nwsSettled.status === 'fulfilled' ? nwsSettled.value : null;

  const utcOffsetSeconds = toNum(forecast.utc_offset_seconds, 0);
  const timezone = forecast.timezone || 'UTC';
  const elevationM = Number.isFinite(forecast.elevation)
    ? (forecast.elevation as number)
    : (place.elevationM ?? 0);

  const { currentAq, hourlyAqByTime } = buildAirQualityMaps(aqData);

  // Parse hourly data aligned strictly to the target city's current hour
  const rawHourly = forecast.hourly;
  const rawTimes = rawHourly?.time ?? [];
  const startIdx = findCurrentHourIndex(rawTimes, utcOffsetSeconds, nowMs);

  const hourly: HourlyWeatherPoint[] = [];
  for (let i = startIdx; i < rawTimes.length && hourly.length < 72; i += 1) {
    const timeStr = rawTimes[i];
    const parsed = parseLocalIsoToEpochMs(timeStr, utcOffsetSeconds);
    const tempC = toNum(rawHourly?.temperature_2m?.[i], 15);
    const humidity = clamp(toNum(rawHourly?.relative_humidity_2m?.[i], 50), 0, 100);
    const dewRaw = rawHourly?.dew_point_2m?.[i];
    const dewPointC =
      typeof dewRaw === 'number' && Number.isFinite(dewRaw)
        ? dewRaw
        : computeDewPointC(tempC, humidity);

    hourly.push({
      time: timeStr,
      epochMs: parsed.epochMs,
      localHour: parsed.hour,
      localDateKey: parsed.dateKey,
      tempC,
      apparentC: toNum(rawHourly?.apparent_temperature?.[i], tempC),
      dewPointC,
      humidity,
      windMs: Math.max(0, toNum(rawHourly?.wind_speed_10m?.[i], 0)),
      windGustsMs: Math.max(
        toNum(rawHourly?.wind_speed_10m?.[i], 0),
        toNum(rawHourly?.wind_gusts_10m?.[i], 0)
      ),
      windDirDeg: toNum(rawHourly?.wind_direction_10m?.[i], 0),
      precipProb: clamp(toNum(rawHourly?.precipitation_probability?.[i], 0), 0, 100),
      precipMm: Math.max(0, toNum(rawHourly?.precipitation?.[i], 0)),
      snowfallCm: Math.max(0, toNum(rawHourly?.snowfall?.[i], 0)),
      weatherCode: toNum(rawHourly?.weather_code?.[i], 0),
      cloudCover: clamp(toNum(rawHourly?.cloud_cover?.[i], 0), 0, 100),
      visibilityM: Math.max(0, toNum(rawHourly?.visibility?.[i], 16000)),
      uvIndex: Math.max(0, toNum(rawHourly?.uv_index?.[i], 0)),
      pressureHPa: toNum(rawHourly?.surface_pressure?.[i], 1013),
      shortwaveWm2: Math.max(0, toNum(rawHourly?.shortwave_radiation?.[i], 0)),
      directWm2: toNullableNum(rawHourly?.direct_radiation?.[i]),
      diffuseWm2: toNullableNum(rawHourly?.diffuse_radiation?.[i]),
      isDay: toNum(rawHourly?.is_day?.[i], 1) === 1,
      airQuality: hourlyAqByTime.get(timeStr) ?? null,
    });
  }

  // Parse current weather, backfilling hourly-only fields (uvIndex, visibility, precipProb, direct/diffuse)
  const rawCur = forecast.current;
  const firstHour = hourly[0];
  const curTimeStr = rawCur?.time || firstHour?.time || new Date(nowMs).toISOString();
  const parsedCur = parseLocalIsoToEpochMs(curTimeStr, utcOffsetSeconds);
  const curTempC = toNum(rawCur?.temperature_2m, firstHour?.tempC ?? 15);
  const curHumidity = clamp(
    toNum(rawCur?.relative_humidity_2m, firstHour?.humidity ?? 50),
    0,
    100
  );
  const curDewPointC =
    typeof rawCur?.dew_point_2m === 'number' && Number.isFinite(rawCur.dew_point_2m)
      ? rawCur.dew_point_2m
      : firstHour?.dewPointC ?? computeDewPointC(curTempC, curHumidity);

  const curWindMs = Math.max(0, toNum(rawCur?.wind_speed_10m, firstHour?.windMs ?? 0));
  const curGustMs = Math.max(
    curWindMs,
    toNum(rawCur?.wind_gusts_10m, firstHour?.windGustsMs ?? curWindMs)
  );

  const current: CurrentWeather = {
    time: curTimeStr,
    epochMs: parsedCur.epochMs,
    tempC: curTempC,
    apparentC: toNum(rawCur?.apparent_temperature, firstHour?.apparentC ?? curTempC),
    dewPointC: curDewPointC,
    humidity: curHumidity,
    windMs: curWindMs,
    windGustsMs: curGustMs,
    windDirDeg: toNum(rawCur?.wind_direction_10m, firstHour?.windDirDeg ?? 0),
    precipMm: Math.max(
      0,
      toNum(
        rawCur?.precipitation,
        toNum(rawCur?.rain, 0) + toNum(rawCur?.showers, 0) || (firstHour?.precipMm ?? 0)
      )
    ),
    precipProb: firstHour?.precipProb ?? 0,
    snowfallCm: Math.max(0, toNum(rawCur?.snowfall, firstHour?.snowfallCm ?? 0)),
    weatherCode: toNum(rawCur?.weather_code, firstHour?.weatherCode ?? 0),
    cloudCover: clamp(toNum(rawCur?.cloud_cover, firstHour?.cloudCover ?? 0), 0, 100),
    visibilityM: firstHour?.visibilityM ?? 16000,
    uvIndex: firstHour?.uvIndex ?? 0,
    pressureHPa: toNum(rawCur?.surface_pressure, firstHour?.pressureHPa ?? 1013),
    shortwaveWm2: Math.max(
      0,
      toNum(rawCur?.shortwave_radiation, firstHour?.shortwaveWm2 ?? 0)
    ),
    directWm2: firstHour?.directWm2 ?? null,
    diffuseWm2: firstHour?.diffuseWm2 ?? null,
    isDay: rawCur?.is_day !== undefined ? rawCur.is_day === 1 : (firstHour?.isDay ?? true),
    airQuality: currentAq ?? firstHour?.airQuality ?? null,
  };

  // Parse 15-minute near-term nowcast
  const minutely15: Minutely15Point[] = [];
  const rawMin = forecast.minutely_15;
  if (rawMin && Array.isArray(rawMin.time)) {
    for (let i = 0; i < rawMin.time.length; i += 1) {
      const t = rawMin.time[i];
      const parsed = parseLocalIsoToEpochMs(t, utcOffsetSeconds);
      if (parsed.epochMs < nowMs - 15 * 60 * 1000) continue;
      minutely15.push({
        time: t,
        epochMs: parsed.epochMs,
        precipMm: Math.max(0, toNum(rawMin.precipitation?.[i], 0)),
        snowfallCm: Math.max(0, toNum(rawMin.snowfall?.[i], 0)),
        windMs: Math.max(0, toNum(rawMin.wind_speed_10m?.[i], current.windMs)),
        weatherCode: toNum(rawMin.weather_code?.[i], current.weatherCode),
      });
      if (minutely15.length >= 12) break;
    }
  }

  // Parse daily summaries
  const daily: DailySummary[] = [];
  const rawDaily = forecast.daily;
  if (rawDaily && Array.isArray(rawDaily.time)) {
    for (let i = 0; i < rawDaily.time.length; i += 1) {
      daily.push({
        dateKey: rawDaily.time[i],
        sunriseIso: rawDaily.sunrise?.[i] ?? '',
        sunsetIso: rawDaily.sunset?.[i] ?? '',
        tempMaxC: toNum(rawDaily.temperature_2m_max?.[i], current.tempC),
        tempMinC: toNum(rawDaily.temperature_2m_min?.[i], current.tempC),
        uvMax: Math.max(0, toNum(rawDaily.uv_index_max?.[i], 0)),
        precipProbMax: clamp(toNum(rawDaily.precipitation_probability_max?.[i], 0), 0, 100),
      });
    }
  }

  const sunEvents = computeSunEvents({
    timestamp: nowMs,
    latitude: place.lat,
    longitude: place.lon,
    utcOffsetSeconds,
  });

  const alerts = nwsData ? parseNwsAlerts(nwsData) : [];

  return {
    fetchedAtMs: nowMs,
    lat: Number.isFinite(forecast.latitude) ? forecast.latitude : place.lat,
    lon: Number.isFinite(forecast.longitude) ? forecast.longitude : place.lon,
    elevationM,
    timezone,
    utcOffsetSeconds,
    current,
    hourly,
    minutely15,
    daily,
    sunEvents,
    alerts,
    sources: {
      forecast: 'Open-Meteo',
      airQuality: aqData ? 'Open-Meteo AQ' : null,
      alerts: shouldFetchNws && nwsSettled.status === 'fulfilled' ? 'NOAA NWS' : null,
    },
  };
}

function estimateDebugVisibilityM(input: DebugScenarioInput): number {
  const code = input.weatherCode;
  if (code === 45 || code === 48) return 600;
  if (input.snowfallCm >= 1.5 || code === 75 || code === 86) return 1500;
  if (input.snowfallCm > 0 || (code >= 71 && code <= 77)) return 3500;
  if (input.precipMm >= 5 || code === 65 || code >= 95) return 4000;
  if (input.precipMm > 0) return 8000;
  return 16000;
}

export function applyDebugScenarioToWeather(
  base: CanonicalWeather,
  input: DebugScenarioInput
): CanonicalWeather {
  const humidity = clamp(input.humidity, 1, 100);
  const windMs = Math.max(0, input.windMs);
  const windGustsMs = Math.max(windMs, input.windGustsMs);
  const shortwaveWm2 = input.isDay ? Math.max(0, input.shortwaveWm2) : 0;
  const uvIndex = input.isDay ? Math.max(0, input.uvIndex) : 0;
  const cloudCover = clamp(input.cloudCover, 0, 100);

  const dewPointC = computeDewPointC(input.tempC, humidity);
  const apparentC = computeSteadmanApparentC(
    input.tempC,
    humidity,
    windMs,
    shortwaveWm2,
    input.isDay
  );

  let directWm2 = 0;
  let diffuseWm2 = 0;
  if (input.isDay && shortwaveWm2 > 0) {
    const directFrac = clamp(1 - (cloudCover / 100) * 0.75, 0.15, 0.88);
    directWm2 = round1(shortwaveWm2 * directFrac);
    diffuseWm2 = round1(Math.max(0, shortwaveWm2 - directWm2));
  }

  const baseAq = base.current.airQuality;
  const debugAq: AirQualityPoint = {
    usAqi: Math.max(0, Math.round(input.usAqi)),
    pm25: baseAq?.pm25 ?? null,
    pm10: baseAq?.pm10 ?? null,
    ozone: baseAq?.ozone ?? null,
    grassPollen: baseAq?.grassPollen ?? null,
    birchPollen: baseAq?.birchPollen ?? null,
    ragweedPollen: baseAq?.ragweedPollen ?? null,
    alderPollen: baseAq?.alderPollen ?? null,
  };

  const visibilityM = estimateDebugVisibilityM(input);

  const nextCurrent: CurrentWeather = {
    ...base.current,
    tempC: input.tempC,
    apparentC,
    dewPointC,
    humidity,
    windMs,
    windGustsMs,
    windDirDeg: ((input.windDirDeg % 360) + 360) % 360,
    precipProb: clamp(input.precipProb, 0, 100),
    precipMm: Math.max(0, input.precipMm),
    snowfallCm: Math.max(0, input.snowfallCm),
    weatherCode: input.weatherCode,
    cloudCover,
    visibilityM,
    uvIndex,
    pressureHPa: input.pressureHPa,
    shortwaveWm2,
    directWm2,
    diffuseWm2,
    isDay: input.isDay,
    airQuality: debugAq,
  };

  const nextHourly: HourlyWeatherPoint[] = base.hourly.map((h, idx) => {
    if (idx !== 0) return h;
    return {
      ...h,
      tempC: nextCurrent.tempC,
      apparentC: nextCurrent.apparentC,
      dewPointC: nextCurrent.dewPointC,
      humidity: nextCurrent.humidity,
      windMs: nextCurrent.windMs,
      windGustsMs: nextCurrent.windGustsMs,
      windDirDeg: nextCurrent.windDirDeg,
      precipProb: nextCurrent.precipProb,
      precipMm: nextCurrent.precipMm,
      snowfallCm: nextCurrent.snowfallCm,
      weatherCode: nextCurrent.weatherCode,
      cloudCover: nextCurrent.cloudCover,
      visibilityM: nextCurrent.visibilityM,
      uvIndex: nextCurrent.uvIndex,
      pressureHPa: nextCurrent.pressureHPa,
      shortwaveWm2: nextCurrent.shortwaveWm2,
      directWm2: nextCurrent.directWm2,
      diffuseWm2: nextCurrent.diffuseWm2,
      isDay: nextCurrent.isDay,
      airQuality: debugAq,
    };
  });

  const nextMinutely15: Minutely15Point[] = base.minutely15.map((m, idx) => {
    if (idx >= 4) return m;
    return {
      ...m,
      precipMm: round1(nextCurrent.precipMm / 4),
      snowfallCm: round1(nextCurrent.snowfallCm / 4),
      windMs: nextCurrent.windMs,
      weatherCode: nextCurrent.weatherCode,
    };
  });

  return {
    ...base,
    current: nextCurrent,
    hourly: nextHourly,
    minutely15: nextMinutely15,
    isDebugScenario: true,
  };
}
