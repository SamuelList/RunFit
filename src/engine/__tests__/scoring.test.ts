import { describe, expect, it } from 'vitest';
import { computeHydrationPlan } from '../hydration';
import { computePaceAdjustment } from '../paceAdjuster';
import { applyBoldnessScaling, computeRunScore, SESSION_META } from '../scoring';
import { computeCoachGuidance } from '../surfaceAndCoach';
import type {
  CurrentWeather,
  HourlyWeatherPoint,
  RunnerProfile,
  SessionContext,
  SessionType,
} from '../types';
import { fToC } from '../units';

const BASE_EPOCH = Date.UTC(2026, 4, 15, 14, 0, 0); // 2026-05-15 14:00 UTC

function makeWeather(overrides: Partial<CurrentWeather> = {}): CurrentWeather {
  return {
    time: '2026-05-15T09:00',
    epochMs: BASE_EPOCH,
    tempC: 11,
    apparentC: 10.5,
    dewPointC: 5,
    humidity: 50,
    windMs: 2.0,
    windGustsMs: 3.5,
    windDirDeg: 180,
    precipMm: 0,
    precipProb: 0,
    snowfallCm: 0,
    weatherCode: 1,
    cloudCover: 25,
    visibilityM: 16000,
    uvIndex: 2,
    pressureHPa: 1013.25,
    shortwaveWm2: 200,
    directWm2: null,
    diffuseWm2: null,
    isDay: true,
    airQuality: {
      usAqi: 28,
      pm25: 6,
      pm10: 12,
      ozone: 45,
      grassPollen: null,
      birchPollen: null,
      ragweedPollen: null,
      alderPollen: null,
    },
    ...overrides,
  };
}

function makeHourlyPoint(hourOffset: number, overrides: Partial<HourlyWeatherPoint> = {}): HourlyWeatherPoint {
  const base = makeWeather(overrides);
  const epochMs = BASE_EPOCH + hourOffset * 3600 * 1000;
  const localHour = (9 + hourOffset) % 24;
  return {
    ...base,
    time: `2026-05-15T${String(localHour).padStart(2, '0')}:00`,
    epochMs,
    localHour,
    localDateKey: '2026-05-15',
    ...overrides,
  };
}

const DEFAULT_PROFILE: Pick<
  RunnerProfile,
  'unitSystem' | 'heatAcclimation' | 'runnerBoldness' | 'coldHands' | 'referencePaceSecPerKm'
> = {
  unitSystem: 'imperial',
  heatAcclimation: 'unacclimated',
  runnerBoldness: 0,
  coldHands: false,
  referencePaceSecPerKm: 300,
};

