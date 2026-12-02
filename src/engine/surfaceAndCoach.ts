/**
 * Surface Hazard Detection & Pro-Runner Coach Guidance Engine
 *
 * Synthesizes official NWS alerts, WMO weather hazards, surface physics
 * (black ice, snow/slush, rain, hot asphalt, visibility, AQI, gusts),
 * Run Score, Pace Adjuster, and Hydration Plan into structured warnings,
 * a concise headline, and 2–4 non-repetitive strategy tips modulated by
 * runnerBoldness and unitSystem.
 */

import { decodeWeatherCode } from './thermal';
import type {
  CoachGuidance,
  CurrentWeather,
  HourlyWeatherPoint,
  HydrationPlan,
  OfficialAlert,
  PaceAdjustmentResult,
  RunnerProfile,
  RunScoreResult,
  SessionContext,
  SurfaceSeverity,
  SurfaceWarning,
} from './types';
import {
  compassDirection,
  formatFluid,
  formatPace,
  formatPaceDelta,
  formatTempDelta,
  formatTempWithUnit,
  formatVisibility,
  formatWind,
} from './units';

export interface ComputeCoachGuidanceParams {
  weather: CurrentWeather | HourlyWeatherPoint;
  score: RunScoreResult;
  pace: PaceAdjustmentResult;
  hydration: HydrationPlan;
  alerts?: OfficialAlert[];
  session: SessionContext;
  profile: Pick<RunnerProfile, 'runnerBoldness' | 'unitSystem' | 'heatAcclimation'>;
}

const SEVERITY_RANK: Record<SurfaceSeverity, number> = {
  safe: 0,
  caution: 1,
  warning: 2,
  danger: 3,
};

function mapAlertSeverity(severity: OfficialAlert['severity']): SurfaceSeverity {
  if (severity === 'Extreme' || severity === 'Severe') return 'danger';
  if (severity === 'Moderate') return 'warning';
  return 'caution';
}

