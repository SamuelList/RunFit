import { GEAR_CATALOG, GEAR_CATEGORIES, GEAR_CATEGORY_LABELS } from './gearCatalog';
import { findOwnedCustomReplacement } from './aiPrompt';
import type {
  CurrentWeather,
  GearCategory,
  GearInventory,
  HeatAcclimation,
  HourlyWeatherPoint,
  KitRecommendation,
  RecommendedGearItem,
  RunnerProfile,
  SessionContext,
  SessionType,
  UnitSystem,
} from './types';
import {
  clamp,
  cToF,
  formatDuration,
  formatTempDelta,
  formatTempWithUnit,
  formatWind,
  fToC,
  round1,
} from './units';

const SESSION_HEAT_BOOST_C: Record<SessionType, number> = {
  race: 6.5,
  intervals: 5.5,
  tempo: 4.5,
  long: 1.5,
  easy: 0,
  recovery: -1.5,
};

const CATEGORY_ORDER: Record<GearCategory, number> = Object.fromEntries(
  GEAR_CATEGORIES.map((c, idx) => [c.key, idx])
) as Record<GearCategory, number>;

const ITEM_ORDER: string[] = [
  // Tops
  'sports_bra',
  'thermal_base',
  'long_sleeve',
  'short_sleeve',
  'tank_top',
  'singlet',
  // Bottoms
  'thermal_tights',
  'tights',
  'half_tights',
  'shorts',
  'split_shorts',
  // Outerwear
  'insulated_jacket',
  'light_jacket',
  'rain_shell',
  'windbreaker',
  'vest',
  // Head & Hands
  'balaclava',
  'beanie',
  'brim_cap',
  'cap',
  'headband',
  'neck_gaiter',
  'sunglasses',
  'arm_sleeves',
  'mittens_liner',
  'mittens',
  'medium_gloves',
  'light_gloves',
  // Footwear & Visibility
  'traction_spikes',
  'trail_shoes',
  'double_socks',
  'heavy_socks',
  'light_socks',
  'headlamp',
  'reflective_vest',
  // Hydration & Care
  'hydration',
  'electrolytes',
  'energy_nutrition',
  'cooling_bandana',
  'sunscreen',
  'anti_chafe',
];

const ITEM_ORDER_MAP: Record<string, number> = Object.fromEntries(
  ITEM_ORDER.map((k, idx) => [k, idx])
);

const RAIN_WMO_CODES = new Set([51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99]);
const FREEZING_RAIN_WMO_CODES = new Set([56, 57, 66, 67]);
const SNOW_WMO_CODES = new Set([71, 73, 75, 77, 85, 86]);

const FULL_SLEEVE_KEYS = [
  'long_sleeve',
  'thermal_base',
  'light_jacket',
  'insulated_jacket',
  'rain_shell',
  'windbreaker',
] as const;

const HANDS_KEYS: Record<1 | 2 | 3 | 4, string> = {
  1: 'light_gloves',
  2: 'medium_gloves',
  3: 'mittens',
  4: 'mittens_liner',
};

const HANDS_KEY_TO_LEVEL: Record<string, 1 | 2 | 3 | 4> = {
  light_gloves: 1,
  medium_gloves: 2,
  mittens: 3,
  mittens_liner: 4,
};

const HANDS_LABELS: Record<number, string> = {
  0: 'Bare hands',
  1: 'Light gloves',
  2: 'Insulated gloves',
  3: 'Mittens',
  4: 'Mittens + liners',
};

export function isCatalogItemAvailable(
  inventory: GearInventory | undefined,
  catalogKey: string
): boolean {
  if (!inventory) return true;
  if (inventory.ownedCatalog[catalogKey] === true) return true;
  return Boolean(findOwnedCustomReplacement(inventory, catalogKey));
}

/**
 * Strictly monotonic hand-protection tier (0..4).
 * Cold-hands thresholds are strictly warmer than standard at every tier.
 */
export function computeHandsLevel(handTempC: number, coldHands: boolean): 0 | 1 | 2 | 3 | 4 {
  if (coldHands) {
    if (handTempC < -7) return 4;
    if (handTempC < 0) return 3;
    if (handTempC < 8) return 2;
    if (handTempC < 14) return 1;
    return 0;
  }
  if (handTempC < -10) return 4;
  if (handTempC < -3) return 3;
  if (handTempC < 4) return 2;
  if (handTempC < 10) return 1;
  return 0;
}

export function handsLabelForLevel(level: number): string {
  return HANDS_LABELS[clamp(Math.round(level), 0, 4)] ?? 'Bare hands';
}

function estimateFallbackWbgtF(weather: CurrentWeather | HourlyWeatherPoint): number {
  const t = weather.tempC;
  const rh = clamp(weather.humidity, 5, 100);
  const vaporPressure = (rh / 100) * 6.105 * Math.exp((17.27 * t) / (237.7 + t));
  const shadeWbgtC = 0.567 * t + 0.393 * vaporPressure + 3.94;
  const solarBoostC = weather.isDay ? clamp(weather.shortwaveWm2 / 260, 0, 3.2) : 0;
  return cToF(shadeWbgtC + solarBoostC);
}

function formatWbgtBadge(wbgtF: number, unitSystem: UnitSystem): string {
  if (unitSystem === 'imperial') {
    return `WBGT ${Math.round(wbgtF)}°F`;
  }
  return `WBGT ${Math.round(fToC(wbgtF))}°C`;
}

