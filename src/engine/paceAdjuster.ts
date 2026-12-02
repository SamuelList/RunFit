/**
 * Pace & Effort Adjuster Engine
 *
 * Models physiological heat pace degradation (Ely et al. 2007; Mantzios et al. 2022),
 * aerodynamic headwind/tailwind/crosswind running cost (Davies 1980), and
 * sub-freezing cold/heavy-layer drag.
 */

import { computeFeelsLikeC } from './thermal';
import type {
  CurrentWeather,
  HourlyWeatherPoint,
  PaceAdjustmentResult,
  RunnerProfile,
  SessionContext,
  SessionType,
  WBGTResult,
} from './types';
import { clamp, formatPace, formatPaceDelta, formatTempWithUnit, round1 } from './units';

const Z0_ROUGHNESS = 0.03;
const WIND_10M_TO_2M = Math.log(2 / Z0_ROUGHNESS) / Math.log(10 / Z0_ROUGHNESS);

// Davies (1980) / Pugh (1971) metabolic drag coefficient calibrated so that:
// - Still-air aerodynamic cost is ~3-4% of running cost at tempo speed
// - A 4.5 m/s (10 mph) headwind costs ~5-7 sec/km depending on runner pace
const AERO_COST_COEFF = 0.00068;

const SESSION_HEAT_PACE_SCALE: Record<SessionType, number> = {
  recovery: 0.75,
  easy: 0.92,
  intervals: 0.95,
  tempo: 1.05,
  long: 1.12,
  race: 1.15,
};

export interface ComputePaceAdjustmentParams {
  weather: CurrentWeather | HourlyWeatherPoint;
  wbgt: WBGTResult;
  dewPointC: number;
  session: SessionContext;
  profile: Pick<RunnerProfile, 'referencePaceSecPerKm' | 'heatAcclimation' | 'unitSystem'>;
}

