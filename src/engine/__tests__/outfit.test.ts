import { describe, expect, it } from 'vitest';
import { GEAR_CATALOG } from '../gearCatalog';
import { computeHandsLevel, computeKitRecommendation } from '../outfit';
import type {
  CurrentWeather,
  HourlyWeatherPoint,
  RecommendedGearItem,
  RunnerProfile,
  SessionType,
} from '../types';
import { fToC } from '../units';

const BASE_EPOCH = Date.UTC(2026, 2, 15, 13, 0, 0);

function makeWeather(overrides: Partial<CurrentWeather> = {}): CurrentWeather {
  return {
    time: '2026-03-15T08:00',
    epochMs: BASE_EPOCH,
    tempC: 12,
    apparentC: 12,
    dewPointC: 5,
    humidity: 50,
    windMs: 2.5,
    windGustsMs: 4.0,
    windDirDeg: 200,
    precipMm: 0,
    precipProb: 0,
    snowfallCm: 0,
    weatherCode: 1,
    cloudCover: 20,
    visibilityM: 16000,
    uvIndex: 2,
    pressureHPa: 1013.25,
    shortwaveWm2: 200,
    directWm2: null,
    diffuseWm2: null,
    isDay: true,
    airQuality: null,
    ...overrides,
  };
}

function makeHourlyPoint(
  hourOffset: number,
  overrides: Partial<HourlyWeatherPoint> = {}
): HourlyWeatherPoint {
  const base = makeWeather(overrides);
  const localHour = (8 + hourOffset) % 24;
  return {
    ...base,
    time: `2026-03-15T${String(localHour).padStart(2, '0')}:00`,
    epochMs: BASE_EPOCH + hourOffset * 3600 * 1000,
    localHour,
    localDateKey: '2026-03-15',
    ...overrides,
  };
}

const DEFAULT_PROFILE: Pick<
  RunnerProfile,
  'gender' | 'coldHands' | 'tempSensitivity' | 'unitSystem' | 'heatAcclimation'
> = {
  gender: 'Male',
  coldHands: false,
  tempSensitivity: 0,
  unitSystem: 'imperial',
  heatAcclimation: 'partial',
};

const keysOf = (items: RecommendedGearItem[]): string[] => items.map((i) => i.key);