function acclimationWbgtShiftF(acclimation: HeatAcclimation): number {
  if (acclimation === 'unacclimated') return -2;
  if (acclimation === 'acclimated') return 2;
  return 0;
}

/**
 * Clean single-pass clothing effective temperature in °C.
 * Uses apparentC (which already reflects wind & humidity) + solar warmth +
 * personal tempSensitivity + session metabolic heat boost. Never double-counts wind/humidity.
 */
export function computeClothingEffectiveTempC(params: {
  weather: CurrentWeather | HourlyWeatherPoint;
  session: SessionContext;
  tempSensitivity: number;
}): { effectiveTempC: number; handTempC: number; solarWarmthC: number } {
  const { weather, session, tempSensitivity } = params;
  const baseApparentC = Number.isFinite(weather.apparentC) ? weather.apparentC : weather.tempC;

  let solarWarmthC = 0;
  if (weather.isDay) {
    if (weather.shortwaveWm2 > 0) {
      solarWarmthC = clamp((weather.shortwaveWm2 - 100) / 250, 0, 3.0);
    } else if (weather.uvIndex >= 3) {
      solarWarmthC = clamp(weather.uvIndex * 0.25, 0, 2.0);
    }
  }

  const sensitivityOffsetC = clamp(tempSensitivity, -2, 2) * 2.8;
  const sessionBoostC = SESSION_HEAT_BOOST_C[session.sessionType] ?? 0;

  const effectiveTempC = round1(baseApparentC + solarWarmthC + sensitivityOffsetC + sessionBoostC);
  // Hands warm up roughly half as much as the core from running intensity
  const handTempC = round1(baseApparentC + solarWarmthC + sensitivityOffsetC + sessionBoostC * 0.45);

  return { effectiveTempC, handTempC, solarWarmthC };
}

interface DraftGear {
  reason?: string;
  badgeTone?: RecommendedGearItem['badgeTone'];
  optional?: boolean;
  substitutedFrom?: string;
}

interface SubstitutionContext {
  kitTempC: number;
  isWindy: boolean;
  windBadge: string;
}

function getFallbackCandidates(key: string, ctx: SubstitutionContext): string[] {
  const { kitTempC, isWindy } = ctx;
  switch (key) {
    // Outerwear — including the explicit running vest substitution case (4–10°C / 0–6°C)
    case 'vest':
      if (kitTempC < 6 || isWindy) {
        return ['windbreaker', 'light_jacket'];
      }
      if (kitTempC < 8) {
        return ['windbreaker'];
      }
      return []; // Calm & mild (8–10°C): omit vest slot rather than forcing bulky jacket
    case 'insulated_jacket':
      return ['light_jacket', 'windbreaker', 'vest', 'rain_shell'];
    case 'light_jacket':
      return kitTempC < 3 ? ['windbreaker', 'vest', 'rain_shell'] : ['windbreaker', 'vest'];
    case 'windbreaker':
      return kitTempC < 10
        ? ['light_jacket', 'vest', 'rain_shell']
        : kitTempC < 12
          ? ['vest', 'rain_shell']
          : ['rain_shell'];
    case 'rain_shell':
      return ['windbreaker', 'light_jacket'];

    // Tops
    case 'singlet':
      return ['tank_top', 'short_sleeve'];
    case 'tank_top':
      return ['singlet', 'short_sleeve'];
    case 'short_sleeve':
      return kitTempC >= 16
        ? ['tank_top', 'singlet', 'long_sleeve']
        : ['long_sleeve', 'tank_top', 'singlet'];
    case 'long_sleeve':
      return kitTempC < 5 ? ['thermal_base', 'short_sleeve'] : ['short_sleeve', 'thermal_base'];
    case 'thermal_base':
      return ['long_sleeve', 'short_sleeve'];

    // Bottoms
    case 'split_shorts':
      return ['shorts', 'half_tights'];
    case 'shorts':
      return ['split_shorts', 'half_tights', 'tights'];
    case 'half_tights':
      return kitTempC >= 8
        ? ['shorts', 'split_shorts', 'tights']
        : ['tights', 'shorts', 'thermal_tights'];
    case 'tights':
      return kitTempC < 2
        ? ['thermal_tights', 'half_tights', 'shorts']
        : ['half_tights', 'thermal_tights', 'shorts'];
    case 'thermal_tights':
      return ['tights', 'half_tights', 'shorts'];

    // Headwear & Hands
    case 'balaclava':
      return ['beanie', 'headband', 'neck_gaiter'];
    case 'beanie':
      return ['headband', 'balaclava'];
    case 'headband':
      return kitTempC < 4 ? ['beanie'] : [];
    case 'brim_cap':
      return ['cap'];
    case 'cap':
      return ['brim_cap'];
    case 'mittens_liner':
      return ['mittens', 'medium_gloves', 'light_gloves'];
    case 'mittens':
      return ['medium_gloves', 'light_gloves'];
    case 'medium_gloves':
      return kitTempC < 2 ? ['mittens', 'light_gloves'] : ['light_gloves', 'mittens'];
    case 'light_gloves':
      return kitTempC < 6 ? ['medium_gloves'] : [];

    // Socks & Traction
    case 'double_socks':
      return ['heavy_socks', 'light_socks'];
    case 'heavy_socks':
      return kitTempC < 0 ? ['double_socks', 'light_socks'] : ['light_socks', 'double_socks'];
    case 'light_socks':
      return ['heavy_socks'];
    case 'traction_spikes':
      return ['trail_shoes'];

    // Single-purpose / optional accessories: omit cleanly when unowned
    default:
      return [];
  }
}

