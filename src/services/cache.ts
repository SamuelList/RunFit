import type {
  CanonicalWeather,
  HeatAcclimation,
  KitPreference,
  Place,
  RunnerGender,
  RunnerProfile,
  SessionContext,
  SessionType,
  ThemePreference,
  TwilightTerms,
  UnitSystem,
} from '../engine/types';
import { clamp } from '../engine/units';

export const APP_VERSION = '2.0.0';

const STORAGE_KEYS = {
  profile: 'runfit_settings_v2',
  place: 'runfit_place_v2',
  weather: 'runfit_weather_cache_v2',
  checklist: 'runfit_checklist_v2',
  version: 'runfit_version',
  legacySettings: 'runGearSettings',
  legacyVersion: 'runGearVersion',
} as const;

const WEATHER_CACHE_MAX_AGE_MS = 6 * 60 * 60 * 1000; // 6 hours
const WEATHER_CACHE_MAX_COORD_DELTA_DEG = 0.15;

export const DEFAULT_PLACE: Place = {
  name: 'Kansas City, MO',
  admin1: 'Missouri',
  country: 'United States',
  lat: 39.0997,
  lon: -94.5786,
  source: 'default',
};

export const DEFAULT_PROFILE: RunnerProfile = {
  unitSystem: 'imperial',
  gender: 'Female',
  referencePaceSecPerKm: 280, // ~7:30/mi (4:40/km)
  heatAcclimation: 'partial',
  tempSensitivity: 0,
  runnerBoldness: 0,
  coldHands: false,
  runHoursStart: 5,
  runHoursEnd: 20,
  tomorrowRunHour: 6,
  tomorrowSessionType: 'easy',
  theme: 'system',
  twilightTerms: 'dawn-dusk',
  kitPreference: 'performance',
  showNightVisibilityCard: false,
};

export const DEFAULT_SESSION: SessionContext = {
  sessionType: 'easy',
  durationMin: 45,
};

function getStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Storage access may be blocked in restricted browser contexts
  }
  return null;
}

function readJson<T>(key: string): T | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota exceeded or private browsing — fail silently
  }
}

function normalizeUnitSystem(val: unknown): UnitSystem {
  if (val === 'metric' || val === 'C' || val === 'c') return 'metric';
  if (val === 'imperial' || val === 'F' || val === 'f') return 'imperial';
  return DEFAULT_PROFILE.unitSystem;
}

function normalizeGender(val: unknown): RunnerGender {
  if (val === 'Male' || val === 'male') return 'Male';
  if (val === 'Female' || val === 'female') return 'Female';
  return DEFAULT_PROFILE.gender;
}

function normalizeHeatAcclimation(val: unknown): HeatAcclimation {
  if (val === 'unacclimated' || val === 'partial' || val === 'acclimated') {
    return val;
  }
  return DEFAULT_PROFILE.heatAcclimation;
}

function normalizeTheme(val: unknown): ThemePreference {
  if (val === 'light' || val === 'dark' || val === 'system') return val;
  return DEFAULT_PROFILE.theme;
}

function normalizeTwilightTerms(val: unknown): TwilightTerms {
  if (val === 'dawn-dusk' || val === 'sunrise-sunset') return val;
  return DEFAULT_PROFILE.twilightTerms;
}

function normalizeKitPreference(val: unknown): KitPreference {
  if (val === 'comfort' || val === 'B') return 'comfort';
  if (val === 'performance' || val === 'A') return 'performance';
  return DEFAULT_PROFILE.kitPreference;
}

function normalizeSessionType(val: unknown): SessionType {
  if (
    val === 'recovery' ||
    val === 'easy' ||
    val === 'tempo' ||
    val === 'intervals' ||
    val === 'long' ||
    val === 'race'
  ) {
    return val;
  }
  if (val === 'workout') return 'tempo';
  if (val === 'longRun' || val === 'long_run') return 'long';
  return DEFAULT_PROFILE.tomorrowSessionType;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(clamp(num, min, max));
}

