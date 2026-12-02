import React, { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls } from 'framer-motion';
import { X } from 'lucide-react';

const SHEET_SPRING = { type: 'spring', stiffness: 420, damping: 34 };

export function IOSSheet({
  open = false,
  onClose,
  title,
  subtitle,
  headerRight,
  children,
  maxWidth = 'max-w-lg',
}) {
  const titleId = useId();
  const dragControls = useDragControls();
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(min-width: 768px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    if (mq.addEventListener) {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    mq.addListener(sync);
    return () => mq.removeListener(sync);
  }, []);

  // Dismiss on Escape
  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  // Lock background scroll cleanly while open
  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const handleDragEnd = (_, info) => {
    if (info.offset.y >= 90 || info.velocity.y > 600) {
      onClose?.();
    }
  };

  const sheetNode = (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6"
          role="presentation"
        >
          {/* Blurred dark scrim */}
          <motion.div
            key="ios-sheet-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            onClick={() => onClose?.()}
            aria-hidden="true"
            className="fixed inset-0 bg-slate-950/35 backdrop-blur-[6px] dark:bg-black/60"
          />

          {/* Liquid Glass Sheet / Desktop Modal */}
          <motion.div
            key="ios-sheet-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            drag={isDesktop ? false : 'y'}
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.05, bottom: 0.55 }}
            onDragEnd={handleDragEnd}
            initial={
              isDesktop
                ? { opacity: 0, y: 24, scale: 0.97 }
                : { opacity: 0.92, y: '100%' }
            }
            animate={
              isDesktop
                ? { opacity: 1, y: 0, scale: 1 }
                : { opacity: 1, y: 0 }
            }
            exit={
              isDesktop
                ? { opacity: 0, y: 18, scale: 0.97 }
                : { opacity: 0.65, y: '100%' }
            }
            transition={SHEET_SPRING}
            className={`glass-sheet relative z-10 flex max-h-[88dvh] w-full ${maxWidth} flex-col overflow-hidden rounded-t-[30px] md:max-h-[82dvh] md:rounded-[28px] md:border md:border-[var(--rf-glass-border)]`}
          >
            {/* Drag handle + header zone */}
            <div
              onPointerDown={(e) => {
                if (!isDesktop) {
                  dragControls.start(e);
                }
              }}
              className="shrink-0 touch-none select-none border-b border-[var(--rf-separator)] px-5 pb-3.5 pt-2.5 md:pt-4"
            >
              {/* Mobile drag grabber pill */}
              <div className="mx-auto mb-3 h-[5px] w-9 rounded-full bg-[var(--rf-text-tertiary)] opacity-45 md:hidden" />

              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  {title ? (
                    <h2
                      id={titleId}
                      className="truncate text-[18px] font-semibold leading-tight tracking-[-0.02em] text-[var(--rf-text-primary)]"
                    >
                      {title}
                    </h2>
                  ) : null}
                  {subtitle ? (
                    <p className="mt-0.5 text-[13px] leading-snug text-[var(--rf-text-secondary)]">
                      {subtitle}
                    </p>
                  ) : null}
                </div>

                <div
                  className="flex shrink-0 items-center gap-2"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  {headerRight}
                  <button
                    type="button"
                    onClick={() => onClose?.()}
                    aria-label="Close"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--rf-control-bg)] text-[var(--rf-text-secondary)] transition-colors hover:text-[var(--rf-text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
                  >
                    <X className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {/* Scrollable body with safe-area bottom inset */}
            <div
              className="flex-1 overflow-y-auto overscroll-contain px-5 pt-4"
              style={{
                paddingBottom: 'max(22px, calc(env(safe-area-inset-bottom, 0px) + 18px))',
              }}
            >
              {children}
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );

  if (typeof document !== 'undefined') {
    return createPortal(sheetNode, document.body);
  }
  return sheetNode;
}
