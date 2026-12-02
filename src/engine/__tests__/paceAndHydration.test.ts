import { describe, expect, it } from 'vitest';
import { computeHydrationPlan } from '../hydration';
import { computePaceAdjustment } from '../paceAdjuster';
import type { CurrentWeather, SessionType, WBGTResult } from '../types';
import {
  cToF,
  formatFluid,
  formatPace,
  formatPaceDelta,
  formatTempWithUnit,
  fToC,
  KM_PER_MILE,
  ML_PER_OZ,
  secPerKmToUnit,
  unitPaceToSecPerKm,
} from '../units';
import { assessWBGTRisk, computeWBGT } from '../wbgt';

function makeWeather(overrides: Partial<CurrentWeather> = {}): CurrentWeather {
  return {
    time: '2026-07-10T08:00',
    epochMs: Date.UTC(2026, 6, 10, 12, 0, 0),
    tempC: 18,
    apparentC: 18,
    dewPointC: 10,
    humidity: 55,
    windMs: 0,
    windGustsMs: 0,
    windDirDeg: 180,
    precipMm: 0,
    precipProb: 0,
    snowfallCm: 0,
    weatherCode: 0,
    cloudCover: 10,
    visibilityM: 16000,
    uvIndex: 4,
    pressureHPa: 1013.25,
    shortwaveWm2: 300,
    directWm2: null,
    diffuseWm2: null,
    isDay: true,
    airQuality: null,
    ...overrides,
  };
}

function makeSyntheticWbgt(wbgtC: number): WBGTResult {
  const wbgtF = Math.round(cToF(wbgtC) * 10) / 10;
  const risk = assessWBGTRisk(wbgtF);
  return {
    wbgtC,
    wbgtF,
    wbgtShadeC: Math.max(wbgtC - 2, -20),
    wbgtShadeF: Math.round(cToF(Math.max(wbgtC - 2, -20)) * 10) / 10,
    globeC: wbgtC + 4,
    wetBulbC: wbgtC - 1.5,
    solarZenithDeg: 35,
    wind2mMs: 1.5,
    method: 'liljegren',
    flag: risk.flag,
    riskLevel: risk.riskLevel,
    riskMessage: risk.riskMessage,
  };
}

