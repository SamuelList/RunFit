import { describe, expect, it, vi } from 'vitest';
import { buildAIGearPrompt, collectOwnedGearByCategory } from '../aiPrompt';
import { computeHydrationPlan } from '../hydration';
import { computePaceAdjustment } from '../paceAdjuster';
import { computeRunScore } from '../scoring';
import { computeSunEvents } from '../solar';
import { createDefaultInventory } from '../../services/cache';
import { requestAIGearAdvice } from '../../services/aiGearService';
import type { CanonicalWeather, Place, RunnerProfile, SessionContext } from '../types';

function makeFixtureWeather(): CanonicalWeather {
  const epochMs = Date.UTC(2026, 10, 10, 13, 0, 0); // 7:00 AM CST
  const utcOffsetSeconds = -21600;
  const basePoint = {
    time: '2026-11-10T07:00',
    epochMs,
    localHour: 7,
    localDateKey: '2026-11-10',
    tempC: 6.5,
    apparentC: 4.5,
    dewPointC: 2.0,
    humidity: 72,
    windMs: 5.5,
    windGustsMs: 9.0,
    windDirDeg: 315,
    precipMm: 0.2,
    precipProb: 25,
    snowfallCm: 0,
    weatherCode: 2,
    cloudCover: 60,
    visibilityM: 16000,
    uvIndex: 1,
    pressureHPa: 1018,
    shortwaveWm2: 90,
    directWm2: 50,
    diffuseWm2: 40,
    isDay: true,
    airQuality: {
      usAqi: 28,
      pm25: 6.1,
      pm10: 11,
      ozone: 42,
      grassPollen: 0,
      birchPollen: 0,
      ragweedPollen: 0,
      alderPollen: 0,
    },
  };

  return {
    fetchedAtMs: epochMs,
    lat: 39.0997,
    lon: -94.5786,
    elevationM: 277,
    timezone: 'America/Chicago',
    utcOffsetSeconds,
    current: basePoint,
    hourly: [basePoint],
    minutely15: [],
    daily: [],
    sunEvents: computeSunEvents({
      timestamp: epochMs,
      latitude: 39.0997,
      longitude: -94.5786,
      utcOffsetSeconds,
    }),
    alerts: [],
    sources: { forecast: 'Open-Meteo', airQuality: 'Open-Meteo Air Quality', alerts: null },
  };
}

const FIXTURE_PLACE: Place = {
  name: 'Kansas City, MO',
  lat: 39.0997,
  lon: -94.5786,
  source: 'gps',
};

const FIXTURE_PROFILE: RunnerProfile = {
  unitSystem: 'imperial',
  gender: 'Male',
  referencePaceSecPerKm: 270,
  heatAcclimation: 'partial',
  tempSensitivity: 0,
  runnerBoldness: 0,
  coldHands: false,
  runHoursStart: 5,
  runHoursEnd: 20,
  tomorrowRunHour: 6,
  tomorrowSessionType: 'easy',
  theme: 'system',
  twilightTerms: 'dawn-dusk',
  kitPreference: 'performance',
  showNightVisibilityCard: false,
  geminiModel: 'auto',
};

const FIXTURE_SESSION: SessionContext = {
  sessionType: 'tempo',
  durationMin: 60,
};

describe('AI Gear Prompt Assembly', () => {
  it('includes weather telemetry, run time, session, and ONLY owned gear (strictly omitting unowned items like Running Vest)', () => {
    const weather = makeFixtureWeather();
    const score = computeRunScore({
      current: weather.current,
      lat: weather.lat,
      lon: weather.lon,
      session: FIXTURE_SESSION,
      profile: FIXTURE_PROFILE,
    });
    const pace = computePaceAdjustment({
      weather: weather.current,
      wbgt: score.wbgt,
      dewPointC: score.dewPointC,
      session: FIXTURE_SESSION,
      profile: FIXTURE_PROFILE,
    });
    const hydration = computeHydrationPlan({
      weather: weather.current,
      wbgt: score.wbgt,
      session: FIXTURE_SESSION,
      profile: FIXTURE_PROFILE,
    });

    const inventory = createDefaultInventory(true);
    // Running Vest is unowned by default; also mark Rain Shell and Headlamp unowned
    inventory.ownedCatalog.vest = false;
    inventory.ownedCatalog.rain_shell = false;
    inventory.ownedCatalog.headlamp = false;
    inventory.customItems = [
      {
        id: 'custom_jacket',
        name: 'Patagonia Houdini Jacket',
        category: 'outerwear',
        replacesKey: 'windbreaker',
        tempHint: '35–55°F windy',
        notes: 'Packable shell',
        owned: true,
      },
      {
        id: 'custom_unowned',
        name: 'Unowned Carbon Racers',
        category: 'footwear_visibility',
        owned: false,
      },
    ];

    const prompt = buildAIGearPrompt({
      place: FIXTURE_PLACE,
      weather,
      point: weather.current,
      score,
      pace,
      hydration,
      session: FIXTURE_SESSION,
      profile: FIXTURE_PROFILE,
      inventory,
      targetLabel: 'Now',
    });

    // Weather & run context present
    expect(prompt).toContain('Location: Kansas City, MO');
    expect(prompt).toContain('Run Time: Now');
    expect(prompt).toContain('Air Temp:');
    expect(prompt).toContain('Dew Point:');
    expect(prompt).toContain('Wind:');
    expect(prompt).toContain('Session: Tempo / Threshold (1h)');

    // Owned items present
    expect(prompt).toContain('Long-Sleeve Tech Shirt');
    expect(prompt).toContain('Patagonia Houdini Jacket (35–55°F windy — Packable shell)');
    expect(prompt).toContain('Running Shorts');

    // Owned custom replacement replaces standard Windbreaker entry to avoid duplicates
    expect(prompt).not.toContain('Windbreaker Shell');

    // Unowned catalog items & unowned custom items strictly ABSENT
    expect(prompt).not.toContain('Running Vest');
    expect(prompt).not.toContain('Waterproof Rain Shell');
    expect(prompt).not.toContain('Headlamp / Chest Light');
    expect(prompt).not.toContain('Unowned Carbon Racers');
  });

  it('handles an empty closet cleanly without leaking any catalog items', () => {
    const emptyInv = createDefaultInventory(true);
    for (const key of Object.keys(emptyInv.ownedCatalog)) {
      emptyInv.ownedCatalog[key] = false;
    }
    expect(collectOwnedGearByCategory(emptyInv)).toEqual([]);
  });
});

