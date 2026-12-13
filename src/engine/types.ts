// Canonical RunFit 2.0 TypeScript Contracts
// All weather measurements are stored internally in canonical SI/metric units:
// - Temperature / Dew Point / WBGT: °C
// - Wind speed / gusts: m/s (at 10m standard meteorological height)
// - Wind direction: degrees (0-360, meteorological direction wind blows FROM)
// - Precipitation: mm (mm/hr for hourly, mm/15m for minutely_15)
// - Snowfall: cm
// - Pressure: hPa
// - Solar radiation: W/m²
// - Visibility: meters
// - Reference pace: seconds per kilometer (sec/km)

export type UnitSystem = 'imperial' | 'metric';
export type ThemePreference = 'system' | 'light' | 'dark';
export type TwilightTerms = 'dawn-dusk' | 'sunrise-sunset';
export type RunnerGender = 'Female' | 'Male';
export type HeatAcclimation = 'unacclimated' | 'partial' | 'acclimated';
export type KitPreference = 'performance' | 'comfort';
export type GeminiModelPreference =
  | 'auto'
  | 'gemini-3.5-flash-lite'
  | 'gemini-4-hydrogen'
  | 'gemini-4-neon';

export type SessionType =
  | 'recovery'
  | 'easy'
  | 'tempo'
  | 'intervals'
  | 'long'
  | 'race';

export interface Place {
  name: string;
  admin1?: string;
  country?: string;
  lat: number;
  lon: number;
  elevationM?: number;
  source: 'gps' | 'search' | 'ip' | 'default';
  isApproximate?: boolean;
}

export interface AirQualityPoint {
  usAqi: number | null;
  pm25: number | null; // µg/m³
  pm10: number | null; // µg/m³
  ozone: number | null; // µg/m³
  grassPollen: number | null; // grains/m³
  birchPollen: number | null;
  ragweedPollen: number | null;
  alderPollen: number | null;
}

export interface Minutely15Point {
  time: string; // Local ISO wall-clock string from Open-Meteo e.g. "2026-12-02T05:15"
  epochMs: number; // Accurate UTC epoch ms computed with location utcOffsetSeconds
  precipMm: number;
  snowfallCm: number;
  windMs: number;
  weatherCode: number;
}

export interface HourlyWeatherPoint {
  time: string; // Local ISO wall-clock string
  epochMs: number;
  localHour: number; // 0-23 in target location's timezone
  localDateKey: string; // "YYYY-MM-DD" in target location's timezone
  tempC: number;
  apparentC: number;
  dewPointC: number;
  humidity: number; // 0-100
  windMs: number;
  windGustsMs: number;
  windDirDeg: number;
  precipProb: number; // 0-100
  precipMm: number;
  snowfallCm: number;
  weatherCode: number;
  cloudCover: number; // 0-100
  visibilityM: number;
  uvIndex: number;
  pressureHPa: number;
  shortwaveWm2: number;
  directWm2: number | null;
  diffuseWm2: number | null;
  isDay: boolean;
  airQuality: AirQualityPoint | null;
}

export interface DailySummary {
  dateKey: string; // "YYYY-MM-DD"
  sunriseIso: string;
  sunsetIso: string;
  tempMaxC: number;
  tempMinC: number;
  uvMax: number;
  precipProbMax: number;
}

export interface OfficialAlert {
  id: string;
  event: string;
  headline: string;
  description: string;
  instruction?: string;
  severity: 'Extreme' | 'Severe' | 'Moderate' | 'Minor' | 'Unknown';
  urgency?: string;
  effective?: string;
  expires?: string;
  senderName?: string;
}

export interface CurrentWeather {
  time: string;
  epochMs: number;
  tempC: number;
  apparentC: number;
  dewPointC: number;
  humidity: number;
  windMs: number;
  windGustsMs: number;
  windDirDeg: number;
  precipMm: number;
  precipProb: number;
  snowfallCm: number;
  weatherCode: number;
  cloudCover: number;
  visibilityM: number;
  uvIndex: number;
  pressureHPa: number;
  shortwaveWm2: number;
  directWm2: number | null;
  diffuseWm2: number | null;
  isDay: boolean;
  airQuality: AirQualityPoint | null;
}

