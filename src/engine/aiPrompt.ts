import { GEAR_CATALOG, GEAR_CATEGORIES } from './gearCatalog';
import { SESSION_META } from './scoring';
import { decodeWeatherCode } from './thermal';
import { formatLocationClock } from './timezone';
import type {
  CanonicalWeather,
  CurrentWeather,
  CustomGearItem,
  GearInventory,
  HourlyWeatherPoint,
  HydrationPlan,
  PaceAdjustmentResult,
  Place,
  RunnerProfile,
  RunScoreResult,
  SessionContext,
} from './types';
import {
  compassDirection,
  formatDuration,
  formatFluid,
  formatPace,
  formatPaceDelta,
  formatPrecip,
  formatTempDelta,
  formatTempWithUnit,
  formatWind,
} from './units';

export interface BuildAIGearPromptParams {
  place: Place;
  weather: CanonicalWeather;
  point?: CurrentWeather | HourlyWeatherPoint;
  score: RunScoreResult;
  pace: PaceAdjustmentResult;
  hydration: HydrationPlan;
  session: SessionContext;
  profile: RunnerProfile;
  inventory: GearInventory;
  targetLabel?: string; // e.g. "Now" or "Tomorrow 6 AM"
}

/**
 * Resolve ONLY owned built-in catalog items and owned custom items, grouped by category.
 * Unowned items (ownedCatalog[key] === false or custom.owned === false) are NEVER returned.
 */
export function collectOwnedGearByCategory(inventory: GearInventory): Array<{
  categoryLabel: string;
  items: Array<{ name: string; detail?: string }>;
}> {
  const groups: Array<{
    categoryLabel: string;
    items: Array<{ name: string; detail?: string }>;
  }> = [];

  const ownedCustom = (inventory.customItems || []).filter((item) => item.owned && item.name.trim());
  const replacedCatalogKeys = new Set(
    ownedCustom
      .map((c) => c.replacesKey)
      .filter((k): k is string => Boolean(k && GEAR_CATALOG[k]))
  );

  for (const cat of GEAR_CATEGORIES) {
    const entries: Array<{ name: string; detail?: string }> = [];

    // 1. Owned built-in catalog items in this category
    for (const entry of Object.values(GEAR_CATALOG)) {
      if (entry.category !== cat.key) continue;
      // Strict ownership check: must be explicitly true
      if (inventory.ownedCatalog[entry.key] !== true) continue;
      // If user has an owned custom piece explicitly replacing this catalog slot, list the custom piece instead
      if (replacedCatalogKeys.has(entry.key)) continue;
      entries.push({ name: entry.name });
    }

    // 2. Owned custom items in this category
    for (const custom of ownedCustom) {
      if (custom.category !== cat.key) continue;
      const parts: string[] = [];
      if (custom.tempHint?.trim()) parts.push(custom.tempHint.trim());
      if (custom.notes?.trim()) parts.push(custom.notes.trim());
      entries.push({
        name: custom.name.trim(),
        ...(parts.length > 0 ? { detail: parts.join(' — ') } : {}),
      });
    }

    if (entries.length > 0) {
      groups.push({ categoryLabel: cat.label, items: entries });
    }
  }

  return groups;
}

/**
 * Check whether an owned custom item matches a built-in gear key.
 */
export function findOwnedCustomReplacement(
  inventory: GearInventory | undefined,
  catalogKey: string
): CustomGearItem | undefined {
  if (!inventory?.customItems?.length) return undefined;
  return inventory.customItems.find(
    (item) => item.owned && item.replacesKey === catalogKey && item.name.trim().length > 0
  );
}

/**
 * Build the exact deterministic prompt used by BOTH:
 * 1) POST /api/generate-gear (Netlify Function -> Gemini)
 * 2) "Copy prompt for AI chat" button
 *
 * Guarantees:
 * - Includes live/target weather telemetry, run time, session type, duration, and runner profile.
 * - Lists ONLY owned built-in + custom gear items; unowned items are completely absent.
 */
