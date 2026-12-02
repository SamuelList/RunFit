import React from 'react';
import { motion } from 'framer-motion';
import { Sun, CalendarRange, Shirt, SlidersHorizontal } from 'lucide-react';

const TAB_SPRING = { type: 'spring', stiffness: 420, damping: 34 };

const TABS = [
  { id: 'today', label: 'Today', Icon: Sun },
  { id: 'forecast', label: 'Forecast', Icon: CalendarRange },
  { id: 'kit', label: 'Kit', Icon: Shirt },
  { id: 'settings', label: 'Settings', Icon: SlidersHorizontal },
];

export function FloatingTabBar({ activeTab = 'today', onChange, kitCount }) {
  const showKitCount = typeof kitCount === 'number' && kitCount > 0;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4"
      style={{
        paddingBottom: 'max(12px, calc(env(safe-area-inset-bottom, 0px) + 8px))',
      }}
    >
      <nav
        aria-label="Primary navigation"
        className="glass-tabbar pointer-events-auto grid w-full max-w-md grid-cols-4 gap-0.5 rounded-full p-1.5"
      >
        {TABS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange?.(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-full px-2 py-1.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)] focus-visible:ring-offset-1 focus-visible:ring-offset-transparent ${
                isActive
                  ? 'text-[var(--rf-accent-blue)]'
                  : 'text-[var(--rf-text-secondary)] hover:text-[var(--rf-text-primary)]'
              }`}
            >
              {isActive ? (
                <motion.span
                  layoutId="tab-pill"
                  transition={TAB_SPRING}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full bg-[var(--rf-control-active-bg)] shadow-[0_2px_10px_-2px_rgba(15,23,42,0.14),inset_0_1px_0_0_var(--rf-glass-highlight)] dark:shadow-[0_2px_12px_-2px_rgba(0,0,0,0.45),inset_0_1px_0_0_rgba(255,255,255,0.14)]"
                />
              ) : null}

              <span className="relative z-10 flex items-center justify-center">
                <Icon
                  className="h-[20px] w-[20px]"
                  strokeWidth={isActive ? 2.15 : 1.8}
                  aria-hidden="true"
                />
                {id === 'kit' && showKitCount ? (
                  <span
                    className={`tabular-nums absolute -right-3 -top-1.5 flex h-[16px] min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-none transition-colors ${
                      isActive
                        ? 'bg-[var(--rf-accent-blue)] text-white'
                        : 'bg-[var(--rf-control-bg)] text-[var(--rf-text-primary)] ring-1 ring-inset ring-[var(--rf-glass-border-subtle)]'
                    }`}
                  >
                    {kitCount > 99 ? '99+' : kitCount}
                  </span>
                ) : null}
              </span>

              <span
                className={`relative z-10 text-[10.5px] leading-tight tracking-[-0.01em] ${
                  isActive ? 'font-semibold' : 'font-medium'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