describe('Pace Adjuster Engine', () => {
  it('increases heat slowdown monotonically with WBGT above ideal and reduces it when acclimated', () => {
    const profileBase = {
      referencePaceSecPerKm: 300, // 5:00/km
      unitSystem: 'metric' as const,
    };
    const session = { sessionType: 'tempo' as const, durationMin: 60 };

    // Below ideal (12°C WBGT) -> zero heat slowdown
    const cool = computePaceAdjustment({
      weather: makeWeather({ tempC: 10, windMs: 0 }),
      wbgt: makeSyntheticWbgt(10),
      dewPointC: 5,
      session,
      profile: { ...profileBase, heatAcclimation: 'unacclimated' },
    });
    expect(cool.heatSlowdownPct).toBe(0);
    expect(cool.heatDeltaSecPerKm).toBe(0);

    // Sweep WBGT 12°C -> 32°C in 2°C increments: strictly increasing above 12°C
    let prevPct = 0;
    let prevDelta = 0;
    for (let wbgtC = 14; wbgtC <= 32; wbgtC += 2) {
      const res = computePaceAdjustment({
        weather: makeWeather({ tempC: wbgtC + 2, windMs: 0 }),
        wbgt: makeSyntheticWbgt(wbgtC),
        dewPointC: Math.min(wbgtC - 2, 22),
        session,
        profile: { ...profileBase, heatAcclimation: 'unacclimated' },
      });

      expect(res.heatSlowdownPct).toBeGreaterThan(prevPct);
      expect(res.heatDeltaSecPerKm).toBeGreaterThan(prevDelta);
      expect(res.adjustedPaceSecPerKm).toBeGreaterThan(profileBase.referencePaceSecPerKm);
      prevPct = res.heatSlowdownPct;
      prevDelta = res.heatDeltaSecPerKm;
    }

    // Heat acclimation reduces heat slowdown substantially (~33% for acclimated, ~15% for partial)
    const hotWbgt = makeSyntheticWbgt(26);
    const hotWeather = makeWeather({ tempC: 30, humidity: 60, windMs: 0 });
    const unaccl = computePaceAdjustment({
      weather: hotWeather,
      wbgt: hotWbgt,
      dewPointC: 21,
      session,
      profile: { ...profileBase, heatAcclimation: 'unacclimated' },
    });
    const partial = computePaceAdjustment({
      weather: hotWeather,
      wbgt: hotWbgt,
      dewPointC: 21,
      session,
      profile: { ...profileBase, heatAcclimation: 'partial' },
    });
    const accl = computePaceAdjustment({
      weather: hotWeather,
      wbgt: hotWbgt,
      dewPointC: 21,
      session,
      profile: { ...profileBase, heatAcclimation: 'acclimated' },
    });

    expect(accl.heatSlowdownPct).toBeLessThan(partial.heatSlowdownPct);
    expect(partial.heatSlowdownPct).toBeLessThan(unaccl.heatSlowdownPct);
    expect(accl.heatDeltaSecPerKm).toBeLessThan(unaccl.heatDeltaSecPerKm);
    expect(accl.heatSlowdownPct / unaccl.heatSlowdownPct).toBeCloseTo(0.67, 1);
  });

  it('models Davies aerodynamic wind cost with positive headwind slowdown, smaller tailwind boost, and minor crosswind cost', () => {
    const profile = {
      referencePaceSecPerKm: 270, // 4:30/km
      heatAcclimation: 'unacclimated' as const,
      unitSystem: 'metric' as const,
    };
    const session = { sessionType: 'easy' as const, durationMin: 45 };
    const coolWbgt = makeSyntheticWbgt(10);

    const calm = computePaceAdjustment({
      weather: makeWeather({ tempC: 12, windMs: 0 }),
      wbgt: coolWbgt,
      dewPointC: 5,
      session,
      profile,
    });
    expect(calm.headwindDeltaSecPerKm).toBe(0);
    expect(calm.tailwindDeltaSecPerKm).toBe(-0);
    expect(calm.crosswindDeltaSecPerKm).toBe(0);

    const breezy = computePaceAdjustment({
      weather: makeWeather({ tempC: 12, windMs: 6 }),
      wbgt: coolWbgt,
      dewPointC: 5,
      session,
      profile,
    });
    const windy = computePaceAdjustment({
      weather: makeWeather({ tempC: 12, windMs: 11 }),
      wbgt: coolWbgt,
      dewPointC: 5,
      session,
      profile,
    });

    // Headwind slows runner (+), tailwind helps (-) by a smaller magnitude, crosswind has minor cost (+)
    expect(breezy.headwindDeltaSecPerKm).toBeGreaterThan(0);
    expect(breezy.tailwindDeltaSecPerKm).toBeLessThan(0);
    expect(Math.abs(breezy.tailwindDeltaSecPerKm)).toBeLessThan(breezy.headwindDeltaSecPerKm);
    expect(breezy.crosswindDeltaSecPerKm).toBeGreaterThan(0);
    expect(breezy.crosswindDeltaSecPerKm).toBeLessThan(breezy.headwindDeltaSecPerKm);

    // Net out-and-back loop still incurs positive wind penalty
    expect(breezy.totalDeltaSecPerKm).toBeGreaterThan(0);

    // Higher wind amplifies headwind penalty monotonically
    expect(windy.headwindDeltaSecPerKm).toBeGreaterThan(breezy.headwindDeltaSecPerKm);
    expect(windy.crosswindDeltaSecPerKm).toBeGreaterThan(breezy.crosswindDeltaSecPerKm);
  });

  it('adds sub-freezing cold drag only below -5°C feels-like', () => {
    const profile = {
      referencePaceSecPerKm: 300,
      heatAcclimation: 'unacclimated' as const,
      unitSystem: 'metric' as const,
    };
    const session = { sessionType: 'easy' as const, durationMin: 45 };

    const mild = computePaceAdjustment({
      weather: makeWeather({ tempC: 2, windMs: 2 }),
      wbgt: makeSyntheticWbgt(0),
      dewPointC: -2,
      session,
      profile,
    });
    const frigid = computePaceAdjustment({
      weather: makeWeather({ tempC: -12, windMs: 6 }),
      wbgt: makeSyntheticWbgt(-12),
      dewPointC: -16,
      session,
      profile,
    });

    expect(mild.coldDeltaSecPerKm).toBe(0);
    expect(frigid.coldDeltaSecPerKm).toBeGreaterThan(0);
  });
});

