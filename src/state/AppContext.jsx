import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildTomorrowPlan,
  computeCoachGuidance,
  computeHydrationPlan,
  computeKitRecommendation,
  computeMoonVisibility,
  computePaceAdjustment,
  computeRunScore,
  computeTwilightInfo,
  evaluateHourlyForecast,
  findBestRunWindows,
  getLocationNowParts,
} from '../engine';
import {
  clearAllRunFitStorage,
  DEFAULT_PLACE,
  DEFAULT_PROFILE,
  DEFAULT_SESSION,
  loadCachedWeather,
  loadChecklist,
  loadPlace,
  loadProfile,
  saveCachedWeather,
  saveChecklist,
  savePlace,
  saveProfile,
} from '../services/cache';
import { applyDebugScenarioToWeather, fetchCanonicalWeather } from '../services/weatherService';
import { detectIpLocation, reverseGeocodeCoords } from '../services/locationService';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  // Instant synchronous hydration from localStorage — zero splash screen delay!
  const [profile, setProfileState] = useState(() => loadProfile());
  const [place, setPlaceState] = useState(() => loadPlace());
  const [session, setSessionState] = useState(DEFAULT_SESSION);
  const [weather, setWeather] = useState(() => {
    const savedPlace = loadPlace();
    return loadCachedWeather(savedPlace.lat, savedPlace.lon);
  });
  const [checklist, setChecklistState] = useState(() => loadChecklist());

  const [activeTab, setActiveTab] = useState('today');
  const [loading, setLoading] = useState(() => !loadCachedWeather(loadPlace().lat, loadPlace().lon));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [debugActive, setDebugActive] = useState(false);
  const [liveWeatherBackup, setLiveWeatherBackup] = useState(null);

  // Sheet states (kept decoupled from forecast calculations!)
  const [activeSheet, setActiveSheet] = useState(null);
  // activeSheet shape: null | { type: 'location' | 'score' | 'pace' | 'hydration' | 'hour' | 'gear' | 'gearGuide' | 'debug', payload?: any }

  const toastTimerRef = useRef(null);
  const showToast = useCallback((msg) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(''), 2200);
  }, []);

  // Theme application (system / light / dark)
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const dark =
        profile.theme === 'dark' || (profile.theme === 'system' && Boolean(mq?.matches));
      root.classList.toggle('dark', dark);
    };

    applyTheme();
    if (profile.theme === 'system' && mq) {
      mq.addEventListener?.('change', applyTheme);
      return () => mq.removeEventListener?.('change', applyTheme);
    }
    return undefined;
  }, [profile.theme]);

  // Persist profile changes
  const updateProfile = useCallback((patch) => {
    setProfileState((prev) => {
      const next = typeof patch === 'function' ? patch(prev) : { ...prev, ...patch };
      saveProfile(next);
      return next;
    });
  }, []);

  // Update session context (duration defaults adjust smartly when switching sessionType)
  const setSessionType = useCallback((sessionType) => {
    setSessionState((prev) => {
      let durationMin = prev.durationMin;
      if (sessionType === 'long' && durationMin < 75) durationMin = 90;
      else if (sessionType === 'recovery' && durationMin > 60) durationMin = 30;
      else if (sessionType === 'easy' && durationMin > 80) durationMin = 45;
      return { sessionType, durationMin };
    });
  }, []);

  const setDurationMin = useCallback((durationMin) => {
    setSessionState((prev) => ({ ...prev, durationMin }));
  }, []);

  // Checklist actions
  const toggleChecklistItem = useCallback((gearKey) => {
    setChecklistState((prev) => {
      const next = { ...prev, [gearKey]: !prev[gearKey] };
      saveChecklist(next);
      return next;
    });
  }, []);

  const resetChecklist = useCallback(() => {
    setChecklistState({});
    saveChecklist({});
  }, []);

  // Weather fetcher (canonical metric — never needs refetch on unit toggle!)
  const loadWeatherForPlace = useCallback(async (targetPlace, { silent = false } = {}) => {
    if (!silent) setRefreshing(true);
    setError('');
    try {
      const data = await fetchCanonicalWeather(targetPlace);
      setWeather(data);
      setLiveWeatherBackup(data);
      setDebugActive(false);
      saveCachedWeather(data);
      return data;
    } catch (err) {
      console.error('Weather fetch error:', err);
      setError('Unable to update weather right now. Showing last available data.');
      return null;
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Select a searched or GPS place
  const selectPlace = useCallback(
    async (nextPlace, toastMsg) => {
      setPlaceState(nextPlace);
      savePlace(nextPlace);
      const cached = loadCachedWeather(nextPlace.lat, nextPlace.lon);
      if (cached) {
        setWeather(cached);
        setLoading(false);
      } else {
        setLoading(true);
      }
      const data = await loadWeatherForPlace(nextPlace, { silent: Boolean(cached) });
      if (data && toastMsg) showToast(toastMsg);
    },
    [loadWeatherForPlace, showToast]
  );

  // GPS refresh (non-blocking — never traps the user on a splash screen!)
  const refreshWithGPS = useCallback(async () => {
    setRefreshing(true);
    setError('');
    try {
      if ('geolocation' in navigator && window.isSecureContext) {
        const pos = await new Promise((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: false,
            timeout: 7000,
            maximumAge: 300000,
          })
        );
        const { latitude, longitude } = pos.coords;
        const gpsPlace = {
          name: place.source === 'gps' ? place.name : 'Current Location',
          lat: latitude,
          lon: longitude,
          source: 'gps',
        };
        setPlaceState(gpsPlace);
        savePlace(gpsPlace);

        // Fetch weather and reverse geocode in parallel
        const [wxData, prettyName] = await Promise.all([
          loadWeatherForPlace(gpsPlace, { silent: true }),
          reverseGeocodeCoords(latitude, longitude).catch(() => ''),
        ]);

        if (prettyName) {
          const named = { ...gpsPlace, name: prettyName };
          setPlaceState(named);
          savePlace(named);
        }
        if (wxData) showToast('Weather updated');
        return;
      }
      // Fallback: refresh current place
      const wxData = await loadWeatherForPlace(place, { silent: true });
      if (wxData) showToast('Weather refreshed');
    } catch {
      const wxData = await loadWeatherForPlace(place, { silent: true });
      if (wxData) showToast('Weather refreshed');
    } finally {
      setRefreshing(false);
    }
  }, [place, loadWeatherForPlace, showToast]);

  // Initial mount: stale-while-revalidate (instant UI + background refresh)
  const didInitRef = useRef(false);
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;

    const saved = loadPlace();
    // Immediately refresh weather for saved place in background
    loadWeatherForPlace(saved, { silent: Boolean(weather) });

    // Only attempt passive IP/GPS detection if user is still on default placeholder
    if (saved.source === 'default') {
      if ('geolocation' in navigator && window.isSecureContext) {
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            const { latitude, longitude } = pos.coords;
            const pretty = await reverseGeocodeCoords(latitude, longitude).catch(() => 'Current Location');
            const gpsPlace = {
              name: pretty || 'Current Location',
              lat: latitude,
              lon: longitude,
              source: 'gps',
            };
            setPlaceState(gpsPlace);
            savePlace(gpsPlace);
            loadWeatherForPlace(gpsPlace, { silent: true });
          },
          async () => {
            const ipPlace = await detectIpLocation();
            if (ipPlace.source === 'ip') {
              setPlaceState(ipPlace);
              savePlace(ipPlace);
              loadWeatherForPlace(ipPlace, { silent: true });
            }
          },
          { timeout: 6000, maximumAge: 600000 }
        );
      } else {
        detectIpLocation().then((ipPlace) => {
          if (ipPlace.source === 'ip') {
            setPlaceState(ipPlace);
            savePlace(ipPlace);
            loadWeatherForPlace(ipPlace, { silent: true });
          }
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debug scenario handlers
  const applyDebugScenario = useCallback(
    (scenarioInput) => {
      if (!weather) return;
      if (!liveWeatherBackup) setLiveWeatherBackup(weather);
      const simulated = applyDebugScenarioToWeather(liveWeatherBackup || weather, scenarioInput);
      setWeather(simulated);
      setDebugActive(true);
      setActiveSheet(null);
      showToast('Debug scenario active');
    },
    [weather, liveWeatherBackup, showToast]
  );

  const clearDebugScenario = useCallback(async () => {
    setDebugActive(false);
    if (liveWeatherBackup) {
      setWeather(liveWeatherBackup);
      showToast('Returned to live weather');
    } else {
      await loadWeatherForPlace(place);
      showToast('Reloaded live weather');
    }
  }, [liveWeatherBackup, loadWeatherForPlace, place, showToast]);

  const resetAllSettings = useCallback(() => {
    setProfileState(DEFAULT_PROFILE);
    saveProfile(DEFAULT_PROFILE);
    setSessionState(DEFAULT_SESSION);
    setChecklistState({});
    saveChecklist({});
    showToast('Settings reset to defaults');
  }, [showToast]);

  const hardReset = useCallback(() => {
    clearAllRunFitStorage();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister()));
    }
    if ('caches' in window) {
      caches.keys().then((keys) => keys.forEach((k) => caches.delete(k)));
    }
    setPlaceState(DEFAULT_PLACE);
    setProfileState(DEFAULT_PROFILE);
    setSessionState(DEFAULT_SESSION);
    setChecklistState({});
    setDebugActive(false);
    loadWeatherForPlace(DEFAULT_PLACE);
    showToast('App reset complete');
  }, [loadWeatherForPlace, showToast]);

  // ===== MEMOIZED ENGINE DERIVATIONS =====
  // Split into granular memos so changing UI state never recomputes 48h forecasts!

  const twilight = useMemo(() => {
    if (!weather) return null;
    return computeTwilightInfo(weather, profile.twilightTerms);
  }, [weather, profile.twilightTerms]);

  const currentAnalysis = useMemo(() => {
    if (!weather) return null;
    const futureHours = weather.hourly.slice(1, 5);
    const isDark = twilight ? twilight.isDarkOrTwilight : !weather.current.isDay;

    const preKit = computeKitRecommendation({
      weather: weather.current,
      futureHours,
      session,
      profile,
      isDarkOrTwilight: isDark,
    });

    const score = computeRunScore({
      current: weather.current,
      futureHours,
      lat: weather.lat,
      lon: weather.lon,
      session,
      profile,
      handsLevel: preKit.handsLevel,
    });

    const kit = computeKitRecommendation({
      weather: weather.current,
      futureHours,
      session,
      profile,
      wbgtF: score.wbgt.wbgtF,
      isDarkOrTwilight: isDark,
    });

    const pace = computePaceAdjustment({
      weather: weather.current,
      wbgt: score.wbgt,
      dewPointC: score.dewPointC,
      session,
      profile,
    });

    const hydration = computeHydrationPlan({
      weather: weather.current,
      wbgt: score.wbgt,
      session,
      profile,
    });

    const coach = computeCoachGuidance({
      weather: weather.current,
      score,
      pace,
      hydration,
      alerts: weather.alerts,
      session,
      profile,
    });

    const moon = profile.showNightVisibilityCard
      ? computeMoonVisibility(weather.current.cloudCover, weather.current.visibilityM)
      : null;

    const { hour: localHourNow } = getLocationNowParts(weather.utcOffsetSeconds);
    const isEvening = localHourNow >= 17 || localHourNow < 4;

    return { score, kit, pace, hydration, coach, moon, isEvening };
  }, [weather, session, profile, twilight]);

  // Single-pass 48h evaluation + Best Run Windows
  const forecastAnalysis = useMemo(() => {
    if (!weather) return { slots: [], bestWindows: { today: null, tomorrow: null } };
    const slots = evaluateHourlyForecast(weather, session, profile);
    const bestWindows = findBestRunWindows(slots, weather, profile);
    return { slots, bestWindows };
  }, [weather, session, profile]);

  // Tomorrow Plan
  const tomorrowPlan = useMemo(() => {
    if (!weather) return null;
    return buildTomorrowPlan(
      weather,
      profile,
      profile.tomorrowRunHour,
      profile.tomorrowSessionType,
      session.durationMin
    );
  }, [weather, profile, session.durationMin]);

  const value = useMemo(
    () => ({
      profile,
      updateProfile,
      place,
      selectPlace,
      session,
      setSessionType,
      setDurationMin,
      weather,
      loading,
      refreshing,
      error,
      toast,
      showToast,
      debugActive,
      applyDebugScenario,
      clearDebugScenario,
      refreshWithGPS,
      loadWeatherForPlace,
      activeTab,
      setActiveTab,
      activeSheet,
      setActiveSheet,
      openSheet: (type, payload) => setActiveSheet({ type, payload }),
      closeSheet: () => setActiveSheet(null),
      checklist,
      toggleChecklistItem,
      resetChecklist,
      resetAllSettings,
      hardReset,
      twilight,
      currentAnalysis,
      forecastAnalysis,
      tomorrowPlan,
    }),
    [
      profile,
      updateProfile,
      place,
      selectPlace,
      session,
      setSessionType,
      setDurationMin,
      weather,
      loading,
      refreshing,
      error,
      toast,
      showToast,
      debugActive,
      applyDebugScenario,
      clearDebugScenario,
      refreshWithGPS,
      loadWeatherForPlace,
      activeTab,
      activeSheet,
      checklist,
      toggleChecklistItem,
      resetChecklist,
      resetAllSettings,
      hardReset,
      twilight,
      currentAnalysis,
      forecastAnalysis,
      tomorrowPlan,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
