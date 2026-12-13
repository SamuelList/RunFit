import React, { Component, lazy, Suspense, useEffect } from 'react';
import { MotionConfig } from 'framer-motion';
import { AppProvider, useApp } from './state/AppContext';
import {
  AtmosphericBackdrop,
  FloatingTabBar,
  ToastBanner,
  TopLocationBar,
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
const PromptCopySheet = lazy(() => import('./features/sheets/PromptCopySheet'));
const CustomGearSheet = lazy(() => import('./features/sheets/CustomGearSheet'));
const ClosetSetupSheet = lazy(() =>
  import('./features/sheets/ClosetSetupSheet')
);

class TabErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(err) {
    console.error('Tab render error:', err);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="glass-card my-6 p-6 text-center">
          <p className="text-[15px] font-semibold text-[var(--rf-text-primary)]">
            Something went wrong loading this view.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="mt-3 rounded-full bg-[var(--rf-accent-blue)] px-4 py-2 text-[13px] font-semibold text-white active:scale-95"
          >
            Reload view
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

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
      {activeSheet.type === 'promptCopy' ? (
        <PromptCopySheet
          open
          onClose={closeSheet}
          promptText={activeSheet.payload}
        />
      ) : null}
      {activeSheet.type === 'customGear' ? (
        <CustomGearSheet
          open
          onClose={closeSheet}
          initialItem={activeSheet.payload}
        />
      ) : null}
      {activeSheet.type === 'closetSetup' ? (
        <ClosetSetupSheet open onClose={closeSheet} />
      ) : null}
    </Suspense>
  );
}

function renderActiveTab(activeTab) {
  switch (activeTab) {
    case 'forecast':
      return <ForecastTab />;
    case 'kit':
      return <KitTab />;
    case 'settings':
      return <SettingsTab />;
    case 'today':
    default:
      return <TodayTab />;
  }
}

function RunFitShell() {
  const {
    weather,
    profile,
    place,
    activeTab,
    setActiveTab,
    currentAnalysis,
    toast,
    debugActive,
    refreshing,
    openSheet,
    refreshWithGPS,
    clearDebugScenario,
  } = useApp();

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
  }, [activeTab]);

  const activeKitItems =
    profile.kitPreference === 'comfort'
      ? currentAnalysis?.kit?.comfort
      : currentAnalysis?.kit?.performance;
  const activeKitCount = activeKitItems?.length ?? 0;
  const showLocationBar = activeTab !== 'settings';

  return (
    <div className="relative min-h-[100dvh] text-[var(--rf-text-primary)]">
      <AtmosphericBackdrop
        weatherCode={weather?.current?.weatherCode}
        isDay={weather?.current?.isDay ?? true}
        tempC={weather?.current?.tempC}
        cloudCover={weather?.current?.cloudCover}
      />

      <ToastBanner message={toast} visible={Boolean(toast)} />

      {showLocationBar ? (
        <TopLocationBar
          place={place}
          debugActive={debugActive}
          refreshing={refreshing}
          onOpenLocation={() => openSheet('location')}
          onRefreshGPS={refreshWithGPS}
          onClearDebug={clearDebugScenario}
        />
      ) : null}

      {/* Native iOS-style instant tab swap (avoids AnimatePresence mode="wait" blank-screen races
          and prevents iOS WebKit GPU layer eviction on tall backdrop-filter glass views) */}
      <main
        className={`mx-auto max-w-3xl px-4 sm:px-6 lg:max-w-5xl ${
          showLocationBar
            ? 'pt-1.5'
            : 'pt-[max(0.75rem,env(safe-area-inset-top))]'
        }`}
      >
        <TabErrorBoundary key={activeTab}>
          {renderActiveTab(activeTab)}
        </TabErrorBoundary>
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