export function computeCoachGuidance(params: ComputeCoachGuidanceParams): CoachGuidance {
  const { weather, score, pace, hydration, alerts = [], session, profile } = params;
  const unit = profile.unitSystem;
  const boldness = profile.runnerBoldness;
  const codeInfo = decodeWeatherCode(weather.weatherCode, weather.isDay);

  const warnings: SurfaceWarning[] = [];

  // -------------------------------------------------------------------------
  // 1. Official NWS / Meteorological Alerts
  // -------------------------------------------------------------------------
  const seenAlertEvents = new Set<string>();
  for (const alert of alerts) {
    const key = alert.event.trim().toLowerCase();
    if (!key || seenAlertEvents.has(key)) continue;
    seenAlertEvents.add(key);

    warnings.push({
      id: `nws-${alert.id}`,
      type: 'nws',
      severity: mapAlertSeverity(alert.severity),
      title: alert.event,
      detail: alert.headline || alert.instruction || alert.description.slice(0, 140),
    });
    if (seenAlertEvents.size >= 3) break;
  }

  // -------------------------------------------------------------------------
  // 2. Thunderstorm & Lightning (WMO 95–99)
  // -------------------------------------------------------------------------
  if (codeInfo.isThunderstorm) {
    warnings.push({
      id: 'lightning-storm',
      type: 'lightning',
      severity: 'danger',
      title: 'Lightning & Thunderstorm Hazard',
      detail: `${codeInfo.label} detected — avoid open roads, tracks, and ridgelines; wait 30 min after last thunder or run indoors.`,
    });
  }

  // -------------------------------------------------------------------------
  // 3. Freezing Rain, Black Ice & Sub-Freezing Frost
  // -------------------------------------------------------------------------
  const hasWetness =
    weather.precipMm > 0.05 ||
    score.totalPrecipMm > 0.1 ||
    (codeInfo.isPrecip && !codeInfo.isSnow);
  const isFrostDeposition =
    weather.tempC <= 1.0 &&
    (weather.weatherCode === 48 ||
      (weather.tempC <= score.frostPointC + 0.5 && (hasWetness || weather.humidity >= 88)));

  if (codeInfo.isFreezingPrecip) {
    warnings.push({
      id: 'ice-freezing-precip',
      type: 'ice',
      severity: 'danger',
      title: 'Freezing Rain & Glaze Ice',
      detail: `${codeInfo.label} at ${formatTempWithUnit(weather.tempC, unit)} creates invisible sheet ice — traction spikes or treadmill strongly advised.`,
    });
  } else if (weather.tempC <= 1.5 && hasWetness) {
    warnings.push({
      id: 'ice-black-ice',
      type: 'ice',
      severity: weather.tempC <= 0 ? 'danger' : 'warning',
      title: 'Black Ice Risk',
      detail: `Wet pavement near freezing (${formatTempWithUnit(weather.tempC, unit)}) can glaze bridges, overpasses, and shaded turns.`,
    });
  } else if (isFrostDeposition) {
    warnings.push({
      id: 'ice-frost',
      type: 'ice',
      severity: 'warning',
      title: 'Surface Frost & Slick Spots',
      detail: `Air temp (${formatTempWithUnit(weather.tempC, unit)}) meets the frost point (${formatTempWithUnit(score.frostPointC, unit)}) — watch boardwalks and shaded asphalt.`,
    });
  }

  // -------------------------------------------------------------------------
  // 4. Snow & Slush
  // -------------------------------------------------------------------------
  if (weather.snowfallCm > 0 || codeInfo.isSnow) {
    const heavySnow =
      weather.snowfallCm >= 1.5 || weather.weatherCode === 75 || weather.weatherCode === 86;
    warnings.push({
      id: 'snow-slush',
      type: 'snow',
      severity: heavySnow ? 'warning' : 'caution',
      title: heavySnow ? 'Heavy Snow & Deep Slush' : 'Snow & Slushy Footing',
      detail: heavySnow
        ? 'Expect compromised traction and heavier turnover — shorten stride and wear lugged/trail shoes.'
        : 'Light snow or slush reduces cornering grip; shorten cadence on turns and painted crossings.',
    });
  }

  // -------------------------------------------------------------------------
  // 5. Heavy / Moderate Rain (when not already freezing or snow)
  // -------------------------------------------------------------------------
  const alreadyFrozenOrSnow =
    codeInfo.isFreezingPrecip ||
    codeInfo.isSnow ||
    weather.snowfallCm > 0 ||
    (weather.tempC <= 1.5 && hasWetness);

  if (!alreadyFrozenOrSnow) {
    const heavyRain = weather.precipMm >= 4.0 || score.totalPrecipMm >= 6.0;
    const modRain =
      weather.precipMm >= 1.0 || score.totalPrecipMm >= 2.0 || codeInfo.isPrecip;

    if (heavyRain) {
      warnings.push({
        id: 'wet-heavy-rain',
        type: 'wet',
        severity: 'warning',
        title: 'Heavy Rain & Standing Water',
        detail: 'Puddles, slick road paint, and reduced driver visibility — wear high-drainage shoes and bright visibility gear.',
      });
    } else if (modRain) {
      warnings.push({
        id: 'wet-rain',
        type: 'wet',
        severity: 'caution',
        title: 'Wet & Slick Surfaces',
        detail: 'Watch painted crosswalks, wet leaves, and metal grates; apply anti-chafe and wear synthetic socks.',
      });
    }
  }

  // -------------------------------------------------------------------------
  // 6. Hot Asphalt / Radiant Pavement Heat
  // -------------------------------------------------------------------------
  if (score.wbgt.wbgtC >= 26 || (weather.tempC >= 30 && weather.shortwaveWm2 >= 400)) {
    const extremeHeat = score.wbgt.wbgtC >= 28;
    warnings.push({
      id: 'heat-pavement',
      type: 'heat-pavement',
      severity: extremeHeat ? 'danger' : 'warning',
      title: extremeHeat ? 'Extreme Radiant Heat & Hot Asphalt' : 'Hot Asphalt & Radiant Load',
      detail: extremeHeat
        ? `Outdoor WBGT ${formatTempWithUnit(score.wbgt.wbgtC, unit)} with intense surface radiation — prioritize shaded trails, cooling stops, or an indoor alternative.`
        : `Sunlit asphalt radiates extra heat (${formatTempWithUnit(score.wbgt.wbgtC, unit)} WBGT vs ${formatTempWithUnit(score.wbgt.wbgtShadeC, unit)} shade) — favor tree-lined routes.`,
    });
  }

  // -------------------------------------------------------------------------
  // 7. Low Visibility / Fog
  // -------------------------------------------------------------------------
  const isFogCode = weather.weatherCode === 45 || weather.weatherCode === 48;
  if (weather.visibilityM < 1500 || isFogCode) {
    const severeFog = weather.visibilityM < 500;
    warnings.push({
      id: 'visibility-low',
      type: 'visibility',
      severity: severeFog ? 'warning' : 'caution',
      title: severeFog ? 'Dense Fog — Very Low Visibility' : 'Reduced Visibility',
      detail: `Visibility down to ${formatVisibility(weather.visibilityM, unit)} — wear reflective gear or an active light and stay off narrow road shoulders.`,
    });
  }

  // -------------------------------------------------------------------------
  // 8. Unhealthy Air Quality (US AQI >= 101)
  // -------------------------------------------------------------------------
  const usAqi = weather.airQuality?.usAqi ?? null;
  if (usAqi != null && usAqi >= 101) {
    const aqiSeverity: SurfaceSeverity =
      usAqi >= 201 ? 'danger' : usAqi >= 151 ? 'warning' : 'caution';
    warnings.push({
      id: 'aqi-unhealthy',
      type: 'aqi',
      severity: aqiSeverity,
      title:
        usAqi >= 201
          ? `Very Unhealthy Air (AQI ${Math.round(usAqi)})`
          : usAqi >= 151
            ? `Unhealthy Air Quality (AQI ${Math.round(usAqi)})`
            : `Sensitive Air Quality (AQI ${Math.round(usAqi)})`,
      detail:
        usAqi >= 151
          ? 'High minute ventilation amplifies smoke/particulate uptake — move hard workouts indoors or shorten easy mileage.'
          : 'Sensitive runners should dial back high-intensity intervals and avoid high-traffic roadways.',
    });
  }

  // -------------------------------------------------------------------------
  // 9. High Wind Gusts (>= 13 m/s / ~30 mph)
  // -------------------------------------------------------------------------
  if (weather.windGustsMs >= 13 || weather.windMs >= 11) {
    const strongGusts = weather.windGustsMs >= 18;
    warnings.push({
      id: 'wind-gusts',
      type: 'wind',
      severity: strongGusts ? 'warning' : 'caution',
      title: strongGusts ? 'Severe Wind Gusts & Debris Risk' : 'High Wind Gusts',
      detail: `Gusts to ${formatWind(weather.windGustsMs, unit)} from the ${compassDirection(weather.windDirDeg)} — stay alert for crosswind push and falling branches.`,
    });
  }

  // Sort highest severity first
  warnings.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);

  const surfaceSeverity: SurfaceSeverity =
    warnings.length > 0 ? warnings[0].severity : 'safe';

  // -------------------------------------------------------------------------
  // Headline & 2–4 Crisp, Non-Repetitive Strategy Tips (Boldness-Modulated)
  // -------------------------------------------------------------------------
  const headline = buildHeadline({
    score,
    surfaceSeverity,
    warnings,
    boldness,
    session,
    unit,
    weather,
  });

  const strategyTips = buildStrategyTips({
    weather,
    score,
    pace,
    hydration,
    warnings,
    session,
    boldness,
    unit,
    heatAcclimation: profile.heatAcclimation,
  });

  return {
    headline,
    strategyTips,
    surfaceSeverity,
    warnings,
  };
}

