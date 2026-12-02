import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import App from './App';
import { computeSunEvents } from './engine/solar';

function buildMockWeather() {
  const now = Date.now();
  const baseDate = new Date(now);
  const utcOffsetSeconds = -21600; // CST (-6h)
  const hourly = [];
  for (let i = 0; i < 48; i += 1) {
    const epochMs = now + i * 3600 * 1000;
    const shifted = new Date(epochMs + utcOffsetSeconds * 1000);
    const y = shifted.getUTCFullYear();
    const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
    const d = String(shifted.getUTCDate()).padStart(2, '0');
    const h = shifted.getUTCHours();
    const dateKey = `${y}-${m}-${d}`;
    const time = `${dateKey}T${String(h).padStart(2, '0')}:00`;
    hourly.push({
      time,
      epochMs,
      localHour: h,
      localDateKey: dateKey,
      tempC: 11 + Math.sin(i / 4) * 4,
      apparentC: 10 + Math.sin(i / 4) * 4,
      dewPointC: 5,
      humidity: 55,
      windMs: 3.5,
      windGustsMs: 6.2,
      windDirDeg: 215,
      precipProb: i === 2 ? 30 : 10,
      precipMm: 0,
      snowfallCm: 0,
      weatherCode: 1,
      cloudCover: 25,
      visibilityM: 16000,
      uvIndex: h >= 9 && h <= 16 ? 5 : 0,
      pressureHPa: 1016,
      shortwaveWm2: h >= 8 && h <= 17 ? 450 : 0,
      directWm2: h >= 8 && h <= 17 ? 320 : 0,
      diffuseWm2: h >= 8 && h <= 17 ? 130 : 0,
      isDay: h >= 7 && h <= 18,
      airQuality: {
        usAqi: 34,
        pm25: 7.2,
        pm10: 14,
        ozone: 58,
        grassPollen: 4,
        birchPollen: 0,
        ragweedPollen: 0,
        alderPollen: 0,
      },
    });
  }

  return {
    fetchedAtMs: now,
    lat: 39.0997,
    lon: -94.5786,
    elevationM: 277,
    timezone: 'America/Chicago',
    utcOffsetSeconds,
    current: {
      ...hourly[0],
      tempC: 11.5,
      apparentC: 10.5,
      isDay: true,
    },
    hourly,
    minutely15: Array.from({ length: 12 }, (_, idx) => ({
      time: hourly[0].time,
      epochMs: now + idx * 900 * 1000,
      precipMm: 0,
      snowfallCm: 0,
      windMs: 3.5,
      weatherCode: 1,
    })),
    daily: [
      {
        dateKey: hourly[0].localDateKey,
        sunriseIso: new Date(baseDate).toISOString(),
        sunsetIso: new Date(baseDate).toISOString(),
        tempMaxC: 15,
        tempMinC: 6,
        uvMax: 5.5,
        precipProbMax: 20,
      },
    ],
    sunEvents: computeSunEvents({
      timestamp: now,
      latitude: 39.0997,
      longitude: -94.5786,
      utcOffsetSeconds,
    }),
    alerts: [],
    sources: {
      forecast: 'Open-Meteo',
      airQuality: 'Open-Meteo Air Quality',
      alerts: 'NWS',
    },
  };
}

vi.mock('./services/weatherService', async () => {
  const actual = await vi.importActual('./services/weatherService');
  return {
    ...actual,
    fetchCanonicalWeather: vi.fn(async () => buildMockWeather()),
  };
});

vi.mock('./services/locationService', () => ({
  searchCities: vi.fn(async () => [
    {
      name: 'Boulder, Colorado',
      admin1: 'Colorado',
      country: 'United States',
      lat: 40.015,
      lon: -105.2705,
      elevationM: 1655,
      source: 'search',
    },
  ]),
  reverseGeocodeCoords: vi.fn(async () => 'Kansas City, Missouri'),
  detectIpLocation: vi.fn(async () => ({
    name: 'Kansas City, MO',
    lat: 39.0997,
    lon: -94.5786,
    source: 'default',
  })),
}));

