import React, { useEffect, useRef, useState } from 'react';
import { Check, Loader2, MapPin, Navigation, Search, X } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { searchCities } from '../../services/locationService';
import { IOSSheet } from '../../components/ios';

const PRESET_RUNNING_CITIES = [
  {
    name: 'Boulder, Colorado',
    admin1: 'Colorado',
    country: 'United States',
    lat: 40.015,
    lon: -105.2705,
    elevationM: 1655,
    source: 'search',
  },
  {
    name: 'Flagstaff, Arizona',
    admin1: 'Arizona',
    country: 'United States',
    lat: 35.1983,
    lon: -111.6513,
    elevationM: 2106,
    source: 'search',
  },
  {
    name: 'Boston, Massachusetts',
    admin1: 'Massachusetts',
    country: 'United States',
    lat: 42.3601,
    lon: -71.0589,
    elevationM: 14,
    source: 'search',
  },
  {
    name: 'Eugene, Oregon',
    admin1: 'Oregon',
    country: 'United States',
    lat: 44.0521,
    lon: -123.0868,
    elevationM: 131,
    source: 'search',
  },
  {
    name: 'Chamonix, Auvergne-Rhône-Alpes',
    admin1: 'Auvergne-Rhône-Alpes',
    country: 'France',
    lat: 45.9237,
    lon: 6.8694,
    elevationM: 1035,
    source: 'search',
  },
  {
    name: 'Tokyo, Japan',
    admin1: 'Tokyo',
    country: 'Japan',
    lat: 35.6762,
    lon: 139.6503,
    elevationM: 40,
    source: 'search',
  },
];

function formatElevation(elevationM, unitSystem) {
  if (typeof elevationM !== 'number' || !Number.isFinite(elevationM)) return null;
  if (unitSystem === 'imperial') {
    return `${Math.round(elevationM * 3.28084).toLocaleString()} ft`;
  }
  return `${Math.round(elevationM).toLocaleString()} m`;
}

function isSamePlace(a, b) {
  if (!a || !b) return false;
  return Math.abs(a.lat - b.lat) < 0.05 && Math.abs(a.lon - b.lon) < 0.05;
}