export interface CanonicalWeather {
  fetchedAtMs: number;
  lat: number;
  lon: number;
  elevationM: number;
  timezone: string;
  utcOffsetSeconds: number;
  current: CurrentWeather;
  hourly: HourlyWeatherPoint[]; // Starts from current hour onward (up to 72h)
  minutely15: Minutely15Point[]; // Next 3h (12 × 15m)
  daily: DailySummary[];
  sunEvents: {
    sunriseMs: number[];
    sunsetMs: number[];
    civilDawnMs: number[];
    civilDuskMs: number[];
  };
  alerts: OfficialAlert[];
  isDebugScenario?: boolean;
  sources: {
    forecast: string;
    airQuality: string | null;
    alerts: string | null;
  };
}

export interface SessionContext {
  sessionType: SessionType;
  durationMin: number; // 20..240
}

export interface RunnerProfile {
  unitSystem: UnitSystem;
  gender: RunnerGender;
  referencePaceSecPerKm: number; // e.g. 270 = 4:30/km (~7:15/mi)
  heatAcclimation: HeatAcclimation;
  tempSensitivity: number; // -2 to +2 (each notch ~2.8°C / 5°F)
  runnerBoldness: number; // -2 to +2 (display multiplier = 1 + boldness * 0.10)
  coldHands: boolean;
  runHoursStart: number; // 0..23
  runHoursEnd: number; // 0..23
  tomorrowRunHour: number; // 0..23
  tomorrowSessionType: SessionType;
  theme: ThemePreference;
  twilightTerms: TwilightTerms;
  kitPreference: KitPreference;
  showNightVisibilityCard: boolean; // Default OFF per user decision
  geminiModel: GeminiModelPreference; // Default 'auto' (server default)
}

export type WBGTFlag = 'none' | 'green' | 'yellow' | 'red' | 'black';
export type RiskLevel = 'ideal' | 'caution' | 'high-risk' | 'danger' | 'extreme';

export interface WBGTResult {
  wbgtC: number;
  wbgtF: number;
  wbgtShadeC: number;
  wbgtShadeF: number;
  globeC: number;
  wetBulbC: number;
  solarZenithDeg: number;
  wind2mMs: number;
  method: 'liljegren' | 'bom-fallback';
  flag: WBGTFlag;
  riskLevel: RiskLevel;
  riskMessage: string;
}

export interface ScoreFactor {
  key:
    | 'thermal'
    | 'dewPoint'
    | 'wind'
    | 'precipitation'
    | 'airQuality'
    | 'uv'
    | 'coldHands';
  label: string;
  valueDisplay: string;
  penalty: number; // Positive = penalty, negative = cooling bonus
  impact: 'bonus' | 'low' | 'medium' | 'high' | 'critical';
  detail: string;
}

export interface RunScoreResult {
  rawScore: number; // 0-100 physiological score
  displayScore: number; // Adjusted by runnerBoldness (±10% per notch, clamped 1-100)
  label: string;
  subtitle: string;
  accentColor: string;
  dominantStress: 'heat' | 'cold' | 'wind' | 'precip' | 'aqi' | 'balanced';
  thermalMetric: 'wbgt' | 'feelsLike';
  wbgt: WBGTResult;
  feelsLikeC: number;
  windChillC: number;
  dewPointC: number;
  frostPointC: number;
  idealTempC: number;
  tempSwingC: number; // Max - Min temp across planned run duration
  peakPrecipProb: number;
  totalPrecipMm: number;
  factors: ScoreFactor[];
}

export interface PaceAdjustmentResult {
  referencePaceSecPerKm: number;
  adjustedPaceSecPerKm: number;
  heatSlowdownPct: number; // e.g. 3.4 (%)
  heatDeltaSecPerKm: number;
  coldDeltaSecPerKm: number;
  headwindDeltaSecPerKm: number;
  tailwindDeltaSecPerKm: number;
  crosswindDeltaSecPerKm: number;
  totalDeltaSecPerKm: number; // Thermal + half-loop wind average
  effortGuidance: string;
  hrDriftNote: string;
}

export interface HydrationPlan {
  sweatRateMlPerHr: number;
  fluidTargetMlPerHr: number;
  totalFluidMl: number;
  sodiumMgPerHr: number;
  totalSodiumMg: number;
  carbsGPerHr: number;
  totalCarbsG: number;
  electrolytePriority: 'optional' | 'recommended' | 'essential';
  hydrationNote: string;
  fuelingNote: string;
}

