import { Redis } from '@upstash/redis';
import { GoogleGenerativeAI } from '@google/generative-ai';

/**
 * Fallback default when the client chooses "Auto" and GEMINI_MODEL is unset.
 * Replaces deprecated `gemini-2.5-flash` (auto-routed by Google to `gemini-3.5-flash-lite`
 * effective Dec 1, 2026).
 */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

/**
 * Strict server-side allowlist matching the Settings picker options in
 * src/engine/geminiModels.ts. Arbitrary client-supplied strings are rejected.
 */
export const ALLOWED_GEMINI_MODELS = Object.freeze([
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-4-neon',
]);

const ALLOWED_MODEL_SET = new Set(ALLOWED_GEMINI_MODELS);

/**
 * Resolve a client-requested model against the strict server allowlist.
 * - Omitted / empty / 'auto' -> resolves to env GEMINI_MODEL or DEFAULT_GEMINI_MODEL.
 * - Allowlisted explicit model -> resolves to that exact allowlisted ID.
 * - Anything else -> rejected so an arbitrary string never reaches the Gemini SDK.
 */
export function resolveRequestedModel(requestedModel, envDefaultModel = process.env.GEMINI_MODEL) {
  if (
    requestedModel === undefined ||
    requestedModel === null ||
    requestedModel === '' ||
    requestedModel === 'auto'
  ) {
    const serverDefault =
      typeof envDefaultModel === 'string' && envDefaultModel.trim()
        ? envDefaultModel.trim()
        : DEFAULT_GEMINI_MODEL;
    return { ok: true, modelId: serverDefault, isAuto: true };
  }

  if (typeof requestedModel === 'string') {
    const trimmed = requestedModel.trim();
    if (ALLOWED_MODEL_SET.has(trimmed)) {
      return { ok: true, modelId: trimmed, isAuto: false };
    }
  }

  return {
    ok: false,
    error: `Unsupported model. Allowed models: auto, ${ALLOWED_GEMINI_MODELS.join(', ')}`,
  };
}

let defaultRedisClient = null;
function getDefaultRedis() {
  if (!defaultRedisClient) {
    defaultRedisClient = new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL,
      token: process.env.UPSTASH_REDIS_REST_TOKEN,
    });
  }
  return defaultRedisClient;
}

/**
 * Factory for the Netlify Function handler with injectable dependencies for unit testing.
 * Maintains a per-model cache (Map<string, GenerativeModel>) instead of a single global model.
 */