class KitBuilder {
  private items = new Map<string, DraftGear>();

  add(
    key: string,
    reason?: string,
    badgeTone: RecommendedGearItem['badgeTone'] = 'neutral',
    optional = false,
    substitutedFrom?: string
  ): void {
    if (!GEAR_CATALOG[key]) return;
    this.items.set(key, {
      reason,
      badgeTone,
      optional,
      ...(substitutedFrom ? { substitutedFrom } : {}),
    });
  }

  has(key: string): boolean {
    return this.items.has(key);
  }

  delete(key: string): void {
    this.items.delete(key);
  }

  enforceInvariants(): void {
    // 1. Cap / Headwear conflicts
    if (this.has('brim_cap')) {
      this.delete('cap');
    }
    if (this.has('balaclava')) {
      this.delete('headband');
      this.delete('neck_gaiter');
    }
    if (this.has('beanie')) {
      this.delete('headband');
    }

    // 2. Outerwear conflicts
    if (this.has('rain_shell')) {
      this.delete('windbreaker');
      this.delete('light_jacket');
      this.delete('insulated_jacket');
    }
    if (this.has('insulated_jacket')) {
      this.delete('light_jacket');
      this.delete('windbreaker');
      this.delete('vest');
    }
    if (this.has('light_jacket')) {
      this.delete('windbreaker');
    }

    // 3. Bottoms conflicts
    if (this.has('thermal_tights')) {
      this.delete('tights');
    }

    // 4. Strictly forbid silly arm-sleeve layering with any full-sleeve top or jacket
    if (FULL_SLEEVE_KEYS.some((k) => this.has(k))) {
      this.delete('arm_sleeves');
    }
  }

  /**
   * Filter out any unowned gear and substitute the next best owned item when available.
   * Guarantees zero unowned catalog keys remain in the kit.
   */
  applyOwnership(inventory: GearInventory | undefined, ctx: SubstitutionContext): void {
    if (!inventory) return;

    // First enforce baseline conflicts so we only substitute active slots
    this.enforceInvariants();

    const snapshot = Array.from(this.items.entries());
    for (const [key, meta] of snapshot) {
      if (isCatalogItemAvailable(inventory, key)) continue;

      this.items.delete(key);

      // Special cold-core fallback: if unowned vest/insulated_jacket has no owned outer sub and
      // runner is wearing long_sleeve in chilly air (< 5°C), upgrade base to thermal_base if owned.
      const candidates = getFallbackCandidates(key, ctx);
      let substitutedKey: string | null = null;

      for (const candidate of candidates) {
        if (isCatalogItemAvailable(inventory, candidate)) {
          substitutedKey = candidate;
          break;
        }
      }

      if (substitutedKey) {
        if (!this.items.has(substitutedKey)) {
          const reason =
            key === 'rain_shell' && substitutedKey === 'windbreaker'
              ? 'Light rain cover'
              : key === 'vest' && substitutedKey === 'windbreaker'
                ? ctx.isWindy
                  ? ctx.windBadge
                  : 'Core wind layer'
                : meta.reason;
          this.add(substitutedKey, reason, meta.badgeTone, Boolean(meta.optional), key);
        }

        // Helpful companion upgrades for specific cold substitutions
        if (key === 'balaclava' && substitutedKey === 'beanie') {
          if (!this.items.has('neck_gaiter') && isCatalogItemAvailable(inventory, 'neck_gaiter')) {
            this.add('neck_gaiter', 'Face warmth', 'cold', false, key);
          }
        }
        if (
          key === 'long_sleeve' &&
          substitutedKey === 'short_sleeve' &&
          ctx.kitTempC < 13 &&
          !FULL_SLEEVE_KEYS.some((k) => this.items.has(k)) &&
          isCatalogItemAvailable(inventory, 'arm_sleeves')
        ) {
          this.add('arm_sleeves', 'Cool arms', 'cold', false, key);
        }
      } else if (
        (key === 'vest' || key === 'insulated_jacket' || key === 'light_jacket') &&
        ctx.kitTempC < 5 &&
        this.items.has('long_sleeve') &&
        isCatalogItemAvailable(inventory, 'thermal_base')
      ) {
        // No outer shell owned: step up base layer warmth if runner owns a thermal base
        this.items.delete('long_sleeve');
        this.add('thermal_base', 'Extra core warmth', 'cold', false, key);
      }
    }

    // Re-enforce layering invariants after substitutions
    this.enforceInvariants();

    // Hard final guard: mathematically forbid any unowned catalog item from leaking through
    for (const key of Array.from(this.items.keys())) {
      if (!isCatalogItemAvailable(inventory, key)) {
        this.items.delete(key);
      }
    }
  }

