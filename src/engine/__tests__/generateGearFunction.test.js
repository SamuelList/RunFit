import { describe, expect, it, vi } from 'vitest';
import {
  ALLOWED_EXPLICIT_GEMINI_MODELS,
  DEFAULT_SERVER_FALLBACK_MODEL,
} from '../geminiModels';
import {
  ALLOWED_GEMINI_MODELS,
  createGenerateGearHandler,
  DEFAULT_GEMINI_MODEL,
  resolveRequestedModel,
} from '../../../netlify/functions/generate-gear.mjs';

function makeMockDeps(overrides = {}) {
  const redisStore = new Map();
  const redis = {
    get: vi.fn(async (k) => redisStore.get(k) ?? null),
    set: vi.fn(async (k, v) => {
      redisStore.set(k, v);
      return 'OK';
    }),
  };

  const generateContentByModel = new Map();
  const getGenerativeModel = vi.fn(({ model }) => {
    const generateContent = vi.fn(async (prompt) => {
      if (overrides.failPrimary && model === overrides.failPrimary.model) {
        throw new Error(overrides.failPrimary.message);
      }
      return {
        response: {
          text: () => `Advice from ${model} for: ${prompt.slice(0, 20)}`,
        },
      };
    });
    generateContentByModel.set(model, generateContent);
    return { generateContent };
  });

  const createGenAI = vi.fn(() => ({ getGenerativeModel }));

  let currentNow = 1_700_000_000_000;
  const env = {
    GEMINI_API_KEY: 'test-placeholder-key',
    COOLDOWN_MS: '60000',
    ...(overrides.env || {}),
  };

  const handler = createGenerateGearHandler({
    getEnv: () => env,
    getRedis: () => redis,
    createGenAI,
    now: () => currentNow,
  });

  return {
    handler,
    redis,
    redisStore,
    createGenAI,
    getGenerativeModel,
    generateContentByModel,
    env,
    advanceMs: (ms) => {
      currentNow += ms;
    },
  };
}