describe('Outfit & Kit Recommendation Engine', () => {
  describe('Legacy bug regressions', () => {
    it('defines GEAR_CATALOG.vest.name as "Running Vest" and never "Short-sleeve tech tee"', () => {
      expect(GEAR_CATALOG.vest).toBeDefined();
      expect(GEAR_CATALOG.vest.name).toBe('Running Vest');
      expect(GEAR_CATALOG.vest.name.toLowerCase()).not.toContain('short-sleeve');
      expect(GEAR_CATALOG.vest.category).toBe('outerwear');
    });

    it('ensures coldHands: true triggers equal or warmer hand protection than coldHands: false across -15°C to +20°C (strict monotonicity)', () => {
      let prevColdLevel = 4;
      let prevStdLevel = 4;
      let sawStrictlyWarmer = false;

      for (let t = -15; t <= 20; t += 1) {
        const directCold = computeHandsLevel(t, true);
        const directStd = computeHandsLevel(t, false);
        expect(directCold, `computeHandsLevel(${t}, true) >= false`).toBeGreaterThanOrEqual(
          directStd
        );
        // Strictly monotonic non-increasing as temperature warms
        expect(directCold, `coldHands monotonicity at ${t}°C`).toBeLessThanOrEqual(prevColdLevel);
        expect(directStd, `standard monotonicity at ${t}°C`).toBeLessThanOrEqual(prevStdLevel);
        prevColdLevel = directCold;
        prevStdLevel = directStd;

        if (directCold > directStd) sawStrictlyWarmer = true;

        const weather = makeWeather({
          tempC: t,
          apparentC: t,
          shortwaveWm2: 0,
          uvIndex: 0,
          isDay: false,
        });
        const kitCold = computeKitRecommendation({
          weather,
          session: { sessionType: 'easy', durationMin: 45 },
          profile: { ...DEFAULT_PROFILE, coldHands: true },
        });
        const kitStd = computeKitRecommendation({
          weather,
          session: { sessionType: 'easy', durationMin: 45 },
          profile: { ...DEFAULT_PROFILE, coldHands: false },
        });

        expect(
          kitCold.handsLevel,
          `kit handsLevel with coldHands=true >= false at ${t}°C`
        ).toBeGreaterThanOrEqual(kitStd.handsLevel);
      }

      // Sanity check that coldHands genuinely upgrades protection across intermediate cool temps
      expect(sawStrictlyWarmer).toBe(true);
    });

    it('NEVER pairs arm_sleeves with long_sleeve, thermal_base, light_jacket, insulated_jacket, rain_shell, or windbreaker', () => {
      const forbiddenWithArmSleeves = [
        'long_sleeve',
        'thermal_base',
        'light_jacket',
        'insulated_jacket',
        'rain_shell',
        'windbreaker',
      ];
      const sessions: SessionType[] = ['recovery', 'easy', 'tempo', 'race'];

      for (let t = -10; t <= 26; t += 2) {
        for (const sessionType of sessions) {
          for (const windyOrRainy of ['dry', 'windy', 'rainy', 'warming_uv'] as const) {
            const weather = makeWeather({
              tempC: t,
              apparentC: t,
              windMs: windyOrRainy === 'windy' ? 9 : 2,
              windGustsMs: windyOrRainy === 'windy' ? 14 : 3,
              precipMm: windyOrRainy === 'rainy' ? 2.0 : 0,
              precipProb: windyOrRainy === 'rainy' ? 80 : 0,
              weatherCode: windyOrRainy === 'rainy' ? 61 : 1,
              uvIndex: windyOrRainy === 'warming_uv' ? 8 : 2,
              shortwaveWm2: windyOrRainy === 'warming_uv' ? 650 : 200,
            });
            const futureHours =
              windyOrRainy === 'warming_uv'
                ? [makeHourlyPoint(1, { tempC: t + 6, apparentC: t + 6, uvIndex: 8 })]
                : undefined;

            const rec = computeKitRecommendation({
              weather,
              futureHours,
              session: { sessionType, durationMin: 60 },
              profile: DEFAULT_PROFILE,
            });

            for (const kit of [rec.performance, rec.comfort]) {
              const keys = keysOf(kit);
              if (keys.includes('arm_sleeves')) {
                for (const forbidden of forbiddenWithArmSleeves) {
                  expect(
                    keys,
                    `arm_sleeves illegally paired with ${forbidden} at ${t}°C (${sessionType}, ${windyOrRainy})`
                  ).not.toContain(forbidden);
                }
              }
            }
          }
        }
      }

      // Positive check: arm_sleeves CAN be recommended with a short-sleeve top on a cool-to-warm swing
      const swingRec = computeKitRecommendation({
        weather: makeWeather({ tempC: 11, apparentC: 11, shortwaveWm2: 250, uvIndex: 3 }),
        futureHours: [makeHourlyPoint(1, { tempC: 17, apparentC: 17 })],
        session: { sessionType: 'easy', durationMin: 75 },
        profile: DEFAULT_PROFILE,
      });
      expect(keysOf(swingRec.performance)).toContain('short_sleeve');
      expect(keysOf(swingRec.performance)).toContain('arm_sleeves');
    });

    it('includes energy_nutrition on a 90-minute long run even at 25°F (-4°C)', () => {
      const frigidTempC = fToC(25); // ~ -3.9°C
      const rec = computeKitRecommendation({
        weather: makeWeather({
          tempC: frigidTempC,
          apparentC: frigidTempC - 3,
          windMs: 3.5,
          shortwaveWm2: 120,
        }),
        session: { sessionType: 'long', durationMin: 90 },
        profile: DEFAULT_PROFILE,
      });

      expect(keysOf(rec.performance)).toContain('energy_nutrition');
      expect(keysOf(rec.comfort)).toContain('energy_nutrition');
    });

    it('enforces headwear and outerwear mutual-exclusion invariants across weather extremes', () => {
      // Rain + bright sun / high UV: brim_cap must exclude cap
      const sunShower = computeKitRecommendation({
        weather: makeWeather({
          tempC: 15,
          apparentC: 15,
          precipMm: 1.5,
          precipProb: 80,
          weatherCode: 80,
          uvIndex: 7,
          shortwaveWm2: 550,
          isDay: true,
        }),
        session: { sessionType: 'easy', durationMin: 50 },
        profile: DEFAULT_PROFILE,
      });
      for (const kit of [sunShower.performance, sunShower.comfort]) {
        const keys = keysOf(kit);
        expect(keys).toContain('brim_cap');
        expect(keys).not.toContain('cap');
      }

      // Rain + high wind: rain_shell must exclude windbreaker
      const windyRain = computeKitRecommendation({
        weather: makeWeather({
          tempC: 9,
          apparentC: 7,
          windMs: 10,
          windGustsMs: 16,
          precipMm: 2.5,
          precipProb: 85,
          weatherCode: 63,
        }),
        session: { sessionType: 'easy', durationMin: 50 },
        profile: DEFAULT_PROFILE,
      });
      for (const kit of [windyRain.performance, windyRain.comfort]) {
        const keys = keysOf(kit);
        expect(keys).toContain('rain_shell');
        expect(keys).not.toContain('windbreaker');
      }

      // Extreme arctic cold: insulated_jacket must exclude light_jacket (and windbreaker/vest)
      const arctic = computeKitRecommendation({
        weather: makeWeather({
          tempC: -16,
          apparentC: -22,
          windMs: 8,
          windGustsMs: 13,
          isDay: false,
        }),
        session: { sessionType: 'easy', durationMin: 50 },
        profile: DEFAULT_PROFILE,
      });
      for (const kit of [arctic.performance, arctic.comfort]) {
        const keys = keysOf(kit);
        expect(keys).toContain('insulated_jacket');
        expect(keys).not.toContain('light_jacket');
        expect(keys).not.toContain('windbreaker');
        expect(keys).not.toContain('vest');
      }
    });
  });

  describe('Pro-runner telemetry rules & catalog integrity', () => {
    it('adds headlamp and reflective_vest automatically for night/dark/twilight runs', () => {
      const darkTwilightRec = computeKitRecommendation({
        weather: makeWeather({ tempC: 14, apparentC: 14, isDay: true }),
        session: { sessionType: 'easy', durationMin: 45 },
        profile: DEFAULT_PROFILE,
        isDarkOrTwilight: true,
      });

      for (const kit of [darkTwilightRec.performance, darkTwilightRec.comfort]) {
        expect(keysOf(kit)).toContain('headlamp');
        expect(keysOf(kit)).toContain('reflective_vest');
      }

      // Bright midday run does NOT add headlamp or reflective_vest
      const brightDayRec = computeKitRecommendation({
        weather: makeWeather({ tempC: 14, apparentC: 14, isDay: true }),
        session: { sessionType: 'easy', durationMin: 45 },
        profile: DEFAULT_PROFILE,
        isDarkOrTwilight: false,
      });
      expect(keysOf(brightDayRec.performance)).not.toContain('headlamp');
      expect(keysOf(brightDayRec.performance)).not.toContain('reflective_vest');
    });

    it('adds traction_spikes for freezing rain/ice and trail_shoes for snow', () => {
      const freezingRainRec = computeKitRecommendation({
        weather: makeWeather({
          tempC: -1,
          apparentC: -4,
          precipMm: 1.5,
          precipProb: 85,
          weatherCode: 66, // Light Freezing Rain
        }),
        session: { sessionType: 'easy', durationMin: 45 },
        profile: DEFAULT_PROFILE,
      });
      for (const kit of [freezingRainRec.performance, freezingRainRec.comfort]) {
        expect(keysOf(kit)).toContain('traction_spikes');
      }

      const snowRec = computeKitRecommendation({
        weather: makeWeather({
          tempC: -3,
          apparentC: -6,
          precipMm: 1.2,
          snowfallCm: 2.0,
          precipProb: 80,
          weatherCode: 73, // Moderate Snow
        }),
        session: { sessionType: 'easy', durationMin: 45 },
        profile: DEFAULT_PROFILE,
      });
      for (const kit of [snowRec.performance, snowRec.comfort]) {
        expect(keysOf(kit)).toContain('trail_shoes');
      }
    });

    it('adds electrolytes and cooling_bandana in high WBGT (>= 75°F)', () => {
      const hotRec = computeKitRecommendation({
        weather: makeWeather({
          tempC: 30,
          apparentC: 33,
          humidity: 65,
          shortwaveWm2: 750,
          uvIndex: 8,
        }),
        session: { sessionType: 'easy', durationMin: 45 },
        profile: { ...DEFAULT_PROFILE, heatAcclimation: 'partial' },
        wbgtF: 75,
      });

      for (const kit of [hotRec.performance, hotRec.comfort]) {
        expect(keysOf(kit)).toContain('electrolytes');
        expect(keysOf(kit)).toContain('cooling_bandana');
      }

      // Even for fully acclimated runners, high WBGT (>= 76°F) adds both
      const hotAcclRec = computeKitRecommendation({
        weather: makeWeather({ tempC: 32, apparentC: 36, humidity: 70, shortwaveWm2: 800 }),
        session: { sessionType: 'easy', durationMin: 45 },
        profile: { ...DEFAULT_PROFILE, heatAcclimation: 'acclimated' },
        wbgtF: 78,
      });
      expect(keysOf(hotAcclRec.performance)).toContain('electrolytes');
      expect(keysOf(hotAcclRec.performance)).toContain('cooling_bandana');
    });

    it('emits a non-null tempSwingWarning when mid-run temp swings >= 5°C across futureHours', () => {
      const warmingRun = computeKitRecommendation({
        weather: makeWeather({ tempC: 8, apparentC: 8 }),
        futureHours: [
          makeHourlyPoint(1, { tempC: 11, apparentC: 11 }),
          makeHourlyPoint(2, { tempC: 14, apparentC: 14 }), // +6°C rise
        ],
        session: { sessionType: 'long', durationMin: 120 },
        profile: DEFAULT_PROFILE,
      });
      expect(warmingRun.tempSwingWarning).not.toBeNull();
      expect(warmingRun.tempSwingWarning).toMatch(/rises/i);

      const coolingRun = computeKitRecommendation({
        weather: makeWeather({ tempC: 16, apparentC: 16 }),
        futureHours: [
          makeHourlyPoint(1, { tempC: 13, apparentC: 13 }),
          makeHourlyPoint(2, { tempC: 10, apparentC: 10 }), // -6°C drop
        ],
        session: { sessionType: 'long', durationMin: 120 },
        profile: DEFAULT_PROFILE,
      });
      expect(coolingRun.tempSwingWarning).not.toBeNull();
      expect(coolingRun.tempSwingWarning).toMatch(/drops/i);

      const steadyRun = computeKitRecommendation({
        weather: makeWeather({ tempC: 14, apparentC: 14 }),
        futureHours: [
          makeHourlyPoint(1, { tempC: 14.5, apparentC: 14.5 }),
          makeHourlyPoint(2, { tempC: 15, apparentC: 15 }),
        ],
        session: { sessionType: 'long', durationMin: 120 },
        profile: DEFAULT_PROFILE,
      });
      expect(steadyRun.tempSwingWarning).toBeNull();
    });

    it('guarantees every recommended item across diverse conditions has a valid key in GEAR_CATALOG', () => {
      const scenarios: Array<{
        weather: CurrentWeather;
        sessionType: SessionType;
        durationMin: number;
        wbgtF?: number;
        isDarkOrTwilight?: boolean;
        gender: 'Female' | 'Male';
        coldHands: boolean;
      }> = [
        {
          weather: makeWeather({ tempC: -18, apparentC: -24, windMs: 8, snowfallCm: 3, weatherCode: 75 }),
          sessionType: 'long',
          durationMin: 105,
          isDarkOrTwilight: true,
          gender: 'Female',
          coldHands: true,
        },
        {
          weather: makeWeather({ tempC: 0, apparentC: -3, precipMm: 2, weatherCode: 66 }),
          sessionType: 'easy',
          durationMin: 50,
          isDarkOrTwilight: false,
          gender: 'Male',
          coldHands: true,
        },
        {
          weather: makeWeather({ tempC: 12, apparentC: 12, windMs: 9, precipMm: 1.5, weatherCode: 61 }),
          sessionType: 'tempo',
          durationMin: 60,
          isDarkOrTwilight: false,
          gender: 'Female',
          coldHands: false,
        },
        {
          weather: makeWeather({ tempC: 33, apparentC: 37, humidity: 70, uvIndex: 10, shortwaveWm2: 900 }),
          sessionType: 'race',
          durationMin: 90,
          wbgtF: 84,
          isDarkOrTwilight: false,
          gender: 'Male',
          coldHands: false,
        },
      ];

      for (const s of scenarios) {
        const rec = computeKitRecommendation({
          weather: s.weather,
          session: { sessionType: s.sessionType, durationMin: s.durationMin },
          profile: {
            ...DEFAULT_PROFILE,
            gender: s.gender,
            coldHands: s.coldHands,
          },
          wbgtF: s.wbgtF,
          isDarkOrTwilight: s.isDarkOrTwilight,
        });

        expect(rec.performance.length).toBeGreaterThan(0);
        expect(rec.comfort.length).toBeGreaterThan(0);

        for (const item of [...rec.performance, ...rec.comfort]) {
          const catalogEntry = GEAR_CATALOG[item.key];
          expect(catalogEntry, `Missing GEAR_CATALOG entry for "${item.key}"`).toBeDefined();
          expect(item.label).toBe(catalogEntry.name);
          expect(item.category).toBe(catalogEntry.category);
          expect(item.categoryLabel).toBe(catalogEntry.categoryLabel);
        }
      }
    });
  });

  describe('Gear inventory ownership filtering & substitutions', () => {
    function makeInventory(
      unownedKeys: string[] = [],
      customItems: import('../types').CustomGearItem[] = []
    ): import('../types').GearInventory {
      const unowned = new Set(unownedKeys);
      const ownedCatalog: Record<string, boolean> = {};
      for (const key of Object.keys(GEAR_CATALOG)) {
        ownedCatalog[key] = !unowned.has(key);
      }
      return {
        version: 1,
        setupCompleted: true,
        ownedCatalog,
        customItems,
      };
    }

    it('never recommends Running Vest at 4–10°C (or 0–6°C) when vest is unowned, and substitutes or omits cleanly', () => {
      // Baseline: when vest IS owned, 7°C easy run recommends vest in Comfort (kitTempC = 5°C)
      const baselineWeather = makeWeather({
        tempC: 7,
        apparentC: 7,
        windMs: 2.0,
        windGustsMs: 3.0,
        shortwaveWm2: 0,
        isDay: false,
      });
      const baseline = computeKitRecommendation({
        weather: baselineWeather,
        session: { sessionType: 'easy', durationMin: 45 },
        profile: DEFAULT_PROFILE,
        inventory: makeInventory([]),
      });
      expect(keysOf(baseline.comfort)).toContain('vest');

      // Test case 1: vest unowned, windbreaker owned — across 0..12°C, vest must NEVER appear
      const noVestInv = makeInventory(['vest']);
      for (let t = 0; t <= 12; t += 1) {
        const rec = computeKitRecommendation({
          weather: makeWeather({
            tempC: t,
            apparentC: t,
            windMs: 2.0,
            windGustsMs: 3.0,
            shortwaveWm2: 0,
            isDay: false,
          }),
          session: { sessionType: 'easy', durationMin: 45 },
          profile: DEFAULT_PROFILE,
          inventory: noVestInv,
        });
        expect(keysOf(rec.performance), `performance at ${t}°C`).not.toContain('vest');
        expect(keysOf(rec.comfort), `comfort at ${t}°C`).not.toContain('vest');
      }

      // Specifically at 7°C (comfort kitTempC = 5°C), windbreaker substitutes for unowned vest
      const substitutedAt7 = computeKitRecommendation({
        weather: baselineWeather,
        session: { sessionType: 'easy', durationMin: 45 },
        profile: DEFAULT_PROFILE,
        inventory: noVestInv,
      });
      expect(keysOf(substitutedAt7.comfort)).not.toContain('vest');
      expect(keysOf(substitutedAt7.comfort)).toContain('windbreaker');

      // At mild calm 10.5°C (comfort kitTempC = 8.5°C, in [8, 10) range), vest slot is omitted cleanly
      const mildCalmNoVest = computeKitRecommendation({
        weather: makeWeather({
          tempC: 10.5,
          apparentC: 10.5,
          windMs: 1.5,
          windGustsMs: 2.5,
          shortwaveWm2: 0,
          isDay: false,
        }),
        session: { sessionType: 'easy', durationMin: 45 },
        profile: DEFAULT_PROFILE,
        inventory: noVestInv,
      });
      expect(keysOf(mildCalmNoVest.comfort)).not.toContain('vest');
      expect(keysOf(mildCalmNoVest.comfort)).not.toContain('windbreaker');
      expect(keysOf(mildCalmNoVest.comfort)).not.toContain('light_jacket');

      // Test case 2: vest, windbreaker, AND light_jacket all unowned at chilly 6°C (comfort kitTempC = 4°C)
      // Engine upgrades long_sleeve -> thermal_base for core warmth and recommends none of the unowned shells
      const noOuterShellsInv = makeInventory(['vest', 'windbreaker', 'light_jacket']);
      const chillyFallback = computeKitRecommendation({
        weather: makeWeather({
          tempC: 6,
          apparentC: 6,
          windMs: 2.0,
          windGustsMs: 3.0,
          shortwaveWm2: 0,
          isDay: false,
        }),
        session: { sessionType: 'easy', durationMin: 45 },
        profile: DEFAULT_PROFILE,
        inventory: noOuterShellsInv,
      });
      const comfortKeys = keysOf(chillyFallback.comfort);
      expect(comfortKeys).not.toContain('vest');
      expect(comfortKeys).not.toContain('windbreaker');
      expect(comfortKeys).not.toContain('light_jacket');
      expect(comfortKeys).toContain('thermal_base');
    });

    it('strictly filters out ALL unowned items across temperatures and maintains layering invariants', () => {
      const unownedKeys = [
        'vest',
        'rain_shell',
        'insulated_jacket',
        'balaclava',
        'mittens_liner',
        'mittens',
        'traction_spikes',
        'headlamp',
        'cooling_bandana',
        'singlet',
        'split_shorts',
      ];
      const sparseInventory = makeInventory(unownedKeys);
      const unownedSet = new Set(unownedKeys);

      const temps = [-16, -6, 0, 5, 9, 14, 22, 31];
      for (const tempC of temps) {
        const rec = computeKitRecommendation({
          weather: makeWeather({
            tempC,
            apparentC: tempC - 2,
            windMs: 8,
            windGustsMs: 13,
            precipMm: tempC <= 1 ? 1.2 : tempC < 15 ? 2.0 : 0,
            precipProb: tempC < 15 ? 80 : 10,
            weatherCode: tempC <= 0 ? 66 : tempC < 15 ? 61 : 1,
            uvIndex: tempC >= 20 ? 9 : 2,
            shortwaveWm2: tempC >= 20 ? 750 : 100,
            isDay: tempC >= 10,
          }),
          session: { sessionType: 'long', durationMin: 90 },
          profile: { ...DEFAULT_PROFILE, coldHands: true },
          wbgtF: tempC >= 25 ? 79 : undefined,
          isDarkOrTwilight: tempC < 10,
          inventory: sparseInventory,
        });

        for (const kit of [rec.performance, rec.comfort]) {
          const keys = keysOf(kit);
          for (const key of keys) {
            expect(unownedSet.has(key), `Unowned item "${key}" leaked at ${tempC}°C`).toBe(false);
          }
          // Invariant: arm_sleeves never paired with full-sleeve layers even after substitutions
          if (keys.includes('arm_sleeves')) {
            expect(keys).not.toContain('long_sleeve');
            expect(keys).not.toContain('thermal_base');
            expect(keys).not.toContain('windbreaker');
            expect(keys).not.toContain('light_jacket');
          }
        }

        // Since mittens & mittens_liner are unowned, handsLevel must never exceed 2 (medium_gloves)
        expect(rec.handsLevel).toBeLessThanOrEqual(2);
      }
    });

    it('swaps an owned custom item linked via replacesKey into the kit and ignores unowned custom items', () => {
      const ownedCustomInv = makeInventory(['vest'], [
        {
          id: 'custom_houdini',
          name: 'Patagonia Houdini Jacket',
          category: 'outerwear',
          replacesKey: 'windbreaker',
          tempHint: '35–55°F windy runs',
          owned: true,
        },
      ]);

      const windyCoolRec = computeKitRecommendation({
        weather: makeWeather({
          tempC: 9,
          apparentC: 7,
          windMs: 9,
          windGustsMs: 14,
          shortwaveWm2: 0,
          isDay: false,
        }),
        session: { sessionType: 'easy', durationMin: 45 },
        profile: DEFAULT_PROFILE,
        inventory: ownedCustomInv,
      });

      const customEntry = windyCoolRec.comfort.find((i) => i.key === 'custom_houdini');
      expect(customEntry).toBeDefined();
      expect(customEntry?.label).toBe('Patagonia Houdini Jacket');
      expect(customEntry?.isCustom).toBe(true);
      expect(customEntry?.replacesKey).toBe('windbreaker');

      // Unowned custom item must NOT replace the slot
      const unownedCustomInv = makeInventory(['vest', 'windbreaker'], [
        {
          id: 'custom_houdini',
          name: 'Patagonia Houdini Jacket',
          category: 'outerwear',
          replacesKey: 'windbreaker',
          owned: false,
        },
      ]);
      const recWithoutCustom = computeKitRecommendation({
        weather: makeWeather({
          tempC: 9,
          apparentC: 7,
          windMs: 9,
          windGustsMs: 14,
          shortwaveWm2: 0,
          isDay: false,
        }),
        session: { sessionType: 'easy', durationMin: 45 },
        profile: DEFAULT_PROFILE,
        inventory: unownedCustomInv,
      });
      expect(keysOf(recWithoutCustom.comfort)).not.toContain('custom_houdini');
      expect(keysOf(recWithoutCustom.comfort)).not.toContain('windbreaker');
    });
  });
});