describe('Imperial & Metric Unit Formatting Consistency', () => {
  it('formats pace and pace deltas consistently between canonical sec/km and Imperial /mi', () => {
    // 270 sec/km = 4:30/km; 270 * 1.609344 = 434.52 -> 435 sec/mi = 7:15/mi
    expect(formatPace(270, 'metric')).toBe('4:30/km');
    expect(formatPace(270, 'imperial')).toBe('7:15/mi');

    // 300 sec/km = 5:00/km; 300 * 1.609344 = 482.80 -> 483 sec/mi = 8:03/mi
    expect(formatPace(300, 'metric')).toBe('5:00/km');
    expect(formatPace(300, 'imperial')).toBe('8:03/mi');

    // Round-trip conversion consistency
    expect(unitPaceToSecPerKm(secPerKmToUnit(285, 'imperial'), 'imperial')).toBeCloseTo(285, 6);
    expect(secPerKmToUnit(10, 'imperial')).toBeCloseTo(10 * KM_PER_MILE, 6);

    // Pace delta formatting
    expect(formatPaceDelta(10, 'metric')).toBe('+10s/km');
    expect(formatPaceDelta(10, 'imperial')).toBe(`+${Math.round(10 * KM_PER_MILE)}s/mi`);
    expect(formatPaceDelta(-5, 'metric')).toBe('-5s/km');
    expect(formatPaceDelta(-5, 'imperial')).toBe(`${Math.round(-5 * KM_PER_MILE)}s/mi`);
    expect(formatPaceDelta(0, 'metric')).toBe('0s/km');
    expect(formatPaceDelta(0, 'imperial')).toBe('0s/mi');

    // Invalid guard
    expect(formatPace(0, 'metric')).toBe('—');
    expect(formatPace(Number.NaN, 'imperial')).toBe('—');
  });

  it('formats temperatures and fluid volumes consistently with canonical SI values', () => {
    expect(formatTempWithUnit(0, 'metric')).toBe('0°C');
    expect(formatTempWithUnit(0, 'imperial')).toBe('32°F');
    expect(formatTempWithUnit(20, 'metric')).toBe('20°C');
    expect(formatTempWithUnit(20, 'imperial')).toBe('68°F');
    expect(formatTempWithUnit(-40, 'metric')).toBe('-40°C');
    expect(formatTempWithUnit(-40, 'imperial')).toBe('-40°F');
    expect(formatTempWithUnit(20.5, 'metric', 1)).toBe('20.5°C');
    expect(formatTempWithUnit(20.5, 'imperial', 1)).toBe('68.9°F');
    expect(cToF(fToC(77))).toBeCloseTo(77, 6);

    // Fluid volumes: metric rounds to nearest 10 ml; imperial converts via ML_PER_OZ
    expect(formatFluid(500, 'metric')).toBe('500 ml');
    expect(formatFluid(500, 'imperial')).toBe(`${Math.round(500 / ML_PER_OZ)} oz`);
    expect(formatFluid(950, 'metric')).toBe('950 ml');
    expect(formatFluid(950, 'imperial')).toBe(`${Math.round(950 / ML_PER_OZ)} oz`);
    expect(formatFluid(754, 'metric')).toBe('750 ml');
    expect(formatFluid(Number.NaN, 'metric')).toBe('—');
  });
});