  toSortedList(inventory?: GearInventory, ctx?: SubstitutionContext): RecommendedGearItem[] {
    if (inventory && ctx) {
      this.applyOwnership(inventory, ctx);
    } else {
      this.enforceInvariants();
    }

    const list: RecommendedGearItem[] = [];
    for (const [key, meta] of this.items.entries()) {
      const entry = GEAR_CATALOG[key];
      if (!entry) continue;

      const customReplacement = findOwnedCustomReplacement(inventory, key);
      if (customReplacement) {
        list.push({
          key: customReplacement.id,
          label: customReplacement.name,
          category: customReplacement.category,
          categoryLabel: GEAR_CATEGORY_LABELS[customReplacement.category] || entry.categoryLabel,
          reason: meta.reason,
          badgeTone: meta.badgeTone,
          ...(meta.optional ? { optional: true } : {}),
          isCustom: true,
          customId: customReplacement.id,
          replacesKey: key,
          ...(meta.substitutedFrom ? { substitutedFrom: meta.substitutedFrom } : {}),
        });
      } else {
        list.push({
          key,
          label: entry.name,
          category: entry.category,
          categoryLabel: entry.categoryLabel,
          reason: meta.reason,
          badgeTone: meta.badgeTone,
          ...(meta.optional ? { optional: true } : {}),
          ...(meta.substitutedFrom ? { substitutedFrom: meta.substitutedFrom } : {}),
        });
      }
    }

    list.sort((a, b) => {
      const catDiff = (CATEGORY_ORDER[a.category] ?? 99) - (CATEGORY_ORDER[b.category] ?? 99);
      if (catDiff !== 0) return catDiff;
      const orderA = ITEM_ORDER_MAP[a.replacesKey || a.key] ?? 999;
      const orderB = ITEM_ORDER_MAP[b.replacesKey || b.key] ?? 999;
      return orderA - orderB;
    });

    return list;
  }
}

interface LookaheadMetrics {
  tempSwingC: number;
  tempRiseC: number;
  tempDropC: number;
  minTempC: number;
  maxTempC: number;
  maxWindMs: number;
  maxGustMs: number;
  maxPrecipProb: number;
  maxPrecipMm: number;
  maxSnowfallCm: number;
  maxUvIndex: number;
  isRainingNow: boolean;
  rainStartsLater: boolean;
  hasRain: boolean;
  hasSnow: boolean;
  hasFreezingPrecip: boolean;
  isDarkDuringRun: boolean;
  hasDaylightDuringRun: boolean;
}

function analyzeLookahead(
  weather: CurrentWeather | HourlyWeatherPoint,
  futureHours: HourlyWeatherPoint[] | undefined,
  durationMin: number,
  isDarkOrTwilight?: boolean
): LookaheadMetrics {
  const safeDuration = clamp(durationMin || 50, 15, 360);
  const hoursNeeded = Math.max(1, Math.ceil(safeDuration / 60));

  let windowHours: HourlyWeatherPoint[] = [];
  if (Array.isArray(futureHours) && futureHours.length > 0) {
    const startMs = weather.epochMs;
    const endMs = startMs + safeDuration * 60 * 1000;
    const epochMatched = futureHours.filter(
      (h) => Number.isFinite(h.epochMs) && h.epochMs >= startMs - 30 * 60 * 1000 && h.epochMs <= endMs + 30 * 60 * 1000
    );
    windowHours = epochMatched.length > 0 ? epochMatched : futureHours.slice(0, hoursNeeded + 1);
  }

  const samples: Array<CurrentWeather | HourlyWeatherPoint> = [weather, ...windowHours];

  let minTempC = weather.tempC;
  let maxTempC = weather.tempC;
  let maxWindMs = weather.windMs;
  let maxGustMs = weather.windGustsMs;
  let maxPrecipProb = weather.precipProb;
  let maxPrecipMm = weather.precipMm;
  let maxSnowfallCm = weather.snowfallCm;
  let maxUvIndex = weather.uvIndex;

  const isRainSample = (s: CurrentWeather | HourlyWeatherPoint) =>
    s.precipMm >= 0.3 || RAIN_WMO_CODES.has(s.weatherCode);

  const isSnowSample = (s: CurrentWeather | HourlyWeatherPoint) =>
    s.snowfallCm > 0 || SNOW_WMO_CODES.has(s.weatherCode);

  const isFreezingPrecipSample = (s: CurrentWeather | HourlyWeatherPoint) => {
    if (FREEZING_RAIN_WMO_CODES.has(s.weatherCode)) return true;
    // Wet precipitation at/below 1°C without pure snow signals black-ice / freezing wet road risk
    return !isSnowSample(s) && s.tempC <= 1 && s.precipMm > 0;
  };

  const isRainingNow = isRainSample(weather) && !isSnowSample(weather);
  let rainStartsLater = false;
  let hasSnow = isSnowSample(weather);
  let hasFreezingPrecip = isFreezingPrecipSample(weather);
  let isDarkDuringRun = Boolean(isDarkOrTwilight) || !weather.isDay;
  let hasDaylightDuringRun = Boolean(weather.isDay);

  for (const s of samples) {
    if (s.tempC < minTempC) minTempC = s.tempC;
    if (s.tempC > maxTempC) maxTempC = s.tempC;
    if (s.windMs > maxWindMs) maxWindMs = s.windMs;
    if (s.windGustsMs > maxGustMs) maxGustMs = s.windGustsMs;
    if (s.precipProb > maxPrecipProb) maxPrecipProb = s.precipProb;
    if (s.precipMm > maxPrecipMm) maxPrecipMm = s.precipMm;
    if (s.snowfallCm > maxSnowfallCm) maxSnowfallCm = s.snowfallCm;
    if (s.uvIndex > maxUvIndex) maxUvIndex = s.uvIndex;
    if (isSnowSample(s)) hasSnow = true;
    if (isFreezingPrecipSample(s)) hasFreezingPrecip = true;
    if (!s.isDay) isDarkDuringRun = true;
    if (s.isDay) hasDaylightDuringRun = true;
  }

  for (const h of windowHours) {
    if (!isSnowSample(h) && (h.precipMm >= 0.3 || h.precipProb >= 55 || RAIN_WMO_CODES.has(h.weatherCode))) {
      if (!isRainingNow) {
        rainStartsLater = true;
      }
    }
  }

  const hasRain =
    !hasSnow && (isRainingNow || rainStartsLater || maxPrecipMm >= 0.3 || maxPrecipProb >= 55);

  const tempSwingC = round1(maxTempC - minTempC);
  const tempRiseC = round1(maxTempC - weather.tempC);
  const tempDropC = round1(weather.tempC - minTempC);

  return {
    tempSwingC,
    tempRiseC,
    tempDropC,
    minTempC,
    maxTempC,
    maxWindMs,
    maxGustMs,
    maxPrecipProb,
    maxPrecipMm,
    maxSnowfallCm,
    maxUvIndex,
    isRainingNow,
    rainStartsLater,
    hasRain,
    hasSnow,
    hasFreezingPrecip,
    isDarkDuringRun,
    hasDaylightDuringRun,
  };
}

