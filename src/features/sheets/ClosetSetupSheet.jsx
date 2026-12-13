import React, { useEffect, useState } from 'react';
import { GearIconBadge, InsetGroup, IOSSheet, IOSToggle } from '../../components/ios';
import { useApp } from '../../state/AppContext';
import { GEAR_CATALOG } from '../../engine/gearCatalog';

const QUICK_SETUP_KEYS = [
  'vest',
  'windbreaker',
  'rain_shell',
  'insulated_jacket',
  'thermal_base',
  'thermal_tights',
  'balaclava',
  'mittens_liner',
  'arm_sleeves',
  'headlamp',
  'reflective_vest',
  'traction_spikes',
  'trail_shoes',
  'cooling_bandana',
];

export function ClosetSetupSheet({ open, onClose }) {
  const {
    profile,
    inventory,
    completeClosetSetup,
    setKitSubView,
    setActiveTab,
    showToast,
  } = useApp();

  const [draft, setDraft] = useState({});

  useEffect(() => {
    if (!open) return;
    const next = {};
    for (const key of QUICK_SETUP_KEYS) {
      next[key] = inventory.ownedCatalog[key] === true;
    }
    setDraft(next);
  }, [open, inventory.ownedCatalog]);

  const handleToggle = (key, value) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleDismiss = () => {
    // Mark setup complete even if dismissed via X/backdrop so it doesn't nag on every launch
    completeClosetSetup(draft);
    onClose?.();
  };

  const handleSave = () => {
    completeClosetSetup(draft);
    showToast('Closet saved');
    onClose?.();
  };

  const handleCustomizeFull = () => {
    completeClosetSetup(draft);
    setKitSubView('closet');
    setActiveTab('kit');
    onClose?.();
  };

  return (
    <IOSSheet
      open={Boolean(open)}
      onClose={handleDismiss}
      title="Quick Closet Setup"
      subtitle="Uncheck gear you don't own — RunFit will never recommend it"
    >
      <div className="space-y-4">
        <p className="text-[13px] leading-snug text-[var(--rf-text-secondary)]">
          Standard running essentials start checked, with{' '}
          <strong className="font-semibold text-[var(--rf-text-primary)]">Running Vest</strong>{' '}
          unchecked by default. You can edit all 41 items or add custom gear anytime in{' '}
          <strong className="font-semibold text-[var(--rf-text-primary)]">Kit → My Closet</strong>.
        </p>

        <InsetGroup title="Specialty & Seasonal Gear">
          {QUICK_SETUP_KEYS.map((key) => {
            const entry = GEAR_CATALOG[key];
            if (!entry) return null;
            const isOwned = Boolean(draft[key]);
            const tempRange =
              profile.unitSystem === 'imperial'
                ? entry.tempRangeImperial
                : entry.tempRangeMetric;

            return (
              <div
                key={key}
                className="ios-row-divider flex items-center gap-3 px-3.5 py-2.5"
              >
                <div className={isOwned ? 'opacity-100' : 'opacity-45'}>
                  <GearIconBadge
                    gearKey={entry.key}
                    category={entry.category}
                    size="sm"
                  />
                </div>
                <div className={`min-w-0 flex-1 ${isOwned ? 'opacity-100' : 'opacity-60'}`}>
                  <div className="truncate text-[14.5px] font-medium text-[var(--rf-text-primary)]">
                    {entry.name}
                  </div>
                  <div className="truncate tabular-nums text-[12px] text-[var(--rf-text-secondary)]">
                    {tempRange}
                  </div>
                </div>
                <IOSToggle
                  checked={isOwned}
                  onChange={(val) => handleToggle(key, val)}
                  ariaLabel={`Own ${entry.name}`}
                />
              </div>
            );
          })}
        </InsetGroup>

        <div className="flex flex-col gap-2 pt-1 sm:flex-row">
          <button
            type="button"
            onClick={handleSave}
            className="flex-1 rounded-full bg-[var(--rf-accent-blue)] px-4 py-2.5 text-[14px] font-semibold text-white shadow-sm transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
          >
            Save My Closet
          </button>
          <button
            type="button"
            onClick={handleCustomizeFull}
            className="glass-pill flex-1 rounded-full px-4 py-2.5 text-[14px] font-semibold text-[var(--rf-text-primary)] transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
          >
            Customize Full Closet
          </button>
        </div>
      </div>
    </IOSSheet>
  );
}

export default ClosetSetupSheet;