function buildHeadline(ctx: {
  score: RunScoreResult;
  surfaceSeverity: SurfaceSeverity;
  warnings: SurfaceWarning[];
  boldness: number;
  session: SessionContext;
  unit: RunnerProfile['unitSystem'];
  weather: CurrentWeather | HourlyWeatherPoint;
}): string {
  const { score, surfaceSeverity, warnings, boldness, session, unit, weather } = ctx;
  const hasLightning = warnings.some((w) => w.type === 'lightning');
  const hasIce = warnings.some((w) => w.type === 'ice' && w.severity === 'danger');
  const hasSevereAqi = warnings.some((w) => w.type === 'aqi' && w.severity === 'danger');

  if (hasLightning) {
    return 'Hold off outdoors — lightning risk makes treadmill or a later window the smart call.';
  }
  if (hasIce) {
    return 'Glaze ice on the roads — move indoors or drop pace with winter traction.';
  }
  if (hasSevereAqi) {
    return 'Hazardous air quality — protect your lungs and shift this session indoors.';
  }

  if (score.displayScore >= 85 && surfaceSeverity === 'safe') {
    if (session.sessionType === 'race' || session.sessionType === 'tempo' || session.sessionType === 'intervals') {
      return `Fast-day conditions at ${formatTempWithUnit(weather.tempC, unit)} — green light to hit target splits.`;
    }
    return `Dialed-in ${formatTempWithUnit(weather.tempC, unit)} weather — smooth sailing for your ${session.sessionType} run.`;
  }

  if (score.dominantStress === 'heat') {
    if (score.wbgt.flag === 'black') {
      return boldness >= 1
        ? `Black-flag heat (${formatTempWithUnit(score.wbgt.wbgtC, unit)} WBGT) — cut volume, lock onto RPE, and stay near shade.`
        : `Black-flag heat (${formatTempWithUnit(score.wbgt.wbgtC, unit)} WBGT) — reschedule to dawn or shift indoors.`;
    }
    if (score.wbgt.flag === 'red') {
      return boldness >= 1
        ? `Red-flag heat (${formatTempWithUnit(score.wbgt.wbgtC, unit)} WBGT) — earn your miles by effort, not watch pace.`
        : `High heat load (${formatTempWithUnit(score.wbgt.wbgtC, unit)} WBGT) — ease off pace and prioritize cooling.`;
    }
    return `Warm thermal load — stay patient in the first half and stay ahead of hydration.`;
  }

  if (score.dominantStress === 'cold') {
    return boldness >= 1
      ? `Crisp ${formatTempWithUnit(score.feelsLikeC, unit)} wind chill — layer smart, warm up thoroughly, and get after it.`
      : `Biting ${formatTempWithUnit(score.feelsLikeC, unit)} wind chill — cover extremities and keep footing conservative.`;
  }

  if (score.dominantStress === 'wind') {
    return `Windy ${formatWind(weather.windMs, unit)} outing — start into the headwind and ride the tailwind home.`;
  }

  if (score.dominantStress === 'precip') {
    return boldness <= -1
      ? 'Wet weather window — consider waiting for a dry gap or swapping to the treadmill.'
      : 'Wet miles ahead — embrace the grit with slick-surface awareness and light layers.';
  }

  if (score.dominantStress === 'aqi') {
    return 'Elevated air particulates — keep intensity controlled and avoid busy corridors.';
  }

  return `Solid ${score.label.toLowerCase()} window (${score.displayScore}/100) — minor adjustments keep this session on track.`;
}

