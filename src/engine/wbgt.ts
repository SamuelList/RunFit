/**
 * Liljegren et al. (2008) Outdoor Physical WBGT Engine
 *
 * Solves coupled radiative + convective energy balance equations via bisection
 * for a 150mm black copper globe (Tg) and a 7mm natural wet-bulb wick (Tnwb),
 * incorporating:
 * - Solar zenith geometry from ./solar
 * - Neutral log wind profile 10m -> 2m (z0 = 0.03 m, floor 0.13 m/s)
 * - Direct + diffuse shortwave radiation with sphere/cylinder view factors
 * - Brutsaert clear-sky + cloud longwave atmospheric emissivity
 * - Barometric pressure and temperature-dependent thermophysical air properties
 * - Australian BoM empirical fallback ONLY if bisection cannot bracket a root
 */

import { computeSolarZenith } from './solar';
import type { HeatAcclimation, RiskLevel, SessionType, WBGTFlag, WBGTResult } from './types';
import { cToF, clamp, round1 } from './units';

const SIGMA = 5.6696e-8; // Stefan-Boltzmann constant (W m^-2 K^-4)
const CP_AIR = 1003.5; // Specific heat of dry air (J kg^-1 K^-1)
const M_AIR = 28.97; // Molecular weight of dry air (g/mol)
const M_H2O = 18.015; // Molecular weight of water vapor (g/mol)
const MW_RATIO = M_H2O / M_AIR;
const R_AIR = 8314.34 / M_AIR; // Specific gas constant for dry air (~287.0 J kg^-1 K^-1)

// 150mm ISO 7243 standard black globe geometry & radiative properties
const D_GLOBE = 0.15; // m (150mm)
const EMISS_GLOBE = 0.95;
const ALBEDO_GLOBE = 0.05;

// 7mm natural wet-bulb cotton wick geometry & radiative properties (Liljegren 2008)
const D_WICK = 0.007; // m (7mm)
const L_WICK = 0.0254; // m (25.4mm)
const EMISS_WICK = 0.95;
const ALBEDO_WICK = 0.4;

// Typical mixed urban/grass running surface radiative properties
const EMISS_SFC = 0.999;
const ALBEDO_SFC = 0.3;

// Neutral log wind profile constants (10m -> 2m, z0 = 0.03m)
const Z0_ROUGHNESS = 0.03;
const WIND_10M_TO_2M_FACTOR = Math.log(2 / Z0_ROUGHNESS) / Math.log(10 / Z0_ROUGHNESS);
const MIN_WIND_2M_MS = 0.13;

export interface ComputeWBGTParams {
  tempC: number;
  humidity: number;
  wind10mMs: number;
  pressureHPa?: number;
  shortwaveWm2?: number;
  directWm2?: number | null;
  diffuseWm2?: number | null;
  cloudCover?: number;
  lat?: number;
  lon?: number;
  epochMs?: number;
  isDay?: boolean;
  sessionType?: SessionType;
  heatAcclimation?: HeatAcclimation;
}

/**
 * Scale standard 10m meteorological wind speed to 2m runner height using a
 * neutral logarithmic wind profile (z0 = 0.03m), clamped to >= 0.13 m/s for
 * convective/runner boundary stability.
 */
export function scaleWind10mTo2m(wind10mMs: number): number {
  const safeWind = Number.isFinite(wind10mMs) ? Math.max(0, wind10mMs) : 0;
  return Math.max(MIN_WIND_2M_MS, safeWind * WIND_10M_TO_2M_FACTOR);
}

/**
 * Saturation vapor pressure over liquid water in hPa (Alduchov-Eskridge 1996).
 */
function satVaporPressureHPa(tempK: number): number {
  const tc = tempK - 273.15;
  return 6.1094 * Math.exp((17.625 * tc) / (243.04 + tc));
}

/**
 * Dynamic viscosity of air (kg m^-1 s^-1), Sutherland's formula.
 */
