import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import App from './App';
import { computeSunEvents } from './engine/solar';
import { createDefaultInventory, INVENTORY_STORAGE_KEY } from './services/cache';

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

  it('shows persistent sticky TopLocationBar on Today, Forecast, and Kit (hidden on Settings) with accurate source badges', async () => {
    // Seed an approximate IP place
    localStorage.setItem(
      'runfit_place_v2',
      JSON.stringify({
        name: 'Austin, Texas',
        lat: 30.2672,
        lon: -97.7431,
        source: 'ip',
        isApproximate: true,
      })
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText(/Austin, Texas/i)).toBeInTheDocument();
    });

    // Top bar present with Approx badge on Today
    const locBanner = screen.getByRole('banner', { name: /Current weather location/i });
    expect(within(locBanner).getByText('Austin, Texas')).toBeInTheDocument();
    expect(within(locBanner).getByText('Approx')).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: /Primary navigation/i });

    // Persists on Forecast
    fireEvent.click(within(nav).getByRole('button', { name: /Forecast/i }));
    expect(screen.getByRole('banner', { name: /Current weather location/i })).toBeInTheDocument();

    // Persists on Kit
    fireEvent.click(within(nav).getByRole('button', { name: /Kit/i }));
    expect(screen.getByRole('banner', { name: /Current weather location/i })).toBeInTheDocument();

    // Hidden on Settings
    fireEvent.click(within(nav).getByRole('button', { name: /Settings/i }));
    expect(screen.queryByRole('banner', { name: /Current weather location/i })).not.toBeInTheDocument();
  });

  it('auto-updates GPS on launch when moved > 1 mi, respects manually searched cities, and shows honest feedback if GPS is denied', async () => {
    // 1. Seed a manually searched city — auto-GPS should NOT override it
    localStorage.setItem(
      'runfit_place_v2',
      JSON.stringify({
        name: 'Boston, Massachusetts',
        lat: 42.3601,
        lon: -71.0589,
        source: 'search',
      })
    );

    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
    const getCurrentPosition = vi.fn((success, err) => {
      err({ code: 1, message: 'User denied Geolocation' });
    });
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition },
      configurable: true,
    });

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('Boston, Massachusetts')).toBeInTheDocument();
    });
    // Passive auto-GPS was NOT called because source === 'search'
    expect(getCurrentPosition).not.toHaveBeenCalled();

    // Explicit tap on Locate/Refresh attempts GPS and displays honest denial toast
    fireEvent.click(screen.getByRole('button', { name: /Locate and refresh weather using GPS/i }));
    await waitFor(() => {
      expect(screen.getByText(/GPS permission denied — showing Boston, Massachusetts/i)).toBeInTheDocument();
    });
  });

  describe('AI Gear Advisor & Editable Gear Inventory', () => {
    const originalFetch = global.fetch;

    afterEach(() => {
      global.fetch = originalFetch;
      vi.restoreAllMocks();
    });

    it('opens Quick Closet Setup on first run with Running Vest unchecked and saves completion to runfit_inventory_v1', async () => {
      render(<App />);

      const dialog = await screen.findByRole('dialog', { name: /Quick Closet Setup/i });
      const vestToggle = within(dialog).getByRole('switch', { name: /Own Running Vest/i });
      expect(vestToggle).toHaveAttribute('aria-checked', 'false');

      const windbreakerToggle = within(dialog).getByRole('switch', {
        name: /Own Windbreaker Shell/i,
      });
      expect(windbreakerToggle).toHaveAttribute('aria-checked', 'true');

      // Uncheck Windbreaker and save
      fireEvent.click(windbreakerToggle);
      fireEvent.click(within(dialog).getByRole('button', { name: /Save My Closet/i }));

      await waitFor(() => {
        expect(screen.queryByRole('dialog', { name: /Quick Closet Setup/i })).not.toBeInTheDocument();
      });

      const saved = JSON.parse(localStorage.getItem(INVENTORY_STORAGE_KEY));
      expect(saved.setupCompleted).toBe(true);
      expect(saved.ownedCatalog.vest).toBe(false);
      expect(saved.ownedCatalog.windbreaker).toBe(false);
    });

    it('lets the runner toggle catalog items, add & delete custom gear, and reset defaults in Kit -> My Closet', async () => {
      localStorage.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(createDefaultInventory(true)));
      render(<App />);
      await waitFor(() => {
        expect(screen.getByText(/Kansas City/i)).toBeInTheDocument();
      });

      const nav = screen.getByRole('navigation', { name: /Primary navigation/i });
      fireEvent.click(within(nav).getByRole('button', { name: /Kit/i }));

      // Switch Kit sub-view to My Closet
      fireEvent.click(screen.getByRole('radio', { name: /My Closet/i }));
      expect(screen.getByText(/My Running Closet/i)).toBeInTheDocument();

      // Running Vest starts unchecked
      const vestSwitch = screen.getByRole('switch', { name: /Own Running Vest/i });
      expect(vestSwitch).toHaveAttribute('aria-checked', 'false');
      fireEvent.click(vestSwitch);
      expect(JSON.parse(localStorage.getItem(INVENTORY_STORAGE_KEY)).ownedCatalog.vest).toBe(true);

      // Add a custom item via CustomGearSheet
      fireEvent.click(screen.getByRole('button', { name: /Add Custom/i }));
      const addDialog = await screen.findByRole('dialog', { name: /Add Custom Gear/i });
      fireEvent.change(within(addDialog).getByLabelText(/Item Name/i), {
        target: { value: 'Patagonia Houdini Jacket' },
      });
      fireEvent.change(within(addDialog).getByLabelText(/Temperature \/ Conditions Hint/i), {
        target: { value: '35–55°F windy' },
      });
      fireEvent.click(within(addDialog).getByRole('button', { name: /Add to Closet/i }));

      await waitFor(() => {
        expect(screen.getByText('Patagonia Houdini Jacket')).toBeInTheDocument();
      });
      expect(
        JSON.parse(localStorage.getItem(INVENTORY_STORAGE_KEY)).customItems[0].name
      ).toBe('Patagonia Houdini Jacket');

      // Delete custom item
      fireEvent.click(screen.getByRole('button', { name: /Delete Patagonia Houdini Jacket/i }));
      expect(screen.queryByText('Patagonia Houdini Jacket')).not.toBeInTheDocument();

      // Reset defaults sets Running Vest back to false
      fireEvent.click(screen.getByRole('button', { name: /Reset Defaults/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirm Reset/i }));
      expect(JSON.parse(localStorage.getItem(INVENTORY_STORAGE_KEY)).ownedCatalog.vest).toBe(false);
    });

    it('wires AI Gear Advisor on BOTH Today and Kit tabs, handling 200 advice, 429 cooldown, and 500 key-not-configured', async () => {
      localStorage.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(createDefaultInventory(true)));
      const fetchMock = vi.fn();
      global.fetch = fetchMock;

      render(<App />);
      await waitFor(() => {
        expect(screen.getByText(/Kansas City/i)).toBeInTheDocument();
      });

      // 1. 200 OK on Today tab
      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({
          success: true,
          data: '### Recommended Outfit\n- Long-Sleeve Tech Shirt\n- Running Shorts',
        }),
      });

      const todayAiCard = screen.getByRole('region', { name: /AI Gear Advisor/i });
      fireEvent.click(within(todayAiCard).getByRole('button', { name: /Ask AI/i }));

      await waitFor(() => {
        expect(screen.getByTestId('ai-gear-advice-output')).toHaveTextContent(
          'Long-Sleeve Tech Shirt'
        );
      });

      // Verify exact prompt POSTed contains weather & owned items, never unowned Running Vest
      const postedBody = JSON.parse(fetchMock.mock.calls[0][1].body);
      expect(fetchMock.mock.calls[0][0]).toBe('/api/generate-gear');
      expect(postedBody.prompt).toContain('Location: Kansas City, MO');
      expect(postedBody.prompt).toContain('Long-Sleeve Tech Shirt');
      expect(postedBody.prompt).not.toContain('Running Vest');

      // Shared state: switching to Kit tab displays the same AI advice card & result
      const nav = screen.getByRole('navigation', { name: /Primary navigation/i });
      fireEvent.click(within(nav).getByRole('button', { name: /Kit/i }));
      const kitAiCard = screen.getByRole('region', { name: /AI Gear Advisor/i });
      expect(within(kitAiCard).getByTestId('ai-gear-advice-output')).toHaveTextContent(
        'Long-Sleeve Tech Shirt'
      );

      // 2. 500 GEMINI_API_KEY not configured -> plain honest message (no fake result)
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 500,
        headers: { get: () => 'application/json' },
        json: async () => ({
          success: false,
          error: 'GEMINI_API_KEY not configured',
        }),
      });
      fireEvent.click(within(kitAiCard).getByRole('button', { name: /Ask AI again/i }));
      await waitFor(() => {
        expect(within(kitAiCard).getByRole('alert')).toHaveTextContent(/not configured/i);
      });
      expect(screen.queryByTestId('ai-gear-advice-output')).not.toBeInTheDocument();

      // 3. 429 Cooldown -> displays countdown and disables button
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 429,
        headers: { get: () => 'application/json' },
        json: async () => ({
          success: false,
          error: 'Cooldown',
          remainingMs: 35_000,
        }),
      });
      fireEvent.click(within(kitAiCard).getByRole('button', { name: /Ask AI/i }));
      await waitFor(() => {
        expect(within(kitAiCard).getByRole('alert')).toHaveTextContent(/cooldown/i);
        expect(within(kitAiCard).getByRole('button', { name: /Wait \d+s/i })).toBeDisabled();
      });
    });

    it('copies exact prompt via Clipboard API with "Copied" confirmation and falls back to selectable sheet on iOS clipboard failure', async () => {
      localStorage.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(createDefaultInventory(true)));
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText },
        configurable: true,
      });

      render(<App />);
      await waitFor(() => {
        expect(screen.getByText(/Kansas City/i)).toBeInTheDocument();
      });

      const aiCard = screen.getByRole('region', { name: /AI Gear Advisor/i });
      fireEvent.click(within(aiCard).getByRole('button', { name: /Copy prompt for AI chat/i }));

      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
        expect(within(aiCard).getByText('Copied')).toBeInTheDocument();
      });
      const copiedPrompt = writeText.mock.calls[0][0];
      expect(copiedPrompt).toContain('Kansas City, MO');
      expect(copiedPrompt).toContain('Air Temp:');
      expect(copiedPrompt).not.toContain('Running Vest');

      // Simulate iOS Home Screen PWA clipboard failure -> opens PromptCopySheet fallback
      writeText.mockRejectedValueOnce(new Error('NotAllowedError'));
      document.execCommand = vi.fn(() => false);

      fireEvent.click(within(aiCard).getByRole('button', { name: /Copied|Copy prompt for AI chat/i }));
      const copyDialog = await screen.findByRole('dialog', { name: /Copy Prompt for AI Chat/i });
      const textarea = within(copyDialog).getByLabelText(/AI gear prompt text/i);
      expect(textarea.value).toBe(copiedPrompt);
    });

    it('picks Gemini model in Settings with proportional cost bars, persists across reload, sends model in POST, shows model on advice, and marks advice stale on model change', async () => {
      localStorage.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(createDefaultInventory(true)));
      const fetchMock = vi.fn();
      global.fetch = fetchMock;

      const { unmount } = render(<App />);
      await waitFor(() => {
        expect(screen.getByText(/Kansas City/i)).toBeInTheDocument();
      });

      const nav = screen.getByRole('navigation', { name: /Primary navigation/i });
      fireEvent.click(within(nav).getByRole('button', { name: /Settings/i }));

      const modelGroup = screen.getByRole('radiogroup', { name: /Gemini model/i });
      const autoRadio = within(modelGroup).getByRole('radio', { name: /^Auto/i });
      const liteRadio = within(modelGroup).getByRole('radio', { name: /Fast & cheap/i });
      const balancedRadio = within(modelGroup).getByRole('radio', { name: /Balanced/i });
      const bestRadio = within(modelGroup).getByRole('radio', { name: /Best quality/i });

      // Defaults to Auto
      expect(autoRadio).toHaveAttribute('aria-checked', 'true');
      expect(balancedRadio).toHaveAttribute('aria-checked', 'false');

      // Proportional horizontal cost bars strictly increase with price
      const liteBarWidth = parseFloat(
        screen.getByTestId('gemini-cost-bar-gemini-3.5-flash-lite').style.width
      );
      const hydrogenBarWidth = parseFloat(
        screen.getByTestId('gemini-cost-bar-gemini-4-hydrogen').style.width
      );
      const neonBarWidth = parseFloat(
        screen.getByTestId('gemini-cost-bar-gemini-4-neon').style.width
      );
      expect(liteBarWidth).toBeGreaterThan(0);
      expect(liteBarWidth).toBeLessThan(hydrogenBarWidth);
      expect(hydrogenBarWidth).toBeLessThan(neonBarWidth);
      expect(neonBarWidth).toBe(100);
      expect(liteRadio).toHaveTextContent('gemini-3.5-flash-lite');
      expect(balancedRadio).toHaveTextContent('gemini-4-hydrogen');
      expect(bestRadio).toHaveTextContent('gemini-4-neon');

      // Select Balanced (gemini-4-hydrogen) and verify localStorage persistence
      fireEvent.click(balancedRadio);
      expect(balancedRadio).toHaveAttribute('aria-checked', 'true');
      expect(JSON.parse(localStorage.getItem('runfit_settings_v2')).geminiModel).toBe(
        'gemini-4-hydrogen'
      );

      // Simulate full reload (unmount + fresh render) -> selection persists
      unmount();
      render(<App />);
      await waitFor(() => {
        expect(screen.getByText(/Kansas City/i)).toBeInTheDocument();
      });

      // Trigger Ask AI on Today tab -> verify selected model arrives in POST payload
      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({
          success: true,
          data: '### Recommended Outfit\n- Short-Sleeve Tech Tee',
          model: 'gemini-4-hydrogen',
        }),
      });

      const todayAiCard = screen.getByRole('region', { name: /AI Gear Advisor/i });
      fireEvent.click(within(todayAiCard).getByRole('button', { name: /Ask AI/i }));

      await waitFor(() => {
        expect(within(todayAiCard).getByTestId('ai-gear-advice-output')).toHaveTextContent(
          'Short-Sleeve Tech Tee'
        );
      });

      const postedPayload = JSON.parse(fetchMock.mock.calls[0][1].body);
      expect(postedPayload.model).toBe('gemini-4-hydrogen');

      // Card displays which model produced the advice and is NOT stale yet
      expect(within(todayAiCard).getByTestId('ai-gear-advice-model')).toHaveTextContent(
        'Gemini 4 Hydrogen'
      );
      expect(within(todayAiCard).getByTestId('ai-gear-advice-model')).toHaveTextContent(
        'gemini-4-hydrogen'
      );
      expect(within(todayAiCard).queryByTestId('ai-gear-advice-stale')).not.toBeInTheDocument();

      // Switch Gemini model in Settings to Best quality (gemini-4-neon) -> marks existing advice stale
      const reloadedNav = screen.getByRole('navigation', { name: /Primary navigation/i });
      fireEvent.click(within(reloadedNav).getByRole('button', { name: /Settings/i }));
      const reloadedGroup = screen.getByRole('radiogroup', { name: /Gemini model/i });
      expect(
        within(reloadedGroup).getByRole('radio', { name: /Balanced/i })
      ).toHaveAttribute('aria-checked', 'true');
      fireEvent.click(within(reloadedGroup).getByRole('radio', { name: /Best quality/i }));

      // Return to Today tab -> existing advice remains visible, still shows original model, and is flagged stale
      fireEvent.click(within(reloadedNav).getByRole('button', { name: /Today/i }));
      const updatedAiCard = screen.getByRole('region', { name: /AI Gear Advisor/i });
      expect(within(updatedAiCard).getByTestId('ai-gear-advice-stale')).toHaveTextContent(
        /Gemini model changed/i
      );
      expect(within(updatedAiCard).getByTestId('ai-gear-advice-model')).toHaveTextContent(
        'Gemini 4 Hydrogen'
      );
    });
  });
});