function buildStrategyTips(ctx: {
  weather: CurrentWeather | HourlyWeatherPoint;
  score: RunScoreResult;
  pace: PaceAdjustmentResult;
  hydration: HydrationPlan;
  warnings: SurfaceWarning[];
  session: SessionContext;
  boldness: number;
  unit: RunnerProfile['unitSystem'];
  heatAcclimation: RunnerProfile['heatAcclimation'];
}): string[] {
  const { weather, score, pace, hydration, warnings, session, boldness, unit, heatAcclimation } = ctx;
  const tips: string[] = [];

  const pushUnique = (tip: string) => {
    if (tips.length < 4 && tip && !tips.includes(tip)) {
      tips.push(tip);
    }
  };

  // 1. Pacing / Effort tip
  if (pace.heatSlowdownPct >= 2.0) {
    const acclTag =
      heatAcclimation === 'unacclimated'
        ? 'Give yourself 10–14 days to build full heat acclimation.'
        : 'Even with acclimation, hold early splits back to cap core temp.';
    pushUnique(
      `Adjust pace by ${formatPaceDelta(pace.heatDeltaSecPerKm, unit)} (~${formatPace(pace.adjustedPaceSecPerKm, unit)}) and run by RPE. ${acclTag}`
    );
  } else if (pace.headwindDeltaSecPerKm >= 6) {
    const dir = compassDirection(weather.windDirDeg);
    pushUnique(
      `Head out into the ${dir} wind (${formatPaceDelta(pace.headwindDeltaSecPerKm, unit)} drag) while legs are fresh so you finish with the ${formatPaceDelta(pace.tailwindDeltaSecPerKm, unit)} tailwind.`
    );
  } else if (score.dominantStress === 'cold') {
    pushUnique(
      `Start with 5–10 min of dynamic indoor mobility so muscles hit stride warm despite ${formatTempWithUnit(score.feelsLikeC, unit)} feels-like air.`
    );
  } else if (score.displayScore >= 85) {
    pushUnique(
      `Conditions support full goal pacing (${formatPace(pace.referencePaceSecPerKm, unit)}) — lock into smooth, even negative splits.`
    );
  }

  // 2. Surface / Safety / Route tip
  const hasShadeBenefit = score.wbgt.wbgtC - score.wbgt.wbgtShadeC >= 2.2 && score.wbgt.wbgtC >= 19;
  const hasIceOrSnow = warnings.some((w) => w.type === 'ice' || w.type === 'snow');
  const hasAqi = warnings.some((w) => w.type === 'aqi');
  const hasLightning = warnings.some((w) => w.type === 'lightning');

  if (hasLightning) {
    pushUnique(
      'Swap to a treadmill workout or wait until storms clear the area for at least 30 minutes.'
    );
  } else if (hasIceOrSnow) {
    pushUnique(
      boldness <= -1
        ? 'Skip speedwork on slick pavement — take today inside or move to cleared, flat paths.'
        : 'Shorten your stride, raise cadence slightly, and avoid hard surges on bridges or painted lines.'
    );
  } else if (hasAqi) {
    pushUnique(
      'Shift away from major roads and cap effort in Zone 2 to minimize deep particulate inhalation.'
    );
  } else if (hasShadeBenefit) {
    pushUnique(
      `Choose tree-lined or shaded trails — getting out of direct sun drops WBGT from ${formatTempWithUnit(score.wbgt.wbgtC, unit)} to ${formatTempWithUnit(score.wbgt.wbgtShadeC, unit)}.`
    );
  } else if (score.tempSwingC >= 4.0) {
    pushUnique(
      `Expect a ${formatTempDelta(score.tempSwingC, unit).replace(/^\+/, '')} temperature swing during your run — dress for the warmer half with a stowable layer.`
    );
  }

  // 3. Hydration & Fueling tip
  if (hydration.electrolytePriority === 'essential' || hydration.carbsGPerHr >= 60) {
    const carbPart =
      hydration.carbsGPerHr > 0 ? ` plus ${hydration.carbsGPerHr} g/hr carbs` : '';
    pushUnique(
      `Target ${formatFluid(hydration.fluidTargetMlPerHr, unit)}/hr and ${hydration.sodiumMgPerHr} mg/hr sodium${carbPart} — start sipping before thirst hits.`
    );
  } else if (hydration.carbsGPerHr > 0) {
    pushUnique(
      `Pack ~${hydration.totalCarbsG} g carbs (${hydration.carbsGPerHr} g/hr) to keep late-run form sharp across your ${session.durationMin}-minute window.`
    );
  } else if (weather.tempC <= 2) {
    pushUnique(
      `Cold air hides sweat loss (~${formatFluid(hydration.sweatRateMlPerHr, unit)}/hr) — drink ${formatFluid(hydration.totalFluidMl, unit)} around your session.`
    );
  }

  // 4. Boldness-modulated / UV / Closing tactical tip to guarantee 2–4 crisp tips
  if (tips.length < 3 && weather.isDay && weather.uvIndex >= 6) {
    pushUnique(
      `UV ${Math.round(weather.uvIndex)} overhead — wear sweat-proof SPF, sunglasses, and a breathable light-colored cap.`
    );
  }

  if (tips.length < 2) {
    if (boldness >= 1) {
      pushUnique(
        'Bank steady aerobic rhythm early and save a controlled pick-up for the final 10–15 minutes.'
      );
    } else if (boldness <= -1) {
      pushUnique(
        'Keep the opening 15 minutes conservatively paced and listen to breathing before settling into rhythm.'
      );
    } else {
      pushUnique(
        'Start 5–10% easier for the first mile to let heart rate stabilize before locking onto rhythm.'
      );
    }
  }

  return tips.slice(0, 4);
}
