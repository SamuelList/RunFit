import { describe, expect, it } from 'vitest';
import {
  computeFeelsLikeC,
  decodeWeatherCode,
  dewPointC,
  frostPointC,
  heatIndexC,
  steadmanApparentC,
  windChillC,
} from '../thermal';
import { cToF, fToC } from '../units';
import { assessWBGTRisk, computeWBGT, scaleWind10mTo2m } from '../wbgt';

describe('WBGT Physics Engine (Liljegren 2008)', () => {
  it('returns method "liljegren" and physically accurate outdoor WBGT in hot full sun', () => {
    // 32°C, 60% RH, 2 m/s (10m), 800 W/m² full sun near solar noon
    const res = computeWBGT({
      tempC: 32,
      humidity: 60,
      wind10mMs: 2,
      shortwaveWm2: 800,
      cloudCover: 0,
      pressureHPa: 1013.25,
      isDay: true,
      lat: 33.75,
      lon: -84.39,
      // July 15 ~17:30 UTC (~1:30 PM EDT solar noon in Atlanta)
      epochMs: Date.UTC(2026, 6, 15, 17, 30, 0),
    });

    expect(res.method).toBe('liljegren');
    expect(res.wbgtC).toBeGreaterThanOrEqual(30);
    expect(res.wbgtC).toBeLessThanOrEqual(33);
    expect(res.wbgtF).toBeGreaterThanOrEqual(86);
    expect(res.wbgtF).toBeLessThanOrEqual(92);
    expect(res.globeC).toBeGreaterThan(32);
    expect(res.wetBulbC).toBeGreaterThan(24);
    expect(res.wetBulbC).toBeLessThan(32);
    expect(res.wbgtC).toBeGreaterThan(res.wbgtShadeC);
    expect(res.wbgtF).toBeCloseTo(cToF(res.wbgtC), 0);
    expect(res.flag).toBe('black');
    expect(res.solarZenithDeg).toBeLessThan(30);
  });

  it('produces consistent Liljegren output when coordinates are omitted and with explicit direct/diffuse split', () => {
    const inferred = computeWBGT({
      tempC: 32,
      humidity: 60,
      wind10mMs: 2,
      shortwaveWm2: 800,
      cloudCover: 0,
      isDay: true,
    });
    expect(inferred.method).toBe('liljegren');
    expect(inferred.wbgtC).toBeGreaterThanOrEqual(30);
    expect(inferred.wbgtC).toBeLessThanOrEqual(33);

    const explicitSplit = computeWBGT({
      tempC: 32,
      humidity: 60,
      wind10mMs: 2,
      shortwaveWm2: 800,
      directWm2: 650,
      diffuseWm2: 150,
      cloudCover: 10,
      isDay: true,
      lat: 33.75,
      lon: -84.39,
      epochMs: Date.UTC(2026, 6, 15, 17, 30, 0),
    });
    expect(explicitSplit.method).toBe('liljegren');
    expect(explicitSplit.wbgtC).toBeGreaterThanOrEqual(30);
    expect(explicitSplit.wbgtC).toBeLessThanOrEqual(33.5);
  });

  it('shows direct sun raises WBGT significantly above shade (shortwaveWm2: 0)', () => {
    const base = {
      tempC: 30,
      humidity: 55,
      wind10mMs: 2,
      cloudCover: 5,
      isDay: true,
      lat: 34.0,
      lon: -118.25,
      epochMs: Date.UTC(2026, 6, 15, 19, 30, 0), // near solar noon LA
    };

    const fullSun = computeWBGT({ ...base, shortwaveWm2: 850 });
    const fullShade = computeWBGT({ ...base, shortwaveWm2: 0 });
    const night = computeWBGT({ ...base, shortwaveWm2: 850, isDay: false });

    expect(fullSun.method).toBe('liljegren');
    expect(fullShade.method).toBe('liljegren');

    // Direct solar load should raise WBGT by at least ~2.5°C over zero-shortwave shade
    expect(fullSun.wbgtC - fullShade.wbgtC).toBeGreaterThanOrEqual(2.5);
    expect(fullSun.wbgtC - fullSun.wbgtShadeC).toBeGreaterThanOrEqual(2.5);
    expect(fullSun.globeC - fullShade.globeC).toBeGreaterThanOrEqual(8);

    // Shade WBGT matches zero-shortwave WBGT
    expect(fullSun.wbgtShadeC).toBeCloseTo(fullShade.wbgtC, 1);

    // Nighttime ignores shortwave radiation and equals shade WBGT
    expect(night.wbgtC).toBeCloseTo(night.wbgtShadeC, 1);
    expect(night.wbgtC).toBeCloseTo(fullShade.wbgtC, 1);
  });

  it('reduces outdoor WBGT and globe temperature as wind speed increases in hot sunny conditions', () => {
    const base = {
      tempC: 32,
      humidity: 50,
      shortwaveWm2: 850,
      cloudCover: 0,
      isDay: true,
      lat: 33.75,
      lon: -84.39,
      epochMs: Date.UTC(2026, 6, 15, 17, 30, 0),
    };

    const calm = computeWBGT({ ...base, wind10mMs: 0.5 });
    const light = computeWBGT({ ...base, wind10mMs: 2.5 });
    const breezy = computeWBGT({ ...base, wind10mMs: 6.0 });
    const windy = computeWBGT({ ...base, wind10mMs: 12.0 });

    expect(calm.wbgtC).toBeGreaterThan(light.wbgtC);
    expect(light.wbgtC).toBeGreaterThan(breezy.wbgtC);
    expect(breezy.wbgtC).toBeGreaterThan(windy.wbgtC);

    expect(calm.globeC).toBeGreaterThan(light.globeC);
    expect(light.globeC).toBeGreaterThan(breezy.globeC);
    expect(breezy.globeC).toBeGreaterThan(windy.globeC);
  });

  it('scales 10m wind to 2m runner height by ~0.72x and respects the 0.13 m/s minimum floor', () => {
    const ratio = scaleWind10mTo2m(10) / 10;
    expect(ratio).toBeCloseTo(0.723, 2);
    expect(scaleWind10mTo2m(5)).toBeCloseTo(5 * ratio, 4);
    expect(scaleWind10mTo2m(2)).toBeCloseTo(2 * ratio, 4);

    // Minimum floor
    expect(scaleWind10mTo2m(0)).toBe(0.13);
    expect(scaleWind10mTo2m(0.1)).toBe(0.13);
    expect(scaleWind10mTo2m(-3)).toBe(0.13);
    expect(scaleWind10mTo2m(Number.NaN)).toBe(0.13);

    // Verify computeWBGT reports wind2mMs using the same scaling
    const res = computeWBGT({ tempC: 25, humidity: 50, wind10mMs: 4 });
    expect(res.wind2mMs).toBeCloseTo(scaleWind10mTo2m(4), 2);
  });

  it('maps World Athletics WBGT flag tiers accurately across all thresholds', () => {
    expect(assessWBGTRisk(50).flag).toBe('none');
    expect(assessWBGTRisk(59.9).flag).toBe('none');
    expect(assessWBGTRisk(60.0).flag).toBe('green');
    expect(assessWBGTRisk(64.9).flag).toBe('green');
    expect(assessWBGTRisk(65.0).flag).toBe('yellow');
    expect(assessWBGTRisk(72.9).flag).toBe('yellow');
    expect(assessWBGTRisk(73.0).flag).toBe('red');
    expect(assessWBGTRisk(81.9).flag).toBe('red');
    expect(assessWBGTRisk(82.0).flag).toBe('black');
    expect(assessWBGTRisk(92.0).flag).toBe('black');
  });

  it('shifts effective heat risk thresholds upward with partial (+2°F) and full (+4.5°F) acclimation', () => {
    // At 66.5°F WBGT: unacclimated = caution, partial (+2°F -> 64.5) = ideal, acclimated (+4.5°F -> 62) = ideal
    expect(assessWBGTRisk(66.5, 'easy', 'unacclimated').riskLevel).toBe('caution');
    expect(assessWBGTRisk(66.5, 'easy', 'partial').riskLevel).toBe('ideal');
    expect(assessWBGTRisk(66.5, 'easy', 'acclimated').riskLevel).toBe('ideal');

    // At 75°F WBGT (red flag): unacclimated = high-risk, acclimated (70.5) = caution
    const unacclRed = assessWBGTRisk(75, 'easy', 'unacclimated');
    const acclRed = assessWBGTRisk(75, 'easy', 'acclimated');
    expect(unacclRed.flag).toBe('red');
    expect(acclRed.flag).toBe('red'); // Absolute World Athletics flag is unchanged
    expect(unacclRed.riskLevel).toBe('high-risk');
    expect(acclRed.riskLevel).toBe('caution');

    // At 85°F WBGT (black flag): unacclimated = danger, acclimated (80.5) = high-risk
    expect(assessWBGTRisk(85, 'easy', 'unacclimated').riskLevel).toBe('danger');
    expect(assessWBGTRisk(85, 'easy', 'acclimated').riskLevel).toBe('high-risk');

    // At 88.5°F WBGT: unacclimated = extreme, acclimated (84) = danger
    expect(assessWBGTRisk(88.5, 'easy', 'unacclimated').riskLevel).toBe('extreme');
    expect(assessWBGTRisk(88.5, 'easy', 'acclimated').riskLevel).toBe('danger');

    // High-intensity race session adds +1.5°F effective strain over easy
    expect(assessWBGTRisk(72, 'easy', 'unacclimated').riskLevel).toBe('caution');
    expect(assessWBGTRisk(72, 'race', 'unacclimated').riskLevel).toBe('high-risk');
  });
});

