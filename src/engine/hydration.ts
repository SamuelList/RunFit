/**
 * Sweat Rate, Electrolyte & Carbohydrate Fueling Engine
 *
 * Models exercise sweat rate (ml/hr), GI-safe fluid replacement target (<= 950 ml/hr),
 * sodium replacement (250–900 mg/hr with heat-acclimation sodium conservation),
 * and duration/intensity-driven carbohydrate fueling (independent of cold weather).
 */

import type {
  CurrentWeather,
  HourlyWeatherPoint,
  HydrationPlan,
  RunnerProfile,
  SessionContext,
  SessionType,
  WBGTResult,
} from './types';
import { clamp, formatFluid } from './units';

const GI_FLUID_CAP_ML_HR = 950;

const SESSION_SWEAT_INTENSITY: Record<SessionType, number> = {
  recovery: 0.85,
  easy: 1.0,
  long: 1.08,
  tempo: 1.22,
  intervals: 1.28,
  race: 1.35,
};

export interface ComputeHydrationPlanParams {
  weather: CurrentWeather | HourlyWeatherPoint;
  wbgt: WBGTResult;
  session: SessionContext;
  profile: Pick<RunnerProfile, 'heatAcclimation' | 'unitSystem'>;
}

function roundTo(val: number, step: number): number {
  return Math.round(val / step) * step;
}

