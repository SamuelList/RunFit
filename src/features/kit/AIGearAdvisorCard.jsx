import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  FileText,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { GEAR_CATALOG } from '../../engine/gearCatalog';
import { getGeminiModelDisplayName } from '../../engine/geminiModels';

function renderInlineBold(text, keyPrefix) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong
          key={`${keyPrefix}-b-${idx}`}
          className="font-semibold text-[var(--rf-text-primary)]"
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{part}</React.Fragment>;
  });
}

function renderFormattedAdvice(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim());

  const blocks = [];
  let currentList = [];

  const flushList = (idx) => {
    if (currentList.length === 0) return;
    blocks.push(
      <ul
        key={`list-${idx}`}
        className="space-y-1.5 pl-4 text-[13.5px] leading-relaxed text-[var(--rf-text-primary)] list-disc marker:text-[var(--rf-accent-blue)]"
      >
        {currentList.map((item, li) => (
          <li key={`li-${idx}-${li}`}>{renderInlineBold(item, `li-${idx}-${li}`)}</li>
        ))}
      </ul>
    );
    currentList = [];
  };

  lines.forEach((line, idx) => {
    if (!line) {
      flushList(idx);
      return;
    }

    // Markdown heading (### Heading or **Heading:**)
    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    const boldHeadingMatch =
      !headingMatch && line.match(/^\*\*([^*]{2,60})\*\*:?$/);

    if (headingMatch || boldHeadingMatch) {
      flushList(idx);
      const headingText = (headingMatch ? headingMatch[1] : boldHeadingMatch[1]).replace(
        /:$/,
        ''
      );
      blocks.push(
        <h3
          key={`h-${idx}`}
          className="pt-1.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--rf-text-secondary)] first:pt-0"
        >
          {headingText}
        </h3>
      );
      return;
    }

    // Bullet or numbered list item
    const bulletMatch = line.match(/^(?:[-*•]|\d+\.)\s+(.+)$/);
    if (bulletMatch) {
      currentList.push(bulletMatch[1]);
      return;
    }

    flushList(idx);
    blocks.push(
      <p
        key={`p-${idx}`}
        className="text-[13.5px] leading-relaxed text-[var(--rf-text-primary)]"
      >
        {renderInlineBold(line, `p-${idx}`)}
      </p>
    );
  });

  flushList(lines.length);
  return blocks;
}

async function copyTextWithFallback(text) {
  // 1. Modern Clipboard API
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand / sheet fallback (common in iOS Home Screen PWA)
    }
  }

  // 2. Legacy execCommand fallback
  if (typeof document !== 'undefined' && typeof document.execCommand === 'function') {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    try {
      textarea.focus();
      textarea.select();
      textarea.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      return Boolean(ok);
    } catch {
      return false;
    } finally {
      document.body.removeChild(textarea);
    }
  }

  return false;
}