export function createGenerateGearHandler(deps = {}) {
  const getEnv = deps.getEnv || (() => process.env);
  const getRedis = deps.getRedis || getDefaultRedis;
  const createGenAI = deps.createGenAI || ((apiKey) => new GoogleGenerativeAI(apiKey));
  const nowFn = deps.now || (() => Date.now());

  let cachedApiKey = null;
  let cachedClient = null;
  const modelCache = new Map();

  function getCachedGenerativeModel(modelId) {
    const env = getEnv();
    const rawKey = env.GEMINI_API_KEY;
    if (!rawKey || !String(rawKey).trim()) {
      console.error(
        'GEMINI_API_KEY not found in env. Available env keys:',
        Object.keys(env).filter((k) => k.includes('GEMINI') || k.includes('UPSTASH'))
      );
      return null;
    }

    const trimmedKey = String(rawKey).trim();
    if (!cachedClient || cachedApiKey !== trimmedKey) {
      try {
        cachedClient = createGenAI(trimmedKey);
        cachedApiKey = trimmedKey;
        modelCache.clear();
        console.log('Gemini initialized successfully');
      } catch (e) {
        console.error('Failed to initialize Gemini SDK:', e);
        return null;
      }
    }

    if (modelCache.has(modelId)) {
      return modelCache.get(modelId);
    }

    try {
      const generativeModel = cachedClient.getGenerativeModel({ model: modelId });
      modelCache.set(modelId, generativeModel);
      return generativeModel;
    } catch (e) {
      console.error('Failed to initialize Gemini model:', e);
      return null;
    }
  }

  return async function generateGearHandler(event) {
    try {
      if (event.httpMethod !== 'POST') {
        return { statusCode: 405, body: 'Method Not Allowed' };
      }

      let parsedBody;
      try {
        parsedBody = JSON.parse(event.body || '{}');
      } catch {
        return {
          statusCode: 400,
          body: JSON.stringify({ success: false, error: 'Invalid JSON body' }),
        };
      }

      const { prompt, model: requestedModel } = parsedBody || {};
      if (!prompt) {
        return {
          statusCode: 400,
          body: JSON.stringify({ success: false, error: 'Missing prompt' }),
        };
      }

      const env = getEnv();
      const resolved = resolveRequestedModel(requestedModel, env.GEMINI_MODEL);
      if (!resolved.ok) {
        return {
          statusCode: 400,
          body: JSON.stringify({ success: false, error: resolved.error }),
        };
      }

      const cooldownMs = Number(env.COOLDOWN_MS || 60000);
      const redis = getRedis();

      // Use a global cooldown key (simple approach - all users share cooldown)
      const cooldownKey = 'ai:last:global';
      const last = await redis.get(cooldownKey);
      const now = nowFn();
      console.log(
        '[function] Checking cooldown. last:',
        last,
        'now:',
        now,
        'diff:',
        last ? now - Number(last) : 'none'
      );
      if (last && now - Number(last) < cooldownMs) {
        const remaining = cooldownMs - (now - Number(last));
        console.log('[function] Cooldown active, remaining:', remaining);
        return {
          statusCode: 429,
          body: JSON.stringify({
            success: false,
            error: 'Cooldown',
            remainingMs: remaining,
          }),
        };
      }

      await redis.set(cooldownKey, String(now), {
        ex: Math.ceil((cooldownMs + 5000) / 1000),
      });
      console.log('[function] Cooldown key set');

      const generativeModel = getCachedGenerativeModel(resolved.modelId);
      if (!generativeModel) {
        return {
          statusCode: 500,
          body: JSON.stringify({
            success: false,
            error: 'GEMINI_API_KEY not configured',
          }),
        };
      }

      try {
        const result = await generativeModel.generateContent(prompt);
        const response = await result.response;
        const text = response.text();
        return {
          statusCode: 200,
          body: JSON.stringify({
            success: true,
            data: text,
            model: resolved.modelId,
          }),
        };
      } catch (err) {
        console.warn('[generate-gear] primary model failed:', err?.message || err);
        const msg = err && err.message ? err.message.toLowerCase() : '';
        const accessRelated =
          msg.includes('not authorized') ||
          msg.includes('permission') ||
          msg.includes('access') ||
          msg.includes('model not found') ||
          msg.includes('not found') ||
          msg.includes('does not exist') ||
          msg.includes('unsupported');

        if (accessRelated && resolved.modelId !== DEFAULT_GEMINI_MODEL) {
          // Attempt fallback to the default Flash-Lite model
          try {
            console.log(`[generate-gear] attempting fallback to ${DEFAULT_GEMINI_MODEL}`);
            const fallbackModel = getCachedGenerativeModel(DEFAULT_GEMINI_MODEL);
            if (!fallbackModel) {
              return {
                statusCode: 500,
                body: JSON.stringify({
                  success: false,
                  error: 'GEMINI_API_KEY not configured',
                }),
              };
            }
            const fres = await fallbackModel.generateContent(prompt);
            const fresp = await fres.response;
            const ftext = fresp.text();
            return {
              statusCode: 200,
              body: JSON.stringify({
                success: true,
                data: ftext,
                model: DEFAULT_GEMINI_MODEL,
                note: 'retried-with-flash',
              }),
            };
          } catch (ferr) {
            console.error('[generate-gear] fallback also failed:', ferr);
            return {
              statusCode: 500,
              body: JSON.stringify({
                success: false,
                error: (ferr && ferr.message) || 'Server error',
              }),
            };
          }
        }

        return {
          statusCode: 500,
          body: JSON.stringify({
            success: false,
            error: (err && err.message) || 'Server error',
          }),
        };
      }
    } catch (err) {
      console.error('Function error:', err);
      return {
        statusCode: 500,
        body: JSON.stringify({
          success: false,
          error: (err && err.message) || 'Server error',
        }),
      };
    }
  };
}

export const handler = createGenerateGearHandler();