export function computeHydrationPlan(params: ComputeHydrationPlanParams): HydrationPlan {
  const { weather, wbgt, session, profile } = params;
  const unit = profile.unitSystem;
  const durationMin = clamp(
    Number.isFinite(session.durationMin) ? session.durationMin : 45,
    15,
    360
  );
  const durationHrs = durationMin / 60;

  // -------------------------------------------------------------------------
  // 1. Sweat Rate (ml/hr)
  //    Baseline ~450–600 ml/hr cool easy up to ~1200–1800 ml/hr hot intense.
  //    Heat-acclimated runners initiate sweating earlier & sweat ~8–12% more.
  // -------------------------------------------------------------------------
  const intensityFactor = SESSION_SWEAT_INTENSITY[session.sessionType];
  const baseCoolSweat = 480 * intensityFactor;

  const wbgtExcessC = Math.max(0, wbgt.wbgtC - 10);
  const thermalSweatAdd =
    (34 * wbgtExcessC + 0.65 * wbgtExcessC * wbgtExcessC) *
    (0.75 + 0.35 * intensityFactor);

  // Subtle humidity bump when air is sticky and sweat drips inefficiently
  const humidityBump =
    weather.humidity > 70 && wbgt.wbgtC > 16 ? (weather.humidity - 70) * 2.2 : 0;

  const unacclSweat = baseCoolSweat + thermalSweatAdd + humidityBump;

  // Acclimated runners sweat earlier and slightly more (more dilute sweat)
  const acclSweatBoost =
    wbgt.wbgtC >= 12
      ? profile.heatAcclimation === 'acclimated'
        ? 1.1
        : profile.heatAcclimation === 'partial'
          ? 1.05
          : 1.0
      : 1.0;

  const sweatRateMlPerHr = roundTo(clamp(unacclSweat * acclSweatBoost, 400, 1950), 10);

  // -------------------------------------------------------------------------
  // 2. Fluid Intake Target (65–80% of sweat loss, capped at 950 ml/hr GI limit)
  // -------------------------------------------------------------------------
  const replacementFraction = clamp(
    0.66 + (wbgt.wbgtC >= 18 ? 0.08 : 0) + (durationMin >= 90 ? 0.06 : 0),
    0.65,
    0.8
  );
  const fluidTargetMlPerHr = roundTo(
    clamp(sweatRateMlPerHr * replacementFraction, 300, GI_FLUID_CAP_ML_HR),
    10
  );
  const totalFluidMl = roundTo(fluidTargetMlPerHr * durationHrs, 10);

  // -------------------------------------------------------------------------
  // 3. Sodium Replacement (250–900 mg/hr; acclimated runners conserve ~20%)
  // -------------------------------------------------------------------------
  // Base sodium derived from unacclimated sweat rate so acclimation's ~20% sodium
  // conservation produces a genuine net ~20% lower hourly sodium requirement.
  const baseSodiumMgPerHr = unacclSweat * 0.56;
  const acclSodiumFactor =
    profile.heatAcclimation === 'acclimated'
      ? 0.8
      : profile.heatAcclimation === 'partial'
        ? 0.9
        : 1.0;

  const sodiumMgPerHr = roundTo(clamp(baseSodiumMgPerHr * acclSodiumFactor, 250, 900), 25);
  const totalSodiumMg = roundTo(sodiumMgPerHr * durationHrs, 25);

  let electrolytePriority: HydrationPlan['electrolytePriority'];
  if (wbgt.wbgtC >= 22 || durationMin >= 90 || sweatRateMlPerHr >= 1100) {
    electrolytePriority = 'essential';
  } else if (wbgt.wbgtC >= 16 || durationMin >= 60 || sweatRateMlPerHr >= 750) {
    electrolytePriority = 'recommended';
  } else {
    electrolytePriority = 'optional';
  }

  // -------------------------------------------------------------------------
  // 4. Carbohydrate Fueling (g/hr) — independent of cold weather!
  //    - 0 g/hr: easy/recovery < 50 min (and non-hard non-race < 50 min)
  //    - 30 g/hr: 50–75 min OR hard workout (tempo/intervals) >= 45 min
  //    - 60 g/hr: 75–120 min
  //    - 75–90 g/hr: 120+ min OR race
  // -------------------------------------------------------------------------
  let carbsGPerHr = 0;
  const isHardWorkout =
    session.sessionType === 'tempo' || session.sessionType === 'intervals';

  if (session.sessionType === 'race') {
    carbsGPerHr = durationMin >= 120 ? 90 : 75;
  } else if (durationMin >= 120) {
    carbsGPerHr = durationMin >= 150 && session.sessionType === 'long' ? 90 : 80;
  } else if (durationMin >= 75) {
    carbsGPerHr = 60;
  } else if (durationMin >= 50 || (isHardWorkout && durationMin >= 45)) {
    carbsGPerHr = 30;
  } else {
    carbsGPerHr = 0;
  }

  const totalCarbsG = Math.round(carbsGPerHr * durationHrs);

  // -------------------------------------------------------------------------
  // 5. Concise, Unit-Aware Notes
  // -------------------------------------------------------------------------
  const hourlyFluidText = formatFluid(fluidTargetMlPerHr, unit);
  const totalFluidText = formatFluid(totalFluidMl, unit);
  const sweatText = formatFluid(sweatRateMlPerHr, unit);

  let hydrationNote: string;
  if (durationMin < 45 && wbgt.wbgtC < 18) {
    hydrationNote = `Short cool session (~${sweatText}/hr sweat) — pre- and post-run fluids are sufficient; carrying water is optional.`;
  } else if (fluidTargetMlPerHr >= GI_FLUID_CAP_ML_HR) {
    hydrationNote = `High sweat loss (~${sweatText}/hr) — sip ${hourlyFluidText}/hr (${totalFluidText} total) every 10–15 min to stay within GI absorption limits, with ${sodiumMgPerHr} mg/hr sodium.`;
  } else if (weather.tempC < 5) {
    hydrationNote = `Cold air blunts thirst — still target ${hourlyFluidText}/hr (${totalFluidText} total) and ${sodiumMgPerHr} mg/hr sodium across your run.`;
  } else if (profile.heatAcclimation === 'acclimated' && wbgt.wbgtC >= 18) {
    hydrationNote = `Heat acclimation boosts sweat output (~${sweatText}/hr) while conserving sodium — target ${hourlyFluidText}/hr and ${sodiumMgPerHr} mg/hr sodium.`;
  } else {
    hydrationNote = `Aim for ${hourlyFluidText}/hr (${totalFluidText} total) in small sips every 15–20 min with ${sodiumMgPerHr} mg/hr sodium.`;
  }

  let fuelingNote: string;
  if (carbsGPerHr === 0) {
    fuelingNote = 'No mid-run carbohydrates needed — normal pre-run meals cover glycogen demand.';
  } else if (carbsGPerHr <= 30) {
    fuelingNote = `Take ${carbsGPerHr} g/hr (~${totalCarbsG} g total; 1 gel or carb drink) to keep late-session pace crisp.`;
  } else if (carbsGPerHr <= 60) {
    fuelingNote = `Fuel early at ${carbsGPerHr} g/hr (~${totalCarbsG} g total; 1 gel every 25–30 min) regardless of temperature.`;
  } else {
    fuelingNote = `High-carb protocol: ${carbsGPerHr} g/hr (~${totalCarbsG} g total) using dual-source glucose/fructose gels or drink mix starting at 20–25 min.`;
  }

  return {
    sweatRateMlPerHr,
    fluidTargetMlPerHr,
    totalFluidMl,
    sodiumMgPerHr,
    totalSodiumMg,
    carbsGPerHr,
    totalCarbsG,
    electrolytePriority,
    hydrationNote,
    fuelingNote,
  };
}