describe('RunFit 2.0 App Integration', () => {
  beforeEach(() => {
    localStorage.clear();
    // Mock matchMedia for jsdom
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  it('renders Today tab with live Run Score, Pace, Hydration, and 4-tab floating navigation', async () => {
    render(<App />);

    // Wait for weather to load into Today tab
    await waitFor(() => {
      expect(screen.getByText(/Kansas City/i)).toBeInTheDocument();
    });

    // Pro-runner telemetry cards present
    expect(screen.getByText(/Pace & Wind/i)).toBeInTheDocument();
    expect(screen.getByText(/Hydration & Fuel/i)).toBeInTheDocument();
    expect(screen.getByText(/Air Quality/i)).toBeInTheDocument();

    // Night Visibility card is OFF by default
    expect(screen.queryByText(/Night Visibility/i)).not.toBeInTheDocument();

    // Floating 4-tab bar buttons
    const nav = screen.getByRole('navigation', { name: /Primary navigation/i });
    expect(within(nav).getByRole('button', { name: /Today/i })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: /Forecast/i })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: /Kit/i })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: /Settings/i })).toBeInTheDocument();
  });

  it('navigates across Forecast, Kit (with interactive checklist), and Settings (instant unit switch & Night Visibility toggle)', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText(/Kansas City/i)).toBeInTheDocument();
    });

    const nav = screen.getByRole('navigation', { name: /Primary navigation/i });

    // Switch to Forecast tab
    fireEvent.click(within(nav).getByRole('button', { name: /Forecast/i }));
    await waitFor(() => {
      expect(screen.getByText(/Tomorrow's Run Planner/i)).toBeInTheDocument();
    });

    // Switch to Kit tab
    fireEvent.click(within(nav).getByRole('button', { name: /Kit/i }));
    await waitFor(() => {
      expect(screen.getByText(/Performance/i)).toBeInTheDocument();
      expect(screen.getByText(/Comfort/i)).toBeInTheDocument();
    });

    // Switch to Settings tab
    fireEvent.click(within(nav).getByRole('button', { name: /Settings/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Athlete Profile/i })).toBeInTheDocument();
      expect(screen.getByText(/Night Visibility Card/i)).toBeInTheDocument();
    });

    // Instant unit toggle to Metric without crashing or refetching
    const metricBtn = screen.getByRole('radio', { name: /Metric/i });
    fireEvent.click(metricBtn);
    expect(JSON.parse(localStorage.getItem('runfit_settings_v2')).unitSystem).toBe('metric');

    // Toggle Night Visibility Card ON and verify persistence
    const nightSwitch = screen.getByRole('switch', { name: /Night Visibility Card/i });
    fireEvent.click(nightSwitch);
    expect(JSON.parse(localStorage.getItem('runfit_settings_v2')).showNightVisibilityCard).toBe(true);
  });

  it('never renders a blank screen during rapid back-and-forth bottom tab switches', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText(/Kansas City/i)).toBeInTheDocument();
    });

    const nav = screen.getByRole('navigation', { name: /Primary navigation/i });
    const sequence = [
      { label: /Forecast/i, check: () => screen.getByRole('heading', { name: /^Forecast$/i }) },
      { label: /Kit/i, check: () => screen.getByRole('heading', { name: /^Kit$/i }) },
      { label: /Today/i, check: () => screen.getByText(/Pace & Wind/i) },
      { label: /Settings/i, check: () => screen.getByRole('heading', { name: /^Settings$/i }) },
      { label: /Kit/i, check: () => screen.getByRole('heading', { name: /^Kit$/i }) },
      { label: /Forecast/i, check: () => screen.getByRole('heading', { name: /^Forecast$/i }) },
      { label: /Settings/i, check: () => screen.getByRole('heading', { name: /^Settings$/i }) },
      { label: /Today/i, check: () => screen.getByText(/Hydration & Fuel/i) },
    ];

    // Rapid synchronous cycles simulating fast iPhone bottom tab tapping
    for (let round = 0; round < 3; round += 1) {
      for (const step of sequence) {
        fireEvent.click(within(nav).getByRole('button', { name: step.label }));
        expect(step.check()).toBeInTheDocument();
      }
    }
  });
});