export type SurfaceSeverity = 'safe' | 'caution' | 'warning' | 'danger';

export interface SurfaceWarning {
  id: string;
  type: 'ice' | 'snow' | 'wet' | 'lightning' | 'heat-pavement' | 'visibility' | 'aqi' | 'wind' | 'nws';
  severity: SurfaceSeverity;
  title: string;
  detail: string;
}

export interface CoachGuidance {
  headline: string;
  strategyTips: string[];
  surfaceSeverity: SurfaceSeverity;
  warnings: SurfaceWarning[];
}

export type GearCategory =
  | 'tops'
  | 'bottoms'
  | 'outerwear'
  | 'head_hands'
  | 'footwear_visibility'
  | 'hydration_care';

export interface GearCatalogEntry {
  key: string;
  name: string;
  category: GearCategory;
  categoryLabel: string;
  description: string;
  whenToWear: string;
  tempRangeImperial: string;
  tempRangeMetric: string;
  proTip: string;
}

export interface CustomGearItem {
  id: string;
  name: string;
  category: GearCategory;
  notes?: string;
  tempHint?: string;
  replacesKey?: string; // Optional built-in GEAR_CATALOG key this custom piece replaces
  owned: boolean;
}

export interface GearInventory {
  version: 1;
  setupCompleted: boolean;
  ownedCatalog: Record<string, boolean>;
  customItems: CustomGearItem[];
}

export interface RecommendedGearItem {
  key: string;
  label: string;
  category: GearCategory;
  categoryLabel: string;
  reason?: string; // Short telemetry reason chip e.g. "Wind 18 mph", "After dusk"
  badgeTone?: 'neutral' | 'warm' | 'cold' | 'rain' | 'sun' | 'night' | 'safety' | 'fuel';
  optional?: boolean;
  isCustom?: boolean;
  customId?: string;
  replacesKey?: string;
  substitutedFrom?: string;
}

export interface KitRecommendation {
  performance: RecommendedGearItem[];
  comfort: RecommendedGearItem[];
  optionsDiffer: boolean;
  handsLevel: number; // 0..4
  handsLabel: string;
  sockKey: string;
  tempSwingWarning: string | null;
  effectiveTempC: number;
}

export interface EvaluatedHourSlot {
  hour: HourlyWeatherPoint;
  score: RunScoreResult;
  pace: PaceAdjustmentResult;
  kit: KitRecommendation;
  alerts: Array<{ type: 'wind' | 'rain' | 'uv' | 'aqi' | 'ice' | 'heat' | 'storm'; label: string }>;
  timeLabel: string;
  isNow: boolean;
}

export interface BestRunWindow {
  dayLabel: 'Today' | 'Tomorrow';
  slot: EvaluatedHourSlot;
  highlights: string[];
}

export interface TomorrowPlan {
  hour: number;
  sessionType: SessionType;
  dateLabel: string;
  timeLabel: string;
  averagedPoint: HourlyWeatherPoint;
  score: RunScoreResult;
  pace: PaceAdjustmentResult;
  hydration: HydrationPlan;
  kit: KitRecommendation;
}

export interface TwilightInfo {
  nextEventType: 'sunrise' | 'sunset' | 'dawn' | 'dusk';
  nextEventLabel: string;
  countdown: string;
  clockTime: string;
  sunriseClock: string | null;
  sunsetClock: string | null;
  dawnClock: string | null;
  duskClock: string | null;
  isDarkOrTwilight: boolean;
}

export interface MoonVisibilityInfo {
  phaseName: string;
  illuminationPct: number;
  isWaxing: boolean;
  phase: number; // 0..1
  effectiveVisibilityPct: number;
  visibilityLabel: string;
  daysToFull: number;
  guidance: string;
}

export interface DebugScenarioInput {
  tempC: number;
  humidity: number;
  windMs: number;
  windGustsMs: number;
  windDirDeg: number;
  precipProb: number;
  precipMm: number;
  snowfallCm: number;
  weatherCode: number;
  cloudCover: number;
  uvIndex: number;
  shortwaveWm2: number;
  pressureHPa: number;
  usAqi: number;
  isDay: boolean;
}