function buildVariantKit(params: {
  variant: 'performance' | 'comfort';
  kitTempC: number;
  effectiveTempC: number;
  handTempC: number;
  weather: CurrentWeather | HourlyWeatherPoint;
  lookahead: LookaheadMetrics;
  session: SessionContext;
  profile: Pick<RunnerProfile, 'gender' | 'coldHands' | 'tempSensitivity' | 'unitSystem' | 'heatAcclimation'>;
  wbgtF: number;
  sockKey: string;
  inventory?: GearInventory;
}): RecommendedGearItem[] {
  const {
    variant,
    kitTempC,
    effectiveTempC,
    handTempC,
    weather,
    lookahead,
    session,
    profile,
    wbgtF,
    sockKey,
    inventory,
  } = params;

  const isPerf = variant === 'performance';
  const isFastEffort = session.sessionType === 'race' || session.sessionType === 'intervals';
  const isHardSession = isFastEffort || session.sessionType === 'tempo';
  const unit = profile.unitSystem;
  const kit = new KitBuilder();

  // -------------------------------------------------------------------------
  // 1. BASE & TOPS
  // -------------------------------------------------------------------------
  if (profile.gender === 'Female') {
    kit.add('sports_bra', 'Base support', 'neutral');
  }

  if (kitTempC >= 22) {
    if (isPerf) {
      kit.add(
        'singlet',
        isFastEffort ? 'Race airflow' : wbgtF >= 68 ? formatWbgtBadge(wbgtF, unit) : 'Max airflow',
        'warm'
      );
    } else if (profile.gender === 'Female' || kitTempC >= 26) {
      kit.add('tank_top', wbgtF >= 68 ? formatWbgtBadge(wbgtF, unit) : 'Warm air', 'warm');
    } else {
      kit.add('short_sleeve', 'Light coverage', 'warm');
    }
  } else if (kitTempC >= 15) {
    if (isPerf && isFastEffort) {
      kit.add('singlet', session.sessionType === 'race' ? 'Race effort' : 'Speed heat', 'warm');
    } else if (isPerf && kitTempC >= 19) {
      kit.add('tank_top', 'Warm pace', 'warm');
    } else {
      kit.add('short_sleeve', isHardSession ? 'Breathable' : 'Mild air', 'neutral');
    }
  } else if (kitTempC >= 8) {
    if (isPerf) {
      if (isFastEffort && kitTempC >= 13) {
        kit.add('singlet', 'Fast effort', 'warm');
      } else if (kitTempC >= 9.5) {
        kit.add('short_sleeve', 'Dress for mi 2', 'neutral');
      } else {
        kit.add('long_sleeve', 'Cool air', 'cold');
      }
    } else {
      if (kitTempC >= 12.5) {
        kit.add('short_sleeve', 'Mild comfort', 'neutral');
      } else {
        kit.add('long_sleeve', 'Cool coverage', 'cold');
      }
    }
  } else if (kitTempC >= 0) {
    if (isPerf && kitTempC >= 1.5) {
      kit.add('long_sleeve', 'Crisp pace', 'cold');
    } else if (!isPerf && kitTempC < 4) {
      kit.add('thermal_base', 'Core warmth', 'cold');
    } else {
      kit.add('long_sleeve', 'Cold base', 'cold');
    }
  } else {
    kit.add('thermal_base', formatTempWithUnit(weather.apparentC, unit), 'cold');
  }

  // -------------------------------------------------------------------------
  // 2. BOTTOMS
  // -------------------------------------------------------------------------
  if (kitTempC >= 16) {
    if (isPerf && (isFastEffort || kitTempC >= 20)) {
      kit.add('split_shorts', isFastEffort ? 'Fast stride' : 'Cool legs', 'warm');
    } else {
      kit.add('shorts', 'Breathable', 'neutral');
    }
  } else if (kitTempC >= 9) {
    if (isPerf) {
      if (isFastEffort && kitTempC >= 12) {
        kit.add('split_shorts', 'Race freedom', 'warm');
      } else if (kitTempC >= 11) {
        kit.add('shorts', 'Active legs', 'neutral');
      } else {
        kit.add('half_tights', 'Muscle warmth', 'cold');
      }
    } else {
      if (kitTempC >= 12) {
        kit.add('shorts', 'Mild air', 'neutral');
      } else {
        kit.add('half_tights', 'Cool legs', 'cold');
      }
    }
  } else if (kitTempC >= 2) {
    if (isPerf && kitTempC >= 4.5) {
      kit.add('half_tights', 'Cool mobility', 'cold');
    } else {
      kit.add('tights', 'Full leg warmth', 'cold');
    }
  } else if (kitTempC >= -4) {
    if (isPerf && kitTempC >= -2) {
      kit.add('tights', 'Cold air', 'cold');
    } else {
      kit.add('thermal_tights', 'Sub-freezing', 'cold');
    }
  } else {
    kit.add('thermal_tights', formatTempWithUnit(weather.apparentC, unit), 'cold');
  }

  // -------------------------------------------------------------------------
  // 3. OUTERWEAR (Rain shell, jackets, windbreaker, running vest)
  // -------------------------------------------------------------------------
  const windPeakMs = Math.max(weather.windMs, lookahead.maxWindMs);
  const gustPeakMs = Math.max(weather.windGustsMs, lookahead.maxGustMs);
  const isWindy = windPeakMs >= 6.7 || gustPeakMs >= 10.5;
  const windBadge = `Wind ${formatWind(windPeakMs, unit)}`;

  // Rain protection (active or incoming during run)
  if (lookahead.hasRain && effectiveTempC < 21) {
    const rainReason =
      lookahead.rainStartsLater && !lookahead.isRainingNow
        ? 'Rain later'
        : lookahead.isRainingNow
          ? 'Active rain'
          : `${Math.round(lookahead.maxPrecipProb)}% rain`;
    kit.add('rain_shell', rainReason, 'rain', effectiveTempC >= 18);
  }

  // Cold jackets
  if (kitTempC < (isPerf ? -7 : -4)) {
    kit.add('insulated_jacket', formatTempWithUnit(weather.apparentC, unit), 'cold');
  } else if (kitTempC < (isPerf ? 0 : 4) && !kit.has('rain_shell')) {
    kit.add('light_jacket', isWindy ? windBadge : 'Cold barrier', 'cold');
  }

  // Windbreaker for windy cool runs or significant cooling drop during run
  const needsWindbreakerForWind = isWindy && kitTempC < (isPerf ? 13 : 16);
  const needsWindbreakerForDrop = lookahead.tempDropC >= 4.5 && lookahead.minTempC < 12;
  if (
    (needsWindbreakerForWind || needsWindbreakerForDrop) &&
    !kit.has('rain_shell') &&
    !kit.has('light_jacket') &&
    !kit.has('insulated_jacket')
  ) {
    const reason = needsWindbreakerForDrop
      ? `${formatTempDelta(-lookahead.tempDropC, unit)} drop`
      : windBadge;
    kit.add('windbreaker', reason, 'cold');
  }

  // Running Vest: core insulation without arm bulk; Performance drops vest earlier
  const vestLowC = isPerf ? 0 : 4;
  const vestHighC = isPerf ? 6 : 10;
  if (
    kitTempC >= vestLowC &&
    kitTempC < vestHighC &&
    !kit.has('insulated_jacket') &&
    !kit.has('light_jacket') &&
    !kit.has('windbreaker') &&
    (!kit.has('rain_shell') || kitTempC < 2)
  ) {
    kit.add('vest', isWindy ? windBadge : 'Core warmth', 'cold');
  }

  // -------------------------------------------------------------------------
  // 4. ARM SLEEVES (STRICTLY no full-sleeve top or outer jacket)
  // -------------------------------------------------------------------------
  const hasShortOrSleevelessTop =
    kit.has('short_sleeve') || kit.has('singlet') || kit.has('tank_top');
  const hasAnyFullSleeve = FULL_SLEEVE_KEYS.some((k) => kit.has(k));

  if (hasShortOrSleevelessTop && !hasAnyFullSleeve) {
    if (lookahead.tempRiseC >= 4.5 && weather.tempC <= 16) {
      kit.add('arm_sleeves', `${formatTempDelta(lookahead.tempRiseC, unit)} swing`, 'warm');
    } else if (effectiveTempC >= 8 && effectiveTempC <= 15 && kitTempC <= 16) {
      kit.add('arm_sleeves', 'Removable warmth', 'cold');
    } else if (
      !lookahead.hasRain &&
      weather.isDay &&
      lookahead.maxUvIndex >= 7 &&
      effectiveTempC < 26
    ) {
      kit.add('arm_sleeves', `UV ${Math.round(lookahead.maxUvIndex)}`, 'sun', true);
    }
  }

  // -------------------------------------------------------------------------
  // 5. HEADWEAR, NECK & EYEWEAR
  // -------------------------------------------------------------------------
  if (lookahead.hasRain) {
    kit.add(
      'brim_cap',
      lookahead.rainStartsLater && !lookahead.isRainingNow ? 'Rain later' : 'Rain shield',
      'rain'
    );
  }

  // Cold headwear
  if (kitTempC < -9) {
    kit.add('balaclava', 'Extreme cold', 'cold');
  } else if (kitTempC < (isPerf ? -1 : 1.5)) {
    kit.add('beanie', formatTempWithUnit(weather.apparentC, unit), 'cold');
  } else if (kitTempC < (isPerf ? 5 : 7.5) || (isWindy && kitTempC < 8.5)) {
    kit.add('headband', isWindy ? windBadge : 'Ear warmth', 'cold');
  }

  // Neck gaiter (superseded automatically by balaclava)
  if (kitTempC < (isPerf ? -2 : 0) || (isWindy && kitTempC < 2)) {
    kit.add('neck_gaiter', isWindy ? windBadge : 'Airway warmth', 'cold');
  }

  // Sun headwear & eyewear (daylight only; brim_cap supersedes cap)
  if (lookahead.hasDaylightDuringRun && weather.isDay) {
    if (!lookahead.hasRain && kitTempC >= 6 && (lookahead.maxUvIndex >= 5 || weather.shortwaveWm2 >= 450)) {
      kit.add(
        'cap',
        lookahead.maxUvIndex >= 5 ? `UV ${Math.round(lookahead.maxUvIndex)}` : 'Sun shade',
        'sun'
      );
    }
    if (
      lookahead.maxUvIndex >= 3 ||
      weather.shortwaveWm2 >= 300 ||
      (lookahead.hasSnow && weather.cloudCover < 75)
    ) {
      const sunReason = lookahead.hasSnow
        ? 'Snow glare'
        : lookahead.maxUvIndex >= 5
          ? `UV ${Math.round(lookahead.maxUvIndex)}`
          : 'Sun glare';
      kit.add('sunglasses', sunReason, 'sun');
    }
  }

  // -------------------------------------------------------------------------
  // 6. HANDS (Strictly monotonic cold-hands thresholds)
  // -------------------------------------------------------------------------
  const variantHandTempC = isPerf ? handTempC + 1.5 : handTempC;
  const standardTier = computeHandsLevel(variantHandTempC, false);
  const actualTier = computeHandsLevel(variantHandTempC, profile.coldHands);

  if (actualTier > 0) {
    const gloveKey = HANDS_KEYS[actualTier as 1 | 2 | 3 | 4];
    const upgradedByColdHands = profile.coldHands && actualTier > standardTier;
    const handReason = upgradedByColdHands
      ? 'Cold hands'
      : actualTier >= 3
        ? 'Sub-freezing'
        : formatTempWithUnit(weather.apparentC, unit);
    kit.add(gloveKey, handReason, 'cold');
  }

  // -------------------------------------------------------------------------
  // 7. FOOTWEAR, TRACTION & NIGHT VISIBILITY
  // -------------------------------------------------------------------------
  const sockReason =
    sockKey === 'double_socks'
      ? 'Arctic cold'
      : sockKey === 'heavy_socks'
        ? lookahead.hasSnow
          ? 'Snow warmth'
          : 'Cold toes'
        : 'Breathable';
  kit.add(sockKey, sockReason, sockKey === 'light_socks' ? 'neutral' : 'cold');

  if (lookahead.hasFreezingPrecip) {
    kit.add('traction_spikes', lookahead.hasSnow ? 'Snow/ice' : 'Ice risk', 'safety');
  } else if (lookahead.hasSnow) {
    kit.add('trail_shoes', 'Snow/slush', 'safety');
  }

  if (lookahead.isDarkDuringRun) {
    const lightReason = !weather.isDay ? 'After dusk' : 'Low light';
    kit.add('headlamp', lightReason, 'night');
    kit.add('reflective_vest', 'Visibility', 'night');
  }

  // -------------------------------------------------------------------------
  // 8. HYDRATION, ELECTROLYTES, FUEL & SKIN CARE
  // -------------------------------------------------------------------------
  const shiftF = acclimationWbgtShiftF(profile.heatAcclimation);

  if (
    session.durationMin >= 45 ||
    wbgtF >= 62 + shiftF ||
    session.sessionType === 'long' ||
    session.sessionType === 'race'
  ) {
    const hydReason =
      wbgtF >= 66 + shiftF
        ? formatWbgtBadge(wbgtF, unit)
        : `${formatDuration(session.durationMin)} run`;
    kit.add('hydration', hydReason, wbgtF >= 66 + shiftF ? 'warm' : 'fuel');
  }

  if (
    wbgtF >= 66 + shiftF ||
    (session.durationMin >= 60 && (weather.tempC >= 16 || wbgtF >= 60 + shiftF)) ||
    session.durationMin >= 90
  ) {
    const elecReason =
      wbgtF >= 66 + shiftF
        ? formatWbgtBadge(wbgtF, unit)
        : `${session.durationMin}m sweat`;
    kit.add('electrolytes', elecReason, wbgtF >= 66 + shiftF ? 'warm' : 'fuel');
  }

  if (wbgtF >= 74 + shiftF) {
    kit.add('cooling_bandana', formatWbgtBadge(wbgtF, unit), 'warm');
  }

  // Fueling in ALL temperatures (even sub-zero winter long runs & races!)
  const needsFuel =
    session.durationMin >= 75 ||
    session.sessionType === 'long' ||
    (session.sessionType === 'race' && session.durationMin >= 60);
  if (needsFuel) {
    const fuelReason =
      session.durationMin <= 120
        ? `${session.durationMin}m fuel`
        : `${formatDuration(session.durationMin)} fuel`;
    kit.add('energy_nutrition', fuelReason, 'fuel');
  }

  if (weather.isDay && lookahead.maxUvIndex >= 3) {
    kit.add('sunscreen', `UV ${Math.round(lookahead.maxUvIndex)}`, 'sun');
  }

  if (
    session.durationMin >= 60 ||
    session.sessionType === 'long' ||
    session.sessionType === 'race' ||
    lookahead.hasRain ||
    (weather.humidity >= 80 && weather.tempC >= 18)
  ) {
    const chafeReason = lookahead.hasRain
      ? 'Wet fabric'
      : session.durationMin >= 60
        ? `${session.durationMin}m+ run`
        : 'High humidity';
    kit.add('anti_chafe', chafeReason, 'neutral');
  }

  return kit.toSortedList(inventory, { kitTempC, isWindy, windBadge });
}

