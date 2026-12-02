import React from 'react';
import { Lightbulb, Thermometer, Clock3 } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { GearIconBadge, InsetGroup, IOSSheet } from '../../components/ios';
import { getGearEntry } from '../../engine/gearCatalog';

export function GearDetailSheet({ open, onClose, gearKey }) {
  const { profile } = useApp();
  const entry = gearKey ? getGearEntry(gearKey) : undefined;

  const tempRange = entry
    ? profile.unitSystem === 'imperial'
      ? entry.tempRangeImperial
      : entry.tempRangeMetric
    : '';

  return (
    <IOSSheet
      open={Boolean(open && entry)}
      onClose={onClose}
      title={entry?.name || 'Gear Details'}
      subtitle={entry?.categoryLabel}
    >
      {entry ? (
        <div className="space-y-4">
          {/* Hero Icon + Temperature Range */}
          <div className="glass-card flex items-center gap-4 p-4">
            <GearIconBadge
              gearKey={entry.key}
              category={entry.category}
              size="lg"
            />
            <div className="min-w-0 flex-1">
              <div className="sf-label-caps">{entry.categoryLabel}</div>
              <div className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-sky-500/[0.11] px-2.5 py-1 text-[12.5px] font-semibold text-sky-700 tabular-nums dark:bg-sky-400/[0.15] dark:text-sky-300">
                <Thermometer className="h-3.5 w-3.5 shrink-0" strokeWidth={2.1} />
                <span>{tempRange}</span>
              </div>
            </div>
          </div>

          {/* Description & When to Wear */}
          <InsetGroup title="Specifications">
            <div className="ios-row-divider px-4 py-3.5">
              <div className="sf-label-caps mb-1">Description</div>
              <p className="text-[14.5px] leading-relaxed text-[var(--rf-text-primary)]">
                {entry.description}
              </p>
            </div>

            <div className="ios-row-divider px-4 py-3.5">
              <div className="mb-1 flex items-center gap-1.5">
                <Clock3
                  className="h-3.5 w-3.5 text-[var(--rf-text-tertiary)]"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span className="sf-label-caps">When to Wear</span>
              </div>
              <p className="text-[14.5px] leading-relaxed text-[var(--rf-text-secondary)]">
                {entry.whenToWear}
              </p>
            </div>

            <div className="ios-row-divider flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-[14px] font-medium text-[var(--rf-text-secondary)]">
                Temperature Range
              </span>
              <span className="tabular-nums text-right text-[14px] font-semibold text-[var(--rf-text-primary)]">
                {tempRange}
              </span>
            </div>
          </InsetGroup>

          {/* Pro Tip Callout */}
          <div className="flex items-start gap-3 rounded-[20px] border border-sky-500/20 bg-sky-500/[0.08] p-4 dark:border-sky-400/20 dark:bg-sky-400/[0.10]">
            <span
              className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-500/[0.16] text-sky-700 dark:bg-sky-400/[0.2] dark:text-sky-300"
              aria-hidden="true"
            >
              <Lightbulb className="h-4 w-4" strokeWidth={2.1} />
            </span>
            <div className="min-w-0">
              <div className="sf-label-caps text-sky-800 dark:text-sky-300">
                Pro Tip
              </div>
              <p className="mt-1 text-[13.5px] leading-relaxed text-[var(--rf-text-primary)]">
                {entry.proTip}
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </IOSSheet>
  );
}

export default GearDetailSheet;
