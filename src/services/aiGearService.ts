import type { GeminiModelPreference } from '../engine/types';

/**
 * Frontend client for Netlify Functions:
 * - POST /api/generate-gear  -> netlify/functions/generate-gear.mjs
 * - GET  /api/cooldown       -> netlify/functions/cooldown.mjs
 */

export type AIGearErrorKind =
  | 'cooldown'
  | 'not_configured'
  | 'unavailable'
  | 'server_error';

export type AIGearResponse =
  | {
      ok: true;
      advice: string;
      model?: string;
      note?: string;
    }
  | {
      ok: false;
      kind: AIGearErrorKind;
      message: string;
      remainingMs?: number;
      status?: number;
    };

export interface RequestAIGearOptions {
  model?: GeminiModelPreference;
  fetchImpl?: typeof fetch;
}

const GENERATE_GEAR_ENDPOINT = '/api/generate-gear';
const COOLDOWN_ENDPOINT = '/api/cooldown';
const REQUEST_TIMEOUT_MS = 28_000;

function formatCooldownSeconds(remainingMs: number): number {
  return Math.max(1, Math.ceil(remainingMs / 1000));
}

export async function requestAIGearAdvice(
  prompt: string,
  optionsOrFetch?: RequestAIGearOptions | typeof fetch
): Promise<AIGearResponse> {
  const fetchImpl: typeof fetch =
    typeof optionsOrFetch === 'function'
      ? optionsOrFetch
      : optionsOrFetch?.fetchImpl ?? fetch;
  const model: GeminiModelPreference | undefined =
    typeof optionsOrFetch === 'function' ? undefined : optionsOrFetch?.model;

  if (!prompt || !prompt.trim()) {
    return {
      ok: false,
      kind: 'server_error',
      message: 'Weather and inventory are still loading — try again in a moment.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const payload: { prompt: string; model?: GeminiModelPreference } = model
      ? { prompt, model }
      : { prompt };

    const res = await fetchImpl(GENERATE_GEAR_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    let body: Record<string, unknown> | null = null;
    const contentType = res.headers?.get?.('content-type') || '';
    if (contentType.includes('application/json')) {
      try {
        body = (await res.json()) as Record<string, unknown>;
      } catch {
        body = null;
      }
    } else {
      try {
        const text = await res.text();
        if (text.trim().startsWith('{')) {
          body = JSON.parse(text) as Record<string, unknown>;
        }
      } catch {
        body = null;
      }
    }

    if (res.ok && body && typeof body.data === 'string' && body.data.trim()) {
      return {
        ok: true,
        advice: body.data.trim(),
        ...(typeof body.model === 'string' && body.model.trim()
          ? { model: body.model.trim() }
          : {}),
        ...(typeof body.note === 'string' ? { note: body.note } : {}),
      };
    }

    // 429 Cooldown from Upstash Redis
    if (res.status === 429) {
      const remainingMs =
        typeof body?.remainingMs === 'number' && Number.isFinite(body.remainingMs)
          ? Math.max(1000, body.remainingMs)
          : 60_000;
      const secs = formatCooldownSeconds(remainingMs);
      return {
        ok: false,
        kind: 'cooldown',
        remainingMs,
        status: 429,
        message: `AI gear advice is on cooldown — try again in ${secs}s, or use "Copy prompt" to paste into any AI chat right now.`,
      };
    }

    const rawError = typeof body?.error === 'string' ? body.error : '';

    // 500 GEMINI_API_KEY not configured
    if (
      res.status === 500 &&
      (rawError.toLowerCase().includes('gemini_api_key') ||
        rawError.toLowerCase().includes('not configured'))
    ) {
      return {
        ok: false,
        kind: 'not_configured',
        status: 500,
        message:
          'Built-in AI is not configured on this server (Gemini API key is missing). Use "Copy prompt" to paste into Gemini or any AI chat.',
      };
    }

    // 404 (e.g., local Vite dev server without Netlify Functions)
    if (res.status === 404 || res.status === 405) {
      return {
        ok: false,
        kind: 'unavailable',
        status: res.status,
        message:
          'Built-in AI endpoint is unavailable in this environment. Use "Copy prompt" to paste into Gemini or any AI chat.',
      };
    }

    return {
      ok: false,
      kind: 'server_error',
      status: res.status,
      message: rawError
        ? `AI request failed (${rawError}). You can still use "Copy prompt" for any AI chat.`
        : `AI request failed (HTTP ${res.status}). Try again or use "Copy prompt" for any AI chat.`,
    };
  } catch (err) {
    const isAbort =
      err instanceof Error && (err.name === 'AbortError' || err.message.includes('aborted'));
    return {
      ok: false,
      kind: 'unavailable',
      message: isAbort
        ? 'AI request timed out. Try again or use "Copy prompt" to paste into any AI chat.'
        : 'Could not reach the AI service. Check your connection or use "Copy prompt" for any AI chat.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAICooldownStatus(
  fetchImpl: typeof fetch = fetch
): Promise<{ remainingMs: number; cooldownMs: number } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4_000);
  try {
    const res = await fetchImpl(COOLDOWN_ENDPOINT, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
    const remainingMs = Number(data.remainingMs);
    const cooldownMs = Number(data.COOLDOWN_MS);
    if (!Number.isFinite(remainingMs)) return null;
    return {
      remainingMs: Math.max(0, remainingMs),
      cooldownMs: Number.isFinite(cooldownMs) ? cooldownMs : 60_000,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