describe('RunFit 2.0 Physiological Scoring Engine', () => {
  describe('Continuity regression across 44°F–62°F thermal transition', () => {
    it.each<SessionType>(['recovery', 'easy', 'long', 'tempo', 'intervals', 'race'])(
      'has no abrupt discontinuity (every 1°F step changes rawScore by <= 4 pts) for %s runs',
      (sessionType) => {
        const session: SessionContext = { sessionType, durationMin: 50 };
        const scores: Array<{ f: number; rawScore: number }> = [];

        for (let f = 44; f <= 62; f += 1) {
          const tempC = fToC(f);
          const result = computeRunScore({
            current: makeWeather({
              tempC,
              apparentC: tempC,
              humidity: 50,
              windMs: 2.0,
              windGustsMs: 3.0,
              shortwaveWm2: 220,
              uvIndex: 2,
            }),
            session,
            profile: DEFAULT_PROFILE,
          });
          scores.push({ f, rawScore: result.rawScore });
        }

        for (let i = 1; i < scores.length; i += 1) {
          const delta = Math.abs(scores[i].rawScore - scores[i - 1].rawScore);
          expect(
            delta,
            `Discontinuity for ${sessionType} between ${scores[i - 1].f}°F (${scores[i - 1].rawScore}) and ${scores[i].f}°F (${scores[i].rawScore})`
          ).toBeLessThanOrEqual(4);
        }
      }
    );
  });

  describe('Session thermal optima & heat sensitivity', () => {
    it('peaks cooler for race/intervals than easy/recovery and penalizes them more in high WBGT', () => {
      // Metadata optima ordering
      expect(SESSION_META.race.idealTempC).toBeLessThan(SESSION_META.easy.idealTempC);
      expect(SESSION_META.intervals.idealTempC).toBeLessThan(SESSION_META.recovery.idealTempC);

      // Find peak temperature (in °F) for each session across 30°F..68°F
      const peakTempF = (sessionType: SessionType): number => {
        let bestF = 50;
        let bestScore = -1;
        for (let f = 30; f <= 68; f += 1) {
          const tempC = fToC(f);
          const res = computeRunScore({
            current: makeWeather({
              tempC,
              apparentC: tempC,
              humidity: 45,
              windMs: 1.5,
              windGustsMs: 2.0,
              shortwaveWm2: 150,
              uvIndex: 1,
            }),
            session: { sessionType, durationMin: 45 },
            profile: DEFAULT_PROFILE,
          });
          if (res.rawScore > bestScore) {
            bestScore = res.rawScore;
            bestF = f;
          }
        }
        return bestF;
      };

      const racePeak = peakTempF('race');
      const intervalsPeak = peakTempF('intervals');
      const easyPeak = peakTempF('easy');
      const recoveryPeak = peakTempF('recovery');

      expect(racePeak).toBeLessThan(easyPeak);
      expect(intervalsPeak).toBeLessThan(recoveryPeak);

      // High WBGT hot sunny day: race & intervals suffer steeper thermal penalties & lower scores
      const hotWeather = makeWeather({
        tempC: 30,
        apparentC: 33,
        humidity: 65,
        windMs: 1.5,
        windGustsMs: 2.5,
        shortwaveWm2: 750,
        cloudCover: 10,
        uvIndex: 7,
      });

      const hotRace = computeRunScore({
        current: hotWeather,
        session: { sessionType: 'race', durationMin: 45 },
        profile: DEFAULT_PROFILE,
      });
      const hotIntervals = computeRunScore({
        current: hotWeather,
        session: { sessionType: 'intervals', durationMin: 45 },
        profile: DEFAULT_PROFILE,
      });
      const hotEasy = computeRunScore({
        current: hotWeather,
        session: { sessionType: 'easy', durationMin: 45 },
        profile: DEFAULT_PROFILE,
      });
      const hotRecovery = computeRunScore({
        current: hotWeather,
        session: { sessionType: 'recovery', durationMin: 45 },
        profile: DEFAULT_PROFILE,
      });

      const thermalPenalty = (res: ReturnType<typeof computeRunScore>) =>
        res.factors.find((f) => f.key === 'thermal')!.penalty;

      expect(thermalPenalty(hotRace)).toBeGreaterThan(thermalPenalty(hotEasy));
      expect(thermalPenalty(hotIntervals)).toBeGreaterThan(thermalPenalty(hotEasy));
      expect(thermalPenalty(hotEasy)).toBeGreaterThan(thermalPenalty(hotRecovery));
      expect(hotRace.rawScore).toBeLessThan(hotEasy.rawScore);
      expect(hotIntervals.rawScore).toBeLessThan(hotRecovery.rawScore);
    });
  });

  describe('Air Quality scoring tiers', () => {
    it('gives 0 penalty for US AQI <= 50, moderate-high at AQI 125, and severe at AQI 185', () => {
      const evalWithAqi = (usAqi: number) =>
        computeRunScore({
          current: makeWeather({
            tempC: 11,
            humidity: 45,
            windMs: 2.0,
            shortwaveWm2: 150,
            airQuality: {
              usAqi,
              pm25: usAqi > 100 ? 55 : 7,
              pm10: null,
              ozone: null,
              grassPollen: null,
              birchPollen: null,
              ragweedPollen: null,
              alderPollen: null,
            },
          }),
          session: { sessionType: 'easy', durationMin: 45 },
          profile: DEFAULT_PROFILE,
        });

      const clean = evalWithAqi(35);
      const boundary = evalWithAqi(50);
      const usg = evalWithAqi(125);
      const unhealthy = evalWithAqi(185);

      const getAqiFactor = (res: ReturnType<typeof computeRunScore>) =>
        res.factors.find((f) => f.key === 'airQuality');

      expect(getAqiFactor(clean)?.penalty).toBe(0);
      expect(getAqiFactor(boundary)?.penalty).toBe(0);

      const usgFactor = getAqiFactor(usg)!;
      expect(usgFactor).toBeDefined();
      expect(usgFactor.valueDisplay).toBe('AQI 125');
      expect(usgFactor.penalty).toBeGreaterThanOrEqual(12);
      expect(usgFactor.penalty).toBeLessThanOrEqual(28);
      expect(usgFactor.impact).toBe('high');

      const unhealthyFactor = getAqiFactor(unhealthy)!;
      expect(unhealthyFactor).toBeDefined();
      expect(unhealthyFactor.valueDisplay).toBe('AQI 185');
      expect(unhealthyFactor.penalty).toBeGreaterThanOrEqual(35);
      expect(unhealthyFactor.impact).toBe('critical');

      expect(clean.rawScore).toBeGreaterThan(usg.rawScore);
      expect(usg.rawScore).toBeGreaterThan(unhealthy.rawScore);
      expect(unhealthy.dominantStress).toBe('aqi');
    });
  });

  describe('Severe weather hazards & coach danger warnings', () => {
    it('inflicts severe precipitation penalty and danger lightning warning for thunderstorm (WMO 95)', () => {
      const stormWeather = makeWeather({
        tempC: 18,
        apparentC: 18,
        humidity: 80,
        precipProb: 90,
        precipMm: 6.5,
        weatherCode: 95,
        cloudCover: 95,
        shortwaveWm2: 50,
      });
      const session: SessionContext = { sessionType: 'easy', durationMin: 45 };
      const score = computeRunScore({
        current: stormWeather,
        session,
        profile: DEFAULT_PROFILE,
      });
      const precipFactor = score.factors.find((f) => f.key === 'precipitation')!;
      expect(precipFactor.penalty).toBeGreaterThanOrEqual(45);
      expect(precipFactor.impact).toBe('critical');
      expect(score.rawScore).toBeLessThanOrEqual(45);

      const pace = computePaceAdjustment({
        weather: stormWeather,
        wbgt: score.wbgt,
        dewPointC: score.dewPointC,
        session,
        profile: DEFAULT_PROFILE,
      });
      const hydration = computeHydrationPlan({
        weather: stormWeather,
        wbgt: score.wbgt,
        session,
        profile: DEFAULT_PROFILE,
      });
      const coach = computeCoachGuidance({
        weather: stormWeather,
        score,
        pace,
        hydration,
        session,
        profile: DEFAULT_PROFILE,
      });

      expect(coach.surfaceSeverity).toBe('danger');
      expect(coach.warnings.some((w) => w.type === 'lightning' && w.severity === 'danger')).toBe(
        true
      );
    });

    it('inflicts severe precipitation/surface penalty and danger ice warning for freezing rain (WMO 66)', () => {
      const iceWeather = makeWeather({
        tempC: -1.0,
        apparentC: -4.5,
        humidity: 92,
        windMs: 3.5,
        precipProb: 85,
        precipMm: 2.5,
        weatherCode: 66,
        cloudCover: 100,
        shortwaveWm2: 40,
      });
      const session: SessionContext = { sessionType: 'easy', durationMin: 45 };
      const score = computeRunScore({
        current: iceWeather,
        session,
        profile: DEFAULT_PROFILE,
      });
      const precipFactor = score.factors.find((f) => f.key === 'precipitation')!;
      expect(precipFactor.penalty).toBeGreaterThanOrEqual(40);
      expect(precipFactor.impact).toBe('critical');
      expect(score.rawScore).toBeLessThanOrEqual(50);

      const pace = computePaceAdjustment({
        weather: iceWeather,
        wbgt: score.wbgt,
        dewPointC: score.dewPointC,
        session,
        profile: DEFAULT_PROFILE,
      });
      const hydration = computeHydrationPlan({
        weather: iceWeather,
        wbgt: score.wbgt,
        session,
        profile: DEFAULT_PROFILE,
      });
      const coach = computeCoachGuidance({
        weather: iceWeather,
        score,
        pace,
        hydration,
        session,
        profile: DEFAULT_PROFILE,
      });

      expect(coach.surfaceSeverity).toBe('danger');
      expect(coach.warnings.some((w) => w.type === 'ice' && w.severity === 'danger')).toBe(true);
    });
  });

  describe('Heat acclimation impact', () => {
    it('scores acclimated higher than unacclimated at ~75°F WBGT, while identical in cool 48°F weather', () => {
      // Hot weather targeting WBGT ~75°F (~24°C)
      const hotWeather = makeWeather({
        tempC: 27,
        apparentC: 28,
        humidity: 60,
        windMs: 2.0,
        shortwaveWm2: 650,
        cloudCover: 15,
        uvIndex: 6,
      });
      const session: SessionContext = { sessionType: 'tempo', durationMin: 50 };

      const unacclHot = computeRunScore({
        current: hotWeather,
        session,
        profile: { ...DEFAULT_PROFILE, heatAcclimation: 'unacclimated' },
      });
      const partialHot = computeRunScore({
        current: hotWeather,
        session,
        profile: { ...DEFAULT_PROFILE, heatAcclimation: 'partial' },
      });
      const acclHot = computeRunScore({
        current: hotWeather,
        session,
        profile: { ...DEFAULT_PROFILE, heatAcclimation: 'acclimated' },
      });

      expect(unacclHot.wbgt.wbgtF).toBeGreaterThanOrEqual(73);
      expect(unacclHot.wbgt.wbgtF).toBeLessThanOrEqual(82);
      expect(acclHot.rawScore).toBeGreaterThan(partialHot.rawScore);
      expect(partialHot.rawScore).toBeGreaterThan(unacclHot.rawScore);

      // Cool 48°F (~8.9°C) weather: acclimation has zero effect
      const coolWeather = makeWeather({
        tempC: fToC(48),
        apparentC: fToC(48),
        humidity: 50,
        windMs: 2.0,
        shortwaveWm2: 180,
        uvIndex: 2,
      });

      const unacclCool = computeRunScore({
        current: coolWeather,
        session,
        profile: { ...DEFAULT_PROFILE, heatAcclimation: 'unacclimated' },
      });
      const acclCool = computeRunScore({
        current: coolWeather,
        session,
        profile: { ...DEFAULT_PROFILE, heatAcclimation: 'acclimated' },
      });

      expect(acclCool.rawScore).toBe(unacclCool.rawScore);
      expect(acclCool.displayScore).toBe(unacclCool.displayScore);
    });
  });

  describe('Runner Boldness exact scaling preservation', () => {
    it('preserves exact ±10% per notch display scaling clamped to [1, 100]', () => {
      expect(applyBoldnessScaling(60, 0)).toBe(60);
      expect(applyBoldnessScaling(60, 1)).toBe(66);
      expect(applyBoldnessScaling(60, 2)).toBe(72);
      expect(applyBoldnessScaling(60, -1)).toBe(54);
      expect(applyBoldnessScaling(60, -2)).toBe(48);

      // Clamping bounds
      expect(applyBoldnessScaling(95, 2)).toBe(100);
      expect(applyBoldnessScaling(100, 2)).toBe(100);
      expect(applyBoldnessScaling(1, -2)).toBe(1);
      expect(applyBoldnessScaling(0, 2)).toBe(0);

      // Verify computeRunScore keeps rawScore invariant and scales displayScore
      const warmWeather = makeWeather({
        tempC: 26,
        humidity: 65,
        windMs: 1.5,
        shortwaveWm2: 500,
      });
      const neutral = computeRunScore({
        current: warmWeather,
        session: { sessionType: 'easy', durationMin: 45 },
        profile: { ...DEFAULT_PROFILE, runnerBoldness: 0 },
      });
      const bold = computeRunScore({
        current: warmWeather,
        session: { sessionType: 'easy', durationMin: 45 },
        profile: { ...DEFAULT_PROFILE, runnerBoldness: 2 },
      });
      const cautious = computeRunScore({
        current: warmWeather,
        session: { sessionType: 'easy', durationMin: 45 },
        profile: { ...DEFAULT_PROFILE, runnerBoldness: -2 },
      });

      expect(bold.rawScore).toBe(neutral.rawScore);
      expect(cautious.rawScore).toBe(neutral.rawScore);
      expect(bold.displayScore).toBe(applyBoldnessScaling(neutral.rawScore, 2));
      expect(cautious.displayScore).toBe(applyBoldnessScaling(neutral.rawScore, -2));
    });
  });

  describe('Duration window blending across future hours', () => {
    it('penalizes a 2-hour long run facing an incoming storm in hours 1–2 compared to a 30-min easy run', () => {
      const niceNow = makeWeather({
        tempC: 11,
        apparentC: 11,
        humidity: 50,
        windMs: 2.0,
        precipProb: 5,
        precipMm: 0,
        weatherCode: 1,
        shortwaveWm2: 200,
      });

      const futureStorm: HourlyWeatherPoint[] = [
        makeHourlyPoint(1, {
          tempC: 11,
          precipProb: 90,
          precipMm: 8.0,
          weatherCode: 95,
          windMs: 8.5,
          windGustsMs: 14,
        }),
        makeHourlyPoint(2, {
          tempC: 10,
          precipProb: 85,
          precipMm: 6.0,
          weatherCode: 65,
          windMs: 7.5,
          windGustsMs: 12,
        }),
      ];

      const shortEasy = computeRunScore({
        current: niceNow,
        futureHours: futureStorm,
        session: { sessionType: 'easy', durationMin: 30 },
        profile: DEFAULT_PROFILE,
      });
      const longRun = computeRunScore({
        current: niceNow,
        futureHours: futureStorm,
        session: { sessionType: 'long', durationMin: 120 },
        profile: DEFAULT_PROFILE,
      });

      expect(shortEasy.rawScore).toBeGreaterThanOrEqual(85);
      expect(longRun.rawScore).toBeLessThan(shortEasy.rawScore - 25);
      expect(longRun.peakPrecipProb).toBe(90);
      expect(longRun.totalPrecipMm).toBeGreaterThan(5);
    });

    it('penalizes a 2-hour long run facing a +15°F heat spike in hours 1–2 compared to a 30-min easy run', () => {
      const coolStart = makeWeather({
        tempC: fToC(58),
        apparentC: fToC(58),
        humidity: 55,
        windMs: 1.5,
        shortwaveWm2: 300,
        uvIndex: 3,
      });

      const futureHeatSpike: HourlyWeatherPoint[] = [
        makeHourlyPoint(1, {
          tempC: fToC(73), // +15°F jump
          apparentC: fToC(75),
          humidity: 60,
          windMs: 1.5,
          shortwaveWm2: 750,
          uvIndex: 7,
        }),
        makeHourlyPoint(2, {
          tempC: fToC(78), // +20°F jump
          apparentC: fToC(81),
          humidity: 60,
          windMs: 1.5,
          shortwaveWm2: 850,
          uvIndex: 8,
        }),
      ];

      const shortEasy = computeRunScore({
        current: coolStart,
        futureHours: futureHeatSpike,
        session: { sessionType: 'easy', durationMin: 30 },
        profile: DEFAULT_PROFILE,
      });
      const longRun = computeRunScore({
        current: coolStart,
        futureHours: futureHeatSpike,
        session: { sessionType: 'long', durationMin: 120 },
        profile: DEFAULT_PROFILE,
      });
      const longEasy = computeRunScore({
        current: coolStart,
        futureHours: futureHeatSpike,
        session: { sessionType: 'easy', durationMin: 120 },
        profile: DEFAULT_PROFILE,
      });

      expect(longRun.rawScore).toBeLessThan(shortEasy.rawScore);
      expect(longEasy.rawScore).toBeLessThan(shortEasy.rawScore);
      expect(longRun.tempSwingC).toBeGreaterThanOrEqual(8);
    });
  });
});