export function buildAIGearPrompt(params: BuildAIGearPromptParams): string {
  const {
    place,
    weather,
    point,
    score,
    pace,
    hydration,
    session,
    profile,
    inventory,
    targetLabel,
  } = params;

  const cur = point || weather.current;
  const unit = profile.unitSystem;
  const sessionMeta = SESSION_META[session.sessionType] || SESSION_META.easy;
  const wxInfo = decodeWeatherCode(cur.weatherCode, cur.isDay);

  const runClock = formatLocationClock(
    cur.epochMs,
    weather.timezone,
    weather.utcOffsetSeconds
  );
  const runTimeLine = targetLabel
    ? `${targetLabel} (${runClock} local, ${cur.isDay ? 'Daylight' : 'Dark / Twilight'})`
    : `${runClock} local (${cur.isDay ? 'Daylight' : 'Dark / Twilight'})`;

  const sensitivityLabels: Record<number, string> = {
    [-2]: 'Runs very cold',
    [-1]: 'Runs slightly cold',
    0: 'Neutral',
    1: 'Runs slightly warm',
    2: 'Runs very warm',
  };

  const weatherLines: string[] = [
    `- Location: ${place.name}`,
    `- Run Time: ${runTimeLine}`,
    `- Conditions: ${wxInfo.label}`,
    `- Air Temp: ${formatTempWithUnit(cur.tempC, unit)} (Feels like ${formatTempWithUnit(score.feelsLikeC, unit)})`,
    `- Dew Point: ${formatTempWithUnit(score.dewPointC, unit)} | Humidity: ${Math.round(cur.humidity)}%`,
    `- Wind: ${formatWind(cur.windMs, unit)} from ${compassDirection(cur.windDirDeg)} (Gusts ${formatWind(cur.windGustsMs, unit)})`,
    `- Precipitation: ${Math.round(cur.precipProb)}% chance, ${formatPrecip(cur.precipMm, unit)}${cur.snowfallCm > 0 ? `, snow ${cur.snowfallCm.toFixed(1)} cm` : ''}`,
    `- Cloud Cover: ${Math.round(cur.cloudCover)}% | UV Index: ${Math.round(cur.uvIndex)}${cur.shortwaveWm2 > 0 ? ` | Solar: ${Math.round(cur.shortwaveWm2)} W/m²` : ''}`,
  ];

  if (score.wbgt.wbgtF >= 58) {
    weatherLines.push(
      `- Outdoor WBGT: ${formatTempWithUnit(score.wbgt.wbgtC, unit)} (Shade ${formatTempWithUnit(score.wbgt.wbgtShadeC, unit)}, Flag: ${score.wbgt.flag.toUpperCase()})`
    );
  }
  if (cur.tempC <= 10 && score.windChillC < cur.tempC - 0.5) {
    weatherLines.push(`- Wind Chill: ${formatTempWithUnit(score.windChillC, unit)}`);
  }
  if (score.tempSwingC >= 3) {
    weatherLines.push(
      `- Mid-Run Temp Swing (${formatDuration(session.durationMin)} window): ${formatTempDelta(score.tempSwingC, unit).replace(/^\+/, '')}`
    );
  }
  if (cur.airQuality?.usAqi != null) {
    weatherLines.push(
      `- Air Quality: US AQI ${Math.round(cur.airQuality.usAqi)}${cur.airQuality.pm25 != null ? ` (PM2.5 ${Math.round(cur.airQuality.pm25)} µg/m³)` : ''}`
    );
  }

  const runnerLines: string[] = [
    `- Session: ${sessionMeta.label} (${formatDuration(session.durationMin)})`,
    `- Reference Pace: ${formatPace(profile.referencePaceSecPerKm, unit)} | Weather-Adjusted Target: ${formatPace(pace.adjustedPaceSecPerKm, unit)} (${formatPaceDelta(pace.totalDeltaSecPerKm, unit)})`,
    `- Run Score: ${score.displayScore}/100 (${score.label})`,
    `- Hydration Target: ${formatFluid(hydration.fluidTargetMlPerHr, unit)}/hr, ${hydration.sodiumMgPerHr} mg sodium/hr${hydration.carbsGPerHr > 0 ? `, ${hydration.carbsGPerHr} g carbs/hr` : ''}`,
    `- Profile: ${profile.gender}, ${sensitivityLabels[profile.tempSensitivity] || 'Neutral'}, ${profile.heatAcclimation} heat acclimation, cold hands: ${profile.coldHands ? 'yes' : 'no'}, preference: ${profile.kitPreference}`,
  ];

  const ownedGroups = collectOwnedGearByCategory(inventory);
  const inventoryLines: string[] =
    ownedGroups.length > 0
      ? ownedGroups.map((g) => {
          const itemList = g.items
            .map((it) => (it.detail ? `${it.name} (${it.detail})` : it.name))
            .join(', ');
          return `- ${g.categoryLabel}: ${itemList}`;
        })
      : ['- No gear currently marked as owned in closet.'];

  return [
    'You are an expert running coach and apparel specialist. Recommend the exact running outfit and tactical weather adjustments for this run.',
    '',
    'WEATHER & CONDITIONS:',
    ...weatherLines,
    '',
    'RUNNER & SESSION:',
    ...runnerLines,
    '',
    'OWNED GEAR INVENTORY (ONLY recommend items from this list):',
    ...inventoryLines,
    '',
    'INSTRUCTIONS:',
    '1. Pick a specific outfit using ONLY items listed under OWNED GEAR INVENTORY above. Do not recommend any gear not listed.',
    '2. If a critical safety gap exists because an item is missing from the owned list, briefly note the gap and suggest the closest workaround using owned items.',
    '3. Format cleanly with: "Recommended Outfit" (bullet list), "Layering & Comfort Notes" (2–3 concise bullets), and "Pacing & Hydration Tip" (1–2 sentences).',
  ].join('\n');
}
