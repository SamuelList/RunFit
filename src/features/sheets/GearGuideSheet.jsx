import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Lightbulb, Search, Thermometer, X } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { GearIconBadge, InsetGroup, IOSSheet } from '../../components/ios';
import { GEAR_CATALOG, GEAR_CATEGORIES } from '../../engine/gearCatalog';

const ALL_GEAR = Object.values(GEAR_CATALOG);

export function GearGuideSheet({ open, onClose }) {
  const { profile } = useApp();
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [expandedKey, setExpandedKey] = useState(null);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredGroups = useMemo(() => {
    const matchesItem = (item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        item.name.toLowerCase().includes(normalizedQuery) ||
        item.categoryLabel.toLowerCase().includes(normalizedQuery) ||
        item.description.toLowerCase().includes(normalizedQuery) ||
        item.whenToWear.toLowerCase().includes(normalizedQuery) ||
        item.proTip.toLowerCase().includes(normalizedQuery)
      );
    };

    return GEAR_CATEGORIES.map((category) => ({
      ...category,
      items: ALL_GEAR.filter(
        (item) => item.category === category.key && matchesItem(item)
      ),
    })).filter((group) => group.items.length > 0);
  }, [selectedCategory, normalizedQuery]);

  const matchCount = useMemo(
    () => filteredGroups.reduce((sum, g) => sum + g.items.length, 0),
    [filteredGroups]
  );

  const toggleExpand = (key) => {
    setExpandedKey((prev) => (prev === key ? null : key));
  };

  return (
    <IOSSheet
      open={open}
      onClose={onClose}
      title="Running Gear Guide"
      subtitle={`${ALL_GEAR.length} technical running layers & essentials`}
      maxWidth="max-w-xl"
    >
      <div className="space-y-4">
        {/* Search Input */}
        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--rf-text-tertiary)]"
            strokeWidth={2}
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search gloves, tights, vest, ice, UV…"
            aria-label="Search running gear guide"
            className="w-full rounded-[14px] border border-[var(--rf-glass-border-subtle)] bg-[var(--rf-control-bg)] py-2.5 pl-10 pr-9 text-[14.5px] text-[var(--rf-text-primary)] placeholder:text-[var(--rf-text-tertiary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/[0.08] text-[var(--rf-text-secondary)] hover:text-[var(--rf-text-primary)] dark:bg-white/[0.12]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2.2} />
            </button>
          ) : null}
        </div>

        {/* Category Filter Pills */}
        <div
          className="no-scrollbar -mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5"
          role="tablist"
          aria-label="Gear categories"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors ${
              selectedCategory === 'all'
                ? 'bg-[var(--rf-accent-blue)] text-white shadow-[0_2px_8px_-2px_rgba(0,122,255,0.45)]'
                : 'bg-[var(--rf-control-bg)] text-[var(--rf-text-secondary)] hover:text-[var(--rf-text-primary)]'
            }`}
          >
            All ({ALL_GEAR.length})
          </button>

          {GEAR_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(cat.key)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors ${
                  active
                    ? 'bg-[var(--rf-accent-blue)] text-white shadow-[0_2px_8px_-2px_rgba(0,122,255,0.45)]'
                    : 'bg-[var(--rf-control-bg)] text-[var(--rf-text-secondary)] hover:text-[var(--rf-text-primary)]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Results */}
        {matchCount === 0 ? (
          <div className="glass-card p-6 text-center">
            <p className="text-[14.5px] font-medium text-[var(--rf-text-secondary)]">
              No gear items match “{query}”.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectedCategory('all');
              }}
              className="mt-3 rounded-full bg-[var(--rf-control-bg)] px-4 py-1.5 text-[13px] font-semibold text-[var(--rf-accent-blue)] active:scale-95"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredGroups.map((group) => (
              <InsetGroup key={group.key} title={group.label}>
                {group.items.map((item) => {
                  const isExpanded = expandedKey === item.key;
                  const tempRange =
                    profile.unitSystem === 'imperial'
                      ? item.tempRangeImperial
                      : item.tempRangeMetric;

                  return (
                    <div key={item.key} className="ios-row-divider">
                      <button
                        type="button"
                        onClick={() => toggleExpand(item.key)}
                        aria-expanded={isExpanded}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-black/[0.02] active:bg-black/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--rf-accent-blue)] dark:hover:bg-white/[0.03] dark:active:bg-white/[0.06]"
                      >
                        <GearIconBadge
                          gearKey={item.key}
                          category={item.category}
                          size="sm"
                        />

                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[15px] font-medium text-[var(--rf-text-primary)]">
                            {item.name}
                          </div>
                          <div className="tabular-nums mt-0.5 truncate text-[12px] text-[var(--rf-text-secondary)]">
                            {tempRange}
                          </div>
                        </div>

                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-[var(--rf-text-tertiary)] transition-transform duration-200 ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                      </button>

                      <AnimatePresence initial={false}>
                        {isExpanded ? (
                          <motion.div
                            key={`${item.key}-details`}
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2, ease: 'easeOut' }}
                            className="overflow-hidden"
                          >
                            <div className="space-y-3 border-t border-[var(--rf-separator)] bg-[var(--rf-control-bg)]/55 px-4 py-3.5 text-[13.5px]">
                              <p className="leading-relaxed text-[var(--rf-text-primary)]">
                                {item.description}
                              </p>

                              <div className="space-y-1.5">
                                <div className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/[0.11] px-2.5 py-0.5 text-[12px] font-semibold text-sky-700 tabular-nums dark:bg-sky-400/[0.15] dark:text-sky-300">
                                  <Thermometer className="h-3.5 w-3.5" strokeWidth={2} />
                                  <span>{tempRange}</span>
                                </div>
                                <p className="leading-relaxed text-[var(--rf-text-secondary)]">
                                  <strong className="font-semibold text-[var(--rf-text-primary)]">
                                    When to wear:{' '}
                                  </strong>
                                  {item.whenToWear}
                                </p>
                              </div>

                              <div className="flex items-start gap-2 rounded-[14px] border border-sky-500/20 bg-sky-500/[0.08] p-3 dark:border-sky-400/20 dark:bg-sky-400/[0.10]">
                                <Lightbulb
                                  className="mt-0.5 h-4 w-4 shrink-0 text-sky-700 dark:text-sky-300"
                                  strokeWidth={2}
                                  aria-hidden="true"
                                />
                                <p className="text-[12.5px] leading-relaxed text-[var(--rf-text-primary)]">
                                  <strong className="font-semibold">Pro Tip: </strong>
                                  {item.proTip}
                                </p>
                              </div>
                            </div>
                          </motion.div>
                        ) : null}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </InsetGroup>
            ))}
          </div>
        )}
      </div>
    </IOSSheet>
  );
}

export default GearGuideSheet;