function airViscosity(tempK: number): number {
  return (1.458e-6 * Math.pow(tempK, 1.5)) / (tempK + 110.4);
}

/**
 * Thermal conductivity of air (W m^-1 K^-1), Eucken relation (Liljegren 2008).
 */
function airThermalCond(tempK: number): number {
  return (CP_AIR + 1.25 * R_AIR) * airViscosity(tempK);
}

/**
 * Diffusivity of water vapor in air (m^2 s^-1), Liljegren (2008).
 */
function waterVaporDiffusivity(tempK: number, pressureHPa: number): number {
  return 0.2471e-4 * Math.pow(tempK / 292.5, 2.334) * (1013.25 / pressureHPa);
}

/**
 * Latent heat of vaporization of water (J kg^-1).
 */
function latentHeatEvap(tempK: number): number {
  return 2.501e6 - 2370 * (tempK - 273.15);
}

/**
 * Brutsaert (1975) / Liljegren (2008) clear-sky atmospheric longwave emissivity
 * adjusted smoothly for cloud cover fraction.
 */
function atmosphericEmissivity(vaporPressureHPa: number, cloudCoverPct: number): number {
  const ea = Math.max(0.1, vaporPressureHPa);
  const epsClear = 0.575 * Math.pow(ea, 1 / 7);
  const c = clamp(cloudCoverPct / 100, 0, 1);
  // Clouds raise effective downwelling longwave emissivity toward ~0.97 under overcast
  const eps = epsClear + (0.97 - epsClear) * 0.78 * Math.pow(c, 1.4);
  return clamp(eps, 0.52, 0.99);
}

/**
 * Partition horizontal shortwave radiation into total, direct horizontal,
 * diffuse horizontal, and clamped direct normal irradiance.
 */
function partitionSolarRadiation(params: {
  shortwaveWm2: number;
  directWm2?: number | null;
  diffuseWm2?: number | null;
  cloudCover: number;
  cosZenith: number;
  isDay?: boolean;
}): {
  sTotal: number;
  sDirectHoriz: number;
  sDiffuse: number;
  sDirectNormal: number;
  cosZEff: number;
  sinZEff: number;
} {
  const { shortwaveWm2, directWm2, diffuseWm2, cloudCover, cosZenith, isDay } = params;

  const hasExplicitSplit =
    directWm2 != null &&
    diffuseWm2 != null &&
    Number.isFinite(directWm2) &&
    Number.isFinite(diffuseWm2);

  let sTotal = hasExplicitSplit
    ? Math.max(0, directWm2!) + Math.max(0, diffuseWm2!)
    : Math.max(0, shortwaveWm2);

  if (isDay === false || sTotal <= 0.5) {
    return {
      sTotal: 0,
      sDirectHoriz: 0,
      sDiffuse: 0,
      sDirectNormal: 0,
      cosZEff: 0,
      sinZEff: 1,
    };
  }

  // Ensure sensible effective zenith angle when solar flux is present (e.g., synthetic tests
  // or horizon grazing) so 1 / (4 * cosZ) remains physically bounded.
  const cosZEff =
    cosZenith > 0.05
      ? clamp(cosZenith, 0.15, 1)
      : clamp(sTotal / 1000, 0.25, 0.9);
  const sinZEff = Math.sqrt(Math.max(0, 1 - cosZEff * cosZEff));

  let sDirectHoriz: number;
  let sDiffuse: number;

  if (hasExplicitSplit) {
    sDirectHoriz = Math.max(0, directWm2!);
    sDiffuse = Math.max(0, diffuseWm2!);
    sTotal = sDirectHoriz + sDiffuse;
  } else {
    // Liljegren (2008) clearness-index partitioning of total shortwave into direct vs diffuse
    const sMax = 1367 * cosZEff;
    const sStar = clamp(sTotal / Math.max(sMax, 1), 0.05, 0.85);
    let fDirect = clamp(Math.exp(3.0 - 1.34 * sStar - 1.65 / Math.max(sStar, 0.15)), 0, 0.9);
    // Gently cap direct fraction under very thick overcast skies
    if (cloudCover > 85) {
      const overcastCap = 1 - ((cloudCover - 85) / 15) * 0.75;
      fDirect = Math.min(fDirect, overcastCap);
    }
    sDirectHoriz = sTotal * fDirect;
    sDiffuse = sTotal - sDirectHoriz;
  }

  // Direct normal irradiance capped at realistic clear-sky maximum (~1100 W/m^2)
  const sDirectNormal = Math.min(sDirectHoriz / cosZEff, 1100);

  return {
    sTotal,
    sDirectHoriz,
    sDiffuse,
    sDirectNormal,
    cosZEff,
    sinZEff,
  };
}

