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

  // Lightweight Haversine distance (km) to detect meaningful travel (> 1.6 km ≈ 1 mi)
  const distanceKm = (lat1, lon1, lat2, lon2) => {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const placeRef = useRef(place);
  placeRef.current = place;
  const weatherRef = useRef(weather);
  weatherRef.current = weather;
  const lastAutoGpsCheckRef = useRef(0);

  // Silent background GPS check when in Auto/GPS mode (gps, ip, or default).
  // Never overrides a manually searched city.
  const silentAutoGPSCheck = useCallback(
    async ({ allowIpFallback = false } = {}) => {
      const currentPlace = placeRef.current;
      if (!currentPlace || currentPlace.source === 'search') return;

      lastAutoGpsCheckRef.current = Date.now();

      if ('geolocation' in navigator && window.isSecureContext) {
        try {
          const pos = await new Promise((resolve, reject) =>
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: false,
              timeout: 6500,
              maximumAge: 300000,
            })
          );
          const { latitude, longitude } = pos.coords;
          const movedKm = distanceKm(currentPlace.lat, currentPlace.lon, latitude, longitude);
          const upgradedFromNonGps = currentPlace.source !== 'gps';

          if (upgradedFromNonGps || movedKm > 1.6) {
            const pretty = await reverseGeocodeCoords(latitude, longitude).catch(() => '');
            const gpsPlace = {
              name: pretty || (currentPlace.source === 'gps' ? currentPlace.name : 'Current Location'),
              lat: latitude,
              lon: longitude,
              source: 'gps',
            };
            setPlaceState(gpsPlace);
            savePlace(gpsPlace);
            await loadWeatherForPlace(gpsPlace, { silent: true });
          } else {
            // Same area: silently refresh weather if stale (> 10 min)
            const fetchedAt = weatherRef.current?.fetchedAtMs ?? 0;
            if (Date.now() - fetchedAt > 10 * 60 * 1000) {
              await loadWeatherForPlace(currentPlace, { silent: true });
            }
          }
          return;
        } catch {
          // Silent failure on passive check; fall through to IP only if on default
        }
      }

      if (allowIpFallback && currentPlace.source === 'default') {
        const ipPlace = await detectIpLocation();
        if (ipPlace.source === 'ip') {
          setPlaceState(ipPlace);
          savePlace(ipPlace);
          await loadWeatherForPlace(ipPlace, { silent: true });
        }
      }
    },
    [loadWeatherForPlace]
  );

  // Explicit GPS Locate & Refresh button (always attempts fresh GPS + gives honest feedback)
  const refreshWithGPS = useCallback(async () => {
    setRefreshing(true);
    setError('');
    const prevPlace = placeRef.current;

    try {
      if (!('geolocation' in navigator) || !window.isSecureContext) {
        const wxData = await loadWeatherForPlace(prevPlace, { silent: true });
        if (wxData) showToast(`GPS unavailable — refreshed ${prevPlace.name}`);
        return;
      }

      const pos = await new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 8000,
          maximumAge: 60000,
        })
      );
      const { latitude, longitude } = pos.coords;
      const tempPlace = {
        name: prevPlace.source === 'gps' ? prevPlace.name : 'Current Location',
        lat: latitude,
        lon: longitude,
        source: 'gps',
      };
      setPlaceState(tempPlace);
      savePlace(tempPlace);

      const [wxData, prettyName] = await Promise.all([
        loadWeatherForPlace(tempPlace, { silent: true }),
        reverseGeocodeCoords(latitude, longitude).catch(() => ''),
      ]);

      const finalName = prettyName || tempPlace.name;
      if (prettyName) {
        const named = { ...tempPlace, name: prettyName };
        setPlaceState(named);
        savePlace(named);
      }

      if (wxData) {
        if (finalName && finalName !== prevPlace.name) {
          showToast(`Updated to ${finalName}`);
        } else {
          showToast('Location & weather updated');
        }
      }
    } catch (err) {
      const wxData = await loadWeatherForPlace(prevPlace, { silent: true });
      if (err && err.code === 1) {
        showToast(`GPS permission denied — showing ${prevPlace.name}`);
      } else if (wxData) {
        showToast(`GPS unavailable — refreshed ${prevPlace.name}`);
      }
    } finally {
      setRefreshing(false);
    }
  }, [loadWeatherForPlace, showToast]);

  // Initial mount: stale-while-revalidate (instant UI + background weather & auto-GPS)
  const didInitRef = useRef(false);
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;

    const saved = loadPlace();
    loadWeatherForPlace(saved, { silent: Boolean(weather) });

    // Auto-check GPS on launch whenever not locked to a manually searched city
    if (saved.source !== 'search') {
      silentAutoGPSCheck({ allowIpFallback: saved.source === 'default' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-check GPS when returning to foreground on iPhone (throttled to >= 5 min)
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastAutoGpsCheckRef.current < 5 * 60 * 1000) return;
      silentAutoGPSCheck({ allowIpFallback: false });
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [silentAutoGPSCheck]);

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
