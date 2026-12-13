import type { GeminiModelPreference } from './types';

/**
 * Explicit allowlisted Gemini API model IDs selectable in Settings.
 * Must stay in exact lockstep with ALLOWED_GEMINI_MODELS in netlify/functions/generate-gear.mjs.
 */
export type ExplicitGeminiModelId =
  | 'gemini-3.5-flash-lite'
  | 'gemini-4-hydrogen'
  | 'gemini-4-neon';

export const DEFAULT_GEMINI_MODEL_PREFERENCE: GeminiModelPreference = 'auto';

/**
 * Fallback model when "Auto" is selected and process.env.GEMINI_MODEL is not set.
 * Replaces deprecated `gemini-2.5-flash`, which Google automatically routes to
 * `gemini-3.5-flash-lite` effective December 1, 2026.
 * Source: https://aistudio.google.com/docs/deprecations (verified 2026-12-13)
 */
export const DEFAULT_SERVER_FALLBACK_MODEL: ExplicitGeminiModelId = 'gemini-3.5-flash-lite';

export const ALLOWED_EXPLICIT_GEMINI_MODELS: readonly ExplicitGeminiModelId[] = [
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-4-neon',
] as const;

export interface GeminiModelPricing {
  /** Paid-tier input price in USD per 1,000,000 tokens. */
  inputUsdPer1M: number;
  /** Paid-tier output price (including thinking tokens) in USD per 1,000,000 tokens. */
  outputUsdPer1M: number;
  /** Whether the model is available on the Free tier as well as Paid tier. */
  apiTier: 'free_and_paid' | 'paid_only';
}

/**
 * Official Gemini Developer API Paid Tier pricing (USD per 1M tokens, text input &
 * output including thinking tokens).
 * Source: https://aistudio.google.com/docs/pricing (verified 2026-12-13)
 * Model guide: https://aistudio.google.com/docs/choosing-a-model (verified 2026-12-13)
 */
export const GEMINI_MODEL_PRICING_USD_PER_1M: Record<
  ExplicitGeminiModelId,
  GeminiModelPricing
> = {
  'gemini-3.5-flash-lite': {
    inputUsdPer1M: 0.3,
    outputUsdPer1M: 2.5,
    apiTier: 'free_and_paid',
  },
  'gemini-4-hydrogen': {
    inputUsdPer1M: 1.5,
    outputUsdPer1M: 7.5,
    apiTier: 'free_and_paid',
  },
  'gemini-4-neon': {
    inputUsdPer1M: 3.0,
    outputUsdPer1M: 15.0,
    apiTier: 'paid_only',
  },
};

/**
 * Typical RunFit AI gear request token budget used to compute estimated cost per run:
 * - ~700 input tokens: live weather telemetry, session targets, profile, and owned closet list
 * - ~500 output tokens: 3-section outfit recommendation, layering notes, and thinking tokens
 */
export const ESTIMATED_RUN_INPUT_TOKENS = 700;
export const ESTIMATED_RUN_OUTPUT_TOKENS = 500;

export function estimateCostPerRunUsd(
  modelId: GeminiModelPreference,
  inputTokens: number = ESTIMATED_RUN_INPUT_TOKENS,
  outputTokens: number = ESTIMATED_RUN_OUTPUT_TOKENS
): number {
  const effectiveId: ExplicitGeminiModelId =
    modelId === 'auto' ? DEFAULT_SERVER_FALLBACK_MODEL : modelId;
  const rates = GEMINI_MODEL_PRICING_USD_PER_1M[effectiveId];
  return (inputTokens * rates.inputUsdPer1M + outputTokens * rates.outputUsdPer1M) / 1_000_000;
}

export const MAX_ESTIMATED_COST_PER_RUN_USD = Math.max(
  ...ALLOWED_EXPLICIT_GEMINI_MODELS.map((id) => estimateCostPerRunUsd(id))
);