describe('Netlify generate-gear function allowlist, caching, and error handling', () => {
  it('keeps server ALLOWED_GEMINI_MODELS and default fallback in exact lockstep with frontend settings options', () => {
    expect(ALLOWED_GEMINI_MODELS).toEqual(ALLOWED_EXPLICIT_GEMINI_MODELS);
    expect(DEFAULT_GEMINI_MODEL).toBe(DEFAULT_SERVER_FALLBACK_MODEL);
  });

  it('resolves auto/omitted to env GEMINI_MODEL or fallback, accepts listed models, and rejects unlisted strings', () => {
    expect(resolveRequestedModel(undefined, undefined)).toEqual({
      ok: true,
      modelId: 'gemini-3.5-flash-lite',
      isAuto: true,
    });
    expect(resolveRequestedModel('auto', 'gemini-4-hydrogen')).toEqual({
      ok: true,
      modelId: 'gemini-4-hydrogen',
      isAuto: true,
    });
    expect(resolveRequestedModel('gemini-4-neon', undefined)).toEqual({
      ok: true,
      modelId: 'gemini-4-neon',
      isAuto: false,
    });

    // Unlisted / malicious strings are rejected
    for (const bad of ['gemini-2.5-pro', 'gemini-4-carbon', 'models/evil', '../etc', 42, {}]) {
      const result = resolveRequestedModel(bad, undefined);
      expect(result.ok).toBe(false);
    }
  });

  it('rejects unlisted model strings with HTTP 400 and NEVER reaches the Gemini SDK or consumes cooldown', async () => {
    const ctx = makeMockDeps();
    const res = await ctx.handler({
      httpMethod: 'POST',
      body: JSON.stringify({ prompt: 'Recommend running gear', model: 'gemini-arbitrary-unlisted' }),
    });

    expect(res.statusCode).toBe(400);
    const body = JSON.parse(res.body);
    expect(body.success).toBe(false);
    expect(body.error).toMatch(/unsupported model/i);

    // Strictly never calls Gemini SDK or Redis cooldown
    expect(ctx.createGenAI).not.toHaveBeenCalled();
    expect(ctx.getGenerativeModel).not.toHaveBeenCalled();
    expect(ctx.redis.get).not.toHaveBeenCalled();
    expect(ctx.redis.set).not.toHaveBeenCalled();
  });

  it('accepts allowlisted models, caches GenerativeModel per model ID, and echoes resolved model', async () => {
    const ctx = makeMockDeps();

    // 1st call: gemini-4-hydrogen
    const res1 = await ctx.handler({
      httpMethod: 'POST',
      body: JSON.stringify({ prompt: 'Cool windy run', model: 'gemini-4-hydrogen' }),
    });
    expect(res1.statusCode).toBe(200);
    expect(JSON.parse(res1.body)).toMatchObject({
      success: true,
      model: 'gemini-4-hydrogen',
    });
    expect(ctx.getGenerativeModel).toHaveBeenCalledTimes(1);
    expect(ctx.getGenerativeModel).toHaveBeenCalledWith({ model: 'gemini-4-hydrogen' });

    // Advance past cooldown and call gemini-4-hydrogen again -> uses cached instance
    ctx.advanceMs(65_000);
    const res2 = await ctx.handler({
      httpMethod: 'POST',
      body: JSON.stringify({ prompt: 'Another run', model: 'gemini-4-hydrogen' }),
    });
    expect(res2.statusCode).toBe(200);
    expect(ctx.getGenerativeModel).toHaveBeenCalledTimes(1);

    // Advance past cooldown and switch to gemini-4-neon -> creates & caches second instance
    ctx.advanceMs(65_000);
    const res3 = await ctx.handler({
      httpMethod: 'POST',
      body: JSON.stringify({ prompt: 'Race day run', model: 'gemini-4-neon' }),
    });
    expect(res3.statusCode).toBe(200);
    expect(JSON.parse(res3.body)).toMatchObject({
      success: true,
      model: 'gemini-4-neon',
    });
    expect(ctx.getGenerativeModel).toHaveBeenCalledTimes(2);
    expect(ctx.getGenerativeModel).toHaveBeenLastCalledWith({ model: 'gemini-4-neon' });
  });

  it('preserves 429 cooldown, 500 missing GEMINI_API_KEY, and access-error fallback with accurate model provenance', async () => {
    // 429 Cooldown preserved
    const ctx = makeMockDeps();
    const first = await ctx.handler({
      httpMethod: 'POST',
      body: JSON.stringify({ prompt: 'First run', model: 'auto' }),
    });
    expect(first.statusCode).toBe(200);
    expect(JSON.parse(first.body).model).toBe('gemini-3.5-flash-lite');

    ctx.advanceMs(10_000);
    const throttled = await ctx.handler({
      httpMethod: 'POST',
      body: JSON.stringify({ prompt: 'Second run too soon', model: 'gemini-4-hydrogen' }),
    });
    expect(throttled.statusCode).toBe(429);
    const throttledBody = JSON.parse(throttled.body);
    expect(throttledBody.error).toBe('Cooldown');
    expect(throttledBody.remainingMs).toBe(50_000);

    // 500 Missing GEMINI_API_KEY preserved
    const noKeyCtx = makeMockDeps({ env: { GEMINI_API_KEY: '' } });
    const missingKeyRes = await noKeyCtx.handler({
      httpMethod: 'POST',
      body: JSON.stringify({ prompt: 'Test run', model: 'auto' }),
    });
    expect(missingKeyRes.statusCode).toBe(500);
    expect(JSON.parse(missingKeyRes.body)).toEqual({
      success: false,
      error: 'GEMINI_API_KEY not configured',
    });

    // Paid-only model access failure falls back cleanly to default Flash-Lite and reports it
    const fallbackCtx = makeMockDeps({
      failPrimary: {
        model: 'gemini-4-neon',
        message: 'Permission denied: paid tier required',
      },
    });
    const fallbackRes = await fallbackCtx.handler({
      httpMethod: 'POST',
      body: JSON.stringify({ prompt: 'Race day run', model: 'gemini-4-neon' }),
    });
    expect(fallbackRes.statusCode).toBe(200);
    expect(JSON.parse(fallbackRes.body)).toMatchObject({
      success: true,
      model: 'gemini-3.5-flash-lite',
      note: 'retried-with-flash',
    });
  });
});
