/**
 * Target-City Timezone Utilities
 *
 * Open-Meteo returns wall-clock ISO strings without an offset when timezone=auto
 * (e.g. "2026-12-02T07:00") alongside `utc_offset_seconds` and IANA `timezone`.
 * Parsing those strings with native `Date.parse()` incorrectly uses the *device*
 * timezone. These helpers parse and format strictly in the target city's timezone.
 */

export interface ParsedLocalTimestamp {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  dateKey: string; // "YYYY-MM-DD"
  epochMs: number;
}

const ISO_LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/;

/**
 * Parse an Open-Meteo wall-clock ISO timestamp using the location's UTC offset.
 */
export function parseLocalIsoToEpochMs(isoLocal: string, utcOffsetSeconds: number): ParsedLocalTimestamp {
  const match = ISO_LOCAL_RE.exec(isoLocal);
  if (!match) {
    const fallbackMs = Date.parse(isoLocal);
    const d = new Date(Number.isFinite(fallbackMs) ? fallbackMs : Date.now());
    return {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth() + 1,
      day: d.getUTCDate(),
      hour: d.getUTCHours(),
      minute: d.getUTCMinutes(),
      dateKey: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`,
      epochMs: d.getTime(),
    };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = match[4] ? Number(match[4]) : 0;
  const minute = match[5] ? Number(match[5]) : 0;
  const second = match[6] ? Number(match[6]) : 0;

  // Treat wall-clock components as UTC, then subtract the location's UTC offset to get true UTC epoch
  const wallAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const epochMs = wallAsUtcMs - utcOffsetSeconds * 1000;

  return {
    year,
    month,
    day,
    hour,
    minute,
    dateKey: `${match[1]}-${match[2]}-${match[3]}`,
    epochMs,
  };
}

/**
 * Find the index in Open-Meteo's hourly time array matching the target location's current hour.
 * Works accurately even if the user's device is in a completely different timezone.
 */
export function findCurrentHourIndex(
  times: string[],
  utcOffsetSeconds: number,
  nowMs: number = Date.now()
): number {
  if (!Array.isArray(times) || times.length === 0) return 0;

  let bestIdx = 0;
  for (let i = 0; i < times.length; i += 1) {
    const { epochMs } = parseLocalIsoToEpochMs(times[i], utcOffsetSeconds);
    if (epochMs > nowMs) {
      return i === 0 ? 0 : bestIdx;
    }
    bestIdx = i;
  }
  return bestIdx;
}

/**
 * Get current date key ("YYYY-MM-DD") and hour (0..23) in the target location's timezone.
 */
export function getLocationNowParts(
  utcOffsetSeconds: number,
  nowMs: number = Date.now()
): { dateKey: string; tomorrowDateKey: string; hour: number; minute: number } {
  const shifted = new Date(nowMs + utcOffsetSeconds * 1000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();

  const tomorrowShifted = new Date(Date.UTC(year, month - 1, day + 1));
  const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const tomorrowDateKey = `${tomorrowShifted.getUTCFullYear()}-${String(
    tomorrowShifted.getUTCMonth() + 1
  ).padStart(2, '0')}-${String(tomorrowShifted.getUTCDate()).padStart(2, '0')}`;

  return { dateKey, tomorrowDateKey, hour, minute };
}

/**
 * Format an epoch timestamp as a clean clock string in the target location's timezone (e.g. "6:30 AM").
 */
export function formatLocationClock(
  epochMs: number,
  timeZone?: string,
  utcOffsetSeconds?: number
): string {
  if (!Number.isFinite(epochMs)) return '—';
  try {
    if (timeZone) {
      return new Intl.DateTimeFormat('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        timeZone,
      }).format(new Date(epochMs));
    }
  } catch {
    // Fallback below
  }

  const shifted = new Date(epochMs + (utcOffsetSeconds ?? 0) * 1000);
  const h24 = shifted.getUTCHours();
  const m = shifted.getUTCMinutes();
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

/**
 * Format an hour (0..23) cleanly as "6 AM", "12 PM", etc.
 */
export function formatHourShort(hour24: number): string {
  const h = ((Math.floor(hour24) % 24) + 24) % 24;
  if (h === 0) return '12 AM';
  if (h === 12) return '12 PM';
  return h < 12 ? `${h} AM` : `${h - 12} PM`;
}

/**
 * Format a countdown duration in ms as "2h 14m" or "38m".
 */
export function formatCountdown(diffMs: number): string {
  const totalMin = Math.max(0, Math.round(diffMs / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}