function sanitizePlace(raw: unknown): Place | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const lat = Number(obj.lat);
  const lon = Number(obj.lon);
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';

  if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;

  const rawSource = obj.source;
  const source: Place['source'] =
    rawSource === 'gps' || rawSource === 'search' || rawSource === 'ip' || rawSource === 'default'
      ? rawSource
      : 'search';

  const elevationNum = obj.elevationM !== undefined ? Number(obj.elevationM) : NaN;

  return {
    name,
    ...(typeof obj.admin1 === 'string' && obj.admin1.trim() ? { admin1: obj.admin1.trim() } : {}),
    ...(typeof obj.country === 'string' && obj.country.trim() ? { country: obj.country.trim() } : {}),
    lat,
    lon,
    ...(Number.isFinite(elevationNum) ? { elevationM: elevationNum } : {}),
    source,
    ...(typeof obj.isApproximate === 'boolean' ? { isApproximate: obj.isApproximate } : {}),
  };
}

function sanitizeV2Profile(raw: Record<string, unknown>): RunnerProfile {
  return {
    unitSystem: normalizeUnitSystem(raw.unitSystem),
    gender: normalizeGender(raw.gender),
    referencePaceSecPerKm: clampInt(
      raw.referencePaceSecPerKm,
      150,
      900,
      DEFAULT_PROFILE.referencePaceSecPerKm
    ),
    heatAcclimation: normalizeHeatAcclimation(raw.heatAcclimation),
    tempSensitivity: clampInt(raw.tempSensitivity, -2, 2, DEFAULT_PROFILE.tempSensitivity),
    runnerBoldness: clampInt(raw.runnerBoldness, -2, 2, DEFAULT_PROFILE.runnerBoldness),
    coldHands:
      typeof raw.coldHands === 'boolean' ? raw.coldHands : DEFAULT_PROFILE.coldHands,
    runHoursStart: clampInt(raw.runHoursStart, 0, 23, DEFAULT_PROFILE.runHoursStart),
    runHoursEnd: clampInt(raw.runHoursEnd, 0, 23, DEFAULT_PROFILE.runHoursEnd),
    tomorrowRunHour: clampInt(raw.tomorrowRunHour, 0, 23, DEFAULT_PROFILE.tomorrowRunHour),
    tomorrowSessionType: normalizeSessionType(raw.tomorrowSessionType),
    theme: normalizeTheme(raw.theme),
    twilightTerms: normalizeTwilightTerms(raw.twilightTerms),
    kitPreference: normalizeKitPreference(raw.kitPreference),
    showNightVisibilityCard:
      typeof raw.showNightVisibilityCard === 'boolean'
        ? raw.showNightVisibilityCard
        : DEFAULT_PROFILE.showNightVisibilityCard,
  };
}

function migrateLegacyProfile(legacy: Record<string, unknown>): RunnerProfile {
  return {
    ...DEFAULT_PROFILE,
    unitSystem: normalizeUnitSystem(legacy.unit ?? legacy.unitSystem),
    gender: normalizeGender(legacy.gender),
    coldHands:
      typeof legacy.coldHands === 'boolean' ? legacy.coldHands : DEFAULT_PROFILE.coldHands,
    theme: normalizeTheme(legacy.theme),
    twilightTerms: normalizeTwilightTerms(legacy.twilightTerms),
    tempSensitivity: clampInt(legacy.tempSensitivity, -2, 2, DEFAULT_PROFILE.tempSensitivity),
    runnerBoldness: clampInt(legacy.runnerBoldness, -2, 2, DEFAULT_PROFILE.runnerBoldness),
    runHoursStart: clampInt(legacy.runHoursStart, 0, 23, DEFAULT_PROFILE.runHoursStart),
    runHoursEnd: clampInt(legacy.runHoursEnd, 0, 23, DEFAULT_PROFILE.runHoursEnd),
    tomorrowRunHour: clampInt(legacy.tomorrowRunHour, 0, 23, DEFAULT_PROFILE.tomorrowRunHour),
    tomorrowSessionType: normalizeSessionType(
      legacy.tomorrowRunType ?? legacy.tomorrowSessionType
    ),
    kitPreference: normalizeKitPreference(legacy.activeOption ?? legacy.kitPreference),
    // Always keep Night Visibility Card OFF on first migration per v2 design
    showNightVisibilityCard: false,
  };
}