/**
 * Bisection root-finder for continuous monotonic residual functions.
 */
function bisectRoot(
  fn: (x: number) => number,
  low: number,
  high: number,
  tolerance = 1e-4,
  maxIter = 64
): number | null {
  let a = low;
  let b = high;
  let fa = fn(a);
  let fb = fn(b);

  if (!Number.isFinite(fa) || !Number.isFinite(fb)) return null;
  if (Math.abs(fa) <= tolerance) return a;
  if (Math.abs(fb) <= tolerance) return b;
  if (fa * fb > 0) return null;

  for (let i = 0; i < maxIter; i++) {
    const mid = 0.5 * (a + b);
    const fm = fn(mid);
    if (!Number.isFinite(fm)) return null;
    if (Math.abs(fm) <= tolerance || b - a <= tolerance) {
      return mid;
    }
    if (fa * fm <= 0) {
      b = mid;
      fb = fm;
    } else {
      a = mid;
      fa = fm;
    }
  }

  return 0.5 * (a + b);
}

/**
 * Solve 150mm black globe temperature Tg (K) via radiative-convective energy balance.
 */
function solveGlobeTempK(params: {
  tempK: number;
  wind2mMs: number;
  pressureHPa: number;
  epsAtm: number;
  sTotal: number;
  sDiffuse: number;
  sDirectNormal: number;
}): number | null {
  const { tempK, wind2mMs, pressureHPa, epsAtm, sTotal, sDiffuse, sDirectNormal } = params;
  const pPa = pressureHPa * 100;

  // Absorbed downwelling + upwelling longwave flux (W m^-2 of sphere area)
  const lwIn = EMISS_GLOBE * 0.5 * SIGMA * (epsAtm + EMISS_SFC) * Math.pow(tempK, 4);

  // Absorbed shortwave flux per unit sphere surface area:
  // Direct beam projected ratio = 1/4 of direct normal (= sDirectHoriz / (4 * cosZ))
  // Diffuse (top hemisphere = 0.5) + ground reflected (bottom hemisphere = 0.5 * albedo_sfc)
  const swIn =
    (1 - ALBEDO_GLOBE) *
    (0.25 * sDirectNormal + 0.5 * sDiffuse + 0.5 * ALBEDO_SFC * sTotal);

  const qRadIn = lwIn + swIn;

  const residual = (tgK: number): number => {
    const tFilm = 0.5 * (tgK + tempK);
    const rho = pPa / (R_AIR * tFilm);
    const mu = airViscosity(tFilm);
    const kAir = airThermalCond(tFilm);
    const pr = (CP_AIR * mu) / kAir;
    const re = (rho * wind2mMs * D_GLOBE) / mu;

    // Forced convection for 150mm sphere (McAdams/ISO-consistent Re^0.6 scaling)
    const nuForced = 2.0 + 0.33 * Math.pow(re, 0.6) * Math.pow(pr, 1 / 3);
    const hForced = (nuForced * kAir) / D_GLOBE;

    // Natural convection floor for buoyant plumes in light wind
    const hNat = 1.4 * Math.pow(Math.abs(tgK - tempK) / D_GLOBE, 0.25);
    const hConv = Math.cbrt(Math.pow(hForced, 3) + Math.pow(hNat, 3));

    const lwOut = EMISS_GLOBE * SIGMA * Math.pow(tgK, 4);
    const convOut = hConv * (tgK - tempK);

    return lwOut + convOut - qRadIn;
  };

  return bisectRoot(residual, Math.max(190, tempK - 25), tempK + 65);
}

