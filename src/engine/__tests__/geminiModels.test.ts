import { beforeEach, describe, expect, it } from 'vitest';
import {
  ALLOWED_EXPLICIT_GEMINI_MODELS,
  DEFAULT_GEMINI_MODEL_PREFERENCE,
  DEFAULT_SERVER_FALLBACK_MODEL,
  ESTIMATED_RUN_INPUT_TOKENS,
  ESTIMATED_RUN_OUTPUT_TOKENS,
  estimateCostPerRunUsd,
  formatCostPerRun,
  GEMINI_MODEL_OPTIONS,
  GEMINI_MODEL_PRICING_USD_PER_1M,
  getGeminiModelDisplayName,
  getRelativeCostRatio,
  MAX_ESTIMATED_COST_PER_RUN_USD,
  normalizeGeminiModelPreference,
} from '../geminiModels';
import { APP_VERSION, loadProfile, saveProfile } from '../../services/cache';

describe('Gemini Model Catalog & Pricing Calculations', () => {
  it('computes per-run cost dynamically from the verified pricing table with strictly ordered tiers', () => {
    for (const modelId of ALLOWED_EXPLICIT_GEMINI_MODELS) {
      const rates = GEMINI_MODEL_PRICING_USD_PER_1M[modelId];
      const expectedUsd =
        (ESTIMATED_RUN_INPUT_TOKENS * rates.inputUsdPer1M +
          ESTIMATED_RUN_OUTPUT_TOKENS * rates.outputUsdPer1M) /
        1_000_000;
      expect(estimateCostPerRunUsd(modelId)).toBeCloseTo(expectedUsd, 10);
    }

    const liteCost = estimateCostPerRunUsd('gemini-3.5-flash-lite');
    const hydrogenCost = estimateCostPerRunUsd('gemini-4-hydrogen');
    const neonCost = estimateCostPerRunUsd('gemini-4-neon');

    expect(liteCost).toBeLessThan(hydrogenCost);
    expect(hydrogenCost).toBeLessThan(neonCost);
    expect(MAX_ESTIMATED_COST_PER_RUN_USD).toBeCloseTo(neonCost, 10);

    // Proportional cost bar ratios normalize against the highest-cost option (1.0)
    expect(getRelativeCostRatio('gemini-4-neon')).toBeCloseTo(1, 6);
    expect(getRelativeCostRatio('gemini-4-hydrogen')).toBeCloseTo(hydrogenCost / neonCost, 6);
    expect(getRelativeCostRatio('gemini-3.5-flash-lite')).toBeCloseTo(liteCost / neonCost, 6);
    expect(getRelativeCostRatio('auto')).toBeCloseTo(
      estimateCostPerRunUsd(DEFAULT_SERVER_FALLBACK_MODEL) / neonCost,
      6
    );
  });

  it('exposes Auto plus all three live tiers with computed labels and ratios', () => {
    expect(GEMINI_MODEL_OPTIONS.map((o) => o.id)).toEqual([
      'auto',
      'gemini-3.5-flash-lite',
      'gemini-4-hydrogen',
      'gemini-4-neon',
    ]);

    for (const option of GEMINI_MODEL_OPTIONS) {
      expect(option.estimatedCostLabel).toBe(formatCostPerRun(option.estimatedCostUsd));
      expect(option.relativeCostRatio).toBeGreaterThan(0);
      expect(option.relativeCostRatio).toBeLessThanOrEqual(1);
    }

    expect(getGeminiModelDisplayName('gemini-3.5-flash-lite')).toBe('Gemini 3.5 Flash-Lite');
    expect(getGeminiModelDisplayName('gemini-4-hydrogen')).toBe('Gemini 4 Hydrogen');
    expect(getGeminiModelDisplayName('gemini-4-neon')).toBe('Gemini 4 Neon');
    expect(getGeminiModelDisplayName('custom-server-model')).toBe('custom-server-model');
  });

  it('normalizes valid preferences and rejects unknown strings back to auto', () => {
    expect(normalizeGeminiModelPreference('auto')).toBe('auto');
    expect(normalizeGeminiModelPreference('gemini-3.5-flash-lite')).toBe('gemini-3.5-flash-lite');
    expect(normalizeGeminiModelPreference('gemini-4-hydrogen')).toBe('gemini-4-hydrogen');
    expect(normalizeGeminiModelPreference('gemini-4-neon')).toBe('gemini-4-neon');

    expect(normalizeGeminiModelPreference('gemini-2.5-flash')).toBe('auto');
    expect(normalizeGeminiModelPreference('arbitrary-model')).toBe('auto');
    expect(normalizeGeminiModelPreference(undefined)).toBe(DEFAULT_GEMINI_MODEL_PREFERENCE);
    expect(normalizeGeminiModelPreference(123)).toBe('auto');
  });
});

describe('Gemini Model Settings Persistence & Migration', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('defaults existing users without geminiModel in runfit_settings_v2 to auto without wiping settings', () => {
    const legacyV2Settings = {
      unitSystem: 'metric',
      gender: 'Male',
      referencePaceSecPerKm: 250,
      heatAcclimation: 'acclimated',
      tempSensitivity: -1,
      runnerBoldness: 1,
      coldHands: true,
      runHoursStart: 6,
      runHoursEnd: 19,
      tomorrowRunHour: 7,
      tomorrowSessionType: 'tempo',
      theme: 'dark',
      twilightTerms: 'sunrise-sunset',
      kitPreference: 'comfort',
      showNightVisibilityCard: true,
    };
    localStorage.setItem('runfit_settings_v2', JSON.stringify(legacyV2Settings));

    const loaded = loadProfile();
    expect(loaded.geminiModel).toBe('auto');
    expect(loaded.unitSystem).toBe('metric');
    expect(loaded.referencePaceSecPerKm).toBe(250);
    expect(loaded.theme).toBe('dark');
    expect(APP_VERSION).toBe('2.2.0');
  });

  it('persists selected Gemini model across reload and sanitizes invalid stored values', () => {
    const profile = loadProfile();
    saveProfile({ ...profile, geminiModel: 'gemini-4-hydrogen' });

    const reloaded = loadProfile();
    expect(reloaded.geminiModel).toBe('gemini-4-hydrogen');

    // Corrupt stored model ID falls back safely to auto
    const stored = JSON.parse(localStorage.getItem('runfit_settings_v2') || '{}');
    stored.geminiModel = 'gemini-not-allowed';
    localStorage.setItem('runfit_settings_v2', JSON.stringify(stored));
    expect(loadProfile().geminiModel).toBe('auto');
  });
});