export function LocationSearchSheet({ open = false, onClose }) {
  const { place, profile, selectPlace, refreshWithGPS, closeSheet } = useApp();
  const handleClose = onClose || closeSheet;

  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const requestIdRef = useRef(0);
  const inputRef = useRef(null);

  const unit = profile.unitSystem;
  const trimmed = query.trim();

  // Reset search state cleanly whenever sheet closes
  useEffect(() => {
    if (!open) {
      setQuery('');
      setResults([]);
      setSearching(false);
      setHasSearched(false);
      requestIdRef.current += 1;
      return;
    }
    const focusTimer = setTimeout(() => {
      inputRef.current?.focus();
    }, 180);
    return () => clearTimeout(focusTimer);
  }, [open]);

  // 300ms debounced worldwide city search
  useEffect(() => {
    if (!open) return undefined;

    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      setHasSearched(false);
      return undefined;
    }

    const reqId = requestIdRef.current + 1;
    requestIdRef.current = reqId;
    setSearching(true);

    const timer = setTimeout(async () => {
      const found = await searchCities(trimmed);
      if (requestIdRef.current !== reqId) return;
      setResults(Array.isArray(found) ? found : []);
      setSearching(false);
      setHasSearched(true);
    }, 300);

    return () => clearTimeout(timer);
  }, [trimmed, open]);

  const handleUseGPS = () => {
    refreshWithGPS();
    handleClose?.();
  };

  const handlePickPlace = (target) => {
    selectPlace(target, `Switched to ${target.name}`);
    handleClose?.();
  };

  return (
    <IOSSheet
      open={open}
      onClose={handleClose}
      title="Location"
      subtitle="Search any city worldwide"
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
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="City, town, or training destination…"
            autoComplete="off"
            spellCheck={false}
            aria-label="Search city"
            className="w-full rounded-2xl border border-[var(--rf-glass-border-subtle)] bg-[var(--rf-control-bg)] py-3 pl-10 pr-10 text-[15px] text-[var(--rf-text-primary)] placeholder:text-[var(--rf-text-tertiary)] focus:border-[var(--rf-accent-blue)] focus:outline-none focus:ring-2 focus:ring-[var(--rf-accent-blue)]/25"
          />
          {searching ? (
            <Loader2
              className="absolute right-3.5 h-4 w-4 animate-spin text-[var(--rf-accent-blue)]"
              aria-hidden="true"
            />
          ) : query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/[0.08] text-[var(--rf-text-secondary)] dark:bg-white/[0.12] hover:text-[var(--rf-text-primary)]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {/* Prominent Use Current GPS Location Button */}
        <button
          type="button"
          onClick={handleUseGPS}
          className="glass-pill flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition-transform duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--rf-accent-blue)]/14 text-[var(--rf-accent-blue)]">
            <Navigation className="h-4 w-4" strokeWidth={2.1} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[14.5px] font-semibold text-[var(--rf-accent-blue)]">
              Use Current GPS Location
            </div>
            <div className="text-[12px] text-[var(--rf-text-secondary)]">
              Local hyperlocal forecast, AQI, and NWS alerts
            </div>
          </div>
        </button>

        {/* Live Search Results */}
        {trimmed.length >= 2 ? (
          <section aria-label="Search results">
            <h3 className="sf-label-caps mb-2 px-1">Search Results</h3>
            {results.length > 0 ? (
              <div className="ios-inset-group">
                {results.map((item) => {
                  const elev = formatElevation(item.elevationM, unit);
                  const active = isSamePlace(place, item);
                  return (
                    <button
                      key={`${item.name}-${item.lat}-${item.lon}`}
                      type="button"
                      onClick={() => handlePickPlace(item)}
                      className="ios-row-divider flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-black/[0.025] active:bg-black/[0.05] dark:hover:bg-white/[0.04] dark:active:bg-white/[0.07]"
                    >
                      <MapPin
                        className="h-4 w-4 shrink-0 text-[var(--rf-text-tertiary)]"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14.5px] font-medium text-[var(--rf-text-primary)]">
                          {item.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[12px] text-[var(--rf-text-secondary)] tabular-nums">
                          {item.country ? <span className="truncate">{item.country}</span> : null}
                          {item.country && elev ? <span className="opacity-40">·</span> : null}
                          {elev ? <span className="shrink-0">Elev {elev}</span> : null}
                        </div>
                      </div>
                      {active ? (
                        <Check
                          className="h-4 w-4 shrink-0 text-[var(--rf-accent-blue)]"
                          strokeWidth={2.4}
                          aria-label="Current location"
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : !searching && hasSearched ? (
              <div className="rounded-2xl border border-[var(--rf-separator)] bg-[var(--rf-control-bg)] px-4 py-6 text-center text-[13.5px] text-[var(--rf-text-secondary)]">
                No cities found for &ldquo;{trimmed}&rdquo;
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--rf-separator)] bg-[var(--rf-control-bg)] px-4 py-5 text-center text-[13px] text-[var(--rf-text-tertiary)]">
                Searching cities…
              </div>
            )}
          </section>
        ) : (
          /* Preset Pro-Running Cities when search box is empty */
          <section aria-label="Featured running cities">
            <h3 className="sf-label-caps mb-2 px-1">Pro-Running Climates</h3>
            <div className="ios-inset-group">
              {PRESET_RUNNING_CITIES.map((city) => {
                const elev = formatElevation(city.elevationM, unit);
                const active = isSamePlace(place, city);
                return (
                  <button
                    key={city.name}
                    type="button"
                    onClick={() => handlePickPlace(city)}
                    className="ios-row-divider flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-black/[0.025] active:bg-black/[0.05] dark:hover:bg-white/[0.04] dark:active:bg-white/[0.07]"
                  >
                    <MapPin
                      className="h-4 w-4 shrink-0 text-[var(--rf-text-tertiary)]"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14.5px] font-medium text-[var(--rf-text-primary)]">
                        {city.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[12px] text-[var(--rf-text-secondary)] tabular-nums">
                        <span className="truncate">{city.country}</span>
                        {elev ? (
                          <>
                            <span className="opacity-40">·</span>
                            <span className="shrink-0">Elev {elev}</span>
                          </>
                        ) : null}
                      </div>
                    </div>
                    {active ? (
                      <Check
                        className="h-4 w-4 shrink-0 text-[var(--rf-accent-blue)]"
                        strokeWidth={2.4}
                        aria-label="Current location"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </IOSSheet>
  );
}

export default LocationSearchSheet;