describe('AI Gear Service HTTP Handling', () => {
  it('returns advice on 200 OK and posts exact prompt payload to /api/generate-gear', async () => {
    const mockFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        success: true,
        data: '### Recommended Outfit\n- Long-Sleeve Tech Shirt\n- Running Shorts',
      }),
    }));

    const result = await requestAIGearAdvice('Test prompt payload', mockFetch as unknown as typeof fetch);

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/generate-gear',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'Test prompt payload' }),
      })
    );
    expect(result).toEqual({
      ok: true,
      advice: '### Recommended Outfit\n- Long-Sleeve Tech Shirt\n- Running Shorts',
    });
  });

  it('sends selected model in POST payload, surfaces resolved model on 200, and handles 400 unsupported model', async () => {
    const mockFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        success: true,
        data: 'Outfit advice',
        model: 'gemini-4-hydrogen',
      }),
    }));

    const result = await requestAIGearAdvice('Prompt text', {
      model: 'gemini-4-hydrogen',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/generate-gear',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ prompt: 'Prompt text', model: 'gemini-4-hydrogen' }),
      })
    );
    expect(result).toEqual({
      ok: true,
      advice: 'Outfit advice',
      model: 'gemini-4-hydrogen',
    });

    const mock400 = vi.fn(async () => ({
      ok: false,
      status: 400,
      headers: { get: () => 'application/json' },
      json: async () => ({
        success: false,
        error: 'Unsupported model',
      }),
    }));
    const errRes = await requestAIGearAdvice('Prompt text', {
      model: 'gemini-4-hydrogen',
      fetchImpl: mock400 as unknown as typeof fetch,
    });
    expect(errRes.ok).toBe(false);
    if (!errRes.ok) {
      expect(errRes.kind).toBe('server_error');
      expect(errRes.status).toBe(400);
      expect(errRes.message).toMatch(/unsupported model/i);
    }
  });

  it('handles 429 cooldown with remainingMs and plain user-facing message', async () => {
    const mockFetch = vi.fn(async () => ({
      ok: false,
      status: 429,
      headers: { get: () => 'application/json' },
      json: async () => ({
        success: false,
        error: 'Cooldown',
        remainingMs: 42_000,
      }),
    }));

    const result = await requestAIGearAdvice('Prompt', mockFetch as unknown as typeof fetch);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.kind).toBe('cooldown');
      expect(result.remainingMs).toBe(42_000);
      expect(result.message).toMatch(/42s/i);
      expect(result.message).toMatch(/copy prompt/i);
    }
  });

  it('handles 500 GEMINI_API_KEY not configured with a plain actionable message', async () => {
    const mockFetch = vi.fn(async () => ({
      ok: false,
      status: 500,
      headers: { get: () => 'application/json' },
      json: async () => ({
        success: false,
        error: 'GEMINI_API_KEY not configured',
      }),
    }));

    const result = await requestAIGearAdvice('Prompt', mockFetch as unknown as typeof fetch);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.kind).toBe('not_configured');
      expect(result.message).toMatch(/not configured/i);
      expect(result.message).toMatch(/copy prompt/i);
    }
  });

  it('handles 404 unavailable and network errors cleanly without throwing', async () => {
    const mock404 = vi.fn(async () => ({
      ok: false,
      status: 404,
      headers: { get: () => 'text/plain' },
      text: async () => 'Not found',
    }));
    const res404 = await requestAIGearAdvice('Prompt', mock404 as unknown as typeof fetch);
    expect(res404.ok).toBe(false);
    if (!res404.ok) {
      expect(res404.kind).toBe('unavailable');
    }

    const mockNetworkFail = vi.fn(async () => {
      throw new Error('Failed to fetch');
    });
    const resNet = await requestAIGearAdvice('Prompt', mockNetworkFail as unknown as typeof fetch);
    expect(resNet.ok).toBe(false);
    if (!resNet.ok) {
      expect(resNet.kind).toBe('unavailable');
      expect(resNet.message).toMatch(/could not reach/i);
    }
  });
});