export function getRelativeCostRatio(modelId: GeminiModelPreference): number {
  if (MAX_ESTIMATED_COST_PER_RUN_USD <= 0) return 0;
  return estimateCostPerRunUsd(modelId) / MAX_ESTIMATED_COST_PER_RUN_USD;
}

export function formatCostPerRun(costUsd: number): string {
  if (!Number.isFinite(costUsd) || costUsd <= 0) return '~$0.0000 / run';
  if (costUsd >= 0.01) {
    return `~$${costUsd.toFixed(3)} / run`;
  }
  return `~$${costUsd.toFixed(4)} / run`;
}

export interface GeminiModelOption {
  id: GeminiModelPreference;
  label: string;
  tagline: string;
  mappedModel: string;
  tierBadge: string;
  apiTier: 'default' | 'free_and_paid' | 'paid_only';
  estimatedCostUsd: number;
  estimatedCostLabel: string;
  relativeCostRatio: number;
}

const MODEL_OPTION_METADATA: Array<{
  id: GeminiModelPreference;
  label: string;
  tagline: string;
  mappedModel: string;
  tierBadge: string;
  apiTier: GeminiModelOption['apiTier'];
}> = [
  {
    id: 'auto',
    label: 'Auto',
    tagline: 'Uses the server default model',
    mappedModel: `Server default (${DEFAULT_SERVER_FALLBACK_MODEL})`,
    tierBadge: 'Default',
    apiTier: 'default',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Fast & cheap',
    tagline: 'Lowest latency and cost for everyday runs',
    mappedModel: 'gemini-3.5-flash-lite',
    tierBadge: 'Free & Paid',
    apiTier: 'free_and_paid',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Balanced',
    tagline: 'Stronger reasoning & nuance for tricky weather',
    mappedModel: 'gemini-4-hydrogen',
    tierBadge: 'Free & Paid',
    apiTier: 'free_and_paid',
  },
  {
    id: 'gemini-4-neon',
    label: 'Best quality',
    tagline: 'Frontier reasoning for race prep & edge cases',
    mappedModel: 'gemini-4-neon',
    tierBadge: 'Paid tier',
    apiTier: 'paid_only',
  },
];

export const GEMINI_MODEL_OPTIONS: readonly GeminiModelOption[] = MODEL_OPTION_METADATA.map(
  (meta) => {
    const estimatedCostUsd = estimateCostPerRunUsd(meta.id);
    return {
      ...meta,
      estimatedCostUsd,
      estimatedCostLabel: formatCostPerRun(estimatedCostUsd),
      relativeCostRatio: getRelativeCostRatio(meta.id),
    };
  }
);

const VALID_PREFERENCES = new Set<string>(['auto', ...ALLOWED_EXPLICIT_GEMINI_MODELS]);

export function normalizeGeminiModelPreference(val: unknown): GeminiModelPreference {
  if (typeof val === 'string' && VALID_PREFERENCES.has(val)) {
    return val as GeminiModelPreference;
  }
  return DEFAULT_GEMINI_MODEL_PREFERENCE;
}

const MODEL_FRIENDLY_NAMES: Record<string, string> = {
  'gemini-3.5-flash-lite': 'Gemini 3.5 Flash-Lite',
  'gemini-4-hydrogen': 'Gemini 4 Hydrogen',
  'gemini-4-neon': 'Gemini 4 Neon',
  'gemini-3.8-flash': 'Gemini 3.8 Flash',
  'gemini-4-carbon': 'Gemini 4 Carbon',
  'gemini-2.5-flash': 'Gemini 2.5 Flash',
};

export function getGeminiModelDisplayName(modelId: string | null | undefined): string {
  if (!modelId || typeof modelId !== 'string') return '';
  const trimmed = modelId.trim();
  if (!trimmed) return '';
  return MODEL_FRIENDLY_NAMES[trimmed] || trimmed;
}