/**
 * Solve 7mm natural wet-bulb wick temperature Tnwb (K) via Liljegren (2008)
 * radiative + convective + evaporative energy balance.
 */
function solveWetBulbTempK(params: {
  tempK: number;
  vaporPressureHPa: number;
  wind2mMs: number;
  pressureHPa: number;
  epsAtm: number;
  sTotal: number;
  sDiffuse: number;
  sDirectNormal: number;
  cosZEff: number;
  sinZEff: number;
}): number | null {
  const {
    tempK,
    vaporPressureHPa,
    wind2mMs,
    pressureHPa,
    epsAtm,
    sTotal,
    sDiffuse,
    sDirectNormal,
    cosZEff,
    sinZEff,
  } = params;
  const pPa = pressureHPa * 100;

  // Vertical cylinder wick + top-end view factor normalization
  const topAreaRatio = D_WICK / (4 * L_WICK);

  // Absorbed longwave radiation (W m^-2 of wick surface)
  const lwIn = EMISS_WICK * 0.5 * SIGMA * (epsAtm + EMISS_SFC) * Math.pow(tempK, 4);

  // Absorbed shortwave radiation on vertical cylinder wick (Liljegren 2008 Eq. 11)
  const directCylinderFactor =
    (sinZEff / Math.PI + topAreaRatio * cosZEff) / (1 + topAreaRatio);
  const swIn =
    (1 - ALBEDO_WICK) *
    (sDirectNormal * directCylinderFactor +
      0.5 * sDiffuse +
      0.5 * ALBEDO_SFC * sTotal);

  const qRadIn = lwIn + swIn;

  const residual = (twK: number): number => {
    const tFilm = 0.5 * (twK + tempK);
    const rho = pPa / (R_AIR * tFilm);
    const mu = airViscosity(tFilm);
    const kAir = airThermalCond(tFilm);
    const dH2O = waterVaporDiffusivity(tFilm, pressureHPa);

    const pr = (CP_AIR * mu) / kAir;
    const sc = mu / (rho * dH2O);
    const re = (rho * wind2mMs * D_WICK) / mu;

    // Cylinder forced convection correlation (Bedingfield & Drew / Liljegren 2008)
    const nu = 0.281 * Math.pow(re, 0.6) * Math.pow(pr, 0.56);
    const hConv = (nu * kAir) / D_WICK;

    const eSatW = satVaporPressureHPa(twK);
    const denomP = Math.max(pressureHPa - eSatW, 50);
    const hEvap = latentHeatEvap(twK);

    // Chilton-Colburn heat/mass transfer analogy
    const evapFlux =
      hEvap *
      MW_RATIO *
      (hConv / CP_AIR) *
      Math.pow(pr / sc, 0.56) *
      ((eSatW - vaporPressureHPa) / denomP);

    const lwOut = EMISS_WICK * SIGMA * Math.pow(twK, 4);
    const sensibleOut = hConv * (twK - tempK);

    return lwOut + sensibleOut + evapFlux - qRadIn;
  };

  // Clamp upper bracket well below boiling point so P - e_sat remains strictly positive
  const lowK = Math.max(190, tempK - 35);
  const highK = Math.min(345, tempK + 35);
  return bisectRoot(residual, lowK, highK);
}

/**
 * Assess World Athletics WBGT flag tier and acclimation-adjusted heat risk messaging.
 *
 * World Athletics flag tiers are preserved verbatim:
 *   'none' < 60°F | 'green' 60–65°F | 'yellow' 65–73°F | 'red' 73–82°F | 'black' >= 82°F
 * Heat acclimation shifts effective risk thresholds upward:
 *   partial: +2.0°F | acclimated: +4.5°F
 */
