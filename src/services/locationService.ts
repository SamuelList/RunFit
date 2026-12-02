import type { Place } from '../engine/types';
import { DEFAULT_PLACE } from './cache';

const SEARCH_TIMEOUT_MS = 6_000;
const REVERSE_TIMEOUT_MS = 4_500;
const IP_TIMEOUT_MS = 4_000;

interface OpenMeteoGeocodingResult {
  name?: string;
  admin1?: string;
  country?: string;
  country_code?: string;
  latitude?: number;
  longitude?: number;
  elevation?: number;
}

interface OpenMeteoGeocodingResponse {
  results?: OpenMeteoGeocodingResult[];
}

interface BigDataCloudResponse {
  city?: string;
  locality?: string;
  principalSubdivision?: string;
  countryName?: string;
}

interface NominatimReverseResponse {
  name?: string;
  display_name?: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    hamlet?: string;
    suburb?: string;
    county?: string;
    state?: string;
    region?: string;
    country?: string;
  };
}

interface IpApiResponse {
  city?: string;
  region?: string;
  region_code?: string;
  country_name?: string;
  latitude?: number | string;
  longitude?: number | string;
  error?: boolean;
}

async function fetchJson<T>(url: string, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function formatPlaceLabel(city?: string, admin1?: string, country?: string): string {
  const c = city?.trim() || '';
  const a = admin1?.trim() || '';
  const co = country?.trim() || '';

  if (c && a && c.toLowerCase() !== a.toLowerCase()) {
    return `${c}, ${a}`;
  }
  if (c && co && c.toLowerCase() !== co.toLowerCase()) {
    return `${c}, ${co}`;
  }
  return c || a || co;
}

export async function searchCities(query: string): Promise<Place[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    trimmed
  )}&count=6&language=en&format=json`;

  try {
    const data = await fetchJson<OpenMeteoGeocodingResponse>(url, SEARCH_TIMEOUT_MS);
    if (!Array.isArray(data.results)) return [];

    const seen = new Set<string>();
    const places: Place[] = [];

    for (const r of data.results) {
      const lat = Number(r.latitude);
      const lon = Number(r.longitude);
      if (!r.name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      const formattedName = formatPlaceLabel(r.name, r.admin1, r.country);
      if (!formattedName) continue;

      const dedupeKey = `${formattedName.toLowerCase()}|${lat.toFixed(2)}|${lon.toFixed(2)}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      places.push({
        name: formattedName,
        ...(r.admin1 ? { admin1: r.admin1 } : {}),
        ...(r.country ? { country: r.country } : {}),
        lat,
        lon,
        ...(typeof r.elevation === 'number' && Number.isFinite(r.elevation)
          ? { elevationM: r.elevation }
          : {}),
        source: 'search',
      });
    }

    return places;
  } catch {
    return [];
  }
}

export async function reverseGeocodeCoords(lat: number, lon: number): Promise<string> {
  const fallbackCoords = `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return fallbackCoords;

  // Primary: BigDataCloud client reverse geocoder (fast, CORS-friendly, no API key)
  try {
    const bdcUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
      String(lat)
    )}&longitude=${encodeURIComponent(String(lon))}&localityLanguage=en`;
    const data = await fetchJson<BigDataCloudResponse>(bdcUrl, REVERSE_TIMEOUT_MS);
    const label = formatPlaceLabel(
      data.city || data.locality,
      data.principalSubdivision,
      data.countryName
    );
    if (label) return label;
  } catch {
    // Fall through to Nominatim
  }

  // Fallback: OpenStreetMap Nominatim
  try {
    const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      String(lat)
    )}&lon=${encodeURIComponent(String(lon))}&accept-language=en`;
    const data = await fetchJson<NominatimReverseResponse>(nomUrl, REVERSE_TIMEOUT_MS);
    const addr = data.address;
    const city =
      addr?.city ||
      addr?.town ||
      addr?.village ||
      addr?.municipality ||
      addr?.hamlet ||
      addr?.suburb ||
      addr?.county ||
      data.name;
    const label = formatPlaceLabel(city, addr?.state || addr?.region, addr?.country);
    if (label) return label;
  } catch {
    // Fall through to coordinates
  }

  return fallbackCoords;
}

export async function detectIpLocation(): Promise<Place> {
  try {
    const data = await fetchJson<IpApiResponse>('https://ipapi.co/json/', IP_TIMEOUT_MS);
    if (data.error) return { ...DEFAULT_PLACE };

    const lat = Number(data.latitude);
    const lon = Number(data.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return { ...DEFAULT_PLACE };
    }

    const name = formatPlaceLabel(data.city, data.region || data.region_code, data.country_name);
    if (!name) return { ...DEFAULT_PLACE };

    return {
      name,
      ...(data.region ? { admin1: data.region } : {}),
      ...(data.country_name ? { country: data.country_name } : {}),
      lat,
      lon,
      source: 'ip',
      isApproximate: true,
    };
  } catch {
    return { ...DEFAULT_PLACE };
  }
}