function resolveHandsLevelFromItems(items: RecommendedGearItem[]): 0 | 1 | 2 | 3 | 4 {
  let level: 0 | 1 | 2 | 3 | 4 = 0;
  for (const item of items) {
    const slotKey = item.replacesKey || item.key;
    const itemLevel = HANDS_KEY_TO_LEVEL[slotKey];
    if (itemLevel && itemLevel > level) {
      level = itemLevel;
    }
  }
  return level;
}

export function computeKitRecommendation(params: {
  weather: CurrentWeather | HourlyWeatherPoint;
  futureHours?: HourlyWeatherPoint[];
  session: SessionContext;
  profile: Pick<
    RunnerProfile,
    'gender' | 'coldHands' | 'tempSensitivity' | 'unitSystem' | 'heatAcclimation'
  >;
  wbgtF?: number;
  isDarkOrTwilight?: boolean;
  inventory?: GearInventory;
}): KitRecommendation {
  const { weather, futureHours, session, profile, isDarkOrTwilight, inventory } = params;

  const { effectiveTempC, handTempC } = computeClothingEffectiveTempC({
    weather,
    session,
    tempSensitivity: profile.tempSensitivity,
  });

  const wbgtF =
    params.wbgtF !== undefined && Number.isFinite(params.wbgtF)
      ? params.wbgtF
      : estimateFallbackWbgtF(weather);

  const lookahead = analyzeLookahead(
    weather,
    futureHours,
    session.durationMin,
    isDarkOrTwilight
  );

  // Sock selection
  let sockKey = 'light_socks';
  if (effectiveTempC < -8 || (lookahead.hasSnow && effectiveTempC < -4)) {
    sockKey = 'double_socks';
  } else if (effectiveTempC < 4 || lookahead.hasSnow || lookahead.hasFreezingPrecip) {
    sockKey = 'heavy_socks';
  }

  // Temperature swing warning across run duration
  let tempSwingWarning: string | null = null;
  if (lookahead.tempSwingC >= 4.5) {
    if (lookahead.tempRiseC >= 4.5) {
      tempSwingWarning = `Temp rises ${formatTempDelta(lookahead.tempRiseC, profile.unitSystem)} during your run — use removable layers.`;
    } else if (lookahead.tempDropC >= 4.5) {
      tempSwingWarning = `Temp drops ${formatTempDelta(-lookahead.tempDropC, profile.unitSystem)} during your run — bring a packable wind layer.`;
    } else {
      const swingFormatted = formatTempDelta(lookahead.tempSwingC, profile.unitSystem).replace(/^\+/, '');
      tempSwingWarning = `${swingFormatted} temperature swing during your run — dress in adjustable layers.`;
    }
  }

  // Performance leans lighter (+2.0°C bias), Comfort leans warmer (-2.0°C bias)
  const performance = buildVariantKit({
    variant: 'performance',
    kitTempC: round1(effectiveTempC + 2.0),
    effectiveTempC,
    handTempC,
    weather,
    lookahead,
    session,
    profile,
    wbgtF,
    sockKey,
    inventory,
  });

  const comfort = buildVariantKit({
    variant: 'comfort',
    kitTempC: round1(effectiveTempC - 2.0),
    effectiveTempC,
    handTempC,
    weather,
    lookahead,
    session,
    profile,
    wbgtF,
    sockKey,
    inventory,
  });

  // Hand tier reflects actual owned recommendation when inventory is provided
  const handsLevel = inventory
    ? resolveHandsLevelFromItems(comfort)
    : computeHandsLevel(handTempC, profile.coldHands);
  const handsLabel = handsLabelForLevel(handsLevel);

  const actualSockItem = comfort.find((item) => {
    const k = item.replacesKey || item.key;
    return k === 'light_socks' || k === 'heavy_socks' || k === 'double_socks';
  });
  const effectiveSockKey = actualSockItem ? actualSockItem.key : sockKey;

  const perfSignature = performance.map((item) => item.key).join('|');
  const comfortSignature = comfort.map((item) => item.key).join('|');

  return {
    performance,
    comfort,
    optionsDiffer: perfSignature !== comfortSignature,
    handsLevel,
    handsLabel,
    sockKey: effectiveSockKey,
    tempSwingWarning,
    effectiveTempC,
  };
}