export function assessWBGTRisk(
  wbgtF: number,
  sessionType?: SessionType,
  heatAcclimation: HeatAcclimation = 'unacclimated'
): { flag: WBGTFlag; riskLevel: RiskLevel; riskMessage: string } {
  let flag: WBGTFlag;
  if (wbgtF < 60) {
    flag = 'none';
  } else if (wbgtF < 65) {
    flag = 'green';
  } else if (wbgtF < 73) {
    flag = 'yellow';
  } else if (wbgtF < 82) {
    flag = 'red';
  } else {
    flag = 'black';
  }

  const acclShiftF =
    heatAcclimation === 'acclimated' ? 4.5 : heatAcclimation === 'partial' ? 2.0 : 0;

  const sessionOffsetF =
    sessionType === 'race' || sessionType === 'intervals'
      ? 1.5
      : sessionType === 'tempo' || sessionType === 'long'
        ? 0.5
        : 0;

  const effectiveWbgtF = wbgtF - acclShiftF + sessionOffsetF;

  if (effectiveWbgtF < 65) {
    return {
      flag,
      riskLevel: 'ideal',
      riskMessage:
        acclShiftF > 0 && wbgtF >= 65
          ? 'Manageable thermal load with your heat acclimation; stay steady on fluids.'
          : 'Low heat stress — evaporative cooling is efficient for full effort.',
    };
  }

  if (effectiveWbgtF < 73) {
    return {
      flag,
      riskLevel: 'caution',
      riskMessage:
        'Moderate heat stress — back off target pace slightly and drink proactively.',
    };
  }

  if (effectiveWbgtF < 82) {
    return {
      flag,
      riskLevel: 'high-risk',
      riskMessage:
        'High heat stress — run by effort rather than pace, prioritize shade and electrolytes.',
    };
  }

  if (effectiveWbgtF < 88) {
    return {
      flag,
      riskLevel: 'danger',
      riskMessage:
        'Dangerous heat load — shorten duration, avoid hard repeats, and monitor heat symptoms.',
    };
  }

  return {
    flag,
    riskLevel: 'extreme',
    riskMessage:
      'Extreme heat hazard — move the session indoors or reschedule to cooler hours.',
  };
}

/**
 * Compute outdoor and shade WBGT using the Liljegren et al. (2008) physical model,
 * falling back to the Australian BoM empirical estimate only if bisection fails.
 */