export function loadProfile(): RunnerProfile {
  const v2 = readJson<Record<string, unknown>>(STORAGE_KEYS.profile);
  if (v2 && typeof v2 === 'object') {
    return sanitizeV2Profile(v2);
  }

  // Seamless migration from v1.2.1 `runGearSettings`
  const legacy = readJson<Record<string, unknown>>(STORAGE_KEYS.legacySettings);
  if (legacy && typeof legacy === 'object') {
    const migrated = migrateLegacyProfile(legacy);
    saveProfile(migrated);

    // Also opportunistically migrate saved place if not already migrated
    const existingPlace = readJson<Record<string, unknown>>(STORAGE_KEYS.place);
    if (!existingPlace && legacy.place) {
      const migratedPlace = sanitizePlace(legacy.place);
      if (migratedPlace) {
        savePlace(migratedPlace);
      }
    }

    return migrated;
  }

  return { ...DEFAULT_PROFILE };
}

export function saveProfile(profile: RunnerProfile): void {
  writeJson(STORAGE_KEYS.profile, profile);
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(STORAGE_KEYS.version, APP_VERSION);
    } catch {
      // ignore
    }
  }
}

export function loadPlace(): Place {
  const v2 = readJson<unknown>(STORAGE_KEYS.place);
  const validV2 = sanitizePlace(v2);
  if (validV2) return validV2;

  const legacy = readJson<Record<string, unknown>>(STORAGE_KEYS.legacySettings);
  if (legacy && typeof legacy === 'object' && legacy.place) {
    const migrated = sanitizePlace(legacy.place);
    if (migrated) {
      savePlace(migrated);
      return migrated;
    }
  }

  return { ...DEFAULT_PLACE };
}

export function savePlace(place: Place): void {
  const sanitized = sanitizePlace(place);
  if (!sanitized) return;
  writeJson(STORAGE_KEYS.place, sanitized);
}

export function loadCachedWeather(lat?: number, lon?: number): CanonicalWeather | null {
  const cached = readJson<CanonicalWeather>(STORAGE_KEYS.weather);
  if (!cached || typeof cached !== 'object') return null;

  if (
    !Number.isFinite(cached.fetchedAtMs) ||
    !Number.isFinite(cached.lat) ||
    !Number.isFinite(cached.lon) ||
    !cached.current ||
    !Array.isArray(cached.hourly) ||
    cached.hourly.length === 0
  ) {
    return null;
  }

  const ageMs = Date.now() - cached.fetchedAtMs;
  if (ageMs < -5 * 60 * 1000 || ageMs > WEATHER_CACHE_MAX_AGE_MS) {
    return null;
  }

  if (lat !== undefined && lon !== undefined && Number.isFinite(lat) && Number.isFinite(lon)) {
    const dLat = Math.abs(cached.lat - lat);
    const dLon = Math.abs(cached.lon - lon);
    if (dLat > WEATHER_CACHE_MAX_COORD_DELTA_DEG || dLon > WEATHER_CACHE_MAX_COORD_DELTA_DEG) {
      return null;
    }
  }

  return cached;
}

export function saveCachedWeather(wx: CanonicalWeather): void {
  if (!wx || wx.isDebugScenario) return;
  writeJson(STORAGE_KEYS.weather, wx);
}

export function loadChecklist(): Record<string, boolean> {
  const raw = readJson<Record<string, unknown>>(STORAGE_KEYS.checklist);
  if (!raw || typeof raw !== 'object') return {};

  const cleaned: Record<string, boolean> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (typeof val === 'boolean') {
      cleaned[key] = val;
    }
  }
  return cleaned;
}

export function saveChecklist(items: Record<string, boolean>): void {
  writeJson(STORAGE_KEYS.checklist, items);
}

export function clearAllRunFitStorage(): void {
  const storage = getStorage();
  if (!storage) return;
  for (const key of Object.values(STORAGE_KEYS)) {
    try {
      storage.removeItem(key);
    } catch {
      // ignore
    }
  }
}
