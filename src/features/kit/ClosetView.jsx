import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { GearIconBadge, InsetGroup, IOSToggle } from '../../components/ios';
import { GEAR_CATALOG, GEAR_CATEGORIES } from '../../engine/gearCatalog';

export function ClosetView() {
  const {
    profile,
    inventory,
    toggleCatalogItemOwned,
    updateCustomGearItem,
    deleteCustomGearItem,
    resetInventoryToDefaults,
    openSheet,
  } = useApp();

  const [query, setQuery] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const normalizedQuery = query.trim().toLowerCase();

  const catalogEntries = useMemo(() => Object.values(GEAR_CATALOG), []);
  const totalCatalog = catalogEntries.length;
  const ownedCatalogCount = useMemo(
    () =>
      catalogEntries.reduce(
        (sum, entry) => sum + (inventory.ownedCatalog[entry.key] === true ? 1 : 0),
        0
      ),
    [catalogEntries, inventory.ownedCatalog]
  );

  const ownedCustomCount = useMemo(
    () => (inventory.customItems || []).filter((item) => item.owned).length,
    [inventory.customItems]
  );

  const filteredCustomItems = useMemo(() => {
    const list = inventory.customItems || [];
    if (!normalizedQuery) return list;
    return list.filter(
      (item) =>
        item.name.toLowerCase().includes(normalizedQuery) ||
        (item.notes || '').toLowerCase().includes(normalizedQuery) ||
        (item.tempHint || '').toLowerCase().includes(normalizedQuery)
    );
  }, [inventory.customItems, normalizedQuery]);

  const groupedCatalog = useMemo(() => {
    return GEAR_CATEGORIES.map((category) => {
      const entries = catalogEntries.filter((entry) => {
        if (entry.category !== category.key) return false;
        if (!normalizedQuery) return true;
        return (
          entry.name.toLowerCase().includes(normalizedQuery) ||
          entry.categoryLabel.toLowerCase().includes(normalizedQuery)
        );
      });
      return { ...category, entries };
    }).filter((group) => group.entries.length > 0);
  }, [catalogEntries, normalizedQuery]);

  return (
    <div className="space-y-4">
      {/* Closet Summary & Controls Card */}
      <section className="glass-card space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="sf-label-caps">My Running Closet</span>
            <p className="mt-0.5 tabular-nums text-[14px] font-semibold text-[var(--rf-text-primary)]">
              {ownedCatalogCount} of {totalCatalog} standard items owned
              {ownedCustomCount > 0 ? ` · +${ownedCustomCount} custom` : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={() => openSheet('customGear', null)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--rf-accent-blue)] px-3.5 py-2 text-[13px] font-semibold text-white shadow-sm transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
          >
            <Plus className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" />
            <span>Add Custom</span>
          </button>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--rf-text-tertiary)]"
            strokeWidth={2}
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter closet gear…"
            aria-label="Filter closet gear"
            className="w-full rounded-[14px] border border-[var(--rf-glass-border-subtle)] bg-[var(--rf-control-bg)] py-2 pl-9 pr-9 text-[14px] text-[var(--rf-text-primary)] placeholder:text-[var(--rf-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--rf-accent-blue)]"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear filter"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--rf-text-tertiary)] hover:text-[var(--rf-text-primary)]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2.2} />
            </button>
          ) : null}
        </div>

        {/* Utility Strip: Quick Setup + Reset Defaults */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => openSheet('closetSetup')}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--rf-control-bg)] px-3 py-1.5 text-[12px] font-semibold text-[var(--rf-accent-blue)] transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
          >
            <CheckSquare className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            <span>Quick Setup</span>
          </button>

          {confirmReset ? (
            <div className="flex items-center gap-1.5">
              <span className="text-[12px] font-medium text-[var(--rf-text-secondary)]">
                Reset closet?
              </span>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-full bg-[var(--rf-control-bg)] px-2.5 py-1 text-[12px] font-semibold text-[var(--rf-text-secondary)] active:scale-95"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  resetInventoryToDefaults();
                  setConfirmReset(false);
                }}
                className="rounded-full bg-amber-500 px-3 py-1 text-[12px] font-semibold text-white active:scale-95"
              >
                Confirm Reset
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--rf-control-bg)] px-3 py-1.5 text-[12px] font-semibold text-[var(--rf-text-secondary)] transition-colors hover:text-[var(--rf-text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>Reset Defaults</span>
            </button>
          )}
        </div>
      </section>

      {/* Custom Gear Section */}
      <InsetGroup
        title="Custom Gear"
        footer="Owned custom items are always included in AI advice. Link a custom item to a standard slot to swap it into Recommended Kit automatically."
      >
        {filteredCustomItems.length === 0 ? (
          <div className="flex items-center justify-between gap-3 px-4 py-3.5">
            <p className="text-[13.5px] text-[var(--rf-text-secondary)]">
              {normalizedQuery
                ? 'No custom items match your filter.'
                : 'No custom pieces yet — add your favorite jacket, tights, or race shoes.'}
            </p>
            {!normalizedQuery ? (
              <button
                type="button"
                onClick={() => openSheet('customGear', null)}
                className="shrink-0 rounded-full bg-[var(--rf-control-bg)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--rf-accent-blue)] active:scale-95"
              >
                + Add
              </button>
            ) : null}
          </div>
        ) : (
          filteredCustomItems.map((item) => {
            const replacesEntry = item.replacesKey ? GEAR_CATALOG[item.replacesKey] : null;
            return (
              <div
                key={item.id}
                className="ios-row-divider flex items-center gap-3 px-3.5 py-2.5 sm:px-4"
              >
                <div className={item.owned ? 'opacity-100' : 'opacity-45'}>
                  <GearIconBadge
                    gearKey={item.replacesKey || item.id}
                    category={item.category}
                    size="md"
                  />
                </div>

                <div
                  className={`min-w-0 flex-1 transition-opacity ${
                    item.owned ? 'opacity-100' : 'opacity-55'
                  }`}
                >
                  <div className="truncate text-[15px] font-medium leading-snug text-[var(--rf-text-primary)]">
                    {item.name}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--rf-text-secondary)]">
                    {replacesEntry ? (
                      <span className="rounded-full bg-sky-500/[0.11] px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:bg-sky-400/[0.15] dark:text-sky-300">
                        Replaces: {replacesEntry.name}
                      </span>
                    ) : null}
                    {item.tempHint ? (
                      <span className="truncate">{item.tempHint}</span>
                    ) : null}
                    {item.notes && !item.tempHint ? (
                      <span className="truncate">{item.notes}</span>
                    ) : null}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openSheet('customGear', item)}
                    aria-label={`Edit ${item.name}`}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--rf-text-tertiary)] transition-colors hover:bg-[var(--rf-control-bg)] hover:text-[var(--rf-accent-blue)] active:scale-95"
                  >
                    <Pencil className="h-4 w-4" strokeWidth={1.9} />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCustomGearItem(item.id)}
                    aria-label={`Delete ${item.name}`}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--rf-text-tertiary)] transition-colors hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 active:scale-95"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.9} />
                  </button>
                  <IOSToggle
                    checked={item.owned}
                    onChange={(checked) => updateCustomGearItem(item.id, { owned: checked })}
                    ariaLabel={`Own ${item.name}`}
                  />
                </div>
              </div>
            );
          })
        )}
      </InsetGroup>

      {/* Built-In Catalog Grouped by Category */}
      {groupedCatalog.length === 0 ? (
        <div className="glass-card p-6 text-center">
          <p className="text-[14px] text-[var(--rf-text-secondary)]">
            No gear items match &ldquo;{query}&rdquo;.
          </p>
        </div>
      ) : (
        groupedCatalog.map((group) => (
          <InsetGroup key={group.key} title={group.label}>
            {group.entries.map((entry) => {
              const isOwned = inventory.ownedCatalog[entry.key] === true;
              const tempRange =
                profile.unitSystem === 'imperial'
                  ? entry.tempRangeImperial
                  : entry.tempRangeMetric;

              return (
                <div
                  key={entry.key}
                  className="ios-row-divider flex items-center gap-3 px-3.5 py-2.5 sm:px-4"
                >
                  <button
                    type="button"
                    onClick={() => openSheet('gear', entry.key)}
                    className={`flex min-w-0 flex-1 items-center gap-3 rounded-[12px] py-0.5 text-left transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)] ${
                      isOwned ? 'opacity-100' : 'opacity-50'
                    }`}
                  >
                    <GearIconBadge
                      gearKey={entry.key}
                      category={entry.category}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-medium leading-snug text-[var(--rf-text-primary)]">
                        {entry.name}
                      </div>
                      <div className="mt-0.5 truncate tabular-nums text-[12px] text-[var(--rf-text-secondary)]">
                        {isOwned ? tempRange : `Not owned · ${tempRange}`}
                      </div>
                    </div>
                  </button>

                  <IOSToggle
                    checked={isOwned}
                    onChange={() => toggleCatalogItemOwned(entry.key)}
                    ariaLabel={`Own ${entry.name}`}
                  />
                </div>
              );
            })}
          </InsetGroup>
        ))
      )}
    </div>
  );
}

export default ClosetView;