export function computeWBGT(params: ComputeWBGTParams): WBGTResult {
  const tempC = Number.isFinite(params.tempC) ? params.tempC : 15;
  const humidity = clamp(Number.isFinite(params.humidity) ? params.humidity : 50, 1, 100);
  const pressureHPa = clamp(
    Number.isFinite(params.pressureHPa) ? params.pressureHPa! : 1013.25,
    600,
    1080
  );
  const cloudCover = clamp(
    Number.isFinite(params.cloudCover) ? params.cloudCover! : 0,
    0,
    100
  );
  const shortwaveWm2 = Math.max(
    0,
    Number.isFinite(params.shortwaveWm2) ? params.shortwaveWm2! : 0
  );
  const wind2mMs = scaleWind10mTo2m(params.wind10mMs);

  const tempK = tempC + 273.15;
  const eSat = satVaporPressureHPa(tempK);
  const ea = (humidity / 100) * eSat;
  const epsAtm = atmosphericEmissivity(ea, cloudCover);

  // Determine solar zenith angle
  let solarZenithDeg: number;
  let cosZenith: number;

  if (
    params.lat != null &&
    params.lon != null &&
    params.epochMs != null &&
    Number.isFinite(params.lat) &&
    Number.isFinite(params.lon) &&
    Number.isFinite(params.epochMs)
  ) {
    const solar = computeSolarZenith(params.lat, params.lon, params.epochMs);
    solarZenithDeg = solar.zenithDeg;
    cosZenith = solar.cosZenith;
  } else if (params.isDay === false || shortwaveWm2 <= 0.5) {
    solarZenithDeg = 95;
    cosZenith = 0;
  } else {
    // Infer daytime zenith angle smoothly from shortwave irradiance when coords are absent
    cosZenith = clamp(shortwaveWm2 / 1000, 0.25, 0.9);
    solarZenithDeg = (Math.acos(cosZenith) * 180) / Math.PI;
  }

  const solarSplit = partitionSolarRadiation({
    shortwaveWm2,
    directWm2: params.directWm2,
    diffuseWm2: params.diffuseWm2,
    cloudCover,
    cosZenith,
    isDay: params.isDay,
  });

  // Outdoor physical solution
  const tgOutK = solveGlobeTempK({
    tempK,
    wind2mMs,
    pressureHPa,
    epsAtm,
    sTotal: solarSplit.sTotal,
    sDiffuse: solarSplit.sDiffuse,
    sDirectNormal: solarSplit.sDirectNormal,
  });

  const twOutK = solveWetBulbTempK({
    tempK,
    vaporPressureHPa: ea,
    wind2mMs,
    pressureHPa,
    epsAtm,
    sTotal: solarSplit.sTotal,
    sDiffuse: solarSplit.sDiffuse,
    sDirectNormal: solarSplit.sDirectNormal,
    cosZEff: solarSplit.cosZEff,
    sinZEff: solarSplit.sinZEff,
  });

  // Shade physical solution (zero shortwave radiation)
  const tgShadeK = solveGlobeTempK({
    tempK,
    wind2mMs,
    pressureHPa,
    epsAtm,
    sTotal: 0,
    sDiffuse: 0,
    sDirectNormal: 0,
  });

  const twShadeK = solveWetBulbTempK({
    tempK,
    vaporPressureHPa: ea,
    wind2mMs,
    pressureHPa,
    epsAtm,
    sTotal: 0,
    sDiffuse: 0,
    sDirectNormal: 0,
    cosZEff: 0,
    sinZEff: 1,
  });

  let wbgtC: number;
  let wbgtShadeC: number;
  let globeC: number;
  let wetBulbC: number;
  let method: 'liljegren' | 'bom-fallback';

  if (tgOutK != null && twOutK != null) {
    globeC = tgOutK - 273.15;
    wetBulbC = twOutK - 273.15;
    wbgtC = 0.7 * wetBulbC + 0.2 * globeC + 0.1 * tempC;

    if (tgShadeK != null && twShadeK != null) {
      const shadeGlobeC = tgShadeK - 273.15;
      const shadeWetBulbC = twShadeK - 273.15;
      wbgtShadeC = 0.7 * shadeWetBulbC + 0.2 * shadeGlobeC + 0.1 * tempC;
    } else {
      wbgtShadeC = Math.min(wbgtC, 0.567 * tempC + 0.393 * ea + 3.94);
    }

    method = 'liljegren';
  } else {
    // BoM empirical fallback ONLY if physical bisection cannot bracket a root
    wbgtC = 0.567 * tempC + 0.393 * ea + 3.94;
    wbgtShadeC = wbgtC;
    globeC = tempC;
    wetBulbC = tempC - (100 - humidity) / 5;
    method = 'bom-fallback';
  }

  const wbgtF = cToF(wbgtC);
  const wbgtShadeF = cToF(wbgtShadeC);
  const risk = assessWBGTRisk(wbgtF, params.sessionType, params.heatAcclimation);

  return {
    wbgtC: round1(wbgtC),
    wbgtF: round1(wbgtF),
    wbgtShadeC: round1(wbgtShadeC),
    wbgtShadeF: round1(wbgtShadeF),
    globeC: round1(globeC),
    wetBulbC: round1(wetBulbC),
    solarZenithDeg: round1(solarZenithDeg),
    wind2mMs: Math.round(wind2mMs * 100) / 100,
    method,
    flag: risk.flag,
    riskLevel: risk.riskLevel,
    riskMessage: risk.riskMessage,
  };
}