export function computePaceAdjustment(params: ComputePaceAdjustmentParams): PaceAdjustmentResult {
  const { weather, wbgt, dewPointC: dpC, session, profile } = params;
  const refPace = clamp(
    Number.isFinite(profile.referencePaceSecPerKm) && profile.referencePaceSecPerKm > 0
      ? profile.referencePaceSecPerKm
      : 300,
    150,
    720
  );
  const unit = profile.unitSystem;

  // -------------------------------------------------------------------------
  // 1. Heat Degradation % (WBGT above 12°C + Dew Point synergy + Acclimation)
  // -------------------------------------------------------------------------
  const excessWbgtC = Math.max(0, wbgt.wbgtC - 12.0);
  const baseHeatPct = 0.02 * excessWbgtC + 0.034 * excessWbgtC * excessWbgtC;

  // High dew point synergy impairs evaporative heat dissipation beyond WBGT alone
  const dpSynergyPct =
    wbgt.wbgtC > 15 && dpC > 18 ? clamp((dpC - 18) * 0.14, 0, 1.5) : 0;

  const sessionScale = SESSION_HEAT_PACE_SCALE[session.sessionType];
  const durationScale = clamp(0.88 + (session.durationMin / 60) * 0.12, 0.85, 1.25);

  const acclFactor =
    profile.heatAcclimation === 'acclimated'
      ? 0.67 // ~33% reduction in heat slowdown
      : profile.heatAcclimation === 'partial'
        ? 0.85 // ~15% reduction
        : 1.0;

  const heatSlowdownPct = round1(
    clamp((baseHeatPct + dpSynergyPct) * sessionScale * durationScale * acclFactor, 0, 22)
  );
  const heatDeltaSecPerKm = round1((heatSlowdownPct / 100) * refPace);

  // -------------------------------------------------------------------------
  // 2. Aerodynamic Wind Cost (Davies 1980)
  // -------------------------------------------------------------------------
  const runnerSpeedMs = 1000 / refPace;
  // Use true un-clamped 2m wind so 0 m/s wind produces exactly 0 aerodynamic penalty
  const wind2mMs = Math.max(0, weather.windMs * WIND_10M_TO_2M);

  // Air density ratio relative to sea-level 20°C standard atmosphere
  const tempK = Math.max(220, weather.tempC + 273.15);
  const pressureHPa = clamp(
    Number.isFinite(weather.pressureHPa) ? weather.pressureHPa : 1013.25,
    600,
    1080
  );
  const densityRatio = clamp((pressureHPa / 1013.25) * (293.15 / tempK), 0.72, 1.15);

  const headwindDragTerm =
    Math.pow(runnerSpeedMs + wind2mMs, 2) - Math.pow(runnerSpeedMs, 2);
  const headwindPct = clamp(AERO_COST_COEFF * densityRatio * headwindDragTerm, 0, 0.28);

  const headwindDeltaSecPerKm = round1(headwindPct * refPace);
  // Tailwind recovers ~50% of headwind penalty (quadratic drag asymmetry)
  const tailwindDeltaSecPerKm = round1(-headwindDeltaSecPerKm * 0.5);
  // Crosswind imposes ~18% of headwind penalty (yaw drag + stride stabilization)
  const crosswindDeltaSecPerKm = round1(headwindDeltaSecPerKm * 0.18);

  // Realistic out-and-back / closed-loop average wind cost = 0.5 * (headwind + tailwind)
  const netLoopWindDelta = 0.5 * (headwindDeltaSecPerKm + tailwindDeltaSecPerKm);

  // -------------------------------------------------------------------------
  // 3. Sub-Freezing Cold / Heavy-Layer Drag (0.5%–2.0% below -5°C / 23°F)
  // -------------------------------------------------------------------------
  const feelsLikeC = computeFeelsLikeC(weather.tempC, weather.humidity, weather.windMs);
  let coldDeltaSecPerKm = 0;
  if (feelsLikeC < -5) {
    const coldExcessC = -5 - feelsLikeC;
    const coldPct = clamp(0.5 + ((coldExcessC - 1) / 14) * 1.5, 0.5, 2.0);
    // Smooth entry across -5°C..-6°C so there is no jump right at -5.0°C
    const entryRamp = clamp(coldExcessC, 0, 1);
    coldDeltaSecPerKm = round1(((coldPct * entryRamp) / 100) * refPace);
  }

  // -------------------------------------------------------------------------
  // 4. Aggregate Adjusted Pace & Guidance
  // -------------------------------------------------------------------------
  const totalDeltaSecPerKm = round1(
    heatDeltaSecPerKm + coldDeltaSecPerKm + netLoopWindDelta
  );
  const adjustedPaceSecPerKm = round1(refPace + totalDeltaSecPerKm);

  let effortGuidance: string;
  if (heatSlowdownPct >= 5.0) {
    effortGuidance = `Run strictly by RPE or heart rate — heat load adds ~${formatPaceDelta(heatDeltaSecPerKm, unit)} (target ${formatPace(adjustedPaceSecPerKm, unit)}).`;
  } else if (heatSlowdownPct >= 2.0) {
    effortGuidance = `Ease off goal splits by ${formatPaceDelta(heatDeltaSecPerKm, unit)} early to keep core temperature under control.`;
  } else if (headwindDeltaSecPerKm >= 9) {
    effortGuidance = `Hold even effort into headwinds (${formatPaceDelta(headwindDeltaSecPerKm, unit)}) and cash in smooth splits with the tailwind (${formatPaceDelta(tailwindDeltaSecPerKm, unit)}).`;
  } else if (coldDeltaSecPerKm >= 2) {
    effortGuidance = `Extend warm-up 5–10 min; winter layers and cold muscles add ~${formatPaceDelta(coldDeltaSecPerKm, unit)}.`;
  } else if (totalDeltaSecPerKm >= 2) {
    effortGuidance = `Slight environmental drag (${formatPaceDelta(totalDeltaSecPerKm, unit)} net) — stay relaxed through the opening miles.`;
  } else {
    effortGuidance = `Full green light for target pace (${formatPace(refPace, unit)}) with negligible weather slowdown.`;
  }

  let hrDriftNote: string;
  if (wbgt.wbgtF >= 75) {
    hrDriftNote = `Expect +8–14 bpm cardiac drift as skin blood flow competes with working muscles (${formatTempWithUnit(wbgt.wbgtC, unit)} WBGT).`;
  } else if (wbgt.wbgtF >= 65) {
    hrDriftNote = `Moderate cardiac drift (+4–8 bpm) likely after 30–40 min — avoid chasing early pace splits.`;
  } else if (wbgt.wbgtF >= 58) {
    hrDriftNote = `Mild cardiac drift (+2–4 bpm) on longer efforts; steady fluid intake keeps HR stable.`;
  } else if (feelsLikeC < -5) {
    hrDriftNote = `Cold air keeps thermal HR drift low, though early-mile HR may run slightly lower until warmed up.`;
  } else {
    hrDriftNote = `Minimal thermal cardiac drift (<2%) — heart rate tracks pace cleanly.`;
  }

  return {
    referencePaceSecPerKm: round1(refPace),
    adjustedPaceSecPerKm,
    heatSlowdownPct,
    heatDeltaSecPerKm,
    coldDeltaSecPerKm,
    headwindDeltaSecPerKm,
    tailwindDeltaSecPerKm,
    crosswindDeltaSecPerKm,
    totalDeltaSecPerKm,
    effortGuidance,
    hrDriftNote,
  };
}
