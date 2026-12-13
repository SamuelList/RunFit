import React from 'react';
import { Lightbulb, Thermometer, Clock3, Pencil } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { GearIconBadge, InsetGroup, IOSSheet, IOSToggle } from '../../components/ios';
import { GEAR_CATALOG, GEAR_CATEGORY_LABELS, getGearEntry } from '../../engine/gearCatalog';

export function GearDetailSheet({ open, onClose, gearKey }) {
  const {
    profile,
    inventory,
    toggleCatalogItemOwned,
    updateCustomGearItem,
    openSheet,
  } = useApp();

  const entry = gearKey ? getGearEntry(gearKey) : undefined;
  const customItem =
    !entry && gearKey
      ? (inventory.customItems || []).find((item) => item.id === gearKey)
      : undefined;

  const hasContent = Boolean(entry || customItem);

  const tempRange = entry
    ? profile.unitSystem === 'imperial'
      ? entry.tempRangeImperial
      : entry.tempRangeMetric
    : customItem?.tempHint || 'Custom gear item';

  const title = entry?.name || customItem?.name || 'Gear Details';
  const subtitle =
    entry?.categoryLabel ||
    (customItem ? GEAR_CATEGORY_LABELS[customItem.category] || 'Custom Gear' : undefined);

  const replacedEntry = customItem?.replacesKey
    ? GEAR_CATALOG[customItem.replacesKey]
    : undefined;

  return (
    <IOSSheet
      open={Boolean(open && hasContent)}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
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

          {/* Closet Ownership Toggle */}
          <InsetGroup title="My Closet">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <div className="text-[14.5px] font-medium text-[var(--rf-text-primary)]">
                  I own this item
                </div>
                <div className="text-[12px] text-[var(--rf-text-secondary)]">
                  Turn off to exclude from kit &amp; AI advice
                </div>
              </div>
              <IOSToggle
                checked={inventory.ownedCatalog[entry.key] === true}
                onChange={() => toggleCatalogItemOwned(entry.key)}
                ariaLabel={`Own ${entry.name}`}
              />
            </div>
          </InsetGroup>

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
      ) : customItem ? (
        <div className="space-y-4">
          <div className="glass-card flex items-center gap-4 p-4">
            <GearIconBadge
              gearKey={customItem.replacesKey || customItem.id}
              category={customItem.category}
              size="lg"
            />
            <div className="min-w-0 flex-1">
              <div className="sf-label-caps">{subtitle} · Custom Gear</div>
              <div className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-sky-500/[0.11] px-2.5 py-1 text-[12.5px] font-semibold text-sky-700 dark:bg-sky-400/[0.15] dark:text-sky-300">
                <Thermometer className="h-3.5 w-3.5 shrink-0" strokeWidth={2.1} />
                <span>{tempRange}</span>
              </div>
            </div>
          </div>

          <InsetGroup title="Custom Details">
            <div className="ios-row-divider flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-[14.5px] font-medium text-[var(--rf-text-primary)]">
                In My Closet
              </span>
              <IOSToggle
                checked={customItem.owned}
                onChange={(owned) => updateCustomGearItem(customItem.id, { owned })}
                ariaLabel={`Own ${customItem.name}`}
              />
            </div>

            {replacedEntry ? (
              <div className="ios-row-divider flex items-center justify-between gap-3 px-4 py-3">
                <span className="text-[14px] font-medium text-[var(--rf-text-secondary)]">
                  Replaces Slot
                </span>
                <span className="text-[14px] font-semibold text-[var(--rf-text-primary)]">
                  {replacedEntry.name}
                </span>
              </div>
            ) : null}

            {customItem.notes ? (
              <div className="ios-row-divider px-4 py-3.5">
                <div className="sf-label-caps mb-1">Notes</div>
                <p className="text-[14.5px] leading-relaxed text-[var(--rf-text-primary)]">
                  {customItem.notes}
                </p>
              </div>
            ) : null}
          </InsetGroup>

          <button
            type="button"
            onClick={() => openSheet('customGear', customItem)}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--rf-accent-blue)] px-4 py-2.5 text-[14px] font-semibold text-white shadow-sm transition-transform active:scale-[0.98]"
          >
            <Pencil className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>Edit Custom Gear</span>
          </button>
        </div>
      ) : null}
    </IOSSheet>
  );
}

export default GearDetailSheet;