export function AIGearAdvisorCard({ targetDay = 'today' }) {
  const {
    profile,
    aiAdvice,
    aiCooldownSec,
    getAIGearPrompt,
    askAIGear,
    inventory,
    openSheet,
    showToast,
    tomorrowPlan,
  } = useApp();

  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const currentPrompt = useMemo(
    () => getAIGearPrompt(targetDay),
    [getAIGearPrompt, targetDay]
  );

  const ownedCount = useMemo(() => {
    const catalogOwned = Object.keys(GEAR_CATALOG).reduce(
      (sum, key) => sum + (inventory.ownedCatalog[key] === true ? 1 : 0),
      0
    );
    const customOwned = (inventory.customItems || []).filter((item) => item.owned).length;
    return catalogOwned + customOwned;
  }, [inventory]);

  const currentModelPreference = profile?.geminiModel || 'auto';
  const isLoading = aiAdvice.status === 'loading';
  const onCooldown = aiCooldownSec > 0;
  const isPromptStale =
    aiAdvice.status === 'success' &&
    Boolean(aiAdvice.promptSignature) &&
    Boolean(currentPrompt) &&
    aiAdvice.promptSignature !== currentPrompt;
  const isModelStale =
    aiAdvice.status === 'success' &&
    Boolean(aiAdvice.requestedModel) &&
    aiAdvice.requestedModel !== currentModelPreference;
  const isStale = isPromptStale || isModelStale;

  const staleNoticeText =
    isModelStale && !isPromptStale
      ? 'Gemini model changed in Settings since this advice.'
      : isModelStale && isPromptStale
        ? 'Conditions, closet, or Gemini model changed since this advice.'
        : 'Weather, session, or closet changed since this advice.';

  const producedModelId =
    aiAdvice.model ||
    (aiAdvice.requestedModel && aiAdvice.requestedModel !== 'auto'
      ? aiAdvice.requestedModel
      : '');
  const producedModelName = getGeminiModelDisplayName(producedModelId);
  const selectedModelLabel =
    currentModelPreference === 'auto'
      ? 'Auto'
      : getGeminiModelDisplayName(currentModelPreference);

  const targetLabel =
    targetDay === 'tomorrow' && tomorrowPlan
      ? `Tomorrow ${tomorrowPlan.timeLabel}`
      : 'Current run';

  const handleCopyPrompt = async () => {
    const prompt = getAIGearPrompt(targetDay);
    if (!prompt) {
      showToast('Weather is still loading');
      return;
    }
    const ok = await copyTextWithFallback(prompt);
    if (ok) {
      setCopied(true);
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => setCopied(false), 2200);
      showToast('Prompt copied for AI chat');
    } else {
      // iOS Home Screen PWA fallback: open selectable text sheet
      openSheet('promptCopy', prompt);
    }
  };

  const errorMessageDisplay =
    aiAdvice.status === 'error'
      ? aiAdvice.errorKind === 'cooldown'
        ? onCooldown
          ? `AI gear advice is on cooldown — try again in ${aiCooldownSec}s, or use "Copy prompt for AI chat" right now.`
          : 'Cooldown finished — you can ask AI again now.'
        : aiAdvice.errorMessage
      : '';

  return (
    <section
      aria-label="AI Gear Advisor"
      className="glass-card p-4 sm:p-5 space-y-3.5"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[10px] bg-sky-500/[0.13] text-[var(--rf-accent-blue)] dark:bg-sky-400/[0.16]"
              aria-hidden="true"
            >
              <Sparkles className="h-4 w-4" strokeWidth={2} />
            </span>
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--rf-text-primary)]">
              AI Gear Advisor
            </h2>
          </div>
          <p className="mt-1 text-[12.5px] text-[var(--rf-text-secondary)]">
            {targetLabel} · {ownedCount} owned item{ownedCount === 1 ? '' : 's'} · {selectedModelLabel}
          </p>
        </div>

        {currentPrompt ? (
          <button
            type="button"
            onClick={() => openSheet('promptCopy', currentPrompt)}
            aria-label="View or manually copy AI prompt"
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--rf-control-bg)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--rf-text-secondary)] transition-colors hover:text-[var(--rf-text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
          >
            <FileText className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
            <span>Prompt</span>
          </button>
        ) : null}
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => askAIGear(targetDay)}
          disabled={isLoading || onCooldown || !currentPrompt}
          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--rf-accent-blue)] px-4 py-2 text-[13px] font-semibold text-white shadow-sm transition-transform active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)] focus-visible:ring-offset-1"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2.2} aria-hidden="true" />
              <span>Getting AI advice…</span>
            </>
          ) : onCooldown ? (
            <>
              <Clock className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
              <span className="tabular-nums">Wait {aiCooldownSec}s</span>
            </>
          ) : aiAdvice.status === 'success' ? (
            <>
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
              <span>Ask AI again</span>
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
              <span>Ask AI</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleCopyPrompt}
          disabled={!currentPrompt}
          className="glass-pill inline-flex items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-semibold text-[var(--rf-text-primary)] transition-transform active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={2.4} aria-hidden="true" />
              <span className="text-emerald-700 dark:text-emerald-300">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-[var(--rf-accent-blue)]" strokeWidth={2} aria-hidden="true" />
              <span>Copy prompt for AI chat</span>
            </>
          )}
        </button>
      </div>

      {/* Loading Skeleton */}
      {isLoading ? (
        <div
          role="status"
          aria-live="polite"
          className="space-y-2 rounded-[16px] bg-[var(--rf-control-bg)] px-3.5 py-3 animate-pulse"
        >
          <div className="h-3 w-1/3 rounded-full bg-black/[0.08] dark:bg-white/[0.12]" />
          <div className="h-3 w-5/6 rounded-full bg-black/[0.06] dark:bg-white/[0.10]" />
          <div className="h-3 w-2/3 rounded-full bg-black/[0.06] dark:bg-white/[0.10]" />
        </div>
      ) : null}

      {/* Honest Error / Cooldown / Missing-Key Message */}
      {aiAdvice.status === 'error' && errorMessageDisplay ? (
        <div
          role="alert"
          className={`flex items-start gap-2.5 rounded-[16px] border px-3.5 py-3 text-[13px] leading-snug ${
            aiAdvice.errorKind === 'server_error'
              ? 'border-red-500/25 bg-red-500/[0.09] text-red-900 dark:border-red-400/25 dark:bg-red-500/[0.13] dark:text-red-200'
              : 'border-amber-500/25 bg-amber-500/[0.10] text-amber-950 dark:border-amber-400/25 dark:bg-amber-400/[0.12] dark:text-amber-100'
          }`}
        >
          {aiAdvice.errorKind === 'cooldown' ? (
            <Clock
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300"
              strokeWidth={2.1}
              aria-hidden="true"
            />
          ) : (
            <AlertCircle
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                aiAdvice.errorKind === 'server_error'
                  ? 'text-red-600 dark:text-red-300'
                  : 'text-amber-600 dark:text-amber-300'
              }`}
              strokeWidth={2.1}
              aria-hidden="true"
            />
          )}
          <p className="min-w-0 flex-1">{errorMessageDisplay}</p>
        </div>
      ) : null}

      {/* AI Advice Result */}
      {aiAdvice.status === 'success' && aiAdvice.text ? (
        <div className="space-y-2.5 border-t border-[var(--rf-separator)] pt-3">
          {isStale ? (
            <div
              role="status"
              data-testid="ai-gear-advice-stale"
              className="flex items-center justify-between gap-2 rounded-[12px] bg-amber-500/[0.10] px-3 py-1.5 text-[12px] text-amber-800 dark:bg-amber-400/[0.12] dark:text-amber-200"
            >
              <span>{staleNoticeText}</span>
              <button
                type="button"
                disabled={onCooldown}
                onClick={() => askAIGear(targetDay)}
                className="shrink-0 font-semibold underline underline-offset-2 disabled:opacity-50"
              >
                Refresh
              </button>
            </div>
          ) : null}

          {producedModelId ? (
            <div
              data-testid="ai-gear-advice-model"
              className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-[var(--rf-text-secondary)]"
            >
              <span>Model:</span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--rf-control-bg)] px-2.5 py-0.5 font-medium text-[var(--rf-text-primary)]">
                <span>{producedModelName}</span>
                {producedModelName !== producedModelId ? (
                  <code className="font-mono text-[10.5px] text-[var(--rf-text-tertiary)]">
                    {producedModelId}
                  </code>
                ) : null}
              </span>
              {aiAdvice.note === 'retried-with-flash' ? (
                <span className="text-[11px] text-amber-700 dark:text-amber-300">
                  (server fallback)
                </span>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-2" data-testid="ai-gear-advice-output">
            {renderFormattedAdvice(aiAdvice.text)}
          </div>
        </div>
      ) : null}
    </section>
  );
}

export default AIGearAdvisorCard;
