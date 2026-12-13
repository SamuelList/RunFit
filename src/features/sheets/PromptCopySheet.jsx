import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, TextSelect } from 'lucide-react';
import { IOSSheet } from '../../components/ios';
import { useApp } from '../../state/AppContext';

export function PromptCopySheet({ open, onClose, promptText }) {
  const { showToast } = useApp();
  const textareaRef = useRef(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) {
      setCopied(false);
    }
  }, [open]);

  const handleSelectAll = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    el.select();
    try {
      el.setSelectionRange(0, el.value.length);
    } catch {
      // Ignore selection range errors on non-standard inputs
    }
  };

  const handleCopyAttempt = async () => {
    const text = String(promptText || '');
    if (!text) return;

    let ok = false;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch {
        ok = false;
      }
    }

    if (!ok && textareaRef.current && typeof document.execCommand === 'function') {
      try {
        textareaRef.current.focus();
        textareaRef.current.select();
        textareaRef.current.setSelectionRange(0, text.length);
        ok = Boolean(document.execCommand('copy'));
      } catch {
        ok = false;
      }
    }

    if (ok) {
      setCopied(true);
      showToast('Prompt copied for AI chat');
    } else {
      handleSelectAll();
      showToast('Text selected — tap Copy in menu');
    }
  };

  return (
    <IOSSheet
      open={Boolean(open)}
      onClose={onClose}
      title="Copy Prompt for AI Chat"
      subtitle="Paste into Gemini, ChatGPT, or Claude"
    >
      <div className="space-y-3.5">
        <p className="text-[13px] leading-snug text-[var(--rf-text-secondary)]">
          Includes your current weather, session target, and owned closet gear only. On iPhone Home Screen, tap{' '}
          <strong className="font-semibold text-[var(--rf-text-primary)]">Select All</strong> then{' '}
          <strong className="font-semibold text-[var(--rf-text-primary)]">Copy</strong>.
        </p>

        <textarea
          ref={textareaRef}
          readOnly
          value={promptText || ''}
          onFocus={(e) => e.target.select()}
          aria-label="AI gear prompt text"
          className="min-h-[260px] w-full resize-none rounded-[18px] border border-[var(--rf-glass-border-subtle)] bg-[var(--rf-control-bg)] p-3.5 font-mono text-[12px] leading-relaxed text-[var(--rf-text-primary)] select-all focus:outline-none focus:ring-2 focus:ring-[var(--rf-accent-blue)]"
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyAttempt}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--rf-accent-blue)] px-4 py-2.5 text-[13.5px] font-semibold text-white shadow-sm transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                <span>Copy Prompt</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleSelectAll}
            className="glass-pill inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-[13.5px] font-semibold text-[var(--rf-text-primary)] transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
          >
            <TextSelect className="h-4 w-4 text-[var(--rf-accent-blue)]" strokeWidth={2} aria-hidden="true" />
            <span>Select All</span>
          </button>
        </div>
      </div>
    </IOSSheet>
  );
}

export default PromptCopySheet;
