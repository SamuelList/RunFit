import React, { lazy, Suspense, useEffect } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { AppProvider, useApp } from './state/AppContext';
import {
  AtmosphericBackdrop,
  FloatingTabBar,
  ToastBanner,
} from './components/ios';
import { PWAInstallPrompt } from './components/PWAInstallPrompt';
import TodayTab from './features/today/TodayTab';
import ForecastTab from './features/forecast/ForecastTab';
import KitTab from './features/kit/KitTab';
import SettingsTab from './features/settings/SettingsTab';

const LocationSearchSheet = lazy(() =>
  import('./features/sheets/LocationSearchSheet')
);
const ScoreBreakdownSheet = lazy(() =>
  import('./features/sheets/ScoreBreakdownSheet')
);
const PaceCalculatorSheet = lazy(() =>
  import('./features/sheets/PaceCalculatorSheet')
);
const HydrationSheet = lazy(() => import('./features/sheets/HydrationSheet'));
const HourDetailSheet = lazy(() => import('./features/sheets/HourDetailSheet'));
const GearDetailSheet = lazy(() => import('./features/sheets/GearDetailSheet'));
const GearGuideSheet = lazy(() => import('./features/sheets/GearGuideSheet'));
const DebugSimulatorSheet = lazy(() =>
  import('./features/sheets/DebugSimulatorSheet')
);

const TAB_TRANSITION = { duration: 0.16, ease: [0.22, 1, 0.36, 1] };

function ActiveSheetHost() {
  const { activeSheet, closeSheet } = useApp();
  if (!activeSheet) return null;

  return (
    <Suspense fallback={null}>
      {activeSheet.type === 'location' ? (
        <LocationSearchSheet open onClose={closeSheet} />
      ) : null}
      {activeSheet.type === 'score' ? (
        <ScoreBreakdownSheet open onClose={closeSheet} />
      ) : null}
      {activeSheet.type === 'pace' ? (
        <PaceCalculatorSheet open onClose={closeSheet} />
      ) : null}
      {activeSheet.type === 'hydration' ? (
        <HydrationSheet open onClose={closeSheet} />
      ) : null}
      {activeSheet.type === 'hour' ? (
        <HourDetailSheet
          open
          onClose={closeSheet}
          slot={activeSheet.payload}
        />
      ) : null}
      {activeSheet.type === 'gear' ? (
        <GearDetailSheet
          open
          onClose={closeSheet}
          gearKey={activeSheet.payload}
        />
      ) : null}
      {activeSheet.type === 'gearGuide' ? (
        <GearGuideSheet open onClose={closeSheet} />
      ) : null}
      {activeSheet.type === 'debug' ? (
        <DebugSimulatorSheet open onClose={closeSheet} />
      ) : null}
    </Suspense>
  );
}

function RunFitShell() {
  const {
    weather,
    profile,
    activeTab,
    setActiveTab,
    currentAnalysis,
    toast,
  } = useApp();

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [activeTab]);

  const activeKitItems =
    profile.kitPreference === 'comfort'
      ? currentAnalysis?.kit?.comfort
      : currentAnalysis?.kit?.performance;
  const activeKitCount = activeKitItems?.length ?? 0;

  return (
    <div className="relative min-h-[100dvh] text-[var(--rf-text-primary)]">
      <AtmosphericBackdrop
        weatherCode={weather?.current?.weatherCode}
        isDay={weather?.current?.isDay ?? true}
        tempC={weather?.current?.tempC}
        cloudCover={weather?.current?.cloudCover}
      />

      <ToastBanner message={toast} visible={Boolean(toast)} />

      <main className="mx-auto max-w-3xl px-4 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 lg:max-w-5xl">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={TAB_TRANSITION}
          >
            {activeTab === 'today' ? <TodayTab /> : null}
            {activeTab === 'forecast' ? <ForecastTab /> : null}
            {activeTab === 'kit' ? <KitTab /> : null}
            {activeTab === 'settings' ? <SettingsTab /> : null}
          </motion.div>
        </AnimatePresence>
      </main>

      <FloatingTabBar
        activeTab={activeTab}
        onChange={setActiveTab}
        kitCount={activeKitCount}
      />

      <ActiveSheetHost />
      <PWAInstallPrompt />
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <RunFitShell />
      </AppProvider>
    </MotionConfig>
  );
}

export default App;