describe('Thermal Primitives & WMO Weather Code Decoding', () => {
  it('computes accurate dewPointC and handles boundary/invalid inputs safely', () => {
    // 100% RH -> dew point equals air temperature
    expect(dewPointC(20, 100)).toBeCloseTo(20, 2);
    expect(dewPointC(0, 100)).toBeCloseTo(0, 2);

    // Well-known reference points (Alduchov-Eskridge Magnus formula)
    expect(dewPointC(20, 50)).toBeCloseTo(9.26, 1);
    expect(dewPointC(30, 70)).toBeCloseTo(23.9, 1);

    // Clamping & safety
    expect(dewPointC(25, 120)).toBeLessThanOrEqual(25);
    expect(Number.isFinite(dewPointC(25, 0))).toBe(true);
    expect(dewPointC(25, 0)).toBeLessThan(dewPointC(25, 20));
    expect(dewPointC(15, Number.NaN)).toBe(15);
  });

  it('computes frostPointC matching dewPointC above freezing and higher than dewPointC below 0°C', () => {
    // Above freezing: matches dewPointC continuously
    expect(frostPointC(20, 80)).toBeCloseTo(dewPointC(20, 80), 4);
    expect(frostPointC(0, 100)).toBeCloseTo(0, 4);

    // Sub-freezing: vapor pressure over ice < liquid water, so frost point > dew point
    const dpCold = dewPointC(-10, 60);
    const fpCold = frostPointC(-10, 60);
    expect(fpCold).toBeGreaterThan(dpCold);
    expect(fpCold).toBeLessThan(-10);
    expect(fpCold).toBeCloseTo(-14.55, 1);

    // Continuous across 0°C at saturated air
    expect(Math.abs(frostPointC(0.01, 100) - frostPointC(-0.01, 100))).toBeLessThan(0.05);
    expect(frostPointC(-5, Number.NaN)).toBe(-5);
  });

  it('computes NWS/MSC 2001 windChillC and respects temp/wind thresholds', () => {
    // Above 10°C or wind < 1.33 m/s -> unchanged
    expect(windChillC(12, 10)).toBe(12);
    expect(windChillC(10.1, 8)).toBe(10.1);
    expect(windChillC(0, 1.0)).toBe(0);
    expect(windChillC(-5, 0)).toBe(-5);

    // Standard NWS/MSC reference values
    // 0°C at 5 m/s (18 km/h) -> ~ -4.94°C
    expect(windChillC(0, 5)).toBeCloseTo(-4.94, 1);
    // -10°C at 10 m/s (36 km/h): 13.12 - 6.215 - 11.37*36^0.16 - 3.965*36^0.16 = -20.30°C
    expect(windChillC(-10, 10)).toBeCloseTo(-20.3, 1);

    // Stronger wind lowers wind chill monotonically
    expect(windChillC(-5, 12)).toBeLessThan(windChillC(-5, 6));
    expect(windChillC(-5, 6)).toBeLessThan(windChillC(-5, 2));
    expect(windChillC(-5, Number.NaN)).toBe(-5);
  });

  it('computes NOAA Rothfusz heatIndexC with smooth low-temp entry and NWS low/high-RH adjustments', () => {
    // At or below 68°F (20°C) -> returns air temp
    expect(heatIndexC(15, 80)).toBe(15);
    expect(heatIndexC(20, 90)).toBe(20);

    // Hot humid reference: 90°F (32.22°C), 70% RH -> ~105.6°F (~40.9°C)
    const hiHotHumid = heatIndexC(fToC(90), 70);
    expect(cToF(hiHotHumid)).toBeCloseTo(105.6, 0);

    // NWS low-RH adjustment: 100°F (37.78°C), 10% RH -> slightly cooler than dry-bulb 100°F
    const hiHotDry = heatIndexC(fToC(100), 10);
    expect(cToF(hiHotDry)).toBeLessThan(100);
    expect(cToF(hiHotDry)).toBeGreaterThan(93);

    // NWS high-RH adjustment (80-87°F, RH > 85%): 84°F, 95% RH -> ~98°F
    const hiMuggy = heatIndexC(fToC(84), 95);
    expect(cToF(hiMuggy)).toBeGreaterThan(95);

    // Smooth entry across 68°F..76°F (no abrupt jump)
    let prev = heatIndexC(fToC(68), 65);
    for (let f = 69; f <= 78; f += 1) {
      const curr = heatIndexC(fToC(f), 65);
      expect(Math.abs(cToF(curr) - cToF(prev))).toBeLessThan(2.5);
      prev = curr;
    }

    expect(heatIndexC(30, Number.NaN)).toBe(30);
  });

  it('computes smooth continuous feels-like temperature across 10°C and 26.7°C boundaries', () => {
    // Below 10°C matches windChillC; above 26.7°C matches heatIndexC
    expect(computeFeelsLikeC(5, 60, 4)).toBeCloseTo(windChillC(5, 4), 5);
    expect(computeFeelsLikeC(30, 70, 3)).toBeCloseTo(heatIndexC(30, 70), 5);

    // Continuous and strictly increasing across 5°C..32°C in 0.5°C steps
    let prev = computeFeelsLikeC(5, 55, 4);
    for (let t = 5.5; t <= 32; t += 0.5) {
      const curr = computeFeelsLikeC(t, 55, 4);
      expect(curr).toBeGreaterThanOrEqual(prev - 0.05);
      expect(curr - prev).toBeLessThan(1.8);
      prev = curr;
    }

    // Steadman apparent temp sanity
    expect(steadmanApparentC(20, 50, 0)).toBeGreaterThan(steadmanApparentC(20, 50, 5));
  });

  it('decodes WMO weather codes accurately including day/night, hazards, and unknown fallback', () => {
    expect(decodeWeatherCode(0, true)).toMatchObject({
      label: 'Clear Sky',
      category: 'clear',
      isPrecip: false,
      isThunderstorm: false,
    });
    expect(decodeWeatherCode(0, false)).toMatchObject({
      label: 'Clear Night',
      category: 'clear',
      isPrecip: false,
    });

    // Fog vs freezing fog
    expect(decodeWeatherCode(45)).toMatchObject({ category: 'fog', isPrecip: false });
    expect(decodeWeatherCode(48)).toMatchObject({
      label: 'Freezing Fog',
      category: 'fog',
      isPrecip: false,
    });

    // Freezing rain & drizzle
    for (const code of [56, 57, 66, 67]) {
      expect(decodeWeatherCode(code)).toMatchObject({
        category: 'freezing',
        isFreezingPrecip: true,
        isPrecip: true,
        isSnow: false,
      });
    }

    // Snow codes
    for (const code of [71, 73, 75, 77, 85, 86]) {
      expect(decodeWeatherCode(code)).toMatchObject({
        category: 'snow',
        isSnow: true,
        isPrecip: true,
        isFreezingPrecip: false,
      });
    }

    // Thunderstorms
    for (const code of [95, 96, 99]) {
      expect(decodeWeatherCode(code)).toMatchObject({
        category: 'storm',
        isThunderstorm: true,
        isPrecip: true,
      });
    }

    // Rounding and unknown code fallback
    expect(decodeWeatherCode(61.4)).toMatchObject({ label: 'Light Rain', category: 'rain' });
    expect(decodeWeatherCode(999)).toMatchObject({
      label: 'Variable',
      category: 'cloudy',
      isPrecip: false,
      isThunderstorm: false,
      isFreezingPrecip: false,
      isSnow: false,
    });
  });
});