describe('Hydration, Electrolyte & Carbohydrate Fueling Engine', () => {
  it('increases sweat rate monotonically with WBGT and session intensity', () => {
    const profile = { heatAcclimation: 'unacclimated' as const, unitSystem: 'metric' as const };

    // Sweep WBGT from 8°C to 32°C
    const wbgtLevels = [8, 14, 20, 26, 32];
    const sweatByTemp = wbgtLevels.map(
      (wbgtC) =>
        computeHydrationPlan({
          weather: makeWeather({ tempC: wbgtC + 2, humidity: 60 }),
          wbgt: makeSyntheticWbgt(wbgtC),
          session: { sessionType: 'easy', durationMin: 60 },
          profile,
        }).sweatRateMlPerHr
    );
    for (let i = 1; i < sweatByTemp.length; i += 1) {
      expect(sweatByTemp[i]).toBeGreaterThan(sweatByTemp[i - 1]);
    }

    // Sweep intensity order: recovery < easy < long < tempo < intervals < race
    const orderedSessions: SessionType[] = ['recovery', 'easy', 'long', 'tempo', 'intervals', 'race'];
    const sweatByIntensity = orderedSessions.map(
      (sessionType) =>
        computeHydrationPlan({
          weather: makeWeather({ tempC: 24, humidity: 55 }),
          wbgt: makeSyntheticWbgt(22),
          session: { sessionType, durationMin: 60 },
          profile,
        }).sweatRateMlPerHr
    );
    for (let i = 1; i < sweatByIntensity.length; i += 1) {
      expect(sweatByIntensity[i]).toBeGreaterThan(sweatByIntensity[i - 1]);
    }
  });

  it('caps fluid target within GI absorption limits (<= 1000 ml/hr) even in extreme heat', () => {
    const extremeWbgt = computeWBGT({
      tempC: 38,
      humidity: 75,
      wind10mMs: 1,
      shortwaveWm2: 950,
      isDay: true,
    });
    const plan = computeHydrationPlan({
      weather: makeWeather({ tempC: 38, humidity: 75 }),
      wbgt: extremeWbgt,
      session: { sessionType: 'race', durationMin: 150 },
      profile: { heatAcclimation: 'acclimated', unitSystem: 'imperial' },
    });

    expect(plan.sweatRateMlPerHr).toBeGreaterThan(1500);
    expect(plan.fluidTargetMlPerHr).toBeLessThanOrEqual(1000);
    expect(plan.fluidTargetMlPerHr).toBeLessThanOrEqual(950);
    expect(plan.electrolytePriority).toBe('essential');
    expect(plan.totalFluidMl).toBeCloseTo(plan.fluidTargetMlPerHr * 2.5, -2);
  });

  it('models heat-acclimated sodium conservation (lower mg/hr sodium despite higher sweat rate)', () => {
    const hotWeather = makeWeather({ tempC: 29, humidity: 65 });
    const hotWbgt = makeSyntheticWbgt(26);
    const session = { sessionType: 'long' as const, durationMin: 90 };

    const unaccl = computeHydrationPlan({
      weather: hotWeather,
      wbgt: hotWbgt,
      session,
      profile: { heatAcclimation: 'unacclimated', unitSystem: 'metric' },
    });
    const partial = computeHydrationPlan({
      weather: hotWeather,
      wbgt: hotWbgt,
      session,
      profile: { heatAcclimation: 'partial', unitSystem: 'metric' },
    });
    const accl = computeHydrationPlan({
      weather: hotWeather,
      wbgt: hotWbgt,
      session,
      profile: { heatAcclimation: 'acclimated', unitSystem: 'metric' },
    });

    // Acclimated runners sweat slightly more (earlier onset) while conserving ~20% sodium
    expect(accl.sweatRateMlPerHr).toBeGreaterThan(unaccl.sweatRateMlPerHr);
    expect(accl.sodiumMgPerHr).toBeLessThan(partial.sodiumMgPerHr);
    expect(partial.sodiumMgPerHr).toBeLessThan(unaccl.sodiumMgPerHr);
    expect(accl.totalSodiumMg).toBeLessThan(unaccl.totalSodiumMg);
  });

  it('recommends carbohydrate fueling (g/hr) on 90m+ long runs even at freezing temperatures (-2°C / 28°F)', () => {
    const freezingWeather = makeWeather({ tempC: -2, apparentC: -6, humidity: 55 });
    const freezingWbgt = computeWBGT({
      tempC: -2,
      humidity: 55,
      wind10mMs: 3,
      shortwaveWm2: 150,
      isDay: true,
    });

    const freezingLong90 = computeHydrationPlan({
      weather: freezingWeather,
      wbgt: freezingWbgt,
      session: { sessionType: 'long', durationMin: 90 },
      profile: { heatAcclimation: 'unacclimated', unitSystem: 'imperial' },
    });

    expect(freezingLong90.carbsGPerHr).toBeGreaterThanOrEqual(60);
    expect(freezingLong90.totalCarbsG).toBeGreaterThanOrEqual(90);
    expect(freezingLong90.electrolytePriority).toBe('essential');

    // 150m winter marathon long run ramps to high-carb protocol (90 g/hr)
    const freezingLong150 = computeHydrationPlan({
      weather: freezingWeather,
      wbgt: freezingWbgt,
      session: { sessionType: 'long', durationMin: 150 },
      profile: { heatAcclimation: 'unacclimated', unitSystem: 'imperial' },
    });
    expect(freezingLong150.carbsGPerHr).toBeGreaterThanOrEqual(75);
    expect(freezingLong150.totalCarbsG).toBeGreaterThanOrEqual(180);

    // Short 35m easy run requires 0 mid-run carbs
    const shortEasy = computeHydrationPlan({
      weather: freezingWeather,
      wbgt: freezingWbgt,
      session: { sessionType: 'easy', durationMin: 35 },
      profile: { heatAcclimation: 'unacclimated', unitSystem: 'imperial' },
    });
    expect(shortEasy.carbsGPerHr).toBe(0);
    expect(shortEasy.totalCarbsG).toBe(0);
  });
});
